import * as SecureStore from 'expo-secure-store';
import { CustomTodoItem, Lang, SyncOperation } from '../types/models';

const KEYS = {
  ACCESS: 'sinorus_jwt_access',
  REFRESH: 'sinorus_jwt_refresh',
  SERVER_URL: 'sinorus_server_url',
  LANG: 'sinorus_lang',
  USER_NAME: 'sinorus_user_name',
  CACHED_PROFILE: 'sinorus_cached_profile',
  SYNC_QUEUE: 'sinorus_sync_queue',
  BIOMETRIC_CREDS: 'sinorus_bio_creds',
  DONE_TODOS: 'sinorus_done_todos',
  CUSTOM_TODOS: 'sinorus_custom_todos',
  READ_THREADS: 'sinorus_read_threads',
  INCIDENT_PHOTOS: 'sinorus_incident_photos',
  SCANNED_CARTONS: 'sinorus_scanned_cartons',
  TARGET_BOXES: 'sinorus_target_boxes',
};

export interface CachedAuthProfile {
  fullName: string;
  email: string;
  role: string;
  companyId: number | null;
  companyNameRu: string;
  companyNameCn: string;
}

// In-memory fallback so storage never crashes in Expo Go / Web / Simulator
const memStore = new Map<string, string>();

async function safeSet(key: string, val: string) {
  memStore.set(key, val);
  try {
    await SecureStore.setItemAsync(key, val);
  } catch {
    // Fallback silently to in-memory store when native SecureStore is unavailable
  }
}

async function safeGet(key: string): Promise<string | null> {
  try {
    const val = await SecureStore.getItemAsync(key);
    if (val !== null) {
      memStore.set(key, val);
      return val;
    }
  } catch {
    // Fallback to in-memory store
  }
  return memStore.get(key) ?? null;
}

async function safeDelete(key: string) {
  memStore.delete(key);
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore
  }
}

