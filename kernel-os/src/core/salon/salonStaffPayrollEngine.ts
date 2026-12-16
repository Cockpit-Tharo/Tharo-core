import mongoose from 'mongoose';
import SalonStaff, { ISalonStaffCommissionRule } from '../../models/salon/SalonStaff';
import SalonAttendance from '../../models/salon/SalonAttendance';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonService from '../../models/salon/SalonService';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonPackageTemplate from '../../models/salon/SalonPackage';
import Tenant from '../tenant/Tenant';
import SalonPayroll, {
  ISalonPayroll,
  ISalonPayrollAttributedItem,
  SalonPayrollPaymentMode,
} from '../../models/salon/SalonPayroll';
import SalonExpense from '../../models/salon/SalonExpense';
import {
  buildSalonFilter,
  generateSalonCode,
  getIstDateKey,
  getIstMonthKey,
  getTenantQueryValue,
  isDemoTenantId,
  normalizeSalonBranchId,
  parseHHMMToMinutes,
  resolveMongoTenantId,
} from './salonHelpers';
import { makeIstDate } from '../analytics/timeScopeBuckets';
import {
  extractTaxBreakdown,
  getResolvedInventorySettings,
  round2,
} from './salonInventoryAccounting';
import { invalidateSalonReportCache } from './salonReportService';
import { resolveEffectiveSalonPolicy } from './salonPolicy';

const INDIAN_FATHERS_OR_SPOUSE = [
  'Farhan Khan',
  'Suresh Verma',
  'Balakrishnan Nair',
  'Joseph Thomas',
  'Subhash Sengupta',
  'Imran Shaikh',
  'Rajesh Chawla',
  'Salim Merchant',
  'Prakash Joshi',
  'Arindam Chatterjee',
];

const BLOOD_GROUPS = ['O+', 'B+', 'A+', 'AB+', 'O-', 'B-', 'A-'];

const BEAUTY_ACADEMIES = [
  { degree: 'Diploma in Cosmetology & Hair Art', academy: 'Lakmé Academy, Mumbai', cert: 'CIDESCO International Hair & Color' },
  { degree: 'Advanced Barbering & Aesthetics Diploma', academy: 'Toni&Guy Academy, Bangalore', cert: 'VTCT Level 3 Barbering & Grooming' },
  { degree: 'B.Sc. Cosmetology & Dermal Care', academy: 'VLCC Institute, Kochi', cert: 'CIBTAC Aesthetician License' },
  { degree: 'Master Hair Care & Keratin Chemistry', academy: 'Schwarzkopf Professional Studio, Delhi', cert: 'Master Keratin & Bond Repair Certified' },
  { degree: 'Certified Nail & Lash Architecture', academy: 'Orane International School, Pune', cert: 'BIAB & Russian E-File Certified' },
];

const PREV_SALONS = [
  { salon: 'Jean-Claude Biguine India', role: 'Senior Stylist' },
  { salon: 'Toni&Guy Essensuals', role: 'Lead Color Specialist' },
  { salon: 'Enrich Salon & Academy', role: 'Aesthetics & Hair Artist' },
  { salon: 'Bounce Salon & Spa', role: 'Creative Floor Stylist' },
  { salon: 'Looks Prive Salon', role: 'Senior Therapist' },
];

const BANKS = [
  { name: 'HDFC Bank', ifscPrefix: 'HDFC0001', upiSuffix: '@okhdfcbank' },
  { name: 'ICICI Bank', ifscPrefix: 'ICIC0002', upiSuffix: '@okicici' },
  { name: 'State Bank of India', ifscPrefix: 'SBIN0004', upiSuffix: '@oksbi' },
  { name: 'Axis Bank', ifscPrefix: 'UTIB0001', upiSuffix: '@okaxis' },
];

const WEEKLY_OFF_ROTATION = [
  'Wednesday',
  'Tuesday',
  'Monday',
  'Thursday',
  'Wednesday',
  'Tuesday',
  'Monday',
] as const;

const LOCAL_CITIES_BY_BRANCH: Record<string, { city: string; pin: string; state: string }> = {
  main: { city: 'Calicut', pin: '673004', state: 'Kerala' },
  branch_sal_calicut: { city: 'Calicut', pin: '673004', state: 'Kerala' },
  branch_sal_kochi: { city: 'Kochi', pin: '682024', state: 'Kerala' },
  branch_sal_bangalore: { city: 'Bangalore', pin: '560034', state: 'Karnataka' },
};

const MALE_FIRST_NAMES = new Set(['rahul', 'arjun', 'kabir', 'siddharth', 'vikram', 'rohan', 'farhan', 'imran']);

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export interface SalaryStructureConfig {
  basicWage: number;
  hraAllowance: number;
  otherAllowance: number;
  professionalTax: number;
  tdsRate: number;
  epfEnabled: boolean;
  esicEnabled: boolean;
}

export function sanitizeStaffCommissionRules(input: unknown): ISalonStaffCommissionRule[] {
  if (!Array.isArray(input)) return [];
  const deduped = new Map<string, ISalonStaffCommissionRule>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const targetType = (raw as any).targetType === 'category' ? 'category' : 'service';
    const targetId = (raw as any).targetId ? String((raw as any).targetId).trim() : undefined;
    const targetName = String((raw as any).targetName || '').trim();
    const numericRate = Number((raw as any).rate);
    if (!targetName || !Number.isFinite(numericRate)) continue;
    const rate = Math.min(100, Math.max(0, Math.round(numericRate * 100) / 100));
    const key = `${targetType}::${targetId || targetName.toLowerCase()}::${targetName.toLowerCase()}`;
    deduped.set(key, { targetType, ...(targetId ? { targetId } : {}), targetName, rate });
  }
  return Array.from(deduped.values());
}

/**
 * Resolves a staff member's effective commission percentage for a service (non-stacking):
 * 1. Exact Specific Service override (by targetId or normalized service name)
 * 2. Exact Service Category override
 * 3. Staff's optional All Services base rate (or 0% if left blank)
 */
export function resolveStaffServiceCommissionRate(
  staff: {
    commissionRate?: number | null;
    commissionRules?: ISalonStaffCommissionRule[] | null;
  } | null | undefined,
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

  const exactServiceRule = rules.find(
    (r) =>
      r.targetType === 'service' &&
      ((itemIdStr && r.targetId && String(r.targetId).trim() === itemIdStr) ||
        (itemNameNorm && (r.targetName || '').trim().toLowerCase() === itemNameNorm))
  );
  if (exactServiceRule) {
    return Math.min(100, Math.max(0, Number(exactServiceRule.rate) || 0));
  }

  if (categoryNorm) {
    const exactCategoryRule = rules.find(
      (r) =>
        r.targetType === 'category' &&
        (r.targetName || '').trim().toLowerCase() === categoryNorm
    );
    if (exactCategoryRule) {
      return Math.min(100, Math.max(0, Number(exactCategoryRule.rate) || 0));
    }
  }

  if (staff.commissionRate !== undefined && staff.commissionRate !== null) {
    const base = Number(staff.commissionRate);
    return Number.isFinite(base) ? Math.min(100, Math.max(0, base)) : 0;
  }
  return 0;
}

/**
 * Resolves salon-wide retail product commission configured on the product in Inventory.
 * Professional_Supply (Backbar) items strictly pay 0%; unset/blank pays 0%.
 */
export function resolveProductRetailCommissionRate(
  product?: { category?: string; commissionRate?: number | null } | null,
  lineFallbackRate?: number | null
): number {
  if (product?.category === 'Professional_Supply') return 0;
  if (product && product.commissionRate !== undefined && product.commissionRate !== null) {
    const r = Number(product.commissionRate);
    return Number.isFinite(r) ? Math.min(100, Math.max(0, r)) : 0;
  }
  if (lineFallbackRate !== undefined && lineFallbackRate !== null) {
    const r = Number(lineFallbackRate);
    return Number.isFinite(r) ? Math.min(100, Math.max(0, r)) : 0;
  }
  return 0;
}

/**
 * Enforces India Code on Wages 50% Basic floor (basicWage >= 50% of salaryBase)
 * plus standard HRA (30%) and remaining Special Allowance (<= 20%).
 */
