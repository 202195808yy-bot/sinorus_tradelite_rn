import { TodoCategoryKey, UserRole } from '../types/models';

/**
 * Authoritative RBAC matrix strictly matching UC-01 .. UC-14 specification:
 * UC-01 身份认证:           R1, R2, R3, R4, R5, R6
 * UC-02 提交报价单 (Offer):  R2 (+ R6)
 * UC-03 创建询价单 (RFQ):    R1 (+ R6)
 * UC-04 比价与确认报价单:     R1 (+ R6)
 * UC-05 标记订单执行阶段:     R2, R3 (+ R6)
 * UC-06 确认批次发货:         R2, R3 (+ R6)
 * UC-07 扫描条形码与二维码:   R2, R3, R4 (+ R6)
 * UC-08 上传并核查单证齐套性: R1, R2, R3, R4 (+ R6)   [NO R5]
 * UC-09 物流运输追踪:         R1, R2, R3 (+ R6)       [NO R4, NO R5]
 * UC-10 确认资金到账:         R1, R5 (+ R6)           [NO R2, R3, R4]
 * UC-11 发送附带翻译的消息:   R1, R2, R3, R4 (+ R6)   [NO R5]
 * UC-12 通知设置:             R1, R2, R3, R4, R5, R6
 * UC-13 离线模式运行与同步:   R1, R2, R3, R4, R5, R6
 * UC-14 用户与权限管理:       R6 only
 */