export const storage = {
  async saveTokens(access: string, refresh?: string | null) {
    await safeSet(KEYS.ACCESS, access);
    if (refresh) await safeSet(KEYS.REFRESH, refresh);
  },

  async loadTokens(): Promise<{ access: string | null; refresh: string | null }> {
    const [access, refresh] = await Promise.all([safeGet(KEYS.ACCESS), safeGet(KEYS.REFRESH)]);
    return { access, refresh };
  },

  async clearTokens() {
    await Promise.all([safeDelete(KEYS.ACCESS), safeDelete(KEYS.REFRESH)]);
  },

  async saveServerUrl(url: string) {
    await safeSet(KEYS.SERVER_URL, url);
  },

  async loadServerUrl(): Promise<string | null> {
    return await safeGet(KEYS.SERVER_URL);
  },

  async saveLang(lang: Lang) {
    await safeSet(KEYS.LANG, lang);
  },

  async loadLang(): Promise<Lang | null> {
    const val = await safeGet(KEYS.LANG);
    return val === 'zh' || val === 'ru' ? val : null;
  },

  async saveUserName(name: string) {
    await safeSet(KEYS.USER_NAME, name);
  },

  async loadUserName(): Promise<string | null> {
    return await safeGet(KEYS.USER_NAME);
  },

  async saveCachedProfile(profile: CachedAuthProfile) {
    await safeSet(KEYS.CACHED_PROFILE, JSON.stringify(profile));
  },

  async loadCachedProfile(): Promise<CachedAuthProfile | null> {
    const raw = await safeGet(KEYS.CACHED_PROFILE);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.role === 'string') {
        return {
          fullName: typeof parsed.fullName === 'string' ? parsed.fullName : '',
          email: typeof parsed.email === 'string' ? parsed.email : '',
          role: parsed.role,
          companyId: typeof parsed.companyId === 'number' ? parsed.companyId : null,
          companyNameRu: typeof parsed.companyNameRu === 'string' ? parsed.companyNameRu : '',
          companyNameCn: typeof parsed.companyNameCn === 'string' ? parsed.companyNameCn : '',
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  async clearCachedProfile() {
    await safeDelete(KEYS.CACHED_PROFILE);
  },

  async saveSyncQueue(queue: SyncOperation[]) {
    const serialized = JSON.stringify(queue);
    if (serialized.length < 1900) {
      await safeSet(KEYS.SYNC_QUEUE, serialized);
    } else {
      memStore.set(KEYS.SYNC_QUEUE, serialized);
    }
  },

  async saveScannedCartons(items: any[]) {
    const serialized = JSON.stringify(items);
    memStore.set(KEYS.SCANNED_CARTONS, serialized);
    if (serialized.length < 1900) {
      await safeSet(KEYS.SCANNED_CARTONS, serialized);
    } else {
      // Persist latest items that fit SecureStore 2KB limit across cold restarts
      const compact = JSON.stringify(items.slice(0, 12));
      if (compact.length < 1900) {
        await safeSet(KEYS.SCANNED_CARTONS, compact);
      }
    }
  },

  async loadScannedCartons(): Promise<any[]> {
    const inMem = memStore.get(KEYS.SCANNED_CARTONS);
    const raw = inMem ?? (await safeGet(KEYS.SCANNED_CARTONS));
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  async saveTargetBoxes(map: Record<string, number>) {
    const serialized = JSON.stringify(map);
    memStore.set(KEYS.TARGET_BOXES, serialized);
    if (serialized.length < 1900) {
      await safeSet(KEYS.TARGET_BOXES, serialized);
    }
  },

  async loadTargetBoxes(): Promise<Record<string, number>> {
    const inMem = memStore.get(KEYS.TARGET_BOXES);
    const raw = inMem ?? (await safeGet(KEYS.TARGET_BOXES));
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  },

  async loadSyncQueue(): Promise<SyncOperation[] | null> {
    const raw = await safeGet(KEYS.SYNC_QUEUE);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },

  async saveBiometricCreds(email: string, password: string) {
    await safeSet(KEYS.BIOMETRIC_CREDS, JSON.stringify({ email, password }));
  },

  async loadBiometricCreds(): Promise<{ email: string; password: string } | null> {
    const raw = await safeGet(KEYS.BIOMETRIC_CREDS);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.email === 'string' && typeof parsed.password === 'string') {
        return { email: parsed.email, password: parsed.password };
      }
      return null;
    } catch {
      return null;
    }
  },

  async clearBiometricCreds() {
    await safeDelete(KEYS.BIOMETRIC_CREDS);
  },

  async saveReadThreads(map: Record<string, string>) {
    await safeSet(KEYS.READ_THREADS, JSON.stringify(map));
  },

  async loadReadThreads(): Promise<Record<string, string>> {
    const raw = await safeGet(KEYS.READ_THREADS);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  },

  async saveIncidentPhoto(incidentId: string, uri: string) {
    const map = await this.loadIncidentPhotos();
    map[incidentId] = uri;
    // Keep latest 15 photo URIs within SecureStore size limit
    const entries = Object.entries(map).slice(-15);
    await safeSet(KEYS.INCIDENT_PHOTOS, JSON.stringify(Object.fromEntries(entries)));
  },

  async loadIncidentPhotos(): Promise<Record<string, string>> {
    const raw = await safeGet(KEYS.INCIDENT_PHOTOS);
    if (!raw) return {};
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  },

  async saveCompletedTodos(ids: string[]) {
    const serialized = JSON.stringify(ids.slice(0, 60));
    if (serialized.length < 1900) {
      await safeSet(KEYS.DONE_TODOS, serialized);
    } else {
      memStore.set(KEYS.DONE_TODOS, serialized);
    }
  },

  async loadCompletedTodos(): Promise<string[]> {
    const raw = await safeGet(KEYS.DONE_TODOS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  },

  async saveCustomTodos(items: CustomTodoItem[]) {
    const serialized = JSON.stringify(items.slice(0, 30));
    if (serialized.length < 1900) {
      await safeSet(KEYS.CUSTOM_TODOS, serialized);
    } else {
      memStore.set(KEYS.CUSTOM_TODOS, serialized);
    }
  },

  async loadCustomTodos(): Promise<CustomTodoItem[]> {
    const raw = await safeGet(KEYS.CUSTOM_TODOS);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },
};