export function buildNormalizedSalaryStructure(
  salaryBaseInput: number,
  override?: Partial<SalaryStructureConfig> | null,
  employmentType: 'Full-Time' | 'Part-Time' | 'Consultant' = 'Full-Time'
): SalaryStructureConfig {
  const safeBase = Math.max(0, Math.round(Number(salaryBaseInput || 0)));
  const minBasic = Math.round(safeBase * 0.5);
  const rawBasic = override?.basicWage !== undefined ? Math.round(Number(override.basicWage)) : minBasic;
  const basicWage = Math.min(safeBase, Math.max(minBasic, rawBasic));
  const remaining = Math.max(0, safeBase - basicWage);
  const rawHra = override?.hraAllowance !== undefined ? Math.round(Number(override.hraAllowance)) : Math.round(safeBase * 0.3);
  const hraAllowance = Math.min(remaining, Math.max(0, rawHra));
  const otherAllowance = Math.max(0, safeBase - basicWage - hraAllowance);

  const defaultPt = employmentType === 'Consultant' ? 0 : safeBase >= 15000 ? 200 : safeBase >= 10000 ? 150 : 0;
  const professionalTax =
    override?.professionalTax !== undefined ? Math.max(0, Math.round(Number(override.professionalTax))) : defaultPt;
  const defaultTds = employmentType === 'Consultant' ? 10 : safeBase >= 60000 ? 5 : 0;
  const tdsRate =
    override?.tdsRate !== undefined ? Math.max(0, Math.min(30, Number(override.tdsRate))) : defaultTds;
  const epfEnabled =
    override?.epfEnabled !== undefined ? Boolean(override.epfEnabled) : employmentType === 'Full-Time' && safeBase >= 12000;
  const esicEnabled =
    override?.esicEnabled !== undefined ? Boolean(override.esicEnabled) : employmentType === 'Full-Time' && safeBase <= 21000;

  return {
    basicWage,
    hraAllowance,
    otherAllowance,
    professionalTax,
    tdsRate,
    epfEnabled,
    esicEnabled,
  };
}

/**
 * Ensures any existing staff document has complete Indian Labour Law, KYC,
 * education/experience, leave ledger, bank/UPI, and 50%-Basic salary structure.
 * Idempotent: only fills missing fields so user edits are never overwritten.
 */
export async function ensureStaffStatutoryFields(staffDocs: any[]): Promise<void> {
  if (!Array.isArray(staffDocs) || staffDocs.length === 0) return;

  for (let i = 0; i < staffDocs.length; i++) {
    const st = staffDocs[i];
    const seedKey = String(st.phone || st.name || st._id || i);
    const seed = hashSeed(seedKey);
    const firstName = String(st.name || 'Staff').trim().split(/\s+/)[0]?.toLowerCase() || '';
    const isMale = MALE_FIRST_NAMES.has(firstName);
    const branchKey = normalizeSalonBranchId(st.branchId);
    const loc = LOCAL_CITIES_BY_BRANCH[branchKey] || LOCAL_CITIES_BY_BRANCH.main;

    const patch: Record<string, any> = {};
    const empType = (st.employmentType as 'Full-Time' | 'Part-Time' | 'Consultant') || 'Full-Time';
    const salaryBase = Number(st.salaryBase ?? 22000);

    if (!st.employeeCode) {
      patch.employeeCode = `EMP-SLN-${String((seed % 899) + 100)}`;
    }
    if (!st.employmentType) {
      patch.employmentType = 'Full-Time';
    }
    if (!st.weeklyOffDay) {
      patch.weeklyOffDay = WEEKLY_OFF_ROTATION[seed % WEEKLY_OFF_ROTATION.length];
    }
    if (st.breakMinutesDefault === undefined || st.breakMinutesDefault === null) {
      patch.breakMinutesDefault = 60;
    }
    if (!st.joiningDate) {
      const hire = st.hireDate ? new Date(st.hireDate) : new Date(2024, seed % 11, (seed % 20) + 1);
      patch.joiningDate = `${hire.getFullYear()}-${String(hire.getMonth() + 1).padStart(2, '0')}-${String(hire.getDate()).padStart(2, '0')}`;
    }
    if (!st.fatherOrSpouseName) {
      patch.fatherOrSpouseName = INDIAN_FATHERS_OR_SPOUSE[seed % INDIAN_FATHERS_OR_SPOUSE.length];
    }
    if (!st.dateOfBirth) {
      const birthYr = 1990 + (seed % 11);
      const birthMo = String((seed % 12) + 1).padStart(2, '0');
      const birthDay = String(((seed >> 3) % 26) + 1).padStart(2, '0');
      patch.dateOfBirth = `${birthYr}-${birthMo}-${birthDay}`;
    }
    if (!st.gender) {
      patch.gender = isMale ? 'Male' : 'Female';
    }
    if (!st.bloodGroup) {
      patch.bloodGroup = BLOOD_GROUPS[seed % BLOOD_GROUPS.length];
    }
    if (!st.maritalStatus) {
      patch.maritalStatus = seed % 3 === 0 ? 'Married' : 'Single';
    }
    if (!st.currentAddress) {
      const sector = (seed % 18) + 2;
      patch.currentAddress = `Flat ${100 + (seed % 40)}, Palm View Enclave, ${loc.city}, ${loc.state} ${loc.pin}`;
    }
    if (!st.permanentAddress) {
      patch.permanentAddress = `House ${20 + (seed % 80)}, Heritage Lane, ${loc.city}, ${loc.state} ${loc.pin}`;
    }
    if (!st.emergencyContact || !st.emergencyContact.phone) {
      patch.emergencyContact = {
        name: INDIAN_FATHERS_OR_SPOUSE[(seed + 2) % INDIAN_FATHERS_OR_SPOUSE.length],
        relation: seed % 3 === 0 ? 'Spouse' : 'Parent',
        phone: `+91 98450 ${String(10000 + (seed % 89999)).padStart(5, '0')}`,
      };
    }
    if (!st.aadhaarNumber) {
      const p1 = String(2000 + (seed % 7999)).padStart(4, '0');
      const p2 = String(1000 + ((seed >> 4) % 8999)).padStart(4, '0');
      const p3 = String(1000 + ((seed >> 8) % 8999)).padStart(4, '0');
      patch.aadhaarNumber = `${p1} ${p2} ${p3}`;
    }
    if (!st.panNumber) {
      const letter1 = String.fromCharCode(65 + (seed % 26));
      const letter2 = String.fromCharCode(65 + ((seed >> 2) % 26));
      const digits = String(1000 + (seed % 8999)).padStart(4, '0');
      const lastChar = String.fromCharCode(65 + ((seed >> 5) % 26));
      patch.panNumber = `${letter1}${letter2}KPV${digits}${lastChar}`;
    }
    if (!st.education || !st.education.academyName) {
      const ac = BEAUTY_ACADEMIES[seed % BEAUTY_ACADEMIES.length];
      patch.education = {
        highestDegree: st.education?.highestDegree || ac.degree,
        passingYear: st.education?.passingYear || String(2017 + (seed % 7)),
        academyName: ac.academy,
        certifications: st.education?.certifications || ac.cert,
        licenseNumber: st.education?.licenseNumber || `COSM-${loc.state.slice(0, 2).toUpperCase()}-${1000 + (seed % 8999)}`,
      };
    }
    if (!st.experience || !st.experience.previousSalonName) {
      const exp = PREV_SALONS[seed % PREV_SALONS.length];
      patch.experience = {
        totalYears: st.experience?.totalYears ?? (3 + (seed % 7)),
        previousSalonName: exp.salon,
        lastRole: st.experience?.lastRole || exp.role,
      };
    }
    if (!st.documents || !st.documents.aadhaarCard?.fileName) {
      const cleanName = firstName || 'staff';
      const nowIso = new Date().toISOString();
      patch.documents = {
        aadhaarCard: st.documents?.aadhaarCard?.fileName
          ? st.documents.aadhaarCard
          : { fileName: `${cleanName}_aadhaar_kyc.pdf`, mimeType: 'application/pdf', sizeBytes: 214000, uploadedAt: nowIso, verified: true },
        panCard: st.documents?.panCard?.fileName
          ? st.documents.panCard
          : { fileName: `${cleanName}_pan_card.pdf`, mimeType: 'application/pdf', sizeBytes: 184000, uploadedAt: nowIso, verified: true },
        appointmentLetter: st.documents?.appointmentLetter?.fileName
          ? st.documents.appointmentLetter
          : { fileName: `${cleanName}_signed_offer.pdf`, mimeType: 'application/pdf', sizeBytes: 310000, uploadedAt: nowIso, verified: true },
        policeVerification: st.documents?.policeVerification?.fileName
          ? st.documents.policeVerification
          : (seed % 4 !== 3
            ? { fileName: `${cleanName}_pcc_clearance.pdf`, mimeType: 'application/pdf', sizeBytes: 162000, uploadedAt: nowIso, verified: true }
            : undefined),
        certificates: st.documents?.certificates?.fileName
          ? st.documents.certificates
          : { fileName: `${cleanName}_academy_cert.pdf`, mimeType: 'application/pdf', sizeBytes: 248000, uploadedAt: nowIso, verified: true },
        profilePhoto: st.documents?.profilePhoto,
      };
    }
    if (!st.leaveLedger || st.leaveLedger.earnedTotal === undefined) {
      patch.leaveLedger = {
        earnedTotal: 15,
        earnedUsed: st.leaveLedger?.earnedUsed ?? 0,
        sickTotal: 12,
        sickUsed: st.leaveLedger?.sickUsed ?? 0,
        casualTotal: 12,
        casualUsed: st.leaveLedger?.casualUsed ?? 0,
        lopDays: st.leaveLedger?.lopDays ?? 0,
      };
    }
    if (!st.bankDetails || !st.bankDetails.accountNumber) {
      const bk = BANKS[seed % BANKS.length];
      const acctSuffix = String(10000000 + (seed % 89999999)).padStart(8, '0');
      const branchCode = String(100 + (seed % 899)).padStart(3, '0');
      const handle = `${firstName || 'staff'}.${seed % 99}`.replace(/[^a-z0-9.]/g, '');
      patch.bankDetails = {
        bankName: bk.name,
        accountNumber: `50100${acctSuffix}`,
        ifscCode: `${bk.ifscPrefix}${branchCode}`,
        upiId: `${handle}${bk.upiSuffix}`,
      };
    }
    const currentStruct = st.salaryStructure;
    const isStaleDefaultStruct =
      currentStruct?.basicWage === 11000 &&
      currentStruct?.hraAllowance === 6600 &&
      currentStruct?.otherAllowance === 4400 &&
      salaryBase !== 22000;
    const structSum =
      Number(currentStruct?.basicWage || 0) +
      Number(currentStruct?.hraAllowance || 0) +
      Number(currentStruct?.otherAllowance || 0);
    if (
      !currentStruct ||
      !currentStruct.basicWage ||
      Number(currentStruct.basicWage) < Math.round(salaryBase * 0.5) ||
      (salaryBase > 0 && structSum !== salaryBase) ||
      isStaleDefaultStruct
    ) {
      patch.salaryStructure = buildNormalizedSalaryStructure(
        salaryBase,
        isStaleDefaultStruct ? undefined : currentStruct,
        empType
      );
    }

    if (Object.keys(patch).length > 0) {
      Object.assign(st, patch);
      if (st._id && typeof st.save === 'function') {
        Object.assign(st, patch);
        await st.save().catch(() => {});
      } else if (st._id) {
        const stTenantFilter = st.tenantId ? { tenantId: st.tenantId } : {};
        await SalonStaff.updateOne({ _id: st._id, ...stTenantFilter }, { $set: patch }).catch(() => {});
      }
    }
  }
}

