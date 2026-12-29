import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { mapBackendRole } from '../../i18n/translations';
import { DEFAULT_SERVER_URL, setAuthTokens, setServerBaseUrl } from '../../services/apiClient';
import { storage } from '../../services/storage';
import { BackendOrg, BackendUserProfile, tradeApi } from '../../services/tradeApi';
import { EnterpriseOrg, Lang, UserRole } from '../../types/models';

export interface AuthState {
  isHydrated: boolean;
  isLoggedIn: boolean;
  lang: Lang;
  role: UserRole;
  userDisplayName: string;
  userEmail: string;
  companyId: number | null;
  companyNameRu: string;
  companyNameCn: string;
  permissions: string[];
  organizations: EnterpriseOrg[];
  authMethod: 'password' | 'otp' | 'biometric' | 'org_switch' | 'offline';
  activeOrg: 'ru_buyer' | 'cn_supplier';
  serverUrl: string;
  apiOnline: boolean;
  apiLatencyMs: number | null;
}

const DEFAULT_PERMS_BY_ROLE: Record<UserRole, string[]> = {
  R1_BUYER: ['rfq.create', 'offer.compare', 'order.sign', 'document.upload', 'payment.view', 'chat.send'],
  R2_SUPPLIER: ['offer.create', 'order.execute', 'document.upload', 'chat.send'],
  R3_LOGISTICS: ['shipment.track', 'barcode.scan', 'order.execute', 'document.upload', 'offline.sync'],
  R4_CUSTOMS: ['document.verify', 'order.customs', 'shipment.view'],
  R5_FINANCE: ['payment.confirm', 'order.view', 'document.view'],
  R6_ADMIN: [
    'rfq.create',
    'offer.compare',
    'order.sign',
    'order.execute',
    'shipment.track',
    'barcode.scan',
    'document.verify',
    'payment.confirm',
    'admin.manage',
  ],
};

function mapBackendOrgs(orgs?: BackendOrg[]): EnterpriseOrg[] {
  if (!Array.isArray(orgs)) return [];
  return orgs.map((o) => ({
    companyId: Number(o.company_id),
    nameRu: o.name_ru || '',
    nameCn: o.name_cn || o.name_ru || '',
    country: o.country || 'RU',
    roleCode: mapBackendRole(o.role_code),
    roleNameRu: o.role_name_ru || o.role_code,
    roleNameCn: o.role_name_cn || o.role_code,
    isActive: Boolean(o.is_active),
    isPrimary: Boolean(o.is_primary),
    permissions: Array.isArray(o.permissions) ? o.permissions : [],
  }));
}

interface ParsedEnterpriseSession {
  fullName: string;
  email: string;
  role: UserRole;
  companyId: number | null;
  companyNameRu: string;
  companyNameCn: string;
  permissions: string[];
  organizations: EnterpriseOrg[];
  activeOrg: 'ru_buyer' | 'cn_supplier';
}

function parseProfile(profile?: BackendUserProfile, fallbackRole?: string, fallbackEmail?: string): ParsedEnterpriseSession {
  const role = mapBackendRole(profile?.role_code || fallbackRole);
  const fullName = profile?.full_name || profile?.username || 'Иван Иванов';
  const email = profile?.email || profile?.username || fallbackEmail || 'buyer_ivan@tradelite.local';
  const companyId = profile?.company ?? null;
  const companyNameRu = profile?.company_name_ru || 'ООО «ВладимирТекстиль»';
  const companyNameCn = profile?.company_name_cn || profile?.company_name_ru || '弗拉基米尔纺织';
  const permissions =
    Array.isArray(profile?.permissions) && profile.permissions.length > 0
      ? profile.permissions
      : DEFAULT_PERMS_BY_ROLE[role];
  const organizations = mapBackendOrgs(profile?.organizations);
  const activeOrg: 'ru_buyer' | 'cn_supplier' = role === 'R2_SUPPLIER' ? 'cn_supplier' : 'ru_buyer';
  return { fullName, email, role, companyId, companyNameRu, companyNameCn, permissions, organizations, activeOrg };
}

const initialState: AuthState = {
  isHydrated: false,
  isLoggedIn: false,
  lang: 'ru',
  role: 'R1_BUYER',
  userDisplayName: 'Иван Иванов',
  userEmail: 'buyer_ivan@tradelite.local',
  companyId: null,
  companyNameRu: 'ООО «ВладимирТекстиль»',
  companyNameCn: '弗拉基米尔纺织',
  permissions: DEFAULT_PERMS_BY_ROLE.R1_BUYER,
  organizations: [],
  authMethod: 'offline',
  activeOrg: 'ru_buyer',
  serverUrl: DEFAULT_SERVER_URL,
  apiOnline: false,
  apiLatencyMs: null,
};

