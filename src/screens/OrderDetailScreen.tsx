import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { MOCK_ORDERS, MOCK_SHIPMENTS, TRANSPORT_META } from '../data/mockData';
import { THEME } from '../theme/theme';

const STAGES = [
  { code: '1', zh: '1. 规格确认与电子签约', ru: '1. Спецификация и подписание', ownerZh: '采购/供应', ownerRu: 'Покупатель / Поставщик', done: true },
  { code: '2', zh: '2. 工厂生产备货与 QC', ru: '2. Производство и контроль QC', ownerZh: '供应商', ownerRu: 'Поставщик', done: true },
  { code: '3', zh: '3. 打包贴标与箱码绑定', ru: '3. Упаковка и маркировка', ownerZh: '供应商', ownerRu: 'Поставщик', done: true },
  { code: '4', zh: '4. 批次发运与运输配置', ru: '4. Отгрузка и транспорт', ownerZh: '供应商 / 物流商', ownerRu: 'Поставщик / Логист', current: true, route: 'ShipmentDispatch' },
  { code: '5', zh: '5. 边境口岸报关清关', ru: '5. Таможня (КПП)', ownerZh: 'R4 报关代理', ownerRu: 'R4 Брокер' },
  { code: '6', zh: '6. 目的仓验货与签收', ru: '6. Приёмка на складе в РФ', ownerZh: '物流 / 采购商', ownerRu: 'Логист / Покупатель' },
  { code: '7', zh: '7. 财务尾款核销与归档', ru: '7. Расчёт и архив', ownerZh: 'R5 财务专员', ownerRu: 'R5 Финансы', route: 'Payments' },
];

