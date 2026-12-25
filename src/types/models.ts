export type Lang = 'zh' | 'ru';

export type UserRole =
  | 'R1_BUYER'
  | 'R2_SUPPLIER'
  | 'R3_LOGISTICS'
  | 'R4_CUSTOMS'
  | 'R5_FINANCE'
  | 'R6_ADMIN';

export interface EnterpriseOrg {
  companyId: number;
  nameRu: string;
  nameCn: string;
  country: string;
  roleCode: UserRole;
  roleNameRu: string;
  roleNameCn: string;
  isActive: boolean;
  isPrimary: boolean;
  permissions: string[];
}

export type TransportMode = 'truck' | 'rail' | 'sea' | 'air';

export type Incoterms = 'EXW' | 'FOB' | 'CIF' | 'DAP' | 'DDP';

export interface CategoryItem {
  code: string;
  zh: string;
  ru: string;
  subCategories?: { code: string; zh: string; ru: string }[];
}

export interface CatalogSku {
  id: string;
  code: string;
  hsCode: string;
  parentCat: string;
  subCat: string;
  parentCatZh?: string;
  parentCatRu?: string;
  subCatZh?: string;
  subCatRu?: string;
  titleZh: string;
  titleRu: string;
  refPriceCny: number;
  unitZh: string;
  unitRu: string;
  moq: number;
  recommendedMode: TransportMode;
  originZh: string;
  originRu: string;
  factoriesCount: number;
  supplierZh?: string;
  supplierRu?: string;
  specsZh?: string;
  specsRu?: string;
  leadDays?: number;
  qualityGrade?: string;
  photoUrl?: string;
}

export interface TaskItem {
  id: string;
  orderNo: string;
  useCase: string;
  category: 'overdue' | 'rfq' | 'order' | 'doc' | 'finance';
  titleZh: string;
  titleRu: string;
  metaZh: string;
  metaRu: string;
  badgeZh: string;
  badgeRu: string;
  overdue?: boolean;
  targetRoute: string;
}

export interface OfferItem {
  id: string;
  supplierZh: string;
  supplierRu: string;
  cnyNum: number;
  cny: string;
  rub: string;
  leadDays: number;
  rating: number;
  moq: number;
  mode: TransportMode;
  incoterms: Incoterms;
  portZh: string;
  portRu: string;
  prepayPct: number;
  best?: boolean;
}

export interface OrderItem {
  id: string;
  number: string;
  titleZh: string;
  titleRu: string;
  qty: number;
  unitZh: string;
  unitRu: string;
  supplierZh: string;
  supplierRu: string;
  amountCny: number;
  status: 'production' | 'in_transit' | 'customs' | 'incident' | 'delivered';
  mode: TransportMode;
  incoterms: Incoterms;
  categoryCode: string;
  progress: number;
  stageCurrent: number;
  stageTotal: number;
  incidentsCount: number;
  eta: string;
}

export interface ShipmentBatch {
  id: string;
  batchIndex: number;
  totalBatches: number;
  number: string;
  orderNo: string;
  mode: TransportMode;
  qty: number;
  vehicleOrContainer: string;
  docRef: string;
  carrierZh: string;
  carrierRu: string;
  freightCny: number;
  freightPayer: 'buyer' | 'supplier';
  progressPct: number;
  eta: string;
}

export interface IncidentItem {
  id: string;
  orderNo: string;
  type: 'customs_hold' | 'delay' | 'damage' | 'documents' | 'packaging';
  status: 'open' | 'in_progress' | 'resolved';
  titleZh: string;
  titleRu: string;
  descZh: string;
  descRu: string;
  reporterZh: string;
  reporterRu: string;
  time: string;
  photosCount: number;
  photoUrl?: string;
}

export interface DocumentItem {
  id: string;
  orderNo: string;
  code: string;
  titleZh: string;
  titleRu: string;
  filename: string;
  sizeKb: number;
  status: 'verified' | 'pending' | 'expiring' | 'missing' | 'rejected';
  ownerZh: string;
  ownerRu: string;
  daysLeft?: number;
  required: boolean;
  downloadUrl?: string;
  fileHash?: string;
  expiresAt?: string;
  verifiedByName?: string;
}

export interface PaymentItem {
  id: string;
  number: string;
  orderNo: string;
  kind: 'goods' | 'freight';
  status: 'pending' | 'submitted' | 'confirmed' | 'disputed';
  amountCny: number;
  channel: 'CIPS' | 'SWIFT';
  bankRef: string;
  counterpartyZh: string;
  counterpartyRu: string;
  noteZh: string;
  noteRu: string;
  canSubmitProof?: boolean;
  canConfirmReceipt?: boolean;
}

export interface ChatThread {
  id: string;
  orderNo: string;
  category: 'order' | 'incident' | 'rfq' | 'finance';
  partnerZh: string;
  partnerRu: string;
  lastMsgZh: string;
  lastMsgRu: string;
  lastMsgKey?: string;
  lastSenderName?: string;
  recentMsgs?: { key: string; senderName: string }[];
  time: string;
  unread: number;
}

export interface SyncOperation {
  id: string;
  op: string;
  orderNo: string;
  time: string;
  status: 'pending' | 'conflict' | 'applied';
  titleZh: string;
  titleRu: string;
  localVal?: string;
  serverVal?: string;
}

export type TodoCategoryKey = 'overdue' | 'rfq' | 'order' | 'doc' | 'finance';

export interface CustomTodoItem {
  id: string;
  title: string;
  category: TodoCategoryKey;
  orderNo?: string;
  urgent: boolean;
  createdAt: string;
}