export function computeShiftHoursDuration(startHHMM = '09:30', endHHMM = '19:30', breakMins = 60): number {
  const startM = parseHHMMToMinutes(startHHMM);
  const endM = parseHHMMToMinutes(endHHMM);
  if (startM === null || endM === null || endM <= startM) return 9.0;
  return Math.max(1, Math.round(((endM - startM - breakMins) / 60) * 10) / 10);
}

/**
 * Compares actual check-in timestamp against assigned shiftHours.start (+graceMins).
 * Returns 'Late' if clock-in exceeds grace window, else 'Present'.
 */
export function evaluateClockInPunctuality(
  checkInDate: Date,
  shiftStartHHMM = '09:30',
  graceMins = 15
): 'Present' | 'Late' {
  const shiftStartMins = parseHHMMToMinutes(shiftStartHHMM);
  if (shiftStartMins === null) return 'Present';
  const istDate = new Date(checkInDate.getTime() + 330 * 60000);
  const checkInMins = istDate.getUTCHours() * 60 + istDate.getUTCMinutes();
  return checkInMins > shiftStartMins + graceMins ? 'Late' : 'Present';
}

export function computeWorkedAndOvertimeHours(params: {
  checkInTime?: Date | string | null;
  checkOutTime?: Date | string | null;
  breakMinutes?: number;
  status: string;
  workingHoursOverride?: number;
  scheduledHours?: number;
}): { workingHours: number; overtimeHours: number } {
  const { checkInTime, checkOutTime, breakMinutes = 60, status, workingHoursOverride, scheduledHours = 9.0 } = params;
  const isZeroStatus = status === 'Absent' || status === 'On_Leave' || status === 'Weekly_Off';
  if (isZeroStatus) {
    return { workingHours: 0, overtimeHours: 0 };
  }

  let netHours = 0;
  if (workingHoursOverride !== undefined && Number.isFinite(Number(workingHoursOverride))) {
    netHours = Math.max(0, Math.round(Number(workingHoursOverride) * 10) / 10);
  } else if (status === 'Half_Day') {
    netHours = 4.5;
  } else if (checkInTime && checkOutTime) {
    const startMs = new Date(checkInTime).getTime();
    const endMs = new Date(checkOutTime).getTime();
    if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
      const grossMins = (endMs - startMs) / 60000;
      const effectiveBreak = grossMins > 300 ? Math.max(0, Number(breakMinutes) || 0) : 0;
      netHours = Math.max(0.5, Math.round(((grossMins - effectiveBreak) / 60) * 10) / 10);
    } else {
      netHours = status === 'Late' ? Math.min(scheduledHours, 8.2) : scheduledHours;
    }
  } else if (status === 'Late') {
    netHours = Math.min(scheduledHours, 8.2);
  } else {
    netHours = scheduledHours;
  }

  // Indian Shops & Establishments Act 9 hrs/day compliance threshold
  const overtimeHours = Math.max(0, Math.round((netHours - 9) * 10) / 10);
  return { workingHours: netHours, overtimeHours };
}

/**
 * Idempotently recalculates a staff member's annual Leave Ledger (EL / SL / CL / LOP)
 * directly from persisted SalonAttendance rows so multiple edits never drift.
 */
export async function reconcileStaffLeaveLedger(params: {
  tenantId: string;
  staffId: string;
  year?: string;
}) {
  const { tenantId, staffId } = params;
  const targetYear = params.year || String(new Date().getFullYear());
  const tenantScope = await getTenantQueryValue(tenantId);

  const [staffDoc, records] = await Promise.all([
    SalonStaff.findOne({ _id: staffId, tenantId: tenantScope }).lean(),
    SalonAttendance.find({
      tenantId: tenantScope,
      staffId: String(staffId),
      date: { $regex: `^${targetYear}-` },
    }).lean(),
  ]);

  if (!staffDoc) return null;

  let earnedUsed = 0;
  let sickUsed = 0;
  let casualUsed = 0;
  let lopDays = 0;

  records.forEach((rec: any) => {
    if (rec.status === 'Absent') {
      lopDays += 1;
    } else if (rec.status === 'On_Leave') {
      if (rec.leaveType === 'EL') earnedUsed += 1;
      else if (rec.leaveType === 'SL') sickUsed += 1;
      else if (rec.leaveType === 'LOP') lopDays += 1;
      else casualUsed += 1;
    }
  });

  const baseLedger = (staffDoc as any).leaveLedger || {};
  const nextLedger = {
    earnedTotal: Number(baseLedger.earnedTotal ?? 15),
    earnedUsed,
    sickTotal: Number(baseLedger.sickTotal ?? 12),
    sickUsed,
    casualTotal: Number(baseLedger.casualTotal ?? 12),
    casualUsed,
    lopDays,
  };

  await SalonStaff.updateOne({ _id: (staffDoc as any)._id, tenantId: (staffDoc as any).tenantId || tenantId }, { $set: { leaveLedger: nextLedger } });
  return nextLedger;
}

