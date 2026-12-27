import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import { localizeIncidentDescription } from '../../i18n/translations';
import {
  CATALOG_SKUS,
  FX_RATES,
  MOCK_DOCUMENTS,
  MOCK_INCIDENTS,
  MOCK_OFFERS,
  MOCK_ORDERS,
  MOCK_PAYMENTS,
  MOCK_SHIPMENTS,
  MOCK_THREADS,
} from '../../data/mockData';
import { storage } from '../../services/storage';
import { LiveFxRates, tradeApi } from '../../services/tradeApi';
import {
  CatalogSku,
  ChatThread,
  CustomTodoItem,
  DocumentItem,
  IncidentItem,
  OfferItem,
  OrderItem,
  PaymentItem,
  ShipmentBatch,
  TransportMode,
} from '../../types/models';

export interface DashboardEvent {
  eventType: string;
  orderId?: number | null;
  orderNumber: string;
  titleZh: string;
  titleRu: string;
  actorName: string;
  timestamp: string;
}

export interface DashboardSummary {
  attentionRequired: number;
  activeOrders: number;
  openRequests: number;
  pendingStages: number;
  pendingPayments: number | null;
  expiringDocs: number;
  overdueTasks: number;
  recentEvents: DashboardEvent[];
}

export interface TradeState {
  selectedSku: CatalogSku;
  catalogSkus: CatalogSku[];
  offers: OfferItem[];
  orders: OrderItem[];
  shipments: ShipmentBatch[];
  incidents: IncidentItem[];
  documents: DocumentItem[];
  payments: PaymentItem[];
  threads: ChatThread[];
  fxRates: LiveFxRates;
  dashboard: DashboardSummary | null;
  completedTodoIds: string[];
  customTodos: CustomTodoItem[];
  unreadMessagesCount: number;
  isLoading: boolean;
}

const initialState: TradeState = {
  selectedSku: CATALOG_SKUS[0],
  catalogSkus: CATALOG_SKUS,
  offers: MOCK_OFFERS,
  orders: MOCK_ORDERS,
  shipments: MOCK_SHIPMENTS,
  incidents: MOCK_INCIDENTS,
  documents: MOCK_DOCUMENTS,
  payments: MOCK_PAYMENTS,
  threads: MOCK_THREADS,
  fxRates: {
    cnyToRub: FX_RATES.cnyToRub,
    usdToCny: FX_RATES.usdToCny,
    usdToRub: FX_RATES.usdToRub,
    source: 'CBR',
    isLive: false,
    updatedAt: FX_RATES.updatedAt,
  },
  dashboard: null,
  completedTodoIds: [],
  customTodos: [],
  unreadMessagesCount: 0,
  isLoading: false,
};

export const hydrateTodosThunk = createAsyncThunk('trade/hydrateTodos', async () => {
  const [completedTodoIds, customTodos] = await Promise.all([
    storage.loadCompletedTodos(),
    storage.loadCustomTodos(),
  ]);
  return { completedTodoIds, customTodos };
});

