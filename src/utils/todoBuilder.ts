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
import { RBAC } from './rbac';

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

/**
 * Build role-scoped actionable to-dos strictly following the R1–R6 RBAC division:
 * - R1 Buyer: RFQ compare, buyer order sign/track, buyer missing docs, buyer pending payments (submit proof only)
 * - R2 Supplier: RFQ quotes, production/dispatch orders, supplier missing docs (NO payments!)
 * - R3 Logistics: transit orders, carrier waybill upload, scan/offline sync (NO RFQ, NO payments!)
 * - R4 Customs: customs-stage orders, customs doc verification & expiring docs (NO RFQ, NO payments!)
 * - R5 Finance: payment submission / receipt confirmation & disputed payments (NO RFQ, NO customs docs, NO logistics!)
 * - R6 Admin: full platform visibility
 */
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

  // 1. Incidents (Finance only sees payment disputes, not logistics/customs incidents)
  if (role !== 'R5_FINANCE') {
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
          targetParams: { orderNo: inc.orderNo },
        });
      });
  }

  // 2. Documents — STRICT RBAC:
  //    - R4 Customs & R6 Admin verify pending/expiring customs docs
  //    - R1 Buyer / R2 Supplier / R3 Logistics see missing/expiring/rejected docs affecting clearance
  //    - R5 Finance is read-only for invoices -> NO document action todos!
  if (RBAC.canVerifyDocuments(role)) {
    documents
      .filter((d) => d.status === 'pending' || d.status === 'expiring' || d.status === 'missing' || d.status === 'rejected')
      .forEach((d) => {
        const isUrgent = d.status === 'missing' || d.status === 'expiring' || d.status === 'rejected';
        items.push({
          id: `todo-doc-${d.id}`,
          category: 'doc',
          urgent: isUrgent,
          priority: isUrgent ? 2 : 4,
          badgeLabel:
            d.status === 'missing'
              ? isZh ? '清关缺件' : 'Нет док.'
              : d.status === 'expiring'
              ? isZh ? '单证临期' : 'Истекает'
              : d.status === 'rejected'
              ? isZh ? '已退回重传' : 'Отклонён'
              : isZh ? '待报关核验' : 'На проверке R4',
          badgeVariant: isUrgent ? 'error' : 'primary',
          title: isZh ? `报关核验：${d.titleZh}` : `Тамож. проверка: ${d.titleRu}`,
          meta: `${d.orderNo} · ${d.code} · ${d.filename}`,
          targetRoute: 'Documents',
          targetParams: { orderNo: d.orderNo, openChecklist: true },
        });
      });
  } else if (RBAC.canUploadDocuments(role)) {
    documents
      .filter((d) => d.status === 'missing' || d.status === 'expiring' || d.status === 'rejected')
      .forEach((d) => {
        const isExpiring = d.status === 'expiring';
        const isRejected = d.status === 'rejected';
        items.push({
          id: `todo-doc-${d.id}`,
          category: 'doc',
          urgent: true,
          priority: 2,
          badgeLabel: isExpiring
            ? isZh ? '单证临期' : 'Истекает'
            : isRejected
            ? isZh ? '退回重传' : 'Отклонён'
            : isZh ? '清关缺件' : 'Нет док.',
          badgeVariant: isExpiring ? 'warning' : 'error',
          title: isExpiring
            ? isZh ? `单证临期预警：${d.titleZh}` : `Истекает срок: ${d.titleRu}`
            : isZh ? `跟进单证：${d.titleZh}` : `Документ: ${d.titleRu}`,
          meta: `${d.orderNo} · ${d.code} · ${isZh ? d.ownerZh : d.ownerRu}`,
          targetRoute: 'Documents',
          targetParams: { orderNo: d.orderNo, openChecklist: true },
        });
      });
  }

  // 3. Payments — STRICT RBAC:
  //    - R1 Buyer: ONLY pending payments to submit bank proof (cannot confirm receipt!)
  //    - R5 Finance & R6 Admin: pending, submitted (to confirm receipt), and disputed payments
  //    - R2 Supplier, R3 Logistics, R4 Customs: ZERO payment todos!
  if (RBAC.canAccessPayments(role)) {
    payments
      .filter((p) => {
        if (p.status === 'confirmed') return false;
        if (role === 'R1_BUYER') return p.status === 'pending' || p.status === 'disputed';
        return true;
      })
      .forEach((p) => {
        const isDisputed = p.status === 'disputed';
        const isSubmitted = p.status === 'submitted';
        items.push({
          id: `todo-pay-${p.id}`,
          category: 'finance',
          urgent: isDisputed,
          priority: isDisputed ? 1 : 3,
          badgeLabel: isDisputed
            ? isZh ? '款项争议' : 'Спор'
            : isSubmitted
            ? isZh ? '待财务核销' : 'Подтвердить R5'
            : isZh ? '待买方付款' : 'К оплате',
          badgeVariant: isDisputed ? 'error' : 'warning',
          title: isSubmitted
            ? isZh ? `核验到账：${p.number} (${formatCompactCny(p.amountCny, true)})` : `Подтвердить: ${p.number} (${formatCompactCny(p.amountCny, false)})`
            : isZh ? `提交付款水单：${p.number} (${formatCompactCny(p.amountCny, true)})` : `Оплатить счёт: ${p.number} (${formatCompactCny(p.amountCny, false)})`,
          meta: `${p.orderNo} · ${isZh ? p.counterpartyZh : p.counterpartyRu} · ${p.channel}`,
          targetRoute: 'Payments',
        });
      });
  }

  // 4. Open RFQs / Quotes — ONLY R1 Buyer (compare), R2 Supplier (quote), R6 Admin
  const openRfqCount = dashboard?.openRequests ?? 1;
  if (openRfqCount > 0 && (RBAC.canCreateRfq(role) || RBAC.canSubmitOffer(role))) {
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

  // 5. Active orders — only roles participating in order/logistics execution (R1, R2, R3, R6)
  if (RBAC.canTrackLogistics(role)) {
    orders
      .filter((o) => o.status !== 'delivered')
      .slice(0, 5)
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
  }

  // 6. Offline sync queue — ONLY field roles (R2 Supplier, R3 Logistics, R4 Customs, R6 Admin)
  if (RBAC.canUseOfflineSync(role)) {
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
  }

  return items.sort((a, b) => a.priority - b.priority);
}
