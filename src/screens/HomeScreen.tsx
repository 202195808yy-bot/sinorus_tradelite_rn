import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { getRoleLabel, localizeApiMessage } from '../i18n/translations';
import { THEME } from '../theme/theme';
import { TodoCategoryKey, UserRole } from '../types/models';
import { RBAC } from '../utils/rbac';
import { buildCategorizedTodos } from '../utils/todoBuilder';

type TodoCategory = 'all' | TodoCategoryKey;
type FeedCategory = 'all' | 'stage' | 'tracking' | 'document' | 'payment' | 'other';

interface QuickActionDef {
  ic: string;
  zh: string;
  ru: string;
  route: string;
  bg: string;
}

interface ActionableTodo {
  id: string;
  category: Exclude<TodoCategory, 'all'>;
  urgent: boolean;
  priority: number; // lower = higher priority
  badgeLabel: string;
  badgeVariant: 'primary' | 'success' | 'warning' | 'error';
  title: string;
  meta: string;
  targetRoute: string;
  targetParams?: Record<string, any>;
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
        { ic: '▤', zh: '报关核验', ru: 'Проверка док.', route: 'Documents', bg: THEME.colors.highlightBg },
        { ic: '⊞', zh: '口岸扫码', ru: 'Сканер КПП', route: 'Scanner', bg: THEME.colors.successBg },
        { ic: '🧭', zh: '物流跟踪', ru: 'Трекинг', route: 'Tracking', bg: THEME.colors.railBg },
        { ic: '⚠', zh: '查验异常', ru: 'Риски', route: 'Incidents', bg: THEME.colors.errorBg },
      ];
    case 'R5_FINANCE':
      return [
        { ic: '💳', zh: '跨境结算', ru: 'Расчёты', route: 'Payments', bg: THEME.colors.warningBg },
        { ic: '💱', zh: '实时汇率', ru: 'Курсы', route: 'FXCenter', bg: THEME.colors.railBg },
        { ic: '▤', zh: '单证查阅', ru: 'Документы', route: 'Documents', bg: THEME.colors.highlightBg },
        { ic: '📦', zh: '订单台账', ru: 'Заказы', route: 'OrdersTab', bg: THEME.colors.successBg },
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
        { ic: '💳', zh: '跨境付款', ru: 'Оплаты', route: 'Payments', bg: THEME.colors.warningBg },
        { ic: '▤', zh: '单证上传', ru: 'Документы', route: 'Documents', bg: THEME.colors.highlightBg },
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

function classifyFeedEvent(eventType: string): Exclude<FeedCategory, 'all'> {
  const t = eventType.toLowerCase();
  if (t.includes('stage') || t === 'order') return 'stage';
  if (t.includes('track') || t.includes('ship') || t.includes('logistics')) return 'tracking';
  if (t.includes('doc')) return 'document';
  if (t.includes('pay') || t.includes('invoice')) return 'payment';
  return 'other';
}

function formatEventTime(raw: string, isZh: boolean): string {
  const s = (raw || '').trim();
  if (!s) return isZh ? '刚刚' : 'Только что';
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return s;
  const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
  if (diffMin >= 0 && diffMin < 1) return isZh ? '刚刚' : 'Только что';
  if (diffMin >= 1 && diffMin < 60) return isZh ? `${diffMin} 分钟前` : `${diffMin} мин. назад`;
  if (diffMin >= 60 && diffMin < 1440) {
    const h = Math.floor(diffMin / 60);
    return isZh ? `${h} 小时前` : `${h} ч. назад`;
  }
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mi = String(d.getMinutes()).padStart(2, '0');
  return isZh ? `${mm}-${dd} ${hh}:${mi}` : `${dd}.${mm} ${hh}:${mi}`;
}

function routeForEvent(eventType: string, orderNumber?: string): { route: string; params?: Record<string, any> } {
  const t = eventType.toLowerCase();
  if (t.includes('rfq') || t.includes('offer') || t.includes('quote')) return { route: 'CompareOffers' };
  if (t.includes('ship') || t.includes('track')) return { route: 'Tracking' };
  if (t.includes('pay') || t.includes('invoice')) return { route: 'Payments' };
  if (t.includes('doc')) return { route: 'Documents' };
  if (t.includes('incident')) return { route: 'Incidents' };
  if (orderNumber) return { route: 'OrderDetail', params: { orderNo: orderNumber } };
  return { route: 'OrdersTab' };
}

function badgeForEvent(
  eventType: string,
  isZh: boolean
): { label: string; icon: string; color: string; variant: 'primary' | 'success' | 'warning' | 'error' } {
  const t = eventType.toLowerCase();
  if (t.includes('incident') || t.includes('overdue')) {
    return { label: isZh ? '异常预警' : 'Инцидент', icon: '⚠', color: THEME.colors.error, variant: 'error' };
  }
  if (t.includes('pay') || t.includes('invoice')) {
    return { label: isZh ? '跨境结算' : 'Оплата', icon: '💳', color: THEME.colors.warning, variant: 'warning' };
  }
  if (t.includes('ship') || t.includes('track')) {
    return { label: isZh ? '物流轨迹' : 'Логистика', icon: '🚛', color: THEME.colors.success, variant: 'success' };
  }
  if (t.includes('doc')) {
    return { label: isZh ? '报关单证' : 'Документ', icon: '▤', color: THEME.colors.rail, variant: 'primary' };
  }
  if (t.includes('rfq') || t.includes('offer')) {
    return { label: isZh ? '询报价' : 'RFQ / КП', icon: '📋', color: THEME.colors.primary, variant: 'primary' };
  }
  return { label: isZh ? '订单阶段' : 'Этап заказа', icon: '📦', color: THEME.colors.primary, variant: 'primary' };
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
    customTodos,
    completedTodoIds,
    toggleTodoDone,
    restoreAllTodos,
    isSyncing,
    refreshLiveData,
  } = useApp();
  const isZh = lang === 'zh';
  const [sectionTab, setSectionTab] = useState<'todo' | 'feed'>('todo');
  const [todoFilter, setTodoFilter] = useState<TodoCategory>('all');
  const [feedFilter, setFeedFilter] = useState<FeedCategory>('all');

  const pendingSync = syncQueue.filter((s) => s.status !== 'applied').length;
  const quickActions = useMemo(() => getQuickActionsForRole(role, pendingSync), [role, pendingSync]);

  // Live KPI metrics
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

  // Synthesize real actionable categorized to-dos from live Redux/Django state + custom todos
  const allTodos = useMemo(
    () =>
      buildCategorizedTodos({
        incidents,
        documents,
        payments,
        orders,
        syncQueue,
        customTodos,
        dashboard,
        role,
        isZh,
      }),
    [incidents, documents, payments, orders, syncQueue, customTodos, dashboard, role, isZh]
  );

  const activeTodos = useMemo(
    () => allTodos.filter((t) => !completedTodoIds.includes(t.id)),
    [allTodos, completedTodoIds]
  );

  const filteredTodos = useMemo(() => {
    if (todoFilter === 'all') return activeTodos;
    if (todoFilter === 'overdue') return activeTodos.filter((t) => t.urgent || t.category === 'overdue');
    return activeTodos.filter((t) => t.category === todoFilter);
  }, [activeTodos, todoFilter]);

  const allowedCats = useMemo(() => RBAC.allowedTodoCategories(role), [role]);
  const todoChips: { k: TodoCategory; zh: string; ru: string; count: number; alert?: boolean }[] = [
    { k: 'all' as const, zh: '全部', ru: 'Все', count: activeTodos.length },
    {
      k: 'overdue' as const,
      zh: '紧急/逾期',
      ru: 'Срочно',
      count: activeTodos.filter((t) => t.urgent || t.category === 'overdue').length,
      alert: true,
    },
    { k: 'rfq' as const, zh: '询报价', ru: 'RFQ', count: activeTodos.filter((t) => t.category === 'rfq').length },
    { k: 'order' as const, zh: '订单/物流', ru: 'Заказы', count: activeTodos.filter((t) => t.category === 'order').length },
    { k: 'doc' as const, zh: '报关单证', ru: 'Документы', count: activeTodos.filter((t) => t.category === 'doc').length },
    { k: 'finance' as const, zh: '跨境结算', ru: 'Оплаты', count: activeTodos.filter((t) => t.category === 'finance').length },
  ].filter((c) => c.k === 'all' || allowedCats.includes(c.k));

  const rawLiveEvents = dashboard?.recentEvents ?? [];
  const hasServerEvents = rawLiveEvents.length > 0;
  const liveEvents = useMemo(() => {
    if (hasServerEvents) return rawLiveEvents;
    // Offline fallback timeline derived from local Redux state
    return [
      ...incidents.slice(0, 2).map((inc) => ({
        eventType: 'incident',
        orderNumber: inc.orderNo,
        titleZh: `登记履约异常：${inc.titleZh}`,
        titleRu: `Зарегистрирован инцидент: ${inc.titleRu}`,
        actorName: isZh ? inc.reporterZh : inc.reporterRu,
        timestamp: inc.time,
      })),
      ...payments.slice(0, 2).map((p) => ({
        eventType: 'payment',
        orderNumber: p.orderNo,
        titleZh: `结算单 ${p.number}（${formatCompactCny(p.amountCny, true)}）`,
        titleRu: `Счёт ${p.number} (${formatCompactCny(p.amountCny, false)})`,
        actorName: isZh ? p.counterpartyZh : p.counterpartyRu,
        timestamp: isZh ? '今日' : 'Сегодня',
      })),
      ...orders.slice(0, 2).map((o) => ({
        eventType: 'stage',
        orderNumber: o.number,
        titleZh: `订单「${o.titleZh}」推进至第 ${o.stageCurrent}/${o.stageTotal} 阶段`,
        titleRu: `Заказ «${o.titleRu}»: этап ${o.stageCurrent}/${o.stageTotal}`,
        actorName: isZh ? o.supplierZh : o.supplierRu,
        timestamp: o.eta,
      })),
    ];
  }, [hasServerEvents, rawLiveEvents, incidents, payments, orders, isZh]);

  const filteredEvents = useMemo(
    () => liveEvents.filter((ev) => feedFilter === 'all' || classifyFeedEvent(ev.eventType) === feedFilter),
    [liveEvents, feedFilter]
  );

  const feedChips: { k: FeedCategory; zh: string; ru: string; count: number }[] = [
    { k: 'all', zh: '全部', ru: 'Все', count: liveEvents.length },
    { k: 'stage', zh: '订单阶段', ru: 'Этапы', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'stage').length },
    { k: 'tracking', zh: '物流轨迹', ru: 'Логистика', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'tracking').length },
    { k: 'document', zh: '报关单证', ru: 'Документы', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'document').length },
    { k: 'payment', zh: '跨境结算', ru: 'Оплаты', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'payment').length },
    { k: 'other', zh: '异常/询价', ru: 'Риски/RFQ', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'other').length },
  ];
  const attentionCount = Math.max(activeTodos.length, (dashboard?.attentionRequired ?? 0) - completedTodoIds.length);
  const urgentCount = activeTodos.filter((t) => t.urgent || t.category === 'overdue').length;
  const openRfqCount = dashboard?.openRequests ?? 1;
  const activeOrdersCount = dashboard?.activeOrders ?? orders.length;
  const riskTotal = expiringDocsCount + openIncidentsCount;

  const markDone = (id: string) => {
    toggleTodoDone(id);
  };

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

        {/* Live CBR FX Ticker Bar (Commercial roles only) */}
        {RBAC.canViewCommercial(role) && (
          <Pressable style={styles.fxBar} onPress={() => navigation.navigate('FXCenter')}>
            <Text style={styles.fxText} numberOfLines={1}>
              💱 {fxRates.source}：{`1 CNY = ${fxRates.cnyToRub.toFixed(2)} ₽`} · {`1 USD = ${fxRates.usdToCny.toFixed(2)} ¥`}
            </Text>
            <Text style={styles.fxLink}>{isZh ? '换算 →' : 'Курсы →'}</Text>
          </Pressable>
        )}

        {/* 4-Grid Live KPI Cards (Role-Scoped) */}
        <View style={styles.kpiGrid}>
          <Pressable
            style={[styles.kpiCard, { borderColor: THEME.colors.highlightBorder }]}
            onPress={() => {
              setSectionTab('todo');
              setTodoFilter(urgentCount > 0 ? 'overdue' : 'all');
            }}
          >
            <Text style={[styles.kpiVal, { color: THEME.colors.primary }]}>{attentionCount}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '待处理事项' : 'Требуют внимания'}</Text>
            <Text style={[styles.kpiSub, { color: urgentCount > 0 ? THEME.colors.error : THEME.colors.textSecondary }]}>
              {isZh ? `${urgentCount} 紧急 · ${activeTodos.length} 待办` : `${urgentCount} срочно · ${activeTodos.length} задач`}
            </Text>
          </Pressable>

          <Pressable style={styles.kpiCard} onPress={() => navigation.navigate('OrdersTab')}>
            <Text style={[styles.kpiVal, { color: THEME.colors.success }]}>{activeOrdersCount}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '进行中订单' : 'Активные заказы'}</Text>
            <Text style={styles.kpiSub}>
              {RBAC.canViewCommercial(role)
                ? isZh ? `总额 ${formatCompactCny(totalOrdersCny, true)}` : `Сумма ${formatCompactCny(totalOrdersCny, false)}`
                : isZh ? '按角色权限脱敏金额' : 'Коммерч. данные скрыты'}
            </Text>
          </Pressable>

          {RBAC.canAccessPayments(role) ? (
            <Pressable style={[styles.kpiCard, { borderColor: '#FDE68A' }]} onPress={() => navigation.navigate('Payments')}>
              <Text style={[styles.kpiVal, { color: THEME.colors.warning }]}>{formatCompactCny(pendingPayCny, isZh)}</Text>
              <Text style={styles.kpiLabel}>{isZh ? '待结算金额' : 'К оплате'}</Text>
              <Text style={[styles.kpiSub, { color: THEME.colors.warning }]}>
                {formatCompactRub(pendingPayCny * fxRates.cnyToRub, isZh)}
              </Text>
            </Pressable>
          ) : role === 'R4_CUSTOMS' ? (
            <Pressable style={[styles.kpiCard, { borderColor: '#DDD6FE' }]} onPress={() => navigation.navigate('Documents')}>
              <Text style={[styles.kpiVal, { color: THEME.colors.rail }]}>
                {documents.filter((d) => d.status !== 'verified').length}
              </Text>
              <Text style={styles.kpiLabel}>{isZh ? '待核验单证' : 'Док. на проверке'}</Text>
              <Text style={styles.kpiSub}>{isZh ? '点击进入报关验真' : 'Перейти к проверке R4'}</Text>
            </Pressable>
          ) : (
            <Pressable style={[styles.kpiCard, { borderColor: '#DDD6FE' }]} onPress={() => navigation.navigate('Tracking')}>
              <Text style={[styles.kpiVal, { color: THEME.colors.rail }]}>{pendingSync}</Text>
              <Text style={styles.kpiLabel}>{isZh ? '离线待同步' : 'Офлайн-очередь'}</Text>
              <Text style={styles.kpiSub}>{isZh ? '发运/扫码作业队列' : 'Операции отгрузки'}</Text>
            </Pressable>
          )}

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

        {/* Segmented Switch: Categorized To-Dos vs Live Activity Feed */}
        <View style={styles.sectionSwitch}>
          <Pressable
            style={[styles.segBtn, sectionTab === 'todo' && styles.segBtnActive]}
            onPress={() => setSectionTab('todo')}
          >
            <Text style={[styles.segText, sectionTab === 'todo' && styles.segTextActive]}>
              📋 {isZh ? `分类待办 (${activeTodos.length})` : `Задачи (${activeTodos.length})`}
            </Text>
          </Pressable>
          <Pressable
            style={[styles.segBtn, sectionTab === 'feed' && styles.segBtnActive]}
            onPress={() => setSectionTab('feed')}
          >
            <Text style={[styles.segText, sectionTab === 'feed' && styles.segTextActive]}>
              ⚡ {isZh ? `实时动态 (${liveEvents.length})` : `События (${liveEvents.length})`}
            </Text>
          </Pressable>
        </View>

        {sectionTab === 'todo' ? (
          <>
            {/* 6 Category Filter Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {todoChips.map((c) => {
                const act = todoFilter === c.k;
                const isRed = Boolean(c.alert && c.count > 0 && !act);
                return (
                  <Pressable
                    key={c.k}
                    style={[
                      styles.chip,
                      act && styles.chipActive,
                      isRed && { backgroundColor: THEME.colors.errorBg, borderColor: '#FECACA' },
                    ]}
                    onPress={() => setTodoFilter(c.k)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        act && styles.chipTextActive,
                        isRed && { color: THEME.colors.error, fontWeight: '700' },
                      ]}
                    >
                      {isZh ? `${c.zh} (${c.count})` : `${c.ru} (${c.count})`}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Completed Restore Bar + Full Todo Center Link */}
            <View style={styles.rowBetween}>
              <Pressable onPress={() => navigation.navigate('Todos', { category: todoFilter, openCreate: true })}>
                <Text style={styles.restoreLink}>+ {isZh ? '新建待办' : 'Новая задача'}</Text>
              </Pressable>
              <Pressable onPress={() => navigation.navigate('Todos', { category: todoFilter })}>
                <Text style={styles.restoreLink}>
                  {isZh ? `全部待办中心 (${activeTodos.length}) →` : `Все задачи (${activeTodos.length}) →`}
                </Text>
              </Pressable>
            </View>

            {completedTodoIds.length > 0 && (
              <View style={styles.doneBanner}>
                <Text style={styles.doneBannerText}>
                  {isZh ? `已标为完成：${completedTodoIds.length} 项（已持久化）` : `Выполнено: ${completedTodoIds.length}`}
                </Text>
                <Pressable onPress={restoreAllTodos}>
                  <Text style={styles.restoreLink}>{isZh ? '全部恢复' : 'Восстановить'}</Text>
                </Pressable>
              </View>
            )}

            {/* Actionable To-Do Cards (top 4 preview on workspace, full list in TodosScreen) */}
            {filteredTodos.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {isZh ? '🎉 当前分类待办已全部清零！' : '🎉 Все задачи в этой категории выполнены!'}
                </Text>
              </View>
            ) : (
              filteredTodos.slice(0, 4).map((item) => (
                <View
                  key={item.id}
                  style={[
                    styles.taskCard,
                    {
                      borderLeftWidth: 4,
                      borderLeftColor: item.urgent
                        ? THEME.colors.error
                        : item.category === 'finance'
                        ? THEME.colors.warning
                        : THEME.colors.primary,
                    },
                  ]}
                >
                  <View style={styles.rowBetween}>
                    <StatusPill label={item.badgeLabel} variant={item.badgeVariant} />
                    <Pressable style={styles.doneChip} onPress={() => markDone(item.id)}>
                      <Text style={styles.doneChipText}>✓ {isZh ? '已办' : 'Готово'}</Text>
                    </Pressable>
                  </View>
                  <Text style={styles.taskTitle}>{item.title}</Text>
                  <Text style={styles.taskMeta}>{item.meta}</Text>
                  {item.targetRoute && (
                    <View style={styles.cardFooter}>
                      <Pressable
                        style={styles.goBtn}
                        onPress={() => navigation.navigate(item.targetRoute, item.targetParams)}
                      >
                        <Text style={styles.goBtnText}>{isZh ? '立即处理 →' : 'Перейти к задаче →'}</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              ))
            )}
          </>
        ) : (
          <>
            {/* Live Feed Source + Refresh Bar */}
            <View style={styles.feedMetaBar}>
              <Text style={styles.feedMetaText}>
                {hasServerEvents
                  ? isZh ? '● 实时同步自 Django 业务事件流' : '● Прямая лента событий Django API'
                  : isZh ? '● 本地演示动态（连接后端后自动实时同步）' : '● Локальная демо-лента (офлайн)'}
              </Text>
              <Pressable onPress={refreshLiveData}>
                <Text style={styles.restoreLink}>↻ {isZh ? '刷新' : 'Обновить'}</Text>
              </Pressable>
            </View>

            {/* 6 Feed Category Chips */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {feedChips.map((c) => {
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

            {filteredEvents.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {isZh ? '该分类暂无实时动态，下拉页面可刷新最新记录' : 'В этой категории пока нет событий.'}
                </Text>
              </View>
            ) : (
              <View style={styles.timelineWrap}>
                {filteredEvents.map((ev, idx) => {
                  const badge = badgeForEvent(ev.eventType, isZh);
                  const nav = routeForEvent(ev.eventType, ev.orderNumber);
                  const actor = ev.actorName ? localizeApiMessage(ev.actorName, lang) : '';
                  const isLast = idx === filteredEvents.length - 1;
                  return (
                    <View key={`ev-${idx}-${ev.orderNumber}-${ev.timestamp}`} style={styles.timelineRow}>
                      <View style={styles.railCol}>
                        <View style={[styles.railDot, { backgroundColor: badge.color }]}>
                          <Text style={styles.railIcon}>{badge.icon}</Text>
                        </View>
                        {!isLast && <View style={styles.railLine} />}
                      </View>
                      <Pressable
                        style={styles.timelineCard}
                        onPress={() => navigation.navigate(nav.route, nav.params)}
                      >
                        <View style={styles.rowBetween}>
                          <StatusPill label={badge.label} variant={badge.variant} />
                          <Text style={styles.openText}>{formatEventTime(ev.timestamp, isZh)}</Text>
                        </View>
                        <Text style={styles.taskTitle}>{isZh ? ev.titleZh : ev.titleRu}</Text>
                        <View style={styles.rowBetween}>
                          <Text style={styles.taskMeta} numberOfLines={1}>
                            {[ev.orderNumber, actor].filter(Boolean).join(' · ')}
                          </Text>
                          <Text style={styles.feedGoLink}>{isZh ? '详情 →' : 'Открыть →'}</Text>
                        </View>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            )}
          </>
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
  sectionSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 11,
    padding: 3,
    gap: 4,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segBtnActive: { backgroundColor: THEME.colors.primary },
  segText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.textSecondary },
  segTextActive: { color: '#FFFFFF' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chipRow: { gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  chipActive: { backgroundColor: THEME.colors.primary, borderColor: THEME.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  doneBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.successBg,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  doneBannerText: { fontSize: 12, fontWeight: '600', color: THEME.colors.success },
  restoreLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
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
  doneChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: THEME.colors.background,
    borderWidth: 1,
    borderColor: THEME.colors.border,
  },
  doneChipText: { fontSize: 11, fontWeight: '700', color: THEME.colors.textSecondary },
  openText: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.textSecondary },
  taskTitle: { fontSize: 14, fontWeight: '700', color: THEME.colors.text },
  taskMeta: { fontSize: 11.5, color: THEME.colors.textSecondary },
  cardFooter: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 2 },
  goBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: THEME.colors.highlightBg,
  },
  goBtnText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },
  feedMetaBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  feedMetaText: { fontSize: 11.5, fontWeight: '600', color: THEME.colors.success, flex: 1 },
  timelineWrap: { gap: 2 },
  timelineRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  railCol: { width: 26, alignItems: 'center' },
  railDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  railIcon: { fontSize: 11 },
  railLine: { width: 2, flex: 1, backgroundColor: THEME.colors.border, marginVertical: 3 },
  timelineCard: {
    flex: 1,
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 12,
    padding: 12,
    gap: 5,
    marginBottom: 10,
  },
  feedGoLink: { fontSize: 11.5, fontWeight: '700', color: THEME.colors.primary },
});