export const refreshLiveDataThunk = createAsyncThunk('trade/refreshLiveData', async () => {
  const health = await tradeApi.checkHealth();
  if (!health.online) return { online: false };

  const [liveFx, rawDashboard, rawCatalog, rawOrders, rawIncidents, rawDocs, rawPayments, rawShipments, rawThreads] = await Promise.all([
    tradeApi.fetchFxRates().catch(() => null),
    tradeApi.fetchDashboard().catch(() => null),
    tradeApi.fetchCatalog().catch(() => null),
    tradeApi.fetchOrders().catch(() => null),
    tradeApi.fetchIncidents().catch(() => null),
    tradeApi.fetchDocuments().catch(() => null),
    tradeApi.fetchPayments().catch(() => null),
    tradeApi.fetchShipments().catch(() => null),
    tradeApi.fetchThreads().catch(() => null),
  ]);

  const mappedCatalog: CatalogSku[] | null =
    Array.isArray(rawCatalog) && rawCatalog.length > 0
      ? rawCatalog.map((p: any, idx: number) => {
          const parentCode = String(p.parent_category_code || p.category_code || 'CAT-01');
          const subCode = String(p.category_code || parentCode);
          const lowCat = `${parentCode} ${subCode} ${p.title_cn || ''} ${p.title_ru || ''}`.toLowerCase();
          const recommendedMode: TransportMode =
            lowCat.includes('elec') || lowCat.includes('chip') || lowCat.includes('电子')
              ? 'air'
              : lowCat.includes('mach') || lowCat.includes('bearing') || lowCat.includes('机电') || lowCat.includes('轴承')
              ? 'truck'
              : 'rail';
          return {
            id: String(p.id ?? idx),
            code: `SKU-${String(p.id ?? idx + 1).padStart(4, '0')}`,
            hsCode: String(p.hs_code || '5201.00.90'),
            parentCat: parentCode,
            subCat: subCode,
            parentCatZh: p.parent_category_name_cn || p.category_name_cn || parentCode,
            parentCatRu: p.parent_category_name_ru || p.category_name_ru || parentCode,
            subCatZh: p.category_name_cn || subCode,
            subCatRu: p.category_name_ru || subCode,
            titleZh: p.title_cn || p.title_ru || '跨境商品',
            titleRu: p.title_ru || p.title_cn || 'Товар каталога',
            refPriceCny: Number(p.ref_price || 0),
            unitZh: p.unit || '件',
            unitRu: p.unit || 'шт.',
            moq: Number(p.moq || 100),
            recommendedMode,
            originZh: p.supplier_name_cn || '中国源头工厂',
            originRu: p.supplier_name_ru || 'Производитель КНР',
            factoriesCount: 1,
            supplierZh: p.supplier_name_cn || '',
            supplierRu: p.supplier_name_ru || '',
            specsZh: p.specs_cn || '',
            specsRu: p.specs_ru || '',
            leadDays: Number(p.lead_days || 12),
            qualityGrade: p.quality_grade || '',
            photoUrl: p.photo_url || '',
          };
        })
      : null;

  const mappedDashboard: DashboardSummary | null = rawDashboard
    ? {
        attentionRequired: Number(rawDashboard.attention_required ?? 0),
        activeOrders: Number(rawDashboard.active_orders ?? 0),
        openRequests: Number(rawDashboard.open_requests ?? 0),
        pendingStages: Number(rawDashboard.pending_stages ?? 0),
        pendingPayments:
          rawDashboard.pending_payments !== null && rawDashboard.pending_payments !== undefined
            ? Number(rawDashboard.pending_payments)
            : null,
        expiringDocs: Number(rawDashboard.expiring_docs ?? 0),
        overdueTasks: Number(rawDashboard.overdue_tasks ?? 0),
        recentEvents: Array.isArray(rawDashboard.recent_events)
          ? rawDashboard.recent_events.map((e: any) => ({
              eventType: String(e.event_type || 'order'),
              orderId: e.order_id ?? null,
              orderNumber: String(e.order_number || ''),
              titleZh: String(e.title_zh || e.title_ru || ''),
              titleRu: String(e.title_ru || e.title_zh || ''),
              actorName: String(e.actor_name || ''),
              timestamp: String(e.timestamp || ''),
            }))
          : [],
      }
    : null;

  const openIncByOrder = new Map<string, number>();
  if (Array.isArray(rawIncidents)) {
    rawIncidents.forEach((inc: any) => {
      if (inc.status !== 'resolved' && inc.order_number) {
        openIncByOrder.set(inc.order_number, (openIncByOrder.get(inc.order_number) || 0) + 1);
      }
    });
  }

  const inferOrderCategory = (title: string, supplier: string): string => {
    const s = `${title} ${supplier}`.toLowerCase();
    if (s.includes('电子') || s.includes('芯片') || s.includes('电路') || s.includes('электрон') || s.includes('led')) {
      return 'CAT-02';
    }
    if (s.includes('机械') || s.includes('轴承') || s.includes('机电') || s.includes('设备') || s.includes('подшип') || s.includes('машин')) {
      return 'CAT-03';
    }
    if (s.includes('百货') || s.includes('家居') || s.includes('包装') || s.includes('日用') || s.includes('дом') || s.includes('товар')) {
      return 'CAT-04';
    }
    return 'CAT-01';
  };

  const mappedOrders: OrderItem[] | null =
    Array.isArray(rawOrders) && rawOrders.length > 0
      ? rawOrders.map((o: any, idx: number) => {
          const stagesArr = Array.isArray(o.stages) ? o.stages : [];
          const stageTotal = stagesArr.length > 0 ? stagesArr.length : 7;
          const completedStages = stagesArr.filter((st: any) => st.status === 'completed').length;
          const stageCurrent = Math.min(stageTotal, Math.max(1, completedStages + (completedStages < stageTotal ? 1 : 0)));
          const progress = o.status === 'completed' || o.status === 'delivered' ? 1 : completedStages / stageTotal;
          const number = o.number || `TR-2026-0${idx + 1}`;
          const incCount = openIncByOrder.get(number) ?? (o.status === 'disputed' ? 1 : 0);
          const rawOrig = String(o.request_title || '').trim();
          const rawTrans = String(o.request_title_translated || '').trim();
          const origHasCjk = /[\u4e00-\u9fff]/.test(rawOrig);
          const transHasCjk = /[\u4e00-\u9fff]/.test(rawTrans);
          const origHasCyr = /[\u0400-\u04ff]/.test(rawOrig);
          const transHasCyr = /[\u0400-\u04ff]/.test(rawTrans);
          const titleZh = origHasCjk
            ? rawOrig
            : transHasCjk
            ? rawTrans
            : rawOrig || number || '跨境采购订单';
          const titleRu = origHasCyr
            ? rawOrig
            : transHasCyr
            ? rawTrans
            : rawOrig || number || 'Заказ';
          const supplierZh = o.supplier_company_cn || o.supplier_company_ru || '供应商';
          return {
            id: String(o.id ?? idx),
            number,
            titleZh,
            titleRu,
            qty: Number(o.request_qty || 1000),
            unitZh: o.request_unit || '件',
            unitRu: o.request_unit || 'шт.',
            supplierZh,
            supplierRu: o.supplier_company_ru || o.supplier_company_cn || 'Поставщик',
            amountCny: Number(o.total_amount || 0),
            status:
              o.status === 'delivered' || o.status === 'completed'
                ? 'delivered'
                : o.status === 'customs'
                ? 'customs'
                : o.status === 'disputed' || incCount > 0
                ? 'incident'
                : o.status === 'production' || o.status === 'draft' || o.status === 'signed'
                ? 'production'
                : 'in_transit',
            mode: (o.transport_mode as TransportMode) || 'rail',
            incoterms: (o.incoterms as any) || 'CIF',
            categoryCode: inferOrderCategory(titleZh, supplierZh),
            progress: Math.max(0.12, progress),
            stageCurrent,
            stageTotal,
            incidentsCount: incCount,
            eta: o.created_at?.slice(0, 10) || '2026-12-30',
          };
        })
      : null;

  const incidentLabel = (code: string, isZh: boolean) => {
    const map: Record<string, { zh: string; ru: string }> = {
      customs_hold: { zh: '口岸查验滞留', ru: 'Задержка на таможне' },
      delay: { zh: '跨境运输延误', ru: 'Задержка доставки' },
      damage: { zh: '货物破损异常', ru: 'Повреждение груза' },
      damaged: { zh: '货物破损异常', ru: 'Повреждение груза' },
      documents: { zh: '报关单证异常', ru: 'Проблема с документами' },
      shortage: { zh: '货物短少异常', ru: 'Недостача груза' },
    };
    const found = map[(code || '').toLowerCase()];
    if (found) return isZh ? found.zh : found.ru;
    return isZh ? '跨境履约异常' : 'Инцидент по заказу';
  };

  const mappedIncidents: IncidentItem[] | null =
    Array.isArray(rawIncidents) && rawIncidents.length > 0
      ? rawIncidents.map((it: any, idx: number) => ({
          id: String(it.id ?? idx),
          orderNo: it.order_number || `ORD #${it.order ?? idx + 1}`,
          type: (it.incident_type as any) || 'delay',
          status: it.status === 'resolved' ? 'resolved' : it.status === 'in_progress' ? 'in_progress' : 'open',
          titleZh: incidentLabel(it.incident_type, true),
          titleRu: incidentLabel(it.incident_type, false),
          descZh: localizeIncidentDescription(it.description || '', 'zh'),
          descRu: localizeIncidentDescription(it.description || '', 'ru'),
          reporterZh: it.reporter_name || '平台协同方',
          reporterRu: it.reporter_name || 'Участник сделки',
          time: (it.created_at || '').slice(5, 16).replace('T', ' '),
          photosCount: it.photo_url ? 1 : 0,
          photoUrl: it.photo_url || undefined,
        }))
      : null;

  const mappedDocs: DocumentItem[] | null =
    Array.isArray(rawDocs) && rawDocs.length > 0
      ? rawDocs.map((d: any, idx: number) => {
          const rawStatus = String(d.status || '').toLowerCase();
          const status: DocumentItem['status'] =
            rawStatus === 'verified'
              ? 'verified'
              : rawStatus === 'rejected'
              ? 'rejected'
              : rawStatus === 'missing'
              ? 'missing'
              : d.is_expiring_soon || d.is_expired || rawStatus === 'expiring'
              ? 'expiring'
              : 'pending';
          const urlStr = String(d.download_url || d.file_url || '');
          const derivedName = urlStr ? urlStr.split('/').pop() || `doc_${idx + 1}.pdf` : `doc_${idx + 1}.pdf`;
          const docCode = String(d.doc_type_code || d.type_code || 'DOC').toUpperCase();
          const ownerZh =
            docCode === 'CONTRACT'
              ? '采购商 / 供应商'
              : docCode === 'INVOICE' || docCode === 'CERT_ORIG'
              ? '供应商'
              : docCode === 'PACKING' || docCode === 'SMGS' || docCode === 'CMR' || docCode === 'BL'
              ? '供应商 / 物流商'
              : '交易相关方';
          const ownerRu =
            docCode === 'CONTRACT'
              ? 'Покупатель / Поставщик'
              : docCode === 'INVOICE' || docCode === 'CERT_ORIG'
              ? 'Поставщик'
              : docCode === 'PACKING' || docCode === 'SMGS' || docCode === 'CMR' || docCode === 'BL'
              ? 'Поставщик / Логист'
              : 'Стороны сделки';
          return {
            id: String(d.id ?? idx),
            orderNo: d.order_number || 'TR-2026-0418',
            code: docCode,
            titleZh: d.type_name_cn || d.type_code || '报关单证',
            titleRu: d.type_name_ru || d.type_code || 'Документ',
            filename: d.filename || derivedName,
            sizeKb: Number(d.size_kb || 256),
            status,
            ownerZh,
            ownerRu,
            required: Boolean(d.is_required ?? true),
            downloadUrl: urlStr || undefined,
            fileHash: d.file_hash || undefined,
            expiresAt: d.expires_at || undefined,
            verifiedByName: d.verified_by_name || undefined,
          };
        })
      : null;

  const mappedPayments: PaymentItem[] | null =
    Array.isArray(rawPayments) && rawPayments.length > 0
      ? rawPayments.map((p: any, idx: number) => {
          const methodRaw = String(p.method || '').toLowerCase();
          const noteZh =
            methodRaw === 'bank_transfer'
              ? '银行跨境汇款'
              : methodRaw === 'cips'
              ? 'CIPS 人民币跨境结算'
              : p.method || '跨境结算款';
          const noteRu =
            methodRaw === 'bank_transfer'
              ? 'Банковский перевод'
              : methodRaw === 'cips'
              ? 'Перевод CIPS'
              : p.method || 'Платёж по контракту';
          return {
            id: String(p.id ?? idx),
            number: p.number || `INV-0${idx + 1}`,
            orderNo: p.order_number || `ORD #${p.order ?? idx + 1}`,
            kind: String(p.number || '').startsWith('FRT') ? 'freight' : 'goods',
            status:
              p.status === 'confirmed'
                ? 'confirmed'
                : p.status === 'submitted'
                ? 'submitted'
                : p.status === 'disputed'
                ? 'disputed'
                : 'pending',
            amountCny: Number(p.amount || 0),
            channel: 'CIPS',
            bankRef: p.bank_ref || '',
            counterpartyZh: p.supplier_company_cn || '供应商',
            counterpartyRu: p.supplier_company_ru || 'Поставщик',
            noteZh,
            noteRu,
            canSubmitProof: typeof p.can_submit_proof === 'boolean' ? p.can_submit_proof : undefined,
            canConfirmReceipt: typeof p.can_confirm_receipt === 'boolean' ? p.can_confirm_receipt : undefined,
          };
        })
      : null;

  const mappedShipments: ShipmentBatch[] | null =
    Array.isArray(rawShipments) && rawShipments.length > 0
      ? rawShipments.map((s: any, idx: number) => ({
          id: String(s.id ?? idx),
          batchIndex: Number(s.batch_index || idx + 1),
          totalBatches: Number(s.total_batches || rawShipments.length),
          number: s.number || `SHP-2026-0${idx + 1}`,
          orderNo: s.order_number || 'TR-2026-0418',
          mode: (s.transport_mode as TransportMode) || 'rail',
          qty: Number(String(s.shipped_qty || '1000').replace(/[^\d.]/g, '')) || 1000,
          vehicleOrContainer: s.vehicle_no || 'MSCU-482910-7',
          docRef: s.tracking_no || s.doc_ref || 'SMGS-2026-001',
          carrierZh: s.carrier_name_cn || '欧亚跨境物流有限公司',
          carrierRu: s.carrier_name_ru || 'ООО «ЕвразияТрансЛогистик»',
          freightCny: Number(s.freight_cost || 0),
          freightPayer: s.freight_payer === 'buyer' ? 'buyer' : 'supplier',
          progressPct: (() => {
            const st = String(s.latest_status_code || s.status || '').toUpperCase();
            if (st === 'DELIVERED') return 100;
            if (st === 'CUSTOMS_CLEARED') return 82;
            if (st === 'BORDER_ARRIVED') return 65;
            if (st === 'IN_TRANSIT') return 45;
            return 22;
          })(),
          eta: (() => {
            const base = s.departure_at ? new Date(s.departure_at) : new Date();
            if (Number.isNaN(base.getTime())) return '2026-12-30';
            const daysByMode: Record<string, number> = { air: 4, truck: 12, rail: 18, sea: 28 };
            const addDays = daysByMode[String(s.transport_mode || 'rail')] ?? 16;
            base.setDate(base.getDate() + addDays);
            return base.toISOString().slice(0, 10);
          })(),
        }))
      : null;

  const mappedThreads: ChatThread[] | null =
    Array.isArray(rawThreads) && rawThreads.length > 0
      ? rawThreads.map((th: any, idx: number) => {
          const msgs = Array.isArray(th.messages) ? th.messages : [];
          const last = msgs.length > 0 ? msgs[msgs.length - 1] : null;
          const orig = last?.body_original || th.subject || '订单协同会话';
          const trans = last?.body_translated || orig;
          const isOrigZh = /[\u4e00-\u9fff]/.test(orig);
          const lowSub = `${th.subject || ''} ${orig}`.toLowerCase();
          const isChaseOrFinance =
            lowSub.includes('催办') ||
            lowSub.includes('尚缺') ||
            lowSub.includes('запрос документов') ||
            lowSub.includes('напоминание') ||
            lowSub.includes('付款') ||
            lowSub.includes('cips') ||
            lowSub.includes('оплат') ||
            lowSub.includes('счёт');
          const isIncident =
            lowSub.includes('异常') ||
            lowSub.includes('инцидент') ||
            lowSub.includes('滞留') ||
            lowSub.includes('破损') ||
            lowSub.includes('延误');
          const category: ChatThread['category'] = isIncident
            ? 'incident'
            : isChaseOrFinance
            ? 'finance'
            : lowSub.includes('报价') || lowSub.includes('rfq') || lowSub.includes('оффер')
            ? 'rfq'
            : 'order';
          const ts = last?.created_at ? String(last.created_at).slice(11, 16) : '—';
          const lastMsgKey = last ? String(last.id ?? last.created_at ?? orig) : undefined;
          return {
            id: String(th.id ?? idx),
            orderNo: th.order_number || `TR-2026-0${idx + 1}`,
            category,
            partnerZh: last?.sender_name || th.subject || '跨境协同会话',
            partnerRu: last?.sender_name || th.subject || 'Чат по сделке',
            lastMsgZh: isOrigZh ? orig : trans,
            lastMsgRu: isOrigZh ? trans : orig,
            lastMsgKey,
            lastSenderName: last?.sender_name ? String(last.sender_name) : undefined,
            recentMsgs: msgs.map((m: any) => ({
              key: String(m.id ?? m.created_at ?? m.body_original ?? ''),
              senderName: String(m.sender_name || ''),
            })),
            time: ts,
            unread: msgs.length,
          };
        })
      : null;

  return {
    online: true,
    fx: liveFx,
    dashboard: mappedDashboard,
    catalog: mappedCatalog,
    orders: mappedOrders,
    incidents: mappedIncidents,
    documents: mappedDocs,
    payments: mappedPayments,
    shipments: mappedShipments,
    threads: mappedThreads,
  };
});

