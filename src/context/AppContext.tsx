import React, { createContext, useContext, useState } from 'react';
import { CATALOG_SKUS, INITIAL_SYNC_QUEUE } from '../data/mockData';
import { CatalogSku, Lang, SyncOperation, UserRole } from '../types/models';

interface AppState {
  isLoggedIn: boolean;
  setIsLoggedIn: (v: boolean) => void;
  lang: Lang;
  toggleLang: () => void;
  setLang: (l: Lang) => void;
  role: UserRole;
  setRole: (r: UserRole) => void;
  activeOrg: 'ru_buyer' | 'cn_supplier';
  setActiveOrg: (org: 'ru_buyer' | 'cn_supplier') => void;
  selectedSku: CatalogSku;
  setSelectedSku: (sku: CatalogSku) => void;
  syncQueue: SyncOperation[];
  addSyncOp: (op: SyncOperation) => void;
  resolveConflict: (id: string, strategy: 'server' | 'local') => void;
  clearSyncQueue: () => void;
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
  const [activeOrg, setActiveOrg] = useState<'ru_buyer' | 'cn_supplier'>('ru_buyer');
  const [selectedSku, setSelectedSku] = useState<CatalogSku>(CATALOG_SKUS[0]);
  const [syncQueue, setSyncQueue] = useState<SyncOperation[]>(INITIAL_SYNC_QUEUE);

  const toggleLang = () => setLang((prev) => (prev === 'zh' ? 'ru' : 'zh'));
  const addSyncOp = (op: SyncOperation) => setSyncQueue((prev) => [op, ...prev]);
  const resolveConflict = (id: string) =>
    setSyncQueue((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'applied' } : it)));
  const clearSyncQueue = () =>
    setSyncQueue((prev) => prev.map((it) => ({ ...it, status: 'applied' })));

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
        activeOrg,
        setActiveOrg,
        selectedSku,
        setSelectedSku,
        syncQueue,
        addSyncOp,
        resolveConflict,
        clearSyncQueue,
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
