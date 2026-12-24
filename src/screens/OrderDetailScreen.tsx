import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { feedback } from '../components/FeedbackHost';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_ORDERS, TRANSPORT_META } from '../data/mockData';
import { localizeApiMessage } from '../i18n/translations';
import { tradeApi } from '../services/tradeApi';
import { THEME } from '../theme/theme';
import { RBAC } from '../utils/rbac';

const STAGE_DEFS = [
  { code: 'RFQ_CONFIRMED', idx: 1, zh: '1. 规格确认与电子签约', ru: '1. Спецификация и подписание', ownerZh: '采购 / 供应', ownerRu: 'Покупатель / Поставщик' },
  { code: 'PRODUCTION', idx: 2, zh: '2. 工厂生产备货与 QC', ru: '2. Производство и контроль QC', ownerZh: 'R2 供应商', ownerRu: 'R2 Поставщик' },
  { code: 'PACKAGING', idx: 3, zh: '3. 打包贴标与箱码绑定', ru: '3. Упаковка и маркировка', ownerZh: 'R2 供应商', ownerRu: 'R2 Поставщик' },
  { code: 'DISPATCHED', idx: 4, zh: '4. 批次发运与运输配置', ru: '4. Отгрузка и транспорт', ownerZh: 'R2 供应 / R3 物流', ownerRu: 'R2 / R3', route: 'ShipmentDispatch' },
  { code: 'CUSTOMS', idx: 5, zh: '5. 边境口岸报关清关', ru: '5. Таможня (КПП)', ownerZh: 'R4 报关代理', ownerRu: 'R4 Брокер', route: 'Documents' },
  { code: 'DELIVERED', idx: 6, zh: '6. 目的仓验货与签收', ru: '6. Приёмка на складе в РФ', ownerZh: 'R3 物流 / R1 买方', ownerRu: 'R3 / R1', route: 'Tracking' },
  { code: 'SETTLED', idx: 7, zh: '7. 财务尾款核销与归档', ru: '7. Расчёт и архив', ownerZh: 'R5 财务专员', ownerRu: 'R5 Финансы', route: 'Payments' },
];

