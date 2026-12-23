import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { storage } from '../services/storage';
import { THEME } from '../theme/theme';

export const MoreScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { lang, setLang, logout, activeOrg, setActiveOrg, syncQueue, serverUrl, updateServerUrl, apiOnline, apiLatencyMs, pingServer } = useApp();
  const [urlDraft, setUrlDraft] = useState(serverUrl);
  const [bioBoundEmail, setBioBoundEmail] = useState<string | null>(null);
  const isZh = lang === 'zh';
  const pendingCount = syncQueue.filter((s) => s.status !== 'applied').length;

  useEffect(() => {
    storage.loadBiometricCreds().then((c) => setBioBoundEmail(c?.email ?? null));
  }, []);

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '设置与多组织管理' : 'Настройки и организации'} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{isZh ? '伊' : 'ИВ'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{isZh ? '伊万 · 伊万诺夫' : 'Иван Иванов'}</Text>
            <Text style={styles.email}>ivan.buyer@tradelite.ru</Text>
            <Text style={styles.perms}>{isZh ? '权限：R1 采购商 · 询价/比价/跟踪/付款' : 'Роль: R1 Закупщик · RFQ / Трекинг / Оплаты'}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{isZh ? '关联企业组织切换（同步权限）' : 'Переключение организации'}</Text>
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
          <Text style={styles.cardTitle}>{isZh ? '核心业务入口与系统合规' : 'Модули и соответствие 152-ФЗ'}</Text>
          {[
            { zh: '💱 跨境实时汇率中心 (CBR)', ru: '💱 Центр курсов валют ЦБ РФ', route: 'FXCenter' },
            { zh: '▤ 报关单证中心 (3-Tab)', ru: '▤ Таможенные документы', route: 'Documents' },
            { zh: '💳 跨境结算与运费对账', ru: '💳 Расчёты CIPS / SWIFT', route: 'Payments' },
            { zh: '⚠ 异常上报与纠纷中心', ru: '⚠ Инциденты и риски', route: 'Incidents' },
            { zh: `⇅ 离线同步队列 (${pendingCount} 待处理)`, ru: `⇅ Офлайн-очередь (${pendingCount})`, route: 'OfflineSync' },
          ].map((item) => (
            <Pressable key={item.route} style={styles.menuRow} onPress={() => navigation.navigate(item.route)}>
              <Text style={styles.menuText}>{isZh ? item.zh : item.ru}</Text>
              <Text style={styles.arrow}>→</Text>
            </Pressable>
          ))}
        </View>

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
                Alert.alert(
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
            <Text style={styles.orgName}>
              {bioBoundEmail
                ? isZh ? `👆 已绑定指纹：${bioBoundEmail}` : `👆 Привязан: ${bioBoundEmail}`
                : isZh ? '未绑定本机指纹（使用密码登录后自动绑定）' : 'Не привязан (привяжется после входа по паролю)'}
            </Text>
            {bioBoundEmail && (
              <Pressable
                onPress={async () => {
                  await storage.clearBiometricCreds();
                  setBioBoundEmail(null);
                  Alert.alert(
                    isZh ? '已解除指纹绑定' : 'Биометрия отвязана',
                    isZh ? '本地加密指纹令牌已清除。' : 'Локальный биометрический токен удалён.'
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
  email: { fontSize: 12, color: THEME.colors.textSecondary },
  perms: { fontSize: 11, fontWeight: '600', color: THEME.colors.primary, marginTop: 2 },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 8 },
  cardTitle: { fontSize: 13, fontWeight: '800', color: THEME.colors.text },
  orgRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderRadius: 10, backgroundColor: THEME.colors.background, borderWidth: 1, borderColor: THEME.colors.border },
  orgActive: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  orgName: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text },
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
});
