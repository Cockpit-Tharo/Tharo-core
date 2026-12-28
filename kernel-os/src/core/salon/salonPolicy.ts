import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import SalonSettings from '../../models/salon/SalonSettings';
import { getTenantQueryValue, normalizeSalonBranchId, resolveMongoTenantId } from './salonHelpers';

export interface ISalonPolicy {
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
  staffWhatsAppBot: {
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
  };
}

export const DEFAULT_SALON_POLICY: ISalonPolicy = {
  // 1. POS & Anti-Theft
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

  // 2. Commission & Payroll
  commissionBasis: 'net_ex_gst',
  packageRedemptionCommissionRule: 'prorated',
  tieredSlabs: [],
  retailCommissionRate: 10,
  epfEnabled: true,
  esicEnabled: true,
  ptEnabled: true,
  attendanceGraceMinutes: 15,

  // 3. Booking & Safety
  selfBookMinLeadMinutes: 120,
  selfBookMaxDaysAhead: 60,
  allowMultiServiceCart: true,
  autoBufferMinutes: 0,
  highTicketDepositThreshold: 3000,
  highTicketDepositPct: 25,
  cancellationForfeitHours: 24,
  requireConsentForChemical: false,

  // 4. CRM, Loyalty & Anti-Leak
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

  // 5. Inventory & Supply
  valuationMethod: 'FEFO',
  expiryAlertDays: 30,
  backbarAutoDeductOn: 'complete_appointment',
  autoDraftPoOnLowStock: false,

  // 6. Upper Bar & Pipo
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

  // 7. White-Label & Security
  customBookingDomain: '',
  brandAccentHex: '#25D366',
  sharedDeskIdleLockHours: 8,
  cashRegisterIpAllowlist: [],

  // 8. Staff WhatsApp Self-Service Bot (Salon OS Only)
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

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function isValidTimeHHMM(val: unknown): val is string {
  return typeof val === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());
}

/**
 * Sanitizes a partial Salon governance policy update against strict numeric bounds and enums.
 * Preserves existing values for unspecified keys when `base` is provided.
 */
