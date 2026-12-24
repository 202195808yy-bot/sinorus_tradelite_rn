import { TodoCategoryKey, UserRole } from '../types/models';

/**
 * Authoritative RBAC role matrix mirroring Django backend:
 * - accounts/auth_security.py (ROLE_PERMISSIONS)
 * - core/feed.py (COMMERCIAL_ROLES)
 * - documents/api.py (UPLOAD_ALLOWED_ROLES, SCAN_ALLOWED_ROLES)
 * - finance/api.py (can_submit_payment, can_confirm_receipt)
 * - procurement/api.py (RequestViewSet, OfferViewSet)
 */
export const RBAC = {
  /** Roles permitted to view commercial contract/payment amounts */
  canViewCommercial(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  /** Roles permitted to enter Payments / Settlement center */
  canAccessPayments(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  /** Buyer (R1), Buyer-side Finance (R5), or Admin (R6) can submit bank payment proof */
  canSubmitPayment(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  /** Only Supplier-side Finance (R5) or Admin (R6) can confirm payment receipt */
  canConfirmPayment(role: UserRole): boolean {
    return role === 'R5_FINANCE' || role === 'R6_ADMIN';
  },

  /** Only Buyer (R1) or Admin (R6) can create RFQs & compare offers */
  canCreateRfq(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R6_ADMIN';
  },

  /** Only Supplier (R2) or Admin (R6) can submit commercial quotes */
  canSubmitOffer(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R6_ADMIN';
  },

  /** Documents uploaders: Buyer (R1), Supplier (R2), Logistics (R3), Admin (R6) */
  canUploadDocuments(role: UserRole): boolean {
    return role === 'R1_BUYER' || role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R6_ADMIN';
  },

  /** Only Customs Broker (R4) or Admin (R6) can verify/approve customs documents */
  canVerifyDocuments(role: UserRole): boolean {
    return role === 'R4_CUSTOMS' || role === 'R6_ADMIN';
  },

  /** Read-only document viewers (e.g. R5 Finance checking commercial invoices) */
  canViewDocuments(role: UserRole): boolean {
    return true;
  },

  /** Barcode/QR scan: Supplier (R2), Logistics (R3), Customs (R4), Admin (R6) */
  canScanBarcode(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R4_CUSTOMS' || role === 'R6_ADMIN';
  },

  /** Shipment dispatch: Supplier (R2), Logistics (R3), Admin (R6) */
  canDispatchShipment(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R6_ADMIN';
  },

  /** Logistics tracking & offline field queue */
  canTrackLogistics(role: UserRole): boolean {
    return role !== 'R5_FINANCE';
  },

  canUseOfflineSync(role: UserRole): boolean {
    return role === 'R2_SUPPLIER' || role === 'R3_LOGISTICS' || role === 'R4_CUSTOMS' || role === 'R6_ADMIN';
  },

  /** Which todo categories belong to each role's responsibilities */
  allowedTodoCategories(role: UserRole): TodoCategoryKey[] {
    switch (role) {
      case 'R1_BUYER':
        return ['overdue', 'rfq', 'order', 'doc', 'finance'];
      case 'R2_SUPPLIER':
        return ['overdue', 'rfq', 'order', 'doc'];
      case 'R3_LOGISTICS':
        return ['overdue', 'order', 'doc'];
      case 'R4_CUSTOMS':
        return ['overdue', 'order', 'doc'];
      case 'R5_FINANCE':
        return ['overdue', 'finance'];
      case 'R6_ADMIN':
      default:
        return ['overdue', 'rfq', 'order', 'doc', 'finance'];
    }
  },
};
