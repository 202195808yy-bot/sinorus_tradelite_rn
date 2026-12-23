import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { FX_RATES, INITIAL_TASKS } from '../data/mockData';
import { getRoleLabel } from '../i18n/translations';
import { THEME } from '../theme/theme';
import { UserRole } from '../types/models';

type FeedFilter = 'all' | 'order' | 'rfq' | 'logistics' | 'doc_pay';

interface QuickActionDef {
  ic: string;
  zh: string;
  ru: string;
  route: string;
  bg: string;
}

function getQuickActionsForRole(role: UserRole, pendingSync: number): QuickActionDef[] {
  const offlineTile: QuickActionDef = {
    ic: '⇅',
    zh: `离线(${pendingSync})`,
    ru: `Офл.(${pendingSync})`,
    route: 'OfflineSync',
    bg: THEME.colors.errorBg,
  };
  switch (role) {
    case 'R2_SUPPLIER':
      return [
        { ic: '💰', zh: '供应商报价', ru: 'Подача КП', route: 'SupplierQuote', bg: THEME.colors.successBg },
        { ic: '🚛', zh: '发货排期', ru: 'Отгрузка', route: 'ShipmentDispatch', bg: THEME.colors.highlightBg },
        { ic: '▤', zh: '报关单证', ru: 'Документы', route: 'Documents', bg: THEME.colors.railBg },
        offlineTile,
      ];
    case 'R3_LOGISTICS':
      return [
        { ic: '⊞', zh: '扫码绑定', ru: 'Сканер', route: 'Scanner', bg: THEME.colors.highlightBg },
        { ic: '🧭', zh: '物流跟踪', ru: 'Трекинг', route: 'Tracking', bg: THEME.colors.railBg },
        { ic: '⚠', zh: '异常上报', ru: 'Инциденты', route: 'Incidents', bg: THEME.colors.warningBg },
        offlineTile,
      ];
    case 'R4_CUSTOMS':
      return [
        { ic: '▤', zh: '报关单证', ru: 'Документы', route: 'Documents', bg: THEME.colors.highlightBg },
        { ic: '🧭', zh: '物流跟踪', ru: 'Трекинг', route: 'Tracking', bg: THEME.colors.railBg },
        { ic: '⚠', zh: '异常核查', ru: 'Риски', route: 'Incidents', bg: THEME.colors.errorBg },
        { ic: '💱', zh: '实时汇率', ru: 'Курсы', route: 'FXCenter', bg: THEME.colors.successBg },
      ];
    case 'R5_FINANCE':
      return [
        { ic: '💳', zh: '跨境结算', ru: 'Расчёты', route: 'Payments', bg: THEME.colors.warningBg },
        { ic: '💱', zh: '实时汇率', ru: 'Курсы', route: 'FXCenter', bg: THEME.colors.railBg },
        { ic: '▤', zh: '商业发票', ru: 'Документы', route: 'Documents', bg: THEME.colors.highlightBg },
        { ic: '⚠', zh: '纠纷核对', ru: 'Споры', route: 'Incidents', bg: THEME.colors.errorBg },
      ];
    case 'R6_ADMIN':
      return [
        { ic: '+', zh: '选品询价', ru: 'Каталог', route: 'CatalogPicker', bg: THEME.colors.successBg },
        { ic: '💳', zh: '结算监控', ru: 'Расчёты', route: 'Payments', bg: THEME.colors.warningBg },
        { ic: '⚠', zh: '异常中心', ru: 'Инциденты', route: 'Incidents', bg: THEME.colors.errorBg },
        offlineTile,
      ];
    case 'R1_BUYER':
    default:
      return [
        { ic: '+', zh: '选品询价', ru: 'Каталог', route: 'CatalogPicker', bg: THEME.colors.successBg },
        { ic: '⊞', zh: '扫码核验', ru: 'Сканер', route: 'Scanner', bg: THEME.colors.highlightBg },
        { ic: '💳', zh: '跨境结算', ru: 'Оплаты', route: 'Payments', bg: THEME.colors.warningBg },
        { ic: '💱', zh: '实时汇率', ru: 'Курсы', route: 'FXCenter', bg: THEME.colors.railBg },
      ];
  }
}

function formatCompactCny(amount: number, isZh: boolean): string {
  if (amount >= 1_000_000) {
    return isZh ? `¥ ${(amount / 10_000).toFixed(1)} 万` : `¥ ${(amount / 1_000_000).toFixed(2).replace('.', ',')}M`;
  }
  if (amount >= 10_000) {
    return isZh ? `¥ ${(amount / 10_000).toFixed(1)} 万` : `¥ ${(amount / 1_000).toFixed(1).replace('.', ',')}K`;
  }
  return `¥ ${Math.round(amount).toLocaleString('en-US')}`;
}