export const OrderDetailScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang, role, orders, shipments, documents, incidents, apiOnline, isSyncing, refreshLiveData } = useApp();
  const isZh = lang === 'zh';
  const orderNo = route?.params?.orderNo || orders[0]?.number || MOCK_ORDERS[0].number;
  const order = orders.find((o) => o.number === orderNo) || orders[0] || MOCK_ORDERS[0];
  const tm = TRANSPORT_META[order.mode];

  const [tab, setTab] = useState<'stages' | 'shipments'>('stages');
  const [completedOverrides, setCompletedOverrides] = useState<string[]>([]);
  const [busyStage, setBusyStage] = useState<string | null>(null);

  const orderShipments = useMemo(
    () => shipments.filter((s) => s.orderNo === order.number),
    [shipments, order.number]
  );
  const orderDocsCount = documents.filter((d) => d.orderNo === order.number).length;
  const orderIncCount = incidents.filter((i) => i.orderNo === order.number && i.status !== 'resolved').length;

  const canCommercial = RBAC.canViewCommercial(role);
  const canMarkStage = RBAC.canMarkOrderStage(role);

  const tabs: { key: string; zh: string; ru: string; route?: string; show: boolean }[] = [
    { key: 'stages', zh: `履约阶段 ${order.stageCurrent}/${order.stageTotal}`, ru: `Этапы ${order.stageCurrent}/${order.stageTotal}`, show: true },
    { key: 'shipments', zh: `批次 (${orderShipments.length})`, ru: `Партии (${orderShipments.length})`, show: true },
    { key: 'docs', zh: `单证 (${orderDocsCount})`, ru: `Док. (${orderDocsCount})`, route: 'Documents', show: RBAC.canAccessDocuments(role) },
    { key: 'incidents', zh: `异常 (${orderIncCount})`, ru: `Риски (${orderIncCount})`, route: 'Incidents', show: role !== 'R5_FINANCE' },
    { key: 'chat', zh: '双语消息', ru: 'Чат', route: 'ChatDetail', show: RBAC.canUseChat(role) },
  ].filter((t) => t.show);

  const quickActions = [
    { labelZh: '⊞ 扫码', labelRu: '⊞ Сканер', route: 'Scanner', show: RBAC.canScanBarcode(role), danger: false },
    { labelZh: '🚛 发运', labelRu: '🚛 Отгрузка', route: 'ShipmentDispatch', show: RBAC.canDispatchShipment(role), danger: false },
    { labelZh: '📍 跟踪', labelRu: '📍 Трекинг', route: 'Tracking', show: RBAC.canTrackLogistics(role), danger: false },
    { labelZh: '💳 结算', labelRu: '💳 Оплаты', route: 'Payments', show: RBAC.canAccessPayments(role), danger: false },
    { labelZh: '⚠ 异常', labelRu: '⚠ Риск', route: 'Incidents', show: role !== 'R5_FINANCE', danger: true },
  ].filter((q) => q.show);

  const handleCompleteStage = async (stageCode: string, label: string) => {
    setBusyStage(stageCode);
    try {
      const numId = Number(order.id);
      if (apiOnline && !Number.isNaN(numId)) {
        await tradeApi.completeOrderStage(numId, { stage_code: stageCode });
        await refreshLiveData();
      }
      setCompletedOverrides((prev) => (prev.includes(stageCode) ? prev : [...prev, stageCode]));
      feedback.toast('success', isZh ? '阶段已标记完成' : 'Этап отмечен выполненным', label);
    } catch (err: any) {
      const msg = err?.response?.data?.detail || (isZh ? '当前角色无权推进此阶段' : 'Нет прав на этот этап');
      feedback.toast('error', isZh ? '操作受限' : 'Доступ ограничен', localizeApiMessage(String(msg), lang));
    } finally {
      setBusyStage(null);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={`${isZh ? '订单' : 'Заказ'} ${order.number}`} onBack={() => navigation.goBack()} />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={styles.tabBarInner}>
        {tabs.map((tb) => {
          const act = tab === tb.key;
          return (
            <Pressable
              key={tb.key}
              style={[styles.tabItem, act && styles.tabItemActive]}
              onPress={() => {
                if (tb.route) {
                  navigation.navigate(tb.route, { orderNo: order.number });
                } else {
                  setTab(tb.key as 'stages' | 'shipments');
                }
              }}
            >
              <Text style={[styles.tabText, act && styles.tabTextActive]}>{isZh ? tb.zh : tb.ru}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* Unified Order Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.summaryTitle}>{isZh ? order.titleZh : order.titleRu}</Text>
            <StatusPill label={`${tm.icon} ${isZh ? tm.zh : tm.ru}`} variant="rail" />
          </View>
          <Text style={styles.summaryMeta}>
            {isZh
              ? `${order.supplierZh}${canCommercial ? ` · ¥ ${order.amountCny.toLocaleString('en-US')}` : ''} · ${order.incoterms} · 63-ФЗ 已签`
              : `${order.supplierRu}${canCommercial ? ` · ¥ ${order.amountCny.toLocaleString('en-US')}` : ''} · ${order.incoterms} · ПЭП 63-ФЗ`}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(order.progress * 100)}%` }]} />
          </View>
        </View>

        {/* Role-Scoped Quick Actions */}
        {quickActions.length > 0 && (
          <View style={styles.quickRow}>
            {quickActions.map((q) => (
              <Pressable
                key={q.route}
                style={[styles.quickBtn, q.danger && { borderColor: '#FECACA' }]}
                onPress={() => navigation.navigate(q.route, { orderNo: order.number })}
              >
                <Text style={[styles.quickText, q.danger && { color: THEME.colors.error }]}>
                  {isZh ? q.labelZh : q.labelRu}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {tab === 'stages' &&
          STAGE_DEFS.map((st) => {
            const isDone = st.idx < order.stageCurrent || completedOverrides.includes(st.code);
            const isCur = !isDone && st.idx === order.stageCurrent;
            const isBusy = busyStage === st.code;
            const canJumpRoute =
              st.route &&
              ((st.route === 'ShipmentDispatch' && RBAC.canDispatchShipment(role)) ||
                (st.route === 'Documents' && RBAC.canAccessDocuments(role)) ||
                (st.route === 'Tracking' && RBAC.canTrackLogistics(role)) ||
                (st.route === 'Payments' && RBAC.canAccessPayments(role)));

            return (
              <View key={st.code} style={[styles.stageCard, isCur && styles.stageCurrent]}>
                <View style={[styles.dot, isDone ? styles.dotDone : isCur ? styles.dotCur : styles.dotIdle]}>
                  <Text
                    style={{
                      color: isDone ? THEME.colors.success : isCur ? THEME.colors.primary : THEME.colors.textSecondary,
                      fontWeight: '800',
                    }}
                  >
                    {isDone ? '✓' : isCur ? '●' : '○'}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stageTitle}>{isZh ? st.zh : st.ru}</Text>
                  <Text style={styles.stageSub}>
                    {isZh ? `责任方：${st.ownerZh}` : `Ответственный: ${st.ownerRu}`}
                  </Text>
                </View>
                {isBusy ? (
                  <ActivityIndicator size="small" color={THEME.colors.primary} />
                ) : isCur && canMarkStage ? (
                  <Pressable
                    style={[styles.stageCta, { backgroundColor: THEME.colors.primary }]}
                    onPress={() => handleCompleteStage(st.code, isZh ? st.zh : st.ru)}
                  >
                    <Text style={[styles.stageCtaText, { color: '#FFFFFF' }]}>{isZh ? '✓ 标记完成' : '✓ Готово'}</Text>
                  </Pressable>
                ) : canJumpRoute ? (
                  <Pressable style={styles.stageCta} onPress={() => navigation.navigate(st.route, { orderNo: order.number })}>
                    <Text style={styles.stageCtaText}>{isZh ? '查看 →' : 'Открыть →'}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}

        {tab === 'shipments' && (
          <>
            {orderShipments.length === 0 ? (
              <View style={styles.card}>
                <Text style={styles.stageSub}>
                  {isZh ? '当前订单暂无发运批次记录' : 'По этому заказу пока нет партий отгрузки'}
                </Text>
              </View>
            ) : (
              orderShipments.map((shp) => {
                const sm = TRANSPORT_META[shp.mode];
                return (
                  <Pressable
                    key={shp.id}
                    style={styles.card}
                    onPress={() => RBAC.canTrackLogistics(role) && navigation.navigate('Tracking')}
                  >
                    <View style={styles.rowBetween}>
                      <StatusPill
                        label={isZh ? `第 ${shp.batchIndex} 批（共 ${shp.totalBatches} 批）` : `Партия ${shp.batchIndex} из ${shp.totalBatches}`}
                        variant="primary"
                      />
                      <StatusPill label={`${sm.icon} ${isZh ? sm.zh : sm.ru}`} variant="rail" />
                    </View>
                    <Text style={styles.stageTitle}>{shp.number} · {shp.vehicleOrContainer}</Text>
                    <Text style={styles.stageSub}>
                      {isZh
                        ? `单证：${shp.docRef}${canCommercial ? ` · 运费 ¥ ${shp.freightCny}` : ''}`
                        : `Док.: ${shp.docRef}${canCommercial ? ` · Фрахт ¥ ${shp.freightCny}` : ''}`}
                    </Text>
                  </Pressable>
                );
              })
            )}
            {RBAC.canDispatchShipment(role) && (
              <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('ShipmentDispatch')}>
                <Text style={styles.primaryBtnText}>{isZh ? '+ 录入新批次发运 →' : '+ Оформить новую партию →'}</Text>
              </Pressable>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  tabBar: { backgroundColor: THEME.colors.surface, borderBottomWidth: 1, borderBottomColor: THEME.colors.border, maxHeight: 46 },
  tabBarInner: { paddingHorizontal: 10, alignItems: 'center', gap: 4 },
  tabItem: { paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  tabItemActive: { borderBottomColor: THEME.colors.primary },
  tabText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  body: { padding: 16, gap: 12, paddingBottom: 32 },
  summaryCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 14, padding: 14, gap: 7 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  summaryTitle: { fontSize: 15.5, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  summaryMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: THEME.colors.border, overflow: 'hidden', marginTop: 2 },
  progressFill: { height: 7, backgroundColor: THEME.colors.primary },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: { flex: 1, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  quickText: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  stageCard: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 11 },
  stageCurrent: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary, borderWidth: 1.5 },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: THEME.colors.successBg },
  dotCur: { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: THEME.colors.primary },
  dotIdle: { backgroundColor: THEME.colors.background },
  stageTitle: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.text },
  stageSub: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 2 },
  stageCta: { backgroundColor: THEME.colors.highlightBg, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 8 },
  stageCtaText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 14, gap: 6 },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '700' },
});
