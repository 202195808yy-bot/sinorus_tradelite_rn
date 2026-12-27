import React from 'react';
import { useAppDispatch, useAppSelector } from '../store';
import {
  loginWithApiThunk,
  loginWithOtpThunk,
  logout as logoutAction,
  pingServerThunk,
  setActiveOrg as setActiveOrgAction,
  setIsLoggedIn as setIsLoggedInAction,
  setLang as setLangAction,
  setRole as setRoleAction,
  switchOrganizationThunk,
  toggleLang as toggleLangAction,
  updateServerUrl as updateServerUrlAction,
} from '../store/slices/authSlice';
import {
  addSyncOp as addSyncOpAction,
  clearSyncQueue as clearSyncQueueAction,
  purgeAppliedOps as purgeAppliedOpsAction,
  removeSyncOp as removeSyncOpAction,
  resolveConflict as resolveConflictAction,
  syncNowThunk,
} from '../store/slices/syncSlice';
import {
  addCustomTodo as addCustomTodoAction,
  confirmPaymentThunk,
  createRfqThunk,
  deleteCustomTodo as deleteCustomTodoAction,
  refreshLiveDataThunk,
  reportIncidentThunk,
  restoreAllTodos as restoreAllTodosAction,
  setSelectedSku as setSelectedSkuAction,
  setUnreadMessagesCount as setUnreadMessagesCountAction,
  submitPaymentProofThunk,
  toggleTodoDone as toggleTodoDoneAction,
  updateIncidentStatusThunk,
} from '../store/slices/tradeSlice';
import { CatalogSku, CustomTodoItem, IncidentItem, Lang, SyncOperation, TransportMode, UserRole } from '../types/models';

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
    userEmail: auth.userEmail,
    companyId: auth.companyId,
    companyNameRu: auth.companyNameRu,
    companyNameCn: auth.companyNameCn,
    permissions: auth.permissions,
    organizations: auth.organizations,
    authMethod: auth.authMethod,
    hasPermission: (perm: string) =>
      auth.permissions.includes(perm) || auth.role === 'R6_ADMIN',
    activeOrg: auth.activeOrg,
    setActiveOrg: (org: 'ru_buyer' | 'cn_supplier') => dispatch(setActiveOrgAction(org)),
    switchOrganization: async (
      companyId: number
    ): Promise<{ ok: boolean; detail?: string; errorMessage?: string }> => {
      try {
        const res = await dispatch(switchOrganizationThunk(companyId)).unwrap();
        dispatch(refreshLiveDataThunk());
        return { ok: true, detail: res.detail };
      } catch (err: any) {
        return { ok: false, errorMessage: err?.message || 'ORG_SWITCH_FAILED' };
      }
    },
    selectedSku: trade.selectedSku,
    setSelectedSku: (sku: CatalogSku) => dispatch(setSelectedSkuAction(sku)),
    serverUrl: auth.serverUrl,
    updateServerUrl: (url: string) => dispatch(updateServerUrlAction(url)),
    apiOnline: auth.apiOnline,
    apiLatencyMs: auth.apiLatencyMs,
    isSyncing: sync.isSyncing || trade.isLoading,
    fxRates: trade.fxRates,
    dashboard: trade.dashboard,
    completedTodoIds: trade.completedTodoIds,
    customTodos: trade.customTodos,
    toggleTodoDone: (id: string) => dispatch(toggleTodoDoneAction(id)),
    restoreAllTodos: () => dispatch(restoreAllTodosAction()),
    addCustomTodo: (todo: Omit<CustomTodoItem, 'id' | 'createdAt'>) => dispatch(addCustomTodoAction(todo)),
    deleteCustomTodo: (id: string) => dispatch(deleteCustomTodoAction(id)),
    catalogSkus: trade.catalogSkus,
    offers: trade.offers,
    orders: trade.orders,
    shipments: trade.shipments,
    incidents: trade.incidents,
    documents: trade.documents,
    payments: trade.payments,
    threads: trade.threads,
    unreadMessagesCount: trade.unreadMessagesCount,
    setUnreadMessagesCount: (count: number) => dispatch(setUnreadMessagesCountAction(count)),
    pingServer: async (): Promise<boolean> => {
      const res = await dispatch(pingServerThunk()).unwrap();
      return res.online;
    },
    loginWithApi: async (
      email: string,
      password: string,
      viaBiometric = false
    ): Promise<{
      ok: boolean;
      mode?: 'live';
      errorKind?: 'auth' | 'network';
      errorMessage?: string;
      locked?: boolean;
      retryAfter?: number;
      remainingAttempts?: number | null;
    }> => {
      try {
        const res = await dispatch(loginWithApiThunk({ email, password, viaBiometric })).unwrap();
        if (res.mode === 'live') {
          dispatch(refreshLiveDataThunk());
        }
        return { ok: true, mode: 'live' };
      } catch (err: any) {
        return {
          ok: false,
          errorKind: err?.kind === 'auth' ? 'auth' : 'network',
          errorMessage: err?.message || 'LOGIN_FAILED',
          locked: Boolean(err?.locked),
          retryAfter: Number(err?.retryAfter || 0),
          remainingAttempts: typeof err?.remainingAttempts === 'number' ? err.remainingAttempts : null,
        };
      }
    },
    loginWithOtp: async (
      email: string,
      otpCode: string
    ): Promise<{
      ok: boolean;
      mode?: 'live';
      errorKind?: 'auth' | 'network';
      errorMessage?: string;
      locked?: boolean;
      retryAfter?: number;
    }> => {
      try {
        const res = await dispatch(loginWithOtpThunk({ email, otpCode })).unwrap();
        if (res.mode === 'live') {
          dispatch(refreshLiveDataThunk());
        }
        return { ok: true, mode: 'live' };
      } catch (err: any) {
        return {
          ok: false,
          errorKind: err?.kind === 'auth' ? 'auth' : 'network',
          errorMessage: err?.message || 'OTP_FAILED',
          locked: Boolean(err?.locked),
          retryAfter: Number(err?.retryAfter || 0),
        };
      }
    },
    refreshLiveData: async () => {
      await dispatch(pingServerThunk());
      await dispatch(refreshLiveDataThunk());
    },
    createRfq: async (payload: {
      title: string;
      category: string;
      qty: number;
      unit?: string;
      incoterms: string;
      target_price: string;
      currency: string;
      transport_mode?: TransportMode;
    }) => dispatch(createRfqThunk(payload)).unwrap(),
    reportIncident: async (
      orderNo: string,
      incidentType: IncidentItem['type'],
      description: string,
      orderId?: number,
      photoUrl?: string,
      localPhotoUri?: string
    ) => dispatch(reportIncidentThunk({ orderId, orderNo, incidentType, description, photoUrl, localPhotoUri })).unwrap(),
    updateIncidentStatus: async (
      incidentId: string,
      status: 'in_progress' | 'resolved',
      resolutionNote?: string
    ) => dispatch(updateIncidentStatusThunk({ incidentId, status, resolutionNote })).unwrap(),
    submitPaymentProof: async (paymentId: string, bankRef: string) =>
      dispatch(submitPaymentProofThunk({ paymentId, bankRef })).unwrap(),
    confirmPayment: async (paymentId: string) => dispatch(confirmPaymentThunk(paymentId)).unwrap(),
    syncQueue: sync.syncQueue,
    addSyncOp: (op: SyncOperation) => dispatch(addSyncOpAction(op)),
    removeSyncOp: (id: string) => dispatch(removeSyncOpAction(id)),
    purgeAppliedOps: () => dispatch(purgeAppliedOpsAction()),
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
