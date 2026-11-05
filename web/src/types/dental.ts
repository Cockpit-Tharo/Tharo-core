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
  status: 'submitted' | 'approved' | 'settled' | 'rejected';
  claimReferenceNumber?: string;
  settledAt?: string | Date;
  notes?: string;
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
  insuranceClaim?: DentalInsuranceClaim;
  notes?: string;
}

export interface DoctorActivity {
  id: string;
  name: string;
  specialization: string;
  chairId: string;
  status: 'available' | 'in_chair' | 'unavailable';
  activePatient?: {
    name: string;
    reason: string;
    chairId: string;
    startTime: string | Date;
  } | null;
  nextPatient?: {
    name: string;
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
  id: string;
  patientName: string;
  toothNumbers: number[];
  itemType: 'Zirconia Crown' | 'PFM Crown' | 'Implant Abutment' | 'Clear Aligner Set' | 'Complete Denture';
  shade: 'A1' | 'A2' | 'A3' | 'A3.5' | 'B1' | 'B2' | 'Bleach';
  labName: string;
  cost: number;
  sentDate: string;
  expectedDate: string;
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

export interface DentalVendor {
  id: string;
  name: string;
  category: 'dental_lab' | 'dental_materials' | 'pharma' | 'equipment';
  contactPerson: string;
  phone: string;
  city: string;
  outstandingPayables: number;
  rating: number;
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