function formatCompactRub(amountRub: number, isZh: boolean): string {
  if (amountRub >= 1_000_000) {
    return isZh
      ? `≈ ${(amountRub / 10_000).toFixed(0)} 万 ₽`
      : `≈ ${(amountRub / 1_000_000).toFixed(2).replace('.', ',')} млн ₽`;
  }
  if (amountRub >= 10_000) {
    return isZh
      ? `≈ ${(amountRub / 10_000).toFixed(1)} 万 ₽`
      : `≈ ${(amountRub / 1_000).toFixed(0)} тыс. ₽`;
  }
  return `≈ ${Math.round(amountRub).toLocaleString('en-US')} ₽`;
}

function classifyEvent(eventType: string): FeedFilter {
  const t = eventType.toLowerCase();
  if (t.includes('rfq') || t.includes('offer') || t.includes('quote')) return 'rfq';
  if (t.includes('ship') || t.includes('track') || t.includes('logistics')) return 'logistics';
  if (t.includes('doc') || t.includes('pay') || t.includes('incident') || t.includes('invoice')) return 'doc_pay';
  return 'order';
}

function routeForEvent(eventType: string): string {
  const t = eventType.toLowerCase();
  if (t.includes('rfq') || t.includes('offer') || t.includes('quote')) return 'CompareOffers';
  if (t.includes('ship') || t.includes('track')) return 'Tracking';
  if (t.includes('pay') || t.includes('invoice')) return 'Payments';
  if (t.includes('doc')) return 'Documents';
  if (t.includes('incident')) return 'Incidents';
  return 'OrdersTab';
}

function badgeForEvent(eventType: string, isZh: boolean): { label: string; variant: 'primary' | 'success' | 'warning' | 'error' } {
  const t = eventType.toLowerCase();
  if (t.includes('incident') || t.includes('overdue')) {
    return { label: isZh ? '异常预警' : 'Инцидент', variant: 'error' };
  }
  if (t.includes('pay') || t.includes('invoice')) {
    return { label: isZh ? '跨境结算' : 'Оплата', variant: 'warning' };
  }
  if (t.includes('ship') || t.includes('track')) {
    return { label: isZh ? '物流发运' : 'Логистика', variant: 'success' };
  }
  if (t.includes('doc')) {
    return { label: isZh ? '报关单证' : 'Документ', variant: 'primary' };
  }
  if (t.includes('rfq') || t.includes('offer')) {
    return { label: isZh ? '询报价' : 'RFQ / КП', variant: 'primary' };
  }
  return { label: isZh ? '订单动态' : 'Заказ', variant: 'primary' };
}