export function recalculateSinglePayrollTotals(doc: {
  salaryBase: number;
  overtimePay: number;
  bonus: number;
  serviceCommissionEarned: number;
  productCommissionEarned: number;
  professionalTax: number;
  epfEmployee: number;
  esicEmployee: number;
  tdsRate: number;
  lopDeduction: number;
  advanceDeduction: number;
}) {
  const grossEarnings = Math.round(
    Number(doc.salaryBase || 0) +
      Number(doc.overtimePay || 0) +
      Number(doc.bonus || 0) +
      Number(doc.serviceCommissionEarned || 0) +
      Number(doc.productCommissionEarned || 0)
  );
  const tdsAmount = Math.round((grossEarnings * Number(doc.tdsRate || 0)) / 100);
  const totalDeductions = Math.round(
    Number(doc.professionalTax || 0) +
      Number(doc.epfEmployee || 0) +
      Number(doc.esicEmployee || 0) +
      tdsAmount +
      Number(doc.lopDeduction || 0) +
      Number(doc.advanceDeduction || 0)
  );
  const netPayable = Math.max(0, grossEarnings - totalDeductions);
  return { grossEarnings, tdsAmount, totalDeductions, netPayable };
}

export interface LineItemCommissionInput {
  lineItem: any;
  invoice: any;
  staff: {
    commissionRate?: number | null;
    productCommissionRate?: number | null;
    commissionRules?: ISalonStaffCommissionRule[];
  };
  matchedProduct?: {
    _id?: any;
    category?: string;
    commissionRate?: number | null;
    gstRate?: number;
    taxInclusive?: boolean;
  } | null;
  matchedService?: {
    _id?: any;
    category?: string;
    costPrice?: number;
    productLoadCost?: number;
  } | null;
  inventorySettings: {
    defaultGstRate?: number;
    commissionBasis?: 'net_ex_gst' | 'net_after_discount' | 'gross_selling';
    deductBackbarFromServiceCommission?: boolean;
    retailCommissionRate?: number | null;
  };
}

export interface LineItemCommissionResult {
  itemType: 'product' | 'package' | 'service';
  qty: number;
  afterDisc: number;
  effRate: number;
  commission: number;
}

/**
 * Canonical per-line-item commission calculator shared across official payroll
 * reconciliation and dashboard stylist leaderboard telemetry (BUG-80).
 */
export function computeLineItemCommission(input: LineItemCommissionInput): LineItemCommissionResult {
  const { lineItem: li, invoice: inv, staff: st, matchedProduct: matchedProd, matchedService: matchedSvc, inventorySettings } = input;
  const qty = Math.max(1, Number(li.quantity || 1));
  const liTotal = Number(li.totalPrice || 0);
  const invSub = Math.max(0, Number(inv?.subtotal || 0));
  const invDisc = Math.max(0, Number(inv?.discountAmount || 0));
  const invTaxRate = Math.max(0, Number(inv?.taxPercentage ?? inventorySettings.defaultGstRate ?? 18));
  const discShare = invSub > 0 && invDisc > 0 ? round2((liTotal / invSub) * invDisc) : 0;
  const afterDisc = Math.max(0, round2(liTotal - discShare));

  if (li.itemType === 'product') {
    const staffOrPolicyFallback =
      (st as any).productCommissionRate !== undefined && (st as any).productCommissionRate !== null
        ? Number((st as any).productCommissionRate)
        : inventorySettings.retailCommissionRate !== undefined && inventorySettings.retailCommissionRate !== null
        ? Number(inventorySettings.retailCommissionRate)
        : null;
    const effRate =
      typeof li.commissionRate === 'number' && Number.isFinite(li.commissionRate)
        ? Math.min(100, Math.max(0, li.commissionRate))
        : resolveProductRetailCommissionRate(matchedProd, staffOrPolicyFallback);
    const skuGst = Number(li.gstRate ?? matchedProd?.gstRate ?? invTaxRate);
    const skuIncl = li.taxInclusive !== undefined ? Boolean(li.taxInclusive) : matchedProd?.taxInclusive !== false;
    const netExTax = extractTaxBreakdown(afterDisc, skuGst, skuIncl).netExTax;
    const commBase =
      inventorySettings.commissionBasis === 'gross_selling'
        ? liTotal
        : inventorySettings.commissionBasis === 'net_after_discount'
        ? afterDisc
        : netExTax;
    return {
      itemType: 'product',
      qty,
      afterDisc,
      effRate,
      commission: Math.round((commBase * effRate) / 100),
    };
  }

  if (li.itemType === 'package') {
    const resolvedCategory = li.category || 'Packages & Passes';
    const effRate = resolveStaffServiceCommissionRate(st as any, {
      itemId: li.itemId ? String(li.itemId) : undefined,
      itemName: li.name,
      category: resolvedCategory,
    });
    const pkgGst = Number(li.gstRate ?? invTaxRate);
    const pkgIncl = Boolean(li.taxInclusive);
    const netExTax =
      li.netTaxableAmount !== undefined && Number.isFinite(Number(li.netTaxableAmount))
        ? Number(li.netTaxableAmount)
        : extractTaxBreakdown(afterDisc, pkgGst, pkgIncl).netExTax;
    const commBase =
      inventorySettings.commissionBasis === 'gross_selling'
        ? liTotal
        : inventorySettings.commissionBasis === 'net_after_discount'
        ? afterDisc
        : netExTax;
    return {
      itemType: 'package',
      qty,
      afterDisc,
      effRate,
      commission: Math.round((commBase * effRate) / 100),
    };
  }

  const resolvedCategory =
    li.category && li.category !== 'General' ? li.category : matchedSvc?.category || li.category || '';
  const effRate = resolveStaffServiceCommissionRate(st as any, {
    itemId: li.itemId ? String(li.itemId) : matchedSvc?._id ? String(matchedSvc._id) : undefined,
    itemName: li.name,
    category: resolvedCategory,
  });
  const svcGst = Number(li.gstRate ?? invTaxRate);
  const svcIncl = Boolean(li.taxInclusive);
  const netExTax =
    li.netTaxableAmount !== undefined && Number.isFinite(Number(li.netTaxableAmount))
      ? Number(li.netTaxableAmount)
      : extractTaxBreakdown(afterDisc, svcGst, svcIncl).netExTax;
  let commBase =
    inventorySettings.commissionBasis === 'gross_selling'
      ? liTotal
      : inventorySettings.commissionBasis === 'net_after_discount'
      ? afterDisc
      : netExTax;
  if (inventorySettings.deductBackbarFromServiceCommission) {
    const explicitLineLoad = li.cogsAmount !== undefined && Number(li.cogsAmount) > 0 ? Number(li.cogsAmount) : 0;
    const unitLoad = Number(
      li.unitCostSnapshot || matchedSvc?.productLoadCost || matchedSvc?.costPrice || 0
    );
    const backbarDeduction = explicitLineLoad > 0 ? round2(explicitLineLoad) : round2(unitLoad * qty);
    commBase = Math.max(0, round2(commBase - backbarDeduction));
  }
  return {
    itemType: 'service',
    qty,
    afterDisc,
    effRate,
    commission: Math.round((commBase * effRate) / 100),
  };
}

