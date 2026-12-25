import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { INITIAL_SYNC_QUEUE } from '../../data/mockData';
import { storage } from '../../services/storage';
import { tradeApi } from '../../services/tradeApi';
import { SyncOperation } from '../../types/models';

export interface SyncState {
  syncQueue: SyncOperation[];
  isSyncing: boolean;
  lastSyncAt: string | null;
}

const initialState: SyncState = {
  syncQueue: INITIAL_SYNC_QUEUE,
  isSyncing: false,
  lastSyncAt: null,
};

export const hydrateSyncQueueThunk = createAsyncThunk('sync/hydrate', async () => {
  return await storage.loadSyncQueue();
});

export const syncNowThunk = createAsyncThunk('sync/syncNow', async (pendingOps: SyncOperation[]) => {
  if (pendingOps.length === 0) {
    return { synced: 0, mode: 'live' as const };
  }
  try {
    await tradeApi.syncOfflineBatch(pendingOps);
    return { synced: pendingOps.length, mode: 'live' as const };
  } catch {
    return { synced: pendingOps.length, mode: 'offline' as const };
  }
});

const syncSlice = createSlice({
  name: 'sync',
  initialState,
  reducers: {
    addSyncOp(state, action: PayloadAction<SyncOperation>) {
      // Deduplicate by identical id or identical (orderNo + titleZh) within pending/applied
      const exists = state.syncQueue.some(
        (it) =>
          it.id === action.payload.id ||
          (it.orderNo === action.payload.orderNo && it.titleZh === action.payload.titleZh && it.status === 'pending')
      );
      if (!exists) {
        state.syncQueue.unshift(action.payload);
        storage.saveSyncQueue(state.syncQueue).catch(() => {});
      }
    },
    removeSyncOp(state, action: PayloadAction<string>) {
      state.syncQueue = state.syncQueue.filter((it) => it.id !== action.payload);
      storage.saveSyncQueue(state.syncQueue).catch(() => {});
    },
    purgeAppliedOps(state) {
      state.syncQueue = state.syncQueue.filter((it) => it.status !== 'applied');
      storage.saveSyncQueue(state.syncQueue).catch(() => {});
    },
    resolveConflict(state, action: PayloadAction<{ id: string; strategy: 'server' | 'local' }>) {
      const target = state.syncQueue.find((it) => it.id === action.payload.id);
      if (target) {
        // UML State Machine: retaining local version transitions HTTP 409 back to pending sync_log queue
        target.status = action.payload.strategy === 'local' ? 'pending' : 'applied';
      }
      storage.saveSyncQueue(state.syncQueue).catch(() => {});
    },
    clearSyncQueue(state) {
      state.syncQueue = state.syncQueue.map((it) => ({ ...it, status: 'applied' }));
      storage.saveSyncQueue(state.syncQueue).catch(() => {});
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateSyncQueueThunk.fulfilled, (state, action) => {
        if (action.payload && action.payload.length > 0) {
          state.syncQueue = action.payload;
        }
      })
      .addCase(syncNowThunk.pending, (state) => {
        state.isSyncing = true;
      })
      .addCase(syncNowThunk.fulfilled, (state) => {
        state.isSyncing = false;
        state.syncQueue = state.syncQueue.map((it) =>
          it.status === 'pending' ? { ...it, status: 'applied' } : it
        );
        state.lastSyncAt = new Date().toTimeString().slice(0, 5);
        storage.saveSyncQueue(state.syncQueue).catch(() => {});
      })
      .addCase(syncNowThunk.rejected, (state) => {
        state.isSyncing = false;
      });
  },
});

export const { addSyncOp, removeSyncOp, purgeAppliedOps, resolveConflict, clearSyncQueue } = syncSlice.actions;
export default syncSlice.reducer;