export const createRfqThunk = createAsyncThunk(
  'trade/createRfq',
  async (
    payload: {
      title: string;
      category: string;
      qty: number;
      unit?: string;
      incoterms: string;
      target_price: string;
      currency: string;
      transport_mode?: TransportMode;
    },
    { dispatch }
  ) => {
    try {
      await tradeApi.createRfq(payload);
      dispatch(refreshLiveDataThunk());
      return { mode: 'live' as const };
    } catch {
      return { mode: 'offline' as const };
    }
  }
);

export const reportIncidentThunk = createAsyncThunk(
  'trade/reportIncident',
  async (
    payload: {
      orderId?: number;
      orderNo: string;
      incidentType: IncidentItem['type'];
      description: string;
      photoUrl?: string;
      localPhotoUri?: string;
    },
    { rejectWithValue }
  ) => {
    try {
      const created = await tradeApi.createIncident({
        order: payload.orderId && !Number.isNaN(payload.orderId) ? payload.orderId : 1,
        incident_type: payload.incidentType,
        description: payload.description,
        ...(payload.photoUrl ? { photo_url: payload.photoUrl } : {}),
        ...(payload.localPhotoUri ? { localPhotoUri: payload.localPhotoUri } : {}),
      });
      return {
        mode: 'live' as const,
        payload: {
          ...payload,
          photoUrl: created?.photo_url || payload.photoUrl,
        },
        createdId: created?.id ? String(created.id) : undefined,
      };
    } catch (err: any) {
      if (err?.response) {
        const d = err.response.data;
        const msg =
          d?.detail ||
          (typeof d === 'object' ? Object.values(d).flat().join('; ') : '') ||
          `HTTP_${err.response.status}`;
        return rejectWithValue(String(msg));
      }
      return { mode: 'offline' as const, payload, createdId: undefined };
    }
  }
);

