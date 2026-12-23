import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Lang, SyncOperation } from '../types/models';

const KEYS = {
  ACCESS: 'sinorus_jwt_access',
  REFRESH: 'sinorus_jwt_refresh',
  SERVER_URL: 'sinorus_server_url',
  LANG: 'sinorus_lang',
  USER_NAME: 'sinorus_user_name',
  SYNC_QUEUE: 'sinorus_sync_queue',
};

async function secureSet(key: string, val: string) {
  try {
    await SecureStore.setItemAsync(key, val);
  } catch {
    await AsyncStorage.setItem(key, val);
  }
}

async function secureGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return await AsyncStorage.getItem(key);
  }
}

async function secureDelete(key: string) {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    await AsyncStorage.removeItem(key);
  }
}

export const storage = {
  async saveTokens(access: string, refresh?: string | null) {
    await secureSet(KEYS.ACCESS, access);
    if (refresh) await secureSet(KEYS.REFRESH, refresh);
  },

  async loadTokens(): Promise<{ access: string | null; refresh: string | null }> {
    const [access, refresh] = await Promise.all([secureGet(KEYS.ACCESS), secureGet(KEYS.REFRESH)]);
    return { access, refresh };
  },

  async clearTokens() {
    await Promise.all([secureDelete(KEYS.ACCESS), secureDelete(KEYS.REFRESH)]);
  },

  async saveServerUrl(url: string) {
    await AsyncStorage.setItem(KEYS.SERVER_URL, url);
  },

  async loadServerUrl(): Promise<string | null> {
    return await AsyncStorage.getItem(KEYS.SERVER_URL);
  },

  async saveLang(lang: Lang) {
    await AsyncStorage.setItem(KEYS.LANG, lang);
  },

  async loadLang(): Promise<Lang | null> {
    const val = await AsyncStorage.getItem(KEYS.LANG);
    return val === 'zh' || val === 'ru' ? val : null;
  },

  async saveUserName(name: string) {
    await AsyncStorage.setItem(KEYS.USER_NAME, name);
  },

  async loadUserName(): Promise<string | null> {
    return await AsyncStorage.getItem(KEYS.USER_NAME);
  },

  async saveSyncQueue(queue: SyncOperation[]) {
    await AsyncStorage.setItem(KEYS.SYNC_QUEUE, JSON.stringify(queue));
  },

  async loadSyncQueue(): Promise<SyncOperation[] | null> {
    const raw = await AsyncStorage.getItem(KEYS.SYNC_QUEUE);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  },
};
