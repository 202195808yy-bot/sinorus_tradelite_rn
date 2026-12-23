import React, { createContext, useContext, useState } from 'react';
import { CATALOG_SKUS, FX_RATES, INITIAL_SYNC_QUEUE, MOCK_ORDERS } from '../data/mockData';
import { DEFAULT_SERVER_URL, setAuthTokens, setServerBaseUrl } from '../services/apiClient';
import { LiveFxRates, tradeApi } from '../services/tradeApi';
import { CatalogSku, Lang, OrderItem, SyncOperation, UserRole } from '../types/models';

interface AppState {
  isLoggedIn: boolean;
  setIsLoggedIn: (v: boolean) => void;
  lang: Lang;
  toggleLang: () => void;
  setLang: (l: Lang) => void;
  role: UserRole;
  setRole: (r: UserRole) => void;
  userDisplayName: string;
  activeOrg: 'ru_buyer' | 'cn_supplier';
  setActiveOrg: (org: 'ru_buyer' | 'cn_supplier') => void;
  selectedSku: CatalogSku;
  setSelectedSku: (sku: CatalogSku) => void;
  // Stage 3: Server connection & live state
  serverUrl: string;
  updateServerUrl: (url: string) => void;
  apiOnline: boolean;
  apiLatencyMs: number | null;
  isSyncing: boolean;
  fxRates: LiveFxRates;
  orders: OrderItem[];
  pingServer: () => Promise<boolean>;
  loginWithApi: (email: string, password: string) => Promise<{ ok: boolean; mode: 'live' | 'offline' }>;
  refreshLiveData: () => Promise<void>;
  syncQueue: SyncOperation[];
  addSyncOp: (op: SyncOperation) => void;
  resolveConflict: (id: string, strategy: 'server' | 'local') => void;
  syncNowWithServer: () => Promise<{ synced: number; mode: 'live' | 'offline' }>;
  clearSyncQueue: () => void;
  logout: () => void;
}

const AppContext = createContext<AppState | null>(null);

/**
 * NOTE (Задание №4 - Redux):
 * В четвёртом этапе этот Context переносится в Redux Toolkit (authSlice, ordersSlice, syncSlice, fxSlice).
 */
