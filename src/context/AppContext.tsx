import React from 'react';
import { useAppDispatch, useAppSelector } from '../store';
import {
  loginWithApiThunk,
  logout as logoutAction,
  pingServerThunk,
  setActiveOrg as setActiveOrgAction,
  setIsLoggedIn as setIsLoggedInAction,
  setLang as setLangAction,
  setRole as setRoleAction,
  toggleLang as toggleLangAction,
  updateServerUrl as updateServerUrlAction,
} from '../store/slices/authSlice';
import {
  addSyncOp as addSyncOpAction,
  clearSyncQueue as clearSyncQueueAction,
  resolveConflict as resolveConflictAction,
  syncNowThunk,
} from '../store/slices/syncSlice';
import { refreshLiveDataThunk, setSelectedSku as setSelectedSkuAction } from '../store/slices/tradeSlice';
import { CatalogSku, Lang, SyncOperation, UserRole } from '../types/models';

/**
 * Задание №4 (Redux Toolkit):
 * Совместимый фасад useApp() поверх Redux Store (authSlice + tradeSlice + syncSlice).
 * Все 20 экранов приложения работают с единым глобальным хранилищем Redux Toolkit.
 */
export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => <>{children}</>;

export function useApp() {
  const dispatch = useAppDispatch();
  const auth = useAppSelector((s) => s.auth);
  const trade = useAppSelector((s) => s.trade);
  const sync = useAppSelector((s) => s.sync);

  return {
    isLoggedIn: auth.isLoggedIn,
    setIsLoggedIn: (v: boolean) => dispatch(setIsLoggedInAction(v)),
    lang: auth.lang,
    toggleLang: () => dispatch(toggleLangAction()),
    setLang: (l: Lang) => dispatch(setLangAction(l)),
    role: auth.role,
    setRole: (r: UserRole) => dispatch(setRoleAction(r)),
    userDisplayName: auth.userDisplayName,
    activeOrg: auth.activeOrg,
    setActiveOrg: (org: 'ru_buyer' | 'cn_supplier') => dispatch(setActiveOrgAction(org)),
    selectedSku: trade.selectedSku,
    setSelectedSku: (sku: CatalogSku) => dispatch(setSelectedSkuAction(sku)),
    serverUrl: auth.serverUrl,
    updateServerUrl: (url: string) => dispatch(updateServerUrlAction(url)),
    apiOnline: auth.apiOnline,
    apiLatencyMs: auth.apiLatencyMs,
    isSyncing: sync.isSyncing || trade.isLoading,
    fxRates: trade.fxRates,
    orders: trade.orders,
    pingServer: async (): Promise<boolean> => {
      const res = await dispatch(pingServerThunk()).unwrap();
      return res.online;
    },
    loginWithApi: async (email: string, password: string): Promise<{ ok: boolean; mode: 'live' | 'offline' }> => {
      const res = await dispatch(loginWithApiThunk({ email, password })).unwrap();
      if (res.mode === 'live') {
        dispatch(refreshLiveDataThunk());
      }
      return { ok: true, mode: res.mode };
    },
    refreshLiveData: async () => {
      await dispatch(pingServerThunk());
      await dispatch(refreshLiveDataThunk());
    },
    syncQueue: sync.syncQueue,
    addSyncOp: (op: SyncOperation) => dispatch(addSyncOpAction(op)),
    resolveConflict: (id: string, strategy: 'server' | 'local') =>
      dispatch(resolveConflictAction({ id, strategy })),
    syncNowWithServer: async (): Promise<{ synced: number; mode: 'live' | 'offline' }> => {
      const pending = sync.syncQueue.filter((it) => it.status === 'pending');
      return await dispatch(syncNowThunk(pending)).unwrap();
    },
    clearSyncQueue: () => dispatch(clearSyncQueueAction()),
    logout: () => dispatch(logoutAction()),
  };
}
