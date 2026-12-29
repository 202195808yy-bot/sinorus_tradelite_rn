import { apiClient, setAuthTokens } from './apiClient';
import { storage } from './storage';
import { SyncOperation, TransportMode } from '../types/models';

export interface BackendOrg {
  company_id: number;
  name_ru: string;
  name_cn: string;
  country: string;
  role_code: string;
  role_name_ru?: string;
  role_name_cn?: string;
  is_active: boolean;
  is_primary?: boolean;
  permissions?: string[];
}

export interface BackendUserProfile {
  id: number;
  username: string;
  full_name?: string;
  email?: string;
  phone?: string;
  locale?: string;
  role_code?: string;
  company?: number | null;
  company_name_ru?: string;
  company_name_cn?: string;
  permissions?: string[];
  organizations?: BackendOrg[];
}

export interface LoginResponse {
  access: string;
  refresh?: string;
  role?: string;
  username?: string;
  auth_method?: string;
  detail?: string;
  profile?: BackendUserProfile;
  user?: {
    id: number;
    username: string;
    full_name?: string;
    role_code?: string;
    company_name?: string;
  };
}

export interface LiveFxRates {
  cnyToRub: number;
  usdToCny: number;
  usdToRub: number;
  source: string;
  isLive: boolean;
  updatedAt: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function fnv1a32(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function toOperationUuid(rawId: string): string {
  const clean = String(rawId || '').trim();
  if (UUID_REGEX.test(clean)) return clean.toLowerCase();
  const h1 = fnv1a32(clean, 0x811c9dc5).toString(16).padStart(8, '0');
  const h2 = fnv1a32(clean, 0x9e3779b9).toString(16).padStart(8, '0');
  const h3 = fnv1a32(clean, 0x85ebca6b).toString(16).padStart(8, '0');
  const h4 = fnv1a32(clean, 0xc2b2ae35).toString(16).padStart(8, '0');
  const p3 = `4${h2.slice(5, 8)}`;
  const variantNibble = ((parseInt(h3.slice(0, 1), 16) & 0x3) | 0x8).toString(16);
  const p4 = `${variantNibble}${h3.slice(1, 4)}`;
  const p5 = `${h3.slice(4, 8)}${h4}`;
  return `${h1}-${h2.slice(0, 4)}-${p3}-${p4}-${p5}`;
}

export const tradeApi = {
  async checkHealth(): Promise<{ online: boolean; latencyMs: number; version?: string }> {
    const t0 = Date.now();
    try {
      const res = await apiClient.get('/health/', { timeout: 8000 });
      return { online: res.data?.status === 'ok', latencyMs: Date.now() - t0, version: res.data?.version };
    } catch {
      return { online: false, latencyMs: Date.now() - t0 };
    }
  },

  async login(username: string, password: string): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/auth/login/', {
      username,
      password,
      platform: 'react-native',
      app_version: '2.2.0',
    });
    if (res.data?.access) {
      setAuthTokens(res.data.access, res.data.refresh || null);
      await storage.saveTokens(res.data.access, res.data.refresh || null);
    }
    return res.data;
  },

  async requestOtp(username: string) {
    const res = await apiClient.post('/auth/otp/request/', { username });
    return res.data;
  },

  async verifyOtp(username: string, otpCode: string): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/auth/otp/verify/', {
      username,
      otp_code: otpCode,
      platform: 'react-native',
      app_version: '2.2.0',
    });
    if (res.data?.access) {
      setAuthTokens(res.data.access, res.data.refresh || null);
      await storage.saveTokens(res.data.access, res.data.refresh || null);
    }
    return res.data;
  },

  async fetchMe(): Promise<BackendUserProfile> {
    const res = await apiClient.get<BackendUserProfile>('/me/');
    return res.data;
  },

  async fetchOrganizations(): Promise<{
    active_company_id: number | null;
    active_role: string;
    permissions: string[];
    organizations: BackendOrg[];
  }> {
    const res = await apiClient.get('/organizations/');
    return res.data;
  },

  async switchOrganization(companyId: number): Promise<LoginResponse> {
    const res = await apiClient.post<LoginResponse>('/organizations/switch/', { company_id: companyId });
    if (res.data?.access) {
      setAuthTokens(res.data.access, res.data.refresh || null);
      await storage.saveTokens(res.data.access, res.data.refresh || null);
    }
    return res.data;
  },

  async fetchDashboard() {
    const res = await apiClient.get('/dashboard/');
    return res.data;
  },

  async fetchFxRates(): Promise<LiveFxRates> {
    const res = await apiClient.get('/fx/rates/');
    const d = res.data || {};
    return {
      cnyToRub: Number(d.cny_to_rub || d.cnyToRub || 13.2),
      usdToCny: Number(d.usd_to_cny || d.usdToCny || 7.2),
      usdToRub: Number(d.usd_to_rub || d.usdToRub || 95.04),
      source: d.source || 'CBR',
      isLive: Boolean(d.is_live ?? true),
      updatedAt: d.updated_at || new Date().toTimeString().slice(0, 5),
    };
  },

  async fetchCatalog() {
    const res = await apiClient.get('/catalog/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async fetchOrders() {
    const res = await apiClient.get('/orders/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async fetchRfqs() {
    const res = await apiClient.get('/rfq/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async createRfq(payload: {
    title: string;
    category: string;
    qty: number;
    unit?: string;
    incoterms: string;
    target_price: string;
    currency: string;
    transport_mode?: TransportMode;
  }) {
    const res = await apiClient.post('/rfq/', {
      title: payload.title.slice(0, 200),
      category_code: (payload.category || 'CUSTOM').slice(0, 32),
      qty: payload.qty,
      unit: (payload.unit || 'шт.').slice(0, 12),
      incoterms: payload.incoterms,
      target_price: payload.target_price,
      currency: payload.currency,
    });
    return res.data;
  },

  async fetchOffers() {
    const res = await apiClient.get('/offers/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async submitOffer(payload: {
    request: number;
    price: string;
    currency: string;
    moq: number;
    lead_days: number;
    incoterms: string;
    valid_until: string;
  }) {
    const res = await apiClient.post('/offers/', payload);
    return res.data;
  },

  async confirmOffer(offerId: number, signatureSha256: string) {
    const res = await apiClient.post(`/offers/${offerId}/confirm/`, {
      signature_sha256: signatureSha256,
    });
    return res.data;
  },

  async completeOrderStage(
    orderId: number,
    payload: { stage_code: string; actual_date?: string; note?: string; photo_url?: string }
  ) {
    const res = await apiClient.post(`/orders/${orderId}/stages/${payload.stage_code}/complete/`, payload);
    return res.data;
  },

  async fetchShipments() {
    const res = await apiClient.get('/shipments/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async createShipment(payload: {
    order: number;
    transport_mode: TransportMode;
    shipped_qty: string;
    vehicle_no: string;
    doc_ref: string;
    freight_cost?: string;
    freight_currency?: string;
    freight_payer?: 'buyer' | 'supplier';
    create_freight_invoice?: boolean;
  }) {
    const res = await apiClient.post('/shipments/', payload);
    return res.data;
  },

  async updateShipment(shipmentId: number, payload: { tracking_no?: string; vehicle_no?: string }) {
    const res = await apiClient.patch(`/shipments/${shipmentId}/`, payload);
    return res.data;
  },

  async addTrackingEvent(shipmentId: number, payload: { location: string; status_code: string }) {
    const res = await apiClient.post(`/shipments/${shipmentId}/add_event/`, payload);
    return res.data;
  },

  async syncCarrierTracking(shipmentId: number, provider: string, trackingNo: string) {
    const res = await apiClient.post(`/shipments/${shipmentId}/sync_carrier/`, {
      provider,
      tracking_no: trackingNo,
    });
    return res.data;
  },

  async fetchIncidents() {
    const res = await apiClient.get('/incidents/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async createIncident(payload: {
    order: number;
    incident_type: string;
    description: string;
    photo_url?: string;
    localPhotoUri?: string;
  }) {
    if (payload.localPhotoUri) {
      try {
        const form = new FormData();
        form.append('order', String(payload.order));
        form.append('incident_type', payload.incident_type);
        form.append('description', payload.description);
        form.append('photo_file', {
          uri: payload.localPhotoUri,
          name: `incident_${Date.now()}.jpg`,
          type: 'image/jpeg',
        } as any);
        const res = await apiClient.post('/incidents/', form, {
          headers: { 'Content-Type': 'multipart/form-data' },
          timeout: 20000,
        });
        return res.data;
      } catch {
        // Fallback to JSON if backend has not yet deployed multipart photo_file support
      }
    }
    const res = await apiClient.post('/incidents/', {
      order: payload.order,
      incident_type: payload.incident_type,
      description: payload.description,
      ...(payload.photo_url ? { photo_url: payload.photo_url } : {}),
    });
    return res.data;
  },

  async updateIncidentStatus(incidentId: number, status: 'in_progress' | 'resolved', resolutionNote?: string) {
    const res = await apiClient.post(`/incidents/${incidentId}/status/`, {
      status,
      ...(resolutionNote ? { resolution_note: resolutionNote } : {}),
    });
    return res.data;
  },

  async fetchDocuments() {
    const res = await apiClient.get('/documents/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async fetchDocumentTypes() {
    const res = await apiClient.get('/documents/types/');
    return Array.isArray(res.data) ? res.data : [];
  },

  async fetchDocumentCompleteness(orderId?: number) {
    const res = await apiClient.get('/documents/completeness/', {
      params: orderId ? { order: orderId } : undefined,
    });
    return res.data;
  },

  async verifyDocument(docId: number) {
    const res = await apiClient.post(`/documents/${docId}/verify/`, {});
    return res.data;
  },

  async rejectDocument(docId: number) {
    const res = await apiClient.post(`/documents/${docId}/reject/`, {});
    return res.data;
  },

  async scanResolveBarcode(code: string, orderId?: number) {
    const res = await apiClient.post('/documents/scan_resolve/', {
      code,
      ...(orderId ? { order_id: orderId } : {}),
    });
    return res.data as {
      matched_type?: 'document' | 'shipment' | 'order' | 'batch_barcode' | string;
      target_route?: string;
      order_number?: string;
      title_zh?: string;
      title_ru?: string;
      code?: string;
    };
  },

  async uploadDocument(payload: {
    order?: number;
    doc_type: number;
    file_url: string;
    expires_at?: string;
    size_kb?: number;
  }) {
    const res = await apiClient.post('/documents/upload/', payload);
    return res.data;
  },

  async uploadDocumentFile(payload: {
    order?: number;
    doc_type: number;
    uri: string;
    name: string;
    mimeType: string;
    expires_at?: string;
  }) {
    const form = new FormData();
    if (payload.order) form.append('order', String(payload.order));
    form.append('doc_type', String(payload.doc_type));
    if (payload.expires_at) form.append('expires_at', payload.expires_at);
    form.append('file', {
      uri: payload.uri,
      name: payload.name,
      type: payload.mimeType,
    } as any);
    const res = await apiClient.post('/documents/upload/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 25000,
    });
    return res.data;
  },

  async fetchPayments() {
    const res = await apiClient.get('/payments/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async submitPaymentProof(paymentId: number, bankRef: string) {
    const res = await apiClient.post(`/payments/${paymentId}/submit-payment/`, { bank_ref: bankRef });
    return res.data;
  },

  async confirmPayment(paymentId: number) {
    const res = await apiClient.post(`/payments/${paymentId}/confirm/`, {});
    return res.data;
  },

  async disputePayment(paymentId: number) {
    const res = await apiClient.post(`/payments/${paymentId}/dispute/`, {});
    return res.data;
  },

  async fetchThreads() {
    const res = await apiClient.get('/threads/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async fetchNotifications() {
    const res = await apiClient.get('/notifications/');
    return Array.isArray(res.data) ? res.data : res.data?.results || [];
  },

  async markNotificationRead(id: number) {
    const res = await apiClient.patch(`/notifications/${id}/`, { is_read: true });
    return res.data;
  },

  async sendMessage(threadId: number, bodyOriginal: string, srcLang?: string, dstLang?: string) {
    const res = await apiClient.post('/messages/', {
      thread: threadId,
      body_original: bodyOriginal,
      ...(srcLang ? { src_lang: srcLang } : {}),
      ...(dstLang ? { dst_lang: dstLang } : {}),
    });
    return res.data;
  },

  async sendChaseReminder(params: {
    orderNo: string;
    orderId?: number;
    docNames: string[];
    lang: 'zh' | 'ru';
  }): Promise<{ delivered: boolean; threadId?: number; translated?: string }> {
    const threads = await this.fetchThreads();
    let match = threads.find((t: any) => String(t.order_number || '').toUpperCase() === params.orderNo.toUpperCase());
    if (!match?.id && params.orderId) {
      try {
        const created = await apiClient.post('/threads/', {
          order: params.orderId,
          subject: `${params.orderNo} · 单证协同`,
        });
        match = created.data;
      } catch {
        // Fallback if thread creation not permitted
      }
    }
    if (!match?.id) {
      match = threads[0];
    }
    if (!match?.id) {
      return { delivered: false };
    }
    const listText = params.docNames.join(params.lang === 'zh' ? '、' : ', ');
    const body =
      params.lang === 'zh'
        ? `【单证催办】订单 ${params.orderNo} 尚缺清关必传单证：${listText}，请责任方尽快拍照上传以免影响口岸放行。`
        : `[Напоминание] По заказу ${params.orderNo} отсутствуют обязательные документы: ${listText}. Просим загрузить для таможенного оформления.`;
    const srcLang = params.lang === 'zh' ? 'zh-CN' : 'ru-RU';
    const dstLang = params.lang === 'zh' ? 'ru-RU' : 'zh-CN';
    const msg = await this.sendMessage(Number(match.id), body, srcLang, dstLang);
    const rawTr = String(msg?.body_translated || '').trim();
    const docRuMap: Record<string, string> = {
      商业发票: 'Коммерческий инвойс',
      装箱单: 'Упаковочный лист',
      原产地证书: 'Сертификат происхождения',
      外贸合同: 'Внешнеторговый контракт',
      报关单: 'Таможенная декларация',
    };
    const fallbackRuNames = params.docNames.map((n) => docRuMap[n] || n).join(', ');
    const cleanTranslated =
      !rawTr || rawTr.startsWith('[Auto ')
        ? params.lang === 'zh'
          ? `[Запрос документов] По заказу ${params.orderNo} отсутствуют обязательные документы: ${fallbackRuNames}. Просим ответственного загрузить скан для выпуска на таможне.`
          : `【单证催办】订单 ${params.orderNo} 尚缺清关必传单证：${params.docNames.join('、')}，请责任方尽快拍照上传以免影响口岸放行。`
        : rawTr;
    return {
      delivered: true,
      threadId: Number(match.id),
      translated: cleanTranslated,
    };
  },

  async syncOfflineBatch(ops: SyncOperation[]) {
    const payload = {
      operations: ops.map((op) => ({
        operation_uid: toOperationUuid(op.id),
        entity: op.op || 'unknown',
        operation: 'create',
        base_version: 1,
        payload: {
          order_number: op.orderNo,
          summary: op.titleZh || op.titleRu,
          title_zh: op.titleZh,
          title_ru: op.titleRu,
          client_op_id: op.id,
        },
        client_ts: new Date().toISOString(),
      })),
    };
    const res = await apiClient.post('/sync/batch/', payload);
    return res.data;
  },
};