export function sanitizeSalonPolicyPatch(
  raw: unknown,
  base: Partial<ISalonPolicy> = {}
): Partial<ISalonPolicy> {
  if (!raw || typeof raw !== 'object') return { ...base };
  const input = raw as Record<string, any>;
  const next: Partial<ISalonPolicy> = { ...base };

  // 1. POS & Anti-Theft
  if (input.defaultGstSlab !== undefined) {
    const slab = Number(input.defaultGstSlab);
    if ([0, 5, 12, 18, 28].includes(slab)) {
      next.defaultGstSlab = slab as ISalonPolicy['defaultGstSlab'];
    }
  }
  if (input.taxInclusiveDefault !== undefined) {
    next.taxInclusiveDefault = Boolean(input.taxInclusiveDefault);
  }
  if (input.roleMaxDiscountPct && typeof input.roleMaxDiscountPct === 'object') {
    const prev = next.roleMaxDiscountPct || DEFAULT_SALON_POLICY.roleMaxDiscountPct;
    next.roleMaxDiscountPct = {
      cashier: clampNum(input.roleMaxDiscountPct.cashier, 0, 100, prev.cashier),
      manager: clampNum(input.roleMaxDiscountPct.manager, 0, 100, prev.manager),
    };
  }
  if (input.requireVoidRefundReason !== undefined) {
    next.requireVoidRefundReason = Boolean(input.requireVoidRefundReason);
  }
  if (input.tipPromptEnabled !== undefined) {
    next.tipPromptEnabled = Boolean(input.tipPromptEnabled);
  }
  if (Array.isArray(input.tipPresets)) {
    const presets = input.tipPresets
      .map((n: unknown) => Math.round(Number(n)))
      .filter((n: number) => Number.isFinite(n) && n >= 0 && n <= 100)
      .slice(0, 6);
    next.tipPresets = presets;
  }
  if (['direct', 'pooled', 'none'].includes(String(input.tipPoolingMode || ''))) {
    next.tipPoolingMode = input.tipPoolingMode;
  }
  if (input.roundOffCash !== undefined) {
    next.roundOffCash = Boolean(input.roundOffCash);
  }
  if (input.autoSendWhatsappReceipt !== undefined) {
    next.autoSendWhatsappReceipt = Boolean(input.autoSendWhatsappReceipt);
  }
  if (input.receiptLogoUrl !== undefined) {
    next.receiptLogoUrl = String(input.receiptLogoUrl || '').trim().slice(0, 500);
  }

  // 2. Commission & Payroll
  if (['gross', 'net_ex_gst', 'net_of_backbar'].includes(String(input.commissionBasis || ''))) {
    next.commissionBasis = input.commissionBasis;
  }
  if (['zero', 'prorated', 'full_menu'].includes(String(input.packageRedemptionCommissionRule || ''))) {
    next.packageRedemptionCommissionRule = input.packageRedemptionCommissionRule;
  }
  if (Array.isArray(input.tieredSlabs)) {
    const slabs = input.tieredSlabs
      .map((s: any) => ({
        minRevenue: Math.max(0, Number(s?.minRevenue ?? 0)),
        rate: clampNum(s?.rate, 0, 100, 0),
      }))
      .filter((s: { minRevenue: number; rate: number }) => Number.isFinite(s.minRevenue) && s.rate >= 0)
      .sort((a: { minRevenue: number }, b: { minRevenue: number }) => a.minRevenue - b.minRevenue)
      .slice(0, 20);
    next.tieredSlabs = slabs;
  }
  if (input.retailCommissionRate !== undefined) {
    next.retailCommissionRate = clampNum(input.retailCommissionRate, 0, 100, DEFAULT_SALON_POLICY.retailCommissionRate);
  }
  if (input.epfEnabled !== undefined) next.epfEnabled = Boolean(input.epfEnabled);
  if (input.esicEnabled !== undefined) next.esicEnabled = Boolean(input.esicEnabled);
  if (input.ptEnabled !== undefined) next.ptEnabled = Boolean(input.ptEnabled);
  if (input.attendanceGraceMinutes !== undefined) {
    next.attendanceGraceMinutes = Math.round(clampNum(input.attendanceGraceMinutes, 0, 120, DEFAULT_SALON_POLICY.attendanceGraceMinutes));
  }

  // 3. Booking & Safety
  if (input.selfBookMinLeadMinutes !== undefined) {
    next.selfBookMinLeadMinutes = Math.round(clampNum(input.selfBookMinLeadMinutes, 0, 10080, DEFAULT_SALON_POLICY.selfBookMinLeadMinutes));
  }
  if (input.selfBookMaxDaysAhead !== undefined) {
    next.selfBookMaxDaysAhead = Math.round(clampNum(input.selfBookMaxDaysAhead, 1, 365, DEFAULT_SALON_POLICY.selfBookMaxDaysAhead));
  }
  if (input.allowMultiServiceCart !== undefined) {
    next.allowMultiServiceCart = Boolean(input.allowMultiServiceCart);
  }
  if (input.autoBufferMinutes !== undefined) {
    next.autoBufferMinutes = Math.round(clampNum(input.autoBufferMinutes, 0, 120, DEFAULT_SALON_POLICY.autoBufferMinutes));
  }
  if (input.highTicketDepositThreshold !== undefined) {
    next.highTicketDepositThreshold = Math.max(0, Number(input.highTicketDepositThreshold) || 0);
  }
  if (input.highTicketDepositPct !== undefined) {
    next.highTicketDepositPct = clampNum(input.highTicketDepositPct, 0, 100, DEFAULT_SALON_POLICY.highTicketDepositPct);
  }
  if (input.cancellationForfeitHours !== undefined) {
    next.cancellationForfeitHours = Math.round(clampNum(input.cancellationForfeitHours, 0, 168, DEFAULT_SALON_POLICY.cancellationForfeitHours));
  }
  if (input.requireConsentForChemical !== undefined) {
    next.requireConsentForChemical = Boolean(input.requireConsentForChemical);
  }

  // 4. CRM, Loyalty & Anti-Leak
  if (input.pointsEarnPer100Inr !== undefined) {
    next.pointsEarnPer100Inr = clampNum(input.pointsEarnPer100Inr, 0, 100, DEFAULT_SALON_POLICY.pointsEarnPer100Inr);
  }
  if (input.pointsBurnValueInr !== undefined) {
    next.pointsBurnValueInr = clampNum(input.pointsBurnValueInr, 0.1, 100, DEFAULT_SALON_POLICY.pointsBurnValueInr);
  }
  if (input.pointsExpiryDays !== undefined) {
    next.pointsExpiryDays = Math.round(clampNum(input.pointsExpiryDays, 30, 3650, DEFAULT_SALON_POLICY.pointsExpiryDays));
  }
  if (input.maxPointsRedeemPct !== undefined) {
    next.maxPointsRedeemPct = clampNum(input.maxPointsRedeemPct, 0, 100, DEFAULT_SALON_POLICY.maxPointsRedeemPct);
  }
  if (input.tierThresholds && typeof input.tierThresholds === 'object') {
    const prev = next.tierThresholds || DEFAULT_SALON_POLICY.tierThresholds;
    next.tierThresholds = {
      silver: Math.max(0, Number(input.tierThresholds.silver ?? prev.silver) || 0),
      gold: Math.max(0, Number(input.tierThresholds.gold ?? prev.gold) || 0),
      platinum: Math.max(0, Number(input.tierThresholds.platinum ?? prev.platinum) || 0),
    };
  }
  if (input.tierAutoDiscounts && typeof input.tierAutoDiscounts === 'object') {
    const prev = next.tierAutoDiscounts || DEFAULT_SALON_POLICY.tierAutoDiscounts;
    next.tierAutoDiscounts = {
      silver: clampNum(input.tierAutoDiscounts.silver, 0, 100, prev.silver),
      gold: clampNum(input.tierAutoDiscounts.gold, 0, 100, prev.gold),
      platinum: clampNum(input.tierAutoDiscounts.platinum, 0, 100, prev.platinum),
    };
  }
  if (input.maskCustomerPhoneForNonAdmin !== undefined) {
    next.maskCustomerPhoneForNonAdmin = Boolean(input.maskCustomerPhoneForNonAdmin);
  }
  if (input.restrictCsvExportToAdmins !== undefined) {
    next.restrictCsvExportToAdmins = Boolean(input.restrictCsvExportToAdmins);
  }
  if (input.alertOwnerOnBulkUnmask !== undefined) {
    if (typeof input.alertOwnerOnBulkUnmask === 'object' && input.alertOwnerOnBulkUnmask !== null) {
      next.alertOwnerOnBulkUnmask = Boolean(input.alertOwnerOnBulkUnmask.enabled ?? true);
      if (input.alertOwnerOnBulkUnmask.threshold !== undefined) {
        next.bulkUnmaskAlertThreshold = Math.round(
          clampNum(input.alertOwnerOnBulkUnmask.threshold, 1, 500, DEFAULT_SALON_POLICY.bulkUnmaskAlertThreshold)
        );
      }
    } else if (typeof input.alertOwnerOnBulkUnmask === 'number') {
      next.alertOwnerOnBulkUnmask = input.alertOwnerOnBulkUnmask > 0;
      if (input.alertOwnerOnBulkUnmask > 0) {
        next.bulkUnmaskAlertThreshold = Math.round(clampNum(input.alertOwnerOnBulkUnmask, 1, 500, 5));
      }
    } else {
      next.alertOwnerOnBulkUnmask = Boolean(input.alertOwnerOnBulkUnmask);
    }
  }
  if (input.bulkUnmaskAlertThreshold !== undefined) {
    next.bulkUnmaskAlertThreshold = Math.round(
      clampNum(input.bulkUnmaskAlertThreshold, 1, 500, DEFAULT_SALON_POLICY.bulkUnmaskAlertThreshold)
    );
  }

  // 5. Inventory & Supply
  if (['FEFO', 'FIFO', 'WAC'].includes(String(input.valuationMethod || '').toUpperCase())) {
    next.valuationMethod = String(input.valuationMethod).toUpperCase() as ISalonPolicy['valuationMethod'];
  }
  if (input.expiryAlertDays !== undefined) {
    const d = Number(input.expiryAlertDays);
    if ([30, 60, 90].includes(d)) {
      next.expiryAlertDays = d as ISalonPolicy['expiryAlertDays'];
    }
  }
  if (['complete_appointment', 'invoice_settled'].includes(String(input.backbarAutoDeductOn || ''))) {
    next.backbarAutoDeductOn = input.backbarAutoDeductOn;
  }
  if (input.autoDraftPoOnLowStock !== undefined) {
    next.autoDraftPoOnLowStock = Boolean(input.autoDraftPoOnLowStock);
  }

  // 6. Upper Bar & Pipo
  if (input.whatsappQuietHours && typeof input.whatsappQuietHours === 'object') {
    const prev = next.whatsappQuietHours || DEFAULT_SALON_POLICY.whatsappQuietHours;
    next.whatsappQuietHours = {
      enabled: input.whatsappQuietHours.enabled !== undefined ? Boolean(input.whatsappQuietHours.enabled) : prev.enabled,
      start: isValidTimeHHMM(input.whatsappQuietHours.start) ? input.whatsappQuietHours.start.trim() : prev.start,
      end: isValidTimeHHMM(input.whatsappQuietHours.end) ? input.whatsappQuietHours.end.trim() : prev.end,
      timezone: String(input.whatsappQuietHours.timezone || prev.timezone || 'Asia/Kolkata').trim().slice(0, 80),
    };
  }
  if (input.notificationTemplateMap && typeof input.notificationTemplateMap === 'object') {
    const prev = next.notificationTemplateMap || DEFAULT_SALON_POLICY.notificationTemplateMap;
    const keys = Object.keys(DEFAULT_SALON_POLICY.notificationTemplateMap) as Array<keyof ISalonPolicy['notificationTemplateMap']>;
    const cleanMap = { ...prev };
    for (const k of keys) {
      if (input.notificationTemplateMap[k] !== undefined) {
        cleanMap[k] = String(input.notificationTemplateMap[k] || '').trim().slice(0, 120);
      }
    }
    next.notificationTemplateMap = cleanMap;
  }
  if (input.pipoConfirmLockHighRisk !== undefined) {
    next.pipoConfirmLockHighRisk = Boolean(input.pipoConfirmLockHighRisk);
  }
  if (['warm_luxury', 'concise_desk', 'formal_clinical'].includes(String(input.pipoTonePreset || ''))) {
    next.pipoTonePreset = input.pipoTonePreset;
  }

  // 7. White-Label & Security
  if (input.customBookingDomain !== undefined) {
    next.customBookingDomain = String(input.customBookingDomain || '').trim().toLowerCase().slice(0, 200);
  }
  if (input.brandAccentHex !== undefined) {
    const hex = String(input.brandAccentHex || '').trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(hex)) {
      next.brandAccentHex = hex;
    }
  }
  if (input.sharedDeskIdleLockHours !== undefined) {
    next.sharedDeskIdleLockHours = clampNum(input.sharedDeskIdleLockHours, 0.25, 72, DEFAULT_SALON_POLICY.sharedDeskIdleLockHours);
  }
  if (Array.isArray(input.cashRegisterIpAllowlist)) {
    next.cashRegisterIpAllowlist = input.cashRegisterIpAllowlist
      .map((ip: unknown) => String(ip || '').trim())
      .filter(Boolean)
      .slice(0, 50);
  }

  // 8. Staff WhatsApp Self-Service Bot (Salon OS Only)
  if (input.staffWhatsAppBot && typeof input.staffWhatsAppBot === 'object') {
    const prevBot = next.staffWhatsAppBot || DEFAULT_SALON_POLICY.staffWhatsAppBot;
    const rawTriggers =
      input.staffWhatsAppBot.triggers && typeof input.staffWhatsAppBot.triggers === 'object'
        ? input.staffWhatsAppBot.triggers
        : {};
    const triggerKeys = Object.keys(DEFAULT_SALON_POLICY.staffWhatsAppBot.triggers) as Array<
      keyof ISalonPolicy['staffWhatsAppBot']['triggers']
    >;
    const cleanTriggers = { ...prevBot.triggers };
    for (const key of triggerKeys) {
      if (rawTriggers[key] !== undefined) {
        cleanTriggers[key] = Boolean(rawTriggers[key]);
      }
    }
    // Always keep 'menu' enabled when the bot itself is enabled? Respect explicit toggle cleanly.
    next.staffWhatsAppBot = {
      enabled:
        input.staffWhatsAppBot.enabled !== undefined
          ? Boolean(input.staffWhatsAppBot.enabled)
          : prevBot.enabled,
      suppressClientSlaAndAi:
        input.staffWhatsAppBot.suppressClientSlaAndAi !== undefined
          ? Boolean(input.staffWhatsAppBot.suppressClientSlaAndAi)
          : prevBot.suppressClientSlaAndAi,
      // Strict anti-leak invariant: client phone numbers are never disclosed to roster staff via WhatsApp Bot.
      hideClientPhoneNumbers: true,
      triggers: cleanTriggers,
    };
  }

  return next;
}