export const HomeScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const {
    lang,
    role,
    userDisplayName,
    companyNameCn,
    companyNameRu,
    syncQueue,
    apiOnline,
    fxRates,
    dashboard,
    orders,
    payments,
    documents,
    incidents,
    isSyncing,
    refreshLiveData,
  } = useApp();
  const isZh = lang === 'zh';
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');

  const pendingSync = syncQueue.filter((s) => s.status !== 'applied').length;
  const quickActions = useMemo(() => getQuickActionsForRole(role, pendingSync), [role, pendingSync]);

  // Compute live KPI metrics (prefer Django /api/v1/dashboard/ when online, else compute from Redux collections)
  const totalOrdersCny = useMemo(() => orders.reduce((sum, o) => sum + (o.amountCny || 0), 0), [orders]);
  const openIncidentsCount = useMemo(() => incidents.filter((i) => i.status !== 'resolved').length, [incidents]);
  const expiringDocsCount = useMemo(
    () => dashboard?.expiringDocs ?? documents.filter((d) => d.status === 'expiring' || d.status === 'missing').length,
    [dashboard, documents]
  );
  const pendingPayCny = useMemo(() => {
    if (dashboard && dashboard.pendingPayments !== null) return dashboard.pendingPayments;
    return payments
      .filter((p) => p.status === 'pending' || p.status === 'submitted')
      .reduce((sum, p) => sum + (p.amountCny || 0), 0);
  }, [dashboard, payments]);

  const attentionCount = dashboard?.attentionRequired ?? INITIAL_TASKS.length;
  const overdueCount = dashboard?.overdueTasks ?? INITIAL_TASKS.filter((t) => t.overdue).length;
  const openRfqCount = dashboard?.openRequests ?? 1;
  const activeOrdersCount = dashboard?.activeOrders ?? orders.length;
  const riskTotal = expiringDocsCount + openIncidentsCount;

  // Live deal events from Django or offline demo tasks
  const hasLiveEvents = Boolean(dashboard && dashboard.recentEvents.length > 0);

  const feedItems = useMemo(() => {
    if (hasLiveEvents && dashboard) {
      return dashboard.recentEvents.map((ev, idx) => {
        const cat = classifyEvent(ev.eventType);
        const badge = badgeForEvent(ev.eventType, isZh);
        return {
          id: `live-${idx}-${ev.orderNumber}`,
          category: cat,
          badgeLabel: badge.label,
          badgeVariant: badge.variant,
          overdue: ev.eventType.toLowerCase().includes('incident'),
          title: isZh ? ev.titleZh : ev.titleRu,
          meta: [ev.orderNumber, ev.actorName, ev.timestamp].filter(Boolean).join(' · '),
          targetRoute: routeForEvent(ev.eventType),
        };
      });
    }
    return INITIAL_TASKS.map((t) => ({
      id: t.id,
      category: (t.category === 'rfq'
        ? 'rfq'
        : t.category === 'doc' || t.category === 'finance'
        ? 'doc_pay'
        : 'order') as FeedFilter,
      badgeLabel: isZh ? t.badgeZh : t.badgeRu,
      badgeVariant: (t.overdue ? 'error' : 'primary') as 'primary' | 'error',
      overdue: Boolean(t.overdue),
      title: isZh ? t.titleZh : t.titleRu,
      meta: isZh ? t.metaZh : t.metaRu,
      targetRoute: t.targetRoute,
    }));
  }, [hasLiveEvents, dashboard, isZh]);

  const filteredFeed = useMemo(
    () => feedItems.filter((item) => feedFilter === 'all' || item.category === feedFilter),
    [feedItems, feedFilter]
  );

  const filterChips: { k: FeedFilter; zh: string; ru: string; count: number }[] = [
    { k: 'all', zh: '全部', ru: 'Все', count: feedItems.length },
    { k: 'order', zh: '订单', ru: 'Заказы', count: feedItems.filter((i) => i.category === 'order').length },
    { k: 'rfq', zh: '询报价', ru: 'RFQ', count: feedItems.filter((i) => i.category === 'rfq').length },
    { k: 'logistics', zh: '物流', ru: 'Логистика', count: feedItems.filter((i) => i.category === 'logistics').length },
    { k: 'doc_pay', zh: '单证/结算', ru: 'Док./Оплаты', count: feedItems.filter((i) => i.category === 'doc_pay').length },
  ];

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <HeaderBar title={isZh ? '工作台 · SinoRus TradeLite' : 'Задачи · SinoRus TradeLite'} />
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* User Greeting + Live Status */}
        <View style={styles.greetingCard}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.greetingTitle} numberOfLines={1}>
                {isZh ? `你好，${userDisplayName}` : `Добрый день, ${userDisplayName}`}
              </Text>
              <Pressable style={styles.orgInline} onPress={() => navigation.navigate('MoreTab')}>
                <Text style={styles.orgText} numberOfLines={1}>
                  🏢 {isZh ? companyNameCn : companyNameRu} · {getRoleLabel(role, lang)} ▾
                </Text>
              </Pressable>
            </View>
            <Pressable onPress={refreshLiveData}>
              <StatusPill
                label={apiOnline ? (isZh ? '● 在线' : '● Онлайн') : isZh ? '● 离线' : '● Офлайн'}
                variant={apiOnline ? 'success' : 'warning'}
              />
            </Pressable>
          </View>
        </View>

        {/* Live CBR FX Ticker Bar */}
        <Pressable style={styles.fxBar} onPress={() => navigation.navigate('FXCenter')}>
          <Text style={styles.fxText} numberOfLines={1}>
            💱 {fxRates.source}：{`1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽`} · {`1 USD = ${fxRates.usdToCny.toFixed(2)} ¥`}
          </Text>
          <Text style={styles.fxLink}>{isZh ? '换算 →' : 'Курсы →'}</Text>
        </Pressable>

        {/* 4-Grid Live KPI Cards */}
        <View style={styles.kpiGrid}>
          <Pressable
            style={[styles.kpiCard, { borderColor: THEME.colors.highlightBorder }]}
            onPress={() => setFeedFilter('all')}
          >
            <Text style={[styles.kpiVal, { color: THEME.colors.primary }]}>{attentionCount}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '待处理事项' : 'Требуют внимания'}</Text>
            <Text style={[styles.kpiSub, { color: overdueCount > 0 ? THEME.colors.error : THEME.colors.textSecondary }]}>
              {isZh ? `${overdueCount} 逾期 · ${openRfqCount} 询价` : `${overdueCount} просроч. · ${openRfqCount} RFQ`}
            </Text>
          </Pressable>

          <Pressable style={styles.kpiCard} onPress={() => navigation.navigate('OrdersTab')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.success }]}>{activeOrdersCount}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '进行中订单' : 'Активные заказы'}</Text>
            <Text style={styles.kpiSub}>
              {isZh ? `总额 ${formatCompactCny(totalOrdersCny, true)}` : `Сумма ${formatCompactCny(totalOrdersCny, false)}`}
            </Text>
          </Pressable>

          <Pressable style={[styles.kpiCard, { borderColor: '#FDE68A' }]} onPress={() => navigation.navigate('Payments')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.warning }]}>{formatCompactCny(pendingPayCny, isZh)}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '待结算金额' : 'К оплате'}</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.warning }]}>
              {formatCompactRub(pendingPayCny * fxRates.cnyToRub, isZh)}
            </Text>
          </Pressable>

          <Pressable style={[styles.kpiCard, { borderColor: '#FECACA' }]} onPress={() => navigation.navigate('Incidents')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.error }]}>{riskTotal}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '临期/异常预警' : 'Риски и сроки'}</Text>
            <Text style={[styles.kpiSub, { color: THEME.colors.error }]}>
              {isZh ? `${expiringDocsCount} 单证 · ${openIncidentsCount} 异常` : `${expiringDocsCount} док. · ${openIncidentsCount} инц.`}
            </Text>
          </Pressable>
        </View>

        {/* RBAC Role-Adapted Quick Actions */}
        <View style={styles.quickRow}>
          {quickActions.map((q) => (
            <Pressable key={q.route + q.zh} style={styles.quickTile} onPress={() => navigation.navigate(q.route)}>
              <View style={[styles.quickIconBox, { backgroundColor: q.bg }]}>
                <Text style={styles.quickIcon}>{q.ic}</Text>
              </View>
              <Text style={styles.quickLabel} numberOfLines={1}>
                {isZh ? q.zh : q.ru}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Live Feed / Categorized Tasks Header */}
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>
            {hasLiveEvents
              ? isZh ? '实时业务动态与待办' : 'Лента событий и задачи'
              : isZh ? '待办任务分类' : 'Задачи по категориям'}
          </Text>
          <Pressable onPress={() => navigation.navigate('Documents')}>
            <Text style={styles.moreLink}>{isZh ? '单证中心 →' : 'Документы →'}</Text>
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {filterChips.map((c) => {
            const act = feedFilter === c.k;
            return (
              <Pressable key={c.k} style={[styles.chip, act && styles.chipActive]} onPress={() => setFeedFilter(c.k)}>
                <Text style={[styles.chipText, act && styles.chipTextActive]}>
                  {isZh ? `${c.zh} (${c.count})` : `${c.ru} (${c.count})`}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {filteredFeed.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {isZh ? '当前分类暂无待办或动态，下拉可刷新最新数据' : 'В этой категории пока нет событий. Потяните вниз для обновления.'}
            </Text>
          </View>
        ) : (
          filteredFeed.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.taskCard, item.overdue && { borderLeftColor: THEME.colors.error, borderLeftWidth: 4 }]}
              onPress={() => navigation.navigate(item.targetRoute)}
            >
              <View style={styles.rowBetween}>
                <StatusPill label={item.badgeLabel} variant={item.badgeVariant} />
                <Text style={styles.openText}>{isZh ? '立即处理 →' : 'Открыть →'}</Text>
              </View>
              <Text style={styles.taskTitle}>{item.title}</Text>
              {Boolean(item.meta) && <Text style={styles.taskMeta}>{item.meta}</Text>}
            </Pressable>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { padding: 16, gap: 12, paddingBottom: 28 },
  greetingCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 12,
  },
  greetingTitle: { fontSize: 16, fontWeight: '800', color: THEME.colors.text },
  orgInline: { marginTop: 4 },
  orgText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  fxBar: {
    backgroundColor: THEME.colors.highlightBg,
    borderWidth: 1,
    borderColor: THEME.colors.highlightBorder,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  fxText: { flex: 1, fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  fxLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    width: '48%',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 12,
    gap: 2,
  },
  kpiVal: { fontSize: 20, fontWeight: '800' },
  kpiLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },
  kpiSub: { fontSize: 10.5, color: THEME.colors.textSecondary },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickTile: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 5,
  },
  quickIconBox: { width: 34, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  quickIcon: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  quickLabel: { fontSize: 11, fontWeight: '700', color: THEME.colors.text },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: THEME.colors.text },
  moreLink: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  chipRow: { gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: THEME.colors.surface, borderWidth: 1, borderColor: THEME.colors.border },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 18,
    alignItems: 'center',
  },
  emptyText: { fontSize: 12.5, color: THEME.colors.textSecondary, textAlign: 'center' },
  taskCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 13,
    padding: 13,
    gap: 6,
  },
  openText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary },
  taskTitle: { fontSize: 14, fontWeight: '700', color: THEME.colors.text },
  taskMeta: { fontSize: 11.5, color: THEME.colors.textSecondary },
});
