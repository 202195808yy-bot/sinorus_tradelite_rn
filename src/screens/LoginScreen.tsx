import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { useApp } from '../context/AppContext';
import { localizeApiMessage } from '../i18n/translations';
import { DEFAULT_SERVER_URL } from '../services/apiClient';
import { storage } from '../services/storage';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { UserRole } from '../types/models';

const DEMO_ACCOUNTS: { role: UserRole; email: string; zh: string; ru: string; color: string; bg: string }[] = [
  { role: 'R1_BUYER', email: 'buyer_ivan@tradelite.local', zh: 'R1 采购商', ru: 'R1 Закупщик', color: THEME.colors.primary, bg: THEME.colors.highlightBg },
  { role: 'R2_SUPPLIER', email: 'supplier_li@tradelite.local', zh: 'R2 供应商', ru: 'R2 Поставщик', color: THEME.colors.success, bg: THEME.colors.successBg },
  { role: 'R3_LOGISTICS', email: 'logistics_sergey@tradelite.local', zh: 'R3 物流商', ru: 'R3 Логист', color: THEME.colors.rail, bg: THEME.colors.railBg },
  { role: 'R4_CUSTOMS', email: 'customs_elena@tradelite.local', zh: 'R4 报关员', ru: 'R4 Таможня', color: THEME.colors.air, bg: THEME.colors.airBg },
  { role: 'R5_FINANCE', email: 'finance_olga@tradelite.local', zh: 'R5 俄方财务', ru: 'R5 Финансы (РФ)', color: THEME.colors.warning, bg: THEME.colors.warningBg },
  { role: 'R5_FINANCE', email: 'finance_zhou@tradelite.local', zh: 'R5 中方财务(多组织)', ru: 'R5 Финансы (КНР)', color: THEME.colors.warning, bg: THEME.colors.warningBg },
  { role: 'R6_ADMIN', email: 'admin_yao@tradelite.local', zh: 'R6 管理员', ru: 'R6 Админ', color: THEME.colors.error, bg: THEME.colors.errorBg },
];

const SERVER_PRESETS = [
  { labelZh: '☁ 云端线上', labelRu: '☁ Облако', url: DEFAULT_SERVER_URL },
  { labelZh: '💻 本地局域网', labelRu: '💻 Локальная сеть', url: 'http://192.168.0.108:8000' },
  { labelZh: '📱 模拟器', labelRu: '📱 Эмулятор', url: 'http://10.0.2.2:8000' },
];