/**
 * Merges DEFAULT_SALON_POLICY -> tenantPolicy -> branchPolicyOverride cleanly into a complete ISalonPolicy.
 */
export function mergeSalonPolicyHierarchy(
  tenantPolicy?: Partial<ISalonPolicy> | null,
  branchPolicy?: Partial<ISalonPolicy> | null
): ISalonPolicy {
  const tp = (tenantPolicy || {}) as Partial<ISalonPolicy>;
  const bp = (branchPolicy || {}) as Partial<ISalonPolicy>;

  return {
    ...DEFAULT_SALON_POLICY,
    ...tp,
    ...bp,
    roleMaxDiscountPct: {
      ...DEFAULT_SALON_POLICY.roleMaxDiscountPct,
      ...(tp.roleMaxDiscountPct || {}),
      ...(bp.roleMaxDiscountPct || {}),
    },
    tipPresets: Array.isArray(bp.tipPresets)
      ? bp.tipPresets
      : Array.isArray(tp.tipPresets)
      ? tp.tipPresets
      : DEFAULT_SALON_POLICY.tipPresets,
    tieredSlabs: Array.isArray(bp.tieredSlabs)
      ? bp.tieredSlabs
      : Array.isArray(tp.tieredSlabs)
      ? tp.tieredSlabs
      : DEFAULT_SALON_POLICY.tieredSlabs,
    tierThresholds: {
      ...DEFAULT_SALON_POLICY.tierThresholds,
      ...(tp.tierThresholds || {}),
      ...(bp.tierThresholds || {}),
    },
    tierAutoDiscounts: {
      ...DEFAULT_SALON_POLICY.tierAutoDiscounts,
      ...(tp.tierAutoDiscounts || {}),
      ...(bp.tierAutoDiscounts || {}),
    },
    whatsappQuietHours: {
      ...DEFAULT_SALON_POLICY.whatsappQuietHours,
      ...(tp.whatsappQuietHours || {}),
      ...(bp.whatsappQuietHours || {}),
    },
    notificationTemplateMap: {
      ...DEFAULT_SALON_POLICY.notificationTemplateMap,
      ...(tp.notificationTemplateMap || {}),
      ...(bp.notificationTemplateMap || {}),
    },
    cashRegisterIpAllowlist: Array.isArray(bp.cashRegisterIpAllowlist)
      ? bp.cashRegisterIpAllowlist
      : Array.isArray(tp.cashRegisterIpAllowlist)
      ? tp.cashRegisterIpAllowlist
      : DEFAULT_SALON_POLICY.cashRegisterIpAllowlist,
    staffWhatsAppBot: {
      enabled:
        bp.staffWhatsAppBot?.enabled ??
        tp.staffWhatsAppBot?.enabled ??
        DEFAULT_SALON_POLICY.staffWhatsAppBot.enabled,
      suppressClientSlaAndAi:
        bp.staffWhatsAppBot?.suppressClientSlaAndAi ??
        tp.staffWhatsAppBot?.suppressClientSlaAndAi ??
        DEFAULT_SALON_POLICY.staffWhatsAppBot.suppressClientSlaAndAi,
      hideClientPhoneNumbers: true,
      triggers: {
        ...DEFAULT_SALON_POLICY.staffWhatsAppBot.triggers,
        ...(tp.staffWhatsAppBot?.triggers || {}),
        ...(bp.staffWhatsAppBot?.triggers || {}),
      },
    },
  };
}

