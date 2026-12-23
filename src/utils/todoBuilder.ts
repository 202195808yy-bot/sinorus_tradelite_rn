import { DashboardSummary } from '../store/slices/tradeSlice';
import {
  CustomTodoItem,
  DocumentItem,
  IncidentItem,
  OrderItem,
  PaymentItem,
  SyncOperation,
  TodoCategoryKey,
  UserRole,
} from '../types/models';

export interface ActionableTodo {
  id: string;
  category: TodoCategoryKey;
  urgent: boolean;
  priority: number;
  isCustom?: boolean;
  badgeLabel: string;
  badgeVariant: 'primary' | 'success' | 'warning' | 'error';
  title: string;
  meta: string;
  targetRoute?: string;
  targetParams?: Record<string, any>;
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

export function buildCategorizedTodos(params: {
  incidents: IncidentItem[];
  documents: DocumentItem[];
  payments: PaymentItem[];
  orders: OrderItem[];
  syncQueue: SyncOperation[];
  customTodos: CustomTodoItem[];
  dashboard: DashboardSummary | null;
  role: UserRole;
  isZh: boolean;
}): ActionableTodo[] {
  const { incidents, documents, payments, orders, syncQueue, customTodos, dashboard, role, isZh } = params;
  const items: ActionableTodo[] = [];

  // 0. User custom reminders
  customTodos.forEach((ct) => {
    items.push({
      id: ct.id,
      category: ct.category,
      urgent: ct.urgent,
      priority: ct.urgent ? 0 : 3,
      isCustom: true,
      badgeLabel: ct.urgent ? (isZh ? '自建紧急' : 'Срочно (личн.)') : isZh ? '自建待办' : 'Личная задача',
      badgeVariant: ct.urgent ? 'error' : 'primary',
      title: ct.title,
      meta: [ct.orderNo, isZh ? `创建于 ${ct.createdAt}` : `Создано в ${ct.createdAt}`].filter(Boolean).join(' · '),
      targetRoute: ct.orderNo ? 'OrderDetail' : undefined,
      targetParams: ct.orderNo ? { orderNo: ct.orderNo } : undefined,
    });
  });

  // 1. Open / in-progress incidents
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

  // 2. Missing / expiring / pending documents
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

  // 3. Pending / submitted / disputed payments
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

  // 4. Open RFQs / Quotes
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

  // 5. Active orders
  orders
    .filter((o) => o.status !== 'delivered')
    .slice(0, 6)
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

  // 6. Pending / conflict offline sync items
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
}
