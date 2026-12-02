import {
  SalonAttendanceStatus,
  SalonProduct,
  SalonStaff,
  SalonStaffCommissionRule,
  SalonStaffDocumentAttachment,
} from '@/types/salon';

export const STAFF_ROLE_OPTIONS = [
  'All',
  'Creative Director & Master Colorist',
  'Senior Stylist',
  'Senior Hair Stylist',
  'Senior Barber & Grooming Specialist',
  'Color & Balayage Specialist',
  'Color Technician',
  'Keratin & Smoothing Expert',
  'Lead Aesthetician & Skin Therapist',
  'Skin Aesthetician',
  'Holistic Spa Therapist',
  'Bridal Makeup Director',
  'Nail Artist & Lash Technician',
  'Nail Extension Specialist',
  'Salon Manager',
];

export const EMPLOYMENT_TYPES = ['Full-Time', 'Part-Time', 'Consultant'] as const;

export const WEEKDAY_OPTIONS = [
  'Wednesday',
  'Monday',
  'Tuesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

export const BLOOD_GROUP_OPTIONS = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-', 'A-', 'AB-'] as const;
export const GENDER_OPTIONS = ['Female', 'Male', 'Other'] as const;
export const MARITAL_STATUS_OPTIONS = ['Single', 'Married', 'Divorced', 'Widowed'] as const;

export const DOC_SLOT_DEFINITIONS: Array<{
  key: keyof NonNullable<SalonStaff['documents']>;
  label: string;
  hint: string;
  accept: string;
}> = [
  { key: 'aadhaarCard', label: 'Aadhaar Card', hint: 'Front & back KYC', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
  { key: 'panCard', label: 'PAN Card', hint: 'Tax & TDS identity', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
  { key: 'appointmentLetter', label: 'Appointment Letter', hint: 'Signed contract copy', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
  { key: 'policeVerification', label: 'Police Verification', hint: 'PCC clearance doc', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
  { key: 'certificates', label: 'Academy Certificates', hint: 'Cosmetology & license', accept: '.pdf,.jpg,.jpeg,.png,.webp' },
  { key: 'profilePhoto', label: 'Profile Photo', hint: 'Staff ID portrait', accept: '.jpg,.jpeg,.png,.webp' },
];

export interface StaffFormState {
  employeeCode: string;
  name: string;
  phone: string;
  email: string;
  role: string;
  chairNumber: string;
  employmentType: 'Full-Time' | 'Part-Time' | 'Consultant';
  joiningDate: string;
  shiftStart: string;
  shiftEnd: string;
  breakMinutesDefault: number;
  weeklyOffDay: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  specialties: string;
  // Personal & Statutory
  fatherOrSpouseName: string;
  dateOfBirth: string;
  gender: 'Female' | 'Male' | 'Other';
  bloodGroup: string;
  maritalStatus: 'Single' | 'Married' | 'Divorced' | 'Widowed';
  emergencyName: string;
  emergencyRelation: string;
  emergencyPhone: string;
  currentAddress: string;
  permanentAddress: string;
  // Payroll & Bank
  salaryBase: number;
  basicWage: number;
  hraAllowance: number;
  otherAllowance: number;
  commissionRate: string;
  commissionRules: SalonStaffCommissionRule[];
  professionalTax: number;
  tdsRate: number;
  epfEnabled: boolean;
  esicEnabled: boolean;
  earnedTotal: number;
  sickTotal: number;
  casualTotal: number;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  // KYC, Education & Experience
  aadhaarNumber: string;
  panNumber: string;
  highestDegree: string;
  passingYear: string;
  academyName: string;
  certifications: string;
  licenseNumber: string;
  totalYears: number;
  previousSalonName: string;
  lastRole: string;
  documents: NonNullable<SalonStaff['documents']>;
}

export function createDefaultStaffFormState(staffCount: number): StaffFormState {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return {
    employeeCode: `EMP-SLN-${String(101 + staffCount)}`,
    name: '',
    phone: '',
    email: '',
    role: 'Senior Stylist',
    chairNumber: `Station ${staffCount + 1}`,
    employmentType: 'Full-Time',
    joiningDate: todayIso,
    shiftStart: '09:30',
    shiftEnd: '19:30',
    breakMinutesDefault: 60,
    weeklyOffDay: 'Wednesday',
    specialties: 'Precision Cuts, Styling',
    fatherOrSpouseName: '',
    dateOfBirth: '1996-05-15',
    gender: 'Female',
    bloodGroup: 'O+',
    maritalStatus: 'Single',
    emergencyName: '',
    emergencyRelation: 'Parent',
    emergencyPhone: '',
    currentAddress: '',
    permanentAddress: '',
    salaryBase: 25000,
    basicWage: 12500,
    hraAllowance: 7500,
    otherAllowance: 5000,
    commissionRate: '',
    commissionRules: [],
    professionalTax: 200,
    tdsRate: 0,
    epfEnabled: false,
    esicEnabled: false,
    earnedTotal: 12,
    sickTotal: 6,
    casualTotal: 6,
    bankName: 'HDFC Bank',
    accountNumber: '',
    ifscCode: '',
    upiId: '',
    aadhaarNumber: '',
    panNumber: '',
    highestDegree: '',
    passingYear: '',
    academyName: '',
    certifications: '',
    licenseNumber: '',
    totalYears: 2,
    previousSalonName: '',
    lastRole: '',
    documents: {},
  };
}

export function mapStaffToFormState(st: SalonStaff): StaffFormState {
  const salaryBase = Number(st.salaryBase || 22000);
  const basicWage = st.salaryStructure?.basicWage ?? Math.round(salaryBase * 0.5);
  const hraAllowance = st.salaryStructure?.hraAllowance ?? Math.round(salaryBase * 0.3);
  const otherAllowance = Math.max(0, salaryBase - basicWage - hraAllowance);

  return {
    employeeCode: st.employeeCode || '',
    name: st.name || '',
    phone: st.phone || '',
    email: st.email || '',
    role: st.role || 'Senior Stylist',
    chairNumber: st.chairNumber || 'Station 1',
    employmentType: st.employmentType || 'Full-Time',
    joiningDate: st.joiningDate || (st.hireDate ? String(st.hireDate).slice(0, 10) : new Date().toISOString().slice(0, 10)),
    shiftStart: st.shiftHours?.start || '09:30',
    shiftEnd: st.shiftHours?.end || '19:30',
    breakMinutesDefault: st.breakMinutesDefault ?? 60,
    weeklyOffDay: st.weeklyOffDay || 'Wednesday',
    specialties: (st.specialties || []).join(', '),
    fatherOrSpouseName: st.fatherOrSpouseName || '',
    dateOfBirth: st.dateOfBirth || '',
    gender: st.gender || 'Female',
    bloodGroup: st.bloodGroup || 'O+',
    maritalStatus: st.maritalStatus || 'Single',
    emergencyName: st.emergencyContact?.name || '',
    emergencyRelation: st.emergencyContact?.relation || 'Parent',
    emergencyPhone: st.emergencyContact?.phone || '',
    currentAddress: st.currentAddress || '',
    permanentAddress: st.permanentAddress || '',
    salaryBase,
    basicWage,
    hraAllowance,
    otherAllowance,
    commissionRate:
      st.commissionRate !== undefined && st.commissionRate !== null
        ? String(st.commissionRate)
        : '',
    commissionRules: Array.isArray(st.commissionRules) ? [...st.commissionRules] : [],
    professionalTax: st.salaryStructure?.professionalTax ?? (salaryBase >= 15000 ? 200 : 0),
    tdsRate: st.salaryStructure?.tdsRate ?? 0,
    epfEnabled: st.salaryStructure?.epfEnabled ?? true,
    esicEnabled: st.salaryStructure?.esicEnabled ?? false,
    earnedTotal: st.leaveLedger?.earnedTotal ?? 15,
    sickTotal: st.leaveLedger?.sickTotal ?? 12,
    casualTotal: st.leaveLedger?.casualTotal ?? 12,
    bankName: st.bankDetails?.bankName || '',
    accountNumber: st.bankDetails?.accountNumber || '',
    ifscCode: st.bankDetails?.ifscCode || '',
    upiId: st.bankDetails?.upiId || '',
    aadhaarNumber: st.aadhaarNumber || '',
    panNumber: st.panNumber || '',
    highestDegree: st.education?.highestDegree || '',
    passingYear: st.education?.passingYear || '',
    academyName: st.education?.academyName || '',
    certifications: st.education?.certifications || '',
    licenseNumber: st.education?.licenseNumber || '',
    totalYears: st.experience?.totalYears ?? 2,
    previousSalonName: st.experience?.previousSalonName || '',
    lastRole: st.experience?.lastRole || '',
    documents: { ...(st.documents || {}) },
  };
}

export function calculateAgeFromDob(dobIso?: string): number | null {
  if (!dobIso || !/^\d{4}-\d{2}-\d{2}$/.test(dobIso)) return null;
  const [y, m, d] = dobIso.split('-').map(Number);
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age >= 14 && age <= 95 ? age : null;
}

export function isStaffKycVerified(st: SalonStaff): boolean {
  const hasAadhaar = Boolean(st.aadhaarNumber && st.aadhaarNumber.replace(/\s+/g, '').length >= 12);
  const hasPan = Boolean(st.panNumber && /^[A-Z0-9]{10}$/i.test(st.panNumber.trim()));
  return hasAadhaar && hasPan;
}

export function computeNetShiftHours(startHHMM = '09:30', endHHMM = '19:30', breakMins = 60): number {
  const sm = startHHMM.match(/^(\d{1,2}):(\d{2})$/);
  const em = endHHMM.match(/^(\d{1,2}):(\d{2})$/);
  if (!sm || !em) return 9.0;
  const s = Number(sm[1]) * 60 + Number(sm[2]);
  const e = Number(em[1]) * 60 + Number(em[2]);
  if (e <= s) return 9.0;
  return Math.max(0.5, Math.round(((e - s - breakMins) / 60) * 10) / 10);
}

export function getFloorStatusDisplay(status: SalonStaff['status']): {
  label: string;
  badgeClass: string;
  shimmer?: boolean;
} {
  switch (status) {
    case 'in_chair':
      return {
        label: 'On Chair',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-amber-300/90 dark:border-white/[0.1]',
        shimmer: true,
      };
    case 'available':
      return {
        label: 'Available',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]',
      };
    case 'break':
      return {
        label: 'Break',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]',
      };
    case 'off_duty':
    default:
      return {
        label: 'Off Duty',
        badgeClass: 'bg-slate-100 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-slate-200 dark:border-white/[0.09]',
      };
  }
}

export function getAttendanceStatusDisplay(status: SalonAttendanceStatus, leaveType?: string): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case 'Present':
      return {
        label: 'Present',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.05] dark:text-zinc-200 dark:border-white/[0.1]',
      };
    case 'Late':
      return {
        label: 'Late',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-white/[0.05] dark:text-amber-300/85 dark:border-white/[0.1]',
      };
    case 'Half_Day':
      return {
        label: 'Half Day',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]',
      };
    case 'Weekly_Off':
      return {
        label: 'Weekly Off',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.04] dark:text-zinc-400 dark:border-white/[0.09]',
      };
    case 'On_Leave':
      return {
        label: leaveType ? `On Leave (${leaveType})` : 'On Leave',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/[0.1]',
      };
    case 'Absent':
    default:
      return {
        label: 'Absent',
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-white/[0.05] dark:text-rose-300/85 dark:border-white/[0.1]',
      };
  }
}