export const OrderDetailScreen: React.FC<{ navigation: any; route?: any }> = ({ navigation, route }) => {
  const { lang } = useApp();
  const isZh = lang === 'zh';
  const orderNo = route?.params?.orderNo || MOCK_ORDERS[0].number;
  const order = MOCK_ORDERS.find((o) => o.number === orderNo) || MOCK_ORDERS[0];
  const tm = TRANSPORT_META[order.mode];
  const [tab, setTab] = useState<'stages' | 'shipments' | 'docs' | 'incidents' | 'chat'>('stages');

  const tabs: { key: typeof tab; zh: string; ru: string; route?: string }[] = [
    { key: 'stages', zh: '阶段 4/7', ru: 'Этапы' },
    { key: 'shipments', zh: '批次 (2)', ru: 'Партии(2)' },
    { key: 'docs', zh: '单证 3/4', ru: 'Док.(3/4)', route: 'Documents' },
    { key: 'incidents', zh: '异常 (1)', ru: 'Споры(1)', route: 'Incidents' },
    { key: 'chat', zh: '消息', ru: 'Чат', route: 'ChatDetail' },
  ];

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
                  setTab(tb.key);
                }
              }}
            >
              <Text style={[styles.tabText, act && styles.tabTextActive]}>{isZh ? tb.zh : tb.ru}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.summaryCard}>
          <View style={styles.rowBetween}>
            <Text style={styles.summaryTitle}>{isZh ? order.titleZh : order.titleRu}</Text>
            <StatusPill label={`${tm.icon} ${isZh ? tm.zh : tm.ru}`} variant="rail" />
          </View>
          <Text style={styles.summaryMeta}>
            {isZh
              ? `${order.supplierZh} · ¥ ${order.amountCny.toLocaleString()} · ${order.incoterms} · 63-ФЗ ПЭП 已签`
              : `${order.supplierRu} · ¥ ${order.amountCny.toLocaleString()} · ${order.incoterms} · ПЭП 63-ФЗ`}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(order.progress * 100)}%` }]} />
          </View>
        </View>

        <View style={styles.quickRow}>
          <Pressable style={styles.quickBtn} onPress={() => navigation.navigate('Scanner')}>
            <Text style={styles.quickText}>⊞ {isZh ? '扫码' : 'Сканер'}</Text>
          </Pressable>
          <Pressable style={styles.quickBtn} onPress={() => navigation.navigate('ShipmentDispatch')}>
            <Text style={styles.quickText}>🚂 {isZh ? '发运' : 'Отгрузка'}</Text>
          </Pressable>
          <Pressable style={styles.quickBtn} onPress={() => navigation.navigate('Tracking')}>
            <Text style={styles.quickText}>📍 {isZh ? '跟踪' : 'Трекинг'}</Text>
          </Pressable>
          <Pressable style={[styles.quickBtn, { borderColor: '#FECACA' }]} onPress={() => navigation.navigate('Incidents')}>
            <Text style={[styles.quickText, { color: THEME.colors.error }]}>⚠ {isZh ? '异常' : 'Риск'}</Text>
          </Pressable>
        </View>

        {tab === 'stages' &&
          STAGES.map((st) => (
            <View key={st.code} style={[styles.stageCard, st.current && styles.stageCurrent]}>
              <View style={[styles.dot, st.done ? styles.dotDone : st.current ? styles.dotCur : styles.dotIdle]}>
                <Text style={{ color: st.done ? THEME.colors.success : st.current ? THEME.colors.primary : THEME.colors.textSecondary, fontWeight: '800' }}>
                  {st.done ? '✓' : st.current ? '●' : '○'}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.stageTitle}>{isZh ? st.zh : st.ru}</Text>
                <Text style={styles.stageSub}>
                  {isZh ? `责任方：${st.ownerZh}` : `Ответственный: ${st.ownerRu}`}
                </Text>
              </View>
              {st.route && (
                <Pressable style={styles.stageCta} onPress={() => navigation.navigate(st.route)}>
                  <Text style={styles.stageCtaText}>{isZh ? '去处理 →' : 'Открыть →'}</Text>
                </Pressable>
              )}
            </View>
          ))}

        {tab === 'shipments' && (
          <>
            {MOCK_SHIPMENTS.map((shp) => {
              const sm = TRANSPORT_META[shp.mode];
              return (
                <Pressable key={shp.id} style={styles.card} onPress={() => navigation.navigate('Tracking')}>
                  <View style={styles.rowBetween}>
                    <StatusPill
                      label={isZh ? `第 ${shp.batchIndex} 批（共 ${shp.totalBatches} 批）` : `Партия ${shp.batchIndex} из ${shp.totalBatches}`}
                      variant="primary"
                    />
                    <StatusPill label={`${sm.icon} ${isZh ? sm.zh : sm.ru}`} variant="rail" />
                  </View>
                  <Text style={styles.stageTitle}>{shp.number} · {shp.vehicleOrContainer}</Text>
                  <Text style={styles.stageSub}>
                    {isZh ? `单证：${shp.docRef} · 运费 ¥ ${shp.freightCny}` : `Док.: ${shp.docRef} · Фрахт ¥ ${shp.freightCny}`}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable style={styles.primaryBtn} onPress={() => navigation.navigate('ShipmentDispatch')}>
              <Text style={styles.primaryBtnText}>{isZh ? '+ 录入新批次发运 →' : '+ Оформить новую партию →'}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  tabBar: { maxHeight: 46, backgroundColor: THEME.colors.surface, borderBottomWidth: 1, borderBottomColor: THEME.colors.border },
  tabBarInner: { paddingHorizontal: 12, alignItems: 'center', gap: 6 },
  tabItem: { paddingHorizontal: 12, paddingVertical: 11, borderBottomWidth: 2.5, borderBottomColor: 'transparent' },
  tabItemActive: { borderBottomColor: THEME.colors.primary },
  tabText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary },
  tabTextActive: { color: THEME.colors.primary, fontWeight: '800' },
  body: { padding: 16, gap: 10, paddingBottom: 32 },
  summaryCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  summaryTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text, flex: 1 },
  summaryMeta: { fontSize: 11.5, color: THEME.colors.textSecondary },
  progressTrack: { height: 7, borderRadius: 4, backgroundColor: THEME.colors.border, overflow: 'hidden' },
  progressFill: { height: 7, backgroundColor: THEME.colors.primary },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: 10,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  stageCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stageCurrent: { backgroundColor: THEME.colors.highlightBg, borderColor: THEME.colors.primary },
  dot: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: THEME.colors.successBg },
  dotCur: { backgroundColor: '#DBEAFE' },
  dotIdle: { backgroundColor: THEME.colors.divider },
  stageTitle: { fontSize: 13.5, fontWeight: '700', color: THEME.colors.text },
  stageSub: { fontSize: 11.5, color: THEME.colors.textSecondary, marginTop: 2 },
  stageCta: { backgroundColor: THEME.colors.primary, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  stageCtaText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  card: { backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border, borderRadius: 13, padding: 14, gap: 6 },
  primaryBtn: { minHeight: 46, borderRadius: 12, backgroundColor: THEME.colors.rail, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
