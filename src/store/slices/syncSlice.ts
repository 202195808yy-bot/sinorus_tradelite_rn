import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { INITIAL_SYNC_QUEUE } from '../../data/mockData';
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

export const syncNowThunk = createAsyncThunk(
  'sync/syncNow',
  async (pendingOps: SyncOperation[]) => {
    if (pendingOps.length === 0) {
      return { synced: 0, mode: 'live' as const };
    }
    try {
      await tradeApi.syncOfflineBatch(pendingOps);
      return { synced: pendingOps.length, mode: 'live' as const };
    } catch {
      return { synced: pendingOps.length, mode: 'offline' as const };
    }
  }
);

const syncSlice = createSlice({
  name: 'sync',
  initialState,
  reducers: {
    addSyncOp(state, action: PayloadAction<SyncOperation>) {
      state.syncQueue.unshift(action.payload);
    },
    resolveConflict(state, action: PayloadAction<{ id: string; strategy: 'server' | 'local' }>) {
      const target = state.syncQueue.find((it) => it.id === action.payload.id);
      if (target) target.status = 'applied';
    },
    clearSyncQueue(state) {
      state.syncQueue = state.syncQueue.map((it) => ({ ...it, status: 'applied' }));
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(syncNowThunk.pending, (state) => {
        state.isSyncing = true;
      })
      .addCase(syncNowThunk.fulfilled, (state) => {
        state.isSyncing = false;
        state.syncQueue = state.syncQueue.map((it) =>
          it.status === 'pending' ? { ...it, status: 'applied' } : it
        );
        state.lastSyncAt = new Date().toTimeString().slice(0, 5);
      })
      .addCase(syncNowThunk.rejected, (state) => {
        state.isSyncing = false;
      });
  },
});

export const { addSyncOp, resolveConflict, clearSyncQueue } = syncSlice.actions;
export default syncSlice.reducer;
