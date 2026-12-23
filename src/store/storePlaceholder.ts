import { configureStore, createSlice } from '@reduxjs/toolkit';

/**
 * Задание №4 (Redux)
 * 第四阶段状态管理骨架：在此扩展 authSlice / ordersSlice / syncSlice 并在 App.tsx 挂载 Provider。
 */
const syncSlice = createSlice({
  name: 'sync',
  initialState: { pendingCount: 3, lastSyncAt: '12:01' },
  reducers: {
    markSynced(state) {
      state.pendingCount = 0;
    },
  },
});

export const { markSynced } = syncSlice.actions;

export const store = configureStore({
  reducer: {
    sync: syncSlice.reducer,
  },
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
