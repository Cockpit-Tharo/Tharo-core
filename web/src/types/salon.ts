export type SalonSubTab =
  | 'dashboard'
  | 'services'
  | 'schedule'
  | 'clients'
  | 'staff'
  | 'payroll'
  | 'pos'
  | 'invoices'
  | 'inventory'
  | 'expenses'
  | 'waitlist'
  | 'loyalty'
  | 'reviews'
  | 'forms';

export interface SalonService {
  _id: string;
  tenantId: string;
  name: string;
  category: string;
  description?: string;
  durationMinutes: number;
  price: number;
  costPrice?: number;
  commissionRate: number; // Percentage, e.g. 15 for 15%
  gstRate?: number;
  taxInclusive?: boolean;
  hsnSac?: string;
  sacCode?: string;
  onlineBookable?: boolean;
  consumables?: Array<{
    productId: string;
    productName: string;
    sku: string;
    qtyPerService: number;
    unit: string;
  }>;
  isActive: boolean;
  bufferTimeMinutes?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonCategory {
  id: string;
  name: string;
  icon?: string;
  count?: number;
}

export interface SalonStylist {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  role: string;
  specialties: string[];
  chairNumber: string;
  status: 'available' | 'in_chair' | 'break' | 'off_duty';
  commissionRate: number;
  rating?: number;
}

export interface SalonAppointmentServiceItem {
  serviceId?: string;
  serviceName: string;
  category?: string;
  stylistId?: string;
  stylistName: string;
  chairNumber?: string;
  durationMinutes: number;
  bufferMinutes?: number;
  price: number;
  gstRate?: number;
  taxInclusive?: boolean;
  startTime?: string | Date;
  endTime?: string | Date;
}

export interface SalonAppointment {
  _id: string;
  tenantId: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  membershipTier?: SalonClient['membershipTier'];
  serviceId: string;
  serviceName: string;
  serviceCategory?: string;
  stylistId: string;
  stylistName: string;
  chairNumber: string;
  scheduledTime: string | Date;
  endTime?: string | Date;
  durationMinutes: number;
  price: number;
  services?: SalonAppointmentServiceItem[];
  status: 'pending' | 'booked' | 'confirmed' | 'checked_in' | 'in_chair' | 'completed' | 'cancelled' | 'no_show';
  crmRecordedByInvoice?: boolean;
  notes?: string;
}

export interface SalonCashShiftDenomination {
  500: number;
  200: number;
  100: number;
  50: number;
  20: number;
  10: number;
  coins: number;
}

export interface SalonCashShift {
  _id: string;
  tenantId: string;
  branchId: string;
  openedAt: string;
  closedAt?: string;
  status: 'open' | 'closed';
  openingCash: number;
  cashSales: number;
  giftCardCashSales?: number;
  pettyCashExpenses: number;
  cashRefunds: number;
  expectedCash: number;
  countedNotes: SalonCashShiftDenomination;
  actualCash: number;
  variance: number;
  openedBy?: string;
  closedBy?: string;
  notes?: string;
}

export interface SalonClientPackage {
  _id: string;
  name: string;
  totalSessions: number;
  remainingSessions: number;
  discountPercentage?: number;
  purchasedAt?: string;
  expiryDate?: string;
  isActive: boolean;
}

export interface SalonClientTreatment {
  date: string;
  serviceName: string;
  stylistName: string;
  price: number;
  notes?: string;
  colorFormula?: string;
  source?: 'treatment' | 'appointment' | 'invoice';
  invoiceId?: string;
}

export interface SalonClient {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  gender?: 'female' | 'male' | 'other';
  dateOfBirth?: string;
  anniversaryDate?: string;
  referralSource?: string;
  segment: 'VIP' | 'Regular' | 'New' | 'At-Risk' | 'Inactive';
  membershipTier: 'None' | 'Silver' | 'Gold' | 'Platinum';
  loyaltyPoints: number;
  walletBalance: number;
  totalVisits: number;
  totalSpent: number;
  lastVisit?: string;
  preferredStylist?: string;
  colorFormulaNotes?: string;
  patchTestAlert?: string;
  generalNotes?: string;
  tags: string[];
  packages?: SalonClientPackage[];
  treatmentHistory?: SalonClientTreatment[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonStaffDocumentAttachment {
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  uploadedAt?: string;
  dataUrl?: string;
  verified?: boolean;
}

export interface SalonStaffCommissionRule {
  targetType: 'category' | 'service';
  targetId?: string;
  targetName: string;
  rate: number;
}

export interface SalonStaff {
  _id: string;
  tenantId: string;
  branchId?: string;
  employeeCode?: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  chairNumber: string;
  specialties: string[];
  commissionRate?: number | null;
  commissionRules?: SalonStaffCommissionRule[];
  salaryBase: number;
  status: 'available' | 'in_chair' | 'break' | 'off_duty';
  isActive: boolean;
  rating?: number;
  avatarColor?: string;
  hireDate?: string;
  joiningDate?: string;
  employmentType?: 'Full-Time' | 'Part-Time' | 'Consultant';
  weeklyOffDay?: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  breakMinutesDefault?: number;
  shiftHours?: {
    start: string;
    end: string;
  };
  fatherOrSpouseName?: string;
  dateOfBirth?: string;
  gender?: 'Female' | 'Male' | 'Other';
  bloodGroup?: string;
  maritalStatus?: 'Single' | 'Married' | 'Divorced' | 'Widowed';
  currentAddress?: string;
  permanentAddress?: string;
  emergencyContact?: {
    name?: string;
    relation?: string;
    phone?: string;
  };
  aadhaarNumber?: string;
  panNumber?: string;
  photoUrl?: string;
  documents?: {
    aadhaarCard?: SalonStaffDocumentAttachment;
    panCard?: SalonStaffDocumentAttachment;
    appointmentLetter?: SalonStaffDocumentAttachment;
    policeVerification?: SalonStaffDocumentAttachment;
    certificates?: SalonStaffDocumentAttachment;
    profilePhoto?: SalonStaffDocumentAttachment;
  };
  education?: {
    highestDegree?: string;
    passingYear?: string;
    academyName?: string;
    certifications?: string;
    licenseNumber?: string;
  };
  experience?: {
    totalYears?: number;
    previousSalonName?: string;
    lastRole?: string;
  };
  leaveLedger?: {
    earnedTotal: number;
    earnedUsed: number;
    sickTotal: number;
    sickUsed: number;
    casualTotal: number;
    casualUsed: number;
    lopDays: number;
  };
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
  };
  salaryStructure?: {
    basicWage: number;
    hraAllowance: number;
    otherAllowance: number;
    professionalTax: number;
    tdsRate: number;
    epfEnabled: boolean;
    esicEnabled: boolean;
  };
  createdAt?: string;
  updatedAt?: string;
}

export type SalonAttendanceStatus =
  | 'Present'
  | 'Absent'
  | 'Late'
  | 'Half_Day'
  | 'On_Leave'
  | 'Weekly_Off';

export type SalonLeaveType = 'EL' | 'SL' | 'CL' | 'LOP' | '';

export interface SalonAttendance {
  _id: string;
  tenantId: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  staffRole?: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  shiftStart?: string;
  shiftEnd?: string;
  breakMinutes?: number;
  scheduledHours?: number;
  status: SalonAttendanceStatus;
  leaveType?: SalonLeaveType;
  notes?: string;
  workingHours?: number;
  overtimeHours?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonPayrollAttributedItem {
  invoiceId: string;
  date: string;
  itemType: 'service' | 'product';
  itemName: string;
  amount: number;
  rate: number;
  commission: number;
}

export type SalonPayrollStatus = 'draft' | 'approved' | 'paid';
export type SalonPayrollPaymentMode = 'NEFT/IMPS' | 'UPI' | 'Cash' | 'Cheque';

export interface SalonPayrollRecord {
  _id: string;
  tenantId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  employeeCode?: string;
  role: string;
  chairNumber: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Consultant';
  month: string;
  panNumber?: string;
  bankDetails?: {
    bankName?: string;
    accountNumber?: string;
    ifscCode?: string;
    upiId?: string;
  };
  workingDaysInMonth: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  paidLeaveDays: number;
  weeklyOffDays: number;
  absentDays: number;
  lopDays: number;
  totalWorkedHours: number;
  overtimeHours: number;
  salaryBase: number;
  basicWage: number;
  hraAllowance: number;
  otherAllowance: number;
  overtimePay: number;
  bonus: number;
  serviceCount: number;
  serviceRevenue: number;
  serviceCommissionRate: number;
  serviceCommissionEarned: number;
  productCount: number;
  productRevenue: number;
  productCommissionRate: number;
  productCommissionEarned: number;
  attributedItems: SalonPayrollAttributedItem[];
  attributedItemsTotalCount?: number;
  professionalTax: number;
  epfEmployee: number;
  epfEmployer: number;
  esicEmployee: number;
  esicEmployer: number;
  tdsRate: number;
  tdsAmount: number;
  lopDeduction: number;
  advanceDeduction: number;
  totalDeductions: number;
  grossEarnings: number;
  netPayable: number;
  status: SalonPayrollStatus;
  paymentMode: SalonPayrollPaymentMode;
  transactionRef?: string;
  paidAt?: string;
  linkedExpenseId?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonPayrollSummary {
  month: string;
  totalStaff: number;
  paidCount: number;
  approvedCount: number;
  draftCount: number;
  totalFixedBase: number;
  totalBasicWage: number;
  totalServiceCommission: number;
  totalProductCommission: number;
  totalCommissionsPayable: number;
  totalDeductions: number;
  totalNetPayoutPool: number;
  totalGrossSales: number;
}

export interface SalonCommissionItem {
  staffId: string;
  staffName: string;
  role: string;
  chairNumber: string;
  commissionRate: number;
  salaryBase: number;
  totalServices: number;
  totalRevenue: number;
  commissionEarned: number;
  totalPayout: number;
  status: 'calculated' | 'paid' | 'pending';
}

export interface SalonCommissionReport {
  month: string;
  totalGrossRevenue: number;
  totalCommissionsPayable: number;
  totalSalariesBase: number;
  totalPayoutPool: number;
  items: SalonCommissionItem[];
}

export type SalonStockMovementType =
  | 'opening'
  | 'grn_receipt'
  | 'pos_sale'
  | 'pos_return'
  | 'service_consumption'
  | 'backbar_usage'
  | 'wastage'
  | 'audit_adjustment'
  | 'manual_add'
  | 'manual_deduct'
  | 'transfer_in'
  | 'transfer_out';

export interface SalonStockMovement {
  date: string;
  type: 'restock' | 'deduct' | 'audit' | 'pos_sale' | SalonStockMovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  notes?: string;
}

export interface SalonStockMovementRecord {
  _id: string;
  tenantId: string;
  branchId?: string;
  productId: string;
  productName: string;
  sku: string;
  category: 'Retail' | 'Professional_Supply';
  type: SalonStockMovementType;
  delta: number;
  previousStock: number;
  newStock: number;
  unitCost: number;
  totalCostImpact: number;
  reason?: string;
  notes?: string;
  performedBy?: string;
  staffId?: string;
  staffName?: string;
  invoiceId?: string;
  appointmentId?: string;
  purchaseOrderId?: string;
  auditSessionId?: string;
  batchNumber?: string;
  expiryDate?: string | null;
  createdAt: string;
}

export type SalonValuationMethod = 'fefo' | 'fifo' | 'wac';
export type SalonCommissionBasis = 'net_ex_gst' | 'net_after_discount' | 'gross_selling';
export type SalonContentUnit = 'ml' | 'g' | 'pcs';

export interface SalonRetailEconomics {
  mrp: number;
  sellingPrice: number;
  discountAmount: number;
  discountPct: number;
  realizedGrossPrice: number;
  netExTaxSellingPrice: number;
  outputGstAmount: number;
  grossMargin: number;
  grossMarginPct: number;
  appliedCommissionRate: number;
  commissionPerPiece: number;
  netMarginAfterCommission: number;
  netMarginPct: number;
  isNegativeMargin: boolean;
}

export interface SalonProductStatistics {
  avgDailyUsage30d: number;
  consumption30dUnits: number;
  consumption30dCost: number;
  daysOfStockLeft: number | null;
  statisticalReorderPoint: number;
  suggestedOrderPieces: number;
  suggestedOrderBatches: number;
  abcClass: 'A' | 'B' | 'C';
  velocityStatus: 'active' | 'slow_moving' | 'dead_stock';
}

export interface SalonInventoryBatch {
  _id: string;
  tenantId: string;
  branchId: string;
  productId: string;
  sku: string;
  batchNumber: string;
  purchaseOrderId?: string;
  grnReceiptId?: string;
  supplierId?: string;
  supplierName?: string;
  receivedAt: string;
  expiryDate?: string | null;
  batchCount: number;
  piecesPerBatch: number;
  totalPieces: number;
  remainingPieces: number;
  unitOfMeasure: string;
  netContentPerPiece: number;
  contentUnit: SalonContentUnit;
  totalContent: number;
  remainingContent: number;
  purchaseUnitCost: number;
  discountPerPiece: number;
  freightPerPiece: number;
  gstRate: number;
  taxInclusivePurchase: boolean;
  itcApplied: boolean;
  landedCostPerPiece: number;
  costPerContentUnit: number;
  batchTotalCost: number;
  remainingValue: number;
  status: 'active' | 'depleted' | 'expired' | 'quarantined';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonProduct {
  _id: string;
  tenantId: string;
  branchId?: string;
  name: string;
  sku: string;
  barcode?: string;
  category: 'Retail' | 'Professional_Supply';
  subCategory?: string;
  brand?: string;
  volume?: string;
  unitOfMeasure?: 'pcs' | 'ml' | 'g' | 'bottle' | 'tube' | 'box' | 'pack';
  netContentValue?: number;
  contentUnit?: SalonContentUnit;
  defaultPiecesPerBatch?: number;
  supplierId?: string;
  supplierName?: string;
  stockLevel: number;
  lowStockThreshold: number;
  parLevel?: number;
  mrp?: number;
  sellingPrice?: number;
  price: number;
  costPrice: number;
  costPerContentUnit?: number;
  activeBatchCount?: number;
  totalBatchValue?: number;
  hsnCode?: string;
  gstRate?: number;
  taxInclusive?: boolean;
  commissionRate?: number | null;
  batchNumber?: string;
  expiryDate?: string | null;
  lastRestockedAt?: string | null;
  lastAuditedAt?: string | null;
  description?: string;
  autoRestockEnabled?: boolean;
  autoRestockQuantity?: number;
  autoRestockDate?: string | null;
  autoRestockInterval?: 'none' | 'weekly' | 'biweekly' | 'monthly';
  stockHistory?: SalonStockMovement[];
  economics?: SalonRetailEconomics;
  analytics?: SalonProductStatistics;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonInventorySettings {
  tenantId?: string;
  branchId?: string;
  retailLabel: string;
  backbarLabel: string;
  customCategories: string[];
  valuationMethod: SalonValuationMethod;
  gstInputCreditEligible: boolean;
  availableGstRates: number[];
  defaultGstRate: number;
  defaultHsnCode: string;
  commissionBasis: SalonCommissionBasis;
  deductBackbarFromServiceCommission: boolean;
  defaultLeadTimeDays: number;
  defaultSafetyStockDays: number;
  deadStockThresholdDays: number;
  lowStockDefaultThreshold: number;
  parDefaultQuantity: number;
  updatedAt?: string;
}

export interface SalonInventoryStats {
  totalProducts: number;
  retailCount: number;
  supplyCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  expiringSoonCount: number;
  expiredCount: number;
  deadStockCount?: number;
  activeBatchCount?: number;
  totalRetailValue: number;
  totalRetailNetExTax?: number;
  retailCostValue: number;
  backbarCostValue: number;
  totalCostValue: number;
  potentialMargin: number;
  retailMarginPct: number;
  pendingPoCount: number;
  onOrderUnitsTotal: number;
  onOrderUnitsMap: Record<string, number>;
  shrinkage30dValue: number;
  cogs30dValue?: number;
  backbarBurnCost30d?: number;
  lastAuditDate?: string | null;
}

export interface SalonSupplier {
  _id: string;
  tenantId: string;
  branchId?: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  address?: string;
  categories: string[];
  paymentTerms: 'immediate' | 'net_7' | 'net_15' | 'net_30';
  leadTimeDays: number;
  notes?: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonPurchaseOrderItem {
  productId: string;
  sku: string;
  productName: string;
  category: 'Retail' | 'Professional_Supply';
  batchCount?: number;
  piecesPerBatch?: number;
  orderedQty: number;
  receivedQty: number;
  damagedQty: number;
  unitCost: number;
  unitCostTaxInclusive?: boolean;
  gstRate: number;
  lineTotal: number;
  batchNumber?: string;
  expiryDate?: string | null;
}

export interface SalonGrnReceipt {
  grnCode: string;
  receivedAt: string;
  vendorInvoiceNumber?: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  freightCharges: number;
  totalAmount: number;
  paymentMethod: 'upi' | 'bank_transfer' | 'cash' | 'card' | 'petty_cash';
  paymentStatus: 'paid' | 'pending';
  linkedExpenseId?: string;
  notes?: string;
}

export type SalonPurchaseOrderStatus =
  | 'draft'
  | 'ordered'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export interface SalonPurchaseOrder {
  _id: string;
  tenantId: string;
  branchId?: string;
  poNumber: string;
  supplierId?: string;
  supplierName: string;
  vendorInvoiceNumber?: string;
  status: SalonPurchaseOrderStatus;
  expectedDeliveryDate?: string | null;
  items: SalonPurchaseOrderItem[];
  subtotal: number;
  discountType?: 'fixed' | 'percent';
  discountValue?: number;
  discountAmount?: number;
  freightCharges?: number;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: 'upi' | 'bank_transfer' | 'cash' | 'card' | 'petty_cash';
  paymentStatus: 'paid' | 'pending';
  linkedExpenseId?: string;
  grnReceipts?: SalonGrnReceipt[];
  notes?: string;
  orderedAt?: string | null;
  receivedAt?: string | null;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonStockAuditEntry {
  productId: string;
  sku: string;
  productName: string;
  category: 'Retail' | 'Professional_Supply';
  unitCost: number;
  systemQty: number;
  countedQty: number;
  varianceQty: number;
  varianceValue: number;
  reason?: string;
}

export interface SalonStockAudit {
  _id: string;
  tenantId: string;
  branchId?: string;
  auditCode: string;
  scope: 'all' | 'Retail' | 'Professional_Supply' | 'category';
  scopeCategory?: string;
  status: 'in_progress' | 'completed' | 'cancelled';
  entries: SalonStockAuditEntry[];
  totalSkusCounted: number;
  totalVarianceUnits: number;
  totalVarianceValue: number;
  completedAt?: string | null;
  performedBy?: string;
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonServiceConsumable {
  productId: string;
  productName: string;
  sku: string;
  qtyPerService: number;
  unit: string;
}

export interface SalonServiceRecipeSummary {
  _id: string;
  name: string;
  category: string;
  price: number;
  costPrice?: number;
  productLoadCost?: number;
  commissionRate?: number;
  durationMinutes: number;
  consumables: SalonServiceConsumable[];
}

export interface SalonCartItem {
  id: string; // unique cart entry key
  itemId: string;
  itemType: 'service' | 'product' | 'package';
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  mrp?: number;
  totalPrice: number;
  gstRate?: number;
  taxInclusive?: boolean;
  hsnSac?: string;
  staffId?: string;
  staffName?: string;
  commissionRate?: number;
  sessionsCount?: number;
  validityDays?: number;
  packageDescription?: string;
}

export interface SalonInvoiceSalonSnapshot {
  branchName?: string;
  address?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  upiVpa?: string;
}

export interface SalonInvoice {
  _id: string;
  tenantId: string;
  branchId?: string;
  invoiceId: string;
  clientId?: string;
  appointmentId?: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  clientGstin?: string;
  membershipTier?: SalonClient['membershipTier'];
  salonSnapshot?: SalonInvoiceSalonSnapshot;
  lineItems: SalonCartItem[];
  subtotal: number;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  discountAmount: number;
  couponCode?: string;
  giftCardCode?: string;
  giftCardAmount?: number;
  taxPercentage: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount?: number;
  totalAmount: number;
  paymentMethod: 'cash' | 'card' | 'upi' | 'wallet' | 'split' | 'online_link';
  splitDetails?: {
    cash?: number;
    card?: number;
    upi?: number;
    wallet?: number;
  };
  status: 'paid' | 'pending' | 'draft' | 'refunded';
  paidAt?: string;
  paymentLinkUrl?: string;
  paymentReference?: string;
  packagesProvisioned?: boolean;
  inventoryDeducted?: boolean;
  inventoryRestockedOnRefund?: boolean;
  notes?: string;
  whatsappReceiptSent?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type SalonExpenseCategory =
  | 'Rent & Lease'
  | 'Utilities & Electricity'
  | 'Salon Supplies & Products'
  | 'Staff Advance & Petty Cash'
  | 'Staff Payroll & Commissions'
  | 'Marketing & Ads'
  | 'Maintenance & Repairs'
  | 'Laundry & Towel Service'
  | 'Miscellaneous';

export interface SalonExpense {
  _id: string;
  tenantId: string;
  expenseId: string;
  title: string;
  category: SalonExpenseCategory;
  amount: number;
  paymentMethod: 'cash' | 'upi' | 'bank_transfer' | 'card' | 'petty_cash';
  paidTo?: string;
  invoiceRefNumber?: string;
  expenseDate: string;
  receiptUrl?: string;
  isRecurring?: boolean;
  recurrenceRule?: string;
  status: 'paid' | 'pending' | 'cancelled';
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonExpenseStats {
  totalExpenses: number;
  monthlyTotal: number;
  pendingExpenses: number;
  pendingCount: number;
  pettyCashSpent: number;
  totalCount: number;
  topCategory: string;
  topCategoryAmount: number;
  categoryBreakdown: { [category: string]: number };
}

export interface SalonWaitlistEntry {
  _id: string;
  tenantId: string;
  clientName: string;
  clientPhone: string;
  clientId?: string;
  membershipTier?: SalonClient['membershipTier'];
  serviceId?: string;
  serviceName: string;
  stylistId?: string;
  stylistName: string;
  requestedDate: string;
  preferredTime: string;
  notes?: string;
  status: 'Waiting' | 'Notified' | 'Booked' | 'Cancelled';
  notifiedAt?: string;
  notifiedMessage?: string;
  holdMinutes?: number;
  offerExpiresAt?: string;
  bookedAppointmentId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonWaitlistStats {
  total: number;
  waiting: number;
  notified: number;
  booked: number;
  cancelled: number;
  fillRate: number;
}

export interface SalonPackageTemplate {
  _id: string;
  tenantId: string;
  name: string;
  category: string;
  description: string;
  sessionsCount: number;
  validityDays: number;
  price: number;
  originalValue: number;
  savingsAmount: number;
  badgeText?: string;
  servicesIncluded: Array<{ serviceName: string; quantity: number }>;
  includedServices?: string[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonActiveClientPackage {
  clientId: string;
  clientName: string;
  clientPhone: string;
  membershipTier: string;
  packageId: string;
  templateId?: string;
  invoiceId?: string;
  packageName: string;
  totalSessions: number;
  remainingSessions: number;
  purchasedAt?: string;
  expiryDate?: string;
  isExpired?: boolean;
  isActive: boolean;
}

export interface SalonLoyaltySummary {
  totalClients: number;
  totalPointsOutstanding: number;
  totalWalletBalance: number;
  tierCounts: {
    Platinum: number;
    Gold: number;
    Silver: number;
    None: number;
  };
  activePackagesCount: number;
  totalPackagesEnrolled: number;
  templatesCount: number;
}

export type SalonCouponScope = 'all' | 'packages' | 'services' | 'retail';
export type SalonCouponLifecycleStatus = 'active' | 'scheduled' | 'expired' | 'exhausted' | 'inactive';

export interface SalonCouponRedemption {
  clientId?: string;
  clientPhone: string;
  clientName?: string;
  invoiceId?: string;
  discountAmount: number;
  redeemedAt: string;
}

export interface SalonCoupon {
  _id: string;
  tenantId: string;
  branchId?: string;
  code: string;
  title?: string;
  description?: string;
  type: 'fixed' | 'percentage';
  value: number;
  maxDiscountAmount: number;
  minSubtotal: number;
  applicableTo: SalonCouponScope;
  validFrom?: string;
  validUntil?: string;
  firstVisitOnly?: boolean;
  validDaysOfWeek?: number[];
  perUserLimit: number;
  totalMaxUses: number;
  usedCount: number;
  active: boolean;
  lifecycleStatus?: SalonCouponLifecycleStatus;
  redemptions?: SalonCouponRedemption[];
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonPolicy {
  // 1. POS & Anti-Theft
  defaultGstSlab: 0 | 5 | 12 | 18 | 28;
  taxInclusiveDefault: boolean;
  roleMaxDiscountPct: {
    cashier: number;
    manager: number;
  };
  requireVoidRefundReason: boolean;
  tipPromptEnabled: boolean;
  tipPresets: number[];
  tipPoolingMode: 'direct' | 'pooled' | 'none';
  roundOffCash: boolean;
  autoSendWhatsappReceipt: boolean;
  receiptLogoUrl: string;

  // 2. Commission & Payroll
  commissionBasis: 'gross' | 'net_ex_gst' | 'net_of_backbar';
  packageRedemptionCommissionRule: 'zero' | 'prorated' | 'full_menu';
  tieredSlabs: Array<{ minRevenue: number; rate: number }>;
  retailCommissionRate: number;
  epfEnabled: boolean;
  esicEnabled: boolean;
  ptEnabled: boolean;
  attendanceGraceMinutes: number;

  // 3. Booking & Safety
  selfBookMinLeadMinutes: number;
  selfBookMaxDaysAhead: number;
  allowMultiServiceCart: boolean;
  autoBufferMinutes: number;
  highTicketDepositThreshold: number;
  highTicketDepositPct: number;
  cancellationForfeitHours: number;
  requireConsentForChemical: boolean;

  // 4. CRM, Loyalty & Anti-Leak
  pointsEarnPer100Inr: number;
  pointsBurnValueInr: number;
  pointsExpiryDays: number;
  maxPointsRedeemPct: number;
  tierThresholds: {
    silver: number;
    gold: number;
    platinum: number;
  };
  tierAutoDiscounts: {
    silver: number;
    gold: number;
    platinum: number;
  };
  maskCustomerPhoneForNonAdmin: boolean;
  restrictCsvExportToAdmins: boolean;
  alertOwnerOnBulkUnmask: boolean;
  bulkUnmaskAlertThreshold: number;

  // 5. Inventory & Supply
  valuationMethod: 'FEFO' | 'FIFO' | 'WAC';
  expiryAlertDays: 30 | 60 | 90;
  backbarAutoDeductOn: 'complete_appointment' | 'invoice_settled';
  autoDraftPoOnLowStock: boolean;

  // 6. Upper Bar & Pipo
  whatsappQuietHours: {
    enabled: boolean;
    start: string;
    end: string;
    timezone: string;
  };
  notificationTemplateMap: {
    bookingConfirm: string;
    reminder24h: string;
    reminder2h: string;
    receipt: string;
    birthday: string;
    rebooking: string;
    waitlistSlot: string;
    paymentRecovery: string;
  };
  pipoConfirmLockHighRisk: boolean;
  pipoTonePreset: 'warm_luxury' | 'concise_desk' | 'formal_clinical';

  // 7. White-Label & Security
  customBookingDomain: string;
  brandAccentHex: string;
  sharedDeskIdleLockHours: number;
  cashRegisterIpAllowlist: string[];

  // 8. Staff WhatsApp Self-Service Bot (Salon OS Only)
  staffWhatsAppBot: SalonStaffWhatsAppBotConfig;
}

export interface SalonStaffWhatsAppBotConfig {
  enabled: boolean;
  suppressClientSlaAndAi: boolean;
  hideClientPhoneNumbers: boolean;
  triggers: {
    menu: boolean;
    today: boolean;
    next: boolean;
    tomorrow: boolean;
    week: boolean;
    floor: boolean;
    free: boolean;
    waitlist: boolean;
    commission: boolean;
    attendance: boolean;
    leave: boolean;
    rates: boolean;
    stock: boolean;
    eod: boolean;
    dues: boolean;
  };
}

export const DEFAULT_SALON_POLICY: SalonPolicy = {
  defaultGstSlab: 18,
  taxInclusiveDefault: false,
  roleMaxDiscountPct: {
    cashier: 10,
    manager: 30,
  },
  requireVoidRefundReason: false,
  tipPromptEnabled: true,
  tipPresets: [5, 10, 15],
  tipPoolingMode: 'direct',
  roundOffCash: true,
  autoSendWhatsappReceipt: true,
  receiptLogoUrl: '',
  commissionBasis: 'net_ex_gst',
  packageRedemptionCommissionRule: 'prorated',
  tieredSlabs: [],
  retailCommissionRate: 10,
  epfEnabled: true,
  esicEnabled: true,
  ptEnabled: true,
  attendanceGraceMinutes: 15,
  selfBookMinLeadMinutes: 120,
  selfBookMaxDaysAhead: 60,
  allowMultiServiceCart: true,
  autoBufferMinutes: 0,
  highTicketDepositThreshold: 3000,
  highTicketDepositPct: 25,
  cancellationForfeitHours: 24,
  requireConsentForChemical: false,
  pointsEarnPer100Inr: 1,
  pointsBurnValueInr: 1,
  pointsExpiryDays: 365,
  maxPointsRedeemPct: 50,
  tierThresholds: {
    silver: 5000,
    gold: 15000,
    platinum: 35000,
  },
  tierAutoDiscounts: {
    silver: 0,
    gold: 0,
    platinum: 0,
  },
  maskCustomerPhoneForNonAdmin: true,
  restrictCsvExportToAdmins: true,
  alertOwnerOnBulkUnmask: true,
  bulkUnmaskAlertThreshold: 5,
  valuationMethod: 'FEFO',
  expiryAlertDays: 30,
  backbarAutoDeductOn: 'complete_appointment',
  autoDraftPoOnLowStock: false,
  whatsappQuietHours: {
    enabled: false,
    start: '21:00',
    end: '09:00',
    timezone: 'Asia/Kolkata',
  },
  notificationTemplateMap: {
    bookingConfirm: 'salon_booking_confirmation',
    reminder24h: 'salon_reminder_24h',
    reminder2h: 'salon_appointment_reminder_2h',
    receipt: 'salon_invoice_receipt',
    birthday: 'salon_birthday_wish',
    rebooking: 'salon_rebooking_nudge',
    waitlistSlot: 'salon_waitlist_slot_open',
    paymentRecovery: 'salon_payment_recovery',
  },
  pipoConfirmLockHighRisk: true,
  pipoTonePreset: 'warm_luxury',
  customBookingDomain: '',
  brandAccentHex: '#25D366',
  sharedDeskIdleLockHours: 8,
  cashRegisterIpAllowlist: [],
  staffWhatsAppBot: {
    enabled: true,
    suppressClientSlaAndAi: true,
    hideClientPhoneNumbers: true,
    triggers: {
      menu: true,
      today: true,
      next: true,
      tomorrow: true,
      week: true,
      floor: true,
      free: true,
      waitlist: true,
      commission: true,
      attendance: true,
      leave: true,
      rates: true,
      stock: true,
      eod: true,
      dues: true,
    },
  },
};

export interface SalonCouponStats {
  total: number;
  active: number;
  scheduled: number;
  expired: number;
  exhausted: number;
  inactive: number;
  totalRedemptions: number;
}

export interface SalonReviewFeedback {
  id: string;
  clientName: string;
  clientPhone: string;
  stylistName: string;
  serviceName: string;
  rating: number; // 1-5
  feedbackText: string;
  date: string;
  status: 'intercepted_private' | 'resolved' | 'google_published';
  divertedFromGoogle: boolean;
}

export interface SalonFormField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'checkbox' | 'radio' | 'textarea' | 'boolean' | 'date';
  options?: string[];
  required: boolean;
  isAllergyTrigger?: boolean;
  helpText?: string;
}

export interface SalonFormTemplate {
  _id: string;
  tenantId?: string;
  title: string;
  category: 'Hair' | 'Chemical & Color' | 'Skin & Spa' | 'Nails & Lashes' | 'Body & Massage';
  description: string;
  estimatedMinutes: number;
  requiresPatchTest: boolean;
  requiredForServices: string[];
  fields: SalonFormField[];
  activeSubmissionsCount: number;
  isPopular?: boolean;
  publicToken?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonFormSubmission {
  _id: string;
  tenantId?: string;
  templateId: string;
  formTitle: string;
  category: 'Hair' | 'Chemical & Color' | 'Skin & Spa' | 'Nails & Lashes' | 'Body & Massage';
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  membershipTier?: SalonClient['membershipTier'];
  stylistName: string;
  status: 'signed' | 'pending' | 'flagged';
  submittedAt?: string;
  expiresAt?: string;
  hasAllergies: boolean;
  allergyDetails: string[];
  signatureData?: string;
  notes?: string;
  patchTestDate?: string;
  answers: Record<string, string | boolean>;
  publicToken?: string;
  ipAddress?: string;
  device?: string;
}

export interface SalonFormsStats {
  totalTemplates: number;
  totalSubmissions: number;
  signedToday: number;
  pendingSignature: number;
  flaggedAllergies: number;
}

export interface SalonClientGalleryItem {
  _id?: string;
  key: string;
  signedUrl: string | null;
  caption?: string;
  category: 'before' | 'after' | 'reference' | 'other';
  takenAt?: string | null;
  uploadedBy?: string;
}

export type SalonGiftCardStatus = 'active' | 'redeemed' | 'expired' | 'void';

export interface SalonGiftCardRedemption {
  invoiceId?: string;
  amount: number;
  redeemedAt: string;
  clientId?: string;
  clientPhone?: string;
  notes?: string;
}

export interface SalonGiftCard {
  _id: string;
  tenantId: string;
  branchId: string;
  code: string;
  initialBalance: number;
  remainingBalance: number;
  expiresAt?: string;
  status: SalonGiftCardStatus;
  effectiveStatus?: SalonGiftCardStatus;
  redeemable?: boolean;
  purchaserName?: string;
  purchaserPhone?: string;
  recipientName?: string;
  recipientPhone?: string;
  issuedBy?: string;
  paymentMethod?: 'cash' | 'upi' | 'card' | 'complimentary';
  redemptions: SalonGiftCardRedemption[];
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonInventoryTransferItemInput {
  productId: string;
  quantity: number;
}

export interface SalonInventoryTransferResult {
  productId: string;
  destinationProductId: string;
  productName: string;
  sku: string;
  transferredQty: number;
  sourceRemainingQty: number;
  destinationNewQty: number;
  totalCost: number;
  batchesCreated: number;
}

