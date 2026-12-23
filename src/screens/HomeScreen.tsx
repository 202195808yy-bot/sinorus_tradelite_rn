import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeaderBar } from '../components/HeaderBar';
import { StatusPill } from '../components/StatusPill';
import { useApp } from '../context/AppContext';
import { getRoleLabel } from '../i18n/translations';
import { THEME } from '../theme/theme';
import { UserRole } from '../types/models';

type TodoCategory = 'all' | 'overdue' | 'rfq' | 'order' | 'doc' | 'finance';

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
  const [sectionTab, setSectionTab] = useState<'todo' | 'feed'>('todo');
  const [todoFilter, setTodoFilter] = useState<TodoCategory>('all');
  const [doneIds, setDoneIds] = useState<string[]>([]);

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

  // Synthesize real actionable categorized to-dos from live Redux/Django state
  const allTodos = useMemo<ActionableTodo[]>(() => {
    const items: ActionableTodo[] = [];

    // 1. Open / in-progress incidents -> urgent/overdue
    incidents
      .filter((inc) => inc.status !== 'resolved')
      .forEach((inc) => {
        items.push({
          id: `todo-inc-${inc.id}`,
          category: 'overdue',
          urgent: true,
          priority: 1,
          badgeLabel: isZh ? '紧急异常' : 'Инцидент',
          badgeVariant: 'error',
          title: isZh ? `处理异常：${inc.titleZh}` : `Инцидент: ${inc.titleRu}`,
          meta: `${inc.orderNo} · ${isZh ? inc.reporterZh : inc.reporterRu} · ${inc.time}`,
          targetRoute: 'Incidents',
        });
      });

    // 2. Missing / expiring / pending documents -> doc (and urgent if missing/expiring)
    documents
      .filter((d) => d.status !== 'verified')
      .forEach((d) => {
        const isUrgent = d.status === 'missing' || d.status === 'expiring';
        items.push({
          id: `todo-doc-${d.id}`,
          category: 'doc',
          urgent: isUrgent,
          priority: isUrgent ? 2 : 5,
          badgeLabel:
            d.status === 'missing'
              ? isZh ? '单证缺失' : 'Нет док.'
              : d.status === 'expiring'
              ? isZh ? '即将到期' : 'Истекает'
              : isZh ? '待审核' : 'На проверке',
          badgeVariant: isUrgent ? 'error' : 'primary',
          title:
            d.status === 'missing'
              ? isZh ? `补传单证：${d.titleZh}` : `Загрузить: ${d.titleRu}`
              : isZh ? `核验单证：${d.titleZh}` : `Проверить: ${d.titleRu}`,
          meta: `${d.orderNo} · ${d.code} · ${d.filename}`,
          targetRoute: 'Documents',
        });
      });

    // 3. Pending / submitted / disputed payments -> finance
    payments
      .filter((p) => p.status !== 'confirmed')
      .forEach((p) => {
        const isDisputed = p.status === 'disputed';
        const isSubmitted = p.status === 'submitted';
        items.push({
          id: `todo-pay-${p.id}`,
          category: 'finance',
          urgent: isDisputed,
          priority: isDisputed ? 2 : 3,
          badgeLabel: isDisputed
            ? isZh ? '款项争议' : 'Спор'
            : isSubmitted
            ? isZh ? '待确认到账' : 'Подтвердить'
            : isZh ? '待付款' : 'К оплате',
          badgeVariant: isDisputed ? 'error' : 'warning',
          title: isSubmitted
            ? isZh ? `核验到账：${p.number} (${formatCompactCny(p.amountCny, true)})` : `Подтвердить: ${p.number} (${formatCompactCny(p.amountCny, false)})`
            : isZh ? `提交付款水单：${p.number} (${formatCompactCny(p.amountCny, true)})` : `Оплатить счёт: ${p.number} (${formatCompactCny(p.amountCny, false)})`,
          meta: `${p.orderNo} · ${isZh ? p.counterpartyZh : p.counterpartyRu} · ${p.channel}`,
          targetRoute: 'Payments',
        });
      });

    // 4. Open RFQs / Supplier Quotes -> rfq
    const openRfqCount = dashboard?.openRequests ?? 1;
    if (openRfqCount > 0 && (role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R6_ADMIN')) {
      items.push({
        id: 'todo-rfq-active',
        category: 'rfq',
        urgent: false,
        priority: 4,
        badgeLabel: isZh ? `询报价 (${openRfqCount})` : `RFQ (${openRfqCount})`,
        badgeVariant: 'primary',
        title:
          role === 'R2_SUPPLIER'
            ? isZh ? `有 ${openRfqCount} 笔采购询价待提交报价` : `Ожидают КП по ${openRfqCount} запросам RFQ`
            : isZh ? `对比供应商报价并确认中标方案` : `Сравнить КП поставщиков и выбрать победителя`,
        meta: isZh ? '支持 CNY/RUB 实时折算与交期排序' : 'Сравнение в CNY/RUB и по срокам поставки',
        targetRoute: role === 'R2_SUPPLIER' ? 'SupplierQuote' : 'CompareOffers',
      });
    }

    // 5. Active orders needing execution / customs / delivery -> order
    orders
      .filter((o) => o.status !== 'delivered')
      .slice(0, 4)
      .forEach((o) => {
        const isCustoms = o.status === 'customs';
        items.push({
          id: `todo-ord-${o.id}`,
          category: 'order',
          urgent: o.incidentsCount > 0,
          priority: isCustoms ? 4 : 6,
          badgeLabel: isCustoms
            ? isZh ? '口岸清关' : 'Таможня'
            : isZh ? `履约 ${o.stageCurrent}/${o.stageTotal}` : `Этап ${o.stageCurrent}/${o.stageTotal}`,
          badgeVariant: isCustoms ? 'warning' : 'primary',
          title: isZh ? `跟进订单：${o.titleZh}` : `Заказ: ${o.titleRu}`,
          meta: `${o.number} · ${isZh ? o.supplierZh : o.supplierRu} · ETA ${o.eta}`,
          targetRoute: 'OrderDetail',
          targetParams: { orderNo: o.number },
        });
      });

    // 6. Pending / conflict offline sync items -> order
    syncQueue
      .filter((op) => op.status !== 'applied')
      .forEach((op) => {
        const isConflict = op.status === 'conflict';
        items.push({
          id: `todo-sync-${op.id}`,
          category: 'order',
          urgent: isConflict,
          priority: isConflict ? 2 : 5,
          badgeLabel: isConflict ? (isZh ? '同步冲突' : 'Конфликт') : isZh ? '离线待发' : 'Офлайн',
          badgeVariant: isConflict ? 'error' : 'warning',
          title: isZh ? `离线同步：${op.titleZh}` : `Офлайн-синк: ${op.titleRu}`,
          meta: `${op.orderNo} · ${op.time}`,
          targetRoute: 'OfflineSync',
        });
      });

    return items.sort((a, b) => a.priority - b.priority);
  }, [incidents, documents, payments, orders, syncQueue, dashboard, role, isZh]);

  const activeTodos = useMemo(() => allTodos.filter((t) => !doneIds.includes(t.id)), [allTodos, doneIds]);

  const filteredTodos = useMemo(() => {
    if (todoFilter === 'all') return activeTodos;
    if (todoFilter === 'overdue') return activeTodos.filter((t) => t.urgent || t.category === 'overdue');
    return activeTodos.filter((t) => t.category === todoFilter);
  }, [activeTodos, todoFilter]);

  const todoChips: { k: TodoCategory; zh: string; ru: string; count: number; alert?: boolean }[] = [
    { k: 'all', zh: '全部', ru: 'Все', count: activeTodos.length },
    {
      k: 'overdue',
      zh: '紧急/逾期',
      ru: 'Срочно',
      count: activeTodos.filter((t) => t.urgent || t.category === 'overdue').length,
      alert: true,
    },
    { k: 'rfq', zh: '询报价', ru: 'RFQ', count: activeTodos.filter((t) => t.category === 'rfq').length },
    { k: 'order', zh: '订单/物流', ru: 'Заказы', count: activeTodos.filter((t) => t.category === 'order').length },
    { k: 'doc', zh: '报关单证', ru: 'Документы', count: activeTodos.filter((t) => t.category === 'doc').length },
    { k: 'finance', zh: '跨境结算', ru: 'Оплаты', count: activeTodos.filter((t) => t.category === 'finance').length },
  ];

  const liveEvents = dashboard?.recentEvents ?? [];
  const attentionCount = Math.max(activeTodos.length, (dashboard?.attentionRequired ?? 0) - doneIds.length);
  const urgentCount = activeTodos.filter((t) => t.urgent || t.category === 'overdue').length;
  const openRfqCount = dashboard?.openRequests ?? 1;
  const activeOrdersCount = dashboard?.activeOrders ?? orders.length;
  const riskTotal = expiringDocsCount + openIncidentsCount;

  const markDone = (id: string) => {
    setDoneIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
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
            onPress={() => {
              setSectionTab('todo');
              setTodoFilter(urgentCount > 0 ? 'overdue' : 'all');
            }}
          >
            <Text style={[styles.kpiVal, { color: THEME.colors.primary }]}>{attentionCount}</Text>
            <Text style={styles.kpiLabel}>{isZh ? '待处理事项' : 'Требуют внимания'}</Text>
            <Text style={[styles.kpiSub, { color: urgentCount > 0 ? THEME.colors.error : THEME.colors.textSecondary }]}>
              {isZh ? `${urgentCount} 紧急 · ${openRfqCount} 询价` : `${urgentCount} срочно · ${openRfqCount} RFQ`}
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

            {/* Completed Restore Bar */}
            {doneIds.length > 0 && (
              <View style={styles.doneBanner}>
                <Text style={styles.doneBannerText}>
                  {isZh ? `已标为完成：${doneIds.length} 项` : `Отмечено выполненными: ${doneIds.length}`}
                </Text>
                <Pressable onPress={() => setDoneIds([])}>
                  <Text style={styles.restoreLink}>{isZh ? '全部恢复' : 'Восстановить'}</Text>
                </Pressable>
              </View>
            )}

            {/* Actionable To-Do Cards */}
            {filteredTodos.length === 0 ? (
              <View style={styles.emptyCard}>
                <Text style={styles.emptyText}>
                  {isZh ? '🎉 当前分类待办已全部清零！' : '🎉 Все задачи в этой категории выполнены!'}
                </Text>
              </View>
            ) : (
              filteredTodos.map((item) => (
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
                  <View style={styles.cardFooter}>
                    <Pressable
                      style={styles.goBtn}
                      onPress={() => navigation.navigate(item.targetRoute, item.targetParams)}
                    >
                      <Text style={styles.goBtnText}>{isZh ? '立即处理 →' : 'Перейти к задаче →'}</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </>
        ) : liveEvents.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>
              {isZh ? '暂无服务端实时动态，下拉页面可刷新最新记录' : 'Нет свежих событий с сервера. Потяните вниз для обновления.'}
            </Text>
          </View>
        ) : (
          liveEvents.map((ev, idx) => {
            const badge = badgeForEvent(ev.eventType, isZh);
            return (
              <Pressable
                key={`ev-${idx}-${ev.orderNumber}`}
                style={styles.taskCard}
                onPress={() => navigation.navigate(routeForEvent(ev.eventType))}
              >
                <View style={styles.rowBetween}>
                  <StatusPill label={badge.label} variant={badge.variant} />
                  <Text style={styles.openText}>{ev.timestamp || (isZh ? '查看 →' : 'Открыть →')}</Text>
                </View>
                <Text style={styles.taskTitle}>{isZh ? ev.titleZh : ev.titleRu}</Text>
                <Text style={styles.taskMeta}>
                  {[ev.orderNumber, ev.actorName].filter(Boolean).join(' · ')}
                </Text>
              </Pressable>
            );
          })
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
});