export const RBAC = {
  /** Commercial amounts visible to Buyer, Supplier, Finance, Admin */
  canViewCommercial(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  /** UC-02: Submit commercial offer (Supplier R2 + Admin R6) */
  canSubmitOffer(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R6_ADMIN';
  },

  /** UC-03 & UC-04: Create RFQ, compare & confirm offers (Buyer R1 + Admin R6) */
  canCreateRfq(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R6_ADMIN';
  },

  canCompareOffers(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R6_ADMIN';
  },

  /** UC-05: Mark order execution stages (Supplier R2, Logistics R3 + Admin R6) */
  canMarkOrderStage(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R6_ADMIN';
  },

  /** UC-06: Confirm batch shipment dispatch (Supplier R2, Logistics R3 + Admin R6) */
  canDispatchShipment(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R6_ADMIN';
  },

  /** UC-07: Barcode/QR scan (Supplier R2, Logistics R3, Customs R4 + Admin R6) */
  canScanBarcode(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R4_CUSTOMS' || role === 'R6_ADMIN';
  },

  /** Package 2 UML UC-07: Report on-site incidents with photo evidence (R2 Supplier, R3 Logistics, R4 Customs + R6 Admin; R1 Buyer reviews & coordinates) */
  canReportIncident(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R4_CUSTOMS' || role === 'R6_ADMIN';
  },

  /** Maker-checker governance: Only R1 Buyer (order owner/acceptor) or R6 Admin (arbitrator) can mark an incident resolved */
  canResolveIncident(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R6_ADMIN';
  },

  /** UC-08: Documents center access (Buyer R1, Supplier R2, Logistics R3, Customs R4 + Admin R6; NO R5) */
  canAccessDocuments(role: UserRole): boolean {
    return role !== 'R5_FINANCE';
  },

  /** UC-08 uploaders: Buyer R1, Supplier R2, Logistics R3 + Admin R6 */
  canUploadDocuments(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R6_ADMIN';
  },

  /** UC-08 verifier: Customs R4 + Admin R6 */
  canVerifyDocuments(role: UserRole): boolean {
    return role === 'R4_CUSTOMS' || role === 'R6_ADMIN';
  },

  /** Per-document-type upload ownership matching Django documents/rules.py */
  canUploadDocType(role: UserRole, docCode: string): boolean {
    if (role === 'R6_ADMIN') return true;
    const c = (docCode || '').toUpperCase();
    if (c === 'CONTRACT') return role === 'R1_BUYER' || role === 'R2_SUPPLIER';
    if (c === 'INVOICE' || c === 'CERT_ORIG') return role === 'R2_SUPPLIER';
    if (c === 'PACKING' || c === 'SMGS' || c === 'CMR' || c === 'BL' || c === 'AWB') {
      return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS';
    }
    return role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS';
  },

  docUploadHint(role: UserRole, isZh: boolean): string {
    switch (role) {
      case 'R1_BUYER':
        return isZh
          ? '采购商负责上传双方签章的外贸合同回签件（CONTRACT）；发票、装箱单与产地证由供应商/物流上传。'
          : 'Покупатель загружает подписанный контракт (CONTRACT). Инвойс, упаковочный лист и сертификат загружают поставщик и логист.';
      case 'R2_SUPPLIER':
        return isZh
          ? '供应商负责上传出口单证套件：外贸合同（CONTRACT）、商业发票（INVOICE）、装箱单（PACKING）及原产地证书（CERT_ORIG）。'
          : 'Поставщик загружает экспортный пакет: контракт (CONTRACT), инвойс (INVOICE), упаковочный лист (PACKING) и сертификат (CERT_ORIG).';
      case 'R3_LOGISTICS':
        return isZh
          ? '物流服务商负责上传随货装箱单（PACKING）与跨境运单（CMR/SMGS/B/L）。'
          : 'Логистический партнёр загружает упаковочный лист (PACKING) и транспортную накладную.';
      case 'R4_CUSTOMS':
        return isZh
          ? '报关代理（R4）专属负责核验/验真/退回清关单证，不直接上传贸易单证。'
          : 'Таможенный брокер (R4) проверяет и подтверждает документы (загрузка выполняется сторонами сделки).';
      default:
        return isZh ? '管理员可查阅并协同管理全部报关单证。' : 'Администратор имеет полный обзор документов.';
    }
  },

  /** UC-09: Logistics tracking (Buyer R1, Supplier R2, Logistics R3 + Admin R6; NO R4, NO R5) */
  canTrackLogistics(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R6_ADMIN';
  },

  /** UC-10: Confirm funds / Payments (Buyer R1, Finance R5 + Admin R6) */
  canAccessPayments(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  canSubmitPayment(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  canConfirmPayment(role: UserRole): boolean {
    return role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  /** Translated messaging (ALL roles R1–R6 per Package 3 UML including R5 Finance) */
  canUseChat(_role: UserRole): boolean {
    return true;
  },

  /** UC-12: Notification settings (ALL R1–R6) */
  canManageNotifications(_role: UserRole): boolean {
    return true;
  },

  /** UC-13: Offline mode & synchronization (ALL R1–R6) */
  canUseOfflineSync(_role: UserRole): boolean {
    return true;
  },

  /** UC-14: User & permissions administration (Admin R6 only) */
  canManageUsers(role: UserRole): boolean {
    return role === 'R6_ADMIN';
  },

  /** Role-scoped todo categories */
  allowedTodoCategories(role: UserRole): TodoCategoryKey[] {
    switch (role) {
      case 'R1_BUYER':
        return ['overdue', 'rfq', 'order', 'doc', 'finance'];
      case 'R2_SUPPLIER':
        return ['overdue', 'rfq', 'order', 'doc'];
      case 'R3_LOGISTICS':
        return ['overdue', 'order', 'doc'];
      case 'R4_CUSTOMS':
        return ['overdue', 'doc'];
      case 'R5_FINANCE':
        return ['overdue', 'finance'];
      case 'R6_ADMIN':
      default:
        return ['overdue', 'rfq', 'order', 'doc', 'finance'];
    }
  },
};

export const UC_MATRIX_SUMMARY: { uc: string; zh: string; ru: string; rolesZh: string; rolesRu: string }[] = [
  { uc: 'UC-01', zh: '身份认证', ru: 'Аутентификация', rolesZh: 'R1–R6 全角色', rolesRu: 'Все роли R1–R6' },
  { uc: 'UC-02', zh: '提交报价单 (Offer)', ru: 'Подача оффера', rolesZh: 'R2 供应商', rolesRu: 'R2 Поставщик' },
  { uc: 'UC-03', zh: '创建询价单 (RFQ)', ru: 'Создание RFQ', rolesZh: 'R1 买方', rolesRu: 'R1 Покупатель' },
  { uc: 'UC-04', zh: '比价与确认报价单', ru: 'Сравнение офферов', rolesZh: 'R1 买方', rolesRu: 'R1 Покупатель' },
  { uc: 'UC-05', zh: '标记订单执行阶段', ru: 'Отметка этапов', rolesZh: 'R2 供应 / R3 物流', rolesRu: 'R2, R3' },
  { uc: 'UC-06', zh: '确认批次发货', ru: 'Подтв. отгрузки', rolesZh: 'R2 供应 / R3 物流', rolesRu: 'R2, R3' },
  { uc: 'UC-07', zh: '扫描条码与二维码', ru: 'Сканирование кодов', rolesZh: 'R2 / R3 / R4', rolesRu: 'R2, R3, R4' },
  { uc: 'UC-08', zh: '单证上传与齐套核查', ru: 'Документы и проверка', rolesZh: 'R1 / R2 / R3 / R4', rolesRu: 'R1–R4' },
  { uc: 'UC-09', zh: '物流运输追踪', ru: 'Трекинг логистики', rolesZh: 'R1 / R2 / R3', rolesRu: 'R1–R3' },
  { uc: 'UC-10', zh: '确认资金到账', ru: 'Подтв. оплаты', rolesZh: 'R1 买方 / R5 财务', rolesRu: 'R1, R5' },
  { uc: 'UC-11', zh: '附带翻译的消息', ru: 'Чат с переводом', rolesZh: 'R1–R6 全角色', rolesRu: 'Все роли R1–R6' },
  { uc: 'UC-12', zh: '通知设置', ru: 'Уведомления', rolesZh: 'R1–R6 全角色', rolesRu: 'Все роли R1–R6' },
  { uc: 'UC-13', zh: '离线模式与同步', ru: 'Офлайн и синхрон.', rolesZh: 'R1–R6 全角色', rolesRu: 'Все роли R1–R6' },
  { uc: 'UC-14', zh: '用户与权限管理', ru: 'Управление RBAC', rolesZh: 'R6 平台管理员', rolesRu: 'R6 Админ' },
];
