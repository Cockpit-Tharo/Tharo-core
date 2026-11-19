export type DentalAppointmentStatus = 
  | 'requested'
  | 'pending' 
  | 'confirmed'
  | 'booked'
  | 'checked_in' 
  | 'in_process' 
  | 'completed' 
  | 'cancelled' 
  | 'no_show';

export interface DentalAppointment {
  _id: string;
  tenantId: string;
  branchId: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number;
  patientGender?: 'male' | 'female' | 'other';
  doctorId: string;
  doctorName: string;
  chairId: string;
  scheduledTime: string | Date;
  durationMinutes: number;
  reasonForVisit: string;
  toothNumbers?: number[];
  status: DentalAppointmentStatus;
  preferredSlot?: 'morning' | 'afternoon' | 'evening';
  slotAssigned?: boolean;
  source?: 'whatsapp' | 'external' | 'website' | 'phone' | 'walkin';
  checkInTime?: string | Date;
  chairStartTime?: string | Date;
  chairEndTime?: string | Date;
  whatsappReminderSent?: boolean;
  invoiceId?: string;
  consumablesDeducted?: boolean;
  notes?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export type ToothSurfaceState = 
  | 'sound' 
  | 'caries' 
  | 'restoration_composite' 
  | 'restoration_amalgam' 
  | 'fracture';

export type ToothClinicalCondition = 
  | 'healthy' 
  | 'caries' 
  | 'rct_active' 
  | 'rct_done' 
  | 'crown' 
  | 'bridge_abutment' 
  | 'implant' 
  | 'missing' 
  | 'impacted';

export interface DentalToothRecord {
  _id?: string;
  tenantId: string;
  customerId: string;
  toothNumber: number; // FDI 11-48, 51-85
  surfaces: {
    mesial: ToothSurfaceState;
    distal: ToothSurfaceState;
    occlusal: ToothSurfaceState;
    buccal: ToothSurfaceState;
    lingual: ToothSurfaceState;
  };
  condition: ToothClinicalCondition;
  notes?: string;
  updatedByDoctorId?: string;
  updatedAt?: string | Date;
}

export interface DentalInvoiceLineItem {
  procedureCode: string;
  description: string;
  toothNumbers?: number[];
  unitPrice: number;
  discount: number;
  labCost: number;
  netAmount: number;
  inventoryItemId?: string;
  quantity?: number;
}

export interface DentalPaymentRecord {
  amount: number;
  mode: 'upi' | 'cash' | 'card' | 'insurance' | 'emi';
  transactionRef?: string;
  paidAt: string | Date;
}

export interface DentalInsuranceClaim {
  tpaName: string;
  policyNumber: string;
  claimAmount: number;
  patientCoPay: number;
  status: 'submitted' | 'pre_authorized' | 'approved' | 'settled' | 'rejected';
  claimReferenceNumber?: string;
  preAuthCode?: string;
  approvedAmount?: number;
  settledAmount?: number;
  rejectionReason?: string;
  settledAt?: string | Date;
  notes?: string;
}

export interface DentalInvoiceInstallment {
  _id?: string;
  title: string;
  amount: number;
  dueDate: string | Date;
  status: 'pending' | 'paid' | 'overdue';
  paymentLinkId?: string;
  paymentLinkUrl?: string;
  paidAt?: string | Date;
  transactionRef?: string;
  remindedAt?: string | Date;
}

export interface DentalInvoice {
  _id: string;
  tenantId: string;
  branchId: string;
  invoiceNumber: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  date: string | Date;
  lineItems: DentalInvoiceLineItem[];
  totalAmount: number;
  discountTotal: number;
  grandTotal: number;
  payments: DentalPaymentRecord[];
  paidAmount: number;
  pendingDue: number;
  status: 'paid' | 'partial' | 'pending';
  installments?: DentalInvoiceInstallment[];
  paymentLinkId?: string;
  paymentLinkUrl?: string;
  appointmentId?: string;
  treatmentPlanId?: string;
  treatmentPlanItemIds?: string[];
  insuranceClaim?: DentalInsuranceClaim;
  notes?: string;
}

export interface DoctorActivity {
  id: string;
  name: string;
  specialization: string;
  chairId: string;
  status: 'available' | 'in_chair' | 'unavailable';
  dutyStatus?: 'online' | 'inclinic' | 'away' | 'offline';
  activePatient?: {
    customerId?: string;
    name: string;
    patientPhone?: string;
    reason: string;
    chairId: string;
    startTime: string | Date;
  } | null;
  nextPatient?: {
    customerId?: string;
    name: string;
    patientPhone?: string;
    reason?: string;
    time: string | Date;
  } | null;
  completedToday: number;
}

export interface DentalBranch {
  id: string;
  branchId?: string;
  name: string;
  code?: string;
  type?: 'Flagship' | 'Satellite' | 'Specialist' | 'Express';
  address: string;
  addressLine2?: string;
  city?: string;
  district?: string;
  state?: string;
  pincode?: string;
  country?: string;
  phone?: string;
  alternatePhone?: string;
  email?: string;
  branchManager?: string;
  chairsCount: number;
  stationsCount?: number;
  unitsCount?: number;
  workingHours?: string;
  weeklyHolidays?: string;
  emergencyContact?: string;
  // Legal & Tax Details
  legalEntityName?: string;
  gstin?: string;
  pan?: string;
  clinicRegNumber?: string;
  stateLicenceNumber?: string;
  taxState?: string;
  documents?: Array<{ name: string; url: string; type: string; uploadedAt?: string }>;
  assignedDoctors?: string[];
  assignedEmployees?: string[];
  upiVpa?: string;
  tagline?: string;
  logo?: string;
  icon?: string;
  emoji?: string;
  isPrimary: boolean;
  isActive?: boolean;
}

export type StaffStatus = 'Active' | 'Pending Invitation' | 'Pending Invite' | 'Suspended' | 'Deactivated';

export interface DentalStaff {
  id: string;
  staffId: string;
  name: string;
  email: string;
  mobile?: string;
  employeeId?: string;
  roleId: string;
  roleName: string;
  branchId: string;
  branchName: string;
  designation?: string;
  accountStatus: StaffStatus;
  invitationStatus?: 'Pending' | 'Accepted' | 'Expired';
  inviteToken?: string;
  avatarUrl?: string;
  accountAccess: boolean;
  permissions?: Record<string, Record<string, boolean>>;
  additionalPrivileges?: string[];
  dutyStatus?: 'online' | 'inclinic' | 'away' | 'offline';
  lastActive?: string;
}

export interface DentalRole {
  id: string;
  roleId: string;
  name: string;
  description: string;
  roleScope: 'Organisation' | 'Branch' | 'Custom';
  branchScope: string;
  assignedCount: number;
  permissions: Record<string, Record<string, boolean>>;
  additionalPrivileges: string[];
  isSystemDefault: boolean;
  isActive: boolean;
}

export interface DentalLabOrder {
  _id?: string;
  id: string;
  branchId?: string;
  customerId?: string;
  patientName: string;
  patientPhone?: string;
  toothNumbers: number[];
  itemType: 'Zirconia Crown' | 'PFM Crown' | 'Implant Abutment' | 'Clear Aligner Set' | 'Complete Denture' | string;
  shade: 'A1' | 'A2' | 'A3' | 'A3.5' | 'B1' | 'B2' | 'Bleach' | string;
  labName: string;
  cost: number;
  sentDate: string;
  expectedDate: string;
  receivedAt?: string | Date;
  notes?: string;
  status: 'sent_to_lab' | 'in_fabrication' | 'received_at_clinic' | 'cemented_fitted';
}

export interface DentalPrescriptionItem {
  medicineName: string;
  genericComposition?: string;
  dosage: string; // e.g. "1-0-1 (After Meals)"
  duration: string; // e.g. "5 Days"
  instructions?: string; // e.g. "Take with full glass of water, do not skip dose"
}

export interface DentalPrescription {
  _id?: string;
  tenantId?: string;
  branchId?: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  patientAge?: number;
  patientGender?: 'male' | 'female' | 'other';
  doctorId: string;
  doctorName: string;
  doctorRegNo: string;
  diagnosis: string;
  clinicalFindings?: string;
  items: DentalPrescriptionItem[];
  allergiesNoted: string[];
  date: string | Date;
  createdAt?: string | Date;
}

export interface DentalPatientEMR {
  _id: string;
  customerId: string;
  name: string;
  phone: string;
  age?: number;
  gender?: 'male' | 'female' | 'other';
  medicalAlerts: string[];
  lastVisitDate?: string;
  totalVisits: number;
  totalBilled: number;
  pendingDue: number;
  activeTreatmentsCount: number;
  teethSummary: string;
}

export interface DentalVendorPayment {
  amount: number;
  mode: string;
  reference?: string;
  paidAt: string | Date;
  notes?: string;
}

export interface DentalVendor {
  _id?: string;
  id: string;
  name: string;
  category: 'dental_lab' | 'dental_materials' | 'pharma' | 'equipment';
  contactPerson: string;
  phone: string;
  city: string;
  outstandingPayables: number;
  rating: number;
  turnaroundDays?: number;
  specialties?: string[];
  payments?: DentalVendorPayment[];
}

export interface DentalServiceConsumable {
  inventoryItemId: string;
  itemName: string;
  quantityPerProcedure: number;
}

export interface DentalService {
  _id: string;
  tenantId?: string;
  name: string;
  category: string;
  code?: string;
  description?: string;
  durationMinutes: number;
  price: number;
  costPrice?: number;
  commissionRate?: number;
  consumablesUsed?: DentalServiceConsumable[];
  isActive: boolean;
  isPopular?: boolean;
  createdAt?: string | Date;
}

export interface DentalAttendanceRecord {
  _id: string;
  tenantId?: string;
  branchId?: string;
  staffId: string;
  staffName: string;
  role: string;
  date: string;
  checkInTime?: string;
  checkOutTime?: string;
  totalHours?: number;
  status: 'present' | 'late' | 'half_day' | 'absent' | 'on_leave';
  notes?: string;
}

export interface DentalPayrollRecord {
  _id: string;
  tenantId?: string;
  staffId: string;
  staffName: string;
  role: string;
  month: string;
  baseSalary: number;
  procedureCommissions: number;
  bonus: number;
  deductions: number;
  netPayout: number;
  status: 'draft' | 'pending_approval' | 'paid';
  payoutDate?: string;
  paymentMode?: 'upi' | 'bank_transfer' | 'cash' | 'cheque';
  transactionRef?: string;
}

export interface DentalInventoryItem {
  _id: string;
  tenantId?: string;
  branchId?: string;
  name: string;
  category: 'restorative' | 'endodontic' | 'surgical' | 'hygiene' | 'impression' | 'orthodontic' | 'anesthetic' | 'ppe_disposable';
  sku?: string;
  currentStock: number;
  minAlertThreshold: number;
  unit: string;
  costPerUnit: number;
  isSellable?: boolean;
  sellingPrice?: number;
  supplierName?: string;
  batchNumber?: string;
  expiryDate?: string;
  location?: string;
  lastRestockedAt?: string;
}

export interface DentalExpenseRecord {
  _id: string;
  tenantId?: string;
  branchId?: string;
  title: string;
  category: 'lab_bills' | 'materials_stock' | 'equipment_maintenance' | 'rent_utilities' | 'staff_refreshments' | 'marketing' | 'other';
  amount: number;
  vendorName?: string;
  date: string;
  paymentMode: 'upi' | 'bank_transfer' | 'cash' | 'card';
  invoiceRef?: string;
  receiptUrl?: string;
  isRecurring?: boolean;
  notes?: string;
}

export interface DentalConsentForm {
  _id: string;
  tenantId?: string;
  patientId?: string;
  patientName: string;
  patientPhone: string;
  formType: 'rct_consent' | 'surgical_extraction' | 'implant_consent' | 'ortho_agreement' | 'general_intake' | 'post_op_care';
  title: string;
  doctorName: string;
  content: string;
  status: 'pending_signature' | 'signed' | 'declined';
  signedAt?: string;
  signatureDataUrl?: string;
  dispatchedViaWhatsApp?: boolean;
  createdAt: string;
}

export type DentalTreatmentPhaseStatus = 'proposed' | 'approved' | 'in_progress' | 'completed';

export interface DentalTreatmentPlanItem {
  _id?: string;
  id?: string;
  toothNumber?: number;
  toothNumbers?: number[];
  surfaces?: string[];
  serviceId?: string;
  procedureCode?: string;
  description: string;
  unitPrice: number;
  discount: number;
  phaseStatus: DentalTreatmentPhaseStatus;
  invoiceId?: string;
}

export interface DentalTreatmentPlan {
  _id: string;
  tenantId?: string;
  branchId: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  doctorId: string;
  doctorName: string;
  items: DentalTreatmentPlanItem[];
  status: DentalTreatmentPhaseStatus;
  totalEstimate: number;
  notes?: string;
  linkedInvoiceId?: string;
  linkedInvoiceNumber?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export type DentalClinicalMediaCategory = 'iopa' | 'opg' | 'cbct' | 'intraoral' | 'document';

export interface DentalClinicalMedia {
  _id: string;
  tenantId?: string;
  branchId: string;
  customerId: string;
  patientName: string;
  toothNumbers: number[];
  toothNumber?: number;
  category: DentalClinicalMediaCategory;
  url: string;
  fileUrl?: string;
  mimeType: string;
  caption?: string;
  title?: string;
  source: 'upload' | 'whatsapp';
  capturedAt: string | Date;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export type DentalStockTransferStatus = 'requested' | 'in_transit' | 'received' | 'cancelled';

export interface DentalStockTransferItem {
  inventoryItemId: string;
  itemName: string;
  sku?: string;
  batchNumber?: string;
  quantity: number;
  unit?: string;
}

export interface DentalStockTransfer {
  _id: string;
  tenantId?: string;
  fromBranchId: string;
  toBranchId: string;
  items: DentalStockTransferItem[];
  status: DentalStockTransferStatus;
  requestedBy?: string;
  dispatchedAt?: string | Date;
  receivedAt?: string | Date;
  notes?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface DentalSterilizationCycle {
  _id: string;
  tenantId?: string;
  branchId: string;
  cycleNumber: string;
  autoclaveUnit: string;
  cassetteIds: string[];
  temperatureCelsius: number;
  pressurePsi: number;
  durationMinutes: number;
  chemicalIndicatorResult: 'pass' | 'fail';
  sporeTestResult: 'pass' | 'fail' | 'pending';
  operatorStaffId?: string;
  operatorName: string;
  signedOffAt: string | Date;
  notes?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface DentalClinicRecall {
  _id?: string;
  customerId: string;
  patientName: string;
  patientPhone: string;
  branchId?: string;
  lastVisitDate?: string | Date;
  lastProcedure?: string;
  doctorName?: string;
  daysSinceLastVisit?: number;
  recallStatus?: 'due' | 'messaged';
  dueDate?: string | Date;
  monthsSinceLastVisit?: number;
  daysOverdue?: number;
  recommendedProcedure?: string;
  status?: 'due' | 'contacted' | 'scheduled' | 'completed';
  lastReminderSentAt?: string | Date;
}

export type DentalChairType = 'general' | 'surgical' | 'hygiene' | 'pediatric' | 'ortho';
export type DentalChairStatus = 'active' | 'maintenance' | 'inactive';

export interface DentalChair {
  _id: string;
  tenantId?: string;
  branchId: string;
  chairId: string;
  name: string;
  operatoryNumber: number;
  chairType: DentalChairType;
  status: DentalChairStatus;
  assignedDoctorId?: string;
  assignedDoctorName?: string;
  notes?: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export type DentalHolidayType = 'clinic_holiday' | 'doctor_leave' | 'emergency_closure';

export interface DentalHoliday {
  _id: string;
  tenantId?: string;
  branchId: string;
  date: string;
  name: string;
  type: DentalHolidayType;
  doctorId?: string;
  doctorName?: string;
  isRecurringAnnual?: boolean;
  notes?: string;
  createdAt?: string | Date;
}

export type DentalAuditAction =
  | 'INVOICE_EDIT'
  | 'DISCOUNT_OVERRIDE'
  | 'REFUND_ISSUED'
  | 'PATIENT_DELETED'
  | 'STOCK_ADJUSTMENT'
  | 'PRICE_MODIFIED'
  | 'CHAIR_MAINTENANCE'
  | 'HOLIDAY_ADDED'
  | 'BULK_IMPORT';

export interface DentalAuditLog {
  _id: string;
  tenantId?: string;
  branchId: string;
  action: DentalAuditAction;
  entityType: 'invoice' | 'patient' | 'service' | 'inventory' | 'chair' | 'holiday';
  entityId: string;
  entityLabel?: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  diff?: {
    before?: unknown;
    after?: unknown;
  };
  ipAddress?: string;
  timestamp: string | Date;
}

export interface PosPrefillItem {
  procedureCode: string;
  procedureName: string;
  toothNumbers?: number[];
  unitPrice: number;
  discount?: number;
  labCost?: number;
  inventoryItemId?: string;
  quantity?: number;
}

export interface PosPrefillPayload {
  customerId?: string;
  patientName?: string;
  patientPhone?: string;
  doctorId?: string;
  doctorName?: string;
  appointmentId?: string;
  treatmentPlanId?: string;
  treatmentPlanItemIds?: string[];
  existingInvoiceId?: string;
  notes?: string;
  items?: PosPrefillItem[];
}