export const LoginScreen: React.FC = () => {
  const {
    lang,
    setLang,
    role,
    setRole,
    serverUrl,
    updateServerUrl,
    apiOnline,
    apiLatencyMs,
    pingServer,
    loginWithApi,
    loginWithOtp,
    setIsLoggedIn,
  } = useApp();
  const isZh = lang === 'zh';

  const [authTab, setAuthTab] = useState<'password' | 'otp'>('password');
  const [email, setEmail] = useState('buyer_ivan@tradelite.local');
  const [password, setPassword] = useState('TradeLite2026!');
  const [showPwd, setShowPwd] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpHint, setOtpHint] = useState<string | null>(null);
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [showServerPanel, setShowServerPanel] = useState(false);
  const [pinging, setPinging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [lockoutSec, setLockoutSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bioInfo, setBioInfo] = useState<{
    hasHardware: boolean;
    isEnrolled: boolean;
    isFace: boolean;
    boundEmail: string | null;
  }>({ hasHardware: false, isEnrolled: false, isFace: false, boundEmail: null });

  useEffect(() => {
    setUrlInput(serverUrl);
  }, [serverUrl]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [hasHardware, isEnrolled, types, creds] = await Promise.all([
          LocalAuthentication.hasHardwareAsync().catch(() => false),
          LocalAuthentication.isEnrolledAsync().catch(() => false),
          LocalAuthentication.supportedAuthenticationTypesAsync().catch(
            (): LocalAuthentication.AuthenticationType[] => []
          ),
          storage.loadBiometricCreds(),
        ]);
        if (!active) return;
        const isFace =
          types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION) &&
          !types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
        setBioInfo({
          hasHardware,
          isEnrolled,
          isFace,
          boundEmail: creds?.email ?? null,
        });
      } catch {
        // Ignore on unsupported environments
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const timer = setTimeout(() => setOtpCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [otpCooldown]);

  useEffect(() => {
    if (lockoutSec <= 0) return;
    const timer = setTimeout(() => setLockoutSec((s) => Math.max(0, s - 1)), 1000);
    return () => clearTimeout(timer);
  }, [lockoutSec]);

  const handleRequestOtp = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg(isZh ? '请先输入工作邮箱或企业账号' : 'Введите корпоративный e-mail или логин');
      return;
    }
    setErrorMsg(null);
    updateServerUrl(urlInput);
    setOtpCooldown(60);
    try {
      const res = await tradeApi.requestOtp(cleanEmail);
      const demo = res?.demo_otp ? ` (${isZh ? '演示验证码' : 'Демо-код'}: ${res.demo_otp})` : '';
      if (res?.demo_otp) setOtpCode(String(res.demo_otp));
      setOtpHint((isZh ? '验证码已发送，5 分钟内有效' : 'Код отправлен, действует 5 минут') + demo);
    } catch {
      setOtpCode('654321');
      setOtpHint(isZh ? '离线演示验证码已自动填入：654321' : 'Офлайн демо-код заполнен: 654321');
    }
  };

  const handleSubmit = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg(isZh ? '请输入工作邮箱或登录账号' : 'Введите рабочий e-mail');
      return;
    }
    if (authTab === 'password' && password.length < 4) {
      setErrorMsg(isZh ? '请输入有效的登录密码（至少 4 位）' : 'Введите пароль (минимум 4 символа)');
      return;
    }
    if (authTab === 'otp' && otpCode.trim().length < 4) {
      setErrorMsg(isZh ? '请输入 6 位一次性验证码' : 'Введите 6-значный код OTP');
      return;
    }

    setErrorMsg(null);
    setLoading(true);
    updateServerUrl(urlInput);
    const res =
      authTab === 'password'
        ? await loginWithApi(cleanEmail, password)
        : await loginWithOtp(cleanEmail, otpCode.trim());
    setLoading(false);

    if (!res.ok) {
      if (res.errorKind === 'auth') {
        if (res.locked && res.retryAfter && res.retryAfter > 0) {
          setLockoutSec(res.retryAfter);
        }
        setErrorMsg(localizeApiMessage(res.errorMessage || 'INVALID_CREDENTIALS', lang));
      } else {
        setErrorMsg(
          isZh
            ? `无法连接服务器 (${urlInput})，请检查网络或切换离线模式`
            : `Сервер ${urlInput} недоступен. Проверьте сеть.`
        );
        feedback.dialog({
          tone: 'warning',
          title: isZh ? '服务器暂不可达' : 'Сервер недоступен',
          message: isZh
            ? `无法连接到 ${urlInput}（非密码错误）。是否进入离线演示模式？`
            : `Не удалось подключиться к ${urlInput}. Войти в автономный демо-режим?`,
          buttons: [
            { text: isZh ? '取消' : 'Отмена', style: 'cancel' },
            { text: isZh ? '离线演示进入' : 'Офлайн-демо', style: 'primary', onPress: () => setIsLoggedIn(true) },
          ],
        });
      }
    }
  };

  const handlePing = async () => {
    setPinging(true);
    updateServerUrl(urlInput);
    const ok = await pingServer();
    setPinging(false);
    if (ok) {
      setErrorMsg(null);
    }
    feedback.toast(
      ok ? 'success' : 'error',
      ok ? (isZh ? '后端连接正常' : 'Сервер онлайн') : isZh ? '无法连接后端' : 'Сервер недоступен',
      ok ? `${urlInput}/api/v1/health/ · 200 OK` : `${urlInput}/api/v1/health/`
    );
  };

  const handleBiometric = async () => {
    setErrorMsg(null);
    if (!bioInfo.hasHardware) {
      feedback.dialog({
        tone: 'info',
        title: isZh ? '设备不支持生物识别' : 'Биометрия не поддерживается',
        message: isZh ? '当前设备未检测到指纹或面容识别传感器。' : 'На этом устройстве не обнаружен сканер отпечатка или Face ID.',
        buttons: [{ text: isZh ? '知道了' : 'ОК', style: 'primary' }],
      });
      return;
    }
    if (!bioInfo.isEnrolled) {
      feedback.dialog({
        tone: 'warning',
        title: isZh ? '未录入生物识别信息' : 'Биометрия не настроена',
        message: isZh ? '请先在手机「系统设置 → 安全」中录入指纹或面容后再使用。' : 'Сначала добавьте отпечаток пальца или Face ID в настройках устройства.',
        buttons: [{ text: isZh ? '知道了' : 'ОК', style: 'primary' }],
      });
      return;
    }
    const creds = await storage.loadBiometricCreds();
    if (!creds) {
      feedback.dialog({
        tone: 'info',
        title: isZh ? '尚未绑定本机指纹令牌' : 'Аккаунт не привязан',
        message: isZh
          ? '请先使用企业账号和密码成功登录一次，系统将自动加密保存本机指纹令牌。'
          : 'Сначала войдите один раз по паролю — приложение зашифрует и привяжет локальный токен.',
        buttons: [{ text: isZh ? '去密码登录' : 'Войти по паролю', style: 'primary' }],
      });
      return;
    }

    setBioLoading(true);
    try {
      const auth = await LocalAuthentication.authenticateAsync({
        promptMessage: isZh ? '验证指纹 / 面容以登录 SinoRus TradeLite' : 'Подтвердите вход в SinoRus TradeLite',
        cancelLabel: isZh ? '取消' : 'Отмена',
        fallbackLabel: isZh ? '使用系统锁屏密码' : 'Пароль устройства',
        disableDeviceFallback: false,
      });

      if (!auth.success) {
        if (auth.error !== 'user_cancel' && auth.error !== 'system_cancel' && auth.error !== 'app_cancel') {
          setErrorMsg(isZh ? '生物识别验证未通过，请重试或改用密码登录' : 'Биометрическая проверка не пройдена. Повторите или введите пароль.');
        }
        return;
      }

      updateServerUrl(urlInput);
      const res = await loginWithApi(creds.email, creds.password, true);
      if (!res.ok) {
        if (res.errorKind === 'auth') {
          await storage.clearBiometricCreds();
          setBioInfo((prev) => ({ ...prev, boundEmail: null }));
          setErrorMsg(
            isZh
              ? '已绑定的账号密码已失效，请重新使用密码登录以更新指纹令牌'
              : 'Сохранённые учётные данные устарели. Войдите по паролю заново.'
          );
        } else {
          feedback.dialog({
            tone: 'warning',
            title: isZh ? '服务器暂不可达' : 'Сервер недоступен',
            message: isZh
              ? '已通过本机指纹核验，但当前无法连接服务器。是否进入离线演示模式？'
              : 'Биометрия подтверждена, но сервер недоступен. Войти в офлайн-режим?',
            buttons: [
              { text: isZh ? '取消' : 'Отмена', style: 'cancel' },
              { text: isZh ? '离线演示进入' : 'Офлайн-демо', style: 'primary', onPress: () => setIsLoggedIn(true) },
            ],
          });
        }
      }
    } finally {
      setBioLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.wrap} keyboardShouldPersistTaps="handled">
          {/* Top Bar: Security badge + Segmented Language Switch */}
          <View style={styles.topRow}>
            <View style={styles.secPill}>
              <Text style={styles.secText}>🔒 TLS 1.3 · JWT · RBAC</Text>
            </View>
            <View style={styles.langSwitch}>
              <Pressable style={[styles.langBtn, lang === 'ru' && styles.langBtnActive]} onPress={() => setLang('ru')}>
                <Text style={[styles.langText, lang === 'ru' && styles.langTextActive]}>RU</Text>
              </Pressable>
              <Pressable style={[styles.langBtn, lang === 'zh' && styles.langBtnActive]} onPress={() => setLang('zh')}>
                <Text style={[styles.langText, lang === 'zh' && styles.langTextActive]}>中文</Text>
              </Pressable>
            </View>
          </View>

          {/* Brand Header */}
          <View style={styles.brandRow}>
            <View style={styles.logo}>
              <Text style={styles.logoText}>{isZh ? '中·俄' : 'RU·CN'}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>SinoRus TradeLite</Text>
              <Text style={styles.sub}>
                {isZh ? '中俄跨境贸易轻量化协同平台 v2.2' : 'Платформа трансграничной торговли v2.2'}
              </Text>
            </View>
          </View>

          {/* Main Auth Card */}
          <View style={styles.card}>
            {/* Password / OTP Mode Tabs */}
            <View style={styles.tabs}>
              <Pressable
                style={[styles.tabBtn, authTab === 'password' && styles.tabBtnActive]}
                onPress={() => {
                  setAuthTab('password');
                  setErrorMsg(null);
                }}
              >
                <Text style={[styles.tabText, authTab === 'password' && styles.tabTextActive]}>
                  {isZh ? '企业密码登录' : 'Пароль'}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.tabBtn, authTab === 'otp' && styles.tabBtnActive]}
                onPress={() => {
                  setAuthTab('otp');
                  setErrorMsg(null);
                }}
              >
                <Text style={[styles.tabText, authTab === 'otp' && styles.tabTextActive]}>
                  {isZh ? '一次性验证码 (OTP)' : 'Одноразовый код OTP'}
                </Text>
              </Pressable>
            </View>

            {errorMsg && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>⚠ {errorMsg}</Text>
              </View>
            )}

            <Text style={styles.label}>{isZh ? '工作邮箱 / 企业账号' : 'Корпоративный e-mail / логин'}</Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={(v) => {
                setEmail(v);
                if (errorMsg) setErrorMsg(null);
              }}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="ivan.buyer@tradelite.ru"
              placeholderTextColor={THEME.colors.textMuted}
            />

            {authTab === 'password' ? (
              <>
                <View style={styles.rowBetween}>
                  <Text style={styles.label}>{isZh ? '登录密码' : 'Пароль'}</Text>
                  <Pressable
                    onPress={() =>
                      feedback.dialog({
                        tone: 'info',
                        title: isZh ? '重置企业密码' : 'Восстановление пароля',
                        message: isZh
                          ? '请切换至「一次性验证码 (OTP)」登录，或联系企业管理员 (R6) 重置。'
                          : 'Используйте вход по коду OTP или обратитесь к администратору (R6).',
                        buttons: [{ text: isZh ? '知道了' : 'ОК', style: 'primary' }],
                      })
                    }
                  >
                    <Text style={styles.forgotLink}>{isZh ? '忘记密码？' : 'Забыли пароль?'}</Text>
                  </Pressable>
                </View>
                <View style={styles.pwdWrap}>
                  <TextInput
                    style={styles.pwdInput}
                    value={password}
                    onChangeText={(v) => {
                      setPassword(v);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    secureTextEntry={!showPwd}
                    placeholder="••••••••••••"
                    placeholderTextColor={THEME.colors.textMuted}
                  />
                  <Pressable style={styles.eyeBtn} onPress={() => setShowPwd((v) => !v)}>
                    <Text style={styles.eyeText}>{showPwd ? '🙈' : '👁'}</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.label}>{isZh ? '6 位一次性验证码（5 分钟有效）' : '6-значный код OTP (5 мин.)'}</Text>
                <View style={styles.otpRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={otpCode}
                    onChangeText={setOtpCode}
                    keyboardType="numeric"
                    maxLength={6}
                    placeholder="654321"
                    placeholderTextColor={THEME.colors.textMuted}
                  />
                  <Pressable
                    style={[styles.otpBtn, otpCooldown > 0 && { opacity: 0.55 }]}
                    disabled={otpCooldown > 0}
                    onPress={handleRequestOtp}
                  >
                    <Text style={styles.otpBtnText}>
                      {otpCooldown > 0
                        ? isZh ? `${otpCooldown} 秒` : `${otpCooldown} с`
                        : isZh ? '获取验证码' : 'Получить'}
                    </Text>
                  </Pressable>
                </View>
                {otpHint && (
                  <View style={styles.infoBox}>
                    <Text style={styles.infoText}>ℹ {otpHint}</Text>
                  </View>
                )}
              </>
            )}

            {lockoutSec > 0 && (
              <View style={styles.errBox}>
                <Text style={styles.errText}>
                  🔒{' '}
                  {isZh
                    ? `企业安全锁定：错误尝试次数过多，请 ${Math.ceil(lockoutSec / 60)} 分钟（${lockoutSec} 秒）后再试`
                    : `Блокировка безопасности: повторите через ${Math.ceil(lockoutSec / 60)} мин. (${lockoutSec} с)`}
                </Text>
              </View>
            )}

            <Pressable
              style={[styles.primaryBtn, (loading || lockoutSec > 0) && { opacity: 0.55 }]}
              onPress={handleSubmit}
              disabled={loading || lockoutSec > 0}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryText}>
                  {authTab === 'password'
                    ? isZh ? '登录系统 →' : 'Войти в систему →'
                    : isZh ? '验证码登录 →' : 'Войти по OTP →'}
                </Text>
              )}
            </Pressable>

            {/* Quick RBAC Role Account Fill */}
            <Text style={styles.subLabel}>
              {isZh ? '演示角色快填（点击自动切换账号）：' : 'Быстрый выбор роли (демо-аккаунты):'}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.roleRow}>
              {DEMO_ACCOUNTS.map((acc) => {
                const act = email.trim().toLowerCase() === acc.email;
                return (
                  <Pressable
                    key={acc.email}
                    style={[
                      styles.roleChip,
                      { backgroundColor: acc.bg, borderColor: act ? acc.color : 'transparent' },
                    ]}
                    onPress={() => {
                      setRole(acc.role);
                      setEmail(acc.email);
                    }}
                  >
                    <Text style={[styles.roleText, { color: acc.color }]}>{isZh ? acc.zh : acc.ru}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>

          {/* Biometric Card (CH-02) */}
          <Pressable
            style={[styles.bioCard, (!bioInfo.hasHardware || !bioInfo.isEnrolled) && styles.bioCardDisabled]}
            onPress={handleBiometric}
            disabled={bioLoading || loading}
          >
            <View style={[styles.bioCircle, (!bioInfo.hasHardware || !bioInfo.isEnrolled) && { backgroundColor: THEME.colors.textMuted }]}>
              {bioLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.bioCheck}>{bioInfo.isFace ? '🙂' : '👆'}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.bioTitle, (!bioInfo.hasHardware || !bioInfo.isEnrolled) && { color: THEME.colors.textSecondary }]}>
                {bioInfo.isFace
                  ? isZh ? '面容识别快速登录 (CH-02)' : 'Вход по Face ID (CH-02)'
                  : isZh ? '指纹识别快速登录 (CH-02)' : 'Вход по отпечатку пальца (CH-02)'}
              </Text>
              <Text style={styles.bioSub}>
                {!bioInfo.hasHardware
                  ? isZh ? '当前设备不支持生物识别硬件' : 'Устройство не поддерживает биометрию'
                  : !bioInfo.isEnrolled
                    ? isZh ? '系统未录入指纹/面容，请先在手机设置中添加' : 'Добавьте отпечаток в настройках телефона'
                    : bioInfo.boundEmail
                      ? isZh ? `已绑定 ${bioInfo.boundEmail} · 点击唤起指纹验证` : `Привязан ${bioInfo.boundEmail} · нажмите для входа`
                      : isZh ? '首次密码登录后自动加密绑定本机指纹令牌' : 'Привяжется после первого входа по паролю'}
              </Text>
            </View>
          </Pressable>

          {/* Collapsible Django Server Panel */}
          <View style={styles.serverCard}>
            <Pressable style={styles.rowBetween} onPress={() => setShowServerPanel((v) => !v)}>
              <Text style={styles.serverSummary}>
                {apiOnline
                  ? isZh ? `● 后端在线 (${apiLatencyMs ?? 0} ms)` : `● API Онлайн (${apiLatencyMs ?? 0} мс)`
                  : isZh ? '⚙ 后端服务器配置（Cloud Run / 局域网）' : '⚙ Настройка сервера Django API'}
              </Text>
              <Text style={styles.expandIcon}>{showServerPanel ? '▴' : '▾'}</Text>
            </Pressable>

            {showServerPanel && (
              <View style={{ gap: 8, marginTop: 8 }}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {SERVER_PRESETS.map((p) => (
                    <Pressable
                      key={p.url}
                      style={[styles.presetChip, urlInput === p.url && styles.presetChipActive]}
                      onPress={() => {
                        setUrlInput(p.url);
                        updateServerUrl(p.url);
                        setErrorMsg(null);
                      }}
                    >
                      <Text style={[styles.presetText, urlInput === p.url && { color: THEME.colors.primary }]}>
                        {isZh ? p.labelZh : p.labelRu}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
                <View style={styles.serverRow}>
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    value={urlInput}
                    onChangeText={(v) => {
                      setUrlInput(v);
                      setErrorMsg(null);
                    }}
                    autoCapitalize="none"
                  />
                  <Pressable style={styles.pingBtn} onPress={handlePing} disabled={pinging}>
                    {pinging ? (
                      <ActivityIndicator size="small" color={THEME.colors.primary} />
                    ) : (
                      <Text style={styles.pingText}>{isZh ? '检测' : 'Проверить'}</Text>
                    )}
                  </Pressable>
                </View>
              </View>
            )}
          </View>

          <Text style={styles.footer}>
            {isZh ? '版本 2.2 · React Native 0.88 / Expo SDK 58 · 152-ФЗ 合规' : 'Версия 2.2 · React Native 0.88 / Expo SDK 58 · 152-ФЗ'}
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: THEME.colors.background },
  wrap: { padding: 18, gap: 12, paddingBottom: 32 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  secPill: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  secText: { fontSize: 10.5, fontWeight: '700', color: THEME.colors.primary },
  langSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 999,
    padding: 3,
  },
  langBtn: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  langBtnActive: { backgroundColor: THEME.colors.primary },
  langText: { fontSize: 11, fontWeight: '700', color: THEME.colors.textSecondary },
  langTextActive: { color: '#FFFFFF' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  logo: { width: 54, height: 54, borderRadius: 15, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  logoText: { color: '#FFF', fontWeight: '800', fontSize: 13.5 },
  title: { fontSize: 21, fontWeight: '800', color: THEME.colors.text },
  sub: { fontSize: 12, color: THEME.colors.textSecondary, marginTop: 2 },
  card: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    gap: 10,
  },
  tabs: { flexDirection: 'row', backgroundColor: THEME.colors.background, borderRadius: 10, padding: 3 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  tabBtnActive: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.highlightBorder },
  tabText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  errBox: { backgroundColor: THEME.colors.errorBg, borderWidth: 1, borderColor: '#FECACA', borderRadius: 9, padding: 9 },
  errText: { fontSize: 12, fontWeight: '600', color: THEME.colors.error },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  label: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  forgotLink: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  input: {
    minHeight: 46,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    fontSize: 14,
    color: THEME.colors.text,
  },
  pwdWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
  },
  pwdInput: { flex: 1, minHeight: 46, paddingHorizontal: 12, fontSize: 14, color: THEME.colors.text },
  eyeBtn: { paddingHorizontal: 12, minHeight: 46, justifyContent: 'center' },
  eyeText: { fontSize: 16 },
  otpRow: { flexDirection: 'row', gap: 8 },
  otpBtn: {
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    justifyContent: 'center',
  },
  otpBtnText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  infoBox: { backgroundColor: THEME.colors.highlightBg, borderRadius: 9, padding: 9 },
  infoText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.primary },
  primaryBtn: {
    minHeight: 50,
    backgroundColor: THEME.colors.primary,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  subLabel: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary, marginTop: 4 },
  roleRow: { gap: 6 },
  roleChip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8, borderWidth: 1.5 },
  roleText: { fontSize: 11, fontWeight: '700' },
  bioCard: {
    backgroundColor: THEME.colors.successBg,
    borderWidth: 1.2,
    borderColor: THEME.colors.success,
    borderRadius: 14,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bioCardDisabled: {
    backgroundColor: THEME.colors.surface,
    borderColor: THEME.colors.border,
  },
  bioCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: THEME.colors.success, alignItems: 'center', justifyContent: 'center' },
  bioCheck: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  bioTitle: { fontSize: 13.5, fontWeight: '800', color: THEME.colors.success },
  bioSub: { fontSize: 11, color: THEME.colors.text, marginTop: 2 },
  serverCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 12,
  },
  serverSummary: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  expandIcon: { fontSize: 14, fontWeight: '700', color: THEME.colors.textSecondary },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  presetChipActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  presetText: { fontSize: 11, fontWeight: '700', color: THEME.colors.textSecondary },
  serverRow: { flexDirection: 'row', gap: 8 },
  pingBtn: { minHeight: 46, paddingHorizontal: 16, borderRadius: 11, backgroundColor: THEME.colors.highlightBg, justifyContent: 'center', alignItems: 'center' },
  pingText: { fontSize: 12.5, fontWeight: '800', color: THEME.colors.primary },
  footer: { textAlign: 'center', fontSize: 11, color: THEME.colors.textMuted, marginTop: 4 },
});