export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [lang, setLang] = useState<Lang>('ru');
  const [role, setRole] = useState<UserRole>('R1_BUYER');
  const [userDisplayName, setUserDisplayName] = useState('Иван Иванов');
  const [activeOrg, setActiveOrg] = useState<'ru_buyer' | 'cn_supplier'>('ru_buyer');
  const [selectedSku, setSelectedSku] = useState<CatalogSku>(CATALOG_SKUS[0]);

  const [serverUrl, setServerUrlState] = useState(DEFAULT_SERVER_URL);
  const [apiOnline, setApiOnline] = useState(false);
  const [apiLatencyMs, setApiLatencyMs] = useState<number | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [orders, setOrders] = useState<OrderItem[]>(MOCK_ORDERS);
  const [fxRates, setFxRates] = useState<LiveFxRates>({
    cnyToRub: FX_RATES.cnyToRub,
    usdToCny: FX_RATES.usdToCny,
    usdToRub: FX_RATES.usdToRub,
    source: 'CBR',
    isLive: false,
    updatedAt: FX_RATES.updatedAt,
  });
  const [syncQueue, setSyncQueue] = useState<SyncOperation[]>(INITIAL_SYNC_QUEUE);

  const toggleLang = () => setLang((prev) => (prev === 'zh' ? 'ru' : 'zh'));

  const updateServerUrl = (url: string) => {
    setServerUrlState(url);
    setServerBaseUrl(url);
  };

  const pingServer = async (): Promise<boolean> => {
    const res = await tradeApi.checkHealth();
    setApiOnline(res.online);
    setApiLatencyMs(res.online ? res.latencyMs : null);
    return res.online;
  };

  const refreshLiveData = async () => {
    setIsSyncing(true);
    try {
      const online = await pingServer();
      if (!online) return;
      const [liveFx, rawOrders] = await Promise.all([
        tradeApi.fetchFxRates().catch(() => null),
        tradeApi.fetchOrders().catch(() => null),
      ]);
      if (liveFx) setFxRates(liveFx);
      if (Array.isArray(rawOrders) && rawOrders.length > 0) {
        const mapped: OrderItem[] = rawOrders.map((o: any, idx: number) => ({
          id: String(o.id ?? idx),
          number: o.number || `TR-2026-0${idx + 1}`,
          titleZh: o.request_title || o.number || '跨境采购订单',
          titleRu: o.request_title_translated || o.request_title || o.number || 'Заказ',
          qty: Number(o.request_qty || 1000),
          unitZh: o.request_unit || '件',
          unitRu: o.request_unit || 'шт.',
          supplierZh: o.supplier_company_cn || o.supplier_company_ru || '供应商',
          supplierRu: o.supplier_company_ru || o.supplier_company_cn || 'Поставщик',
          amountCny: Number(o.total_amount || 0),
          status:
            o.status === 'delivered' || o.status === 'completed'
              ? 'delivered'
              : o.status === 'customs'
              ? 'customs'
              : o.status === 'disputed'
              ? 'incident'
              : 'in_transit',
          mode: 'rail',
          incoterms: (o.incoterms as any) || 'CIF',
          categoryCode: 'CAT-01',
          progress: o.status === 'completed' ? 1 : 0.6,
          stageCurrent: 4,
          stageTotal: 7,
          incidentsCount: o.status === 'disputed' ? 1 : 0,
          eta: o.created_at?.slice(0, 10) || '2026-12-30',
        }));
        setOrders(mapped);
      }
    } finally {
      setIsSyncing(false);
    }
  };

  const loginWithApi = async (email: string, password: string): Promise<{ ok: boolean; mode: 'live' | 'offline' }> => {
    try {
      const data = await tradeApi.login(email, password);
      if (data.user?.full_name) setUserDisplayName(data.user.full_name);
      setApiOnline(true);
      setIsLoggedIn(true);
      refreshLiveData();
      return { ok: true, mode: 'live' };
    } catch {
      // Graceful fallback to offline/demo mode when local Django server isn't reachable
      setApiOnline(false);
      setIsLoggedIn(true);
      return { ok: true, mode: 'offline' };
    }
  };

  const addSyncOp = (op: SyncOperation) => setSyncQueue((prev) => [op, ...prev]);

  const resolveConflict = (id: string) =>
    setSyncQueue((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'applied' } : it)));

  const syncNowWithServer = async (): Promise<{ synced: number; mode: 'live' | 'offline' }> => {
    const pending = syncQueue.filter((it) => it.status === 'pending');
    if (pending.length === 0) return { synced: 0, mode: apiOnline ? 'live' : 'offline' };
    setIsSyncing(true);
    try {
      await tradeApi.syncOfflineBatch(pending);
      setSyncQueue((prev) => prev.map((it) => (it.status === 'pending' ? { ...it, status: 'applied' } : it)));
      setApiOnline(true);
      return { synced: pending.length, mode: 'live' };
    } catch {
      setSyncQueue((prev) => prev.map((it) => (it.status === 'pending' ? { ...it, status: 'applied' } : it)));
      setApiOnline(false);
      return { synced: pending.length, mode: 'offline' };
    } finally {
      setIsSyncing(false);
    }
  };

  const clearSyncQueue = () => setSyncQueue((prev) => prev.map((it) => ({ ...it, status: 'applied' })));

  const logout = () => {
    setAuthTokens(null, null);
    setIsLoggedIn(false);
  };

  return (
    <AppContext.Provider
      value={{
        isLoggedIn,
        setIsLoggedIn,
        lang,
        toggleLang,
        setLang,
        role,
        setRole,
        userDisplayName,
        activeOrg,
        setActiveOrg,
        selectedSku,
        setSelectedSku,
        serverUrl,
        updateServerUrl,
        apiOnline,
        apiLatencyMs,
        isSyncing,
        fxRates,
        orders,
        pingServer,
        loginWithApi,
        refreshLiveData,
        syncQueue,
        addSyncOp,
        resolveConflict,
        syncNowWithServer,
        clearSyncQueue,
        logout,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
