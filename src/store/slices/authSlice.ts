import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_SERVER_URL, setAuthTokens, setServerBaseUrl } from '../../services/apiClient';
import { storage } from '../../services/storage';
import { tradeApi } from '../../services/tradeApi';
import { Lang, UserRole } from '../../types/models';

export interface AuthState {
  isHydrated: boolean;
  isLoggedIn: boolean;
  lang: Lang;
  role: UserRole;
  userDisplayName: string;
  activeOrg: 'ru_buyer' | 'cn_supplier';
  serverUrl: string;
  apiOnline: boolean;
  apiLatencyMs: number | null;
}

const initialState: AuthState = {
  isHydrated: false,
  isLoggedIn: false,
  lang: 'ru',
  role: 'R1_BUYER',
  userDisplayName: 'Иван Иванов',
  activeOrg: 'ru_buyer',
  serverUrl: DEFAULT_SERVER_URL,
  apiOnline: false,
  apiLatencyMs: null,
};

export const hydrateSessionThunk = createAsyncThunk('auth/hydrateSession', async () => {
  const [tokens, savedUrl, savedLang, savedName] = await Promise.all([
    storage.loadTokens(),
    storage.loadServerUrl(),
    storage.loadLang(),
    storage.loadUserName(),
  ]);
  if (savedUrl) setServerBaseUrl(savedUrl);
  if (tokens.access) setAuthTokens(tokens.access, tokens.refresh);
  return {
    hasToken: Boolean(tokens.access),
    serverUrl: savedUrl || DEFAULT_SERVER_URL,
    lang: savedLang || ('ru' as Lang),
    userDisplayName: savedName || 'Иван Иванов',
  };
});

export const pingServerThunk = createAsyncThunk('auth/pingServer', async () => {
  return await tradeApi.checkHealth();
});

export const loginWithApiThunk = createAsyncThunk(
  'auth/loginWithApi',
  async ({ email, password }: { email: string; password: string }, { rejectWithValue }) => {
    try {
      const data = await tradeApi.login(email, password);
      const fullName = data.user?.full_name || 'Иван Иванов';
      await Promise.all([
        storage.saveUserName(fullName),
        storage.saveBiometricCreds(email, password),
      ]);
      return { mode: 'live' as const, fullName };
    } catch (err: any) {
      if (err?.response) {
        const status = err.response.status;
        const detail =
          err.response.data?.detail ||
          err.response.data?.error ||
          (status === 401 || status === 400
            ? 'INVALID_CREDENTIALS'
            : `HTTP_${status}`);
        return rejectWithValue({ kind: 'auth' as const, status, message: String(detail) });
      }
      return rejectWithValue({ kind: 'network' as const, status: 0, message: 'NETWORK_UNREACHABLE' });
    }
  }
);

export const loginWithOtpThunk = createAsyncThunk(
  'auth/loginWithOtp',
  async ({ email, otpCode }: { email: string; otpCode: string }, { rejectWithValue }) => {
    try {
      const data = await tradeApi.verifyOtp(email, otpCode);
      const fullName = data.user?.full_name || 'Иван Иванов';
      await storage.saveUserName(fullName);
      return { mode: 'live' as const, fullName };
    } catch (err: any) {
      if (err?.response) {
        const status = err.response.status;
        const detail = err.response.data?.detail || err.response.data?.error || 'INVALID_OTP';
        return rejectWithValue({ kind: 'auth' as const, status, message: String(detail) });
      }
      return rejectWithValue({ kind: 'network' as const, status: 0, message: 'NETWORK_UNREACHABLE' });
    }
  }
);

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setIsLoggedIn(state, action: PayloadAction<boolean>) {
      state.isLoggedIn = action.payload;
    },
    toggleLang(state) {
      state.lang = state.lang === 'zh' ? 'ru' : 'zh';
      storage.saveLang(state.lang).catch(() => {});
    },
    setLang(state, action: PayloadAction<Lang>) {
      state.lang = action.payload;
      storage.saveLang(action.payload).catch(() => {});
    },
    setRole(state, action: PayloadAction<UserRole>) {
      state.role = action.payload;
    },
    setActiveOrg(state, action: PayloadAction<'ru_buyer' | 'cn_supplier'>) {
      state.activeOrg = action.payload;
    },
    updateServerUrl(state, action: PayloadAction<string>) {
      state.serverUrl = action.payload;
      setServerBaseUrl(action.payload);
      storage.saveServerUrl(action.payload).catch(() => {});
    },
    logout(state) {
      setAuthTokens(null, null);
      storage.clearTokens().catch(() => {});
      state.isLoggedIn = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateSessionThunk.fulfilled, (state, action) => {
        state.isHydrated = true;
        state.serverUrl = action.payload.serverUrl;
        state.lang = action.payload.lang;
        state.userDisplayName = action.payload.userDisplayName;
        if (action.payload.hasToken) {
          state.isLoggedIn = true;
        }
      })
      .addCase(hydrateSessionThunk.rejected, (state) => {
        state.isHydrated = true;
      })
      .addCase(pingServerThunk.fulfilled, (state, action) => {
        state.apiOnline = action.payload.online;
        state.apiLatencyMs = action.payload.online ? action.payload.latencyMs : null;
      })
      .addCase(loginWithApiThunk.fulfilled, (state, action) => {
        state.userDisplayName = action.payload.fullName;
        state.apiOnline = action.payload.mode === 'live';
        state.isLoggedIn = true;
      })
      .addCase(loginWithOtpThunk.fulfilled, (state, action) => {
        state.userDisplayName = action.payload.fullName;
        state.apiOnline = action.payload.mode === 'live';
        state.isLoggedIn = true;
      });
  },
});

export const {
  setIsLoggedIn,
  toggleLang,
  setLang,
  setRole,
  setActiveOrg,
  updateServerUrl,
  logout,
} = authSlice.actions;

export default authSlice.reducer;