/**
 * Resolves the effective Salon governance policy for a tenant and branch,
 * layering DEFAULT_SALON_POLICY <- Tenant.settings.salonPolicy <- SalonSettings.salonPolicy.
 */
export async function resolveEffectiveSalonPolicy(
  tenantId: string,
  branchId?: string
): Promise<ISalonPolicy> {
  const effBranch = normalizeSalonBranchId(branchId || 'main');
  const [{ mongoTenantId }, tenantScope] = await Promise.all([
    resolveMongoTenantId(tenantId),
    getTenantQueryValue(tenantId),
  ]);

  const [tenantDoc, branchSettings] = await Promise.all([
    mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)
      ? Tenant.findById(mongoTenantId).select('settings.salonPolicy settings.defaultCapacityCount settings.defaultSlotDurationMinutes').lean()
      : Promise.resolve(null),
    effBranch && effBranch !== 'all'
      ? SalonSettings.findOne({ tenantId: tenantScope, branchId: effBranch }).select('salonPolicy').lean().catch(() => null)
      : Promise.resolve(null),
  ]);

  return mergeSalonPolicyHierarchy(
    (tenantDoc as any)?.settings?.salonPolicy || null,
    (branchSettings as any)?.salonPolicy || null
  );
}

/**
 * Deferred governance keys that currently persist metadata only (surfaced honestly in Settings UI as "Coming Soon").
 */
export const UNIMPLEMENTED_SALON_POLICY_KEYS = [
  'tipPromptEnabled',
  'tipPresets',
  'tipPoolingMode',
  'autoBufferMinutes',
  'highTicketDepositThreshold',
  'highTicketDepositPct',
  'cancellationForfeitHours',
  'pointsExpiryDays',
  'backbarAutoDeductOn',
  'autoDraftPoOnLowStock',
  'pipoConfirmLockHighRisk',
  'pipoTonePreset',
  'customBookingDomain',
  'brandAccentHex',
  'sharedDeskIdleLockHours',
  'cashRegisterIpAllowlist',
  'maskCustomerPhoneForNonAdmin',
] as const;

export type UnimplementedSalonPolicyKey = (typeof UNIMPLEMENTED_SALON_POLICY_KEYS)[number];

/**
 * Safe canonical entrypoint for resolving effective Salon governance policy across routes and engines.
 */
export async function getEffectiveSalonPolicy(
  tenantId: string,
  branchId?: string
): Promise<ISalonPolicy> {
  try {
    return await resolveEffectiveSalonPolicy(tenantId, branchId);
  } catch {
    return mergeSalonPolicyHierarchy(null, null);
  }
}