export const hydrateSessionThunk = createAsyncThunk('auth/hydrateSession', async () => {
  const [tokens, savedUrl, savedLang, savedName, cachedProfile] = await Promise.all([
    storage.loadTokens(),
    storage.loadServerUrl(),
    storage.loadLang(),
    storage.loadUserName(),
    storage.loadCachedProfile(),
  ]);
  if (savedUrl) setServerBaseUrl(savedUrl);
  if (tokens.access) {
    setAuthTokens(tokens.access, tokens.refresh);
    try {
      const me = await tradeApi.fetchMe();
      const parsed = parseProfile(me);
      await Promise.all([
        storage.saveUserName(parsed.fullName),
        storage.saveCachedProfile({
          fullName: parsed.fullName,
          email: parsed.email,
          role: parsed.role,
          companyId: parsed.companyId,
          companyNameRu: parsed.companyNameRu,
          companyNameCn: parsed.companyNameCn,
        }),
      ]);
      return {
        hasToken: true,
        apiOnline: true,
        serverUrl: savedUrl || DEFAULT_SERVER_URL,
        lang: savedLang || ('ru' as Lang),
        parsed,
      };
    } catch (err: any) {
      // If server explicitly rejected token (401/403) and refresh failed, force re-login
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        setAuthTokens(null, null);
        await Promise.all([storage.clearTokens(), storage.clearCachedProfile()]);
        return {
          hasToken: false,
          apiOnline: true,
          serverUrl: savedUrl || DEFAULT_SERVER_URL,
          lang: savedLang || ('ru' as Lang),
          parsed: null,
        };
      }
      // Network unreachable: restore cached session in offline mode
      const offlineRole = cachedProfile ? mapBackendRole(cachedProfile.role) : 'R1_BUYER';
      const fallback = parseProfile(undefined, offlineRole, cachedProfile?.email);
      return {
        hasToken: true,
        apiOnline: false,
        serverUrl: savedUrl || DEFAULT_SERVER_URL,
        lang: savedLang || ('ru' as Lang),
        parsed: cachedProfile
          ? {
              ...fallback,
              fullName: cachedProfile.fullName || savedName || fallback.fullName,
              email: cachedProfile.email || fallback.email,
              role: offlineRole,
              companyId: cachedProfile.companyId ?? fallback.companyId,
              companyNameRu: cachedProfile.companyNameRu || fallback.companyNameRu,
              companyNameCn: cachedProfile.companyNameCn || fallback.companyNameCn,
              permissions: DEFAULT_PERMS_BY_ROLE[offlineRole],
              activeOrg: offlineRole === 'R2_SUPPLIER' ? ('cn_supplier' as const) : ('ru_buyer' as const),
            }
          : {
              ...fallback,
              fullName: savedName || 'Иван Иванов',
            },
      };
    }
  }
  return {
    hasToken: false,
    apiOnline: false,
    serverUrl: savedUrl || DEFAULT_SERVER_URL,
    lang: savedLang || ('ru' as Lang),
    parsed: null,
  };
});

export const pingServerThunk = createAsyncThunk('auth/pingServer', async () => {
  return await tradeApi.checkHealth();
});

function buildAuthError(err: any, fallbackCode: string) {
  if (err?.response) {
    const status = err.response.status;
    const data = err.response.data || {};
    const detail = data.detail || data.error || (status === 401 || status === 400 ? fallbackCode : `HTTP_${status}`);
    return {
      kind: 'auth' as const,
      status,
      message: String(detail),
      locked: Boolean(data.locked || status === 429),
      retryAfter: typeof data.retry_after === 'number' ? data.retry_after : 0,
      remainingAttempts: typeof data.remaining_attempts === 'number' ? data.remaining_attempts : null,
    };
  }
  return {
    kind: 'network' as const,
    status: 0,
    message: 'NETWORK_UNREACHABLE',
    locked: false,
    retryAfter: 0,
    remainingAttempts: null,
  };
}

