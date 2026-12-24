import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, ActivityIndicator, Switch, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { getPermissionLabel, getRoleLabel, localizeApiMessage } from '../i18n/translations';
import { storage } from '../services/storage';
import { THEME } from '../theme/theme';
import { RBAC, UC_MATRIX_SUMMARY } from '../utils/rbac';

export const MoreScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const {
    lang,
    setLang,
    logout,
    role,
    userDisplayName,
    userEmail,
    companyNameCn,
    companyNameRu,
    permissions,
    organizations,
    authMethod,
    switchOrganization,
    syncQueue,
    serverUrl,
    updateServerUrl,
    apiOnline,
    apiLatencyMs,
    pingServer,
  } = useApp();
  const [urlDraft, setUrlDraft] = useState(serverUrl);
  const [bioBoundEmail, setBioBoundEmail] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<number | null>(null);
  const [showPerms, setShowPerms] = useState(false);
  const [showNotifPanel, setShowNotifPanel] = useState(false);
  const [showServerPanel, setShowServerPanel] = useState(false);
  const [showAdminMatrix, setShowAdminMatrix] = useState(false);
  const [showAuditMonitor, setShowAuditMonitor] = useState(false);

  const [notifOrder, setNotifOrder] = useState(true);
  const [notifDoc, setNotifDoc] = useState(true);
  const [notifPay, setNotifPay] = useState(true);
  const [notifQuiet, setNotifQuiet] = useState(false);

  const isZh = lang === 'zh';
  const pendingCount = syncQueue.filter((s) => s.status !== 'applied').length;
  const appliedSyncCount = syncQueue.filter((s) => s.status === 'applied').length;
  const conflictSyncCount = syncQueue.filter((s) => s.status === 'conflict').length;
  const activeNotifCount = [notifOrder, notifDoc, notifPay].filter(Boolean).length;

  const openWebPortal = async (path: string, titleZh: string, titleRu: string) => {
    const cleanBase = serverUrl.replace(/\/+$/, '');
    const url = `${cleanBase}${path}`;
    try {
      await Linking.openURL(url);
    } catch {
      feedback.toast(
        'error',
        isZh ? `无法打开 ${titleZh}` : `Не удалось открыть ${titleRu}`,
        url
      );
    }
  };

  useEffect(() => {
    storage.loadBiometricCreds().then((c) => setBioBoundEmail(c?.email ?? null));
  }, []);

  const authBadgeText = (() => {
    switch (authMethod) {
      case 'password':
        return isZh ? 'JWT · 密码登录' : 'JWT · Пароль';
      case 'otp':
        return isZh ? 'JWT · 验证码登录' : 'JWT · Код OTP';
      case 'biometric':
        return isZh ? 'JWT · 指纹登录' : 'JWT · Биометрия';
      case 'org_switch':
        return isZh ? 'JWT · 已切换组织' : 'JWT · Смена орг.';
      default:
        return isZh ? '离线演示会话' : 'Офлайн-сессия';
    }
  })();

  const avatarInitials = (userDisplayName || 'SR').trim().slice(0, isZh ? 1 : 2).toUpperCase();

  const handleOrgSwitch = async (companyId: number) => {
    setSwitchingId(companyId);
    const res = await switchOrganization(companyId);
    setSwitchingId(null);
    if (res.ok) {
      feedback.toast(
        'success',
        isZh ? '企业组织已切换' : 'Организация переключена',
        localizeApiMessage(res.detail || '', lang) ||
          (isZh ? '已重新签发企业令牌并同步权限' : 'Токен JWT и права обновлены')
      );
    } else {
      feedback.toast(
        'error',
        isZh ? '切换失败' : 'Ошибка переключения',
        localizeApiMessage(res.errorMessage || '', lang)
      );
    }
  };

  const confirmLogout = () => {
    feedback.dialog({
      tone: 'warning',
      title: isZh ? '退出企业账号' : 'Выход из аккаунта',
      message: isZh
        ? '确定要退出当前登录的企业账号吗？已绑定的本机指纹令牌将保留，下次可一键快捷登录。'
        : 'Выйти из текущего корпоративного аккаунта? Биометрический токен сохранится для быстрого входа.',
      buttons: [
        { text: isZh ? '取消' : 'Отмена', style: 'cancel' },
        { text: isZh ? '确认退出' : 'Выйти', style: 'danger', onPress: logout },
      ],
    });
  };

  const modules = [
    { ic: '📦', zh: '中俄商品目录库', ru: 'Каталог товаров', route: 'CatalogPicker', show: RBAC.canCreateRfq(role) || RBAC.canSubmitOffer(role) },
    { ic: '💱', zh: '跨境实时汇率中心', ru: 'Курсы валют ЦБ РФ', route: 'FXCenter', show: RBAC.canViewCommercial(role) },
    { ic: '▤', zh: '报关单证中心', ru: 'Таможенные документы', route: 'Documents', show: RBAC.canAccessDocuments(role) },
    { ic: '🧭', zh: '物流运输追踪', ru: 'Трекинг логистики', route: 'Tracking', show: RBAC.canTrackLogistics(role) },
    { ic: '💳', zh: '跨境结算与对账', ru: 'Расчёты и сверка', route: 'Payments', show: RBAC.canAccessPayments(role) },
    { ic: '⚠', zh: '异常与纠纷中心', ru: 'Инциденты и риски', route: 'Incidents', show: role !== 'R5_FINANCE' },
    {
      ic: '⇅',
      zh: pendingCount > 0 ? `离线同步队列 (${pendingCount} 待发)` : '离线模式与同步',
      ru: pendingCount > 0 ? `Офлайн-очередь (${pendingCount})` : 'Офлайн-синхронизация',
      route: 'OfflineSync',
      show: RBAC.canUseOfflineSync(role),
    },
  ].filter((m) => m.show);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {/* 1. Airy Borderless Header + Inline Segmented Language Switch */}
        <View style={styles.heroRow}>
          <Text style={styles.heroTitle}>{isZh ? '我的' : 'Профиль'}</Text>
          <View style={styles.langSwitch}>
            <Pressable style={[styles.langBtn, lang === 'ru' && styles.langBtnActive]} onPress={() => setLang('ru')}>
              <Text style={[styles.langText, lang === 'ru' && styles.langTextActive]}>RU</Text>
            </Pressable>
            <Pressable style={[styles.langBtn, lang === 'zh' && styles.langBtnActive]} onPress={() => setLang('zh')}>
              <Text style={[styles.langText, lang === 'zh' && styles.langTextActive]}>中文</Text>
            </Pressable>
          </View>
        </View>

        {/* 2. Unified Enterprise Identity & RBAC Card */}
        <View style={styles.profileCard}>
          <View style={styles.profileTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{avatarInitials}</Text>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.name}>{userDisplayName}</Text>
                <StatusPill label={getRoleLabel(role, lang)} variant="primary" />
              </View>
              <Text style={styles.companyLine} numberOfLines={1}>
                🏢 {isZh ? companyNameCn : companyNameRu}
              </Text>
              <Text style={styles.email} numberOfLines={1}>
                {userEmail} · {authBadgeText}
              </Text>
            </View>
          </View>

          {/* Collapsible RBAC Permissions Drawer */}
          <Pressable style={styles.permToggleRow} onPress={() => setShowPerms((v) => !v)}>
            <Text style={styles.permToggleTitle}>
              🔒 {isZh ? `当前角色权限（${permissions.length} 项）` : `Права доступа RBAC (${permissions.length})`}
            </Text>
            <Text style={styles.chevron}>{showPerms ? '收起 ▴' : '展开 ▾'}</Text>
          </Pressable>
          {showPerms && (
            <View style={styles.permWrap}>
              {permissions.map((perm) => (
                <View key={perm} style={styles.permChip}>
                  <Text style={styles.permChipText}>✓ {getPermissionLabel(perm, lang)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* 3. Multi-Organization Switcher (shown whenever user has associated organizations) */}
        {organizations.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {isZh ? '关联企业组织' : 'Корпоративные организации'}
            </Text>
            <View style={styles.groupCard}>
              {organizations.map((org, idx) => (
                <Pressable
                  key={org.companyId}
                  style={[styles.groupRow, idx > 0 && styles.rowBorder, org.isActive && { backgroundColor: '#F8FAFF' }]}
                  disabled={org.isActive || switchingId !== null}
                  onPress={() => handleOrgSwitch(org.companyId)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      {org.country === 'CN' ? '🇨🇳' : '🇷🇺'} {isZh ? org.nameCn : org.nameRu}
                    </Text>
                    <Text style={styles.rowSub}>{getRoleLabel(org.roleCode, lang)}</Text>
                  </View>
                  {switchingId === org.companyId ? (
                    <ActivityIndicator size="small" color={THEME.colors.primary} />
                  ) : org.isActive ? (
                    <StatusPill label={isZh ? '当前' : 'Актив.'} variant="primary" />
                  ) : (
                    <Text style={styles.linkTxt}>{isZh ? '切换 →' : 'Выбрать →'}</Text>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        )}

        {/* 4. Role-Scoped Business Modules */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{isZh ? '业务工作模块' : 'Рабочие модули'}</Text>
          <View style={styles.groupCard}>
            {modules.map((item, idx) => (
              <Pressable
                key={item.route}
                style={[styles.groupRow, idx > 0 && styles.rowBorder]}
                onPress={() => navigation.navigate(item.route)}
              >
                <Text style={styles.rowTitle}>
                  {item.ic}  {isZh ? item.zh : item.ru}
                </Text>
                <Text style={styles.arrow}>›</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* 5. Unified System, Notifications, Biometric & Server Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>{isZh ? '系统与安全设置' : 'Система и безопасность'}</Text>
          <View style={styles.groupCard}>
            {/* Notification Settings (UC-12) */}
            <Pressable style={styles.groupRow} onPress={() => setShowNotifPanel((v) => !v)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>🔔  {isZh ? '通知推送设置' : 'Уведомления'}</Text>
                <Text style={styles.rowSub}>
                  {isZh ? `已开启 ${activeNotifCount}/3 项提醒` : `Включено: ${activeNotifCount}/3`}
                </Text>
              </View>
              <Text style={styles.chevron}>{showNotifPanel ? '▴' : '▾'}</Text>
            </Pressable>
            {showNotifPanel && (
              <View style={styles.subDrawer}>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>{isZh ? '订单阶段与履约提醒' : 'Этапы заказов'}</Text>
                  <Switch value={notifOrder} onValueChange={setNotifOrder} trackColor={{ true: THEME.colors.primary }} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>{isZh ? '单证临期与异常预警' : 'Сроки док. и риски'}</Text>
                  <Switch value={notifDoc} onValueChange={setNotifDoc} trackColor={{ true: THEME.colors.primary }} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>{isZh ? '跨境资金到账提醒' : 'Оплаты и сверка'}</Text>
                  <Switch value={notifPay} onValueChange={setNotifPay} trackColor={{ true: THEME.colors.primary }} />
                </View>
                <View style={styles.switchRow}>
                  <Text style={styles.switchLabel}>{isZh ? '夜间免打扰 (22:00–08:00)' : 'Тихий режим (22:00–08:00)'}</Text>
                  <Switch value={notifQuiet} onValueChange={setNotifQuiet} trackColor={{ true: THEME.colors.primary }} />
                </View>
              </View>
            )}

            {/* Biometric Binding Row */}
            <View style={[styles.groupRow, styles.rowBorder]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>👆  {isZh ? '本机指纹快捷登录' : 'Биометрический вход'}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {bioBoundEmail
                    ? isZh ? `已绑定 ${bioBoundEmail}` : `Привязан ${bioBoundEmail}`
                    : isZh ? '密码登录后自动加密绑定' : 'Привяжется после входа по паролю'}
                </Text>
              </View>
              {bioBoundEmail && (
                <Pressable
                  onPress={async () => {
                    await storage.clearBiometricCreds();
                    setBioBoundEmail(null);
                    feedback.toast(
                      'info',
                      isZh ? '已解除指纹绑定' : 'Биометрия отвязана',
                      isZh ? '本地加密指纹令牌已清除' : 'Локальный токен удалён'
                    );
                  }}
                >
                  <Text style={styles.dangerLink}>{isZh ? '解绑' : 'Отвязать'}</Text>
                </Pressable>
              )}
            </View>

            {/* Collapsible Server Config Row */}
            <Pressable style={[styles.groupRow, styles.rowBorder]} onPress={() => setShowServerPanel((v) => !v)}>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>⚙  {isZh ? '后端服务连接' : 'Подключение к серверу'}</Text>
                <Text style={[styles.rowSub, { color: apiOnline ? THEME.colors.success : THEME.colors.warning }]}>
                  {apiOnline
                    ? isZh ? `● 在线 (${apiLatencyMs ?? 0} ms)` : `● Онлайн (${apiLatencyMs ?? 0} мс)`
                    : isZh ? '● 离线演示模式' : '● Офлайн-режим'}
                </Text>
              </View>
              <Text style={styles.chevron}>{showServerPanel ? '▴' : '▾'}</Text>
            </Pressable>
            {showServerPanel && (
              <View style={styles.subDrawer}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    style={styles.urlInput}
                    value={urlDraft}
                    onChangeText={setUrlDraft}
                    autoCapitalize="none"
                  />
                  <Pressable
                    style={styles.pingBtn}
                    onPress={async () => {
                      updateServerUrl(urlDraft);
                      const ok = await pingServer();
                      feedback.toast(
                        ok ? 'success' : 'error',
                        ok ? (isZh ? '后端连接正常' : 'Сервер онлайн') : isZh ? '后端未连接' : 'Сервер недоступен',
                        `${urlDraft}/api/v1/health/`
                      );
                    }}
                  >
                    <Text style={styles.pingText}>{isZh ? '检测' : 'Тест'}</Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Admin-Only RBAC & 152-ФЗ Compliance (UC-15, P-23) + AuditLog / SyncLog Monitor (UC-16 / UC-17, P-24) */}
            {RBAC.canManageUsers(role) && (
              <>
                <Pressable style={[styles.groupRow, styles.rowBorder]} onPress={() => setShowAdminMatrix((v) => !v)}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: THEME.colors.primary }]}>
                      🛡  {isZh ? 'RBAC 角色与 152-ФЗ 合规 (R6)' : 'RBAC и соответствие 152-ФЗ (R6)'}
                    </Text>
                    <Text style={styles.rowSub}>
                      {isZh ? '6 角色权限边界 · 152-ФЗ 个人数据合规 (P-23)' : '6 ролей RBAC · 152-ФЗ (P-23)'}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>{showAdminMatrix ? '▴' : '▾'}</Text>
                </Pressable>
                {showAdminMatrix && (
                  <View style={styles.subDrawer}>
                    <View style={styles.complianceBar}>
                      <Text style={styles.complianceTxt}>
                        {isZh
                          ? '✓ 152-ФЗ 个人数据本地化合规已启用 · 全链路审计留痕'
                          : '✓ Соответствие 152-ФЗ активно · аудит доступа включён'}
                      </Text>
                      <Pressable
                        onPress={() => openWebPortal('/admin-panel/users/', 'Web 用户与权限台', 'Веб-портал P-23')}
                      >
                        <Text style={styles.linkTxt}>{isZh ? 'Web 门户 (P-23) →' : 'Портал P-23 →'}</Text>
                      </Pressable>
                    </View>
                    {UC_MATRIX_SUMMARY.map((row) => (
                      <View key={row.uc} style={styles.ucRow}>
                        <Text style={styles.ucCode}>{row.uc}</Text>
                        <Text style={styles.ucName} numberOfLines={1}>{isZh ? row.zh : row.ru}</Text>
                        <Text style={styles.ucRoles} numberOfLines={1}>{isZh ? row.rolesZh : row.rolesRu}</Text>
                      </View>
                    ))}
                  </View>
                )}

                <Pressable style={[styles.groupRow, styles.rowBorder]} onPress={() => setShowAuditMonitor((v) => !v)}>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: THEME.colors.primary }]}>
                      📋  {isZh ? '安全审计与离线同步监控 (P-24)' : 'Аудит AuditLog и SyncLog (P-24)'}
                    </Text>
                    <Text style={styles.rowSub}>
                      {isZh
                        ? `SyncLog: ${appliedSyncCount} 已同步 · ${pendingCount} 待发 · ${conflictSyncCount} 冲突`
                        : `SyncLog: ${appliedSyncCount} ок · ${pendingCount} ждёт · ${conflictSyncCount} конфл.`}
                    </Text>
                  </View>
                  <Text style={styles.chevron}>{showAuditMonitor ? '▴' : '▾'}</Text>
                </Pressable>
                {showAuditMonitor && (
                  <View style={styles.subDrawer}>
                    <Text style={styles.auditMeta}>
                      {isZh
                        ? `• 当前会话鉴权 (AuditLog)：${authBadgeText} · ${apiOnline ? '在线审计中' : '离线缓冲中'}`
                        : `• Сессия (AuditLog): ${authBadgeText} · ${apiOnline ? 'онлайн' : 'офлайн'}`}
                    </Text>
                    <Text style={styles.auditMeta}>
                      {isZh
                        ? `• 离线同步监控 (SyncLog)：共 ${syncQueue.length} 条幂等 UUID 记录（冲突 ${conflictSyncCount}）`
                        : `• Мониторинг SyncLog: ${syncQueue.length} записей UUID (конфликтов: ${conflictSyncCount})`}
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
                      <Pressable
                        style={styles.portalBtn}
                        onPress={() => openWebPortal('/admin-panel/dictionaries/', 'Web 审计台', 'Веб-аудит P-24')}
                      >
                        <Text style={styles.portalBtnTxt}>
                          {isZh ? '🌐 打开 Web 审计台 (P-24)' : '🌐 Веб-аудит (P-24)'}
                        </Text>
                      </Pressable>
                      <Pressable
                        style={styles.portalBtnSecondary}
                        onPress={() => navigation.navigate('OfflineSync')}
                      >
                        <Text style={styles.portalBtnSecondaryTxt}>
                          {isZh ? '同步队列 →' : 'Очередь →'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </>
            )}
          </View>
        </View>

        <Pressable style={styles.logoutBtn} onPress={confirmLogout}>
          <Text style={styles.logoutText}>{isZh ? '退出当前企业账号' : 'Выйти из аккаунта'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 34, gap: 18 },

  heroRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroTitle: { fontSize: 21, fontWeight: '800', color: THEME.colors.text, letterSpacing: -0.3 },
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
  langText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.textSecondary },
  langTextActive: { color: '#FFFFFF' },

  profileCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 16,
    overflow: 'hidden',
  },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 15 },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  name: { fontSize: 16, fontWeight: '800', color: THEME.colors.text },
  companyLine: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text, marginTop: 2 },
  email: { fontSize: 11.5, color: THEME.colors.textSecondary },

  permToggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
    backgroundColor: '#F8FAFF',
  },
  permToggleTitle: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
  chevron: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary },
  permWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 15, paddingBottom: 14, backgroundColor: '#F8FAFF' },
  permChip: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  permChipText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },

  section: { gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.textSecondary, paddingHorizontal: 4 },
  groupCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 15,
    overflow: 'hidden',
  },
  groupRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 15,
    paddingVertical: 13,
    gap: 10,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: THEME.colors.divider },
  rowTitle: { fontSize: 14, fontWeight: '700', color: THEME.colors.text },
  rowSub: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 2 },
  arrow: { fontSize: 18, fontWeight: '600', color: THEME.colors.textMuted },
  linkTxt: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.primary },
  dangerLink: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.error },

  subDrawer: {
    paddingHorizontal: 15,
    paddingBottom: 13,
    paddingTop: 4,
    backgroundColor: THEME.colors.background,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
    gap: 6,
  },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 2 },
  switchLabel: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.text, flex: 1 },
  urlInput: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    minHeight: 40,
    fontSize: 12.5,
    color: THEME.colors.text,
  },
  pingBtn: { backgroundColor: THEME.colors.primary, borderRadius: 9, paddingHorizontal: 14, justifyContent: 'center' },
  pingText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  ucRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 5,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.divider,
  },
  ucCode: { fontSize: 11, fontWeight: '800', color: THEME.colors.primary, width: 46 },
  ucName: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.text, flex: 1 },
  ucRoles: { fontSize: 11, fontWeight: '600', color: THEME.colors.textSecondary, maxWidth: 110, textAlign: 'right' },

  complianceBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    backgroundColor: THEME.colors.successBg,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 4,
  },
  complianceTxt: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.success, flex: 1 },
  auditMeta: { fontSize: 12, color: THEME.colors.textSecondary, lineHeight: 18 },
  portalBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: THEME.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  portalBtnTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  portalBtnSecondary: {
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  portalBtnSecondaryTxt: { color: THEME.colors.primary, fontSize: 12, fontWeight: '700' },

  logoutBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: THEME.colors.errorBg,
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutText: { color: THEME.colors.error, fontSize: 14, fontWeight: '800' },
});
