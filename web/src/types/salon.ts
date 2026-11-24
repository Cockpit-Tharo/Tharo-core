export type SalonSubTab =
  | 'dashboard'
  | 'services'
  | 'schedule'
  | 'clients'
  | 'staff'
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

export interface SalonAppointment {
  _id: string;
  tenantId: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  stylistId: string;
  stylistName: string;
  chairNumber: string;
  scheduledTime: string | Date;
  durationMinutes: number;
  price: number;
  status: 'pending' | 'booked' | 'confirmed' | 'checked_in' | 'in_chair' | 'completed' | 'cancelled' | 'no_show';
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
}

export interface SalonClient {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  gender?: 'female' | 'male' | 'other';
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

export interface SalonStaff {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  role: string;
  chairNumber: string;
  specialties: string[];
  commissionRate: number;
  salaryBase: number;
  status: 'available' | 'in_chair' | 'break' | 'off_duty';
  isActive: boolean;
  rating?: number;
  avatarColor?: string;
  shiftHours?: {
    start: string;
    end: string;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonAttendance {
  _id: string;
  tenantId: string;
  staffId: string;
  staffName: string;
  staffRole?: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: 'Present' | 'Absent' | 'Late' | 'Half_Day' | 'On_Leave';
  notes?: string;
  workingHours?: number;
  createdAt?: string;
  updatedAt?: string;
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

export interface SalonStockMovement {
  date: string;
  type: 'restock' | 'deduct' | 'audit' | 'pos_sale';
  delta: number;
  previousStock: number;
  newStock: number;
  reason: string;
  notes?: string;
}

export interface SalonProduct {
  _id: string;
  tenantId: string;
  name: string;
  sku: string;
  barcode?: string;
  category: 'Retail' | 'Professional_Supply';
  subCategory?: string;
  brand?: string;
  volume?: string;
  supplierName?: string;
  stockLevel: number;
  lowStockThreshold: number;
  price: number;
  costPrice: number;
  commissionRate?: number;
  description?: string;
  autoRestockEnabled?: boolean;
  autoRestockQuantity?: number;
  autoRestockDate?: string | null;
  autoRestockInterval?: 'none' | 'weekly' | 'biweekly' | 'monthly';
  stockHistory?: SalonStockMovement[];
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface SalonInventorySettings {
  tenantId: string;
  retailLabel: string;
  backbarLabel: string;
  customCategories: string[];
  updatedAt?: string;
}

export interface SalonCartItem {
  id: string; // unique cart entry key
  itemId: string;
  itemType: 'service' | 'product';
  name: string;
  category: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  staffId?: string;
  staffName?: string;
  commissionRate?: number;
}

export interface SalonInvoice {
  _id: string;
  tenantId: string;
  invoiceId: string;
  clientId?: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  lineItems: SalonCartItem[];
  subtotal: number;
  discountType?: 'percentage' | 'fixed';
  discountValue?: number;
  discountAmount: number;
  couponCode?: string;
  taxPercentage: number;
  cgstAmount: number;
  sgstAmount: number;
  totalAmount: number;
  paymentMethod: 'cash' | 'card' | 'upi' | 'wallet' | 'split';
  splitDetails?: {
    cash?: number;
    card?: number;
    upi?: number;
    wallet?: number;
  };
  status: 'paid' | 'pending' | 'draft' | 'refunded';
  paidAt?: string;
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
  packageName: string;
  totalSessions: number;
  remainingSessions: number;
  purchasedAt?: string;
  expiryDate?: string;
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
  type: 'text' | 'select' | 'checkbox' | 'radio' | 'textarea' | 'boolean';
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
  stylistName: string;
  status: 'signed' | 'pending' | 'flagged';
  submittedAt?: string;
  expiresAt?: string;
  hasAllergies: boolean;
  allergyDetails: string[];
  signatureData?: string;
  notes?: string;
  patchTestDate?: string;
  answers: Record<string, any>;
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





