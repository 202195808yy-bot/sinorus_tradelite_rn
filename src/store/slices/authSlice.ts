import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_SERVER_URL, setAuthTokens, setServerBaseUrl } from '../../services/apiClient';
import { tradeApi } from '../../services/tradeApi';
import { Lang, UserRole } from '../../types/models';

export interface AuthState {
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
  isLoggedIn: false,
  lang: 'ru',
  role: 'R1_BUYER',
  userDisplayName: 'Иван Иванов',
  activeOrg: 'ru_buyer',
  serverUrl: DEFAULT_SERVER_URL,
  apiOnline: false,
  apiLatencyMs: null,
};

export const pingServerThunk = createAsyncThunk('auth/pingServer', async () => {
  return await tradeApi.checkHealth();
});

export const loginWithApiThunk = createAsyncThunk(
  'auth/loginWithApi',
  async ({ email, password }: { email: string; password: string }) => {
    try {
      const data = await tradeApi.login(email, password);
      return {
        mode: 'live' as const,
        fullName: data.user?.full_name || 'Иван Иванов',
      };
    } catch {
      return {
        mode: 'offline' as const,
        fullName: 'Иван Иванов',
      };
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
    },
    setLang(state, action: PayloadAction<Lang>) {
      state.lang = action.payload;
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
    },
    logout(state) {
      setAuthTokens(null, null);
      state.isLoggedIn = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(pingServerThunk.fulfilled, (state, action) => {
        state.apiOnline = action.payload.online;
        state.apiLatencyMs = action.payload.online ? action.payload.latencyMs : null;
      })
      .addCase(loginWithApiThunk.fulfilled, (state, action) => {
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