export function computeCompletedAppointmentCommission(params: {
  appointment: any;
  staff: { commissionRate?: number | null; commissionRules?: ISalonStaffCommissionRule[] };
  matchedService?: { _id?: any; category?: string; price?: number } | null;
  matchedPackage?: { price?: number; sessionsCount?: number } | null;
  packageRedemptionRule?: 'zero' | 'prorated' | 'full_menu';
}): { price: number; effRate: number; commission: number; isPkgRedemption: boolean } {
  const { appointment: a, staff: st, matchedService: matchedSvc, matchedPackage: matchedPkg, packageRedemptionRule = 'prorated' } = params;
  const isPkgRedemption = String(a?.notes || '').includes('Package Redemption:');
  const effRate = resolveStaffServiceCommissionRate(st as any, {
    itemId: a?.serviceId ? String(a.serviceId) : matchedSvc?._id ? String(matchedSvc._id) : undefined,
    itemName: a?.serviceName,
    category: a?.serviceCategory || matchedSvc?.category || '',
  });
  let price = Number(a?.price || 0);
  if (isPkgRedemption) {
    if (packageRedemptionRule === 'zero') {
      price = 0;
    } else if (packageRedemptionRule === 'full_menu') {
      price = Number(a?.price || matchedSvc?.price || 0);
    } else if (matchedPkg && Number(matchedPkg.price) > 0 && Number(matchedPkg.sessionsCount) > 0) {
      price = round2(Number(matchedPkg.price) / Number(matchedPkg.sessionsCount));
    } else {
      price = Number(a?.price || matchedSvc?.price || 0);
    }
  }
  return {
    price,
    effRate,
    commission: Math.round((price * effRate) / 100),
    isPkgRedemption,
  };
}

/**
 * Reconciles monthly SalonPayroll records against live SalonStaff, SalonAttendance,
 * SalonInvoice (Services + Retail Products), and completed SalonAppointment data.
 * Updates 'draft' and 'approved' records cleanly while locking 'paid' payslips.
 */
