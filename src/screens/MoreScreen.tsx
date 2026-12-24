import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, ActivityIndicator, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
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
    activeOrg,
    setActiveOrg,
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
  const [notifOrder, setNotifOrder] = useState(true);
  const [notifDoc, setNotifDoc] = useState(true);
  const [notifPay, setNotifPay] = useState(true);
  const [notifQuiet, setNotifQuiet] = useState(false);
  const [showAdminMatrix, setShowAdminMatrix] = useState(false);
  const isZh = lang === 'zh';
  const pendingCount = syncQueue.filter((s) => s.status !== 'applied').length;

  useEffect(() => {
    storage.loadBiometricCreds().then((c) => setBioBoundEmail(c?.email ?? null));
  }, []);

  const authBadgeText = (() => {
    switch (authMethod) {
      case 'password':
        return isZh ? 'JWT · 密码鉴权' : 'JWT · Пароль';
      case 'otp':
        return isZh ? 'JWT · 验证码鉴权' : 'JWT · Код OTP';
      case 'biometric':
        return isZh ? 'JWT · 指纹鉴权' : 'JWT · Биометрия';
      case 'org_switch':
        return isZh ? 'JWT · 组织切换令牌' : 'JWT · Смена орг.';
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
          (isZh ? '已重新签发企业 JWT 令牌并同步 RBAC 权限' : 'Токен JWT и права RBAC обновлены')
      );
    } else {
      feedback.toast(
        'error',
        isZh ? '切换失败' : 'Ошибка переключения',
        localizeApiMessage(res.errorMessage || '', lang)
      );
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '企业鉴权与组织管理' : 'Профиль, RBAC и организации'} />
      <ScrollView contentContainerStyle={styles.body}>
        {/* Real Authenticated Enterprise Profile */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarInitials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <Text style={styles.name}>{userDisplayName}</Text>
              <StatusPill label={getRoleLabel(role, lang)} variant="primary" />
            </View>
            <Text style={styles.email}>{userEmail}</Text>
            <Text style={styles.companyLine}>
              🏢 {isZh ? companyNameCn : companyNameRu}
            </Text>
            <Text style={styles.perms}>🔒 {authBadgeText}</Text>
          </View>
        </View>

        {/* Enterprise RBAC Permissions Matrix */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {isZh ? `企业 RBAC 权限清单（${permissions.length} 项）` : `Права доступа RBAC (${permissions.length})`}
          </Text>
          <View style={styles.permWrap}>
            {permissions.map((perm) => (
              <View key={perm} style={styles.permChip}>
                <Text style={styles.permChipText}>✓ {getPermissionLabel(perm, lang)}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Enterprise Organization Switcher (Live Django /organizations/switch/ or Demo Fallback) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>
            {isZh ? '关联企业组织切换（重签 JWT + 权限同步）' : 'Переключение организации (JWT + RBAC)'}
          </Text>
          {organizations.length > 0 ? (
            organizations.map((org) => (
              <Pressable
                key={org.companyId}
                style={[styles.orgRow, org.isActive && styles.orgActive]}
                disabled={org.isActive || switchingId !== null}
                onPress={() => handleOrgSwitch(org.companyId)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.orgName}>
                    {org.country === 'CN' ? '🇨🇳' : '🇷🇺'} {isZh ? org.nameCn : org.nameRu}
                  </Text>
                  <Text style={styles.orgRoleSub}>
                    {getRoleLabel(org.roleCode, lang)}
                  </Text>
                </View>
                {switchingId === org.companyId ? (
                  <ActivityIndicator size="small" color={THEME.colors.primary} />
                ) : org.isActive ? (
                  <StatusPill label={isZh ? '当前' : 'Актив.'} variant="primary" />
                ) : (
                  <Text style={styles.switchLink}>{isZh ? '切换 →' : 'Выбрать →'}</Text>
                )}
              </Pressable>
            ))
          ) : (
            <>
              <Pressable
                style={[styles.orgRow, activeOrg === 'ru_buyer' && styles.orgActive]}
                onPress={() => setActiveOrg('ru_buyer')}
              >
                <Text style={styles.orgName}>🇷🇺 {isZh ? '弗拉基米尔纺织 · R1 采购商' : 'ООО «ВладимирТекстиль» · R1'}</Text>
                {activeOrg === 'ru_buyer' && <StatusPill label={isZh ? '当前' : 'Актив.'} variant="primary" />}
              </Pressable>
              <Pressable
                style={[styles.orgRow, activeOrg === 'cn_supplier' && styles.orgActive]}
                onPress={() => {
                  setActiveOrg('cn_supplier');
                  navigation.navigate('SupplierQuote');
                }}
              >
                <Text style={styles.orgName}>🇨🇳 {isZh ? '黑龙江纺织 · R2 供应商' : 'Хэйлунцзян Текстиль · R2'}</Text>
                <Text style={styles.switchLink}>{isZh ? '切换 →' : 'Выбрать →'}</Text>
              </Pressable>
            </>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? '界面语言切换 (FR-045)' : 'Язык интерфейса (FR-045)'}</Text>
          <View style={styles.langRow}>
            <Pressable style={[styles.langBtn, lang === 'ru' && styles.langBtnActive]} onPress={() => setLang('ru')}>
              <Text style={[styles.langText, lang === 'ru' && { color: '#FFF' }]}>Русский</Text>
            </Pressable>
            <Pressable style={[styles.langBtn, lang === 'zh' && styles.langBtnActive]} onPress={() => setLang('zh')}>
              <Text style={[styles.langText, lang === 'zh' && { color: '#FFF' }]}>中文 (简体)</Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? '角色专属业务入口与系统合规' : 'Модули по роли и 152-ФЗ'}</Text>
          {[
            { zh: '📦 中俄商品目录库 (HS / ТН ВЭД)', ru: '📦 Каталог товаров (ТН ВЭД)', route: 'CatalogPicker', show: RBAC.canCreateRfq(role) || RBAC.canSubmitOffer(role) },
            { zh: '💱 跨境实时汇率中心 (CBR)', ru: '💱 Центр курсов валют ЦБ РФ', route: 'FXCenter', show: RBAC.canViewCommercial(role) },
            { zh: '▤ 报关单证中心 (UC-08)', ru: '▤ Таможенные документы (UC-08)', route: 'Documents', show: RBAC.canAccessDocuments(role) },
            { zh: '🧭 物流运输追踪 (UC-09)', ru: '🧭 Трекинг логистики (UC-09)', route: 'Tracking', show: RBAC.canTrackLogistics(role) },
            { zh: '💳 跨境结算与运费对账 (UC-10)', ru: '💳 Расчёты CIPS / SWIFT (UC-10)', route: 'Payments', show: RBAC.canAccessPayments(role) },
            { zh: '⚠ 异常上报与纠纷中心', ru: '⚠ Инциденты и риски', route: 'Incidents', show: role !== 'R5_FINANCE' },
            { zh: `⇅ 离线模式与同步队列 (${pendingCount} 待处理 · UC-13)`, ru: `⇅ Офлайн-очередь (${pendingCount} · UC-13)`, route: 'OfflineSync', show: RBAC.canUseOfflineSync(role) },
          ]
            .filter((item) => item.show)
            .map((item) => (
              <Pressable key={item.route} style={styles.menuRow} onPress={() => navigation.navigate(item.route)}>
                <Text style={styles.menuText}>{isZh ? item.zh : item.ru}</Text>
                <Text style={styles.arrow}>→</Text>
              </Pressable>
            ))}
        </View>

        {/* UC-12 Notification Settings (ALL R1-R6) */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? '通知推送设置 (UC-12)' : 'Настройки уведомлений (UC-12)'}</Text>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{isZh ? '订单阶段与履约提醒' : 'Этапы заказов и статусы'}</Text>
            <Switch value={notifOrder} onValueChange={setNotifOrder} trackColor={{ true: THEME.colors.primary }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{isZh ? '单证临期与异常预警' : 'Сроки документов и инциденты'}</Text>
            <Switch value={notifDoc} onValueChange={setNotifDoc} trackColor={{ true: THEME.colors.primary }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{isZh ? '跨境资金到账与对账提醒' : 'Оплаты и подтверждения'}</Text>
            <Switch value={notifPay} onValueChange={setNotifPay} trackColor={{ true: THEME.colors.primary }} />
          </View>
          <View style={styles.switchRow}>
            <Text style={styles.switchLabel}>{isZh ? '夜间免打扰 (22:00–08:00)' : 'Тихий режим (22:00–08:00)'}</Text>
            <Switch value={notifQuiet} onValueChange={setNotifQuiet} trackColor={{ true: THEME.colors.primary }} />
          </View>
        </View>

        {/* UC-14 User & Permissions Management (R6 Admin ONLY) */}
        {RBAC.canManageUsers(role) && (
          <View style={[styles.card, { borderColor: THEME.colors.highlightBorder }]}>
            <Pressable style={styles.switchRow} onPress={() => setShowAdminMatrix((v) => !v)}>
              <Text style={[styles.cardTitle, { color: THEME.colors.primary }]}>
                🛡 {isZh ? '用户与权限管理 (UC-14 · R6 专属)' : 'Управление правами RBAC (UC-14 · R6)'}
              </Text>
              <Text style={styles.arrow}>{showAdminMatrix ? '▴' : '▾'}</Text>
            </Pressable>
            <Text style={styles.orgRoleSub}>
              {isZh
                ? '全平台 14 项核心用例（UC-01..UC-14）与 6 角色权限边界审计矩阵'
                : 'Матрица разграничения прав R1–R6 по 14 сценариям (UC-01..UC-14)'}
            </Text>
            {showAdminMatrix && (
              <View style={{ gap: 6, marginTop: 4 }}>
                {UC_MATRIX_SUMMARY.map((row) => (
                  <View key={row.uc} style={styles.ucRow}>
                    <Text style={styles.ucCode}>{row.uc}</Text>
                    <Text style={styles.ucName} numberOfLines={1}>{isZh ? row.zh : row.ru}</Text>
                    <Text style={styles.ucRoles} numberOfLines={1}>{isZh ? row.rolesZh : row.rolesRu}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? 'Django 后端服务地址 (Stage 3)' : 'Сервер Django REST API (Этап 3)'}</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput
              style={{ flex: 1, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 9, paddingHorizontal: 10, minHeight: 40, fontSize: 12.5 }}
              value={urlDraft}
              onChangeText={setUrlDraft}
              autoCapitalize="none"
            />
            <Pressable
              style={{ backgroundColor: THEME.colors.primary, borderRadius: 9, paddingHorizontal: 14, justifyContent: 'center' }}
              onPress={async () => {
                updateServerUrl(urlDraft);
                const ok = await pingServer();
                feedback.toast(
                  ok ? 'success' : 'error',
                  ok ? (isZh ? '后端在线' : 'Сервер онлайн') : isZh ? '后端未连接' : 'Сервер недоступен',
                  `${urlDraft}/api/v1/health/`
                );
              }}
            >
              <Text style={{ color: '#FFF', fontSize: 12, fontWeight: '700' }}>{isZh ? '检测' : 'Проверить'}</Text>
            </Pressable>
          </View>
          <Text style={{ fontSize: 11, color: apiOnline ? THEME.colors.success : THEME.colors.warning }}>
            {apiOnline
              ? isZh ? `● 已连接 Django REST API (${apiLatencyMs ?? 0} ms)` : `● Подключено к Django API (${apiLatencyMs ?? 0} мс)`
              : isZh ? '● 当前处于离线/本地演示模式' : '● Автономный / демо-режим'}
          </Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? '生物识别安全令牌 (CH-02)' : 'Биометрический токен (CH-02)'}</Text>
          <View style={styles.orgRow}>
            <Text style={[styles.orgName, { flex: 1 }]}>
              {bioBoundEmail
                ? isZh ? `👆 已绑定指纹：${bioBoundEmail}` : `👆 Привязан: ${bioBoundEmail}`
                : isZh ? '未绑定本机指纹（使用密码登录后自动绑定）' : 'Не привязан (привяжется после входа по паролю)'}
            </Text>
            {bioBoundEmail && (
              <Pressable
                onPress={async () => {
                  await storage.clearBiometricCreds();
                  setBioBoundEmail(null);
                  feedback.toast(
                    'info',
                    isZh ? '已解除指纹绑定' : 'Биометрия отвязана',
                    isZh ? '本地加密指纹令牌已清除' : 'Локальный биометрический токен удалён'
                  );
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: THEME.colors.error }}>
                  {isZh ? '解绑' : 'Отвязать'}
                </Text>
              </Pressable>
            )}
          </View>
        </View>

        <Pressable style={styles.logoutBtn} onPress={logout}>
          <Text style={styles.logoutText}>{isZh ? '退出当前企业账号' : 'Выйти из корпоративного аккаунта'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  profileCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  name: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  email: { fontSize: 12, color: THEME.colors.textSecondary, marginTop: 2 },
  companyLine: { fontSize: 12, fontWeight: '700', color: THEME.colors.text, marginTop: 3 },
  perms: { fontSize: 11, fontWeight: '600', color: THEME.colors.primary, marginTop: 2 },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.text },
  permWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  permChip: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  permChipText: { fontSize: 11, fontWeight: '700', color: THEME.colors.primary },
  orgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, gap: 8 },
  orgActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orgName: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
  orgRoleSub: { fontSize: 11, color: THEME.colors.textSecondary, marginTop: 2 },
  switchLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  langRow: { flexDirection: 'row', gap: 10 },
  langBtn: { flex: 1, minHeight: 40, borderRadius: 10, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border, alignItems: 'center', justifyContent: 'center' },
  langBtnActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  langText: { fontSize: 13, fontWeight: '700', color: THEME.colors.text },
  menuRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: THEME.colors.divider },
  menuText: { fontSize: 13, fontWeight: '600', color: THEME.colors.text },
  arrow: { fontSize: 14, fontWeight: '700', color: THEME.colors.primary },
  logoutBtn: { minHeight: 46, borderRadius: 13, backgroundColor: THEME.colors.errorBg, borderWidth: 1, borderColor: '#FECACA', alignItems: 'center', justifyContent: 'center' },
  logoutText: { color: THEME.colors.error, fontSize: 13.5, fontWeight: '700' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  switchLabel: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.text, flex: 1 },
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
});