export function getStaffAvatarBg(avatarColor?: string): string {
  switch (avatarColor) {
    case 'rose':
      return 'bg-rose-500 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'indigo':
      return 'bg-indigo-500 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'blue':
      return 'bg-blue-600 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'violet':
      return 'bg-violet-600 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'pink':
      return 'bg-pink-500 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'cyan':
      return 'bg-cyan-600 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'amber':
      return 'bg-amber-500 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'emerald':
      return 'bg-emerald-600 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'purple':
      return 'bg-purple-600 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
    case 'teal':
    default:
      return 'bg-teal-600 dark:bg-white/[0.08] dark:border dark:border-white/[0.12]';
  }
}

export function readFileAsAttachment(file: File): Promise<SalonStaffDocumentAttachment> {
  return new Promise((resolve, reject) => {
    if (file.size > 1_500_000) {
      reject(new Error('File size must be 1.5 MB or smaller'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      resolve({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
        dataUrl: typeof reader.result === 'string' ? reader.result : undefined,
        verified: true,
      });
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

export function formatIsoToDisplay(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso || '-';
  const clean = iso.slice(0, 10);
  const [y, m, d] = clean.split('-');
  return `${d}-${m}-${y}`;
}

/**
 * Resolves a staff member's non-stacking service commission percentage:
 * Specific Service rule > Category rule > Optional All Services rate (0% if unset).
 */
export function resolveStaffServiceCommissionRate(
  staff:
    | {
        commissionRate?: number | null;
        commissionRules?: SalonStaffCommissionRule[] | null;
      }
    | null
    | undefined,
  serviceRef: {
    itemId?: string;
    itemName?: string;
    category?: string;
  }
): number {
  if (!staff) return 0;
  const rules = Array.isArray(staff.commissionRules) ? staff.commissionRules : [];
  const itemIdStr = serviceRef.itemId ? String(serviceRef.itemId).trim() : '';
  const itemNameNorm = (serviceRef.itemName || '').trim().toLowerCase();
  const categoryNorm = (serviceRef.category || '').trim().toLowerCase();

  const serviceMatch = rules.find(
    (r) =>
      r.targetType === 'service' &&
      ((itemIdStr && r.targetId && String(r.targetId).trim() === itemIdStr) ||
        (itemNameNorm && (r.targetName || '').trim().toLowerCase() === itemNameNorm))
  );
  if (serviceMatch) {
    return Math.min(100, Math.max(0, Number(serviceMatch.rate) || 0));
  }

  if (categoryNorm) {
    const categoryMatch = rules.find(
      (r) =>
        r.targetType === 'category' &&
        (r.targetName || '').trim().toLowerCase() === categoryNorm
    );
    if (categoryMatch) {
      return Math.min(100, Math.max(0, Number(categoryMatch.rate) || 0));
    }
  }

  if (staff.commissionRate !== undefined && staff.commissionRate !== null) {
    const base = Number(staff.commissionRate);
    return Number.isFinite(base) ? Math.min(100, Math.max(0, base)) : 0;
  }
  return 0;
}

/**
 * Resolves salon-wide retail commission fixed on an inventory product.
 */
export function resolveProductRetailCommissionRate(
  product?: Pick<SalonProduct, 'category' | 'commissionRate'> | null
): number {
  if (!product || product.category === 'Professional_Supply') return 0;
  if (product.commissionRate === undefined || product.commissionRate === null) return 0;
  const r = Number(product.commissionRate);
  return Number.isFinite(r) ? Math.min(100, Math.max(0, r)) : 0;
}

export function formatStaffCommissionSummary(staff: {
  commissionRate?: number | null;
  commissionRules?: SalonStaffCommissionRule[] | null;
}): string {
  const hasBase = staff.commissionRate !== undefined && staff.commissionRate !== null;
  const baseVal = hasBase ? Number(staff.commissionRate) : null;
  const ruleCount = Array.isArray(staff.commissionRules) ? staff.commissionRules.length : 0;

  if (baseVal === null && ruleCount === 0) return 'No Comm (0%)';
  if (baseVal !== null && ruleCount === 0) return `${baseVal}% All Services`;
  if (baseVal !== null && ruleCount > 0) {
    return `${baseVal}% Base + ${ruleCount} Override${ruleCount > 1 ? 's' : ''}`;
  }
  return `${ruleCount} Service Rule${ruleCount > 1 ? 's' : ''}`;
}