export const loginWithApiThunk = createAsyncThunk(
  'auth/loginWithApi',
  async (
    { email, password, viaBiometric }: { email: string; password: string; viaBiometric?: boolean },
    { rejectWithValue }
  ) => {
    try {
      const data = await tradeApi.login(email, password);
      const parsed = parseProfile(data.profile, data.role || data.user?.role_code, email);
      await Promise.all([
        storage.saveUserName(parsed.fullName),
        storage.saveBiometricCreds(email, password),
        storage.saveCachedProfile({
          fullName: parsed.fullName,
          email: parsed.email,
          role: parsed.role,
          companyId: parsed.companyId,
          companyNameRu: parsed.companyNameRu,
          companyNameCn: parsed.companyNameCn,
        }),
      ]);
      return {
        mode: 'live' as const,
        authMethod: (viaBiometric ? 'biometric' : 'password') as AuthState['authMethod'],
        parsed,
      };
    } catch (err: any) {
      return rejectWithValue(buildAuthError(err, 'INVALID_CREDENTIALS'));
    }
  }
);

export const loginWithOtpThunk = createAsyncThunk(
  'auth/loginWithOtp',
  async ({ email, otpCode }: { email: string; otpCode: string }, { rejectWithValue }) => {
    try {
      const data = await tradeApi.verifyOtp(email, otpCode);
      const parsed = parseProfile(data.profile, data.role || data.user?.role_code, email);
      await Promise.all([
        storage.saveUserName(parsed.fullName),
        storage.saveCachedProfile({
          fullName: parsed.fullName,
          email: parsed.email,
          role: parsed.role,
          companyId: parsed.companyId,
          companyNameRu: parsed.companyNameRu,
          companyNameCn: parsed.companyNameCn,
        }),
      ]);
      return {
        mode: 'live' as const,
        authMethod: 'otp' as const,
        parsed,
      };
    } catch (err: any) {
      return rejectWithValue(buildAuthError(err, 'INVALID_OTP'));
    }
  }
);

export const switchOrganizationThunk = createAsyncThunk(
  'auth/switchOrganization',
  async (companyId: number, { rejectWithValue }) => {
    try {
      const data = await tradeApi.switchOrganization(companyId);
      const parsed = parseProfile(data.profile, data.role);
      await Promise.all([
        storage.saveUserName(parsed.fullName),
        storage.saveCachedProfile({
          fullName: parsed.fullName,
          email: parsed.email,
          role: parsed.role,
          companyId: parsed.companyId,
          companyNameRu: parsed.companyNameRu,
          companyNameCn: parsed.companyNameCn,
        }),
      ]);
      return {
        parsed,
        detail: data.detail || '',
      };
    } catch (err: any) {
      return rejectWithValue(buildAuthError(err, 'ORG_SWITCH_FAILED'));
    }
  }
);

function applyParsed(state: AuthState, parsed: ParsedEnterpriseSession) {
  state.userDisplayName = parsed.fullName;
  state.userEmail = parsed.email;
  state.role = parsed.role;
  state.companyId = parsed.companyId;
  state.companyNameRu = parsed.companyNameRu;
  state.companyNameCn = parsed.companyNameCn;
  state.permissions = parsed.permissions;
  state.organizations = parsed.organizations;
  state.activeOrg = parsed.activeOrg;
}

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setIsLoggedIn(state, action: PayloadAction<boolean>) {
      state.isLoggedIn = action.payload;
      if (action.payload && !state.apiOnline) {
        state.authMethod = 'offline';
      }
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
      state.permissions = DEFAULT_PERMS_BY_ROLE[action.payload];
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
      storage.clearCachedProfile().catch(() => {});
      state.isLoggedIn = false;
      state.organizations = [];
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateSessionThunk.fulfilled, (state, action) => {
        state.isHydrated = true;
        state.serverUrl = action.payload.serverUrl;
        state.lang = action.payload.lang;
        state.apiOnline = action.payload.apiOnline;
        if (action.payload.parsed) {
          applyParsed(state, action.payload.parsed);
        }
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
        applyParsed(state, action.payload.parsed);
        state.apiOnline = action.payload.mode === 'live';
        state.authMethod = action.payload.authMethod;
        state.isLoggedIn = true;
      })
      .addCase(loginWithOtpThunk.fulfilled, (state, action) => {
        applyParsed(state, action.payload.parsed);
        state.apiOnline = action.payload.mode === 'live';
        state.authMethod = action.payload.authMethod;
        state.isLoggedIn = true;
      })
      .addCase(switchOrganizationThunk.fulfilled, (state, action) => {
        applyParsed(state, action.payload.parsed);
        state.authMethod = 'org_switch';
        state.apiOnline = true;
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