export const updateIncidentStatusThunk = createAsyncThunk(
  'trade/updateIncidentStatus',
  async (
    payload: { incidentId: string; status: 'in_progress' | 'resolved'; resolutionNote?: string },
    { rejectWithValue }
  ) => {
    try {
      const numId = Number(payload.incidentId);
      if (!Number.isNaN(numId)) {
        await tradeApi.updateIncidentStatus(numId, payload.status, payload.resolutionNote);
      }
      return { mode: 'live' as const, payload };
    } catch (err: any) {
      // Allow graceful local update if backend endpoint isn't deployed to Cloud Run yet (404) or offline
      if (err?.response && err.response.status !== 404) {
        const msg = err.response.data?.detail || `HTTP_${err.response.status}`;
        return rejectWithValue(String(msg));
      }
      return { mode: 'offline' as const, payload };
    }
  }
);

export const submitPaymentProofThunk = createAsyncThunk(
  'trade/submitPaymentProof',
  async ({ paymentId, bankRef }: { paymentId: string; bankRef: string }, { rejectWithValue }) => {
    try {
      const numId = Number(paymentId);
      if (!Number.isNaN(numId)) await tradeApi.submitPaymentProof(numId, bankRef);
      return { paymentId, bankRef, mode: 'live' as const };
    } catch (err: any) {
      if (err?.response) {
        const msg = err.response.data?.detail || err.response.data?.error || `HTTP_${err.response.status}`;
        return rejectWithValue(String(msg));
      }
      return { paymentId, bankRef, mode: 'offline' as const };
    }
  }
);

