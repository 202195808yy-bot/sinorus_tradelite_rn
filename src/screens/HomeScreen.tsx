import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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

function getQuickActionsForRole(role: UserRole, pendingSync: number): QuickActionDef[] {
  const offlineTile: QuickActionDef = {
    ic: '⇅',
    zh: pendingSync > 0 ? `离线(${pendingSync})` : '离线同步',
    ru: pendingSync > 0 ? `Офл.(${pendingSync})` : 'Офлайн',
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
        { ic: '🚛', zh: '登记发运', ru: 'Отгрузка', route: 'ShipmentDispatch', bg: THEME.colors.successBg },
        { ic: '🧭', zh: '物流跟踪', ru: 'Трекинг', route: 'Tracking', bg: THEME.colors.railBg },
        { ic: '⚠', zh: '异常上报', ru: 'Инциденты', route: 'Incidents', bg: THEME.colors.warningBg },
      ];
    case 'R4_CUSTOMS':
      return [
        { ic: '▤', zh: '报关核验', ru: 'Проверка', route: 'Documents', bg: THEME.colors.highlightBg },
        { ic: '⊞', zh: '口岸扫码', ru: 'Сканер КПП', route: 'Scanner', bg: THEME.colors.successBg },
        { ic: '⚠', zh: '查验异常', ru: 'Риски', route: 'Incidents', bg: THEME.colors.errorBg },
        offlineTile,
      ];
    case 'R5_FINANCE':
      return [
        { ic: '💳', zh: '跨境结算', ru: 'Расчёты', route: 'Payments', bg: THEME.colors.warningBg },
        { ic: '💱', zh: '实时汇率', ru: 'Курсы', route: 'FXCenter', bg: THEME.colors.railBg },
        { ic: '📦', zh: '订单台账', ru: 'Заказы', route: 'OrdersTab', bg: THEME.colors.successBg },
        offlineTile,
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
  if (diffMin >= 1 && diffMin < 60) return isZh ? `${diffMin} 分钟前` : `${diffMin} мин.`;
  if (diffMin >= 60 && diffMin < 1440) {
    const h = Math.floor(diffMin / 60);
    return isZh ? `${h} 小时前` : `${h} ч.`;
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
    return activeTodos.filter((t) => t.category === todoFilter);
  }, [activeTodos, todoFilter]);

  const allowedCats = useMemo(() => RBAC.allowedTodoCategories(role), [role]);
  const todoChips: { k: TodoCategory; zh: string; ru: string; count: number; alert?: boolean }[] = [
    { k: 'all' as const, zh: '全部', ru: 'Все', count: activeTodos.length },
    {
      k: 'overdue' as const,
      zh: '异常',
      ru: 'Инциденты',
      count: activeTodos.filter((t) => t.category === 'overdue').length,
      alert: true,
    },
    { k: 'doc' as const, zh: '单证', ru: 'Док.', count: activeTodos.filter((t) => t.category === 'doc').length },
    { k: 'finance' as const, zh: '结算', ru: 'Оплаты', count: activeTodos.filter((t) => t.category === 'finance').length },
    { k: 'order' as const, zh: '订单', ru: 'Заказы', count: activeTodos.filter((t) => t.category === 'order').length },
    { k: 'rfq' as const, zh: '询报价', ru: 'RFQ', count: activeTodos.filter((t) => t.category === 'rfq').length },
  ].filter((c) => c.k === 'all' || allowedCats.includes(c.k));

  const rawLiveEvents = dashboard?.recentEvents ?? [];
  const hasServerEvents = rawLiveEvents.length > 0;
  const liveEvents = useMemo(() => {
    if (hasServerEvents) return rawLiveEvents;
    return [
      ...incidents.slice(0, 2).map((inc) => ({
        eventType: 'incident',
        orderNumber: inc.orderNo,
        titleZh: `登记履约异常：${inc.titleZh}`,
        titleRu: `Инцидент: ${inc.titleRu}`,
        actorName: isZh ? inc.reporterZh : inc.reporterRu,
        timestamp: inc.time,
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
  }, [hasServerEvents, rawLiveEvents, incidents, orders, isZh]);

  const filteredEvents = useMemo(
    () => liveEvents.filter((ev) => feedFilter === 'all' || classifyFeedEvent(ev.eventType) === feedFilter),
    [liveEvents, feedFilter]
  );

  const feedChips: { k: FeedCategory; zh: string; ru: string; count: number }[] = [
    { k: 'all', zh: '全部', ru: 'Все', count: liveEvents.length },
    { k: 'stage', zh: '阶段', ru: 'Этапы', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'stage').length },
    { k: 'tracking', zh: '物流', ru: 'Логистика', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'tracking').length },
    { k: 'document', zh: '单证', ru: 'Док.', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'document').length },
    { k: 'payment', zh: '结算', ru: 'Оплаты', count: liveEvents.filter((e) => classifyFeedEvent(e.eventType) === 'payment').length },
  ];

  const attentionCount = activeTodos.length;
  const urgentCount = activeTodos.filter((t) => t.urgent || t.category === 'overdue').length;
  const docRiskCount = activeTodos.filter((t) => t.category === 'doc').length;
  const incidentRiskCount = activeTodos.filter((t) => t.category === 'overdue').length;
  const activeOrdersCount = orders.filter((o) => o.progress < 1).length;
  const riskTotal = docRiskCount + incidentRiskCount;

  return (
    <SafeAreaView style={styles.root} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={<RefreshControl refreshing={isSyncing} onRefresh={refreshLiveData} />}
      >
        {/* 1. Airy Borderless Greeting Header (RU/ZH safe, no name/role truncation) */}
        <View style={styles.heroHeader}>
          <View style={{ flex: 1, paddingRight: 10 }}>
            <Text
              style={[styles.greetingTitle, !isZh && { fontSize: 18 }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {isZh ? `你好，${userDisplayName}` : `Привет, ${userDisplayName}`}
            </Text>
            <Pressable style={styles.orgInline} onPress={() => navigation.navigate('MoreTab')}>
              <Text style={styles.orgText} numberOfLines={1}>
                {isZh ? companyNameCn : companyNameRu}
              </Text>
              <Text style={styles.roleTag} numberOfLines={1}>
                {getRoleLabel(role, lang)} ▾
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

        {/* 2. Unified 2x2 Summary Card + Integrated FX Strip (replaces 5 separate boxes) */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Pressable
              style={[styles.summaryCell, styles.cellRightBorder]}
              onPress={() => {
                setSectionTab('todo');
                setTodoFilter(urgentCount > 0 ? 'overdue' : 'all');
              }}
            >
              <Text style={[styles.kpiVal, { color: THEME.colors.primary }]}>{attentionCount}</Text>
              <Text style={styles.kpiLabel}>{isZh ? '待办事项' : 'Задачи'}</Text>
              <Text style={[styles.kpiSub, urgentCount > 0 && { color: THEME.colors.error }]}>
                {urgentCount > 0
                  ? isZh ? `${urgentCount} 项紧急` : `${urgentCount} срочно`
                  : isZh ? '暂无逾期' : 'Без просрочек'}
              </Text>
            </Pressable>

            <Pressable style={styles.summaryCell} onPress={() => navigation.navigate('OrdersTab')}>
              <Text style={[styles.kpiVal, { color: THEME.colors.success }]}>{activeOrdersCount}</Text>
              <Text style={styles.kpiLabel}>{isZh ? '进行中订单' : 'Заказы'}</Text>
              <Text style={styles.kpiSub}>
                {RBAC.canViewCommercial(role)
                  ? formatCompactCny(totalOrdersCny, isZh)
                  : isZh ? '履约跟踪中' : 'В исполнении'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.summaryDivider} />

          <View style={styles.summaryRow}>
            {RBAC.canAccessPayments(role) ? (
              <Pressable style={[styles.summaryCell, styles.cellRightBorder]} onPress={() => navigation.navigate('Payments')}>
                <Text style={[styles.kpiVal, { color: THEME.colors.warning }]}>{formatCompactCny(pendingPayCny, isZh)}</Text>
                <Text style={styles.kpiLabel}>{isZh ? '待结算金额' : 'К оплате'}</Text>
                <Text style={styles.kpiSub}>{formatCompactRub(pendingPayCny * fxRates.cnyToRub, isZh)}</Text>
              </Pressable>
            ) : role === 'R4_CUSTOMS' ? (
              <Pressable style={[styles.summaryCell, styles.cellRightBorder]} onPress={() => navigation.navigate('Documents')}>
                <Text style={[styles.kpiVal, { color: THEME.colors.rail }]}>
                  {documents.filter((d) => d.status !== 'verified').length}
                </Text>
                <Text style={styles.kpiLabel}>{isZh ? '待核验单证' : 'На проверке'}</Text>
                <Text style={styles.kpiSub}>{isZh ? '报关清关核验' : 'Проверка R4'}</Text>
              </Pressable>
            ) : (
              <Pressable style={[styles.summaryCell, styles.cellRightBorder]} onPress={() => navigation.navigate('OfflineSync')}>
                <Text style={[styles.kpiVal, { color: THEME.colors.rail }]}>{pendingSync}</Text>
                <Text style={styles.kpiLabel}>{isZh ? '离线待同步' : 'Офлайн-очередь'}</Text>
                <Text style={styles.kpiSub}>{isZh ? '作业队列' : 'Операции'}</Text>
              </Pressable>
            )}

            <Pressable
              style={styles.summaryCell}
              onPress={() => {
                if (incidentRiskCount === 0 && docRiskCount > 0 && RBAC.canAccessDocuments(role)) {
                  navigation.navigate('Documents');
                } else {
                  navigation.navigate('Incidents');
                }
              }}
            >
              <Text style={[styles.kpiVal, { color: riskTotal > 0 ? THEME.colors.error : THEME.colors.text }]}>{riskTotal}</Text>
              <Text style={styles.kpiLabel}>{isZh ? '预警与异常' : 'Риски'}</Text>
              <Text style={styles.kpiSub}>
                {isZh ? `${docRiskCount} 单证 · ${incidentRiskCount} 异常` : `${docRiskCount} док. · ${incidentRiskCount} инц.`}
              </Text>
            </Pressable>
          </View>

          {RBAC.canViewCommercial(role) && (
            <Pressable style={styles.fxStrip} onPress={() => navigation.navigate('FXCenter')}>
              <Text style={styles.fxText} numberOfLines={1}>
                💱 {fxRates.source} · 1 CNY = {fxRates.cnyToRub.toFixed(2)} ₽
              </Text>
              <Text style={styles.fxLink}>{isZh ? '汇率换算 →' : 'Курсы →'}</Text>
            </Pressable>
          )}
        </View>

        {/* 3. Airy Borderless 4-Icon Quick Actions */}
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

        {/* 4. Focused To-Do / Live Feed Section */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionSwitch}>
              <Pressable
                style={[styles.segBtn, sectionTab === 'todo' && styles.segBtnActive]}
                onPress={() => setSectionTab('todo')}
              >
                <Text style={[styles.segText, sectionTab === 'todo' && styles.segTextActive]}>
                  {isZh ? `待办 (${activeTodos.length})` : `Задачи (${activeTodos.length})`}
                </Text>
              </Pressable>
              <Pressable
                style={[styles.segBtn, sectionTab === 'feed' && styles.segBtnActive]}
                onPress={() => setSectionTab('feed')}
              >
                <Text style={[styles.segText, sectionTab === 'feed' && styles.segTextActive]}>
                  {isZh ? `动态 (${liveEvents.length})` : `События (${liveEvents.length})`}
                </Text>
              </Pressable>
            </View>

            {sectionTab === 'todo' ? (
              <Pressable
                style={styles.miniActionBtn}
                onPress={() => navigation.navigate('Todos', { category: todoFilter, openCreate: true })}
              >
                <Text style={styles.miniActionText}>+ {isZh ? '备忘' : 'Заметка'}</Text>
              </Pressable>
            ) : (
              <Pressable style={styles.miniActionBtn} onPress={refreshLiveData}>
                <Text style={styles.miniActionText}>↻ {isZh ? '刷新' : 'Обн.'}</Text>
              </Pressable>
            )}
          </View>

          {sectionTab === 'todo' ? (
            <>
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
                        {isZh ? `${c.zh} ${c.count}` : `${c.ru} ${c.count}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {filteredTodos.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    {isZh ? '🎉 当前分类待办已全部清空' : '🎉 Все задачи в этой категории выполнены'}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {filteredTodos.slice(0, 3).map((item) => {
                    const ctaLabel =
                      item.category === 'overdue'
                        ? isZh ? '去处理异常 →' : 'К инциденту →'
                        : item.category === 'doc'
                        ? isZh ? '去处理单证 →' : 'К документам →'
                        : item.category === 'finance'
                        ? isZh ? '去结算核销 →' : 'К оплатам →'
                        : item.category === 'rfq'
                        ? isZh ? '去处理询报价 →' : 'К RFQ/КП →'
                        : isZh ? '去推进订单 →' : 'К заказу →';
                    return (
                      <Pressable
                        key={item.id}
                        style={[
                          styles.taskCard,
                          {
                            borderLeftColor: item.urgent
                              ? THEME.colors.error
                              : item.category === 'finance'
                              ? THEME.colors.warning
                              : THEME.colors.primary,
                          },
                        ]}
                        onPress={() => item.targetRoute && navigation.navigate(item.targetRoute, item.targetParams)}
                      >
                        <View style={styles.rowBetween}>
                          <StatusPill label={item.badgeLabel} variant={item.badgeVariant} />
                          <Pressable
                            style={styles.doneChip}
                            onPress={(e) => {
                              e.stopPropagation();
                              toggleTodoDone(item.id);
                            }}
                          >
                            <Text style={styles.doneChipText}>✓ {isZh ? '已办' : 'Готово'}</Text>
                          </Pressable>
                        </View>
                        <Text style={styles.taskTitle} numberOfLines={2}>{item.title}</Text>
                        <View style={styles.rowBetween}>
                          <Text style={[styles.taskMeta, { flex: 1 }]} numberOfLines={1}>{item.meta}</Text>
                          {Boolean(item.targetRoute) && (
                            <Text style={styles.taskCta}>{ctaLabel}</Text>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <View style={styles.footerRow}>
                {completedTodoIds.length > 0 ? (
                  <Pressable onPress={restoreAllTodos}>
                    <Text style={styles.subtleLink}>
                      {isZh ? `恢复已办 (${completedTodoIds.length})` : `Вернуть (${completedTodoIds.length})`}
                    </Text>
                  </Pressable>
                ) : (
                  <View />
                )}
                <Pressable onPress={() => navigation.navigate('Todos', { category: todoFilter })}>
                  <Text style={styles.viewAllLink}>
                    {isZh ? `查看全部待办 (${activeTodos.length}) →` : `Все задачи (${activeTodos.length}) →`}
                  </Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {feedChips.map((c) => {
                  const act = feedFilter === c.k;
                  return (
                    <Pressable key={c.k} style={[styles.chip, act && styles.chipActive]} onPress={() => setFeedFilter(c.k)}>
                      <Text style={[styles.chipText, act && styles.chipTextActive]}>
                        {isZh ? `${c.zh} ${c.count}` : `${c.ru} ${c.count}`}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              {filteredEvents.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    {isZh ? '该分类暂无实时动态' : 'В этой категории пока нет событий'}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {filteredEvents.slice(0, 6).map((ev, idx) => {
                    const badge = badgeForEvent(ev.eventType, isZh);
                    const nav = routeForEvent(ev.eventType, ev.orderNumber);
                    const actor = ev.actorName ? localizeApiMessage(ev.actorName, lang) : '';
                    return (
                      <Pressable
                        key={`ev-${idx}-${ev.orderNumber}-${ev.timestamp}`}
                        style={styles.feedCard}
                        onPress={() => navigation.navigate(nav.route, nav.params)}
                      >
                        <View style={[styles.feedIconDot, { backgroundColor: badge.color }]}>
                          <Text style={styles.feedIconTxt}>{badge.icon}</Text>
                        </View>
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={styles.rowBetween}>
                            <Text style={[styles.feedBadgeTxt, { color: badge.color }]}>{badge.label}</Text>
                            <Text style={styles.feedTime}>{formatEventTime(ev.timestamp, isZh)}</Text>
                          </View>
                          <Text style={styles.taskTitle} numberOfLines={2}>{isZh ? ev.titleZh : ev.titleRu}</Text>
                          <Text style={styles.taskMeta} numberOfLines={1}>
                            {[ev.orderNumber, actor].filter(Boolean).join(' · ')}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: THEME.colors.background },
  body: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 32, gap: 18 },

  heroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  greetingTitle: { fontSize: 20, fontWeight: '800', color: THEME.colors.text, letterSpacing: -0.3 },
  orgInline: { marginTop: 4, flexDirection: 'row', alignItems: 'center', gap: 6 },
  orgText: { fontSize: 12.5, fontWeight: '600', color: THEME.colors.textSecondary, flexShrink: 1 },
  roleTag: {
    fontSize: 11.5,
    fontWeight: '700',
    color: THEME.colors.primary,
    flexShrink: 0,
  },

  summaryCard: {
    backgroundColor: THEME.colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    overflow: 'hidden',
  },
  summaryRow: { flexDirection: 'row' },
  summaryCell: { flex: 1, paddingVertical: 15, paddingHorizontal: 16, gap: 3 },
  cellRightBorder: { borderRightWidth: 1, borderRightColor: THEME.colors.divider },
  summaryDivider: { height: 1, backgroundColor: THEME.colors.divider },
  kpiVal: { fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  kpiLabel: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.text, marginTop: 2 },
  kpiSub: { fontSize: 11.5, color: THEME.colors.textSecondary },
  fxStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: THEME.colors.highlightBg,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: THEME.colors.highlightBorder,
  },
  fxText: { fontSize: 12, fontWeight: '700', color: THEME.colors.primary, flex: 1 },
  fxLink: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },

  quickRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4 },
  quickTile: { flex: 1, alignItems: 'center', gap: 7 },
  quickIconBox: { width: 48, height: 48, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  quickIcon: { fontSize: 20, fontWeight: '800', color: THEME.colors.text },
  quickLabel: { fontSize: 12, fontWeight: '700', color: THEME.colors.text },

  sectionBlock: { gap: 12 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  sectionSwitch: {
    flexDirection: 'row',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 10,
    padding: 3,
    gap: 2,
  },
  segBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 7 },
  segBtnActive: { backgroundColor: THEME.colors.primary },
  segText: { fontSize: 12.5, fontWeight: '700', color: THEME.colors.textSecondary },
  segTextActive: { color: '#FFFFFF' },
  miniActionBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    backgroundColor: THEME.colors.highlightBg,
  },
  miniActionText: { fontSize: 12, fontWeight: '800', color: THEME.colors.primary },

  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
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

  emptyCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 22,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13, color: THEME.colors.textSecondary },

  taskCard: {
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderLeftWidth: 4,
    borderRadius: 14,
    padding: 14,
    gap: 7,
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
  taskTitle: { fontSize: 14, fontWeight: '700', color: THEME.colors.text, lineHeight: 20 },
  taskMeta: { fontSize: 12, color: THEME.colors.textSecondary },
  taskCta: { fontSize: 11.5, fontWeight: '800', color: THEME.colors.primary },

  footerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 2 },
  subtleLink: { fontSize: 12, fontWeight: '600', color: THEME.colors.textSecondary },
  viewAllLink: { fontSize: 13, fontWeight: '800', color: THEME.colors.primary },

  feedCard: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    backgroundColor: THEME.colors.surface,
    borderWidth: 1,
    borderColor: THEME.colors.border,
    borderRadius: 14,
    padding: 13,
  },
  feedIconDot: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  feedIconTxt: { fontSize: 14 },
  feedBadgeTxt: { fontSize: 11.5, fontWeight: '800' },
  feedTime: { fontSize: 11, color: THEME.colors.textMuted },
});