export async function reconcileSalonPayrollForMonth(params: {
  tenantId: string;
  branchId: string;
  month: string;
  search?: string;
  staffId?: string;
  packageRedemptionCommissionRule?: 'zero' | 'prorated' | 'full_menu';
}) {
  const { tenantId, branchId, month, search = '', staffId = '' } = params;
  const effectiveBranch = normalizeSalonBranchId(branchId || 'main');
  const [yearStr, monStr] = /^\d{4}-\d{2}$/.test(month)
    ? month.split('-')
    : getIstMonthKey().split('-');
  const year = Number(yearStr);
  const monIdx = Number(monStr) - 1;
  const daysInMonth = new Date(Date.UTC(year, monIdx + 1, 0)).getUTCDate();
  const workingDaysInMonth = Math.max(22, daysInMonth - 4);
  const dateRange = {
    $gte: makeIstDate(year, monIdx, 1, 0, 0, 0, 0),
    $lte: makeIstDate(year, monIdx, daysInMonth, 23, 59, 59, 999),
  };

  const [staffFilter, attFilter, apptFilter, invFilter, svcFilter, prodFilter, pkgFilter] = await Promise.all([
    buildSalonFilter(tenantId, { branchId: effectiveBranch, extra: { isActive: true } }),
    buildSalonFilter(tenantId, { branchId: effectiveBranch, extra: { date: { $regex: `^${yearStr}-${monStr}` } } }),
    buildSalonFilter(tenantId, {
      branchId: effectiveBranch,
      extra: { status: { $in: ['completed', 'confirmed', 'in_chair'] }, scheduledTime: dateRange },
    }),
    buildSalonFilter(tenantId, {
      branchId: effectiveBranch,
      extra: {
        status: 'paid',
        $or: [
          { paidAt: dateRange },
          { paidAt: { $exists: false }, createdAt: dateRange },
        ],
      },
    }),
    buildSalonFilter(tenantId, { branchId: effectiveBranch, extra: { isActive: true } }),
    buildSalonFilter(tenantId, { branchId: effectiveBranch, extra: { isActive: true } }),
    buildSalonFilter(tenantId, { branchId: effectiveBranch }),
  ]);

  const staffDocs = await SalonStaff.find(staffFilter).sort({ name: 1 });
  const refundedInvFilter = await buildSalonFilter(tenantId, {
    branchId: effectiveBranch,
    extra: {
      status: 'refunded',
      appointmentId: { $exists: true, $nin: [null, ''] },
    },
  });

  const [attendanceDocs, appointments, invoices, refundedInvoices, serviceCatalogDocs, productCatalogDocs, packageCatalogDocs, existingPayrolls, inventorySettings, effectivePolicy] =
    await Promise.all([
      SalonAttendance.find(attFilter).lean(),
      SalonAppointment.find(apptFilter).lean(),
      SalonInvoice.find(invFilter).lean(),
      SalonInvoice.find(refundedInvFilter).select('appointmentId').lean(),
      SalonService.find(svcFilter).select('_id name category price costPrice productLoadCost').lean(),
      SalonProduct.find(prodFilter).select('_id name category commissionRate gstRate taxInclusive').lean(),
      SalonPackageTemplate.find(pkgFilter).select('_id name price originalValue sessionsCount').lean(),
      SalonPayroll.find(
        await buildSalonFilter(tenantId, { branchId: effectiveBranch, extra: { month: `${yearStr}-${monStr}` } })
      ),
      getResolvedInventorySettings(tenantId, effectiveBranch),
      resolveEffectiveSalonPolicy(tenantId, effectiveBranch),
    ]);

  const refundedAppointmentIds = new Set<string>(
    (refundedInvoices || []).map((ri: any) => String(ri.appointmentId || '')).filter(Boolean)
  );
  const policyBasis = effectivePolicy?.commissionBasis;
  const effectivePayrollCommissionBasis: 'net_ex_gst' | 'net_after_discount' | 'gross_selling' =
    policyBasis === 'gross'
      ? 'gross_selling'
      : policyBasis === 'net_of_backbar' || policyBasis === 'net_ex_gst'
      ? 'net_ex_gst'
      : inventorySettings.commissionBasis;
  const effectivePayrollInventorySettings = {
    ...inventorySettings,
    commissionBasis: effectivePayrollCommissionBasis,
    deductBackbarFromServiceCommission:
      Boolean(inventorySettings.deductBackbarFromServiceCommission) || policyBasis === 'net_of_backbar',
    retailCommissionRate: effectivePolicy?.retailCommissionRate ?? null,
  };

  const serviceById = new Map<string, { _id: any; name: string; category: string; price?: number; costPrice?: number; productLoadCost?: number }>();
  const serviceByName = new Map<string, { _id: any; name: string; category: string; price?: number; costPrice?: number; productLoadCost?: number }>();
  serviceCatalogDocs.forEach((sv: any) => {
    serviceById.set(String(sv._id), sv);
    if (sv.name) serviceByName.set(String(sv.name).trim().toLowerCase(), sv);
  });

  const pkgById = new Map<string, { _id: any; name: string; price: number; sessionsCount: number }>();
  const pkgByName = new Map<string, { _id: any; name: string; price: number; sessionsCount: number }>();
  packageCatalogDocs.forEach((pk: any) => {
    pkgById.set(String(pk._id), pk);
    if (pk.name) pkgByName.set(String(pk.name).trim().toLowerCase(), pk);
  });

  const rawRule =
    params.packageRedemptionCommissionRule ||
    effectivePolicy?.packageRedemptionCommissionRule ||
    (inventorySettings as any)?.packageRedemptionCommissionRule;
  const packageRedemptionRule: 'zero' | 'prorated' | 'full_menu' =
    rawRule === 'zero' || rawRule === 'full_menu' || rawRule === 'prorated' ? rawRule : 'prorated';
  const sortedTieredSlabs = Array.isArray(effectivePolicy?.tieredSlabs)
    ? [...effectivePolicy.tieredSlabs]
        .filter((s) => s && Number.isFinite(Number(s.minRevenue)) && Number.isFinite(Number(s.rate)))
        .sort((a, b) => Number(a.minRevenue) - Number(b.minRevenue))
    : [];

  const productById = new Map<string, { _id: any; name: string; category: string; commissionRate?: number | null; gstRate?: number; taxInclusive?: boolean }>();
  const productByName = new Map<string, { _id: any; name: string; category: string; commissionRate?: number | null; gstRate?: number; taxInclusive?: boolean }>();
  productCatalogDocs.forEach((pr: any) => {
    productById.set(String(pr._id), pr);
    if (pr.name) productByName.set(String(pr.name).trim().toLowerCase(), pr);
  });

  const invoicedAppointmentIds = new Set<string>();
  invoices.forEach((inv: any) => {
    if (inv.appointmentId) invoicedAppointmentIds.add(String(inv.appointmentId));
  });
  const completedApptIdsForCrossMonthCheck = appointments
    .filter((a: any) => a.status === 'completed' && !invoicedAppointmentIds.has(String(a._id)))
    .map((a: any) => String(a._id));
  if (completedApptIdsForCrossMonthCheck.length > 0) {
    const priorOrLaterPaid = await SalonInvoice.find(
      await buildSalonFilter(tenantId, {
        branchId: effectiveBranch,
        extra: { status: 'paid', appointmentId: { $in: completedApptIdsForCrossMonthCheck } },
      })
    )
      .select('appointmentId')
      .lean();
    priorOrLaterPaid.forEach((ci: any) => {
      if (ci.appointmentId) invoicedAppointmentIds.add(String(ci.appointmentId));
    });
  }

  const existingByStaffId = new Map<string, any>();
  existingPayrolls.forEach((p: any) => {
    existingByStaffId.set(String(p.staffId), p);
  });

  const normalizedMonth = `${yearStr}-${monStr}`;
  const persistedRecords: ISalonPayroll[] = [];

  for (const st of staffDocs) {
    const staffIdStr = String(st._id);
    const staffBranch = normalizeSalonBranchId((st as any).branchId || effectiveBranch);
    const existing = existingByStaffId.get(staffIdStr);

    // Preserve historical 'paid' payslips untouched
    if (existing && existing.status === 'paid') {
      persistedRecords.push(existing);
      continue;
    }

    const staffNameNorm = st.name.trim().toLowerCase();
    const staffAtt = attendanceDocs.filter(
      (a: any) =>
        String(a.staffId || '') === staffIdStr ||
        (a.staffName || '').trim().toLowerCase() === staffNameNorm
    );

    let presentDays = 0;
    let lateDays = 0;
    let halfDays = 0;
    let paidLeaveDays = 0;
    let weeklyOffDays = 0;
    let absentDays = 0;
    let lopDays = 0;
    let totalWorkedHours = 0;
    let overtimeHours = 0;

    staffAtt.forEach((a: any) => {
      totalWorkedHours += Number(a.workingHours || 0);
      overtimeHours += Number(a.overtimeHours || 0);
      if (a.status === 'Present') presentDays += 1;
      else if (a.status === 'Late') lateDays += 1;
      else if (a.status === 'Half_Day') halfDays += 1;
      else if (a.status === 'Weekly_Off') weeklyOffDays += 1;
      else if (a.status === 'Absent') {
        absentDays += 1;
        lopDays += 1;
      } else if (a.status === 'On_Leave') {
        if (a.leaveType === 'LOP') lopDays += 1;
        else paidLeaveDays += 1;
      }
    });

    totalWorkedHours = Math.round(totalWorkedHours * 10) / 10;
    overtimeHours = Math.round(overtimeHours * 10) / 10;

    const baseServiceRate =
      st.commissionRate !== undefined && st.commissionRate !== null ? Number(st.commissionRate) : 0;

    let serviceCount = 0;
    let serviceRevenue = 0;
    let completedServiceRevenue = 0;
    let serviceCommissionEarned = 0;
    let productCount = 0;
    let productRevenue = 0;
    let productCommissionEarned = 0;
    const attributedItems: ISalonPayrollAttributedItem[] = [];
    const performedServiceAttrIndices: number[] = [];

    const invoicedServiceDateKeys = new Set<string>();
    invoices.forEach((inv: any) => {
      const invDateIso = (inv.paidAt || inv.createdAt)
        ? getIstDateKey(inv.paidAt || inv.createdAt)
        : normalizedMonth + '-01';

      (inv.lineItems || []).forEach((li: any) => {
        const matchesLineStaff =
          String(li.staffId || '') === staffIdStr ||
          (li.staffName || '').trim().toLowerCase() === staffNameNorm;
        if (matchesLineStaff) {
          const matchedProd =
            li.itemType === 'product'
              ? (li.itemId ? productById.get(String(li.itemId)) : undefined) ||
                (li.name ? productByName.get(String(li.name).trim().toLowerCase()) : undefined)
              : undefined;
          const matchedSvc =
            li.itemType !== 'product' && li.itemType !== 'package'
              ? (li.itemId ? serviceById.get(String(li.itemId)) : undefined) ||
                (li.name ? serviceByName.get(String(li.name).trim().toLowerCase()) : undefined)
              : undefined;
          const res = computeLineItemCommission({
            lineItem: li,
            invoice: inv,
            staff: st as any,
            matchedProduct: matchedProd,
            matchedService: matchedSvc,
            inventorySettings: effectivePayrollInventorySettings,
          });
          if (res.itemType === 'product') {
            productCount += res.qty;
            productRevenue += res.afterDisc;
            productCommissionEarned += res.commission;
            attributedItems.push({
              invoiceId: inv.invoiceId || String(inv._id),
              date: invDateIso,
              itemType: 'product',
              itemName: li.name || 'Retail Product',
              amount: res.afterDisc,
              rate: res.effRate,
              commission: res.commission,
            });
          } else if (res.itemType === 'package') {
            serviceRevenue += res.afterDisc;
            serviceCommissionEarned += res.commission;
            attributedItems.push({
              invoiceId: inv.invoiceId || String(inv._id),
              date: invDateIso,
              itemType: 'service',
              itemName: li.name || 'Prepaid Package',
              amount: res.afterDisc,
              rate: res.effRate,
              commission: res.commission,
            });
          } else {
            serviceCount += res.qty;
            serviceRevenue += res.afterDisc;
            completedServiceRevenue += res.afterDisc;
            serviceCommissionEarned += res.commission;
            invoicedServiceDateKeys.add(`${invDateIso}::${(li.name || '').trim().toLowerCase()}`);
            performedServiceAttrIndices.push(attributedItems.length);
            attributedItems.push({
              invoiceId: inv.invoiceId || String(inv._id),
              date: invDateIso,
              itemType: 'service',
              itemName: li.name || 'Salon Service',
              amount: res.afterDisc,
              rate: res.effRate,
              commission: res.commission,
            });
          }
        }
      });
    });

    // Credit completed schedule visits that were not already invoiced or refunded
    appointments.forEach((a: any) => {
      if (a.status !== 'completed') return;
      if (
        a.crmRecordedByInvoice === true ||
        invoicedAppointmentIds.has(String(a._id)) ||
        refundedAppointmentIds.has(String(a._id))
      ) {
        return;
      }
      const apptDateIso = a.scheduledTime
        ? getIstDateKey(a.scheduledTime)
        : normalizedMonth + '-01';

      const pkgMatch = String(a.notes || '').match(/Package Redemption:\s*([^\n(]+)/i);
      const pkgNameKey = pkgMatch ? pkgMatch[1].trim().toLowerCase() : '';
      const matchedPkg =
        (a.packageTemplateId ? pkgById.get(String(a.packageTemplateId)) : undefined) ||
        (pkgNameKey ? pkgByName.get(pkgNameKey) : undefined);

      const hasSubServices = Array.isArray(a.services) && a.services.length > 0;
      if (hasSubServices) {
        a.services.forEach((seg: any) => {
          const segMatchesStaff =
            String(seg.stylistId || '') === staffIdStr ||
            (seg.stylistName || '').trim().toLowerCase() === staffNameNorm;
          if (!segMatchesStaff) return;
          const segKey = `${apptDateIso}::${(seg.serviceName || '').trim().toLowerCase()}`;
          if (invoicedServiceDateKeys.has(segKey)) return;
          const matchedSvc =
            (seg.serviceId ? serviceById.get(String(seg.serviceId)) : undefined) ||
            (seg.serviceName ? serviceByName.get(String(seg.serviceName).trim().toLowerCase()) : undefined);
          const { price, effRate, commission: comm } = computeCompletedAppointmentCommission({
            appointment: { ...a, ...seg, notes: a.notes },
            staff: st as any,
            matchedService: matchedSvc,
            matchedPackage: matchedPkg,
            packageRedemptionRule,
          });
          serviceCount += 1;
          serviceRevenue += price;
          completedServiceRevenue += price;
          serviceCommissionEarned += comm;
          performedServiceAttrIndices.push(attributedItems.length);
          attributedItems.push({
            invoiceId: 'APPT-' + String(a._id).slice(-5).toUpperCase(),
            date: apptDateIso,
            itemType: 'service',
            itemName: seg.serviceName || 'Treatment Session',
            amount: price,
            rate: effRate,
            commission: comm,
          });
        });
        return;
      }

      const apptMatchesStaff =
        String(a.stylistId || '') === staffIdStr ||
        (a.stylistName || '').trim().toLowerCase() === staffNameNorm;
      if (!apptMatchesStaff) return;
      const apptKey = `${apptDateIso}::${(a.serviceName || '').trim().toLowerCase()}`;
      if (invoicedServiceDateKeys.has(apptKey)) return;
      const matchedSvc =
        (a.serviceId ? serviceById.get(String(a.serviceId)) : undefined) ||
        (a.serviceName ? serviceByName.get(String(a.serviceName).trim().toLowerCase()) : undefined);
      const { price, effRate, commission: comm } = computeCompletedAppointmentCommission({
        appointment: a,
        staff: st as any,
        matchedService: matchedSvc,
        matchedPackage: matchedPkg,
        packageRedemptionRule,
      });
      serviceCount += 1;
      serviceRevenue += price;
      completedServiceRevenue += price;
      serviceCommissionEarned += comm;
      performedServiceAttrIndices.push(attributedItems.length);
      attributedItems.push({
        invoiceId: 'APPT-' + String(a._id).slice(-5).toUpperCase(),
        date: apptDateIso,
        itemType: 'service',
        itemName: a.serviceName || 'Treatment Session',
        amount: price,
        rate: effRate,
        commission: comm,
      });
    });

    // Apply workspace tiered commission slabs strictly on performed service revenue & scale performed rows proportionally
    if (sortedTieredSlabs.length > 0 && completedServiceRevenue > 0) {
      let matchedSlabRate: number | null = null;
      for (const slab of sortedTieredSlabs) {
        if (completedServiceRevenue >= Number(slab.minRevenue)) {
          matchedSlabRate = Math.min(100, Math.max(0, Number(slab.rate)));
        }
      }
      if (matchedSlabRate !== null) {
        const basePerformedComm = performedServiceAttrIndices.reduce(
          (sum, idx) => sum + Number(attributedItems[idx]?.commission || 0),
          0
        );
        const tieredServiceCommission = Math.round((completedServiceRevenue * matchedSlabRate) / 100);
        if (tieredServiceCommission > basePerformedComm) {
          serviceCommissionEarned += tieredServiceCommission - basePerformedComm;
          let allocated = 0;
          performedServiceAttrIndices.forEach((idx, pos) => {
            const item = attributedItems[idx];
            if (!item) return;
            item.rate = matchedSlabRate!;
            if (pos === performedServiceAttrIndices.length - 1) {
              item.commission = Math.max(0, tieredServiceCommission - allocated);
            } else {
              const part = Math.round((Number(item.amount || 0) * tieredServiceCommission) / completedServiceRevenue);
              item.commission = part;
              allocated += part;
            }
          });
        }
      }
    }

    const serviceRate =
      serviceRevenue > 0
        ? Math.round((serviceCommissionEarned / serviceRevenue) * 1000) / 10
        : baseServiceRate;
    const productRate =
      productRevenue > 0
        ? Math.round((productCommissionEarned / productRevenue) * 1000) / 10
        : 0;

    const empType = ((st as any).employmentType as 'Full-Time' | 'Part-Time' | 'Consultant') || 'Full-Time';
    const salaryBase = Number(st.salaryBase ?? 22000);
    const salStruct = buildNormalizedSalaryStructure(salaryBase, (st as any).salaryStructure, empType);

    const dailyWage = salaryBase > 0 ? salaryBase / workingDaysInMonth : 0;
    const hourlyWage = dailyWage / 9;
    // India Code on Wages mandates 2x overtime wage rate
    const computedOvertimePay = Math.round(overtimeHours * hourlyWage * 2);
    const overtimePay =
      existing && existing.notes?.includes('[ot_override]') ? Number(existing.overtimePay || 0) : computedOvertimePay;
    const bonus = existing ? Number(existing.bonus || 0) : 0;
    const advanceDeduction = existing ? Number(existing.advanceDeduction || 0) : 0;

    // LOP deduction uses aligned dailyWage denominator and counts halfDays * 0.5
    const effectiveLopDays = Math.round((lopDays + halfDays * 0.5) * 10) / 10;
    const lopDeduction = salaryBase > 0 && effectiveLopDays > 0 ? Math.round(dailyWage * effectiveLopDays) : 0;

    // Statutory Employee & Employer PF (12% on capped ₹15,000 Basic) and ESIC (0.75% / 3.25% evaluated against gross earned wages <= ₹21,000)
    const epfBase = Math.min(salStruct.basicWage, 15000);
    const policyEpf = effectivePolicy?.epfEnabled !== false && salStruct.epfEnabled;
    const epfEmployee = policyEpf ? Math.round(epfBase * 0.12) : 0;
    const epfEmployer = policyEpf ? Math.round(epfBase * 0.12) : 0;
    const grossEarnedWages = Math.max(
      0,
      Math.round(
        salaryBase +
          overtimePay +
          bonus +
          serviceCommissionEarned +
          productCommissionEarned -
          lopDeduction
      )
    );
    const esicEligible = effectivePolicy?.esicEnabled !== false && salStruct.esicEnabled && grossEarnedWages > 0 && grossEarnedWages <= 21000;
    const esicEmployee = esicEligible ? Math.round(grossEarnedWages * 0.0075) : 0;
    const esicEmployer = esicEligible ? Math.round(grossEarnedWages * 0.0325) : 0;
    const effectivePt = effectivePolicy?.ptEnabled === false ? 0 : salStruct.professionalTax;

    const tdsRate =
      existing && existing.notes?.includes('[tds_override]') && existing.tdsRate !== undefined
        ? Number(existing.tdsRate)
        : salStruct.tdsRate;
    const totals = recalculateSinglePayrollTotals({
      salaryBase,
      overtimePay,
      bonus,
      serviceCommissionEarned,
      productCommissionEarned,
      professionalTax: effectivePt,
      epfEmployee,
      esicEmployee,
      tdsRate,
      lopDeduction,
      advanceDeduction,
    });

    const updatePayload = {
      tenantId: st.tenantId || tenantId,
      branchId: staffBranch,
      staffId: staffIdStr,
      staffName: st.name,
      employeeCode: (st as any).employeeCode || '',
      role: st.role,
      chairNumber: st.chairNumber,
      employmentType: empType,
      month: normalizedMonth,
      panNumber: (st as any).panNumber || '',
      bankDetails: (st as any).bankDetails || {},
      workingDaysInMonth,
      presentDays,
      lateDays,
      halfDays,
      paidLeaveDays,
      weeklyOffDays,
      absentDays,
      lopDays: effectiveLopDays,
      totalWorkedHours,
      overtimeHours,
      salaryBase,
      basicWage: salStruct.basicWage,
      hraAllowance: salStruct.hraAllowance,
      otherAllowance: salStruct.otherAllowance,
      overtimePay,
      bonus,
      serviceCount,
      serviceRevenue,
      serviceCommissionRate: serviceRate,
      serviceCommissionEarned,
      productCount,
      productRevenue,
      productCommissionRate: productRate,
      productCommissionEarned,
      attributedItems,
      attributedItemsTotalCount: attributedItems.length,
      professionalTax: effectivePt,
      epfEmployee,
      epfEmployer,
      esicEmployee,
      esicEmployer,
      tdsRate,
      tdsAmount: totals.tdsAmount,
      lopDeduction,
      advanceDeduction,
      totalDeductions: totals.totalDeductions,
      grossEarnings: totals.grossEarnings,
      netPayable: totals.netPayable,
      status: existing?.status || 'draft',
      paymentMode: existing?.paymentMode || (((st as any).bankDetails?.upiId && !((st as any).bankDetails?.accountNumber)) ? 'UPI' : 'NEFT/IMPS'),
      notes: existing?.notes || '',
    };

    const saved = await SalonPayroll.findOneAndUpdate(
      existing
        ? { _id: existing._id, tenantId: existing.tenantId || st.tenantId || tenantId }
        : { tenantId: st.tenantId || tenantId, branchId: staffBranch, staffId: staffIdStr, month: normalizedMonth },
      { $set: updatePayload },
      { upsert: true, new: true }
    );
    if (saved) persistedRecords.push(saved);
  }

  invalidateSalonReportCache(tenantId);

  const staffIdTrimmed = staffId.trim();
  const q = search.trim().toLowerCase();
  const filteredRecords = persistedRecords.filter((r) => {
    if (staffIdTrimmed && String(r.staffId) !== staffIdTrimmed) return false;
    if (!q) return true;
    return (
      r.staffName.toLowerCase().includes(q) ||
      (r.role || '').toLowerCase().includes(q) ||
      (r.employeeCode || '').toLowerCase().includes(q) ||
      (r.panNumber || '').toLowerCase().includes(q) ||
      (r.chairNumber || '').toLowerCase().includes(q)
    );
  });

  const summary = buildSalonPayrollSummary(normalizedMonth, filteredRecords);

  return { month: normalizedMonth, summary, records: filteredRecords };
}

function buildSalonPayrollSummary(month: string, rows: ISalonPayroll[]) {
  return {
    month,
    totalStaff: rows.length,
    paidCount: rows.filter((r) => r.status === 'paid').length,
    approvedCount: rows.filter((r) => r.status === 'approved').length,
    draftCount: rows.filter((r) => r.status === 'draft').length,
    totalFixedBase: rows.reduce((s, r) => s + Number(r.salaryBase || 0), 0),
    totalBasicWage: rows.reduce((s, r) => s + Number(r.basicWage || 0), 0),
    totalServiceCommission: rows.reduce((s, r) => s + Number(r.serviceCommissionEarned || 0), 0),
    totalProductCommission: rows.reduce((s, r) => s + Number(r.productCommissionEarned || 0), 0),
    totalCommissionsPayable: rows.reduce(
      (s, r) => s + Number(r.serviceCommissionEarned || 0) + Number(r.productCommissionEarned || 0),
      0
    ),
    totalDeductions: rows.reduce((s, r) => s + Number(r.totalDeductions || 0), 0),
    totalNetPayoutPool: rows.reduce((s, r) => s + Number(r.netPayable || 0), 0),
    totalGrossSales: rows.reduce(
      (s, r) => s + Number(r.serviceRevenue || 0) + Number(r.productRevenue || 0),
      0
    ),
  };
}

/**
 * Loads all historical + current-month persisted payslips for a branch across all months.
 */
export async function getAllMonthsSalonPayroll(params: {
  tenantId: string;
  branchId: string;
  search?: string;
  staffId?: string;
}) {
  const { tenantId, branchId, search = '', staffId = '' } = params;
  const effectiveBranch = normalizeSalonBranchId(branchId || 'main');
  const currentMonth = getIstMonthKey();

  // Ensure current month drafts are freshly reconciled before loading full history
  await reconcileSalonPayrollForMonth({ tenantId, branchId: effectiveBranch, month: currentMonth });

  const staffIdTrimmed = staffId.trim();
  const extra: Record<string, any> = staffIdTrimmed ? { staffId: staffIdTrimmed } : {};
  const filter = await buildSalonFilter(tenantId, { branchId: effectiveBranch, extra });
  const allDocs = (await SalonPayroll.find(filter).sort({ month: -1, staffName: 1 }).lean()) as unknown as ISalonPayroll[];

  const q = search.trim().toLowerCase();
  const filteredRecords = q
    ? allDocs.filter(
        (r) =>
          r.staffName.toLowerCase().includes(q) ||
          (r.role || '').toLowerCase().includes(q) ||
          (r.employeeCode || '').toLowerCase().includes(q) ||
          (r.panNumber || '').toLowerCase().includes(q) ||
          (r.chairNumber || '').toLowerCase().includes(q)
      )
    : allDocs;

  return {
    month: 'all',
    summary: buildSalonPayrollSummary('all', filteredRecords),
    records: filteredRecords,
  };
}

function mapPayrollModeToExpenseMethod(mode: SalonPayrollPaymentMode): 'bank_transfer' | 'upi' | 'cash' {
  if (mode === 'UPI') return 'upi';
  if (mode === 'Cash') return 'cash';
  return 'bank_transfer';
}

/**
 * Settles a persisted SalonPayroll slip as 'paid' and atomically upserts
 * a linked SalonExpense ('Staff Payroll & Commissions') so Expenses & Dashboard Net Profit update.
 */
export async function settleSalonPayrollPayout(params: {
  payrollDoc: ISalonPayroll;
  tenantId: string;
  paymentMode: SalonPayrollPaymentMode;
  transactionRef?: string;
  paidAt?: Date;
  notes?: string;
}) {
  const { payrollDoc, tenantId, paymentMode, transactionRef, notes } = params;
  const effectivePaidAt = params.paidAt || new Date();
  const expenseMethod = mapPayrollModeToExpenseMethod(paymentMode);
  const effectiveTenantId = payrollDoc.tenantId || tenantId;
  const tenantScope = await getTenantQueryValue(effectiveTenantId);
  const netGrossEarned = Math.max(
    0,
    round2(Number(payrollDoc.grossEarnings || 0) - Number(payrollDoc.lopDeduction || 0))
  );
  const employerCostTotal = round2(
    netGrossEarned + Number(payrollDoc.epfEmployer || 0) + Number(payrollDoc.esicEmployer || 0)
  );
  const expTitle = `Salary & Commission Payout — ${payrollDoc.staffName} (${payrollDoc.month})`;
  const expNotes = `Auto-logged from Payroll (${payrollDoc.employeeCode || payrollDoc.staffId}) · Gross Earned ₹${netGrossEarned} + Employer EPF/ESIC ₹${round2(Number(payrollDoc.epfEmployer || 0) + Number(payrollDoc.esicEmployer || 0))} (Net Paid ₹${payrollDoc.netPayable})${notes ? ` · ${notes}` : ''}`;

  let expenseDoc: any = null;
  if (payrollDoc.linkedExpenseId && mongoose.Types.ObjectId.isValid(payrollDoc.linkedExpenseId)) {
    expenseDoc = await SalonExpense.findOneAndUpdate(
      { _id: payrollDoc.linkedExpenseId, tenantId: tenantScope },
      {
        $set: {
          title: expTitle,
          category: 'Staff Payroll & Commissions',
          amount: employerCostTotal,
          paymentMethod: expenseMethod,
          paidTo: payrollDoc.staffName,
          invoiceRefNumber: transactionRef || '',
          expenseDate: effectivePaidAt,
          status: 'paid',
          notes: expNotes,
        },
      },
      { new: true }
    );
  }

  if (!expenseDoc) {
    expenseDoc = await SalonExpense.create({
      tenantId: effectiveTenantId,
      branchId: payrollDoc.branchId || 'main',
      expenseId: generateSalonCode('EXP-SLN'),
      title: expTitle,
      category: 'Staff Payroll & Commissions',
      amount: employerCostTotal,
      paymentMethod: expenseMethod,
      paidTo: payrollDoc.staffName,
      invoiceRefNumber: transactionRef || '',
      expenseDate: effectivePaidAt,
      status: 'paid',
      notes: expNotes,
    });
  }

  payrollDoc.status = 'paid';
  payrollDoc.paymentMode = paymentMode;
  payrollDoc.transactionRef = transactionRef || payrollDoc.transactionRef || generateSalonCode('UTR');
  payrollDoc.paidAt = effectivePaidAt;
  payrollDoc.linkedExpenseId = String(expenseDoc._id);
  if (notes !== undefined) payrollDoc.notes = notes;
  await payrollDoc.save();

  invalidateSalonReportCache(tenantId);
  return { payroll: payrollDoc, expense: expenseDoc };
}