export const confirmPaymentThunk = createAsyncThunk(
  'trade/confirmPayment',
  async (paymentId: string, { rejectWithValue }) => {
    try {
      const numId = Number(paymentId);
      if (!Number.isNaN(numId)) await tradeApi.confirmPayment(numId);
      return { paymentId, mode: 'live' as const };
    } catch (err: any) {
      if (err?.response) {
        const msg = err.response.data?.detail || err.response.data?.error || `HTTP_${err.response.status}`;
        return rejectWithValue(String(msg));
      }
      return { paymentId, mode: 'offline' as const };
    }
  }
);

const tradeSlice = createSlice({
  name: 'trade',
  initialState,
  reducers: {
    setSelectedSku(state, action: PayloadAction<CatalogSku>) {
      state.selectedSku = action.payload;
    },
    toggleTodoDone(state, action: PayloadAction<string>) {
      const id = action.payload;
      if (state.completedTodoIds.includes(id)) {
        state.completedTodoIds = state.completedTodoIds.filter((x) => x !== id);
      } else {
        state.completedTodoIds.push(id);
      }
      storage.saveCompletedTodos(state.completedTodoIds).catch(() => {});
    },
    restoreAllTodos(state) {
      state.completedTodoIds = [];
      storage.saveCompletedTodos([]).catch(() => {});
    },
    addCustomTodo(state, action: PayloadAction<Omit<CustomTodoItem, 'id' | 'createdAt'>>) {
      const item: CustomTodoItem = {
        ...action.payload,
        id: `custom-${Date.now()}`,
        createdAt: new Date().toTimeString().slice(0, 5),
      };
      state.customTodos.unshift(item);
      storage.saveCustomTodos(state.customTodos).catch(() => {});
    },
    deleteCustomTodo(state, action: PayloadAction<string>) {
      state.customTodos = state.customTodos.filter((t) => t.id !== action.payload);
      state.completedTodoIds = state.completedTodoIds.filter((id) => id !== action.payload);
      storage.saveCustomTodos(state.customTodos).catch(() => {});
      storage.saveCompletedTodos(state.completedTodoIds).catch(() => {});
    },
    setUnreadMessagesCount(state, action: PayloadAction<number>) {
      state.unreadMessagesCount = Math.max(0, action.payload);
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(hydrateTodosThunk.fulfilled, (state, action) => {
        state.completedTodoIds = action.payload.completedTodoIds;
        state.customTodos = action.payload.customTodos;
      })
      .addCase(refreshLiveDataThunk.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(refreshLiveDataThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        const p: any = action.payload;
        if (p.fx) state.fxRates = p.fx;
        if (p.dashboard) state.dashboard = p.dashboard;
        if (p.catalog) {
          state.catalogSkus = p.catalog;
          if (!p.catalog.some((s: CatalogSku) => s.id === state.selectedSku.id)) {
            state.selectedSku = p.catalog[0];
          }
        }
        if (p.orders) state.orders = p.orders;
        if (p.incidents) state.incidents = p.incidents;
        if (p.documents) state.documents = p.documents;
        if (p.payments) state.payments = p.payments;
        if (p.shipments) state.shipments = p.shipments;
        if (p.threads) state.threads = p.threads;
      })
      .addCase(refreshLiveDataThunk.rejected, (state) => {
        state.isLoading = false;
      })
      .addCase(reportIncidentThunk.fulfilled, (state, action) => {
        const { orderNo, incidentType, description, photoUrl, localPhotoUri } = action.payload.payload;
        const realId = action.payload.createdId || `inc-${Date.now()}`;
        const displayPhoto = localPhotoUri || photoUrl;
        if (localPhotoUri) {
          storage.saveIncidentPhoto(realId, localPhotoUri).catch(() => {});
        }
        const titleMapZh: Record<IncidentItem['type'], string> = {
          customs_hold: '口岸查验滞留',
          delay: '跨境运输延误',
          damage: '货损破损',
          documents: '清关单证异常',
          packaging: '包装异常',
        };
        const titleMapRu: Record<IncidentItem['type'], string> = {
          customs_hold: 'Задержка на таможне',
          delay: 'Задержка доставки',
          damage: 'Повреждение груза',
          documents: 'Проблема с документами',
          packaging: 'Проблема с упаковкой',
        };
        state.incidents.unshift({
          id: realId,
          orderNo,
          type: incidentType,
          status: 'open',
          titleZh: titleMapZh[incidentType] || '跨境履约异常',
          titleRu: titleMapRu[incidentType] || 'Инцидент по заказу',
          descZh: localizeIncidentDescription(description, 'zh'),
          descRu: localizeIncidentDescription(description, 'ru'),
          reporterZh: '当前用户',
          reporterRu: 'Текущий пользователь',
          time: new Date().toISOString().slice(5, 16).replace('T', ' '),
          photosCount: displayPhoto ? 1 : 0,
          photoUrl: displayPhoto,
        });
      })
      .addCase(updateIncidentStatusThunk.fulfilled, (state, action) => {
        const { incidentId, status, resolutionNote } = action.payload.payload;
        const target = state.incidents.find((i) => i.id === incidentId);
        if (target) {
          target.status = status;
          if (status === 'resolved' && resolutionNote) {
            const noteLine = `[结论] ${resolutionNote}`;
            if (!target.descZh.includes(resolutionNote)) {
              target.descZh = `${target.descZh}\n${noteLine}`.trim();
            }
            if (!target.descRu.includes(resolutionNote)) {
              target.descRu = `${target.descRu}\n${noteLine}`.trim();
            }
          }
        }
      })
      .addCase(submitPaymentProofThunk.fulfilled, (state, action) => {
        const target = state.payments.find((p) => p.id === action.payload.paymentId);
        if (target) {
          target.status = 'submitted';
          target.bankRef = action.payload.bankRef;
        }
      })
      .addCase(confirmPaymentThunk.fulfilled, (state, action) => {
        const target = state.payments.find((p) => p.id === action.payload.paymentId);
        if (target) target.status = 'confirmed';
      });
  },
});

export const {
  setSelectedSku,
  toggleTodoDone,
  restoreAllTodos,
  addCustomTodo,
  deleteCustomTodo,
  setUnreadMessagesCount,
} = tradeSlice.actions;
export default tradeSlice.reducer;
