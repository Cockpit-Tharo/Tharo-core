import { Router, Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import multer from 'multer';
import SalonSettings from '../../models/salon/SalonSettings';
import SalonStaffBotLog from '../../models/salon/SalonStaffBotLog';
import { requireAuth, requireRole, enforceTenantScope, requireTenantEntitlement } from '../auth/authMiddleware';
import { appendPublicLinkToken, enforcePublicLinkAccess, extractPublicLinkToken, signPublicLinkToken, verifyPublicLinkToken } from '../security/publicLinkToken';
import { safeAxiosRequest, safeFollowGet, SsrfBlockedError } from '../security/safeHttpClient';
import { uploadDirectBufferToR2, uploadDirectBufferToR2WithKey, getPresignedR2ReadUrl } from '../media/r2StorageService';
import { recordCustomerPhoneUnmask } from '../logging/CustomerUnmaskAudit';
import {
  getEffectiveSalonPolicy,
  mergeSalonPolicyHierarchy,
  resolveEffectiveSalonPolicy,
  sanitizeSalonPolicyPatch,
} from './salonPolicy';
import { SalonAdapter } from '../../adapters/salon/SalonAdapter';
import {
  buildSalonFilter,
  dispatchSalonWhatsApp,
  extractBranchId,
  findInvertedHalfDayHoliday,
  generateSalonCode,
  getIstDateKey,
  getIstDayBounds,
  getIstMonthKey,
  getPublicAppBaseUrl,
  getTenantQueryValue,
  isDemoTenantId,
  isPrimarySalonBranchId,
  normalizeHolidaysInput,
  normalizeIndianPhone,
  normalizeSalonBranchId,
  pickAllowedFields,
  resolveMongoTenantId,
  checkSalonDateClosure,
  getOrCreateSalonSettings,
} from './salonHelpers';
import { syncSalonClientToCustomer, findSalonClientByPhoneOrId, findCustomerByPhoneOrIdForSalon } from './salonCustomerSyncService';
import { triggerWorkflowsForEvent } from '../automation/workflowEngine';
import { settleSalonInvoiceSideEffects } from './salonInvoiceSettlement';
import { invalidateSalonReportCache } from './salonReportService';
import {
  loadSalonTenantCapabilities,
  requireSalonPlanFeature,
  resolveSalonPersonaContext,
  requireSalonRoleOrPersona,
  blockExplicitSalonPersonas,
  invalidateSalonTierCache,
  invalidateSalonPersonaCache,
} from './salonTierAndRoleGuards';
import { buildEntitlementsForPlanTier, normalizeCanonicalPlanTier } from '../billing/planCatalog';
import {
  createCashfreeOrder,
  createCashfreePaymentLink,
  getCashfreeCredentials,
  verifyCashfreeOrderStatus,
} from '../../connectors/payments/cashfreeConnector';
import {
  createRazorpayOrder,
  createRazorpayPaymentLink,
  getRazorpayCredentials,
  verifyRazorpayPaymentSignature,
} from '../../connectors/payments/razorpayConnector';
import systemLogService from '../logging/systemLogService';
import SalonService from '../../models/salon/SalonService';
import SalonClient from '../../models/salon/SalonClient';
import SalonAppointment from '../../models/salon/SalonAppointment';
import SalonStaff from '../../models/salon/SalonStaff';
import SalonAttendance from '../../models/salon/SalonAttendance';
import SalonPayroll from '../../models/salon/SalonPayroll';
import {
  buildNormalizedSalaryStructure,
  computeCompletedAppointmentCommission,
  computeLineItemCommission,
  computeShiftHoursDuration,
  computeWorkedAndOvertimeHours,
  evaluateClockInPunctuality,
  recalculateSinglePayrollTotals,
  reconcileSalonPayrollForMonth,
  getAllMonthsSalonPayroll,
  reconcileStaffLeaveLedger,
  resolveProductRetailCommissionRate,
  resolveStaffServiceCommissionRate,
  sanitizeStaffCommissionRules,
  settleSalonPayrollPayout,
} from './salonStaffPayrollEngine';
import SalonProduct from '../../models/salon/SalonProduct';
import SalonInventoryBatch from '../../models/salon/SalonInventoryBatch';
import SalonInventorySettings from '../../models/salon/SalonInventorySettings';
import SalonStockMovement from '../../models/salon/SalonStockMovement';
import SalonPurchaseOrder from '../../models/salon/SalonPurchaseOrder';
import SalonStockAudit from '../../models/salon/SalonStockAudit';
import {
  computeWeightedAverageCost,
  deductAppointmentBackbarConsumables,
  deductServiceRecipeConsumables,
  recordSalonStockMovement,
  registerSalonInventorySubRoutes,
  restockRefundedInvoiceItems,
  validateRetailCheckoutAvailability,
} from './salonInventoryRoutes';
import {
  calculateBatchHierarchy,
  calculateLandedCostPerPiece,
  calculateRetailEconomics,
  computePortfolioStatistics,
  depleteProductBatches,
  ensureOpeningBatchForProduct,
  extractTaxBreakdown,
  getResolvedInventorySettings,
  inferNetContentFromVolume,
  normalizeSettingsDoc,
  refreshServicesProductLoadForProduct,
  round2,
  round4,
  syncProductRollupFromBatches,
} from './salonInventoryAccounting';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonExpense from '../../models/salon/SalonExpense';
import SalonCashShift from '../../models/salon/SalonCashShift';
import SalonWaitlist from '../../models/salon/SalonWaitlist';
import SalonPackageTemplate from '../../models/salon/SalonPackage';
import SalonCoupon, { ISalonCoupon, CouponApplicableScope } from '../../models/salon/SalonCoupon';
import SalonGiftCard from '../../models/salon/SalonGiftCard';
import { SalonFormTemplate, SalonFormSubmission } from '../../models/salon/SalonDigitalForm';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import Tenant, { isSmallSeedMode, normalizeDemoSize, invalidateTenantCache } from '../tenant/Tenant';
import {
  seedSalonDataset,
  ensureSecondaryCatalogSalonBranch,
  clearSecondarySalonBranchSeedCache,
} from '../seed/salonSeed';
import { broadcastRealtimeEvent } from '../events/pusherService';
import {
  sendWhatsAppSmartMessage,
  BookingCompletionAction
} from '../messaging/smartInterceptor';
import {
  buildSalonWorkflowContext,
  dispatchSalonBookingConfirmationAndReminder,
  dispatchSalonCancelledNotification,
  dispatchSalonCompletionWorkflow,
  dispatchSalonRescheduledAndSyncReminder,
} from './salonMessagingWorkflows';
import ScheduledMessage from '../queue/ScheduledMessage';
import { buildTimeScopeWindow, getIstComponents, isDateInRange, makeIstDate, normalizeWidgetTimeScope } from '../analytics/timeScopeBuckets';
import { normalizeReportScope } from '../analytics/reportTimeWindows';
import { SalonReportSectionId } from '../analytics/reportTypes';
import {
  ALL_SALON_REPORT_SECTIONS,
  generateSalonReport,
  verifySalonReportAccess,
} from './salonReportService';
import User from '../auth/User';
import Membership from '../auth/Membership';
import UserSession from '../auth/UserSession';
import { invalidateAuthStatusCache } from '../auth/authMiddleware';
import { terminateUserTenantStreams } from '../events/realtimeEventHub';
import { buildSalonGreetingBenchmarks } from './salonGreetingBenchmarks';

const isDescriptiveAllergyPositive = (val: unknown): boolean => {
  if (val === true) return true;
  if (val === false || val === null || val === undefined) return false;
  const normalized = String(val).trim().toLowerCase();
  return !['no', 'none', 'nil', 'n/a', 'false', ''].includes(normalized);
};

async function checkSalonClientDoubleBooking(params: {
  tenantScope: string | { $in: string[] };
  clientId?: string;
  clientPhone?: string;
  startDt: Date;
  endDt: Date;
  excludeAppointmentId?: any;
}): Promise<boolean> {
  const cleanPhone = params.clientPhone
    ? normalizeIndianPhone(String(params.clientPhone)) || String(params.clientPhone).trim()
    : '';
  const digits = cleanPhone.replace(/\D/g, '');
  const tail10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const matchOr: any[] = [];
  if (params.clientId && String(params.clientId).trim()) {
    matchOr.push({ clientId: String(params.clientId).trim() });
  }
  if (cleanPhone) {
    matchOr.push({ clientPhone: cleanPhone });
  }
  if (tail10 && tail10.length >= 8) {
    matchOr.push({ clientPhone: { $regex: `${escapeRegex(tail10)}$` } });
  }
  if (matchOr.length === 0) return false;

  const query: Record<string, any> = {
    tenantId: params.tenantScope,
    status: { $nin: ['cancelled', 'no_show', 'completed'] },
    scheduledTime: { $lt: params.endDt },
    $or: matchOr,
  };
  if (params.excludeAppointmentId) {
    query._id = { $ne: params.excludeAppointmentId };
  }
  const candidates = await SalonAppointment.find(query).lean();
  return candidates.some((a: any) => {
    const existingEnd = a.endTime
      ? new Date(a.endTime)
      : new Date(new Date(a.scheduledTime).getTime() + Number(a.durationMinutes || 45) * 60000);
    return new Date(a.scheduledTime) < params.endDt && existingEnd > params.startDt;
  });
}

async function revokeSalonStaffUserAccess(tenantId: string, staffDoc: any): Promise<void> {
  if (!staffDoc) return;
  const { mongoTenantId } = await resolveMongoTenantId(tenantId);
  if (!mongoTenantId || !mongoose.Types.ObjectId.isValid(mongoTenantId)) return;

  const emailNorm = staffDoc.email ? String(staffDoc.email).trim().toLowerCase() : '';
  const cleanPhone = staffDoc.phone ? normalizeIndianPhone(String(staffDoc.phone)) : '';
  const userOr: any[] = [];
  if (emailNorm) userOr.push({ email: emailNorm });
  if (cleanPhone) userOr.push({ phone: cleanPhone });
  if (userOr.length === 0) return;

  const matchedUsers = await User.find({ $or: userOr }).select('_id role tenantId isActive refreshTokenHash');
  for (const userDoc of matchedUsers) {
    const uid = userDoc._id.toString();
    const mem = await Membership.findOne({ userId: uid, tenantId: mongoTenantId, status: 'active' });
    const belongsLegacy = userDoc.tenantId && String(userDoc.tenantId) === mongoTenantId;
    if (!mem && !belongsLegacy) continue;
    if (mem && mem.role === 'owner') continue;

    if (mem) {
      mem.status = 'revoked';
      mem.revokedAt = new Date();
      await mem.save().catch(() => {});
    }
    await UserSession.updateMany(
      { userId: uid, tenantId: mongoTenantId, revokedAt: null },
      { $set: { revokedAt: new Date() } }
    ).catch(() => {});
    terminateUserTenantStreams(mongoTenantId, uid);
    invalidateAuthStatusCache({ userId: uid, tenantId: mongoTenantId });

    const remainingCount = await Membership.countDocuments({ userId: uid, status: 'active' });
    if (remainingCount === 0 && userDoc.role !== 'SUPER_ADMIN') {
      userDoc.isActive = false;
      userDoc.refreshTokenHash = undefined;
      await userDoc.save().catch(() => {});
    }
  }
}

const NON_EMPTY_SEED_MEMO_TTL_MS = 10 * 60 * 1000;
const nonEmptySeedMemo = new Map<string, number>();

function isSeedCheckMemoizedNonEmpty(collection: string, tenantKey: string): boolean {
  const exp = nonEmptySeedMemo.get(`${collection}:${tenantKey}`);
  if (!exp) return false;
  if (Date.now() > exp) {
    nonEmptySeedMemo.delete(`${collection}:${tenantKey}`);
    return false;
  }
  return true;
}

function markSeedCheckNonEmpty(collection: string, tenantKey: string): void {
  if (nonEmptySeedMemo.size > 4000) {
    const first = nonEmptySeedMemo.keys().next().value;
    if (first) nonEmptySeedMemo.delete(first);
  }
  nonEmptySeedMemo.set(`${collection}:${tenantKey}`, Date.now() + NON_EMPTY_SEED_MEMO_TTL_MS);
}

const router = Router();

/**
 * Enriches salon operational records with live client membershipTier from SalonClient
 * using clientId first, falling back to last-10-digit normalized clientPhone.
 */
async function attachClientMembershipTiers<T extends Record<string, any>>(
  tenantId: string,
  items: T[]
): Promise<Array<T & { membershipTier?: string }>> {
  if (!Array.isArray(items) || items.length === 0) return items;
  try {
    const tenantScope = await getTenantQueryValue(tenantId);
    const clients = await SalonClient.find({ tenantId: tenantScope })
      .select('_id phone membershipTier')
      .lean();
    const byId = new Map<string, string>();
    const byPhone = new Map<string, string>();
    for (const c of clients as any[]) {
      const tier = c?.membershipTier || 'None';
      if (c?._id) byId.set(String(c._id), tier);
      const digits = String(c?.phone || '').replace(/\D/g, '');
      const lastTen = digits.length >= 10 ? digits.slice(-10) : digits;
      if (lastTen) byPhone.set(lastTen, tier);
    }
    return items.map((item) => {
      if (item?.membershipTier && item.membershipTier !== 'None') return item;
      const cid = item?.clientId ? String(item.clientId) : '';
      const rawPhone = String(item?.clientPhone || item?.phone || '').replace(/\D/g, '');
      const pKey = rawPhone.length >= 10 ? rawPhone.slice(-10) : rawPhone;
      const resolvedTier = (cid && byId.get(cid)) || (pKey && byPhone.get(pKey)) || item?.membershipTier || 'None';
      return { ...item, membershipTier: resolvedTier };
    });
  } catch {
    return items;
  }
}

const DEFAULT_SALON_SERVICES = [
  {
    name: 'Precision Layer Cut & Blow Dry',
    category: 'Haircuts & Styling',
    description: 'Customized consultation, precision section cutting, wash, and signature blowout.',
    durationMinutes: 45,
    price: 950,
    costPrice: 50,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'Classic Scissor Cut & Texture Beard Trim',
    category: 'Haircuts & Styling',
    description: 'Ergonomic shear shaping, taper fade edges, and soothing aftershave mist.',
    durationMinutes: 40,
    price: 750,
    costPrice: 40,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'French Balayage & Gloss Toner',
    category: 'Hair Color & Balayage',
    description: 'Freehand dimensional light painting with ammonia-free conditioning gloss toner.',
    durationMinutes: 120,
    price: 4500,
    costPrice: 600,
    commissionRate: 18,
    isActive: true
  },
  {
    name: 'Express Root Touch-Up & Color Lock',
    category: 'Hair Color & Balayage',
    description: '100% grey coverage root re-growth application with color-locking shine seal.',
    durationMinutes: 45,
    price: 1650,
    costPrice: 200,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Moroccan Oil Hydrating Hair Spa',
    category: 'Keratin & Hair Spa',
    description: 'Deep infusion scalp massage, steam treatment, and argan oil restoration mask.',
    durationMinutes: 60,
    price: 1800,
    costPrice: 250,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Hydra-Gloss Keratin Spa & Smoothing',
    category: 'Keratin & Hair Spa',
    description: 'Formaldehyde-free nano-keratin bonding, anti-frizz heat sealing, and mirror shine.',
    durationMinutes: 90,
    price: 3800,
    costPrice: 450,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'Hydra-Oxygen Glow Facial',
    category: 'Skin & Facials',
    description: 'Micro-dermabrasion exfoliation, hyaluronic serum infusion, and cold hammer therapy.',
    durationMinutes: 75,
    price: 2800,
    costPrice: 350,
    commissionRate: 20,
    isActive: true
  },
  {
    name: 'O3+ Vitamin-C Radiance Brightening Peel',
    category: 'Skin & Facials',
    description: 'Triple active AHA-BHA glow peel, derma cooling mask, and pigment lightening therapy.',
    durationMinutes: 60,
    price: 2200,
    costPrice: 280,
    commissionRate: 18,
    isActive: true
  },
  {
    name: 'Gel Polish & Russian Manicure',
    category: 'Nails & Manicure',
    description: 'Detailed cuticle cleanup, strengthening rubber base coat, and UV gel shine.',
    durationMinutes: 50,
    price: 1200,
    costPrice: 120,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Aroma Spa Pedicure & Reflexology',
    category: 'Nails & Manicure',
    description: 'Dead sea salt soak, exfoliating scrub, heel buffing, and acupressure foot massage.',
    durationMinutes: 55,
    price: 1100,
    costPrice: 100,
    commissionRate: 15,
    isActive: true
  },
  {
    name: 'Beard Sculpt & Charcoal Steam',
    category: 'Bridal & Grooming',
    description: 'Straight razor outline, hot towel steam therapy, and organic beard oil treatment.',
    durationMinutes: 30,
    price: 550,
    costPrice: 40,
    commissionRate: 25,
    isActive: true
  },
  {
    name: 'Bridal HD Airbrush Makeup & Royal Hairdo',
    category: 'Bridal & Grooming',
    description: 'High-definition waterproof airbrush foundation, floral bridal hairdo, and lash extensions.',
    durationMinutes: 150,
    price: 6500,
    costPrice: 850,
    commissionRate: 25,
    isActive: true
  }
];

const DEFAULT_SALON_CLIENTS = [
  {
    name: 'Kavita Sundaram',
    phone: '+91 98201 11223',
    email: 'kavita.s@gmail.com',
    gender: 'female',
    segment: 'VIP',
    membershipTier: 'Platinum',
    loyaltyPoints: 1450,
    walletBalance: 2500,
    totalVisits: 18,
    totalSpent: 48500,
    lastVisit: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), // 6 days ago
    preferredStylist: 'Simran (Color Specialist)',
    colorFormulaNotes: "L'Oréal Majirel 7.1 (Ash Blonde) + 20 Vol root tap; 9.12 Dialight gloss on balayage ends.",
    patchTestAlert: 'Sensitive to ammonia fumes - always apply low-fragrance scalp protectant oil first.',
    generalNotes: 'Prefers warm ginger-green tea upon arrival. Always books weekend appointments.',
    tags: ['VIP', 'Balayage Regular', 'High Spender'],
    packages: [
      {
        name: 'Platinum Hair Care Annual Pass',
        totalSessions: 12,
        remainingSessions: 7,
        discountPercentage: 20,
        purchasedAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
        expiryDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
        isActive: true
      }
    ],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000),
        serviceName: 'French Balayage & Gloss Toner',
        stylistName: 'Simran',
        price: 4500,
        notes: 'Refreshed face-framing money pieces with 9.12 gloss.'
      },
      {
        date: new Date(Date.now() - 38 * 24 * 60 * 60 * 1000),
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistName: 'Simran',
        price: 1800,
        notes: 'Steam treatment applied for 20 mins.'
      }
    ]
  },
  {
    name: 'Rohan Deshmukh',
    phone: '+91 98192 33445',
    email: 'rohan.desh@techcorp.in',
    gender: 'male',
    segment: 'Regular',
    membershipTier: 'Gold',
    loyaltyPoints: 420,
    walletBalance: 800,
    totalVisits: 8,
    totalSpent: 9200,
    lastVisit: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Rahul (Senior Stylist)',
    generalNotes: 'Skin fade on sides with #0.5 guard, scissor work on top. Hot towel eucalyptus beard oil.',
    tags: ['Grooming', 'Fortnightly Cut', 'Beard Care'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
        serviceName: 'Beard Sculpt & Charcoal Steam',
        stylistName: 'Rahul',
        price: 550,
        notes: 'Sharp razor edges.'
      }
    ]
  },
  {
    name: 'Ananya Sharma',
    phone: '+91 98334 55667',
    email: 'ananya.sharma@design.co',
    gender: 'female',
    segment: 'VIP',
    membershipTier: 'Gold',
    loyaltyPoints: 890,
    walletBalance: 1200,
    totalVisits: 12,
    totalSpent: 34000,
    lastVisit: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Priya (Skin Aesthetician)',
    patchTestAlert: 'Mild allergic reaction to retinoids. Only use plant-based organic hyaluronic serums.',
    generalNotes: 'Loves the cold hammer finishing step during hydra facials.',
    tags: ['VIP', 'Hydra Facial', 'Skin Sensitive'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
        serviceName: 'Hydra-Oxygen Glow Facial',
        stylistName: 'Priya',
        price: 2800,
        notes: 'Deep extractions done on T-zone.'
      }
    ]
  },
  {
    name: 'Meera Patel',
    phone: '+91 98765 88990',
    email: 'meera.p@gmail.com',
    gender: 'female',
    segment: 'At-Risk',
    membershipTier: 'Silver',
    loyaltyPoints: 250,
    walletBalance: 0,
    totalVisits: 5,
    totalSpent: 8500,
    lastVisit: new Date(Date.now() - 48 * 24 * 60 * 60 * 1000), // 48 days ago
    preferredStylist: 'Simran',
    generalNotes: 'Regular keratin smoothing client. Due for root touchup and color gloss.',
    tags: ['At-Risk', 'Keratin Nurture', 'Win-Back Due'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 48 * 24 * 60 * 60 * 1000),
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistName: 'Simran',
        price: 950
      }
    ]
  },
  {
    name: 'Vikram Malhotra',
    phone: '+91 98920 44556',
    email: 'vikram.m@investments.com',
    gender: 'male',
    segment: 'New',
    membershipTier: 'None',
    loyaltyPoints: 100,
    walletBalance: 0,
    totalVisits: 1,
    totalSpent: 1800,
    lastVisit: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Rahul',
    generalNotes: 'First-time walk in. Recommended Moroccan Oil hair spa for dry scalp.',
    tags: ['New Client'],
    treatmentHistory: [
      {
        date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistName: 'Rahul',
        price: 1800
      }
    ]
  },
  {
    name: 'Dr. Sneha Nair',
    phone: '+91 98450 77889',
    email: 'sneha.nair@apollo.org',
    gender: 'female',
    segment: 'VIP',
    membershipTier: 'Platinum',
    loyaltyPoints: 2100,
    walletBalance: 5000,
    totalVisits: 22,
    totalSpent: 62000,
    lastVisit: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
    preferredStylist: 'Priya',
    generalNotes: 'Hold 10-session Hydra Glow Pass (3 sessions remaining). Prefers evening 7 PM slots.',
    tags: ['VIP', 'Prepaid Package', 'Platinum Elite'],
    packages: [
      {
        name: 'Prepaid Hydra Glow 10-Session Pass',
        totalSessions: 10,
        remainingSessions: 3,
        discountPercentage: 25,
        purchasedAt: new Date(Date.now() - 165 * 24 * 60 * 60 * 1000),
        expiryDate: new Date(Date.now() + 12 * 24 * 60 * 60 * 1000),
        isActive: true
      }
    ]
  }
];

// Helper to extract tenantId from request.
// Authenticated non-SUPER_ADMIN requests NEVER fall back to client-supplied x-tenant-id headers.
function getTenantId(req: Request): string {
  const user = (req as any).user;
  if (user) {
    if (user.role === 'SUPER_ADMIN') {
      return (req.headers['x-tenant-id'] as string) || user.tenantId || (req as any).tenantId || '';
    }
    return user.tenantId || '';
  }
  return (req.headers['x-tenant-id'] as string) || (req as any).tenantId || '';
}

const escapeRegex = (val: string): string =>
  String(val).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function resolvePublicTenantBySlugOrId(
  slugRaw?: unknown,
  publicTokenRaw?: unknown,
  tokenTenantHint?: unknown
) {
  const slug = typeof slugRaw === 'string' ? slugRaw.trim().toLowerCase() : '';
  if (slug) {
    const bySlug = await Tenant.findOne({ slug }).lean();
    if (bySlug) return bySlug;
    if (slug === 'tharo-salon' || slug === 'tharo-demo') {
      return await Tenant.findOne({ slug: 'tharo-demo' }).lean();
    }
    return null;
  }

  const token = typeof publicTokenRaw === 'string' ? publicTokenRaw.trim() : '';
  const hint = typeof tokenTenantHint === 'string' ? tokenTenantHint.trim() : '';
  if (token && hint && /^[0-9a-fA-F]{24}$/.test(hint)) {
    const verified = verifyPublicLinkToken(token, {
      scope: 'salon_storefront',
      resourceId: hint,
      tenantId: hint,
    });
    if (verified) {
      return await Tenant.findById(hint).lean();
    }
  }
  return null;
}

function buildWaitlistBookingUrl({
  baseUrl,
  slug,
  entry,
}: {
  baseUrl: string;
  slug: string;
  entry: {
    _id?: unknown;
    requestedDate?: string;
    serviceId?: string;
    serviceName?: string;
    stylistName?: string;
    clientName?: string;
    clientPhone?: string;
  };
}): string {
  const cleanBase = String(baseUrl || 'http://localhost:3000').replace(/\/+$/, '');
  const cleanSlug = String(slug || 'tharo-salon').trim() || 'tharo-salon';
  const params = new URLSearchParams();
  if (entry._id) params.set('waitlistId', String(entry._id));
  if (entry.requestedDate) params.set('date', String(entry.requestedDate));
  if (entry.serviceId) params.set('serviceId', String(entry.serviceId));
  if (entry.serviceName) params.set('service', String(entry.serviceName));
  if (entry.stylistName && !String(entry.stylistName).toLowerCase().includes('any')) {
    params.set('stylist', String(entry.stylistName));
  }
  if (entry.clientName) params.set('name', String(entry.clientName));
  if (entry.clientPhone) params.set('phone', String(entry.clientPhone));
  const qs = params.toString();
  return `${cleanBase}/book/${encodeURIComponent(cleanSlug)}${qs ? `?${qs}` : ''}`;
}

async function findMatchingWaitlistOnSlotFreed({
  tenantId,
  branchId,
  scheduledTime,
  stylistName,
}: {
  tenantId: string;
  branchId?: string;
  scheduledTime?: Date | string;
  stylistName?: string;
}) {
  if (!scheduledTime) return { freedSlot: null, matches: [] };
  const dt = new Date(scheduledTime);
  if (Number.isNaN(dt.getTime())) return { freedSlot: null, matches: [] };

  const dateIso = dt.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const timeStr = dt.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const filter = await buildSalonFilter(tenantId, {
    branchId,
    extra: {
      status: { $in: ['Waiting', 'Notified'] },
      requestedDate: dateIso,
    },
  });

  const candidates = await SalonWaitlist.find(filter).sort({ createdAt: 1 }).lean();
  const targetStylist = String(stylistName || '').trim().toLowerCase();

  const matching = candidates.filter((entry: any) => {
    const reqStylist = String(entry.stylistName || '').trim().toLowerCase();
    if (!reqStylist || reqStylist.includes('any') || !targetStylist) return true;
    return reqStylist === targetStylist;
  });

  matching.sort((a: any, b: any) => {
    const aWaiting = a.status === 'Waiting' ? 0 : 1;
    const bWaiting = b.status === 'Waiting' ? 0 : 1;
    if (aWaiting !== bWaiting) return aWaiting - bWaiting;

    const aExact = targetStylist && String(a.stylistName || '').trim().toLowerCase() === targetStylist ? 0 : 1;
    const bExact = targetStylist && String(b.stylistName || '').trim().toLowerCase() === targetStylist ? 0 : 1;
    if (aExact !== bExact) return aExact - bExact;

    return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
  });

  return {
    freedSlot: {
      date: dateIso,
      time: timeStr,
      stylistName: stylistName || 'Available Stylist',
    },
    matches: matching.slice(0, 6).map((m: any) => ({
      _id: m._id?.toString(),
      clientName: m.clientName,
      clientPhone: m.clientPhone,
      serviceId: m.serviceId,
      serviceName: m.serviceName,
      stylistName: m.stylistName,
      requestedDate: m.requestedDate,
      preferredTime: m.preferredTime,
      status: m.status,
    })),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// PUBLIC STOREFRONT & DIGITAL FORM ROUTES (NO AUTH REQUIRED)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/public/resolve-vertical
 * Resolves a tenant slug to its active vertical ('salon' | 'clinic' | 'realty') for /book/[slug].
 */
router.get('/public/resolve-vertical', async (req: Request, res: Response) => {
  try {
    const slug = String(req.query.slug || '').trim().toLowerCase();
    if (!slug) {
      return res.status(400).json({ success: false, error: 'slug query parameter is required.' });
    }
    const tenantDoc: any = await resolvePublicTenantBySlugOrId(slug);
    if (tenantDoc) {
      return res.status(200).json({
        success: true,
        vertical: tenantDoc.vertical || (slug.includes('salon') ? 'salon' : 'clinic'),
        name: tenantDoc.name,
        slug: tenantDoc.slug,
      });
    }
    return res.status(200).json({
      success: true,
      vertical: slug.includes('salon') || slug === 'tharo-demo' ? 'salon' : 'clinic',
      name: slug === 'tharo-salon' ? 'Tharo Salon & Spa' : slug,
      slug,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/public/info
 * Public storefront payload for /book/[slug]: services, stylists, booked slots & holiday closures.
 */
router.get('/public/info', async (req: Request, res: Response) => {
  try {
    const slug = typeof req.query.slug === 'string' ? req.query.slug.trim().toLowerCase() : '';
    const publicToken = extractPublicLinkToken(req);
    const tokenTenantHint = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
    if (!slug && !publicToken) {
      return res.status(400).json({ success: false, error: 'Salon slug or public storefront token is required.' });
    }

    const branchId = normalizeSalonBranchId(extractBranchId(req));
    const dateStr = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : getIstDateKey();

    const tenantDoc: any = await resolvePublicTenantBySlugOrId(slug, publicToken, tokenTenantHint);
    if (!tenantDoc && slug !== 'tharo-salon' && slug !== 'tharo-demo') {
      return res.status(404).json({ success: false, error: 'Salon storefront not found.' });
    }

    const tenantId = tenantDoc ? tenantDoc._id.toString() : 'tharo-demo';
    const tenantScope = await getTenantQueryValue(tenantId);

    if ((await isDemoTenantId(tenantId)) && !(await isSmallSeedMode(tenantId, 'salon'))) {
      const svcCount = await SalonService.countDocuments({ tenantId: tenantScope, isActive: true });
      if (svcCount === 0) {
        await SalonService.insertMany(DEFAULT_SALON_SERVICES.map((s) => ({ ...s, tenantId, branchId: 'main' })));
      }
      await seedStaffIfEmpty(tenantId);
    }

    const [services, stylists, settings, tenantMeta, publicPolicy] = await Promise.all([
      SalonService.find(await buildSalonFilter(tenantId, { branchId, extra: { isActive: true, onlineBookable: { $ne: false } } })).sort({ category: 1, name: 1 }).lean(),
      SalonStaff.find(await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }))
        .select('name role chairNumber specialties status avatarUrl')
        .sort({ name: 1 })
        .lean(),
      getOrCreateSalonSettings(tenantId, branchId),
      (mongoose.Types.ObjectId.isValid(tenantId)
        ? Tenant.findById(tenantId).select('settings.businessHours settings.defaultSlotDurationMinutes settings.holidays settings.weeklyOffDays').lean()
        : Tenant.findOne({ slug: tenantId }).select('settings.businessHours settings.defaultSlotDurationMinutes settings.holidays settings.weeklyOffDays').lean()),
      getEffectiveSalonPolicy(tenantId, branchId),
    ]);

    const { start: dayStart, end: dayEnd } = getIstDayBounds(dateStr);
    const bookedSlots = await SalonAppointment.find(
      await buildSalonFilter(tenantId, {
        branchId,
        extra: {
          scheduledTime: { $gte: dayStart, $lte: dayEnd },
          status: { $nin: ['cancelled', 'no_show'] },
        },
      })
    )
      .select('stylistId stylistName scheduledTime endTime durationMinutes chairNumber status')
      .lean();

    const mergedHolidays = (settings.holidays && settings.holidays.length > 0)
      ? settings.holidays
      : normalizeHolidaysInput((tenantMeta as any)?.settings?.holidays || []);
    const mergedWeeklyOffs = (settings.weeklyOffDays && settings.weeklyOffDays.length > 0)
      ? settings.weeklyOffDays
      : Array.isArray((tenantMeta as any)?.settings?.weeklyOffDays)
        ? (tenantMeta as any).settings.weeklyOffDays
        : [];
    const parsedDate = new Date(`${dateStr}T12:00:00+05:30`);
    const weekday = Number.isNaN(parsedDate.getTime()) ? -1 : parsedDate.getDay();
    const isOverrideOpen = (settings.holidayWorkOverrides || []).includes(dateStr);
    const holidayMatch: any = mergedHolidays.find((h: any) => h.date === dateStr);
    const isWeeklyOff = mergedWeeklyOffs.includes(weekday);
    const isFullHoliday = Boolean(holidayMatch && holidayMatch.isFullDay !== false);
    const isHalfHoliday = Boolean(holidayMatch && holidayMatch.isFullDay === false && holidayMatch.closedFrom && holidayMatch.closedTo);
    const isClosedDate = !isOverrideOpen && (isFullHoliday || isWeeklyOff);
    const businessHours = (tenantMeta as any)?.settings?.businessHours || {
      start: '09:00',
      end: '20:00',
      timezone: 'Asia/Kolkata',
    };

    return res.status(200).json({
      success: true,
      salon: {
        tenantId,
        name: settings.branchName || tenantDoc?.name || 'Tharo Salon & Spa',
        slug: tenantDoc?.slug || slug || 'tharo-salon',
        address: settings.address || '',
        businessHours,
        workingHours: `${businessHours.start || '09:00'} - ${businessHours.end || '20:00'} (${businessHours.timezone || 'Asia/Kolkata'})`,
        defaultSlotDurationMinutes: (tenantMeta as any)?.settings?.defaultSlotDurationMinutes || 30,
        holidays: mergedHolidays,
        weeklyOffDays: mergedWeeklyOffs,
        holidayWorkOverrides: settings.holidayWorkOverrides || [],
        isClosedDate,
        closedReason: isFullHoliday ? holidayMatch.name : isWeeklyOff ? 'Weekly Off' : null,
        closedWindow: !isOverrideOpen && isHalfHoliday
          ? { name: holidayMatch.name, closedFrom: holidayMatch.closedFrom, closedTo: holidayMatch.closedTo }
          : null,
        bookingPolicy: {
          selfBookMinLeadMinutes: publicPolicy.selfBookMinLeadMinutes,
          selfBookMaxDaysAhead: publicPolicy.selfBookMaxDaysAhead,
          allowMultiServiceCart: publicPolicy.allowMultiServiceCart,
        },
      },
      services,
      stylists,
      bookedSlots,
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /public/info error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/public/book
 * Creates a client booking strictly under the resolved storefront tenantId (never overwritten by caller headers).
 */
router.post('/public/book', async (req: Request, res: Response) => {
  try {
    const {
      slug,
      tenantId: bodyTenantId,
      branchId: bodyBranchId,
      clientName,
      clientPhone,
      clientEmail,
      serviceId,
      serviceName,
      stylistId,
      stylistName,
      scheduledTime,
      date,
      timeSlot,
      timeStr,
      notes,
      waitlistId,
    } = req.body;

    if (!clientName || !clientPhone) {
      return res.status(400).json({ success: false, error: 'Client name and WhatsApp phone number are required.' });
    }

    const publicToken = extractPublicLinkToken(req);
    const slugClean = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
    if (!slugClean && !publicToken) {
      return res.status(400).json({ success: false, error: 'Salon slug or public storefront token is required.' });
    }

    const tenantDoc: any = await resolvePublicTenantBySlugOrId(slugClean, publicToken, bodyTenantId);
    if (!tenantDoc && slugClean !== 'tharo-salon' && slugClean !== 'tharo-demo') {
      return res.status(404).json({ success: false, error: 'Salon storefront not found.' });
    }
    const resolvedTenantId = tenantDoc ? tenantDoc._id.toString() : 'tharo-demo';
    const tenantScope = await getTenantQueryValue(resolvedTenantId);
    const branchId = normalizeSalonBranchId(
      typeof bodyBranchId === 'string' && bodyBranchId.trim() ? bodyBranchId.trim() : 'main'
    );

    const effectiveTimeSlot = timeSlot || timeStr;
    const normalizedSlot = effectiveTimeSlot
      ? String(effectiveTimeSlot).trim().length === 5
        ? `${String(effectiveTimeSlot).trim()}:00`
        : String(effectiveTimeSlot).trim()
      : '';
    const apptDateTime = scheduledTime
      ? new Date(scheduledTime)
      : date && normalizedSlot
        ? new Date(`${String(date).trim()}T${normalizedSlot}+05:30`)
        : null;

    if (!apptDateTime || Number.isNaN(apptDateTime.getTime())) {
      return res.status(400).json({ success: false, error: 'Valid appointment date and time are required.' });
    }

    const publicBookingPolicy = await getEffectiveSalonPolicy(resolvedTenantId, branchId);
    if (
      publicBookingPolicy.allowMultiServiceCart === false &&
      Array.isArray(req.body?.services) &&
      req.body.services.length > 1
    ) {
      return res.status(400).json({
        success: false,
        code: 'MULTI_SERVICE_BOOKING_DISABLED',
        error: 'Multi-service online booking is disabled for this salon.',
      });
    }
    const minLeadMs = Math.max(0, Number(publicBookingPolicy.selfBookMinLeadMinutes ?? 120)) * 60000;
    if (minLeadMs > 0 && apptDateTime.getTime() < Date.now() + minLeadMs) {
      return res.status(400).json({
        success: false,
        code: 'MIN_LEAD_TIME',
        error: `Online bookings require at least ${publicBookingPolicy.selfBookMinLeadMinutes} minutes advance notice.`,
      });
    }
    const maxAheadMs = Math.max(1, Number(publicBookingPolicy.selfBookMaxDaysAhead ?? 60)) * 86400000;
    if (apptDateTime.getTime() > Date.now() + maxAheadMs) {
      return res.status(400).json({
        success: false,
        code: 'MAX_ADVANCE_BOOKING_EXCEEDED',
        error: `Online bookings cannot be made more than ${publicBookingPolicy.selfBookMaxDaysAhead} days in advance.`,
      });
    }

    const serviceDoc: any =
      serviceId && mongoose.Types.ObjectId.isValid(serviceId)
        ? await SalonService.findOne(
            await buildSalonFilter(resolvedTenantId, { branchId, extra: { _id: serviceId, isActive: true } })
          ).lean()
        : serviceName
          ? await SalonService.findOne(
              await buildSalonFilter(resolvedTenantId, { branchId, extra: { name: serviceName, isActive: true } })
            ).lean()
          : null;

    const durationMinutes = Number(serviceDoc?.durationMinutes || 45);
    const endTime = new Date(apptDateTime.getTime() + durationMinutes * 60000);

    const settings = await getOrCreateSalonSettings(resolvedTenantId, branchId);
    const closure = checkSalonDateClosure({
      holidays: settings.holidays,
      weeklyOffDays: settings.weeklyOffDays,
      holidayWorkOverrides: settings.holidayWorkOverrides,
      startDt: apptDateTime,
      endDt: endTime,
    });
    if (closure.closed) {
      return res.status(409).json({
        success: false,
        error: closure.error || 'Salon is closed during the selected date or hours.',
      });
    }

    const staffDoc: any =
      stylistId && mongoose.Types.ObjectId.isValid(stylistId)
        ? await SalonStaff.findOne(
            await buildSalonFilter(resolvedTenantId, { branchId, extra: { _id: stylistId, isActive: true } })
          ).lean()
        : stylistName
          ? await SalonStaff.findOne(
              await buildSalonFilter(resolvedTenantId, { branchId, extra: { name: stylistName, isActive: true } })
            ).lean()
          : null;

    if (staffDoc && (staffDoc.status === 'off_duty' || staffDoc.status === 'absent')) {
      return res.status(409).json({
        success: false,
        error: `${staffDoc.name} is currently off duty or absent for this slot.`,
      });
    }

    const finalStylistName = staffDoc?.name || stylistName || 'Any Senior Stylist';

    if (staffDoc) {
      const overlap = await SalonAppointment.findOne(
        await buildSalonFilter(resolvedTenantId, {
          branchId,
          extra: {
            status: { $nin: ['cancelled', 'no_show', 'completed'] },
            $or: [{ stylistId: staffDoc._id.toString() }, { stylistName: staffDoc.name }],
            scheduledTime: { $lt: endTime },
            endTime: { $gt: apptDateTime },
          },
        })
      ).lean();
      if (overlap) {
        return res.status(409).json({
          success: false,
          error: `${finalStylistName} already has a booking around that time. Please select another slot.`,
        });
      }
    }

    const cleanPhone = normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim();
    let client = await SalonClient.findOne({ tenantId: tenantScope, phone: cleanPhone });

    const hasClientOverlap = await checkSalonClientDoubleBooking({
      tenantScope,
      clientId: client?._id?.toString(),
      clientPhone: cleanPhone,
      startDt: apptDateTime,
      endDt: endTime,
    });
    if (hasClientOverlap) {
      return res.status(409).json({
        success: false,
        code: 'CLIENT_DOUBLE_BOOKING',
        error: 'Client already has another booking during this time slot.',
      });
    }

    if (!client) {
      client = await SalonClient.create({
        tenantId: resolvedTenantId,
        branchId,
        name: String(clientName).trim(),
        phone: cleanPhone,
        email: clientEmail ? String(clientEmail).trim() : undefined,
        segment: 'New',
        preferredStylist: finalStylistName,
        tags: ['Online Booking'],
        loyaltyPoints: 0,
        walletBalance: 0,
        totalVisits: 0,
        totalSpent: 0,
      });
    }
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    const appointment = await SalonAppointment.create({
      tenantId: resolvedTenantId,
      branchId,
      clientId: client._id.toString(),
      clientName: String(clientName).trim(),
      clientPhone: cleanPhone,
      serviceId: serviceDoc?._id?.toString(),
      serviceName: serviceDoc?.name || serviceName || 'Salon Consultation',
      serviceCategory: serviceDoc?.category || 'Haircuts & Styling',
      stylistId: staffDoc?._id?.toString(),
      stylistName: finalStylistName,
      chairNumber: staffDoc?.chairNumber || 'Station 1',
      scheduledTime: apptDateTime,
      endTime,
      durationMinutes,
      price: Number(serviceDoc?.price || 0),
      status: 'confirmed',
      notes: notes ? String(notes).trim() : 'Booked online via storefront link',
      source: 'public_link',
    });

    if (tenantDoc?._id) {
      const pubCustomer = await findCustomerByPhoneOrIdForSalon(tenantDoc._id.toString(), {
        salonClientId: client._id.toString(),
        phone: cleanPhone,
      });
      if (pubCustomer) {
        const bookedCtx = await buildSalonWorkflowContext({
          tenantId: resolvedTenantId,
          branchId,
          appointment,
        }).catch(() => ({
          vertical: 'salon',
          appointmentId: appointment._id.toString(),
          serviceName: appointment.serviceName,
          stylistName: appointment.stylistName,
          branchId,
        }));
        void triggerWorkflowsForEvent(tenantDoc._id.toString(), 'appointment_booked', pubCustomer, bookedCtx).catch(() => {});
      }
    }

    let waitlistUpdated = false;
    try {
      const resolvedDateIso =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())
          ? date.trim()
          : apptDateTime.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      if (waitlistId && mongoose.Types.ObjectId.isValid(String(waitlistId))) {
        const wl = await SalonWaitlist.findOneAndUpdate(
          {
            _id: String(waitlistId),
            tenantId: tenantScope,
            status: { $in: ['Waiting', 'Notified'] },
          },
          {
            $set: {
              status: 'Booked',
              bookedAppointmentId: appointment._id.toString(),
            },
          },
          { new: true }
        );
        waitlistUpdated = Boolean(wl);
      }

      if (!waitlistUpdated) {
        const wlFallback = await SalonWaitlist.findOneAndUpdate(
          {
            tenantId: tenantScope,
            clientPhone: cleanPhone,
            requestedDate: resolvedDateIso,
            status: { $in: ['Waiting', 'Notified'] },
          },
          {
            $set: {
              status: 'Booked',
              bookedAppointmentId: appointment._id.toString(),
            },
          },
          { new: true }
        );
        waitlistUpdated = Boolean(wlFallback);
      }
    } catch (wlErr: any) {
      console.warn('[SalonRouter] Public book waitlist status sync warning:', wlErr.message);
    }

    let whatsappConfirmation: any = { dispatched: false };
    try {
      const wfRes = await dispatchSalonBookingConfirmationAndReminder({
        tenantId: resolvedTenantId,
        appointment,
      });
      whatsappConfirmation = {
        ...wfRes.whatsappConfirmation,
        reminderScheduled: wfRes.reminderResult.scheduled,
        reminderScheduledAt: wfRes.reminderResult.reminderScheduledAt,
        reminderSkippedReason: wfRes.reminderResult.skippedReason,
      };
    } catch (msgErr: any) {
      console.warn('[SalonRouter] Public booking confirmation notice:', msgErr.message);
    }

    return res.status(201).json({
      success: true,
      appointment,
      whatsappConfirmation,
      waitlistUpdated,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /public/book error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/public/waitlist
 * Public storefront endpoint allowing clients on /book/[slug] to join the standby waitlist
 * when their preferred day, stylist, or time window is unavailable.
 */
router.post('/public/waitlist', async (req: Request, res: Response) => {
  try {
    const {
      slug,
      tenantId: bodyTenantId,
      branchId: bodyBranchId,
      clientName,
      clientPhone,
      serviceId,
      serviceName,
      stylistId,
      stylistName,
      requestedDate,
      preferredTime,
      notes,
    } = req.body;

    if (!clientName?.trim() || !clientPhone?.trim() || !requestedDate) {
      return res.status(400).json({
        success: false,
        error: 'Your name, WhatsApp phone number, and preferred date are required.',
      });
    }

    const publicToken = extractPublicLinkToken(req);
    const slugClean = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
    if (!slugClean && !publicToken) {
      return res.status(400).json({ success: false, error: 'Salon slug or public storefront token is required.' });
    }

    const tenantDoc: any = await resolvePublicTenantBySlugOrId(slugClean, publicToken, bodyTenantId);
    if (!tenantDoc && slugClean !== 'tharo-salon' && slugClean !== 'tharo-demo') {
      return res.status(404).json({ success: false, error: 'Salon storefront not found.' });
    }
    const resolvedTenantId = tenantDoc ? tenantDoc._id.toString() : 'tharo-demo';
    const tenantScope = await getTenantQueryValue(resolvedTenantId);
    const branchId = normalizeSalonBranchId(
      typeof bodyBranchId === 'string' && bodyBranchId.trim() ? bodyBranchId.trim() : 'main'
    );

    const cleanPhone = normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim();

    const serviceDoc: any =
      serviceId && mongoose.Types.ObjectId.isValid(String(serviceId))
        ? await SalonService.findOne({ _id: String(serviceId), tenantId: tenantScope }).lean()
        : serviceName
          ? await SalonService.findOne({ tenantId: tenantScope, name: String(serviceName).trim() }).lean()
          : null;

    const staffDoc: any =
      stylistId && mongoose.Types.ObjectId.isValid(String(stylistId))
        ? await SalonStaff.findOne({ _id: String(stylistId), tenantId: tenantScope }).lean()
        : stylistName && !String(stylistName).toLowerCase().includes('any')
          ? await SalonStaff.findOne({ tenantId: tenantScope, name: String(stylistName).trim() }).lean()
          : null;

    const resolvedServiceName = serviceDoc?.name || (serviceName ? String(serviceName).trim() : 'Salon Consultation');
    const resolvedStylistName = staffDoc?.name || (stylistName ? String(stylistName).trim() : 'Any Available Stylist');
    const resolvedPreferredTime =
      (preferredTime && String(preferredTime).trim()) || 'Morning (10:00 AM - 1:00 PM)';

    const existing = await SalonWaitlist.findOne({
      tenantId: tenantScope,
      clientPhone: cleanPhone,
      requestedDate: String(requestedDate).trim(),
      serviceName: resolvedServiceName,
      status: { $in: ['Waiting', 'Notified'] },
    });

    if (existing) {
      existing.clientName = String(clientName).trim();
      existing.stylistId = staffDoc?._id?.toString() || existing.stylistId;
      existing.stylistName = resolvedStylistName;
      existing.preferredTime = resolvedPreferredTime;
      if (notes) existing.notes = String(notes).trim();
      await existing.save();

      return res.status(200).json({
        success: true,
        entry: existing,
        alreadyQueued: true,
      });
    }

    const entry = await SalonWaitlist.create({
      tenantId: resolvedTenantId,
      branchId,
      clientName: String(clientName).trim(),
      clientPhone: cleanPhone,
      serviceId: serviceDoc?._id?.toString() || (serviceId ? String(serviceId) : undefined),
      serviceName: resolvedServiceName,
      stylistId: staffDoc?._id?.toString() || (stylistId ? String(stylistId) : undefined),
      stylistName: resolvedStylistName,
      requestedDate: String(requestedDate).trim(),
      preferredTime: resolvedPreferredTime,
      notes: notes ? String(notes).trim() : 'Joined online via storefront waitlist',
      status: 'Waiting',
    });

    systemLogService.logInfo(
      'SALON',
      'WAITLIST_CLIENT_ADDED',
      `${entry.clientName} (${entry.clientPhone}) joined online waitlist for ${entry.requestedDate} (${entry.preferredTime}).`,
      {
        tenantId: resolvedTenantId,
        req,
        vertical: 'salon',
        details: {
          clientName: entry.clientName,
          serviceName: entry.serviceName,
          requestedDate: entry.requestedDate,
          preferredTime: entry.preferredTime,
          source: 'public_booking',
        },
        target: { type: 'salon_waitlist', id: (entry as any)._id?.toString() },
      }
    );

    return res.status(201).json({ success: true, entry });
  } catch (err: any) {
    console.error('[SalonRouter] POST /public/waitlist error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/public/forms/:id
 * Fetch a consultation form template or pending submission safely for public client signing (/forms/fill).
 */
router.get('/public/forms/:id', async (req: Request, res: Response) => {
  try {
    const rawId = String(req.params.id || '').trim();
    const tenantSlug = String(req.query.tenant || req.query.slug || '').trim().toLowerCase();
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return res.status(404).json({ success: false, error: 'Form link is invalid or expired.' });
    }

    const submission: any = await SalonFormSubmission.findOne({ _id: rawId })
      .setOptions({ controlPlaneBypass: true } as any)
      .lean();
    let template: any = null;

    if (submission) {
      if (
        !enforcePublicLinkAccess(req, res, {
          scope: 'salon_form',
          resourceId: String(submission._id),
          tenantId: String(submission.tenantId || ''),
        })
      ) {
        return;
      }
      if (submission.templateId && mongoose.Types.ObjectId.isValid(String(submission.templateId))) {
        const tplQ = SalonFormTemplate.findOne({
          _id: submission.templateId,
          ...(submission.tenantId ? { tenantId: String(submission.tenantId) } : {}),
        });
        if (!submission.tenantId) tplQ.setOptions({ controlPlaneBypass: true } as any);
        template = await tplQ.lean();
      }
      const { tenantName } = await resolveMongoTenantId(String(submission.tenantId));
      return res.status(200).json({
        success: true,
        mode: 'submission',
        salonName: tenantName,
        submission: {
          _id: submission._id,
          formTitle: submission.formTitle,
          category: submission.category,
          clientName: submission.clientName,
          clientPhone: submission.clientPhone,
          clientEmail: submission.clientEmail || '',
          stylistName: submission.stylistName,
          status: submission.status,
          hasAllergies: Boolean(submission.hasAllergies),
          allergyDetails: submission.allergyDetails || [],
          signatureData: submission.signatureData || '',
          patchTestDate: submission.patchTestDate || '',
          answers: submission.answers || {},
          notes: submission.notes || '',
          submittedAt: submission.submittedAt,
          expiresAt: submission.expiresAt,
        },
        template: template
          ? {
              _id: template._id,
              title: template.title,
              category: template.category,
              description: template.description,
              estimatedMinutes: template.estimatedMinutes,
              requiresPatchTest: Boolean(template.requiresPatchTest),
              fields: template.fields || [],
            }
          : null,
      });
    }

    template = await SalonFormTemplate.findOne({ _id: rawId })
      .setOptions({ controlPlaneBypass: true } as any)
      .lean();
    if (!template) {
      return res.status(404).json({ success: false, error: 'Consultation form not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'salon_form',
        resourceId: String(template._id),
        tenantId:
          template.tenantId && template.tenantId !== 'default'
            ? String(template.tenantId)
            : undefined,
      })
    ) {
      return;
    }

    let resolvedTenantName = 'Tharo Salon & Spa';
    if (tenantSlug) {
      const tDoc: any = await Tenant.findOne({ slug: tenantSlug }).select('name').lean();
      if (tDoc?.name) resolvedTenantName = tDoc.name;
    } else if (template.tenantId && template.tenantId !== 'default') {
      resolvedTenantName = (await resolveMongoTenantId(String(template.tenantId))).tenantName;
    }

    return res.status(200).json({
      success: true,
      mode: 'template',
      salonName: resolvedTenantName,
      template: {
        _id: template._id,
        title: template.title,
        category: template.category,
        description: template.description,
        estimatedMinutes: template.estimatedMinutes,
        requiresPatchTest: Boolean(template.requiresPatchTest),
        fields: template.fields || [],
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/public/forms/:id/submit
 * Submit client answers and digital signature via public link (/forms/fill).
 */
router.post('/public/forms/:id/submit', async (req: Request, res: Response) => {
  try {
    const rawId = String(req.params.id || '').trim();
    if (!mongoose.Types.ObjectId.isValid(rawId)) {
      return res.status(404).json({ success: false, error: 'Form link is invalid.' });
    }

    const { clientName, clientPhone, clientEmail, stylistName, answers = {}, signatureData, notes, patchTestDate } = req.body;
    const trimmedSignature = String(signatureData || '').trim();
    if (!trimmedSignature) {
      return res.status(400).json({ success: false, error: 'Client digital signature is required.' });
    }

    const existingSub: any = await SalonFormSubmission.findOne({ _id: rawId })
      .setOptions({ controlPlaneBypass: true } as any);

    if (existingSub) {
      if (
        !enforcePublicLinkAccess(req, res, {
          scope: 'salon_form',
          resourceId: String(existingSub._id),
          tenantId: String(existingSub.tenantId || ''),
        })
      ) {
        return;
      }
      // Prevent accidental overwrite of an already-signed consultation record
      if ((existingSub.status === 'signed' || existingSub.status === 'flagged') && existingSub.signatureData) {
        return res.status(200).json({ success: true, alreadySigned: true, submission: existingSub });
      }

      let template: any = null;
      if (existingSub.templateId && mongoose.Types.ObjectId.isValid(String(existingSub.templateId))) {
        const subTplQ = SalonFormTemplate.findOne({
          _id: existingSub.templateId,
          ...(existingSub.tenantId ? { tenantId: { $in: [String(existingSub.tenantId), 'default'] } } : {}),
        });
        if (!existingSub.tenantId) subTplQ.setOptions({ controlPlaneBypass: true } as any);
        template = await subTplQ;
      }

      let hasAllergies = false;
      const allergyDetails: string[] = [];
      if (template?.fields) {
        for (const f of template.fields) {
          if (f.isAllergyTrigger && isDescriptiveAllergyPositive(answers[f.id])) {
            hasAllergies = true;
            allergyDetails.push(f.label);
          }
        }
      }

      if (clientName && !existingSub.clientName) existingSub.clientName = String(clientName).trim();
      if (clientPhone && !existingSub.clientPhone) {
        existingSub.clientPhone = normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim();
      }
      if (clientEmail) existingSub.clientEmail = String(clientEmail).trim();
      existingSub.answers = answers;
      existingSub.signatureData = trimmedSignature;
      existingSub.hasAllergies = hasAllergies;
      existingSub.allergyDetails = allergyDetails;
      existingSub.status = hasAllergies ? 'flagged' : 'signed';
      existingSub.submittedAt = new Date();
      existingSub.expiresAt = new Date(Date.now() + 180 * 24 * 3600 * 1000);
      if (notes) existingSub.notes = String(notes).trim();
      if (patchTestDate) existingSub.patchTestDate = patchTestDate;
      existingSub.ipAddress = req.ip;
      existingSub.device = req.headers['user-agent'];
      await existingSub.save();

      if (template) {
        template.activeSubmissionsCount = (template.activeSubmissionsCount || 0) + 1;
        await template.save();
      }

      return res.status(200).json({ success: true, submission: existingSub });
    }

    const template: any = await SalonFormTemplate.findOne({ _id: rawId })
      .setOptions({ controlPlaneBypass: true } as any);
    if (!template) {
      return res.status(404).json({ success: false, error: 'Form template not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'salon_form',
        resourceId: String(template._id),
        tenantId:
          template.tenantId && template.tenantId !== 'default'
            ? String(template.tenantId)
            : undefined,
      })
    ) {
      return;
    }

    if (!clientName || !clientPhone) {
      return res.status(400).json({ success: false, error: 'Client name and phone are required.' });
    }

    let resolvedTenantId = String(template.tenantId || '').trim();
    if (!resolvedTenantId || resolvedTenantId === 'default') {
      const requestedSlug = String(req.body?.tenantSlug || req.query?.tenantSlug || '').trim().toLowerCase();
      if (!requestedSlug) {
        return res.status(400).json({
          success: false,
          code: 'TENANT_SLUG_REQUIRED',
          error: 'tenantSlug is required to submit a default public salon form.',
        });
      }
      const matchedTenant: any = await Tenant.findOne({ slug: requestedSlug }).select('_id active').lean();
      if (!matchedTenant?._id || matchedTenant.active === false) {
        return res.status(400).json({
          success: false,
          code: 'TENANT_SLUG_REQUIRED',
          error: `No active workspace found for tenantSlug "${requestedSlug}".`,
        });
      }
      resolvedTenantId = matchedTenant._id.toString();
    }

    let hasAllergies = false;
    const allergyDetails: string[] = [];
    if (template.fields) {
      for (const f of template.fields) {
        if (f.isAllergyTrigger && isDescriptiveAllergyPositive(answers[f.id])) {
          hasAllergies = true;
          allergyDetails.push(f.label);
        }
      }
    }

    const submission = await SalonFormSubmission.create({
      tenantId: resolvedTenantId,
      branchId: template.branchId || 'main',
      templateId: template._id.toString(),
      formTitle: template.title,
      category: template.category,
      clientName: String(clientName).trim(),
      clientPhone: normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim(),
      clientEmail: clientEmail ? String(clientEmail).trim() : undefined,
      stylistName: stylistName ? String(stylistName).trim() : 'Floor Consultation',
      status: hasAllergies ? 'flagged' : 'signed',
      submittedAt: new Date(),
      expiresAt: new Date(Date.now() + 180 * 24 * 3600 * 1000),
      hasAllergies,
      allergyDetails,
      signatureData: trimmedSignature,
      notes: notes ? String(notes).trim() : undefined,
      patchTestDate,
      answers,
      ipAddress: req.ip,
      device: req.headers['user-agent'],
    });

    template.activeSubmissionsCount = (template.activeSubmissionsCount || 0) + 1;
    await template.save();

    return res.status(201).json({ success: true, submission });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Resolve complete Salon letterhead snapshot (name, address, phone, email, optional GSTIN, UPI VPA)
 * for invoices and public payment portal.
 */
async function resolveSalonInvoiceSnapshot(tenantId: string, branchId: string = 'main') {
  const [settings, tenantMeta] = await Promise.all([
    getOrCreateSalonSettings(tenantId, branchId).catch(() => null),
    resolveMongoTenantId(tenantId).catch(() => ({ mongoTenantId: null, tenantName: 'Tharo Salon & Spa', tenantSlug: 'tharo-salon' })),
  ]);
  const tenantDoc: any = tenantMeta.mongoTenantId
    ? await Tenant.findById(tenantMeta.mongoTenantId)
        .select('name paymentGateways.upiDirect')
        .lean()
        .catch(() => null)
    : null;

  const branchName = String(settings?.branchName || tenantDoc?.name || tenantMeta.tenantName || 'Tharo Salon & Spa').trim();
  const address = String(settings?.address || '').trim();
  const phone = String((settings as any)?.phone || '').trim();
  const email = String((settings as any)?.email || '').trim();
  const gstin = String(settings?.gstin || '').trim().toUpperCase();
  const upiVpa = String(settings?.upiVpa || tenantDoc?.paymentGateways?.upiDirect?.vpa || '').trim();

  return { branchName, address, phone, email, gstin, upiVpa };
}

/**
 * Build WhatsApp message for either a Pending Online Payment Link Invoice or a Paid Digital Tax Receipt.
 */
function buildSalonInvoiceWhatsAppMessage(params: {
  invoice: any;
  salonName: string;
  salonAddress?: string;
  salonGstin?: string;
  paymentLinkUrl: string;
}): string {
  const { invoice, salonName, salonAddress, salonGstin, paymentLinkUrl } = params;
  const items = Array.isArray(invoice.lineItems) ? invoice.lineItems : [];
  const itemLines = items
    .slice(0, 6)
    .map((li: any) => {
      const qty = Math.max(1, Number(li.quantity) || 1);
      const pkgHint =
        li.itemType === 'package' && li.sessionsCount
          ? ` (${li.sessionsCount * qty} sessions, valid ${li.validityDays || 90}d)`
          : '';
      return `• ${qty}x ${li.name}${pkgHint} — ₹${Number(li.totalPrice || 0).toLocaleString('en-IN')}`;
    })
    .join('\n');
  const moreLine = items.length > 6 ? `\n• +${items.length - 6} more item(s)` : '';
  const gstTotal = Math.round(
    (Number(invoice.cgstAmount || 0) + Number(invoice.sgstAmount || 0) + Number(invoice.igstAmount || 0)) * 100
  ) / 100;
  const isPending = invoice.status === 'pending';
  const hasPackages = items.some((li: any) => li.itemType === 'package');

  const headerLines = [
    `*${salonName}*`,
    ...(salonAddress ? [salonAddress] : []),
    ...(salonGstin ? [`GSTIN: ${salonGstin}`] : []),
  ].join('\n');

  const totalsLines = [
    `Subtotal: ₹${Number(invoice.subtotal || 0).toLocaleString('en-IN')}`,
    ...(Number(invoice.discountAmount || 0) > 0
      ? [`Discount: -₹${Number(invoice.discountAmount || 0).toLocaleString('en-IN')}`]
      : []),
    ...(gstTotal > 0 ? [`GST (${invoice.taxPercentage ?? 18}%): ₹${gstTotal.toLocaleString('en-IN')}`] : []),
    `*Total ${isPending ? 'Payable' : 'Paid'}: ₹${Number(invoice.totalAmount || 0).toLocaleString('en-IN')}*`,
  ].join('\n');

  if (isPending) {
    return [
      `Hi ${invoice.clientName},`,
      `Your online invoice *${invoice.invoiceId}* from *${salonName}* is ready${hasPackages ? ' — pay online to activate your prepaid package immediately' : ''}.`,
      '',
      headerLines,
      '',
      itemLines + moreLine,
      '',
      totalsLines,
      '',
      `View Invoice & Pay Online: ${paymentLinkUrl}`,
    ].join('\n');
  }

  return [
    `Hi ${invoice.clientName}, thank you for visiting *${salonName}*!`,
    `Here is your invoice *${invoice.invoiceId}* settled via ${String(invoice.paymentMethod || 'upi').replace('_', ' ').toUpperCase()}.`,
    '',
    headerLines,
    '',
    itemLines + moreLine,
    '',
    totalsLines,
    ...(hasPackages ? ['', 'Your prepaid package pass is now active on your client profile.'] : []),
    '',
    `View Digital Tax Invoice: ${paymentLinkUrl}`,
  ].join('\n');
}

/**
 * GET /api/salon/public/invoices/:id
 * Public client-facing online invoice & advance package payment link portal.
 */
router.get('/public/invoices/:id', async (req: Request, res: Response) => {
  try {
    const idParam = String(req.params.id || '').trim();
    const invoice: any = mongoose.Types.ObjectId.isValid(idParam)
      ? await SalonInvoice.findOne({ _id: idParam }).setOptions({ controlPlaneBypass: true } as any).lean()
      : await SalonInvoice.findOne({ invoiceId: idParam }).setOptions({ controlPlaneBypass: true } as any).lean();

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Salon invoice not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'salon_invoice',
        resourceId: String(invoice._id),
        tenantId: String(invoice.tenantId || ''),
      })
    ) {
      return;
    }

    const liveSnapshot = await resolveSalonInvoiceSnapshot(
      String(invoice.tenantId),
      String(invoice.branchId || 'main')
    );

    const salon = {
      branchName: invoice.salonSnapshot?.branchName || liveSnapshot.branchName,
      address: invoice.salonSnapshot?.address || liveSnapshot.address,
      phone: invoice.salonSnapshot?.phone || liveSnapshot.phone,
      email: invoice.salonSnapshot?.email || liveSnapshot.email,
      gstin: invoice.salonSnapshot?.gstin !== undefined ? invoice.salonSnapshot.gstin : liveSnapshot.gstin,
      upiVpa: liveSnapshot.upiVpa || invoice.salonSnapshot?.upiVpa || '',
    };

    // Fetch live public gateways config for checkout rendering (without exposing secrets)
    let hasCashfree = false;
    let hasRazorpay = false;
    try {
      const cfCreds = await getCashfreeCredentials(String(invoice.tenantId));
      hasCashfree = Boolean(cfCreds.appId && cfCreds.secretKey);
    } catch {}
    try {
      const rzpCreds = await getRazorpayCredentials(String(invoice.tenantId));
      hasRazorpay = Boolean(rzpCreds.keyId && rzpCreds.keySecret);
    } catch {}

    return res.status(200).json({
      success: true,
      salon,
      invoice,
      availableGateways: {
        cashfree: hasCashfree,
        razorpay: hasRazorpay,
        upiVpa: salon.upiVpa || '',
      },
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /public/invoices/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/public/invoices/:id/capture
 * Record online payment for a pending Salon invoice and auto-activate any included packages.
 */
router.post('/public/invoices/:id/capture', async (req: Request, res: Response) => {
  try {
    if (process.env.NODE_ENV === 'production') {
      return res.status(403).json({
        success: false,
        error: 'Direct public invoice settlement is disabled in production. Complete payment via verified checkout gateway.',
      });
    }
    const idParam = String(req.params.id || '').trim();
    const invoice: any = mongoose.Types.ObjectId.isValid(idParam)
      ? await SalonInvoice.findOne({ _id: idParam }).setOptions({ controlPlaneBypass: true } as any)
      : await SalonInvoice.findOne({ invoiceId: idParam }).setOptions({ controlPlaneBypass: true } as any);

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Salon invoice not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'salon_invoice',
        resourceId: String(invoice._id),
        tenantId: String(invoice.tenantId || ''),
      })
    ) {
      return;
    }

    if (invoice.status === 'paid') {
      return res.status(200).json({
        success: true,
        alreadyPaid: true,
        invoice,
        enrolledPackages: [],
      });
    }

    if (invoice.status === 'refunded') {
      return res.status(400).json({ success: false, error: 'This invoice has been refunded or voided.' });
    }

    const { mode, transactionRef } = req.body || {};
    const validModes = ['upi', 'card', 'online_link'];
    const settledMode = validModes.includes(String(mode || '')) ? String(mode) : 'upi';
    const txRef =
      (typeof transactionRef === 'string' && transactionRef.trim()) ||
      `SLN-PAY-${Date.now().toString(36).toUpperCase()}`;

    invoice.status = 'paid';
    invoice.paymentMethod = settledMode;
    invoice.paidAt = new Date();
    invoice.paymentReference = txRef;
    invoice.notes = invoice.notes
      ? `${invoice.notes} · Paid online (${txRef})`
      : `Paid online via ${settledMode.toUpperCase()} (${txRef})`;
    await invoice.save();

    const { enrolledPackages } = await settleSalonInvoiceSideEffects({
      invoice,
      tenantId: String(invoice.tenantId),
      branchId: String(invoice.branchId || 'main'),
    });

    const salon = await resolveSalonInvoiceSnapshot(
      String(invoice.tenantId),
      String(invoice.branchId || 'main')
    );

    systemLogService.logInfo(
      'SALON',
      'SALON_ONLINE_INVOICE_PAID',
      `Online payment captured for ${invoice.invoiceId} (₹${invoice.totalAmount}, Ref: ${txRef}).`,
      {
        tenantId: String(invoice.tenantId),
        req,
        vertical: 'salon',
        target: { type: 'salon_invoice', id: invoice._id?.toString(), name: invoice.invoiceId },
        details: { paymentMethod: settledMode, transactionRef: txRef, enrolledPackagesCount: enrolledPackages.length }
      }
    );

    return res.status(200).json({
      success: true,
      invoice,
      salon,
      enrolledPackages,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /public/invoices/:id/capture error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/public/invoices/:id/checkout
 * Create live Cashfree or Razorpay checkout order/link for a public Salon invoice (works in production & sandbox).
 */
router.post('/public/invoices/:id/checkout', async (req: Request, res: Response) => {
  try {
    const idParam = String(req.params.id || '').trim();
    const invoiceQuery = mongoose.Types.ObjectId.isValid(idParam)
      ? SalonInvoice.findOne({ _id: idParam })
      : SalonInvoice.findOne({ invoiceId: idParam });
    const invoice: any = await invoiceQuery.setOptions({ controlPlaneBypass: true } as any);

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Salon invoice not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'salon_invoice',
        resourceId: String(invoice._id),
        tenantId: String(invoice.tenantId || ''),
      })
    ) {
      return;
    }

    if (invoice.status === 'paid') {
      return res.status(200).json({ success: true, alreadyPaid: true, invoice });
    }
    if (invoice.status === 'refunded') {
      return res.status(400).json({ success: false, error: 'This invoice has been refunded or voided.' });
    }

    const invTenantId = String(invoice.tenantId);
    const amount = Math.max(0, Number(invoice.totalAmount || 0));
    if (amount <= 0) {
      return res.status(400).json({ success: false, error: 'Invoice total must be greater than zero for gateway checkout.' });
    }

    const requestedProvider = String(req.body?.provider || '').toLowerCase();
    const mode = String(req.body?.mode || 'order').toLowerCase() === 'link' ? 'link' : 'order';

    const cfCreds = await getCashfreeCredentials(invTenantId).catch(() => null);
    const rzpCreds = await getRazorpayCredentials(invTenantId).catch(() => null);
    const cfReady = Boolean(cfCreds?.appId && cfCreds?.secretKey);
    const rzpReady = Boolean(rzpCreds?.keyId && rzpCreds?.keySecret);

    const provider =
      requestedProvider === 'razorpay'
        ? 'razorpay'
        : requestedProvider === 'cashfree'
        ? 'cashfree'
        : cfReady
        ? 'cashfree'
        : rzpReady
        ? 'razorpay'
        : 'none';

    if (provider === 'none') {
      return res.status(400).json({
        success: false,
        error: 'No online payment gateway (Cashfree or Razorpay) is configured for this salon.',
        code: 'NO_GATEWAY_CONFIGURED',
      });
    }

    if (provider === 'cashfree') {
      if (!cfReady) {
        return res.status(400).json({ success: false, error: 'Cashfree gateway is not configured.', code: 'CASHFREE_NOT_CONFIGURED' });
      }
      if (mode === 'link') {
        const link = await createCashfreePaymentLink({
          tenantId: invTenantId,
          amount,
          description: `Salon Invoice ${invoice.invoiceId}`,
          customerName: invoice.clientName,
          customerPhone: invoice.clientPhone,
          customerEmail: invoice.clientEmail,
          referenceId: invoice.invoiceId,
          invoiceId: String(invoice._id),
          bookingId: invoice.appointmentId ? String(invoice.appointmentId) : undefined,
          bookingType: invoice.appointmentId ? 'salon' : undefined,
          notifyViaWhatsApp: false,
        });
        return res.status(200).json({ success: true, provider: 'cashfree', mode: 'link', ...link });
      }
      const order = await createCashfreeOrder({
        tenantId: invTenantId,
        amount,
        description: `Salon Invoice ${invoice.invoiceId}`,
        customerName: invoice.clientName,
        customerPhone: invoice.clientPhone,
        customerEmail: invoice.clientEmail,
        referenceId: `${invoice.invoiceId}_${Date.now().toString(36)}`,
        invoiceId: String(invoice._id),
        bookingId: invoice.appointmentId ? String(invoice.appointmentId) : undefined,
        bookingType: invoice.appointmentId ? 'salon' : undefined,
        returnUrl: typeof req.body?.returnUrl === 'string' ? req.body.returnUrl : undefined,
      });
      return res.status(200).json({ success: true, provider: 'cashfree', mode: 'order', ...order });
    }

    if (!rzpReady) {
      return res.status(400).json({ success: false, error: 'Razorpay gateway is not configured.', code: 'RAZORPAY_NOT_CONFIGURED' });
    }
    if (mode === 'link') {
      const link = await createRazorpayPaymentLink({
        tenantId: invTenantId,
        amount,
        description: `Salon Invoice ${invoice.invoiceId}`,
        customerName: invoice.clientName,
        customerPhone: invoice.clientPhone,
        customerEmail: invoice.clientEmail,
        referenceId: invoice.invoiceId,
        notifyViaWhatsApp: false,
      });
      return res.status(200).json({ success: true, provider: 'razorpay', mode: 'link', ...link });
    }
    const rzpOrder = await createRazorpayOrder({
      tenantId: invTenantId,
      amount,
      receipt: invoice.invoiceId,
      notes: {
        invoiceId: String(invoice._id),
        ...(invoice.appointmentId ? { bookingId: String(invoice.appointmentId), bookingType: 'salon' } : {}),
      },
    });
    return res.status(200).json({ success: true, provider: 'razorpay', mode: 'order', ...rzpOrder });
  } catch (err: any) {
    console.error('[SalonRouter] POST /public/invoices/:id/checkout error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/public/invoices/:id/verify
 * Verify live Cashfree Order or Razorpay Checkout signature server-side and settle invoice atomically.
 */
router.post('/public/invoices/:id/verify', async (req: Request, res: Response) => {
  try {
    const idParam = String(req.params.id || '').trim();
    const invoiceQuery = mongoose.Types.ObjectId.isValid(idParam)
      ? SalonInvoice.findOne({ _id: idParam })
      : SalonInvoice.findOne({ invoiceId: idParam });
    const invoice: any = await invoiceQuery.setOptions({ controlPlaneBypass: true } as any);

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Salon invoice not found.' });
    }
    if (
      !enforcePublicLinkAccess(req, res, {
        scope: 'salon_invoice',
        resourceId: String(invoice._id),
        tenantId: String(invoice.tenantId || ''),
      })
    ) {
      return;
    }

    if (invoice.status === 'paid' && invoice.crmSettled) {
      return res.status(200).json({ success: true, verified: true, alreadyPaid: true, invoice });
    }
    if (invoice.status === 'refunded') {
      return res.status(400).json({ success: false, error: 'This invoice has been refunded or voided.' });
    }

    const invTenantId = String(invoice.tenantId);
    const provider = String(req.body?.provider || (req.body?.razorpay_payment_id ? 'razorpay' : 'cashfree')).toLowerCase();

    if (provider === 'razorpay') {
      const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
      if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({
          success: false,
          error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
        });
      }
      const { keySecret } = await getRazorpayCredentials(invTenantId);
      if (!keySecret) {
        return res.status(400).json({ success: false, error: 'Razorpay secret not configured.' });
      }
      const sigOk = verifyRazorpayPaymentSignature({
        orderId: String(razorpay_order_id),
        paymentId: String(razorpay_payment_id),
        signature: String(razorpay_signature),
        secret: keySecret,
      });
      if (!sigOk) {
        return res.status(401).json({ success: false, error: 'Invalid Razorpay payment signature.' });
      }
      if (invoice.status !== 'paid') {
        invoice.status = 'paid';
        invoice.paidAt = new Date();
        invoice.paymentMethod = 'online_link';
        invoice.paymentReference = String(razorpay_payment_id);
        await invoice.save();
      }
      const settled = await settleSalonInvoiceSideEffects({
        invoice,
        tenantId: invTenantId,
        branchId: String(invoice.branchId || 'main'),
      });
      return res.status(200).json({
        success: true,
        verified: true,
        provider: 'razorpay',
        invoice,
        enrolledPackages: settled.enrolledPackages,
      });
    }

    const orderId = String(req.body?.orderId || req.body?.order_id || '').trim();
    if (!orderId) {
      return res.status(400).json({ success: false, error: 'orderId is required to verify Cashfree payment.' });
    }
    const verification = await verifyCashfreeOrderStatus({
      tenantId: invTenantId,
      orderId,
      reconcileIfPaid: false,
    });
    const tagInvoiceId = String(verification.order?.order_tags?.invoiceId || '').trim();
    const orderAmount = Number(verification.orderAmount || verification.order?.order_amount || 0);
    if (tagInvoiceId && tagInvoiceId !== String(invoice._id)) {
      return res.status(403).json({
        success: false,
        verified: false,
        error: 'Cashfree order does not belong to this invoice.',
      });
    }
    if (verification.verified && orderAmount + 0.01 < Number(invoice.totalAmount || 0)) {
      return res.status(400).json({
        success: false,
        verified: false,
        error: 'Cashfree paid amount is less than the invoice total.',
      });
    }
    if (verification.verified) {
      await verifyCashfreeOrderStatus({
        tenantId: invTenantId,
        orderId,
        reconcileIfPaid: true,
      });
    }
    if (!verification.verified) {
      return res.status(400).json({
        success: false,
        verified: false,
        orderStatus: verification.orderStatus,
        error: `Cashfree order status is ${verification.orderStatus || 'NOT_PAID'}.`,
      });
    }
    const refreshedInvoice = await SalonInvoice.findOne({ _id: invoice._id, tenantId: invoice.tenantId });
    return res.status(200).json({
      success: true,
      verified: true,
      provider: 'cashfree',
      orderStatus: verification.orderStatus,
      invoice: refreshedInvoice || invoice,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /public/invoices/:id/verify error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ZERO-TRUST AUTHENTICATION & TENANT ISOLATION FOR ALL PROTECTED SALON ROUTES
// ─────────────────────────────────────────────────────────────────────────────
router.use(requireAuth);
router.use(enforceTenantScope);
router.use(requireTenantEntitlement('hasCustomDomainAdapter'));
router.use((req: Request, res: Response, next: NextFunction) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode >= 200 && res.statusCode < 400) {
        try {
          const tid = getTenantId(req);
          if (tid) invalidateSalonReportCache(tid);
        } catch {}
      }
    });
  }
  next();
});

const salonBranchAccessCache = new Map<string, { branchId: string | null; expiresAt: number }>();
const SALON_BRANCH_CACHE_TTL_MS = 45_000;

export function invalidateSalonBranchCache(tenantId?: string | null, email?: string | null) {
  invalidateSalonPersonaCache(tenantId, email);
  if (!tenantId && !email) {
    salonBranchAccessCache.clear();
    return;
  }
  const cleanEmail = email ? String(email).trim().toLowerCase() : '';
  const tidStr = tenantId ? String(tenantId) : '';
  for (const key of Array.from(salonBranchAccessCache.keys())) {
    if ((tidStr && key.startsWith(`${tidStr}:`)) || (cleanEmail && key.endsWith(`:${cleanEmail}`))) {
      salonBranchAccessCache.delete(key);
    }
  }
}

async function isClientAssignedToStylist(
  tenantId: string,
  clientDoc: any,
  personaCtx: { salonStaffId: string | null; salonStaffName: string | null }
): Promise<boolean> {
  if (!clientDoc) return false;
  const stylistOr: any[] = [];
  if (personaCtx.salonStaffId) {
    stylistOr.push({ stylistId: personaCtx.salonStaffId });
    stylistOr.push({ 'services.stylistId': personaCtx.salonStaffId });
  }
  if (personaCtx.salonStaffName) {
    const safeName = escapeRegex(personaCtx.salonStaffName);
    stylistOr.push({ stylistName: { $regex: `^${safeName}$`, $options: 'i' } });
    stylistOr.push({ 'services.stylistName': { $regex: `^${safeName}$`, $options: 'i' } });
  }
  if (stylistOr.length === 0) return false;
  const clientOr: any[] = [{ clientId: String(clientDoc._id) }];
  if (clientDoc.phone) clientOr.push({ clientPhone: String(clientDoc.phone).trim() });
  const tenantScope = await getTenantQueryValue(tenantId);
  const found = await SalonAppointment.findOne({
    tenantId: tenantScope,
    $and: [{ $or: clientOr }, { $or: stylistOr }],
  })
    .select('_id')
    .lean();
  return Boolean(found);
}

const requireSalonManagerOrAccountant = async (req: Request, res: Response, next: NextFunction) => {
  const roleUpper = String((req as any).user?.role || '').toUpperCase();
  if (['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'].includes(roleUpper)) {
    return next();
  }
  const ctx = await resolveSalonPersonaContext(req);
  if (ctx.isExplicitPersona && ['owner', 'branch_manager', 'accountant'].includes(ctx.persona)) {
    return next();
  }
  return res.status(403).json({
    success: false,
    code: 'ROLE_ACCESS_DENIED',
    error: 'Manager or Accountant authorization required.',
  });
};

router.use(async (req: Request, res: Response, next: NextFunction) => {
  const user = (req as any).user;
  if (req.method !== 'GET' && req.method !== 'HEAD' && user?.role === 'VIEWER') {
    res.status(403).json({ success: false, error: 'Read-only role cannot perform mutations.' });
    return;
  }

  // Enforce staff branch binding for non-admin roles when x-branch-id / branchId is specified
  if (user && !['SUPER_ADMIN', 'TENANT_ADMIN'].includes(String(user.role || '').toUpperCase()) && (user.userId || user.email)) {
    try {
      const tenantId = getTenantId(req);
      const { mongoTenantId: branchCacheMongoId } = await resolveMongoTenantId(tenantId).catch(() => ({ mongoTenantId: null }));
      const canonicalBranchTid = branchCacheMongoId || tenantId;
      const userIdStr = user.userId ? String(user.userId) : '';
      const emailLower = user.email ? String(user.email).trim().toLowerCase() : '';
      const cacheKey = `${canonicalBranchTid}:${userIdStr}:${emailLower}`;
      let cached = salonBranchAccessCache.get(cacheKey);
      if (!cached || Date.now() > cached.expiresAt) {
        const tenantScope = await getTenantQueryValue(tenantId);
        const staffOr: any[] = [];
        if (userIdStr) staffOr.push({ userId: userIdStr });
        if (emailLower) staffOr.push({ email: emailLower });
        const sStaff: any =
          staffOr.length > 0
            ? await SalonStaff.findOne({
                tenantId: tenantScope,
                isActive: { $ne: false },
                $or: staffOr,
              })
                .select('branchId')
                .lean()
            : null;
        let resolved = sStaff?.branchId && sStaff.branchId !== 'all' ? normalizeSalonBranchId(String(sStaff.branchId)) : null;
        if (
          !resolved &&
          userIdStr &&
          mongoose.Types.ObjectId.isValid(String(tenantId)) &&
          mongoose.Types.ObjectId.isValid(userIdStr)
        ) {
          const membership: any = await Membership.findOne({
            tenantId,
            userId: userIdStr,
            status: 'active',
          })
            .select('subEntityId')
            .lean();
          if (membership?.subEntityId && membership.subEntityId !== 'all') {
            resolved = normalizeSalonBranchId(String(membership.subEntityId));
          }
        }
        if (salonBranchAccessCache.size >= 1000) {
          const oldest = salonBranchAccessCache.keys().next().value;
          if (oldest !== undefined) salonBranchAccessCache.delete(oldest);
        }
        cached = { branchId: resolved, expiresAt: Date.now() + SALON_BRANCH_CACHE_TTL_MS };
        salonBranchAccessCache.set(cacheKey, cached);
      }
      if (cached.branchId) {
        const rawRequested = req.query.branchId ?? req.body?.branchId ?? req.headers['x-branch-id'];
        if (typeof rawRequested === 'string' && rawRequested.trim() && rawRequested !== 'undefined' && rawRequested !== 'null') {
          const normalizedReq = normalizeSalonBranchId(rawRequested);
          const sameBranch =
            normalizedReq === cached.branchId ||
            (isPrimarySalonBranchId(normalizedReq) && isPrimarySalonBranchId(cached.branchId));
          if (!sameBranch) {
            res.status(403).json({
              success: false,
              error: `Access denied for branch "${rawRequested}". Your account is scoped to "${cached.branchId}".`,
              code: 'BRANCH_ACCESS_DENIED',
            });
            return;
          }
        } else {
          req.headers['x-branch-id'] = cached.branchId;
        }
      }
    } catch (err: any) {
      console.error('[SalonRouter] Branch access lookup failed (fail-closed):', err?.message || err);
      res.status(500).json({
        success: false,
        error: 'Unable to verify branch access.',
        code: 'BRANCH_ACCESS_VERIFICATION_FAILED',
      });
      return;
    }
  }

  if (req.method === 'GET' && !req.path.startsWith('/seed-mock')) {
    const branchId = extractBranchId(req);
    if (branchId === 'branch_sal_kochi' || branchId === 'branch_sal_bangalore') {
      try {
        await ensureSecondaryCatalogSalonBranch(getTenantId(req), branchId);
      } catch {}
    }
  }
  next();
});

// ─────────────────────────────────────────────────────────────────────────────
// SERVICES / TREATMENT MENU ROUTES (MODULE 1)
// ─────────────────────────────────────────────────────────────────────────────

router.get('/services', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { category, search } = req.query;

    const tenantScope = await getTenantQueryValue(tenantId);
    if (!isSeedCheckMemoizedNonEmpty('services', tenantId)) {
      if ((await isDemoTenantId(tenantId)) && !(await isSmallSeedMode(tenantId, 'salon'))) {
        const totalCount = await SalonService.countDocuments({ tenantId: tenantScope });
        if (totalCount === 0) {
          const seeded = DEFAULT_SALON_SERVICES.map(s => ({ ...s, tenantId, branchId: 'main' }));
          await SalonService.insertMany(seeded);
        }
      }
      markSeedCheckNonEmpty('services', tenantId);
    }

    const extra: Record<string, any> = { isActive: true };

    if (category && category !== 'All' && category !== 'all') {
      extra.category = category;
    }

    let searchOr: any[] | undefined;
    if (search && typeof search === 'string' && search.trim()) {
      const safe = escapeRegex(search);
      searchOr = [
        { name: { $regex: safe, $options: 'i' } },
        { category: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } }
      ];
    }

    const query = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const services = await SalonService.find(query).sort({ category: 1, name: 1 }).lean();
    return res.status(200).json({ success: true, count: services.length, services });
  } catch (err: any) {
    console.error('[SalonRouter] GET /services error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post(
  '/services',
  requireSalonRoleOrPersona(['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'], ['owner', 'branch_manager']),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      name,
      category,
      description,
      durationMinutes,
      price,
      costPrice,
      commissionRate,
      gstRate,
      taxInclusive,
      hsnSac,
      bufferTimeMinutes,
      onlineBookable,
    } = req.body;

    if (!name || !category || price === undefined) {
      return res.status(400).json({ success: false, error: 'Name, category, and price are required.' });
    }

    const parsedGstRate =
      gstRate !== undefined && gstRate !== null && gstRate !== '' && Number.isFinite(Number(gstRate))
        ? Math.max(0, Math.min(100, Number(gstRate)))
        : 18;
    const parsedTaxInclusive = taxInclusive !== undefined ? Boolean(taxInclusive) : false;
    const cleanHsnSac = hsnSac !== undefined && hsnSac !== null ? String(hsnSac).trim() : '';

    const service = await SalonService.create({
      tenantId,
      branchId,
      name: String(name).trim(),
      category: String(category).trim(),
      description: description ? String(description).trim() : '',
      durationMinutes: Number(durationMinutes) || 45,
      price: Number(price) || 0,
      costPrice: Number(costPrice) || 0,
      commissionRate: commissionRate !== undefined && commissionRate !== null && commissionRate !== '' ? Number(commissionRate) : 0,
      gstRate: parsedGstRate,
      taxInclusive: parsedTaxInclusive,
      hsnSac: cleanHsnSac,
      bufferTimeMinutes: Number(bufferTimeMinutes) || 5,
      onlineBookable: onlineBookable !== undefined ? Boolean(onlineBookable) : true,
      isActive: true
    });

    return res.status(201).json({ success: true, service });
  } catch (err: any) {
    console.error('[SalonRouter] POST /services error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.put(
  '/services/:id',
  requireSalonRoleOrPersona(['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'], ['owner', 'branch_manager']),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    const updateData = pickAllowedFields(req.body, [
      'name',
      'category',
      'description',
      'durationMinutes',
      'price',
      'costPrice',
      'commissionRate',
      'gstRate',
      'taxInclusive',
      'hsnSac',
      'bufferTimeMinutes',
      'onlineBookable',
      'isActive',
      ...(String((req as any).user?.role || '').toUpperCase().match(/^(SUPER_ADMIN|TENANT_ADMIN)$/)
        ? ['branchId']
        : []),
    ]);

    if (updateData.gstRate !== undefined) {
      const nGst = Number(updateData.gstRate);
      if (Number.isFinite(nGst)) {
        updateData.gstRate = Math.max(0, Math.min(100, nGst));
      } else {
        delete updateData.gstRate;
      }
    }
    if (updateData.taxInclusive !== undefined) {
      updateData.taxInclusive = Boolean(updateData.taxInclusive);
    }
    if (updateData.hsnSac !== undefined) {
      updateData.hsnSac = String(updateData.hsnSac ?? '').trim();
    }

    const updated = await SalonService.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: id } }),
      { $set: updateData },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    return res.status(200).json({ success: true, service: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /services/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

const requireSalonAdmin = requireRole('TENANT_ADMIN', 'SUPER_ADMIN');
const requireSalonManager = requireRole('TENANT_ADMIN', 'MANAGER', 'SUPER_ADMIN');

router.delete('/services/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    const updated = await SalonService.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: id } }),
      { $set: { isActive: false } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Service not found.' });
    }

    return res.status(200).json({ success: true, message: 'Service deactivated successfully.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /services/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// CLIENTS / CRM & TREATMENT HISTORY ROUTES (MODULE 2)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/clients
 * Lists all clients for tenant with optional segment, search, and auto-seeding.
 */
router.get('/clients', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { segment, search } = req.query;

    const tenantScope = await getTenantQueryValue(tenantId);
    if (!isSeedCheckMemoizedNonEmpty('clients', tenantId)) {
      if ((await isDemoTenantId(tenantId)) && !(await isSmallSeedMode(tenantId, 'salon'))) {
        const totalCount = await SalonClient.countDocuments({ tenantId: tenantScope });
        if (totalCount === 0) {
          const seeded = DEFAULT_SALON_CLIENTS.map(c => ({ ...c, tenantId, branchId: 'main' }));
          await SalonClient.insertMany(seeded);
        }
      }
      markSeedCheckNonEmpty('clients', tenantId);
    }

    const extra: Record<string, any> = {};
    if (segment && segment !== 'All' && segment !== 'all') {
      extra.segment = segment;
    }

    let searchOr: any[] | undefined;
    if (search && typeof search === 'string' && search.trim()) {
      const safe = escapeRegex(search);
      searchOr = [
        { name: { $regex: safe, $options: 'i' } },
        { phone: { $regex: safe, $options: 'i' } },
        { email: { $regex: safe, $options: 'i' } }
      ];
    }

    const query = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const clientPersonaCtx = await resolveSalonPersonaContext(req);
    if (clientPersonaCtx.isExplicitPersona && clientPersonaCtx.persona === 'stylist') {
      const stylistOr: any[] = [];
      if (clientPersonaCtx.salonStaffId) {
        stylistOr.push({ stylistId: clientPersonaCtx.salonStaffId });
        stylistOr.push({ 'services.stylistId': clientPersonaCtx.salonStaffId });
      }
      if (clientPersonaCtx.salonStaffName) {
        const safeName = escapeRegex(clientPersonaCtx.salonStaffName);
        stylistOr.push({ stylistName: { $regex: `^${safeName}$`, $options: 'i' } });
        stylistOr.push({ 'services.stylistName': { $regex: `^${safeName}$`, $options: 'i' } });
      }
      const assignedAppts = stylistOr.length > 0
        ? await SalonAppointment.find({ tenantId: await getTenantQueryValue(tenantId), $or: stylistOr })
            .select('clientId clientPhone')
            .lean()
        : [];
      const allowedIds = Array.from(
        new Set(assignedAppts.map((a: any) => String(a.clientId || '')).filter((id) => mongoose.Types.ObjectId.isValid(id)))
      );
      const allowedPhones = Array.from(
        new Set(assignedAppts.map((a: any) => String(a.clientPhone || '').trim()).filter(Boolean))
      );
      const scopedOr: any[] = [];
      if (allowedIds.length > 0) scopedOr.push({ _id: { $in: allowedIds } });
      if (allowedPhones.length > 0) scopedOr.push({ phone: { $in: allowedPhones } });
      if (scopedOr.length === 0) {
        return res.status(200).json({ success: true, clients: [] });
      }
      (query as any).$and = [...((query as any).$and || []), { $or: scopedOr }];
    }
    const clients = await SalonClient.find(query).sort({ updatedAt: -1 }).lean();
    return res.status(200).json({ success: true, count: clients.length, clients });
  } catch (err: any) {
    console.error('[SalonRouter] GET /clients error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/clients
 * Create a new client record.
 */
router.post('/clients', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const rawBranch = normalizeSalonBranchId(extractBranchId(req));
    const branchId = rawBranch === 'all' ? 'main' : rawBranch;
    const {
      name,
      phone,
      email,
      gender,
      dateOfBirth,
      anniversaryDate,
      referralSource,
      segment,
      membershipTier,
      preferredStylist,
      colorFormulaNotes,
      patchTestAlert,
      generalNotes,
      tags,
    } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ success: false, error: 'Name and phone number are required.' });
    }
    const cleanDob = typeof dateOfBirth === 'string' ? dateOfBirth.trim() : '';
    if (cleanDob && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) {
      return res.status(400).json({ success: false, error: 'Valid date of birth (yyyy-mm-dd) is required.' });
    }
    const cleanAnniversary =
      typeof anniversaryDate === 'string'
        ? anniversaryDate.trim().slice(0, 10)
        : anniversaryDate instanceof Date && !Number.isNaN(anniversaryDate.getTime())
        ? anniversaryDate.toISOString().slice(0, 10)
        : '';
    if (cleanAnniversary && !/^\d{4}-\d{2}-\d{2}$/.test(cleanAnniversary)) {
      return res.status(400).json({ success: false, error: 'Valid anniversary date (yyyy-mm-dd) is required.' });
    }
    const cleanReferral = typeof referralSource === 'string' ? referralSource.trim() : '';

    const client = await SalonClient.create({
      tenantId,
      branchId,
      name: String(name).trim(),
      phone: normalizeIndianPhone(String(phone)) || String(phone).trim(),
      email: email ? String(email).trim() : undefined,
      gender: gender || 'female',
      ...(cleanDob ? { dateOfBirth: cleanDob } : {}),
      ...(cleanAnniversary ? { anniversaryDate: cleanAnniversary } : {}),
      ...(cleanReferral ? { referralSource: cleanReferral } : {}),
      segment: segment || 'New',
      membershipTier: membershipTier || 'None',
      preferredStylist,
      colorFormulaNotes,
      patchTestAlert,
      generalNotes,
      tags: Array.isArray(tags) && tags.length > 0 ? tags : ['New Client'],
      loyaltyPoints: 0,
      walletBalance: 0,
      totalVisits: 0,
      totalSpent: 0
    });
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    try {
      const { mongoTenantId: clientTenantId } = await resolveMongoTenantId(tenantId);
      if (clientTenantId && mongoose.Types.ObjectId.isValid(clientTenantId)) {
        const syncedCust = await findCustomerByPhoneOrIdForSalon(clientTenantId, {
          salonClientId: client._id.toString(),
          phone: client.phone,
        });
        if (syncedCust) {
          const clientCtx = await buildSalonWorkflowContext({
            tenantId,
            branchId,
            extra: {
              clientId: client._id.toString(),
              clientName: client.name,
              preferredStylist: client.preferredStylist || '',
              segment: client.segment || 'New',
            },
          }).catch(() => ({
            vertical: 'salon',
            branchId,
            clientId: client._id.toString(),
            clientName: client.name,
          }));
          void triggerWorkflowsForEvent(clientTenantId, 'client_created', syncedCust, clientCtx).catch(() => {});
        }
      }
    } catch {
      // Non-fatal automation trigger notice
    }

    return res.status(201).json({ success: true, client });
  } catch (err: any) {
    console.error('[SalonRouter] POST /clients error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/clients/:id
 * Fetch single client by ID.
 */
router.get('/clients/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const client = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const cGetCtx = await resolveSalonPersonaContext(req);
    if (cGetCtx.isExplicitPersona && cGetCtx.persona === 'stylist') {
      const assigned = await isClientAssignedToStylist(tenantId, client, cGetCtx);
      if (!assigned) {
        return res.status(403).json({
          success: false,
          code: 'ROLE_ACCESS_DENIED',
          error: 'Stylists can only view clients assigned to their appointments.',
        });
      }
    }
    return res.status(200).json({ success: true, client });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/clients/:id/history
 * Read-only aggregated treatment history merged from SalonClient.treatmentHistory,
 * completed SalonAppointments, and paid SalonInvoice service line items.
 */
router.get('/clients/:id/history', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const tenantScope = await getTenantQueryValue(tenantId);
    const client = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    ).lean() as any;
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const cHistCtx = await resolveSalonPersonaContext(req);
    if (cHistCtx.isExplicitPersona && cHistCtx.persona === 'stylist') {
      const assigned = await isClientAssignedToStylist(tenantId, client, cHistCtx);
      if (!assigned) {
        return res.status(403).json({
          success: false,
          code: 'ROLE_ACCESS_DENIED',
          error: 'Stylists can only view history for clients assigned to their appointments.',
        });
      }
    }

    const clientIdStr = String(client._id);
    const rawDigits = String(client.phone || '').replace(/\D/g, '');
    const lastTen = rawDigits.length >= 10 ? rawDigits.slice(-10) : rawDigits;
    const phoneMatchOr: any[] = [{ clientId: clientIdStr }];
    if (lastTen) {
      phoneMatchOr.push({ clientPhone: { $regex: `${lastTen}$` } });
    }

    const [completedAppointments, paidInvoices] = await Promise.all([
      SalonAppointment.find({
        tenantId: tenantScope,
        status: 'completed',
        $or: phoneMatchOr,
      })
        .sort({ completedAt: -1, scheduledTime: -1 })
        .limit(100)
        .lean(),
      SalonInvoice.find({
        tenantId: tenantScope,
        status: 'paid',
        $or: phoneMatchOr,
      })
        .sort({ paidAt: -1, createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    type MergedVisit = {
      date: string;
      serviceName: string;
      stylistName: string;
      price: number;
      notes?: string;
      colorFormula?: string;
      source: 'treatment' | 'appointment' | 'invoice';
      invoiceId?: string;
    };

    const merged: MergedVisit[] = [];
    const seenKeys = new Set<string>();

    const toDayKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const pushUnique = (entry: MergedVisit) => {
      const dt = new Date(entry.date);
      const validIso = Number.isNaN(dt.getTime()) ? new Date().toISOString() : dt.toISOString();
      const day = Number.isNaN(dt.getTime()) ? '' : toDayKey(dt);
      const key = `${day}|${entry.serviceName.trim().toLowerCase()}|${Math.round(entry.price || 0)}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      merged.push({ ...entry, date: validIso });
    };

    // 1. Direct treatmentHistory entries (highest detail: includes colorFormula)
    for (const t of Array.isArray(client.treatmentHistory) ? client.treatmentHistory : []) {
      if (!t?.serviceName) continue;
      pushUnique({
        date: t.date ? new Date(t.date).toISOString() : new Date().toISOString(),
        serviceName: String(t.serviceName).trim(),
        stylistName: String(t.stylistName || client.preferredStylist || 'Salon Stylist').trim(),
        price: Number(t.price) || 0,
        notes: t.notes ? String(t.notes).trim() : undefined,
        colorFormula: t.colorFormula ? String(t.colorFormula).trim() : undefined,
        source: 'treatment',
      });
    }

    // 2. Paid invoices (service line items)
    for (const inv of paidInvoices as any[]) {
      const invDate = inv.paidAt || inv.createdAt || new Date();
      for (const item of Array.isArray(inv.lineItems) ? inv.lineItems : []) {
        if (!item?.name || (item.itemType && item.itemType !== 'service')) continue;
        pushUnique({
          date: new Date(invDate).toISOString(),
          serviceName: String(item.name).trim(),
          stylistName: String(item.staffName || client.preferredStylist || 'Salon Stylist').trim(),
          price: Number(item.totalPrice ?? item.unitPrice) || 0,
          notes: inv.notes ? String(inv.notes).trim() : undefined,
          source: 'invoice',
          invoiceId: inv.invoiceId ? String(inv.invoiceId) : undefined,
        });
      }
    }

    // 3. Completed appointments
    for (const appt of completedAppointments as any[]) {
      if (!appt?.serviceName) continue;
      const apptDate = appt.completedAt || appt.scheduledTime || appt.createdAt || new Date();
      pushUnique({
        date: new Date(apptDate).toISOString(),
        serviceName: String(appt.serviceName).trim(),
        stylistName: String(appt.stylistName || client.preferredStylist || 'Salon Stylist').trim(),
        price: Number(appt.price) || 0,
        notes: appt.notes ? String(appt.notes).trim() : undefined,
        source: 'appointment',
      });
    }

    merged.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return res.status(200).json({
      success: true,
      count: merged.length,
      history: merged,
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /clients/:id/history error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/clients/:id
 * Update client details or color formulas.
 */
router.put('/clients/:id', blockExplicitSalonPersonas(['accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const cPutCtx = await resolveSalonPersonaContext(req);
    if (cPutCtx.isExplicitPersona && cPutCtx.persona === 'stylist') {
      const targetCli = await SalonClient.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
      ).lean();
      if (!targetCli) return res.status(404).json({ success: false, error: 'Client not found.' });
      const assigned = await isClientAssignedToStylist(tenantId, targetCli, cPutCtx);
      if (!assigned) {
        return res.status(403).json({
          success: false,
          code: 'ROLE_ACCESS_DENIED',
          error: 'Stylists can only update clients assigned to their appointments.',
        });
      }
    }
    const canMoveClientBranch = ['SUPER_ADMIN', 'TENANT_ADMIN'].includes(
      String((req as any).user?.role || '').toUpperCase()
    );
    const updateData = pickAllowedFields(req.body, [
      'name',
      'phone',
      'email',
      'gender',
      'dateOfBirth',
      'anniversaryDate',
      'referralSource',
      'segment',
      'membershipTier',
      'preferredStylist',
      'colorFormulaNotes',
      'patchTestAlert',
      'generalNotes',
      'tags',
      ...(canMoveClientBranch ? ['branchId'] : []),
    ]);

    const CLEARABLE_CLIENT_FIELDS = [
      'email',
      'dateOfBirth',
      'anniversaryDate',
      'referralSource',
      'preferredStylist',
      'colorFormulaNotes',
      'patchTestAlert',
      'generalNotes',
    ] as const;
    const clearSet = new Set<string>();
    if (Array.isArray(req.body?.clearFields)) {
      for (const rawField of req.body.clearFields) {
        const key = String(rawField || '').trim();
        if ((CLEARABLE_CLIENT_FIELDS as readonly string[]).includes(key)) {
          clearSet.add(key);
        }
      }
    }
    for (const key of CLEARABLE_CLIENT_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(req.body || {}, key)) {
        const val = req.body[key];
        if (val === null || (typeof val === 'string' && val.trim() === '')) {
          clearSet.add(key);
        }
      }
    }

    const unsetData: Record<string, 1> = {};
    for (const key of clearSet) {
      delete updateData[key];
      unsetData[key] = 1;
    }

    if (updateData.dateOfBirth !== undefined) {
      const dobStr = String(updateData.dateOfBirth).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dobStr)) {
        return res.status(400).json({ success: false, error: 'Valid date of birth (yyyy-mm-dd) is required.' });
      }
      updateData.dateOfBirth = dobStr;
    }
    if (updateData.anniversaryDate !== undefined) {
      const rawAnniv = updateData.anniversaryDate;
      const annivStr =
        rawAnniv instanceof Date && !Number.isNaN(rawAnniv.getTime())
          ? rawAnniv.toISOString().slice(0, 10)
          : String(rawAnniv).trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(annivStr)) {
        return res.status(400).json({ success: false, error: 'Valid anniversary date (yyyy-mm-dd) is required.' });
      }
      updateData.anniversaryDate = annivStr;
    }
    if (updateData.phone !== undefined) {
      const normalizedPhone = normalizeIndianPhone(String(updateData.phone));
      if (!normalizedPhone || normalizedPhone.replace(/\D/g, '').length < 8) {
        return res.status(400).json({ success: false, error: 'Please provide a valid phone number.' });
      }
      updateData.phone = normalizedPhone;
    }

    const updateQuery: Record<string, any> = {};
    if (Object.keys(updateData).length > 0) updateQuery.$set = updateData;
    if (Object.keys(unsetData).length > 0) updateQuery.$unset = unsetData;

    const clientFilter = await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } });
    const updated =
      Object.keys(updateQuery).length > 0
        ? await SalonClient.findOneAndUpdate(clientFilter, updateQuery, { new: true })
        : await SalonClient.findOne(clientFilter);
    if (updated) {
      await syncSalonClientToCustomer(updated, {
        branchId,
        syncTagsReplace: updateData.tags !== undefined,
      }).catch(() => null);
    }
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    return res.status(200).json({ success: true, client: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/clients/:id/unmask
 * Audited phone reveal for a CRM SalonClient; triggers owner real-time alert on bulk unmasks.
 */
router.post('/clients/:id/unmask', async (req: Request, res: Response) => {
  try {
    const actorUserId = String((req as any).user?.userId || '');
    const actorRole = String((req as any).user?.role || 'AGENT').toUpperCase();
    if (actorRole === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot unmask client phone numbers.' });
    }
    if (!actorUserId || !mongoose.Types.ObjectId.isValid(actorUserId)) {
      return res.status(401).json({ success: false, error: 'Authenticated userId is required.' });
    }
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const client = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    ).lean();
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    const { mongoTenantId } = await resolveMongoTenantId(tenantId);
    const effectiveAuditTenantId =
      mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)
        ? mongoTenantId
        : mongoose.Types.ObjectId.isValid(tenantId)
        ? tenantId
        : null;

    let recentCount = 1;
    let alertTriggered = false;
    if (effectiveAuditTenantId) {
      const unmaskRes = await recordCustomerPhoneUnmask({
        tenantId: effectiveAuditTenantId,
        actorUserId,
        actorName: String((req as any).user?.name || (req as any).user?.email || 'Salon Staff'),
        actorRole,
        targetType: 'salon_client',
        targetId: String((client as any)._id),
        targetName: (client as any).name || '',
        reason: typeof req.body?.reason === 'string' ? req.body.reason : '',
        branchId,
        ipAddress: req.ip || '',
      });
      recentCount = unmaskRes.recentCount;
      alertTriggered = unmaskRes.alertTriggered;
    }

    return res.status(200).json({
      success: true,
      clientId: String((client as any)._id),
      phone: (client as any).phone,
      recentCount,
      alertTriggered,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

const salonGalleryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

/**
 * POST /api/salon/clients/:id/gallery
 * Upload or record a private R2 object key into Client 360 Before/After Photo Vault.
 * Never persists raw public URLs — stores strict private r2Key resolved on GET via presigned URLs.
 */
router.post(
  '/clients/:id/gallery',
  blockExplicitSalonPersonas(['accountant', 'viewer']),
  requireSalonPlanFeature('photoVault', 'Before/After Client Photo Vault requires Salon Pro or higher.'),
  salonGalleryUpload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const actorRole = String((req as any).user?.role || 'AGENT').toUpperCase();
      if (actorRole === 'VIEWER') {
        return res.status(403).json({ success: false, error: 'Read-only accounts cannot modify client gallery.' });
      }
      const tenantId = getTenantId(req);
      const branchId = extractBranchId(req);
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(404).json({ success: false, error: 'Client not found.' });
      }
      const client = await SalonClient.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
      );
      if (!client) {
        return res.status(404).json({ success: false, error: 'Client not found.' });
      }

      const { mongoTenantId } = await resolveMongoTenantId(tenantId);
      const uploadTenantKey = String(mongoTenantId || tenantId);
      let storedKey = '';

      const uploaded = req.file;
      if (uploaded && uploaded.buffer && uploaded.buffer.length > 0) {
        const allowedMimes = new Set([
          'image/jpeg',
          'image/jpg',
          'image/png',
          'image/webp',
          'image/heic',
          'image/heif',
        ]);
        const mime = String(uploaded.mimetype || 'application/octet-stream').toLowerCase();
        if (!allowedMimes.has(mime)) {
          return res.status(400).json({
            success: false,
            error: 'Only JPEG, PNG, WebP, or HEIC images are supported in the photo vault.',
          });
        }
        const { r2Key } = await uploadDirectBufferToR2WithKey(
          uploadTenantKey,
          uploaded.originalname || `client-vault-${Date.now()}.jpg`,
          uploaded.buffer,
          mime,
          {
            r2Subdir: 'salon-client-vault',
            localSubdir: 'salon-client-vault',
            localUrlPrefix: '/api/salon/clients/vault-files',
          }
        );
        storedKey = r2Key;
      } else {
        const rawKey = String(req.body?.key || req.body?.r2Key || '').trim();
        if (!rawKey) {
          return res.status(400).json({
            success: false,
            error: 'Either a multipart image file ("file") or private R2 object key ("key") is required.',
            code: 'PRIVATE_R2_KEY_REQUIRED',
          });
        }
        if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(rawKey) || rawKey.includes('..')) {
          return res.status(400).json({
            success: false,
            error: 'Public raw URLs are forbidden; provide a private tenant-scoped R2 object key.',
            code: 'PUBLIC_URL_FORBIDDEN',
          });
        }
        const expectedPrefix = `tenants/${uploadTenantKey}/`;
        if (!rawKey.startsWith(expectedPrefix)) {
          return res.status(403).json({
            success: false,
            error: 'R2 object key must belong to the active tenant namespace.',
            code: 'INVALID_TENANT_R2_KEY',
          });
        }
        storedKey = rawKey;
      }

      const rawCategory = String(req.body?.category || 'after').trim().toLowerCase();
      const category = (['before', 'after', 'reference', 'other'].includes(rawCategory)
        ? rawCategory
        : 'after') as 'before' | 'after' | 'reference' | 'other';
      const caption = req.body?.caption ? String(req.body.caption).trim().slice(0, 300) : '';
      const parsedTakenAt = req.body?.takenAt ? new Date(req.body.takenAt) : new Date();
      const takenAt = Number.isNaN(parsedTakenAt.getTime()) ? new Date() : parsedTakenAt;
      const uploadedBy = String((req as any).user?.name || (req as any).user?.email || 'Salon Staff').trim();

      if (!Array.isArray(client.mediaVault)) {
        client.mediaVault = [];
      }
      client.mediaVault.push({
        key: storedKey,
        caption,
        category,
        takenAt,
        uploadedBy,
      });
      client.markModified('mediaVault');
      await client.save();

      const savedItem: any = client.mediaVault[client.mediaVault.length - 1];
      const signedUrl = await getPresignedR2ReadUrl(storedKey, 900).catch(() => null);

      return res.status(201).json({
        success: true,
        item: {
          _id: savedItem?._id ? String(savedItem._id) : undefined,
          key: storedKey,
          signedUrl,
          caption,
          category,
          takenAt,
          uploadedBy,
        },
        mediaVaultCount: client.mediaVault.length,
      });
    } catch (err: any) {
      return res.status(err?.status || 500).json({ success: false, error: err?.message || 'Failed to save gallery photo.' });
    }
  }
);

/**
 * GET /api/salon/clients/:id/gallery
 * Resolve short-lived signed R2 read URLs for a client's private Before/After Photo Vault.
 */
router.get(
  '/clients/:id/gallery',
  blockExplicitSalonPersonas(['accountant']),
  requireSalonPlanFeature('photoVault', 'Before/After Client Photo Vault requires Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const client: any = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    )
      .select('mediaVault name')
      .lean();
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    const rawItems: any[] = Array.isArray(client.mediaVault) ? [...client.mediaVault] : [];
    rawItems.sort((a, b) => new Date(b?.takenAt || 0).getTime() - new Date(a?.takenAt || 0).getTime());

    const items = await Promise.all(
      rawItems.map(async (item: any) => {
        const key = String(item?.key || '').trim();
        const signedUrl = key ? await getPresignedR2ReadUrl(key, 900).catch(() => null) : null;
        return {
          _id: item?._id ? String(item._id) : undefined,
          key,
          signedUrl,
          caption: item?.caption || '',
          category: item?.category || 'after',
          takenAt: item?.takenAt || null,
          uploadedBy: item?.uploadedBy || '',
        };
      })
    );

    return res.status(200).json({
      success: true,
      clientId: String(client._id),
      clientName: client.name,
      items,
      total: items.length,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to load gallery.' });
  }
});

/**
 * GET /api/salon/clients/vault-files/:fileName
 * Authenticated local fallback stream for Photo Vault images when Cloudflare R2 env vars are unset.
 */
router.get('/clients/vault-files/:fileName', (req: Request, res: Response) => {
  try {
    const safeFile = path.basename(String(req.params.fileName || ''));
    if (!safeFile || safeFile === '.' || safeFile === '..') {
      return res.status(400).json({ success: false, error: 'Invalid vault file name.' });
    }
    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'salon-client-vault');
    const resolvedPath = path.resolve(uploadsDir, safeFile);
    if (!resolvedPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return res.status(404).json({ success: false, error: 'Vault file not found.' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(resolvedPath);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to read vault file.' });
  }
});

/**
 * POST /api/salon/clients/:id/wallet-adjust
 * Inline admin/manager credit or debit adjustment on a SalonClient wallet balance,
 * synced bidirectionally to core Customer.
 */
router.post('/clients/:id/wallet-adjust', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    const { amount, type, reason } = req.body || {};
    const numericAmount = round2(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Adjustment amount must be greater than 0.' });
    }
    const cleanType = String(type || '').trim().toLowerCase();
    if (cleanType !== 'credit' && cleanType !== 'debit') {
      return res.status(400).json({ success: false, error: 'Adjustment type must be "credit" or "debit".' });
    }

    const client = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    const previousBalance = round2(Number(client.walletBalance || 0));
    if (cleanType === 'debit' && previousBalance < numericAmount) {
      return res.status(400).json({
        success: false,
        error: `Insufficient wallet balance (₹${previousBalance.toLocaleString('en-IN')} available).`,
        code: 'INSUFFICIENT_WALLET_BALANCE',
      });
    }

    const nextBalance =
      cleanType === 'credit'
        ? round2(previousBalance + numericAmount)
        : Math.max(0, round2(previousBalance - numericAmount));

    client.walletBalance = nextBalance;
    await client.save();
    await syncSalonClientToCustomer(client, { branchId: client.branchId || branchId }).catch(() => null);

    return res.status(200).json({
      success: true,
      clientId: String(client._id),
      previousBalance,
      walletBalance: nextBalance,
      adjustment: {
        type: cleanType,
        amount: numericAmount,
        reason: typeof reason === 'string' ? reason.trim() : '',
      },
      client,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to adjust client wallet.' });
  }
});

/**
 * DELETE /api/salon/clients/:id
 * Delete client record.
 */
router.delete('/clients/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const deleted = await SalonClient.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    return res.status(200).json({ success: true, message: 'Client removed successfully.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/clients/:id/treatment
 * Log a new treatment in client's color & service history.
 */
router.post('/clients/:id/treatment', blockExplicitSalonPersonas(['accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    const cTreatCtx = await resolveSalonPersonaContext(req);
    if (cTreatCtx.isExplicitPersona && cTreatCtx.persona === 'stylist') {
      const targetCli = await SalonClient.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
      ).lean();
      if (!targetCli) return res.status(404).json({ success: false, error: 'Client not found.' });
      const assigned = await isClientAssignedToStylist(tenantId, targetCli, cTreatCtx);
      if (!assigned) {
        return res.status(403).json({
          success: false,
          code: 'ROLE_ACCESS_DENIED',
          error: 'Stylists can only log treatments for clients assigned to their appointments.',
        });
      }
    }
    const { serviceName, stylistName, price, notes, colorFormula } = req.body;
    const numericPrice = Number(price) || 0;
    const earnedPoints = Math.floor(numericPrice / 100);

    const treatment = {
      date: new Date(),
      serviceName,
      stylistName,
      price: numericPrice,
      notes,
      colorFormula
    };

    const setFields: Record<string, any> = { lastVisit: new Date() };
    if (colorFormula && String(colorFormula).trim()) {
      setFields.colorFormulaNotes = String(colorFormula).trim();
    }

    const client = await SalonClient.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      {
        $push: { treatmentHistory: { $each: [treatment], $position: 0 } },
        $inc: { totalVisits: 1, totalSpent: numericPrice, loyaltyPoints: earnedPoints },
        $set: setFields
      },
      { new: true }
    );

    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    return res.status(200).json({ success: true, client });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/dashboard
 * Live pulse metrics for salon cockpit from MongoDB.
 */
router.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (branchId === 'all') {
      const dCaps = await loadSalonTenantCapabilities(tenantId);
      if (!dCaps.features.consolidatedAllBranchesAnalytics) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'consolidatedAllBranchesAnalytics',
          currentTier: dCaps.id,
          requiredTier: 'ultra',
          error: 'Consolidated All-Branches dashboard requires Salon Ultra.',
        });
      }
    }
    const dashPersonaCtx = await resolveSalonPersonaContext(req);
    const hideDashFinancials =
      dashPersonaCtx.isExplicitPersona &&
      (dashPersonaCtx.persona === 'stylist' || dashPersonaCtx.persona === 'viewer');
    const now = new Date();
    const nowIst = getIstComponents(now);
    const todayStart = makeIstDate(nowIst.year, nowIst.month, nowIst.day, 0, 0, 0, 0);
    const todayEnd = makeIstDate(nowIst.year, nowIst.month, nowIst.day, 23, 59, 59, 999);

    const [
      svcFilter,
      clientFilter,
      apptFilter,
      invFilter,
      staffFilter,
      waitFilter
    ] = await Promise.all([
      buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId, extra: { scheduledTime: { $gte: todayStart, $lte: todayEnd } } }),
      buildSalonFilter(tenantId, { branchId, extra: { status: { $nin: ['cancelled', 'refunded'] }, createdAt: { $gte: todayStart, $lte: todayEnd } } }),
      buildSalonFilter(tenantId, { branchId, extra: { isActive: true, status: { $nin: ['off_duty', 'absent'] } } }),
      buildSalonFilter(tenantId, { branchId, extra: { status: { $in: ['Waiting', 'Notified'] } } })
    ]);

    const [
      serviceCount,
      clientCount,
      todayAppts,
      todayInvoices,
      activeStylists,
      standbyWaitlist
    ] = await Promise.all([
      SalonService.countDocuments(svcFilter),
      SalonClient.countDocuments(clientFilter),
      SalonAppointment.find(apptFilter).select('status').lean(),
      SalonInvoice.find(invFilter).select('totalAmount').lean(),
      SalonStaff.countDocuments(staffFilter),
      SalonWaitlist.countDocuments(waitFilter)
    ]);

    const inChairNow = todayAppts.filter((a: any) => a.status === 'in_chair').length;
    const grossSalesToday = todayInvoices.reduce((sum: number, inv: any) => sum + Number(inv.totalAmount || 0), 0);

    return res.status(200).json({
      success: true,
      stats: {
        todayBookings: todayAppts.length,
        inChairNow,
        grossSalesToday: hideDashFinancials ? null : grossSalesToday,
        activeStylists,
        standbyWaitlist,
        totalServices: serviceCount,
        totalClients: hideDashFinancials ? null : clientCount
      }
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/reports/summary
 * Consolidated yesterday-anchored rolling period report (week | month | quarter | year) for Super Admins & Managers.
 */
router.get('/reports/summary', async (req: Request, res: Response) => {
  try {
    const scope = normalizeReportScope(req.query.scope);
    if (!scope) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_REPORT_SCOPE',
        error: 'Reporting is available for week, month, quarter, or year scopes (day is excluded).',
      });
    }

    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const access = await verifySalonReportAccess({
      tenantId,
      user: (req as any).user,
    });
    if (!access.allowed || access.roleScope === 'denied') {
      return res.status(403).json({
        success: false,
        code: 'REPORT_ACCESS_DENIED',
        error: 'Reports are restricted to Super Admins and Salon Managers.',
      });
    }

    const reportCaps = await loadSalonTenantCapabilities(tenantId);
    if (!reportCaps.features.periodReportsPdf) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        feature: 'periodReportsPdf',
        currentTier: reportCaps.id,
        requiredTier: 'pro',
        error: 'Period financial reports & PDF exports require Salon Pro or higher.',
      });
    }
    if (branchId === 'all' && !reportCaps.features.consolidatedAllBranchesAnalytics) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        feature: 'consolidatedAllBranchesAnalytics',
        currentTier: reportCaps.id,
        requiredTier: 'ultra',
        error: 'Consolidated All-Branches analytics requires Salon Ultra.',
      });
    }

    const rawSections = typeof req.query.sections === 'string' ? req.query.sections.trim() : 'all';
    const requestedSections: SalonReportSectionId[] =
      !rawSections || rawSections === 'all'
        ? ALL_SALON_REPORT_SECTIONS
        : rawSections
            .split(',')
            .map((s) => s.trim())
            .filter((s): s is SalonReportSectionId =>
              ALL_SALON_REPORT_SECTIONS.includes(s as SalonReportSectionId)
            );

    const report = await generateSalonReport({
      tenantId,
      branchId,
      businessName: typeof req.query.businessName === 'string' ? req.query.businessName.trim() : undefined,
      scope,
      anchorDate: typeof req.query.anchorDate === 'string' ? req.query.anchorDate.trim() : undefined,
      requestedSections: requestedSections.length > 0 ? requestedSections : ALL_SALON_REPORT_SECTIONS,
      roleScope: access.roleScope,
    });

    return res.status(200).json({ success: true, report });
  } catch (err: any) {
    console.error('[SalonRouter] GET /reports/summary error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Failed to generate Salon report.' });
  }
});

/**
 * GET /api/salon/widgets-telemetry
 * Real MongoDB time-scoped (day/week/month/quarter/year) telemetry for all 20 Salon OS Dashboard Bento widgets.
 */
router.get('/widgets-telemetry', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (branchId === 'all') {
      const wtCaps = await loadSalonTenantCapabilities(tenantId);
      if (!wtCaps.features.consolidatedAllBranchesAnalytics) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'consolidatedAllBranchesAnalytics',
          currentTier: wtCaps.id,
          requiredTier: 'ultra',
          error: 'Consolidated All-Branches telemetry requires Salon Ultra.',
        });
      }
    }
    const timeScope = normalizeWidgetTimeScope(req.query.timeScope, 'day');
    const wallNow = new Date();
    const parseSelectedAnchorDate = (raw: unknown): Date => {
      if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
        const [y, m, d] = raw.trim().split('-').map(Number);
        const dt = makeIstDate(y, m - 1, d, 12, 0, 0, 0);
        if (!Number.isNaN(dt.getTime())) return dt;
      }
      return wallNow;
    };
    const now = parseSelectedAnchorDate(req.query.selectedDate);
    const nowIst = getIstComponents(now);
    const win = buildTimeScopeWindow(timeScope, now);
    const todayStart = makeIstDate(nowIst.year, nowIst.month, nowIst.day, 0, 0, 0, 0);
    const todayEnd = makeIstDate(nowIst.year, nowIst.month, nowIst.day, 23, 59, 59, 999);
    const todayIso = nowIst.isoDate;
    const currentMonthKey = `${nowIst.year}-${String(nowIst.month + 1).padStart(2, '0')}`;

    const [
      wtPersonaCtx,
      apptFilter,
      invFilter,
      expFilter,
      staffFilter,
      attendanceFilter,
      waitFilter,
      prodFilter,
      clientFilter,
      formFilter,
      svcFilter,
      payrollFilter,
      poFilter,
      auditFilter,
      pkgTplFilter,
      movementFilter,
      branchSettings,
      inventorySettings,
      allSettingsDocs,
      jwtUserDoc,
      resolvedTenantInfo
    ] = await Promise.all([
      resolveSalonPersonaContext(req),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }),
      buildSalonFilter(tenantId, { branchId, extra: { month: currentMonthKey } }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, { branchId }),
      buildSalonFilter(tenantId, {
        branchId,
        extra: {
          createdAt: { $gte: win.scopeStart, $lte: win.scopeEnd },
          type: { $in: ['pos_sale', 'pos_return', 'service_consumption', 'backbar_usage', 'wastage', 'audit_adjustment'] },
        },
      }),
      getOrCreateSalonSettings(tenantId, branchId),
      getResolvedInventorySettings(tenantId, branchId),
      SalonSettings.find({ tenantId }).lean(),
      (req as any).user?.userId
        ? User.findById((req as any).user.userId).select('name displayName email role').lean().catch(() => null)
        : Promise.resolve(null),
      resolveMongoTenantId(tenantId)
    ]);

    const [
      appointments,
      invoices,
      expenses,
      staffDocs,
      allAttendanceDocs,
      allWaitlistDocs,
      products,
      clients,
      formSubmissions,
      services,
      payrollDocs,
      purchaseOrders,
      stockAudits,
      packageTemplates,
      scopedMovementDocs,
      tenantSettingsDoc
    ] = await Promise.all([
      SalonAppointment.find(apptFilter).lean(),
      SalonInvoice.find(invFilter).lean(),
      SalonExpense.find(expFilter).lean(),
      SalonStaff.find(staffFilter).lean(),
      SalonAttendance.find(attendanceFilter).lean(),
      SalonWaitlist.find(waitFilter).lean(),
      SalonProduct.find(prodFilter).lean(),
      SalonClient.find(clientFilter).lean(),
      SalonFormSubmission.find(formFilter).lean(),
      SalonService.find(svcFilter).lean(),
      SalonPayroll.find(payrollFilter).lean(),
      SalonPurchaseOrder.find(poFilter).sort({ expectedDeliveryDate: 1 }).lean(),
      SalonStockAudit.find(auditFilter).sort({ createdAt: -1 }).limit(10).lean(),
      SalonPackageTemplate.find(pkgTplFilter).lean(),
      SalonStockMovement.find(movementFilter).lean(),
      resolvedTenantInfo?.mongoTenantId
        ? Tenant.findById(resolvedTenantInfo.mongoTenantId)
            .select('settings.holidays settings.weeklyOffDays settings.salonPolicy')
            .lean()
            .catch(() => null)
        : Promise.resolve(null),
    ]);

    const attendanceDocs = allAttendanceDocs.filter((a: any) => a.date === todayIso);
    const waitlistDocs = allWaitlistDocs.filter((w: any) => w.status === 'Waiting' || w.status === 'Notified');

    const effectiveHolidays =
      Array.isArray(branchSettings?.holidays) && branchSettings.holidays.length > 0
        ? branchSettings.holidays
        : normalizeHolidaysInput(tenantSettingsDoc?.settings?.holidays || []);
    const effectiveWeeklyOffDays =
      Array.isArray(branchSettings?.weeklyOffDays) && branchSettings.weeklyOffDays.length > 0
        ? branchSettings.weeklyOffDays
        : Array.isArray(tenantSettingsDoc?.settings?.weeklyOffDays)
          ? tenantSettingsDoc.settings.weeklyOffDays
          : [];
    const effectiveHolidayOverrides = Array.isArray(branchSettings?.holidayWorkOverrides)
      ? branchSettings.holidayWorkOverrides
      : [];

    // Full invoice lifecycle (paid, pending, refunded, discounts, GST)
    const scopedAllInvoices = invoices.filter((inv: any) =>
      isDateInRange(inv.paidAt || inv.createdAt, win.scopeStart, win.scopeEnd)
    );
    const validInvoices = invoices.filter((inv: any) => inv.status !== 'cancelled' && inv.status !== 'refunded');
    const scopedInvoices = scopedAllInvoices.filter((inv: any) => inv.status === 'paid' || inv.status === 'pending');
    const settledInvoices = scopedAllInvoices.filter((inv: any) => inv.status === 'paid');
    const pendingInvoices = scopedAllInvoices.filter((inv: any) => inv.status === 'pending');
    const refundedInvoices = scopedAllInvoices.filter((inv: any) => inv.status === 'refunded');
    const prevInvoices = validInvoices.filter((inv: any) =>
      isDateInRange(inv.paidAt || inv.createdAt, win.prevStart, win.prevEnd)
    );

    const scopedAppts = appointments.filter((a: any) => isDateInRange(a.scheduledTime, win.scopeStart, win.scopeEnd));
    const prevAppts = appointments.filter((a: any) => isDateInRange(a.scheduledTime, win.prevStart, win.prevEnd));
    const scopedExpenses = expenses.filter((e: any) => isDateInRange(e.expenseDate || e.createdAt, win.scopeStart, win.scopeEnd));
    const prevExpenses = expenses.filter((e: any) => e.status !== 'cancelled' && isDateInRange(e.expenseDate || e.createdAt, win.prevStart, win.prevEnd));
    const scopedAttendance = allAttendanceDocs.filter((a: any) => {
      if (!a.date) return false;
      return isDateInRange(new Date(`${a.date}T12:00:00+05:30`), win.scopeStart, win.scopeEnd);
    });

    const grossRevenue = settledInvoices.reduce((s: number, inv: any) => s + Number(inv.totalAmount || 0), 0);
    const pendingDuesAmount = pendingInvoices.reduce((s: number, inv: any) => s + Number(inv.totalAmount || 0), 0);
    const refundedAmount = refundedInvoices.reduce((s: number, inv: any) => s + Number(inv.totalAmount || 0), 0);
    const totalDiscountsGiven = scopedAllInvoices.reduce((s: number, inv: any) => s + Number(inv.discountAmount || 0), 0);
    const gstCollected = settledInvoices.reduce(
      (s: number, inv: any) => s + Number(inv.cgstAmount || 0) + Number(inv.sgstAmount || 0),
      0
    );
    const prevSettledInvoices = prevInvoices.filter((inv: any) => inv.status === 'paid');
    const prevGross = prevSettledInvoices.reduce((s: number, inv: any) => s + Number(inv.totalAmount || 0), 0);
    const prevAvgTicket = prevSettledInvoices.length > 0 ? Math.round(prevGross / prevSettledInvoices.length) : 0;
    const activeServicePrices = services.map((s: any) => Number(s.price || 0)).filter((p: number) => p > 0);
    const catalogAvgServicePrice = activeServicePrices.length > 0
      ? Math.round(activeServicePrices.reduce((a: number, b: number) => a + b, 0) / activeServicePrices.length)
      : 0;

    const activeScopedExpenses = scopedExpenses.filter((e: any) => e.status !== 'cancelled');
    const totalExpenses = activeScopedExpenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
    const prevExpensesTotal = prevExpenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
    const pendingExpenseDocs = activeScopedExpenses.filter((e: any) => e.status === 'pending');
    const pendingExpensesAmount = pendingExpenseDocs.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);

    // True accrual COGS: actual POS retail COGS + Backbar consumption + Shrinkage, excluding inventory purchase asset outlays from OpEx when tracked
    const invAssetPurchaseTotal = activeScopedExpenses
      .filter((e: any) => Boolean(e.purchaseOrderId || e.stockMovementId))
      .reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
    const backbarMovementCost = (scopedMovementDocs as any[])
      .filter((m: any) => m.type === 'service_consumption' || m.type === 'backbar_usage')
      .reduce((s: number, m: any) => s + Math.abs(Number(m.totalCostImpact || 0)), 0);
    const retailCogsCost = (scopedMovementDocs as any[])
      .filter((m: any) => m.type === 'pos_sale' || m.type === 'pos_return')
      .reduce((s: number, m: any) => s + (m.type === 'pos_return' ? -Math.abs(Number(m.totalCostImpact || 0)) : Math.abs(Number(m.totalCostImpact || 0))), 0);
    const totalMovementCogs = round2(Math.max(0, retailCogsCost) + backbarMovementCost);
    const effectiveOperatingExpenses =
      invAssetPurchaseTotal > 0 && totalMovementCogs > 0
        ? round2(Math.max(0, totalExpenses - invAssetPurchaseTotal) + totalMovementCogs)
        : totalExpenses;

    const netProfit = grossRevenue - effectiveOperatingExpenses;
    const isDeficit = netProfit < 0;
    const expenseCoverPct =
      effectiveOperatingExpenses > 0
        ? Math.min(100, Math.round((grossRevenue / effectiveOperatingExpenses) * 100))
        : grossRevenue > 0
        ? 100
        : 0;
    const rawMarginPct = grossRevenue > 0 ? Math.round((netProfit / grossRevenue) * 100) : 0;
    const marginPct = isDeficit ? Math.max(-100, rawMarginPct) : Math.min(100, rawMarginPct);
    const marginBadge = isDeficit
      ? grossRevenue > 0
        ? `${expenseCoverPct}% covered`
        : 'Net deficit'
      : `${marginPct}% margin`;
    const financialHealthScore = isDeficit ? expenseCoverPct : Math.max(0, Math.min(100, marginPct));
    const revGrowthPct = prevGross > 0 ? Math.round(((grossRevenue - prevGross) / prevGross) * 100) : 0;
    const avgTicket = settledInvoices.length > 0 ? Math.round(grossRevenue / settledInvoices.length) : 0;

    // Expense category buckets
    const expCatTotals = { supplies: 0, fixed: 0, payroll: 0, other: 0 };
    activeScopedExpenses.forEach((e: any) => {
      const amt = Number(e.amount || 0);
      if (e.category === 'Salon Supplies & Products' || e.category === 'Laundry & Towel Service') {
        expCatTotals.supplies += amt;
      } else if (e.category === 'Rent & Lease' || e.category === 'Utilities & Electricity') {
        expCatTotals.fixed += amt;
      } else if (e.category === 'Staff Payroll & Commissions' || e.category === 'Staff Advance & Petty Cash') {
        expCatTotals.payroll += amt;
      } else {
        expCatTotals.other += amt;
      }
    });

    // Bucketed time series (revenue, expenses, net, margin, bookings, repeat/new retention)
    const clientPhoneVisitCount = new Map<string, number>();
    clients.forEach((c: any) => {
      const clean = String(c.phone || '').replace(/\D/g, '').slice(-10);
      if (clean) clientPhoneVisitCount.set(clean, Number(c.totalVisits || 0));
    });

    const points = win.buckets.map((b) => {
      const bInvs = settledInvoices.filter((inv: any) => isDateInRange(inv.paidAt || inv.createdAt, b.start, b.end));
      const bExps = activeScopedExpenses.filter((e: any) => isDateInRange(e.expenseDate || e.createdAt, b.start, b.end));
      const bAppts = scopedAppts.filter((a: any) => isDateInRange(a.scheduledTime, b.start, b.end));
      const rev = bInvs.reduce((s: number, inv: any) => s + Number(inv.totalAmount || 0), 0);
      const exp = bExps.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
      const net = rev - exp;
      const bMargin = rev > 0 ? Math.max(-100, Math.min(100, Math.round((net / rev) * 100))) : 0;
      const bDisc = bInvs.reduce((s: number, inv: any) => s + Number(inv.discountAmount || 0), 0);
      const bLost = bAppts
        .filter((a: any) => a.status === 'cancelled' || a.status === 'no_show')
        .reduce((s: number, a: any) => s + Number(a.price || 0), 0);
      return {
        label: b.label,
        subLabel: b.subLabel,
        revenue: rev,
        expenses: exp,
        net,
        marginPct: bMargin,
        leakage: bDisc + bLost,
        bookings: bAppts.length
      };
    });

    // Service / Retail / Package split + Payment Tenders (including Wallet & Online Link)
    const serviceCatalogByName = new Map<string, any>();
    services.forEach((s: any) => {
      serviceCatalogByName.set(String(s.name || '').trim().toLowerCase(), s);
    });

    let serviceAmount = 0;
    let retailAmount = 0;
    let packageAmount = 0;
    const serviceSalesMap = new Map<
      string,
      { name: string; category: string; count: number; rev: number; durationMins: number; costPrice: number }
    >();
    const categoryRevMap = new Map<string, { name: string; rev: number; cases: number }>();
    const tenderTotals = { upi: 0, card: 0, cash: 0, wallet: 0, onlineLink: 0 };
    const paidApptIds = new Set<string>();

    const normalizeTreatmentName = (raw: string): string =>
      String(raw || 'Salon Treatment')
        .replace(/\s*[—–-]\s*Signature\s*#\d+$/i, '')
        .replace(/\s*#\d+$/, '')
        .trim();

    const inferCategoryFromName = (name: string): string => {
      const lower = name.toLowerCase();
      if (/balayage|color|colour|tint|gloss|highlight|root|keratin|smoothen|botox/.test(lower)) return 'Color & Chemical';
      if (/facial|hydra|glow|peel|skin|cleanup|detan|bleach/.test(lower)) return 'Skin & Facials';
      if (/pedicure|manicure|nail|gel|acrylic|spa|massage|reflexology|aroma/.test(lower)) return 'Spa & Nails';
      if (/beard|shave|groom|men/.test(lower)) return 'Grooming & Beard';
      return 'Haircuts & Styling';
    };

    settledInvoices.forEach((inv: any) => {
      if (inv.appointmentId) paidApptIds.add(String(inv.appointmentId));
      const amt = Number(inv.totalAmount || 0);
      if (inv.paymentMethod === 'upi') tenderTotals.upi += amt;
      else if (inv.paymentMethod === 'card') tenderTotals.card += amt;
      else if (inv.paymentMethod === 'wallet') tenderTotals.wallet += amt;
      else if (inv.paymentMethod === 'online_link') tenderTotals.onlineLink += amt;
      else if (inv.paymentMethod === 'split' && inv.splitDetails) {
        tenderTotals.upi += Number(inv.splitDetails.upi || 0);
        tenderTotals.card += Number(inv.splitDetails.card || 0);
        tenderTotals.cash += Number(inv.splitDetails.cash || 0);
        tenderTotals.wallet += Number(inv.splitDetails.wallet || 0);
      } else {
        tenderTotals.cash += amt;
      }

      (inv.lineItems || []).forEach((li: any) => {
        const lineTotal = Number(li.totalPrice || 0);
        if (li.itemType === 'product') {
          retailAmount += lineTotal;
        } else if (li.itemType === 'package') {
          packageAmount += lineTotal;
        } else {
          serviceAmount += lineTotal;
          const cleanName = normalizeTreatmentName(li.name);
          const svcMeta =
            serviceCatalogByName.get(String(li.name || '').trim().toLowerCase()) ||
            serviceCatalogByName.get(cleanName.toLowerCase());
          const catName =
            li.category && li.category !== 'General'
              ? li.category
              : svcMeta?.category || inferCategoryFromName(cleanName);
          const dur = Number(svcMeta?.durationMinutes || 45);
          const cost = Number(svcMeta?.costPrice || 0);
          const prev = serviceSalesMap.get(cleanName) || {
            name: cleanName,
            category: catName,
            count: 0,
            rev: 0,
            durationMins: dur,
            costPrice: cost
          };
          prev.count += Number(li.quantity || 1);
          prev.rev += lineTotal;
          serviceSalesMap.set(cleanName, prev);

          const cPrev = categoryRevMap.get(catName) || { name: catName, rev: 0, cases: 0 };
          cPrev.rev += lineTotal;
          cPrev.cases += Number(li.quantity || 1);
          categoryRevMap.set(catName, cPrev);
        }
      });
    });

    // If paid invoices in the selected window have fewer than 2 categories, fall back to active booked appointments
    // so Treatment Mix reflects true multi-category salon demand instead of a single 100% ring.
    let treatmentBasis: 'invoices' | 'appointments' = 'invoices';
    let effectiveTreatRev = serviceAmount;
    if (categoryRevMap.size < 2 && scopedAppts.length > 0) {
      const apptServiceMap = new Map<
        string,
        { name: string; category: string; count: number; rev: number; durationMins: number; costPrice: number }
      >();
      const apptCategoryMap = new Map<string, { name: string; rev: number; cases: number }>();
      let apptRevSum = 0;
      scopedAppts.forEach((a: any) => {
        if (a.status === 'cancelled' || a.status === 'no_show') return;
        const cleanName = normalizeTreatmentName(a.serviceName);
        const svcMeta =
          serviceCatalogByName.get(String(a.serviceName || '').trim().toLowerCase()) ||
          serviceCatalogByName.get(cleanName.toLowerCase());
        const catName =
          a.serviceCategory && a.serviceCategory !== 'General'
            ? a.serviceCategory
            : svcMeta?.category || inferCategoryFromName(cleanName);
        const price = Number(a.price || svcMeta?.price || 950);
        const dur = Number(a.durationMinutes || svcMeta?.durationMinutes || 45);
        apptRevSum += price;

        const prev = apptServiceMap.get(cleanName) || {
          name: cleanName,
          category: catName,
          count: 0,
          rev: 0,
          durationMins: dur,
          costPrice: Number(svcMeta?.costPrice || 0)
        };
        prev.count += 1;
        prev.rev += price;
        apptServiceMap.set(cleanName, prev);

        const cPrev = apptCategoryMap.get(catName) || { name: catName, rev: 0, cases: 0 };
        cPrev.rev += price;
        cPrev.cases += 1;
        apptCategoryMap.set(catName, cPrev);
      });
      if (apptCategoryMap.size >= categoryRevMap.size && apptRevSum > 0) {
        serviceSalesMap.clear();
        apptServiceMap.forEach((v, k) => serviceSalesMap.set(k, v));
        categoryRevMap.clear();
        apptCategoryMap.forEach((v, k) => categoryRevMap.set(k, v));
        effectiveTreatRev = apptRevSum;
        treatmentBasis = 'appointments';
      }
    }

    const tenderSum = Math.max(
      tenderTotals.upi + tenderTotals.card + tenderTotals.cash + tenderTotals.wallet + tenderTotals.onlineLink,
      1
    );
    const totalTreatRev = Math.max(effectiveTreatRev, 1);
    const DONUT_PALETTE = ['#EC4899', '#8B5CF6', '#3B82F6', '#0EA5E9', '#64748B'];

    const topTreatments = Array.from(serviceSalesMap.values())
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 5)
      .map((t) => {
        const totalMins = Math.max(t.count * t.durationMins, 1);
        return {
          name: t.name,
          category: t.category,
          count: t.count,
          revenue: `₹${Math.round(t.rev).toLocaleString('en-IN')}`,
          revenueNum: Math.round(t.rev),
          pct: Math.round((t.rev / totalTreatRev) * 100),
          durationMins: t.durationMins,
          revenuePerMin: Math.round(t.rev / totalMins)
        };
      });

    const treatmentSlices = Array.from(categoryRevMap.values())
      .sort((a, b) => b.rev - a.rev)
      .slice(0, 5)
      .map((c, idx) => ({
        id: c.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name: c.name,
        revenue: Math.round(c.rev),
        pctRevenue: Math.max(1, Math.round((c.rev / totalTreatRev) * 100)),
        cases: c.cases,
        color: DONUT_PALETTE[idx % DONUT_PALETTE.length]
      }));

    // 5-Stage Booking-to-Bill Conversion Funnel & Leakage
    const doneBookings = scopedAppts.filter((a: any) => a.status === 'completed').length;
    const inChairBookings = scopedAppts.filter((a: any) => a.status === 'in_chair').length;
    const checkedInBookings = scopedAppts.filter((a: any) => a.status === 'checked_in').length;
    const upcomingBookings = scopedAppts.filter(
      (a: any) => a.status === 'confirmed' || a.status === 'pending' || a.status === 'booked' || a.status === 'checked_in'
    ).length;
    const cancelledOnly = scopedAppts.filter((a: any) => a.status === 'cancelled');
    const noShowOnly = scopedAppts.filter((a: any) => a.status === 'no_show');
    const cancelledBookings = cancelledOnly.length + noShowOnly.length;
    const lostCancelValue = [...cancelledOnly, ...noShowOnly].reduce((s: number, a: any) => s + Number(a.price || 0), 0);

    const confirmedStageAppts = scopedAppts.filter((a: any) => a.status !== 'cancelled' && a.status !== 'no_show');
    const seatedStageAppts = scopedAppts.filter(
      (a: any) => a.status === 'checked_in' || a.status === 'in_chair' || a.status === 'completed'
    );
    const completedStageAppts = scopedAppts.filter((a: any) => a.status === 'completed');
    const billedCompletedAppts = completedStageAppts.filter(
      (a: any) => Boolean(a.crmRecordedByInvoice) || paidApptIds.has(String(a._id))
    );
    const unbilledCompletedAppts = completedStageAppts.filter(
      (a: any) => !Boolean(a.crmRecordedByInvoice) && !paidApptIds.has(String(a._id))
    );
    const effectiveBilledCount = billedCompletedAppts.length;
    const unbilledCompletedCount = unbilledCompletedAppts.length;
    const unbilledCompletedAmount = unbilledCompletedAppts.reduce((s: number, a: any) => s + Number(a.price || 0), 0);
    const unbilledAndPendingItems = [
      ...unbilledCompletedAppts.map((a: any) => ({
        id: String(a._id),
        type: 'unbilled_visit' as const,
        clientName: a.clientName || 'Walk-in Guest',
        detail: a.serviceName || 'Completed Treatment',
        stylistName: a.stylistName || 'Stylist',
        amount: Math.round(Number(a.price || 0)),
        dateLabel: a.scheduledTime
          ? new Date(a.scheduledTime).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
          : 'Today'
      })),
      ...pendingInvoices.map((inv: any) => ({
        id: String(inv._id),
        type: 'pending_invoice' as const,
        clientName: inv.clientName || 'Client',
        detail: inv.invoiceId || 'Pending Bill',
        stylistName: inv.paymentMethod ? String(inv.paymentMethod).toUpperCase() : 'DUE',
        amount: Math.round(Number(inv.totalAmount || 0)),
        dateLabel: inv.createdAt
          ? new Date(inv.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
          : 'Pending'
      }))
    ]
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
    const totalUnbilledAndPendingAmount = Math.round(unbilledCompletedAmount + pendingDuesAmount);
    const rebookedApptsCount = completedStageAppts.filter((a: any) => Boolean(a.followUpAppointmentId)).length;
    const whatsappConfirmedCount = scopedAppts.filter(
      (a: any) => Boolean(a.clientConfirmedAt) || a.clientConfirmedVia === 'whatsapp_reply' || a.clientConfirmedVia === 'whatsapp_button'
    ).length;
    const onlineBookedCount = scopedAppts.filter(
      (a: any) => String(a.source || '').toLowerCase().includes('online') || String(a.source || '').toLowerCase().includes('public')
    ).length;

    const sumApptVal = (list: any[]) => list.reduce((s: number, a: any) => s + Number(a.price || 0), 0);
    const rawFunnel = [
      { id: 'booked', label: 'Scheduled', count: scopedAppts.length, value: sumApptVal(scopedAppts) },
      { id: 'confirmed', label: 'Confirmed', count: confirmedStageAppts.length, value: sumApptVal(confirmedStageAppts) },
      { id: 'seated', label: 'Seated', count: seatedStageAppts.length, value: sumApptVal(seatedStageAppts) },
      { id: 'completed', label: 'Completed', count: completedStageAppts.length, value: sumApptVal(completedStageAppts) },
      { id: 'billed', label: 'Billed', count: effectiveBilledCount, value: Math.round(grossRevenue) }
    ];
    const funnelStages = rawFunnel.map((stage, idx) => {
      const prevCount = idx === 0 ? Math.max(stage.count, 1) : Math.max(rawFunnel[idx - 1].count, 1);
      const conversionPct = idx === 0 ? 100 : rawFunnel[idx - 1].count > 0 ? Math.min(100, Math.round((stage.count / prevCount) * 100)) : 0;
      const dropOffPct = idx === 0 ? 0 : Math.max(0, 100 - conversionPct);
      return { ...stage, conversionPct, dropOffPct };
    });

    const totalLeakage = lostCancelValue + totalDiscountsGiven + refundedAmount + pendingDuesAmount;
    const leakageDenom = Math.max(grossRevenue + totalLeakage, 1);
    const leakageItems = [
      {
        id: 'cancels',
        label: 'No-Shows & Cancels',
        amount: Math.round(lostCancelValue),
        count: cancelledBookings,
        pct: Math.round((lostCancelValue / leakageDenom) * 100),
        color: '#e11d48'
      },
      {
        id: 'discounts',
        label: 'Discounts & Coupons',
        amount: Math.round(totalDiscountsGiven),
        count: scopedAllInvoices.filter((i: any) => Number(i.discountAmount || 0) > 0).length,
        pct: Math.round((totalDiscountsGiven / leakageDenom) * 100),
        color: '#f59e0b'
      },
      {
        id: 'pending',
        label: 'Unpaid Pending Dues',
        amount: Math.round(pendingDuesAmount),
        count: pendingInvoices.length,
        pct: Math.round((pendingDuesAmount / leakageDenom) * 100),
        color: '#6366f1'
      },
      {
        id: 'refunds',
        label: 'Refunded Bills',
        amount: Math.round(refundedAmount),
        count: refundedInvoices.length,
        pct: Math.round((refundedAmount / leakageDenom) * 100),
        color: '#94a3b8'
      }
    ];

    // Live Stations & 6-Slot Hourly Chair Occupancy / Idle Gap Heatmap (zero fake station fallbacks)
    const todayAppts = appointments.filter((a: any) => isDateInRange(a.scheduledTime, todayStart, todayEnd));
    const uniqueStationLabels = Array.from(
      new Set([
        ...staffDocs.map((s: any) => s.chairNumber).filter(Boolean),
        ...todayAppts.map((a: any) => a.chairNumber).filter(Boolean),
      ])
    );
    const stationLabels = uniqueStationLabels;
    const totalStations = stationLabels.length;
    const stations = stationLabels.slice(0, 8).map((stationLabel, i) => {
      const busyAppt = todayAppts.find((a: any) => a.chairNumber === stationLabel && a.status === 'in_chair');
      const staff = staffDocs.find((s: any) => s.chairNumber === stationLabel) || staffDocs[i];
      return {
        station: stationLabel,
        stylist: busyAppt?.stylistName || staff?.name || 'Unassigned',
        service: busyAppt?.serviceName || 'Ready for intake',
        remaining: busyAppt ? `${busyAppt.durationMinutes || 30}m` : 'Ready',
        status: busyAppt ? 'busy' : 'free'
      };
    });
    const busyStationsCount = stations.filter((s) => s.remaining !== 'Ready').length;

    const hourBands = [
      { label: '9–11 AM', shortLabel: '9A', startH: 9, endH: 11 },
      { label: '11–1 PM', shortLabel: '11A', startH: 11, endH: 13 },
      { label: '1–3 PM', shortLabel: '1P', startH: 13, endH: 15 },
      { label: '3–5 PM', shortLabel: '3P', startH: 15, endH: 17 },
      { label: '5–7 PM', shortLabel: '5P', startH: 17, endH: 19 },
      { label: '7–9 PM', shortLabel: '7P', startH: 19, endH: 21 }
    ];
    const sourceApptsForHours = todayAppts.length > 0 ? todayAppts : scopedAppts;
    const distinctActiveDays = Math.max(
      1,
      new Set(
        sourceApptsForHours
          .filter((a: any) => a.status !== 'cancelled' && a.status !== 'no_show' && a.scheduledTime)
          .map((a: any) => getIstComponents(new Date(a.scheduledTime)).isoDate)
      ).size
    );
    const dailyDivisor = todayAppts.length > 0 ? 1 : distinctActiveDays;
    const activeStationCap = totalStations > 0 ? Math.min(totalStations, Math.max(stations.length, 1)) : 0;
    const dailySlotCapMinutes = activeStationCap * 120;
    const hourlySlots = hourBands.map((band) => {
      if (activeStationCap === 0) {
        return {
          label: band.label,
          shortLabel: band.shortLabel,
          occupancyPct: 0,
          bookedCount: 0,
          idleChairHours: 0
        };
      }
      const matching = sourceApptsForHours.filter((a: any) => {
        if (a.status === 'cancelled' || a.status === 'no_show') return false;
        const h = getIstComponents(new Date(a.scheduledTime)).hours;
        return h >= band.startH && h < band.endH;
      });
      const avgDailyBookedMins =
        matching.reduce((s: number, a: any) => s + Number(a.durationMinutes || 45), 0) / dailyDivisor;
      const occPct = Math.min(100, Math.round((avgDailyBookedMins / Math.max(dailySlotCapMinutes, 60)) * 100));
      const idleChairHours = Math.max(
        0,
        Math.round(((dailySlotCapMinutes - avgDailyBookedMins) / 60) * 10) / 10
      );
      return {
        label: band.label,
        shortLabel: band.shortLabel,
        occupancyPct: occPct,
        bookedCount: Math.round(matching.length / dailyDivisor),
        idleChairHours
      };
    });
    const sortedByOcc = [...hourlySlots].sort((a, b) => b.occupancyPct - a.occupancyPct);
    const peakWindowLabel =
      sortedByOcc[0] && sortedByOcc[0].occupancyPct > 0
        ? `${sortedByOcc[0].label} (${sortedByOcc[0].occupancyPct}%)`
        : 'No peak yet';
    const peakLoadPct = sortedByOcc[0]?.occupancyPct ?? 0;
    const idleWindowSlot = [...hourlySlots].sort((a, b) => a.occupancyPct - b.occupancyPct)[0];
    const idleWindowLabel =
      activeStationCap > 0 && idleWindowSlot
        ? `${idleWindowSlot.label} (${idleWindowSlot.idleChairHours}h/day open)`
        : 'No stations';
    const onDutyStaffCount = staffDocs.filter((s: any) => s.status !== 'off_duty').length;
    const staffCoveragePct = staffDocs.length > 0 ? Math.round((onDutyStaffCount / staffDocs.length) * 100) : 0;

    // 28-Day Real Daily Intensity Matrix (Asia/Kolkata)
    const dailyIntensityMap = new Map<string, { count: number; revenue: number }>();
    appointments.forEach((a: any) => {
      if (a.status === 'cancelled' || a.status === 'no_show' || !a.scheduledTime) return;
      const iso = getIstComponents(new Date(a.scheduledTime)).isoDate;
      const prev = dailyIntensityMap.get(iso) || { count: 0, revenue: 0 };
      prev.count += 1;
      prev.revenue += Number(a.price || 0);
      dailyIntensityMap.set(iso, prev);
    });
    const dailyIntensityRaw: Array<{ day: number; iso: string; count: number; revenue: number; isOff: boolean }> = [];
    for (let offset = 27; offset >= 0; offset--) {
      const d = makeIstDate(nowIst.year, nowIst.month, nowIst.day - offset, 12, 0, 0, 0);
      const dIst = getIstComponents(d);
      const iso = dIst.isoDate;
      const rec = dailyIntensityMap.get(iso) || { count: 0, revenue: 0 };
      dailyIntensityRaw.push({
        day: dIst.day,
        iso,
        count: rec.count,
        revenue: Math.round(rec.revenue),
        isOff: dIst.dayOfWeek === 1 && rec.count === 0
      });
    }
    const maxDailyCount = Math.max(...dailyIntensityRaw.map((x) => x.count), 1);
    const dailyIntensity = dailyIntensityRaw.map((x) => ({
      ...x,
      level:
        x.count === 0
          ? 0
          : x.count >= maxDailyCount * 0.78
          ? 4
          : x.count >= maxDailyCount * 0.52
          ? 3
          : x.count >= maxDailyCount * 0.26
          ? 2
          : 1
    }));

    // Real Wait Times (chairStartedAt - checkedInAt + Waitlist aging) & 7-Slot Dot-Matrix
    const apptWaitMins: number[] = [];
    scopedAppts.forEach((a: any) => {
      if (a.checkedInAt && a.chairStartedAt) {
        const diff = Math.round((new Date(a.chairStartedAt).getTime() - new Date(a.checkedInAt).getTime()) / 60000);
        if (diff >= 0 && diff <= 120) apptWaitMins.push(diff);
      }
    });
    const waitAges = waitlistDocs.map((w: any) => {
      const baseTime = w.createdAt ? new Date(w.createdAt).getTime() : wallNow.getTime();
      return Math.max(1, Math.min(90, Math.round((wallNow.getTime() - baseTime) / 60000)));
    });
    const combinedWaits = [...apptWaitMins, ...waitAges];
    const avgWaitMins = combinedWaits.length > 0
      ? Math.round(combinedWaits.reduce((acc, m) => acc + m, 0) / combinedWaits.length)
      : 0;
    const slaBreachCount = combinedWaits.filter((m) => m > 15).length;

    const dotSourceBuckets = win.buckets.slice(0, 7);
    const dotCounts = dotSourceBuckets.map((b) => {
      const cnt = scopedAppts.filter((a: any) => isDateInRange(a.scheduledTime, b.start, b.end)).length;
      return { label: b.label, count: cnt };
    });
    const maxDotCount = Math.max(...dotCounts.map((x) => x.count), 1);
    const peakDotBucket = [...dotCounts].sort((a, b) => b.count - a.count)[0];
    const dotBuckets = dotCounts.map((x) => ({
      label: x.label,
      count: x.count,
      level: x.count === 0 ? 0 : Math.max(1, Math.min(5, Math.ceil((x.count / maxDotCount) * 5))),
      isPeak: Boolean(peakDotBucket && x.label === peakDotBucket.label && x.count > 0)
    }));

    // Waitlist aging tiers & conversion rate
    const waitlistBookedCount = allWaitlistDocs.filter((w: any) => w.status === 'Booked').length;
    const waitlistFillRate = allWaitlistDocs.length > 0
      ? Math.round((waitlistBookedCount / allWaitlistDocs.length) * 100)
      : 0;
    const waitAging = {
      safe: waitAges.filter((m) => m < 10).length,
      watch: waitAges.filter((m) => m >= 10 && m <= 20).length,
      risk: waitAges.filter((m) => m > 20).length
    };
    const standbyValue = waitlistDocs.reduce((sum: number, w: any) => {
      const svc = serviceCatalogByName.get(String(w.serviceName || '').trim().toLowerCase());
      return sum + Number(svc?.price || 0);
    }, 0);

    // Stylist Leaderboard with Revenue/Hr & Accrued Commission (1:1 parity with Payroll Engine)
    const staffWorkedHoursMap = new Map<string, number>();
    scopedAttendance.forEach((att: any) => {
      const sid = String(att.staffId || '');
      if (sid) staffWorkedHoursMap.set(sid, (staffWorkedHoursMap.get(sid) || 0) + Number(att.workingHours || 0));
    });

    const serviceCatalogById = new Map<string, any>();
    services.forEach((sv: any) => {
      serviceCatalogById.set(String(sv._id), sv);
    });
    const productCatalogById = new Map<string, any>();
    const productCatalogByName = new Map<string, any>();
    products.forEach((pr: any) => {
      productCatalogById.set(String(pr._id), pr);
      if (pr.name) productCatalogByName.set(String(pr.name).trim().toLowerCase(), pr);
    });
    const pkgTplById = new Map<string, any>();
    const pkgTplByName = new Map<string, any>();
    packageTemplates.forEach((pk: any) => {
      pkgTplById.set(String(pk._id), pk);
      if (pk.name) pkgTplByName.set(String(pk.name).trim().toLowerCase(), pk);
    });
    const allPaidApptIds = new Set<string>(paidApptIds);
    const allRefundedApptIds = new Set<string>();
    invoices.forEach((inv: any) => {
      if (inv.status === 'paid' && inv.appointmentId) {
        allPaidApptIds.add(String(inv.appointmentId));
      } else if (inv.status === 'refunded' && inv.appointmentId) {
        allRefundedApptIds.add(String(inv.appointmentId));
      }
    });
    const effTelemetryPolicy = await getEffectiveSalonPolicy(tenantId, branchId);
    const rawTelemetryPkgRule =
      effTelemetryPolicy?.packageRedemptionCommissionRule ||
      tenantSettingsDoc?.settings?.salonPolicy?.packageRedemptionCommissionRule ||
      (inventorySettings as any)?.packageRedemptionCommissionRule;
    const telemetryPkgRule: 'zero' | 'prorated' | 'full_menu' =
      rawTelemetryPkgRule === 'zero' || rawTelemetryPkgRule === 'full_menu' || rawTelemetryPkgRule === 'prorated'
        ? rawTelemetryPkgRule
        : 'prorated';
    const telePolicyBasis = effTelemetryPolicy?.commissionBasis;
    const telemetryInvSettings = {
      ...inventorySettings,
      commissionBasis:
        telePolicyBasis === 'gross'
          ? ('gross_selling' as const)
          : telePolicyBasis === 'net_of_backbar' || telePolicyBasis === 'net_ex_gst'
          ? ('net_ex_gst' as const)
          : inventorySettings.commissionBasis,
      deductBackbarFromServiceCommission:
        Boolean(inventorySettings.deductBackbarFromServiceCommission) || telePolicyBasis === 'net_of_backbar',
      retailCommissionRate: effTelemetryPolicy?.retailCommissionRate ?? null,
    };

    const stylistsPayload = staffDocs.map((s: any) => {
      const sid = String(s._id);
      const staffNameNorm = String(s.name || '').trim().toLowerCase();
      const doneForStaff = scopedAppts.filter(
        (a: any) => (a.stylistId === sid || String(a.stylistName || '').trim().toLowerCase() === staffNameNorm) && a.status === 'completed'
      ).length;
      let revForStaff = 0;
      let commForStaff = 0;
      const invoicedServiceDateKeys = new Set<string>();
      settledInvoices.forEach((inv: any) => {
        const invDateIso = getIstDateKey(inv.paidAt || inv.createdAt);
        (inv.lineItems || []).forEach((li: any) => {
          const matchesStaff =
            String(li.staffId || '') === sid ||
            String(li.staffName || '').trim().toLowerCase() === staffNameNorm;
          if (!matchesStaff) return;
          const matchedProd =
            li.itemType === 'product'
              ? (li.itemId ? productCatalogById.get(String(li.itemId)) : undefined) ||
                (li.name ? productCatalogByName.get(String(li.name).trim().toLowerCase()) : undefined)
              : undefined;
          const matchedSvc =
            li.itemType !== 'product' && li.itemType !== 'package'
              ? (li.itemId ? serviceCatalogById.get(String(li.itemId)) : undefined) ||
                (li.name ? serviceCatalogByName.get(String(li.name).trim().toLowerCase()) : undefined)
              : undefined;
          const commRes = computeLineItemCommission({
            lineItem: li,
            invoice: inv,
            staff: s,
            matchedProduct: matchedProd,
            matchedService: matchedSvc,
            inventorySettings: telemetryInvSettings,
          });
          revForStaff += commRes.afterDisc;
          commForStaff += commRes.commission;
          if (commRes.itemType === 'service') {
            invoicedServiceDateKeys.add(`${invDateIso}::${String(li.name || '').trim().toLowerCase()}`);
          }
        });
      });

      scopedAppts.forEach((a: any) => {
        const matchesStaff =
          String(a.stylistId || '') === sid ||
          String(a.stylistName || '').trim().toLowerCase() === staffNameNorm;
        if (!matchesStaff || a.status !== 'completed') return;
        if (a.crmRecordedByInvoice === true || allPaidApptIds.has(String(a._id)) || allRefundedApptIds.has(String(a._id))) return;
        const apptDateIso = getIstDateKey(a.scheduledTime);
        const apptKey = `${apptDateIso}::${String(a.serviceName || '').trim().toLowerCase()}`;
        if (invoicedServiceDateKeys.has(apptKey)) return;
        const matchedSvc =
          (a.serviceId ? serviceCatalogById.get(String(a.serviceId)) : undefined) ||
          (a.serviceName ? serviceCatalogByName.get(String(a.serviceName).trim().toLowerCase()) : undefined);
        const pkgMatch = String(a.notes || '').match(/Package Redemption:\s*([^\n(]+)/i);
        const pkgNameKey = pkgMatch ? pkgMatch[1].trim().toLowerCase() : '';
        const matchedPkg =
          (a.packageTemplateId ? pkgTplById.get(String(a.packageTemplateId)) : undefined) ||
          (pkgNameKey ? pkgTplByName.get(pkgNameKey) : undefined);
        const apptComm = computeCompletedAppointmentCommission({
          appointment: a,
          staff: s,
          matchedService: matchedSvc,
          matchedPackage: matchedPkg,
          packageRedemptionRule: telemetryPkgRule,
        });
        revForStaff += apptComm.price;
        commForStaff += apptComm.commission;
      });
      const workedHrs = Math.round((staffWorkedHoursMap.get(sid) || 0) * 10) / 10;
      const effectiveHrs = workedHrs > 0 ? workedHrs : Math.max(doneForStaff * 1, 1);
      const revPerHour = revForStaff > 0 ? Math.round(revForStaff / effectiveHrs) : 0;
      return {
        id: sid,
        name: s.name,
        role: s.role || 'Stylist',
        station: s.chairNumber || 'Station 1',
        rating: s.rating ? Number(s.rating).toFixed(1) : '—',
        servicesDone: doneForStaff,
        status: s.status || 'available',
        revenue: `₹${Math.round(revForStaff).toLocaleString('en-IN')}`,
        revenueNum: Math.round(revForStaff),
        workedHours: workedHrs,
        revPerHour,
        commissionEarned: Math.round(commForStaff),
        commissionPct: revForStaff > 0 ? Math.round((commForStaff / revForStaff) * 100) : Number(s.commissionRate || 0)
      };
    }).sort((a: any, b: any) => b.revenueNum - a.revenueNum);

    // Payroll, Overtime & Statutory KYC Pulse (20th Widget)
    const totalPayrollNet = payrollDocs.reduce((s: number, p: any) => s + Number(p.netPayable || 0), 0);
    const paidPayrollAmt = payrollDocs
      .filter((p: any) => p.status === 'paid')
      .reduce((s: number, p: any) => s + Number(p.netPayable || 0), 0);
    const unpaidPayrollAmt = Math.max(0, totalPayrollNet - paidPayrollAmt);
    const payrollFixedTotal = payrollDocs.reduce((s: number, p: any) => s + Number(p.salaryBase || 0), 0);
    const payrollCommTotal = payrollDocs.reduce(
      (s: number, p: any) => s + Number(p.serviceCommissionEarned || 0) + Number(p.productCommissionEarned || 0),
      0
    );
    const payrollOtPayTotal = payrollDocs.reduce((s: number, p: any) => s + Number(p.overtimePay || 0), 0);
    const payrollStatutoryTotal = payrollDocs.reduce(
      (s: number, p: any) =>
        s + Number(p.totalDeductions || 0) + Number(p.epfEmployer || 0) + Number(p.esicEmployer || 0),
      0
    );
    const payrollDraftCount = payrollDocs.filter((p: any) => p.status === 'draft').length;
    const payrollApprovedCount = payrollDocs.filter((p: any) => p.status === 'approved').length;
    const payrollPaidCount = payrollDocs.filter((p: any) => p.status === 'paid').length;
    const totalOtHours = Math.round(
      scopedAttendance.reduce((s: number, a: any) => s + Number(a.overtimeHours || 0), 0) * 10
    ) / 10;
    const kycVerifiedCount = staffDocs.filter(
      (s: any) => Boolean(s.aadhaarNumber) && Boolean(s.panNumber)
    ).length;
    const kycPendingCount = Math.max(0, staffDocs.length - kycVerifiedCount);
    const markedAttendanceStaffIds = new Set(attendanceDocs.map((a: any) => String(a.staffId || '')));
    const unmarkedAttendanceCount = staffDocs.filter(
      (s: any) => s.status !== 'off_duty' && !markedAttendanceStaffIds.has(String(s._id))
    ).length;

    // Inventory Stockouts, Expiring Batches (<=30d), Overdue POs & Open Stock Audits
    const lowStockProducts = products.filter((p: any) => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5));
    const outOfStockCount = products.filter((p: any) => Number(p.stockLevel ?? 0) <= 0).length;
    const backbarLowCount = lowStockProducts.filter((p: any) => p.category === 'Professional_Supply').length;
    const retailLowCount = lowStockProducts.filter((p: any) => p.category === 'Retail').length;
    const autoRestockProtected = lowStockProducts.filter((p: any) => Boolean(p.autoRestockEnabled)).length;
    const retailCatalog = products.filter((p: any) => p.category === 'Retail');
    const retailTotalNetSales = retailCatalog.reduce((s: number, p: any) => {
      const sp = Number(p.sellingPrice || p.price || 0);
      const ex = extractTaxBreakdown(sp, Number(p.gstRate ?? 18), p.taxInclusive !== false).netExTax;
      return s + ex * Number(p.stockLevel || 0);
    }, 0);
    const retailTotalCost = retailCatalog.reduce((s: number, p: any) => s + Number(p.costPrice || 0) * Number(p.stockLevel || 0), 0);
    const retailPotentialMarginPct = retailTotalNetSales > 0
      ? Math.round(((retailTotalNetSales - retailTotalCost) / retailTotalNetSales) * 100)
      : 0;

    const batchExpiryCutoff = new Date(now.getTime() + 30 * 86400000);
    const expiredProducts = products.filter((p: any) => p.expiryDate && new Date(p.expiryDate).getTime() < now.getTime());
    const expiringSoonProducts = products.filter((p: any) => {
      if (!p.expiryDate) return false;
      const ts = new Date(p.expiryDate).getTime();
      return ts >= now.getTime() && ts <= batchExpiryCutoff.getTime();
    });
    const expiringBatchItems = [...expiredProducts, ...expiringSoonProducts]
      .sort((a: any, b: any) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime())
      .slice(0, 4)
      .map((p: any) => {
        const daysLeft = Math.ceil((new Date(p.expiryDate).getTime() - now.getTime()) / 86400000);
        return {
          name: p.name,
          category: p.category === 'Professional_Supply' ? 'Backbar' : 'Retail',
          inStock: Number(p.stockLevel ?? 0),
          daysLeft,
          status: daysLeft < 0 ? 'Expired' : `${daysLeft}d left`
        };
      });

    const overduePoDocs = purchaseOrders.filter((po: any) => {
      if (po.status !== 'ordered' && po.status !== 'partially_received') return false;
      if (!po.expectedDeliveryDate) return false;
      return new Date(po.expectedDeliveryDate).getTime() < now.getTime();
    });
    const overduePoItems = overduePoDocs.slice(0, 4).map((po: any) => {
      const daysOverdue = Math.max(1, Math.floor((now.getTime() - new Date(po.expectedDeliveryDate).getTime()) / 86400000));
      return {
        id: String(po._id),
        poNumber: po.poNumber,
        supplierName: po.supplierName,
        totalAmount: Math.round(Number(po.totalAmount || 0)),
        daysOverdue
      };
    });
    const openAuditCount = stockAudits.filter((au: any) => au.status === 'in_progress').length;
    const auditVarianceUnits = stockAudits
      .filter((au: any) => au.status === 'completed')
      .slice(0, 3)
      .reduce((s: number, au: any) => s + Math.abs(Number(au.totalVarianceUnits || 0)), 0);

    // Loyalty Expiries + Deferred Wallet Liability + Urgency Tiers (real package template pricing)
    const packageSessionPriceMap = new Map<string, number>();
    packageTemplates.forEach((tpl: any) => {
      const key = String(tpl.name || '').trim().toLowerCase();
      const sessions = Math.max(Number(tpl.sessionsCount || tpl.totalSessions || 1), 1);
      const price = Number(tpl.price || 0);
      if (key && price > 0) {
        packageSessionPriceMap.set(key, Math.round(price / sessions));
      }
    });

    const resolveTemplatePerSessionPrice = (rawName: string): number => {
      const tplKey = String(rawName || '').trim().toLowerCase();
      if (!tplKey) return 0;
      const exact = packageSessionPriceMap.get(tplKey);
      if (exact && exact > 0) return exact;
      const pkgWords = new Set(tplKey.split(/\s+/).filter((w) => w.length > 3));
      for (const [k, perSession] of packageSessionPriceMap.entries()) {
        if (tplKey.includes(k) || k.includes(tplKey)) return perSession;
        const kWords = k.split(/\s+/).filter((w) => w.length > 3);
        const overlap = kWords.filter((w) => pkgWords.has(w)).length;
        if (overlap >= 2) return perSession;
      }
      return 0;
    };

    const expiryCutoff = new Date(now.getTime() + 15 * 86400000);
    const expiringPackages: Array<{
      client: string;
      package: string;
      remaining: string;
      remainingSessions: number;
      totalSessions: number;
      expires: string;
      daysLeft: number;
      sessionsValue: number;
    }> = [];
    let totalBalanceAtRisk = 0;
    let totalWalletLiability = 0;
    let totalPointsOutstanding = 0;
    let totalActivePackageSessions = 0;
    const urgencyBuckets = { urgent3d: 0, soon7d: 0, upcoming15d: 0 };

    clients.forEach((c: any) => {
      totalWalletLiability += Number(c.walletBalance || 0);
      totalPointsOutstanding += Number(c.loyaltyPoints || 0);
      (c.packages || []).forEach((pkg: any) => {
        if (pkg.isActive && Number(pkg.remainingSessions || 0) > 0) {
          totalActivePackageSessions += Number(pkg.remainingSessions || 0);
          if (pkg.expiryDate && new Date(pkg.expiryDate) <= expiryCutoff) {
            const daysLeft = Math.max(0, Math.ceil((new Date(pkg.expiryDate).getTime() - now.getTime()) / 86400000));
            const perSessionVal =
              Number(pkg.pricePerSession || 0) ||
              (Number(pkg.pricePaid || 0) > 0 && Number(pkg.totalSessions || 0) > 0
                ? Math.round(Number(pkg.pricePaid) / Number(pkg.totalSessions))
                : resolveTemplatePerSessionPrice(pkg.name));
            const estVal = Number(pkg.remainingSessions || 0) * perSessionVal;
            totalBalanceAtRisk += estVal;
            if (daysLeft <= 3) urgencyBuckets.urgent3d += 1;
            else if (daysLeft <= 7) urgencyBuckets.soon7d += 1;
            else urgencyBuckets.upcoming15d += 1;
            expiringPackages.push({
              client: c.name,
              package: pkg.name,
              remaining: `${pkg.remainingSessions}/${pkg.totalSessions || pkg.remainingSessions} left`,
              remainingSessions: Number(pkg.remainingSessions || 0),
              totalSessions: Number(pkg.totalSessions || pkg.remainingSessions || 1),
              expires: daysLeft === 0 ? 'Today' : `${daysLeft}d left`,
              daysLeft,
              sessionsValue: estVal
            });
          }
        }
      });
    });
    expiringPackages.sort((a, b) => a.daysLeft - b.daysLeft);

    // Pre-Chemical Consent, Allergy Safety & Upcoming 48h Unconfirmed Bookings
    const pendingWaivers = formSubmissions.filter((f: any) => f.status !== 'signed');
    const allergyForms = formSubmissions.filter((f: any) => Boolean(f.hasAllergies));
    const clearedTodayWaivers = formSubmissions.filter(
      (f: any) => f.status === 'signed' && f.submittedAt && isDateInRange(f.submittedAt, todayStart, todayEnd)
    );
    const signedFormsCount = formSubmissions.filter((f: any) => f.status === 'signed').length;
    const consentCompliancePct = formSubmissions.length > 0
      ? Math.round((signedFormsCount / formSubmissions.length) * 100)
      : 0;

    const upcoming48hEnd = new Date(todayStart.getTime() + 48 * 3600000);
    const upcoming48hAppts = appointments.filter(
      (a: any) =>
        (a.status === 'pending' || a.status === 'confirmed' || a.status === 'booked') &&
        isDateInRange(a.scheduledTime, todayStart, upcoming48hEnd)
    );
    const unconfirmedUpcomingAppts = upcoming48hAppts.filter(
      (a: any) =>
        a.status === 'pending' ||
        (!a.clientConfirmedAt && a.clientConfirmedVia !== 'whatsapp_reply' && a.clientConfirmedVia !== 'whatsapp_button')
    );
    const confirmedUpcomingCount = Math.max(0, upcoming48hAppts.length - unconfirmedUpcomingAppts.length);
    const bookingConfirmationPct =
      upcoming48hAppts.length > 0
        ? Math.round((confirmedUpcomingCount / upcoming48hAppts.length) * 100)
        : 0;
    const unconfirmedUpcomingItems = unconfirmedUpcomingAppts.slice(0, 4).map((a: any) => ({
      id: String(a._id),
      client: a.clientName,
      service: a.serviceName,
      stylist: a.stylistName,
      time: a.scheduledTime
        ? new Date(a.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
        : 'Upcoming'
    }));

    // Client Retention Stepped Skyline, Segments & 45d+ At-Risk VIPs
    const repeatClients = clients.filter((c: any) => Number(c.totalVisits ?? c.visitsCount ?? 0) > 1).length;
    const repeatPct = clients.length > 0 ? Math.round((repeatClients / clients.length) * 100) : 0;
    const sameDayRebookPct = completedStageAppts.length > 0
      ? Math.round((rebookedApptsCount / completedStageAppts.length) * 100)
      : repeatPct;

    // Point-in-time cohort classification: track chronological visit order per phone so
    // earlier visits remain First-Time Visitors instead of retroactively painting lifetime visits.
    const apptsByPhoneChronological = new Map<string, Array<{ key: string; ts: number }>>();
    appointments.forEach((a: any, idx: number) => {
      if (a.status === 'cancelled' || a.status === 'no_show' || !a.scheduledTime) return;
      const clean = String(a.clientPhone || '').replace(/\D/g, '').slice(-10);
      if (!clean) return;
      const list = apptsByPhoneChronological.get(clean) || [];
      list.push({
        key: String(a._id || `${clean}_${idx}`),
        ts: new Date(a.scheduledTime).getTime(),
      });
      apptsByPhoneChronological.set(clean, list);
    });
    const pointInTimeRepeatMap = new Map<string, boolean>();
    apptsByPhoneChronological.forEach((list, clean) => {
      list.sort((x, y) => x.ts - y.ts);
      const totalRecordedVisits = Number(clientPhoneVisitCount.get(clean) || 0);
      const preHistoryOffset = Math.max(0, totalRecordedVisits - list.length);
      list.forEach((entry, idx) => {
        pointInTimeRepeatMap.set(entry.key, idx + preHistoryOffset >= 1);
      });
    });

    let totalScopedApptsForRetention = 0;
    let totalScopedRepeatAppts = 0;
    const retentionSeries = win.buckets.map((b) => {
      const bAppts = scopedAppts.filter(
        (a: any) => a.status !== 'cancelled' && a.status !== 'no_show' && isDateInRange(a.scheduledTime, b.start, b.end)
      );
      let rep = 0;
      bAppts.forEach((a: any, idx: number) => {
        const clean = String(a.clientPhone || '').replace(/\D/g, '').slice(-10);
        const key = String(a._id || `${clean}_${idx}`);
        if (pointInTimeRepeatMap.get(key)) {
          rep += 1;
        }
      });
      const total = bAppts.length;
      totalScopedApptsForRetention += total;
      totalScopedRepeatAppts += rep;
      return {
        label: b.label,
        totalCount: total,
        repeatCount: rep,
        newCount: Math.max(0, total - rep),
        pct: total > 0 ? Math.round((rep / total) * 100) : null
      };
    });
    const scopedRepeatPct =
      totalScopedApptsForRetention > 0
        ? Math.round((totalScopedRepeatAppts / totalScopedApptsForRetention) * 100)
        : 0;

    const segmentCounts = {
      VIP: clients.filter((c: any) => c.segment === 'VIP').length,
      Regular: clients.filter((c: any) => c.segment === 'Regular').length,
      New: clients.filter((c: any) => c.segment === 'New').length,
      AtRisk: clients.filter((c: any) => c.segment === 'At-Risk' || c.segment === 'Inactive').length
    };

    const atRiskClientsRaw = clients
      .map((c: any) => {
        const lastTs = c.lastVisit ? new Date(c.lastVisit).getTime() : 0;
        const daysSince = lastTs > 0 ? Math.max(0, Math.floor((now.getTime() - lastTs) / 86400000)) : 99;
        return {
          name: c.name,
          phone: c.phone,
          totalSpent: Number(c.totalSpent || 0),
          daysSinceVisit: daysSince,
          segment: c.segment || 'Regular',
          preferredStylist: c.preferredStylist || 'Any Stylist'
        };
      })
      .filter((c: any) => c.segment === 'At-Risk' || c.segment === 'Inactive' || c.daysSinceVisit >= 45)
      .sort((a: any, b: any) => b.totalSpent - a.totalSpent);

    const atRiskClients = atRiskClientsRaw.slice(0, 5);
    const atRiskSpendTotal = atRiskClientsRaw.reduce((s: number, c: any) => s + Number(c.totalSpent || 0), 0);

    // Cross-branch footfall & yield per station
    const branchFootfallMap = new Map<string, { name: string; bookings: number; revenue: number; occupancy: string }>();
    appointments.forEach((a: any) => {
      if (!isDateInRange(a.scheduledTime, win.scopeStart, win.scopeEnd)) return;
      const bKey = a.branchId || 'main';
      const entry = branchFootfallMap.get(bKey) || {
        name: bKey === 'main' ? (branchSettings?.branchName || 'Flagship Branch') : bKey,
        bookings: 0,
        revenue: 0,
        occupancy: `${Math.round((busyStationsCount / Math.max(stations.length, 1)) * 100)}%`
      };
      entry.bookings += 1;
      branchFootfallMap.set(bKey, entry);
    });
    settledInvoices.forEach((inv: any) => {
      const bKey = inv.branchId || 'main';
      const entry = branchFootfallMap.get(bKey) || {
        name: bKey === 'main' ? (branchSettings?.branchName || 'Flagship Branch') : bKey,
        bookings: 0,
        revenue: 0,
        occupancy: `${Math.round((busyStationsCount / Math.max(stations.length, 1)) * 100)}%`
      };
      entry.revenue += Number(inv.totalAmount || 0);
      branchFootfallMap.set(bKey, entry);
    });

    const peakBucket = [...points].sort((a, b) => b.revenue - a.revenue)[0];
    const peakLabel = peakBucket && peakBucket.revenue > 0
      ? `${peakBucket.label} (₹${Math.round(peakBucket.revenue).toLocaleString('en-IN')})`
      : `0 revenue in ${timeScope}`;

    // Dynamic Operational Spotlight Slides (100% live MongoDB data + comparable rupee scale + explicit progressPct)
    const recoverableTotal = Math.round(pendingDuesAmount + unbilledCompletedAmount + totalBalanceAtRisk);
    const grossCollectable = grossRevenue + pendingDuesAmount + unbilledCompletedAmount;
    const collectionRatePct =
      grossCollectable > 0 ? Math.round((grossRevenue / grossCollectable) * 100) : 0;
    const avgTicketBaseline = avgTicket > 0 ? avgTicket : catalogAvgServicePrice;
    const vipWinBackEstimate = Math.round(atRiskClientsRaw.length * avgTicketBaseline);
    const liveChairOccPct = stations.length > 0 ? Math.round((busyStationsCount / stations.length) * 100) : 0;
    const retailSharePct = grossRevenue > 0 ? Math.round((retailAmount / grossRevenue) * 100) : 0;
    const totalBackbarSkus = products.filter((p: any) => p.category === 'Professional_Supply').length;
    const totalRetailSkus = products.filter((p: any) => p.category === 'Retail').length;
    const backbarHealthPct =
      totalBackbarSkus > 0
        ? Math.max(0, Math.round(((totalBackbarSkus - backbarLowCount) / totalBackbarSkus) * 100))
        : 100;
    const retailHealthPct =
      totalRetailSkus > 0
        ? Math.max(0, Math.round(((totalRetailSkus - retailLowCount) / totalRetailSkus) * 100))
        : 100;
    const staffKycPct =
      staffDocs.length > 0 ? Math.round((kycVerifiedCount / staffDocs.length) * 100) : 100;
    const readinessAvgPct = Math.round(
      (backbarHealthPct + retailHealthPct + consentCompliancePct + staffKycPct) / 4
    );

    const spotlightSlides = [
      {
        id: 'recovery',
        theme: 'blue' as const,
        tag: 'Revenue Rescue',
        heroValue: `₹${recoverableTotal.toLocaleString('en-IN')}`,
        progressPct: collectionRatePct,
        headline:
          recoverableTotal > 0
            ? `${pendingInvoices.length} unpaid bills, ${unbilledCompletedCount} unbilled visits & ${expiringPackages.length} expiring passes`
            : `${repeatPct}% returning client base anchored across ${clients.length} CRM profiles`,
        detail:
          atRiskClientsRaw.length > 0
            ? `${atRiskClientsRaw.length} VIP guests overdue 45+ days (~₹${vipWinBackEstimate.toLocaleString('en-IN')} est. 1-visit win-back).`
            : `₹${Math.round(totalWalletLiability).toLocaleString('en-IN')} in client wallet credits and ${totalActivePackageSessions} sessions remain active.`,
        chartTitle: 'Comparable immediate rupee recovery by source',
        chartSeries: [
          {
            label: 'Pending',
            value: Math.round(pendingDuesAmount),
            valueLabel: `₹${Math.round(pendingDuesAmount).toLocaleString('en-IN')}`
          },
          {
            label: 'Unbilled',
            value: Math.round(unbilledCompletedAmount),
            valueLabel: `₹${Math.round(unbilledCompletedAmount).toLocaleString('en-IN')}`
          },
          {
            label: 'Expiring',
            value: Math.round(totalBalanceAtRisk),
            valueLabel: `₹${Math.round(totalBalanceAtRisk).toLocaleString('en-IN')}`
          },
          {
            label: 'VIP 1-Visit',
            value: vipWinBackEstimate,
            valueLabel: `₹${vipWinBackEstimate.toLocaleString('en-IN')} est. (${atRiskClientsRaw.length} VIPs)`
          }
        ],
        kpis: [
          { label: 'Pending Bills', value: `₹${Math.round(pendingDuesAmount).toLocaleString('en-IN')}` },
          { label: 'Expiring Passes', value: `₹${Math.round(totalBalanceAtRisk).toLocaleString('en-IN')}` }
        ],
        ctaLabel: pendingInvoices.length > 0 ? 'Collect Dues' : unbilledCompletedCount > 0 ? 'Bill in POS' : 'Renew Passes',
        targetSubTab: pendingInvoices.length > 0 ? 'invoices' : unbilledCompletedCount > 0 ? 'pos' : 'loyalty'
      },
      {
        id: 'leakage',
        theme: 'rose' as const,
        tag: isDeficit ? 'Expense Cover' : 'Margin Guard',
        heroValue: isDeficit ? `${expenseCoverPct}%` : `${marginPct}%`,
        progressPct: isDeficit ? expenseCoverPct : Math.max(0, Math.min(100, marginPct)),
        headline:
          totalLeakage > 0
            ? `₹${Math.round(totalLeakage).toLocaleString('en-IN')} leaked via cancels, discounts & refunds this ${timeScope}`
            : isDeficit
            ? `Settled revenue covers ${expenseCoverPct}% of this ${timeScope}'s ₹${Math.round(totalExpenses).toLocaleString('en-IN')} spend`
            : `Net margin holding strong at ${marginPct}% with zero refund leakage`,
        detail:
          cancelledBookings > 0
            ? `${cancelledBookings} cancelled/no-show slots lost ₹${Math.round(lostCancelValue).toLocaleString('en-IN')}; discounts totalled ₹${Math.round(totalDiscountsGiven).toLocaleString('en-IN')}.`
            : `Retail contributed ${retailSharePct}% of sales (₹${Math.round(retailAmount).toLocaleString('en-IN')}) with zero extra chair hours.`,
        chartTitle: 'Period revenue & leakage pulse by bucket',
        chartSeries: points.slice(0, 6).map((pt: any) => ({
          label: String(pt.label || '').slice(0, 4),
          value: Math.max(0, Math.round(Number(pt.revenue || 0) + Number(pt.leakage || 0))),
          valueLabel: `Rev ₹${Math.round(Number(pt.revenue || 0)).toLocaleString('en-IN')} · Leak ₹${Math.round(Number(pt.leakage || 0)).toLocaleString('en-IN')}`
        })),
        kpis: [
          { label: 'Cancel Loss', value: `₹${Math.round(lostCancelValue).toLocaleString('en-IN')}` },
          { label: 'Discounts', value: `₹${Math.round(totalDiscountsGiven).toLocaleString('en-IN')}` }
        ],
        ctaLabel: cancelledBookings > 0 ? 'Audit Schedule' : 'Review Billing',
        targetSubTab: cancelledBookings > 0 ? 'schedule' : 'invoices'
      },
      {
        id: 'capacity',
        theme: 'purple' as const,
        tag: 'Chair Velocity',
        heroValue: `${liveChairOccPct}%`,
        progressPct: liveChairOccPct,
        headline: `Peak rush hits ${peakWindowLabel}; open gap sits at ${idleWindowLabel}`,
        detail:
          unbilledCompletedCount > 0
            ? `${unbilledCompletedCount} completed appointment(s) are waiting for POS settlement right now.`
            : `${waitlistDocs.length} walk-in guest(s) waiting (₹${Math.round(standbyValue).toLocaleString('en-IN')} standby value) · ${waitlistFillRate}% fill rate.`,
        chartTitle: 'Daily chair occupancy across 2-hour windows',
        chartSeries: hourlySlots.map((sl: any) => ({
          label: sl.shortLabel,
          value: sl.occupancyPct,
          valueLabel: `${sl.label}: ${sl.occupancyPct}% (${sl.idleChairHours}h open)`
        })),
        kpis: [
          { label: 'Unbilled Visits', value: `${unbilledCompletedCount}` },
          { label: 'Standby Queue', value: `${waitlistDocs.length} guests` }
        ],
        ctaLabel: unbilledCompletedCount > 0 ? 'Bill in POS' : 'Open Schedule',
        targetSubTab: unbilledCompletedCount > 0 ? 'pos' : 'schedule'
      },
      {
        id: 'compliance',
        theme: 'teal' as const,
        tag: 'Stock & Safety',
        heroValue: backbarLowCount + outOfStockCount > 0 ? `${backbarLowCount + outOfStockCount} Alerts` : `${consentCompliancePct}%`,
        progressPct: readinessAvgPct,
        headline:
          backbarLowCount > 0
            ? `${backbarLowCount} backbar chemical SKU(s) low — risk of blocking color & spa services`
            : `${consentCompliancePct}% consent compliance · ${kycVerifiedCount}/${staffDocs.length} staff KYC verified`,
        detail:
          unpaidPayrollAmt > 0
            ? `₹${Math.round(unpaidPayrollAmt).toLocaleString('en-IN')} payroll pending disbursement · ${totalOtHours}h overtime logged.`
            : `${allergyForms.length} client allergy alert(s) logged & ${pendingWaivers.length} unsigned waiver link(s) pending.`,
        chartTitle: 'Operational readiness score across 4 pillars',
        chartSeries: [
          { label: 'Backbar', value: backbarHealthPct, valueLabel: `Backbar healthy: ${backbarHealthPct}%` },
          { label: 'Retail', value: retailHealthPct, valueLabel: `Retail shelf healthy: ${retailHealthPct}%` },
          { label: 'Consent', value: consentCompliancePct, valueLabel: `Waivers signed: ${consentCompliancePct}%` },
          { label: 'KYC', value: staffKycPct, valueLabel: `Staff KYC verified: ${staffKycPct}%` }
        ],
        kpis: [
          { label: 'Backbar Low', value: `${backbarLowCount} SKUs` },
          { label: 'Allergy Flags', value: `${allergyForms.length}` }
        ],
        ctaLabel: backbarLowCount > 0 ? 'Restock Inventory' : 'Review Forms',
        targetSubTab: backbarLowCount > 0 ? 'inventory' : 'forms'
      }
    ];

    const greetingBenchmarks = buildSalonGreetingBenchmarks({
      now,
      timeScope,
      scopeStart: win.scopeStart,
      scopeEnd: win.scopeEnd,
      prevStart: win.prevStart,
      prevEnd: win.prevEnd,
      branchId,
      branchName:
        branchSettings?.branchName ||
        (typeof req.query.branchName === 'string' && req.query.branchName.trim()) ||
        'Tharo Salon & Spa',
      selectedDateRaw: req.query.selectedDate,
      jwtUser: {
        userId: (req as any).user?.userId,
        role: (req as any).user?.role,
        email: (req as any).user?.email || (jwtUserDoc as any)?.email,
        name: (jwtUserDoc as any)?.displayName || (jwtUserDoc as any)?.name,
      },
      requestedRoleId: typeof req.query.roleId === 'string' ? req.query.roleId : undefined,
      requestedPersonaRole:
        typeof req.query.personaRole === 'string' ? req.query.personaRole : undefined,
      requestedStaffId: typeof req.query.staffId === 'string' ? req.query.staffId : undefined,
      requestedStaffName: typeof req.query.staffName === 'string' ? req.query.staffName : undefined,
      requestedStaffEmail:
        typeof req.query.staffEmail === 'string' ? req.query.staffEmail : undefined,
      appointments,
      validInvoices,
      expenses,
      staffDocs,
      attendanceDocs,
      waitlistDocs,
      lowStockProducts,
      avgWaitMins,
      inUseStations: busyStationsCount,
      totalStations,
      holidays: effectiveHolidays,
      weeklyOffDays: effectiveWeeklyOffDays,
      holidayWorkOverrides: effectiveHolidayOverrides,
    });

    const gReviewCount = Number(branchSettings?.googleProfile?.reviewCount ?? 0);
    const gDirectCount = Number(branchSettings?.googleProfile?.directCount ?? 0);
    const gRating =
      branchSettings?.googleProfile?.rating !== undefined &&
      branchSettings?.googleProfile?.rating !== null &&
      Number(branchSettings.googleProfile.rating) > 0
        ? Number(branchSettings.googleProfile.rating)
        : 0;
    const actualIntercepted = Number((branchSettings?.googleProfile as any)?.interceptedCount ?? 0);
    const actualInvites = Number((branchSettings?.googleProfile as any)?.invitesSent ?? 0);
    const googleStarDist = Array.isArray((branchSettings?.googleProfile as any)?.starDistribution)
      ? (branchSettings?.googleProfile as any).starDistribution
      : [];

    const telemetryPayload: Record<string, any> = {
      salon_greeting_benchmarks: greetingBenchmarks,
      salon_unbilled_pending_dues: {
          formatted: `₹${totalUnbilledAndPendingAmount.toLocaleString('en-IN')}`,
          totalAtRiskAmount: totalUnbilledAndPendingAmount,
          unbilledCount: unbilledCompletedCount,
          unbilledAmount: Math.round(unbilledCompletedAmount),
          pendingInvoiceCount: pendingInvoices.length,
          pendingInvoiceAmount: Math.round(pendingDuesAmount),
          items: unbilledAndPendingItems
        },
        salon_operational_spotlight: {
          formatted: spotlightSlides[0].heroValue,
          slides: spotlightSlides
        },
        salon_total_bookings: {
          total: scopedAppts.length,
          formatted: `${scopedAppts.length}`,
          onTimeRate:
            scopedAppts.length > 0
              ? `${Math.round(((doneBookings + inChairBookings) / scopedAppts.length) * 100)}% fulfilled`
              : `${prevAppts.length} prior period`,
          conversionPct: funnelStages[4]?.conversionPct ?? 0,
          whatsappConfirmedCount,
          onlineBookedCount,
          unbilledCompletedCount,
          lostCancelValue: Math.round(lostCancelValue),
          cancelledCount: cancelledOnly.length,
          noShowCount: noShowOnly.length,
          breakdown: {
            done: doneBookings,
            inChair: inChairBookings,
            pending: upcomingBookings,
            cancelled: cancelledBookings
          },
          funnelStages,
          dailyIntensity,
          points
        },
        salon_avg_waiting_time: {
          avgMinutes: avgWaitMins,
          formatted: `${avgWaitMins}m`,
          currentlyWaiting: waitlistDocs.length,
          slaBreachCount,
          seatingTarget: '15m SLA',
          peakSlotLabel: peakDotBucket ? peakDotBucket.label : 'Peak',
          vsPrevDelta: `${scopedAppts.length - prevAppts.length >= 0 ? '+' : ''}${scopedAppts.length - prevAppts.length}`,
          dotBuckets,
          percentage: avgWaitMins > 0 ? Math.max(10, Math.min(100, 100 - avgWaitMins)) : 100
        },
        salon_gross_earnings: {
          amount: Math.round(grossRevenue),
          formatted: `₹${Math.round(grossRevenue).toLocaleString('en-IN')}`,
          serviceAmount: Math.round(serviceAmount),
          retailAmount: Math.round(retailAmount),
          packageAmount: Math.round(packageAmount),
          pendingDuesAmount: Math.round(pendingDuesAmount),
          pendingDuesCount: pendingInvoices.length,
          avgTicket,
          prevAvgTicket,
          catalogAvgServicePrice,
          growthPct: revGrowthPct,
          change: prevGross > 0 ? `${revGrowthPct >= 0 ? '+' : ''}${revGrowthPct}%` : `${settledInvoices.length} bills`,
          percentage: Math.max(0, Math.min(100, marginPct)),
          points
        },
        salon_operating_expenses: {
          amount: Math.round(totalExpenses),
          formatted: `₹${Math.round(totalExpenses).toLocaleString('en-IN')}`,
          percentOfGross: grossRevenue > 0 ? `${Math.round((totalExpenses / grossRevenue) * 100)}%` : '0%',
          backbarBurnPct:
            serviceAmount > 0
              ? Math.round(((backbarMovementCost > 0 ? backbarMovementCost : expCatTotals.supplies) / serviceAmount) * 100)
              : 0,
          pendingExpensesAmount: Math.round(pendingExpensesAmount),
          pendingExpensesCount: pendingExpenseDocs.length,
          expenseGrowthPct: prevExpensesTotal > 0 ? Math.round(((totalExpenses - prevExpensesTotal) / prevExpensesTotal) * 100) : 0,
          categories: [
            { label: 'Backbar & Supplies', amount: Math.round(expCatTotals.supplies), color: '#0d9488' },
            { label: 'Rent & Utilities', amount: Math.round(expCatTotals.fixed), color: '#4f46e5' },
            { label: 'Payroll & Advances', amount: Math.round(expCatTotals.payroll), color: '#f59e0b' },
            { label: 'Marketing & Misc', amount: Math.round(expCatTotals.other), color: '#64748b' }
          ],
          points,
          percentage: grossRevenue > 0 ? Math.min(100, Math.round((totalExpenses / grossRevenue) * 100)) : 0
        },
        salon_net_profit: {
          amount: Math.round(netProfit),
          grossAmount: Math.round(grossRevenue),
          expensesAmount: Math.round(effectiveOperatingExpenses),
          cogsAmount: Math.round(totalMovementCogs),
          formatted: `₹${Math.round(netProfit).toLocaleString('en-IN')}`,
          isDeficit,
          expenseCoverPct,
          healthScore: financialHealthScore,
          margin: marginBadge,
          marginNum: marginPct,
          rating: marginBadge,
          totalLeakage: Math.round(totalLeakage),
          leakagePct: Math.round((totalLeakage / leakageDenom) * 100),
          leakageItems,
          points,
          percentage: financialHealthScore
        },
        salon_google_reputation: {
          businessName: branchSettings?.googleProfile?.businessName || 'Salon Branch',
          rating: gRating.toFixed(1),
          reviewCount: gReviewCount,
          directFiveStar: gDirectCount,
          interceptedCount: `${actualIntercepted}`,
          invitesSent: `${actualInvites}`,
          conversionLabel:
            actualInvites > 0
              ? `${Math.round((gDirectCount / actualInvites) * 100)}% to Google`
              : gReviewCount > 0
                ? `${gReviewCount} reviews synced`
                : 'Not synced',
          mapsUrl: branchSettings?.googleProfile?.mapsUrl || '',
          reviewUrl: branchSettings?.googleProfile?.reviewUrl || '',
          starDistribution: googleStarDist,
          formatted: gRating > 0 ? `${gRating.toFixed(1)}` : '0.0'
        },
        salon_cross_branch_footfall: {
          outletCount: Math.max(branchFootfallMap.size, allSettingsDocs.length, 1),
          totalBookings: scopedAppts.length,
          formatted: `${Math.max(branchFootfallMap.size, allSettingsDocs.length, 1)} Outlets`,
          outlets: Array.from(branchFootfallMap.values())
        },
        salon_payroll_statutory_pulse: {
          month: currentMonthKey,
          formatted: `₹${Math.round(totalPayrollNet).toLocaleString('en-IN')}`,
          totalNetPool: Math.round(totalPayrollNet),
          paidAmount: Math.round(paidPayrollAmt),
          unpaidAmount: Math.round(unpaidPayrollAmt),
          fixedBase: Math.round(payrollFixedTotal),
          commissionsTotal: Math.round(payrollCommTotal),
          overtimePay: Math.round(payrollOtPayTotal),
          statutoryBurden: Math.round(payrollStatutoryTotal),
          draftCount: payrollDraftCount,
          approvedCount: payrollApprovedCount,
          paidCount: payrollPaidCount,
          totalStaff: staffDocs.length,
          totalOvertimeHours: totalOtHours,
          kycVerifiedCount,
          kycPendingCount,
          unmarkedAttendanceCount,
          pendingExpensesCount: pendingExpenseDocs.length,
          pendingExpensesAmount: Math.round(pendingExpensesAmount),
          dailyIntensity,
          disbursedPct: totalPayrollNet > 0 ? Math.round((paidPayrollAmt / totalPayrollNet) * 100) : 0
        },
        sameDayRebookPct,
        expiringCount: expiringPackages.length,
        totalBalanceAtRisk,
        salon_payment_tender: {
          formatted: `₹${Math.round(grossRevenue).toLocaleString('en-IN')}`,
          totalAmount: Math.round(grossRevenue),
          gstCollected: Math.round(gstCollected),
          pendingLinksAmount: Math.round(pendingDuesAmount),
          serviceSplit: `₹${Math.round(serviceAmount / 1000)}k Svc`,
          retailSplit: `₹${Math.round(retailAmount / 1000)}k Retail`,
          tenders: [
            { label: 'UPI / QR', amount: `₹${Math.round(tenderTotals.upi).toLocaleString('en-IN')}`, amountNum: Math.round(tenderTotals.upi), pct: Math.round((tenderTotals.upi / tenderSum) * 100), color: '#0d9488' },
            { label: 'Card / POS', amount: `₹${Math.round(tenderTotals.card).toLocaleString('en-IN')}`, amountNum: Math.round(tenderTotals.card), pct: Math.round((tenderTotals.card / tenderSum) * 100), color: '#4f46e5' },
            { label: 'Cash Register', amount: `₹${Math.round(tenderTotals.cash).toLocaleString('en-IN')}`, amountNum: Math.round(tenderTotals.cash), pct: Math.round((tenderTotals.cash / tenderSum) * 100), color: '#f59e0b' },
            { label: 'Wallet & Link', amount: `₹${Math.round(tenderTotals.wallet + tenderTotals.onlineLink).toLocaleString('en-IN')}`, amountNum: Math.round(tenderTotals.wallet + tenderTotals.onlineLink), pct: Math.round(((tenderTotals.wallet + tenderTotals.onlineLink) / tenderSum) * 100), color: '#e11d48' }
          ]
        },
        salon_chair_utilization: {
          totalStations: activeStationCap,
          inUse: busyStationsCount,
          formatted: `${busyStationsCount}/${stations.length}`,
          occupancyPct: Math.round((busyStationsCount / Math.max(stations.length, 1)) * 100),
          peakLoadPct,
          staffCoveragePct,
          utilizationRate: `${Math.round((busyStationsCount / Math.max(stations.length, 1)) * 100)}% Live`,
          peakWindowLabel,
          idleWindowLabel,
          stations,
          hourlySlots
        },
        salon_live_floor_queue: {
          formatted: `${inChairBookings} In Chair`,
          occupancyLabel: `${Math.round((busyStationsCount / Math.max(stations.length, 1)) * 100)}% Load`,
          unbilledCompletedCount,
          breakdown: {
            done: doneBookings,
            inChair: inChairBookings,
            pending: upcomingBookings,
            cancelled: cancelledBookings
          },
          items: scopedAppts.slice(0, 8).map((a: any) => ({
            id: String(a._id),
            clientName: a.clientName,
            service: a.serviceName,
            stylist: a.stylistName,
            station: a.chairNumber || 'Station 1',
            price: Number(a.price || 0),
            time: new Date(a.scheduledTime).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
            status: a.status,
            isUnbilled: a.status === 'completed' && !a.crmRecordedByInvoice && !paidApptIds.has(String(a._id))
          }))
        },
        salon_walkin_waitlist: {
          formatted: `${waitlistDocs.length} Waiting`,
          currentlyWaiting: waitlistDocs.length,
          fillRatePct: waitlistFillRate,
          standbyValue: Math.round(standbyValue),
          aging: waitAging,
          items: waitlistDocs.slice(0, 6).map((w: any, idx: number) => ({
            id: String(w._id),
            clientName: w.clientName,
            clientPhone: w.clientPhone,
            service: w.serviceName,
            stylist: w.stylistName,
            status: w.status,
            waitMins: waitAges[idx] ?? 10,
            waitTime: w.preferredTime
          }))
        },
        salon_stylist_leaderboard: {
          formatted: `${stylistsPayload.length} Active`,
          activeCount: stylistsPayload.length,
          totalCommissionsDue: stylistsPayload.reduce((s: number, st: any) => s + Number(st.commissionEarned || 0), 0),
          stylists: stylistsPayload
        },
        salon_top_treatments: {
          formatted: topTreatments[0] ? `${topTreatments[0].pct}% ${topTreatments[0].category.split(' ')[0]}` : `${services.length} Menu`,
          basis: treatmentBasis,
          totalRev: Math.round(effectiveTreatRev),
          slices: treatmentSlices,
          services: topTreatments
        },
        salon_rebook_retention_prompt: {
          formatted: `${totalScopedApptsForRetention > 0 ? scopedRepeatPct : repeatPct}%`,
          sameDayRebookPct,
          newPct: Math.max(0, 100 - repeatPct),
          recallPct: repeatPct,
          allTimeRepeatPct: repeatPct,
          scopedRepeatPct,
          scopedTotalVisits: totalScopedApptsForRetention,
          scopedRepeatVisits: totalScopedRepeatAppts,
          newCount: Math.max(0, clients.length - repeatClients),
          recallCount: repeatClients,
          atRiskCount: atRiskClientsRaw.length,
          atRiskSpendTotal: Math.round(atRiskSpendTotal),
          segmentCounts,
          retentionSeries,
          atRiskClients,
          cohorts: [
            { cohort: 'Returning Guests', pct: totalScopedApptsForRetention > 0 ? scopedRepeatPct : repeatPct },
            { cohort: 'First-Time Visitors', pct: Math.max(0, 100 - (totalScopedApptsForRetention > 0 ? scopedRepeatPct : repeatPct)) }
          ]
        },
        salon_revenue_expense_trend: {
          formatted: `${marginPct}%`,
          netMargin: `${marginPct}%`,
          totalBilled: Math.round(grossRevenue),
          totalCollected: Math.round(totalExpenses),
          netProfit: Math.round(netProfit),
          peakLabel,
          points
        },
        salon_retail_product_depletion: {
          lowStockCount: lowStockProducts.length,
          outOfStockCount,
          backbarLowCount,
          retailLowCount,
          expiringSoonCount: expiringSoonProducts.length,
          expiredCount: expiredProducts.length,
          overduePoCount: overduePoDocs.length,
          openAuditCount,
          auditVarianceUnits,
          healthyCount: Math.max(0, products.length - lowStockProducts.length),
          totalProducts: products.length,
          autoRestockProtected,
          retailPotentialMarginPct,
          formatted:
            lowStockProducts.length + expiringSoonProducts.length + expiredProducts.length + overduePoDocs.length > 0
              ? `${lowStockProducts.length + expiringSoonProducts.length + expiredProducts.length + overduePoDocs.length} Alerts`
              : products.length > 0
              ? 'Healthy'
              : '0 SKUs',
          expiringItems: expiringBatchItems,
          overduePos: overduePoItems,
          items: lowStockProducts.slice(0, 6).map((p: any) => {
            const pr = Number(p.price || 0);
            const cp = Number(p.costPrice || 0);
            return {
              name: p.name,
              category: p.category === 'Professional_Supply' ? 'Backbar Supply' : 'Retail Product',
              inStock: Number(p.stockLevel ?? 0),
              threshold: Number(p.lowStockThreshold ?? 5),
              marginPct: pr > 0 ? Math.round(((pr - cp) / pr) * 100) : 0,
              autoRestockEnabled: Boolean(p.autoRestockEnabled)
            };
          })
        },
        salon_loyalty_expiries: {
          formatted: expiringPackages.length > 0 ? `${expiringPackages.length} Expiring` : 'All Active',
          dueCount: expiringPackages.length,
          totalBalanceAtRisk: `₹${Math.round(totalBalanceAtRisk).toLocaleString('en-IN')}`,
          totalWalletLiability: Math.round(totalWalletLiability),
          totalPointsOutstanding,
          urgencyBuckets,
          items: expiringPackages.slice(0, 5)
        },
        salon_consultation_alerts: {
          formatted:
            pendingWaivers.length + unconfirmedUpcomingAppts.length > 0
              ? `${pendingWaivers.length + unconfirmedUpcomingAppts.length} Due`
              : 'Cleared',
          dueCount: pendingWaivers.length,
          totalForms: formSubmissions.length,
          allergyCount: allergyForms.length,
          signedToday: clearedTodayWaivers.length,
          compliancePct: consentCompliancePct,
          unconfirmedCount: unconfirmedUpcomingAppts.length,
          upcomingTotalCount: upcoming48hAppts.length,
          confirmationPct: bookingConfirmationPct,
          unconfirmedItems: unconfirmedUpcomingItems,
          items: [...allergyForms.slice(0, 2), ...pendingWaivers.slice(0, 4)]
            .filter((v, i, arr) => arr.findIndex((x: any) => String(x._id) === String(v._id)) === i)
            .slice(0, 5)
            .map((f: any) => ({
              client: f.clientName,
              service: f.formTitle,
              category: f.category,
              alert: f.hasAllergies ? 'Allergy Flagged' : 'Waiver Pending',
              hasAllergies: Boolean(f.hasAllergies),
              status: f.status
            }))
        }
      };

    // Enforce RBAC redaction on dashboard telemetry for non-admin personas
    if (wtPersonaCtx.isExplicitPersona) {
      const isStylistOrViewer = wtPersonaCtx.persona === 'stylist' || wtPersonaCtx.persona === 'viewer';
      const isReceptionist = wtPersonaCtx.persona === 'receptionist';

      if (isStylistOrViewer) {
        const selfId = wtPersonaCtx.salonStaffId;
        const selfNameLower = String(wtPersonaCtx.salonStaffName || '').trim().toLowerCase();
        const selfStylists = Array.isArray(telemetryPayload.salon_stylist_leaderboard?.stylists)
          ? telemetryPayload.salon_stylist_leaderboard.stylists.filter(
              (st: any) =>
                (selfId && String(st.id || st.staffId || '') === selfId) ||
                (selfNameLower && String(st.name || '').trim().toLowerCase() === selfNameLower)
            )
          : [];
        telemetryPayload.salon_stylist_leaderboard = {
          formatted: selfStylists.length > 0 ? 'My Stats' : 'Restricted',
          activeCount: selfStylists.length,
          totalCommissionsDue: selfStylists.reduce((s: number, st: any) => s + Number(st.commissionEarned || 0), 0),
          stylists: selfStylists,
        };
        delete telemetryPayload.salon_unbilled_pending_dues;
        delete telemetryPayload.salon_gross_earnings;
        delete telemetryPayload.salon_operating_expenses;
        delete telemetryPayload.salon_net_profit;
        delete telemetryPayload.salon_payment_tender;
        delete telemetryPayload.salon_payroll_statutory_pulse;
        delete telemetryPayload.salon_revenue_expense_trend;
        if (telemetryPayload.salon_top_treatments) {
          telemetryPayload.salon_top_treatments = {
            ...telemetryPayload.salon_top_treatments,
            totalRev: null,
          };
        }
        if (telemetryPayload.salon_rebook_retention_prompt) {
          telemetryPayload.salon_rebook_retention_prompt = {
            ...telemetryPayload.salon_rebook_retention_prompt,
            atRiskSpendTotal: null,
            atRiskClients: [],
          };
        }
      } else if (isReceptionist) {
        if (Array.isArray(telemetryPayload.salon_stylist_leaderboard?.stylists)) {
          telemetryPayload.salon_stylist_leaderboard = {
            ...telemetryPayload.salon_stylist_leaderboard,
            totalCommissionsDue: null,
            stylists: telemetryPayload.salon_stylist_leaderboard.stylists.map((st: any) => {
              const sanitized = { ...st };
              delete sanitized.commissionEarned;
              delete sanitized.revenue;
              return sanitized;
            }),
          };
        }
        delete telemetryPayload.salon_operating_expenses;
        delete telemetryPayload.salon_net_profit;
        delete telemetryPayload.salon_payroll_statutory_pulse;
      }
    }

    return res.status(200).json({
      success: true,
      timeScope,
      selectedDate: todayIso,
      telemetry: telemetryPayload,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});
/**
 * Stylist Roster & Station Assignments
 */
const DEFAULT_SALON_STYLISTS = [
  {
    _id: 'sty_1',
    name: 'Rahul M.',
    phone: '+91 98111 22334',
    role: 'Senior Stylist',
    specialties: ['Precision Cuts', 'Fade & Beard Sculpting', 'Styling'],
    chairNumber: 'Station 1',
    status: 'in_chair',
    commissionRate: 20,
    rating: 4.9
  },
  {
    _id: 'sty_2',
    name: 'Simran K.',
    phone: '+91 98222 33445',
    role: 'Color & Balayage Specialist',
    specialties: ['French Balayage', 'Gloss Toning', 'Root Melts'],
    chairNumber: 'Station 2',
    status: 'in_chair',
    commissionRate: 18,
    rating: 4.95
  },
  {
    _id: 'sty_3',
    name: 'Arjun P.',
    phone: '+91 98333 44556',
    role: 'Stylist & Grooming Expert',
    specialties: ['Texture Styling', 'Beard Spa', 'Scalp Therapy'],
    chairNumber: 'Station 3',
    status: 'available',
    commissionRate: 15,
    rating: 4.8
  },
  {
    _id: 'sty_4',
    name: 'Meera T.',
    phone: '+91 98444 55667',
    role: 'Keratin & Blowout Artist',
    specialties: ['Keratin Infusions', 'Botox Hair Treatment', 'Silk Press'],
    chairNumber: 'Station 4',
    status: 'available',
    commissionRate: 18,
    rating: 4.85
  },
  {
    _id: 'sty_5',
    name: 'Priya N.',
    phone: '+91 98555 66778',
    role: 'Skin Aesthetician',
    specialties: ['Hydra-Facials', 'Microdermabrasion', 'Glow Peels'],
    chairNumber: 'Spa Room 1',
    status: 'available',
    commissionRate: 20,
    rating: 4.9
  },
  {
    _id: 'sty_6',
    name: 'Ananya S.',
    phone: '+91 98666 77889',
    role: 'Nail Artist',
    specialties: ['Russian Manicure', 'Gel Overlay', 'Nail Art'],
    chairNumber: 'Nail Bar',
    status: 'available',
    commissionRate: 15,
    rating: 4.75
  }
];

/**
 * Seed initial salon staff if empty
 */
const seedStaffIfEmpty = async (tenantId: string) => {
  if (isSeedCheckMemoizedNonEmpty('staff', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('staff', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonStaff.countDocuments({ tenantId: tenantScope });
  if (count > 0) {
    markSeedCheckNonEmpty('staff', tenantId);
    return;
  }
  if (count === 0) {
    console.log(`[SalonRouter] Seeding initial salon staff for tenant: ${tenantId}...`);
    const initialStaff = [
      {
        tenantId,
        name: 'Rahul M.',
        phone: '+91 98111 22334',
        email: 'rahul.m@tharosalon.com',
        role: 'Senior Stylist',
        chairNumber: 'Station 1',
        specialties: ['Precision Cuts', 'Fade & Beard Sculpting', 'Styling'],
        commissionRate: 20,
        salaryBase: 28000,
        status: 'in_chair',
        isActive: true,
        rating: 4.9,
        avatarColor: 'teal',
        shiftHours: { start: '09:30', end: '19:30' }
      },
      {
        tenantId,
        name: 'Simran K.',
        phone: '+91 98222 33445',
        email: 'simran.k@tharosalon.com',
        role: 'Color & Balayage Specialist',
        chairNumber: 'Station 2',
        specialties: ['French Balayage', 'Gloss Toning', 'Root Melts'],
        commissionRate: 18,
        salaryBase: 26000,
        status: 'in_chair',
        isActive: true,
        rating: 4.95,
        avatarColor: 'rose',
        shiftHours: { start: '10:00', end: '20:00' }
      },
      {
        tenantId,
        name: 'Arjun P.',
        phone: '+91 98333 44556',
        email: 'arjun.p@tharosalon.com',
        role: 'Stylist & Grooming Expert',
        chairNumber: 'Station 3',
        specialties: ['Texture Styling', 'Beard Spa', 'Scalp Therapy'],
        commissionRate: 15,
        salaryBase: 22000,
        status: 'available',
        isActive: true,
        rating: 4.8,
        avatarColor: 'indigo',
        shiftHours: { start: '09:30', end: '19:30' }
      },
      {
        tenantId,
        name: 'Meera T.',
        phone: '+91 98444 55667',
        email: 'meera.t@tharosalon.com',
        role: 'Keratin & Blowout Artist',
        chairNumber: 'Station 4',
        specialties: ['Keratin Infusions', 'Botox Hair Treatment', 'Silk Press'],
        commissionRate: 18,
        salaryBase: 24000,
        status: 'available',
        isActive: true,
        rating: 4.85,
        avatarColor: 'amber',
        shiftHours: { start: '11:00', end: '20:30' }
      },
      {
        tenantId,
        name: 'Priya N.',
        phone: '+91 98555 66778',
        email: 'priya.n@tharosalon.com',
        role: 'Skin Aesthetician',
        chairNumber: 'Spa Room 1',
        specialties: ['Hydra-Facials', 'Microdermabrasion', 'Glow Peels'],
        commissionRate: 20,
        salaryBase: 27000,
        status: 'available',
        isActive: true,
        rating: 4.9,
        avatarColor: 'emerald',
        shiftHours: { start: '10:00', end: '19:00' }
      },
      {
        tenantId,
        name: 'Ananya S.',
        phone: '+91 98666 77889',
        email: 'ananya.s@tharosalon.com',
        role: 'Nail Artist',
        chairNumber: 'Nail Bar',
        specialties: ['Russian Manicure', 'Gel Overlay', 'Nail Art'],
        commissionRate: 15,
        salaryBase: 20000,
        status: 'available',
        isActive: true,
        rating: 4.75,
        avatarColor: 'purple',
        shiftHours: { start: '10:30', end: '19:30' }
      }
    ];

    for (const st of initialStaff) {
      await SalonStaff.findOneAndUpdate(
        { tenantId, phone: st.phone },
        { $setOnInsert: st },
        { upsert: true }
      );
    }

    // Clean up any duplicates by phone if concurrent inserts happened previously
    const allStaff = await SalonStaff.find({ tenantId });
    const seen = new Set<string>();
    for (const s of allStaff) {
      if (seen.has(s.phone)) {
        await SalonStaff.deleteOne({ _id: s._id });
      } else {
        seen.add(s.phone);
      }
    }
  }
};

/**
 * Seed initial attendance for a specific date if empty
 */
const seedAttendanceIfEmpty = async (tenantId: string, targetDate: string) => {
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) return;
  const staffList = await SalonStaff.find({ tenantId, isActive: true });
  const checkInIst = getIstComponents(new Date());
  for (let idx = 0; idx < staffList.length; idx++) {
    const st = staffList[idx];
    const checkIn = makeIstDate(checkInIst.year, checkInIst.month, checkInIst.day, 9, 30 + idx * 6, 0, 0);
    const status = idx === 4 ? 'Late' : 'Present';

    await SalonAttendance.findOneAndUpdate(
      { tenantId, staffId: String(st._id), date: targetDate },
      {
        $setOnInsert: {
          tenantId,
          branchId: (st as any).branchId || 'main',
          staffId: String(st._id),
          staffName: st.name,
          staffRole: st.role,
          date: targetDate,
          checkInTime: checkIn,
          status,
          workingHours: status === 'Present' ? 8.5 : 7.8,
          notes: status === 'Late' ? 'Traffic delay near junction' : 'Standard roster check-in'
        }
      },
      { upsert: true }
    );
  }
};

/**
 * Seed initial salon retail products if empty
 */
const seedProductsIfEmpty = async (tenantId: string) => {
  if (isSeedCheckMemoizedNonEmpty('products', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('products', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const existingCount = await SalonProduct.countDocuments({ tenantId: tenantScope });
  if (existingCount > 0) {
    // Backfill any existing products that are missing subCategory
    await SalonProduct.updateMany(
      { tenantId: tenantScope, subCategory: { $exists: false } },
      { $set: { subCategory: 'Hair Care' } }
    );
    await SalonProduct.updateMany({ tenantId: tenantScope, sku: { $in: ['OXY-DEV-020', 'WEL-BLN-800'] } }, { $set: { subCategory: 'Color & Developer' } });
    await SalonProduct.updateMany({ tenantId: tenantScope, sku: { $in: ['DTN-RAD-200', 'O3-SWD-500'] } }, { $set: { subCategory: 'Skin & Facial' } });
    await SalonProduct.updateMany({ tenantId: tenantScope, sku: 'RIC-WAX-012' }, { $set: { subCategory: 'Wax & Depilatory' } });
    await SalonProduct.updateMany({ tenantId: tenantScope, sku: { $in: ['DYS-ATT-001', 'BRB-DIS-1000'] } }, { $set: { subCategory: 'Sanitization & Tools' } });
    await SalonProduct.updateMany({ tenantId: tenantScope, sku: 'BRD-WAX-050' }, { $set: { subCategory: "Men's Grooming" } });
    markSeedCheckNonEmpty('products', tenantId);
    return;
  }
  markSeedCheckNonEmpty('products', tenantId);

  const initialProducts = [
    {
      tenantId,
      name: 'MoroccanOil Treatment Original (100ml)',
      sku: 'MOR-TRT-100',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: 'Moroccanoil',
      volume: '100ml',
      stockLevel: 18,
      lowStockThreshold: 4,
      price: 3600,
      costPrice: 2400,
      commissionRate: 10,
      description: 'Infused with antioxidant-rich argan oil and shine-boosting vitamins for all hair types.',
      isActive: true
    },
    {
      tenantId,
      name: 'Kérastase Bain Satin Hydrating Shampoo (250ml)',
      sku: 'KER-SAT-250',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: 'Kérastase',
      volume: '250ml',
      stockLevel: 24,
      lowStockThreshold: 5,
      price: 2350,
      costPrice: 1500,
      commissionRate: 10,
      description: 'Gentle hydrating shampoo for normal to dry hair with plant-based proteins.',
      isActive: true
    },
    {
      tenantId,
      name: 'Olaplex No. 3 Hair Perfector (100ml)',
      sku: 'OLA-NO3-100',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: 'Olaplex',
      volume: '100ml',
      stockLevel: 12,
      lowStockThreshold: 3,
      price: 2950,
      costPrice: 1900,
      commissionRate: 10,
      description: 'Bond builder treatment that repairs damaged and broken disulfide bonds.',
      isActive: true
    },
    {
      tenantId,
      name: "L'Oréal Professionnel Mythic Oil Serum (100ml)",
      sku: 'LOR-MYT-100',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: "L'Oréal Professional",
      volume: '100ml',
      stockLevel: 22,
      lowStockThreshold: 5,
      price: 1450,
      costPrice: 950,
      commissionRate: 10,
      description: 'Nourishing radiance serum enriched with avocado and grape seed oil.',
      isActive: true
    },
    {
      tenantId,
      name: 'D-Tan Radiance Face Pack (200g)',
      sku: 'DTN-RAD-200',
      category: 'Retail',
      subCategory: 'Skin & Facial',
      brand: 'O3+ Professional',
      volume: '200g',
      stockLevel: 15,
      lowStockThreshold: 4,
      price: 990,
      costPrice: 450,
      commissionRate: 10,
      description: 'Professional sun damage reversal and brightening clay formulation.',
      isActive: true
    },
    {
      tenantId,
      name: 'Beard Sculpt Wax & Organic Elixir (50ml)',
      sku: 'BRD-WAX-050',
      category: 'Retail',
      subCategory: "Men's Grooming",
      brand: 'The Man Company',
      volume: '50ml',
      stockLevel: 16,
      lowStockThreshold: 4,
      price: 750,
      costPrice: 320,
      commissionRate: 10,
      description: 'Matte hold styling wax infused with almond oil and cedarwood.',
      isActive: true
    },
    {
      tenantId,
      name: 'Schwarzkopf Osis+ Dust It Mattifying Powder (10g)',
      sku: 'SCH-OSIS-010',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: 'Schwarzkopf',
      volume: '10g',
      stockLevel: 25,
      lowStockThreshold: 6,
      price: 850,
      costPrice: 480,
      commissionRate: 10,
      description: 'Lightweight styling powder for instant root lift, texture and matte grip.',
      isActive: true
    },
    {
      tenantId,
      name: 'Keratin Smooth Restorative Mask (500ml)',
      sku: 'KER-MSK-500',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: 'GK Hair',
      volume: '500ml',
      stockLevel: 14,
      lowStockThreshold: 3,
      price: 1850,
      costPrice: 1100,
      commissionRate: 10,
      description: 'Juvexin-enriched deep conditioning mask that locks in keratin and eliminates frizz.',
      isActive: true
    },
    {
      tenantId,
      name: 'Olaplex No. 4 Bond Maintenance Shampoo (250ml)',
      sku: 'OLA-NO4-250',
      category: 'Retail',
      subCategory: 'Hair Care',
      brand: 'Olaplex',
      volume: '250ml',
      stockLevel: 2,
      lowStockThreshold: 5,
      price: 2950,
      costPrice: 1850,
      commissionRate: 10,
      description: 'Repairs and protects hair from everyday stresses, split ends and frizz.',
      isActive: true
    },
    {
      tenantId,
      name: 'Dyson Supersonic Wide-Tooth Comb Attachment',
      sku: 'DYS-ATT-001',
      category: 'Retail',
      subCategory: 'Sanitization & Tools',
      brand: 'Dyson',
      volume: '1 Pc',
      stockLevel: 0,
      lowStockThreshold: 2,
      price: 3490,
      costPrice: 2200,
      commissionRate: 5,
      description: 'Engineered for curly and coily hair to lengthen hair or create volume.',
      isActive: true
    },
    // ── Professional / Backbar In-Salon Supplies ────────────────
    {
      tenantId,
      name: "L'Oréal Majirel 20 Volume Oxydant Developer (1000ml)",
      sku: 'OXY-DEV-020',
      category: 'Professional_Supply',
      subCategory: 'Color & Developer',
      brand: "L'Oréal Professional",
      volume: '1000ml',
      stockLevel: 3,
      lowStockThreshold: 5,
      price: 650,
      costPrice: 420,
      commissionRate: 0,
      description: 'Professional cream developer for permanent Majirel coloring and grey coverage.',
      isActive: true
    },
    {
      tenantId,
      name: 'Wella Blondor Multi-Blonde Dust-Free Lightening Powder (800g)',
      sku: 'WEL-BLN-800',
      category: 'Professional_Supply',
      subCategory: 'Color & Developer',
      brand: 'Wella Professionals',
      volume: '800g',
      stockLevel: 2,
      lowStockThreshold: 4,
      price: 2100,
      costPrice: 1400,
      commissionRate: 0,
      description: 'High performance bleach with anti-yellow molecules for up to 7 levels of lift.',
      isActive: true
    },
    {
      tenantId,
      name: 'Brazilian Blowout Acai Professional Smoothing Solution (1000ml)',
      sku: 'BB-SMT-1000',
      category: 'Professional_Supply',
      subCategory: 'Hair Care',
      brand: 'Brazilian Blowout',
      volume: '1000ml',
      stockLevel: 4,
      lowStockThreshold: 2,
      price: 18500,
      costPrice: 12500,
      commissionRate: 0,
      description: 'Salon-exclusive liquid keratin solution creating a protective protein layer around hair shaft.',
      isActive: true
    },
    {
      tenantId,
      name: 'Rica Brazilian Wax Cartridges - White Chocolate (Pack of 12)',
      sku: 'RIC-WAX-012',
      category: 'Professional_Supply',
      subCategory: 'Wax & Depilatory',
      brand: 'Rica Italy',
      volume: '12 Cartridges',
      stockLevel: 6,
      lowStockThreshold: 3,
      price: 3200,
      costPrice: 2100,
      commissionRate: 0,
      description: 'Colophony-free stripless liposoluble wax formulated for sensitive bikini and underarms.',
      isActive: true
    },
    {
      tenantId,
      name: 'Tharo Hospital-Grade Barbicide Disinfectant Jar & Liquid (1000ml)',
      sku: 'BRB-DIS-1000',
      category: 'Professional_Supply',
      subCategory: 'Sanitization & Tools',
      brand: 'Barbicide',
      volume: '1000ml',
      stockLevel: 8,
      lowStockThreshold: 3,
      price: 1450,
      costPrice: 850,
      commissionRate: 0,
      description: 'EPA-registered hospital disinfectant for metal grooming shears, clippers and combs.',
      isActive: true
    },
    {
      tenantId,
      name: 'O3+ Professional Seaweed Facial Backbar Treatment Tub (500g)',
      sku: 'O3-SWD-500',
      category: 'Professional_Supply',
      subCategory: 'Skin & Facial',
      brand: 'O3+ Professional',
      volume: '500g',
      stockLevel: 9,
      lowStockThreshold: 4,
      price: 3800,
      costPrice: 2300,
      commissionRate: 0,
      description: 'Marine algae soothing mask and booster essence for acne-prone and hyperpigmented skin.',
      isActive: true
    }
  ];

  for (const prod of initialProducts) {
    const inferred = inferNetContentFromVolume((prod as any).volume);
    const isBackbar = prod.category === 'Professional_Supply';
    const effSell = isBackbar ? 0 : Number(prod.price || 0);
    const createdDoc: any = await SalonProduct.findOneAndUpdate(
      { tenantId, sku: prod.sku },
      {
        $setOnInsert: {
          ...prod,
          price: effSell,
          sellingPrice: effSell,
          mrp: effSell,
          unitOfMeasure: inferred.contentUnit === 'pcs' ? 'pcs' : 'bottle',
          netContentValue: inferred.netContentPerPiece,
          contentUnit: inferred.contentUnit,
          defaultPiecesPerBatch: 6,
          costPerContentUnit: round4(Number(prod.costPrice || 0) / Math.max(1, inferred.netContentPerPiece)),
        },
      },
      { upsert: true, new: true }
    );
    if (createdDoc && Number(createdDoc.stockLevel || 0) > 0) {
      await ensureOpeningBatchForProduct(createdDoc).catch(() => {});
    }
  }
};

/**
 * Seed initial invoices if empty
 */
const seedInvoicesIfEmpty = async (tenantId: string) => {
  if (isSeedCheckMemoizedNonEmpty('invoices', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('invoices', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonInvoice.countDocuments({ tenantId: tenantScope });
  markSeedCheckNonEmpty('invoices', tenantId);
  if (count === 0) {
    const initialInvoices = [
      {
        tenantId,
        invoiceId: 'INV-SLN-1001',
        clientName: 'Kavita Sundaram',
        clientPhone: '+91 98200 11223',
        clientEmail: 'kavita.sundaram@gmail.com',
        lineItems: [
          {
            itemId: 'srv_balayage',
            itemType: 'service',
            name: 'French Balayage & Gloss Toner',
            category: 'Hair Color & Balayage',
            quantity: 1,
            unitPrice: 4500,
            totalPrice: 4500,
            staffName: 'Simran K.',
            commissionRate: 18
          },
          {
            itemId: 'prod_moroccan',
            itemType: 'product',
            name: 'MoroccanOil Treatment Original (100ml)',
            category: 'Retail',
            quantity: 1,
            unitPrice: 3600,
            totalPrice: 3600,
            staffName: 'Simran K.',
            commissionRate: 10
          }
        ],
        subtotal: 8100,
        discountType: 'percentage',
        discountValue: 10,
        discountAmount: 810,
        taxPercentage: 18,
        cgstAmount: 656.1,
        sgstAmount: 656.1,
        totalAmount: 8602.2,
        paymentMethod: 'upi',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 2),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1002',
        clientName: 'Rohan Deshmukh',
        clientPhone: '+91 98300 22334',
        clientEmail: 'rohan.deshmukh@gmail.com',
        lineItems: [
          {
            itemId: 'srv_cut',
            itemType: 'service',
            name: 'Precision Layer Cut & Blow Dry',
            category: 'Haircuts & Styling',
            quantity: 1,
            unitPrice: 950,
            totalPrice: 950,
            staffName: 'Rahul M.',
            commissionRate: 20
          },
          {
            itemId: 'srv_beard',
            itemType: 'service',
            name: 'Beard Sculpt & Charcoal Steam',
            category: 'Bridal & Grooming',
            quantity: 1,
            unitPrice: 550,
            totalPrice: 550,
            staffName: 'Rahul M.',
            commissionRate: 25
          }
        ],
        subtotal: 1500,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 135,
        sgstAmount: 135,
        totalAmount: 1770,
        paymentMethod: 'card',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 5),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1003',
        clientName: 'Ananya Sharma',
        clientPhone: '+91 98334 55667',
        clientEmail: 'ananya.sharma@design.co',
        lineItems: [
          {
            itemId: 'srv_facial',
            itemType: 'service',
            name: 'Hydra-Oxygen Glow Facial',
            category: 'Skin & Facials',
            quantity: 1,
            unitPrice: 2800,
            totalPrice: 2800,
            staffName: 'Priya N.',
            commissionRate: 20
          },
          {
            itemId: 'srv_peel',
            itemType: 'service',
            name: 'O3+ Vitamin-C Radiance Brightening Peel',
            category: 'Skin & Facials',
            quantity: 1,
            unitPrice: 2200,
            totalPrice: 2200,
            staffName: 'Priya N.',
            commissionRate: 18
          }
        ],
        subtotal: 5000,
        discountType: 'percentage',
        discountValue: 10,
        discountAmount: 500,
        taxPercentage: 18,
        cgstAmount: 405,
        sgstAmount: 405,
        totalAmount: 5310,
        paymentMethod: 'upi',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 8),
        whatsappReceiptSent: false
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1004',
        clientName: 'Meera Patel',
        clientPhone: '+91 98765 88990',
        clientEmail: 'meera.p@gmail.com',
        lineItems: [
          {
            itemId: 'srv_keratin',
            itemType: 'service',
            name: 'Hydra-Gloss Keratin Spa & Smoothing',
            category: 'Keratin & Hair Spa',
            quantity: 1,
            unitPrice: 3800,
            totalPrice: 3800,
            staffName: 'Meera T.',
            commissionRate: 20
          },
          {
            itemId: 'prod_kerastase',
            itemType: 'product',
            name: 'Kérastase Bain Satin Hydrating Shampoo (250ml)',
            category: 'Retail',
            quantity: 1,
            unitPrice: 2350,
            totalPrice: 2350,
            staffName: 'Meera T.',
            commissionRate: 10
          }
        ],
        subtotal: 6150,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 553.5,
        sgstAmount: 553.5,
        totalAmount: 7257,
        paymentMethod: 'split',
        splitDetails: { cash: 3000, upi: 4257 },
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 12),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1005',
        clientName: 'Dr. Sneha Nair',
        clientPhone: '+91 98450 77889',
        clientEmail: 'sneha.nair@apollo.org',
        lineItems: [
          {
            itemId: 'srv_mani',
            itemType: 'service',
            name: 'Gel Polish & Russian Manicure',
            category: 'Nails & Manicure',
            quantity: 1,
            unitPrice: 1200,
            totalPrice: 1200,
            staffName: 'Ananya S.',
            commissionRate: 15
          },
          {
            itemId: 'srv_pedi',
            itemType: 'service',
            name: 'Aroma Spa Pedicure & Reflexology',
            category: 'Nails & Manicure',
            quantity: 1,
            unitPrice: 1100,
            totalPrice: 1100,
            staffName: 'Ananya S.',
            commissionRate: 15
          }
        ],
        subtotal: 2300,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 207,
        sgstAmount: 207,
        totalAmount: 2714,
        paymentMethod: 'wallet',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 18),
        whatsappReceiptSent: true
      },
      {
        tenantId,
        invoiceId: 'INV-SLN-1006',
        clientName: 'Vikram Malhotra',
        clientPhone: '+91 98920 44556',
        clientEmail: 'vikram.malhotra@corp.in',
        lineItems: [
          {
            itemId: 'srv_classic',
            itemType: 'service',
            name: 'Classic Scissor Cut & Texture Beard Trim',
            category: 'Haircuts & Styling',
            quantity: 1,
            unitPrice: 750,
            totalPrice: 750,
            staffName: 'Arjun P.',
            commissionRate: 20
          },
          {
            itemId: 'srv_beard',
            itemType: 'service',
            name: 'Beard Sculpt & Charcoal Steam',
            category: 'Bridal & Grooming',
            quantity: 1,
            unitPrice: 550,
            totalPrice: 550,
            staffName: 'Arjun P.',
            commissionRate: 25
          }
        ],
        subtotal: 1300,
        discountAmount: 0,
        taxPercentage: 18,
        cgstAmount: 117,
        sgstAmount: 117,
        totalAmount: 1534,
        paymentMethod: 'cash',
        status: 'paid',
        paidAt: new Date(Date.now() - 3600000 * 24),
        whatsappReceiptSent: false
      }
    ];
    await SalonInvoice.insertMany(initialInvoices);
  }
};

/**
 * Seed initial salon operational expenses if empty
 */
const seedExpensesIfEmpty = async (tenantId: string) => {
  if (isSeedCheckMemoizedNonEmpty('expenses', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('expenses', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonExpense.countDocuments({ tenantId: tenantScope });
  markSeedCheckNonEmpty('expenses', tenantId);
  if (count === 0) {
    const initialExpenses = [
      {
        tenantId,
        expenseId: 'EXP-SLN-1001',
        title: 'Commercial Suite Rent (Prime Mall Wing)',
        category: 'Rent & Lease',
        amount: 85000,
        paymentMethod: 'bank_transfer',
        paidTo: 'Phoenix Marketcity Mall Realty Ltd.',
        invoiceRefNumber: 'PMC-RENT-2026-11',
        expenseDate: new Date(Date.now() - 86400000 * 2),
        status: 'paid',
        notes: 'Monthly advance rental for 1800 sq ft salon unit.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1002',
        title: 'Commercial 3-Phase Electric & HVAC Power',
        category: 'Utilities & Electricity',
        amount: 18450,
        paymentMethod: 'upi',
        paidTo: 'MSEDCL Commercial Power Corp',
        invoiceRefNumber: 'MSE-POW-88492',
        expenseDate: new Date(Date.now() - 86400000 * 5),
        status: 'paid',
        notes: 'Heavy AC and hair steamer compressor electrical consumption.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1003',
        title: "L'Oréal & Kérastase Backbar Wholesale Order",
        category: 'Salon Supplies & Products',
        amount: 42500,
        paymentMethod: 'bank_transfer',
        paidTo: "L'Oréal Professional Distributor (West Coast)",
        invoiceRefNumber: 'LOR-DIST-7721',
        expenseDate: new Date(Date.now() - 86400000 * 7),
        status: 'paid',
        notes: 'Majirel hair color tubes, 20 Vol developers, and backbar shampoos.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1004',
        title: 'Microfiber Towel & Apron Daily Laundry Service',
        category: 'Laundry & Towel Service',
        amount: 6200,
        paymentMethod: 'upi',
        paidTo: 'SparkleClean Commercial Washers',
        invoiceRefNumber: 'SC-LND-1044',
        expenseDate: new Date(Date.now() - 86400000 * 9),
        status: 'paid',
        notes: 'Sanitized hot-towel steam press & cape wash contract (fortnightly).'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1005',
        title: 'Instagram & Google Maps Local Geo-Ad Campaign',
        category: 'Marketing & Ads',
        amount: 12000,
        paymentMethod: 'card',
        paidTo: 'Meta Business Ads India',
        invoiceRefNumber: 'FB-ADS-99120',
        expenseDate: new Date(Date.now() - 86400000 * 11),
        status: 'paid',
        notes: 'Targeted luxury balayage and bridal makeover promotion in 5km radius.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1006',
        title: 'Hydraulic Chair & Geyser Pump Maintenance',
        category: 'Maintenance & Repairs',
        amount: 4800,
        paymentMethod: 'cash',
        paidTo: 'Sharma Salon Equipment Repair',
        invoiceRefNumber: 'SER-REP-302',
        expenseDate: new Date(Date.now() - 86400000 * 14),
        status: 'paid',
        notes: 'Serviced pressure seals on Styling Chair 3 and replaced hot geyser thermostat.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1007',
        title: 'Beverage Bar & Hospitality Petty Cash',
        category: 'Staff Advance & Petty Cash',
        amount: 3500,
        paymentMethod: 'petty_cash',
        paidTo: 'Front Desk Petty Cash Drawer',
        invoiceRefNumber: 'PETTY-SLN-088',
        expenseDate: new Date(Date.now() - 86400000 * 3),
        status: 'paid',
        notes: 'Green tea bags, Nespresso coffee pods, mineral water bottles, and cookies.'
      },
      {
        tenantId,
        expenseId: 'EXP-SLN-1008',
        title: 'O3+ Backbar Facial Kit & Peel Restock',
        category: 'Salon Supplies & Products',
        amount: 16800,
        paymentMethod: 'bank_transfer',
        paidTo: 'DermaPro India Supplies',
        invoiceRefNumber: 'DP-INV-44021',
        expenseDate: new Date(Date.now() - 86400000 * 1),
        status: 'pending',
        notes: 'Hydra facial peel serums and derma glow sheet masks (Net 15 payment terms).'
      }
    ];
    await SalonExpense.insertMany(initialExpenses);
  }
};

/**
 * Seed initial salon appointments for today
 */
const seedAppointmentsIfEmpty = async (tenantId: string) => {
  if (isSeedCheckMemoizedNonEmpty('appointments', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('appointments', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonAppointment.countDocuments({ tenantId: tenantScope });
  markSeedCheckNonEmpty('appointments', tenantId);
  if (count === 0) {
    console.log(`[SalonRouter] Seeding initial appointment schedule for tenant: ${tenantId}...`);
    const todayIst = getIstComponents(new Date());
    const setTime = (hours: number, minutes: number) =>
      makeIstDate(todayIst.year, todayIst.month, todayIst.day, hours, minutes, 0, 0);

    const initialAppts = [
      {
        tenantId,
        clientName: 'Vikram Malhotra',
        clientPhone: '+91 98920 44556',
        serviceName: 'Beard Sculpt & Charcoal Steam',
        stylistName: 'Rahul M.',
        chairNumber: 'Station 1',
        scheduledTime: setTime(10, 0),
        durationMinutes: 30,
        price: 550,
        status: 'completed',
        notes: 'Straight razor finish requested.'
      },
      {
        tenantId,
        clientName: 'Kavita Sundaram',
        clientPhone: '+91 98201 11223',
        serviceName: 'French Balayage & Gloss Toner',
        stylistName: 'Simran K.',
        chairNumber: 'Station 2',
        scheduledTime: setTime(11, 30),
        durationMinutes: 120,
        price: 4500,
        status: 'in_chair',
        notes: 'Formula: L’Oreal Majirel 7.1 + 20vol.'
      },
      {
        tenantId,
        clientName: 'Rohan Deshmukh',
        clientPhone: '+91 98192 33445',
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistName: 'Rahul M.',
        chairNumber: 'Station 1',
        scheduledTime: setTime(12, 0),
        durationMinutes: 45,
        price: 950,
        status: 'confirmed',
        notes: 'Regular client. Prefers matte clay.'
      },
      {
        tenantId,
        clientName: 'Ananya Sharma',
        clientPhone: '+91 98334 55667',
        serviceName: 'Hydra-Oxygen Glow Facial',
        stylistName: 'Priya N.',
        chairNumber: 'Spa Room 1',
        scheduledTime: setTime(12, 30),
        durationMinutes: 75,
        price: 2800,
        status: 'confirmed',
        notes: 'Sensitive skin. Retinoid allergy on file.'
      },
      {
        tenantId,
        clientName: 'Meera Patel',
        clientPhone: '+91 98765 88990',
        serviceName: 'Moroccan Oil Hydrating Hair Spa',
        stylistName: 'Arjun P.',
        chairNumber: 'Station 3',
        scheduledTime: setTime(14, 0),
        durationMinutes: 60,
        price: 1800,
        status: 'confirmed',
        notes: '30-day win-back recall promo applied.'
      },
      {
        tenantId,
        clientName: 'Dr. Sneha Nair',
        clientPhone: '+91 98450 77889',
        serviceName: 'Gel Polish & Russian Manicure',
        stylistName: 'Ananya S.',
        chairNumber: 'Nail Bar',
        scheduledTime: setTime(15, 30),
        durationMinutes: 50,
        price: 1200,
        status: 'confirmed',
        notes: 'VIP passholder. Nude gel shade.'
      }
    ];

    await SalonAppointment.insertMany(initialAppts);
    console.log(`[SalonRouter] Seeded ${initialAppts.length} appointments.`);
  }
};

/**
 * POST /api/salon/appointments/send-booking-link
 * Generates & dispatches the Salon self-booking link to a client via WhatsApp CRM / SmartInterceptor.
 */
router.post('/appointments/send-booking-link', async (req: Request, res: Response) => {
  try {
    const headerTenant = getTenantId(req);
    const {
      clientName,
      clientPhone,
      salonSlug,
      serviceId,
      serviceName,
      stylistName,
      date
    } = req.body;

    if (!clientPhone || String(clientPhone).trim().length < 8) {
      return res.status(400).json({ success: false, error: 'Valid WhatsApp phone number is required.' });
    }

    let cleanPhone = String(clientPhone).replace(/[^0-9+]/g, '').trim();
    if (!cleanPhone.startsWith('+')) {
      cleanPhone = cleanPhone.startsWith('91') && cleanPhone.length === 12
        ? `+${cleanPhone}`
        : `+91${cleanPhone.replace(/^0+/, '')}`;
    }

    const slug = (salonSlug && String(salonSlug).trim()) || 'tharo-salon';
    const baseUrl = process.env.PUBLIC_APP_URL || process.env.APP_URL || req.headers.origin || 'http://localhost:3000';
    const params = new URLSearchParams();
    if (serviceId) params.set('serviceId', String(serviceId));
    if (serviceName) params.set('service', String(serviceName));
    if (stylistName && stylistName !== 'all') params.set('stylist', String(stylistName));
    if (date) params.set('date', String(date));
    const queryStr = params.toString();
    const bookingUrl = `${baseUrl}/book/${slug}${queryStr ? `?${queryStr}` : ''}`;

    const name = clientName && String(clientName).trim() ? String(clientName).trim() : 'Valued Client';
    const messageText = `Hello ${name}, thank you for choosing our salon! Please use this link to choose your service, stylist, and preferred time slot:\n\n${bookingUrl}\n\nYour appointment will be confirmed immediately.`;

    let dispatchedViaSmart = false;
    let wamid = `wamid.salon_booking_${Date.now()}`;

    const tenantDoc = mongoose.Types.ObjectId.isValid(headerTenant)
      ? await Tenant.findById(headerTenant).lean()
      : (await isDemoTenantId(headerTenant))
        ? await Tenant.findOne({ slug: 'tharo-demo' }).lean()
        : null;

    if (tenantDoc) {
      const mongoTenantId = (tenantDoc as any)._id.toString();
      try {
        let customer = await Customer.findOne({ tenantId: mongoTenantId, phone: cleanPhone });
        if (!customer) {
          customer = await Customer.create({
            tenantId: new mongoose.Types.ObjectId(mongoTenantId),
            name,
            phone: cleanPhone,
            tags: ['salon_client', 'link_sent'],
            chatStatus: 'open',
            leadStage: 'new_inquiry',
            lastInteraction: new Date(),
            slaBreached: false,
            optOut: false,
            isDeleted: false
          });
        } else {
          if (name !== 'Valued Client' && (!customer.name || customer.name === customer.phone)) {
            customer.name = name;
          }
          if (!customer.tags.includes('link_sent')) {
            customer.tags.push('link_sent');
          }
          customer.lastInteraction = new Date();
          await customer.save();
        }

        try {
          const smartResult = await sendWhatsAppSmartMessage({
            tenantId: mongoTenantId,
            customerId: customer._id.toString(),
            customText: messageText,
            senderRole: 'agent'
          });
          if (smartResult?.wamid) {
            wamid = smartResult.wamid;
            dispatchedViaSmart = true;
          }
        } catch (smartErr: any) {
          console.warn('[SalonRouter] SmartInterceptor notice:', smartErr.message);
        }

        if (!dispatchedViaSmart) {
          const savedMsg = await Message.create({
            tenantId: new mongoose.Types.ObjectId(mongoTenantId),
            customerId: customer._id,
            senderType: 'agent',
            direction: 'outbound',
            messageType: 'text',
            status: 'sent',
            content: messageText,
            whatsappMessageId: wamid
          });

          customer.lastMessageSentAt = new Date();
          customer.lastInteraction = new Date();
          await customer.save();

          await broadcastRealtimeEvent(mongoTenantId, 'message:new', {
            customer: { id: customer._id, name: customer.name, phone: customer.phone },
            message: savedMsg
          });
        }
      } catch (crmErr) {
        console.warn('[SalonRouter] Send booking link CRM log warning:', crmErr);
      }
    }

    return res.status(200).json({
      success: true,
      bookingUrl,
      cleanPhone,
      wamid,
      dispatchedViaSmart,
      message: `Booking link sent to ${name} (${cleanPhone})`
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /appointments/send-booking-link error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/stylists
 * Return list of active stylists on duty with station assignments.
 */
/**
 * GET /api/salon/schedule/settings
 * Fetch persisted holidays, weekly offs, holiday work overrides & branch metadata.
 */
router.get('/schedule/settings', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const settings = await getOrCreateSalonSettings(tenantId, branchId);
    const { mongoTenantId } = await resolveMongoTenantId(tenantId);
    const tenantDoc: any = mongoTenantId
      ? await Tenant.findById(mongoTenantId)
          .select('settings.holidays settings.weeklyOffDays settings.businessHours settings.salonPolicy paymentGateways.upiDirect')
          .lean()
      : null;
    const holidays =
      settings.holidays && settings.holidays.length > 0
        ? settings.holidays
        : normalizeHolidaysInput(tenantDoc?.settings?.holidays || []);
    const weeklyOffDays =
      settings.weeklyOffDays && settings.weeklyOffDays.length > 0
        ? settings.weeklyOffDays
        : Array.isArray(tenantDoc?.settings?.weeklyOffDays)
          ? tenantDoc.settings.weeklyOffDays
          : [];
    const upiVpa =
      settings.upiVpa ||
      tenantDoc?.paymentGateways?.upiDirect?.vpa ||
      '';
    return res.status(200).json({
      success: true,
      settings: {
        branchId: settings.branchId,
        branchName: settings.branchName,
        gstin: settings.gstin,
        address: settings.address,
        phone: (settings as any).phone || '',
        email: (settings as any).email || '',
        upiVpa,
        holidays,
        weeklyOffDays,
        holidayWorkOverrides: settings.holidayWorkOverrides || [],
        reviewUrl: settings.googleProfile?.reviewUrl || '',
        googleProfile: settings.googleProfile || {},
        businessHours: settings.businessHours?.start
          ? settings.businessHours
          : tenantDoc?.settings?.businessHours || { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' },
        defaultSlotDurationMinutes: settings.defaultSlotDurationMinutes ?? 30,
        defaultCapacityCount: settings.defaultCapacityCount ?? 3,
        salonPolicy: mergeSalonPolicyHierarchy(
          tenantDoc?.settings?.salonPolicy || null,
          isPrimarySalonBranchId(branchId) ? null : ((settings as any).salonPolicy || null)
        ),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/schedule/settings
 * Persist holidays, weekly offs, holiday work overrides & branch GSTIN/address.
 */
router.put('/schedule/settings', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const settings = await getOrCreateSalonSettings(tenantId, branchId);
    const { holidays, weeklyOffDays, holidayWorkOverrides, branchName, gstin, address, phone, email, upiVpa, reviewUrl, mapsUrl, salonPolicy: incomingSalonPolicy } = req.body;

    if (Array.isArray(holidays)) {
      const inverted = findInvertedHalfDayHoliday(holidays);
      if (inverted) {
        return res.status(400).json({
          success: false,
          code: 'INVALID_HALF_DAY_RANGE',
          error: `Half-day closure end time (${inverted.closedTo}) must be after start time (${inverted.closedFrom}) for ${inverted.name || inverted.date}.`,
        });
      }
      settings.holidays = normalizeHolidaysInput(holidays);
    }
    if (Array.isArray(weeklyOffDays)) {
      settings.weeklyOffDays = Array.from(
        new Set(weeklyOffDays.map((d: any) => Number(d)).filter((d: number) => d >= 0 && d <= 6))
      );
    }
    if (Array.isArray(holidayWorkOverrides)) {
      settings.holidayWorkOverrides = Array.from(
        new Set(holidayWorkOverrides.map((d: any) => String(d).slice(0, 10)).filter(Boolean))
      );
    }
    if (branchName !== undefined) settings.branchName = String(branchName).trim();
    if (gstin !== undefined) settings.gstin = String(gstin).trim().toUpperCase();
    if (address !== undefined) settings.address = String(address).trim();
    if (phone !== undefined) (settings as any).phone = String(phone).trim();
    if (email !== undefined) (settings as any).email = String(email).trim();
    if (upiVpa !== undefined) settings.upiVpa = String(upiVpa).trim();
    if (reviewUrl !== undefined || mapsUrl !== undefined) {
      settings.googleProfile = {
        businessName: settings.googleProfile?.businessName || settings.branchName || 'Tharo Salon & Spa',
        placeId: settings.googleProfile?.placeId || '',
        rating: settings.googleProfile?.rating ?? 4.8,
        reviewCount: settings.googleProfile?.reviewCount ?? 0,
        directCount: settings.googleProfile?.directCount ?? 0,
        mapsUrl: mapsUrl !== undefined ? String(mapsUrl).trim() : (settings.googleProfile?.mapsUrl || ''),
        reviewUrl: reviewUrl !== undefined ? String(reviewUrl).trim() : (settings.googleProfile?.reviewUrl || ''),
        lastSyncedAt: new Date(),
      };
    }

    const hasPolicyPatch = Boolean(incomingSalonPolicy && typeof incomingSalonPolicy === 'object');
    if (hasPolicyPatch && !isPrimarySalonBranchId(branchId)) {
      (settings as any).salonPolicy = sanitizeSalonPolicyPatch(
        incomingSalonPolicy,
        ((settings as any).salonPolicy || {}) as any
      );
      settings.markModified('salonPolicy');
    }

    await settings.save();

    // Sync primary branch holidays, weekly off days, UPI VPA, Google Review URL & workspace salonPolicy back to Tenant defaults without clobbering secondary branches
    const { mongoTenantId } = await resolveMongoTenantId(tenantId);
    if (
      mongoTenantId &&
      isPrimarySalonBranchId(branchId) &&
      (Array.isArray(holidays) || Array.isArray(weeklyOffDays) || upiVpa !== undefined || reviewUrl !== undefined || hasPolicyPatch)
    ) {
      const tenantSet: Record<string, any> = {};
      if (Array.isArray(holidays)) tenantSet['settings.holidays'] = settings.holidays;
      if (Array.isArray(weeklyOffDays)) tenantSet['settings.weeklyOffDays'] = settings.weeklyOffDays;
      if (upiVpa !== undefined) tenantSet['paymentGateways.upiDirect.vpa'] = settings.upiVpa;
      if (reviewUrl !== undefined) {
        tenantSet['ecosystemConnectors.googleReviews.reviewUrl'] = settings.googleProfile?.reviewUrl || '';
        tenantSet['ecosystemConnectors.googleReviews.enabled'] = Boolean(settings.googleProfile?.reviewUrl);
      }
      if (hasPolicyPatch) {
        const existingTenant: any = await Tenant.findById(mongoTenantId).select('settings.salonPolicy').lean().catch(() => null);
        tenantSet['settings.salonPolicy'] = sanitizeSalonPolicyPatch(
          incomingSalonPolicy,
          existingTenant?.settings?.salonPolicy || {}
        );
      }
      await Tenant.updateOne({ _id: mongoTenantId }, { $set: tenantSet });
    }

    const effectivePolicyAfterSave = await resolveEffectiveSalonPolicy(tenantId, branchId);
    const settingsObj = typeof (settings as any).toObject === 'function' ? (settings as any).toObject() : { ...settings };
    settingsObj.salonPolicy = effectivePolicyAfterSave;

    return res.status(200).json({ success: true, settings: settingsObj, salonPolicy: effectivePolicyAfterSave });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/stylists', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedStaffIfEmpty(tenantId);
    const filter = await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } });
    const dbStaff = await SalonStaff.find(filter).sort({ name: 1 }).lean();
    if (dbStaff && dbStaff.length > 0) {
      return res.status(200).json({
        success: true,
        stylists: dbStaff
      });
    }
    if (await isDemoTenantId(tenantId)) {
      return res.status(200).json({
        success: true,
        stylists: DEFAULT_SALON_STYLISTS
      });
    }
    return res.status(200).json({
      success: true,
      stylists: []
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/appointments
 * Fetch appointments filtered by single date or startDate/endDate range.
 */
router.get('/appointments', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedAppointmentsIfEmpty(tenantId);

    const dateQuery = req.query.date as string | undefined;
    const startDateQuery = req.query.startDate as string | undefined;
    const endDateQuery = req.query.endDate as string | undefined;

    const extra: Record<string, any> = {};
    if (startDateQuery || endDateQuery) {
      extra.scheduledTime = {};
      if (startDateQuery) {
        const raw = String(startDateQuery).trim();
        const isIso = /^\d{4}-\d{2}-\d{2}$/.test(raw);
        const parsed = isIso ? null : new Date(raw);
        if (isIso || (parsed && !Number.isNaN(parsed.getTime()))) {
          extra.scheduledTime.$gte = getIstDayBounds(isIso ? raw : parsed!).start;
        }
      }
      if (endDateQuery) {
        const raw = String(endDateQuery).trim();
        const isIso = /^\d{4}-\d{2}-\d{2}$/.test(raw);
        const parsed = isIso ? null : new Date(raw);
        if (isIso || (parsed && !Number.isNaN(parsed.getTime()))) {
          extra.scheduledTime.$lte = getIstDayBounds(isIso ? raw : parsed!).end;
        }
      }
      if (Object.keys(extra.scheduledTime).length === 0) delete extra.scheduledTime;
    } else if (dateQuery) {
      const raw = String(dateQuery).trim();
      const isIso = /^\d{4}-\d{2}-\d{2}$/.test(raw);
      const parsed = isIso ? null : new Date(raw);
      if (isIso || (parsed && !Number.isNaN(parsed.getTime()))) {
        const { start, end } = getIstDayBounds(isIso ? raw : parsed!);
        extra.scheduledTime = { $gte: start, $lte: end };
      }
    }

    const filter = await buildSalonFilter(tenantId, { branchId, extra });
    const apptCtx = await resolveSalonPersonaContext(req);
    if (apptCtx.isExplicitPersona && apptCtx.persona === 'stylist') {
      const stylistOr: any[] = [];
      if (apptCtx.salonStaffId) {
        stylistOr.push({ stylistId: apptCtx.salonStaffId });
        stylistOr.push({ 'services.stylistId': apptCtx.salonStaffId });
      }
      if (apptCtx.salonStaffName) {
        const safeName = escapeRegex(apptCtx.salonStaffName);
        stylistOr.push({ stylistName: { $regex: `^${safeName}$`, $options: 'i' } });
        stylistOr.push({ 'services.stylistName': { $regex: `^${safeName}$`, $options: 'i' } });
      }
      if (stylistOr.length === 0) {
        return res.status(200).json({ success: true, appointments: [] });
      }
      (filter as any).$and = [...((filter as any).$and || []), { $or: stylistOr }];
    }
    const rawAppointments = await SalonAppointment.find(filter).sort({ scheduledTime: 1 }).lean();
    const appointments = await attachClientMembershipTiers(tenantId, rawAppointments);
    return res.status(200).json({ success: true, appointments });
  } catch (err: any) {
    console.error('[SalonRouter] GET /appointments error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/appointments
 * Book a new salon appointment with holiday, stylist duty & slot overlap checks.
 */
router.post('/appointments', blockExplicitSalonPersonas(['accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    const {
      clientId,
      clientName,
      clientPhone,
      serviceId,
      serviceName,
      serviceCategory,
      stylistId,
      stylistName,
      chairNumber,
      scheduledTime,
      durationMinutes,
      price,
      notes,
      allowHolidayOverride,
      source,
      services: rawServices
    } = req.body;

    const hasMultiServices = Array.isArray(rawServices) && rawServices.length > 0;
    if (!clientName || !clientPhone || !scheduledTime || (!hasMultiServices && (!serviceName || !stylistName))) {
      return res.status(400).json({
        success: false,
        error: 'Missing required booking fields (clientName, clientPhone, serviceName, stylistName, scheduledTime).'
      });
    }

    const startDt = new Date(scheduledTime);
    if (Number.isNaN(startDt.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid appointment date/time.' });
    }

    const normalizedSegments: Array<{
      serviceId?: string;
      serviceName: string;
      category?: string;
      stylistId?: string;
      stylistName: string;
      chairNumber: string;
      durationMinutes: number;
      bufferMinutes: number;
      price: number;
      gstRate?: number;
      taxInclusive?: boolean;
      startTime: Date;
      endTime: Date;
    }> = [];

    let dur = Math.min(240, Math.max(10, Number(durationMinutes) || 45));
    let endDt = new Date(startDt.getTime() + dur * 60000);
    if (hasMultiServices) {
      let cursor = new Date(startDt.getTime());
      for (const seg of rawServices) {
        const sName = String(seg?.serviceName || '').trim();
        const sStylist = String(seg?.stylistName || stylistName || '').trim();
        if (!sName || !sStylist) {
          return res.status(400).json({
            success: false,
            error: 'Each service item in services[] requires serviceName and stylistName.',
          });
        }
        const sDur = Math.min(240, Math.max(10, Number(seg?.durationMinutes) || 30));
        const sBuf = Math.max(0, Math.min(60, Number(seg?.bufferMinutes) || 0));
        const segStart = new Date(cursor.getTime());
        const segEnd = new Date(segStart.getTime() + sDur * 60000);
        normalizedSegments.push({
          serviceId: seg?.serviceId ? String(seg.serviceId) : undefined,
          serviceName: sName,
          category: seg?.category ? String(seg.category) : serviceCategory || 'Haircuts & Styling',
          stylistId: seg?.stylistId ? String(seg.stylistId) : undefined,
          stylistName: sStylist,
          chairNumber: String(seg?.chairNumber || chairNumber || 'Station 1').trim(),
          durationMinutes: sDur,
          bufferMinutes: sBuf,
          price: Math.max(0, Number(seg?.price) || 0),
          ...(seg?.gstRate !== undefined ? { gstRate: Number(seg.gstRate) } : {}),
          ...(seg?.taxInclusive !== undefined ? { taxInclusive: Boolean(seg.taxInclusive) } : {}),
          startTime: segStart,
          endTime: segEnd,
        });
        cursor = new Date(segEnd.getTime() + sBuf * 60000);
      }
      endDt = normalizedSegments[normalizedSegments.length - 1].endTime;
      dur = Math.max(10, Math.round((endDt.getTime() - startDt.getTime()) / 60000));
    }
    const dateStr = getIstComponents(startDt).isoDate;

    // Check holiday / weekly off closures unless overridden
    if (!allowHolidayOverride) {
      const settings = await getOrCreateSalonSettings(tenantId, branchId);
      const closure = checkSalonDateClosure({
        holidays: settings.holidays,
        weeklyOffDays: settings.weeklyOffDays,
        holidayWorkOverrides: settings.holidayWorkOverrides,
        startDt,
        endDt,
      });
      if (closure.closed) {
        return res.status(409).json({
          success: false,
          error: `${closure.error || `${dateStr} is marked closed.`} Enable holiday work override to book.`,
        });
      }
    }

    // Check stylist off-duty / absent status & time slot conflict (across single or multi-service segments)
    const segmentsToCheck =
      normalizedSegments.length > 0
        ? normalizedSegments
        : [
            {
              stylistId,
              stylistName,
              chairNumber: chairNumber || 'Station 1',
              startTime: startDt,
              endTime: endDt,
            },
          ];

    const cleanPhone = normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim();
    let resolvedClientId = clientId;
    if (!resolvedClientId) {
      const existingClient: any = await SalonClient.findOne({ tenantId: tenantScope, phone: cleanPhone }).select('_id').lean();
      if (existingClient?._id) resolvedClientId = existingClient._id.toString();
    }

    const hasClientOverlap = await checkSalonClientDoubleBooking({
      tenantScope,
      clientId: resolvedClientId ? String(resolvedClientId) : undefined,
      clientPhone: cleanPhone,
      startDt,
      endDt,
    });
    if (hasClientOverlap) {
      return res.status(409).json({
        success: false,
        code: 'CLIENT_DOUBLE_BOOKING',
        error: `${String(clientName).trim()} already has an appointment booked during this time slot.`
      });
    }

    let primaryStaffDoc: any = null;
    for (let i = 0; i < segmentsToCheck.length; i++) {
      const seg = segmentsToCheck[i];
      const staffDoc: any =
        seg.stylistId && mongoose.Types.ObjectId.isValid(String(seg.stylistId))
          ? await SalonStaff.findOne({ _id: seg.stylistId, tenantId: tenantScope }).lean()
          : await SalonStaff.findOne({ tenantId: tenantScope, name: seg.stylistName }).lean();

      if (i === 0) primaryStaffDoc = staffDoc;
      if (staffDoc && (staffDoc.status === 'off_duty' || staffDoc.status === 'absent')) {
        return res.status(409).json({
          success: false,
          error: `${staffDoc.name} is currently absent or off duty.`
        });
      }

      const activeDayAppts = await SalonAppointment.find({
        tenantId: tenantScope,
        status: { $nin: ['cancelled', 'no_show', 'completed'] },
        scheduledTime: { $lt: seg.endTime },
      }).lean();

      for (const a of activeDayAppts as any[]) {
        const existingSegs =
          Array.isArray(a.services) && a.services.length > 0
            ? a.services
            : [
                {
                  stylistId: a.stylistId,
                  stylistName: a.stylistName,
                  chairNumber: a.chairNumber,
                  startTime: a.scheduledTime,
                  endTime: a.endTime || new Date(new Date(a.scheduledTime).getTime() + Number(a.durationMinutes || 45) * 60000),
                },
              ];
        for (const es of existingSegs) {
          const esStart = new Date(es.startTime || a.scheduledTime);
          const esEnd = new Date(es.endTime || a.endTime || esStart.getTime() + Number(es.durationMinutes || a.durationMinutes || 45) * 60000);
          if (!(esStart < seg.endTime && esEnd > seg.startTime)) continue;

          const sameStylist =
            (staffDoc && (String(es.stylistId || '') === String(staffDoc._id) || es.stylistName === staffDoc.name)) ||
            es.stylistName === seg.stylistName;
          if (sameStylist) {
            return res.status(409).json({
              success: false,
              error: `${seg.stylistName} already has a booking during this time slot.`
            });
          }
          if (seg.chairNumber && es.chairNumber && seg.chairNumber === es.chairNumber) {
            return res.status(409).json({
              success: false,
              code: 'CHAIR_CONFLICT',
              error: `${seg.chairNumber} is already occupied during this time slot.`
            });
          }
        }
      }
    }
    const staffDoc = primaryStaffDoc;

    const effBookingPolicy = await getEffectiveSalonPolicy(tenantId, branchId);
    if (effBookingPolicy.requireConsentForChemical && !req.body?.consentOverride) {
      const chemicalRegex = /color|keratin|botox|smoothen|rebond|bleach|chemical|perm|peel|balayage|highlight/i;
      const isChemicalService =
        segmentsToCheck.some((s: any) => chemicalRegex.test(`${s?.category || ''} ${s?.serviceName || ''}`)) ||
        chemicalRegex.test(`${serviceCategory || ''} ${serviceName || ''}`);
      if (isChemicalService) {
        const consentCutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
        const signedConsent = await SalonFormSubmission.findOne({
          tenantId: tenantScope,
          clientPhone: cleanPhone,
          status: 'signed',
          $or: [
            { submittedAt: { $gte: consentCutoff } },
            { createdAt: { $gte: consentCutoff } },
          ],
        })
          .select('_id')
          .lean();
        if (!signedConsent) {
          return res.status(409).json({
            success: false,
            code: 'CHEMICAL_CONSENT_REQUIRED',
            error: 'A signed digital patch-test / chemical consent form is required before booking this chemical treatment.',
          });
        }
      }
    }

    const summaryServiceName =
      normalizedSegments.length > 0
        ? normalizedSegments.map((s) => s.serviceName).join(' + ')
        : String(serviceName).trim();
    const summaryPrice =
      normalizedSegments.length > 0
        ? round2(normalizedSegments.reduce((sum, s) => sum + Number(s.price || 0), 0))
        : Number(price) || 0;

    const appointment = await SalonAppointment.create({
      tenantId,
      branchId,
      clientId: resolvedClientId,
      clientName: String(clientName).trim(),
      clientPhone: cleanPhone,
      serviceId: normalizedSegments[0]?.serviceId || serviceId,
      serviceName: summaryServiceName,
      serviceCategory: normalizedSegments[0]?.category || serviceCategory || 'Haircuts & Styling',
      stylistId: staffDoc?._id?.toString() || normalizedSegments[0]?.stylistId || stylistId,
      stylistName: staffDoc?.name || normalizedSegments[0]?.stylistName || stylistName,
      chairNumber: normalizedSegments[0]?.chairNumber || chairNumber || staffDoc?.chairNumber || 'Station 1',
      scheduledTime: startDt,
      endTime: endDt,
      durationMinutes: dur,
      price: summaryPrice,
      services: normalizedSegments,
      status: 'confirmed',
      notes: notes ? String(notes).trim() : '',
      source: source || 'manual'
    });

    let whatsappConfirmation: any = { dispatched: false, mode: 'crm_queue' };
    try {
      const wfRes = await dispatchSalonBookingConfirmationAndReminder({
        tenantId,
        appointment,
      });
      whatsappConfirmation = {
        ...wfRes.whatsappConfirmation,
        reminderScheduled: wfRes.reminderResult.scheduled,
        reminderScheduledAt: wfRes.reminderResult.reminderScheduledAt,
        reminderSkippedReason: wfRes.reminderResult.skippedReason,
      };
    } catch (msgErr: any) {
      console.warn('[SalonRouter] Warning auto-dispatching booking message/reminder:', msgErr.message);
    }

    const { mongoTenantId: bookTenantId } = await resolveMongoTenantId(tenantId);
    if (bookTenantId && mongoose.Types.ObjectId.isValid(bookTenantId)) {
      const bookCust = await findCustomerByPhoneOrIdForSalon(bookTenantId, {
        salonClientId: resolvedClientId ? String(resolvedClientId) : undefined,
        phone: cleanPhone,
      });
      if (bookCust) {
        const bookedCtx = await buildSalonWorkflowContext({
          tenantId,
          branchId,
          appointment,
        }).catch(() => ({
          vertical: 'salon',
          appointmentId: appointment._id.toString(),
          serviceName: appointment.serviceName,
          stylistName: appointment.stylistName,
          branchId,
        }));
        void triggerWorkflowsForEvent(bookTenantId, 'appointment_booked', bookCust, bookedCtx).catch(() => {});
      }
    }

    return res.status(201).json({ success: true, appointment, whatsappConfirmation });
  } catch (err: any) {
    console.error('[SalonRouter] POST /appointments error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Shared handler for PATCH /api/salon/appointments/:id/status and PUT /api/salon/appointments/:id
 * Supports status updates (with idempotent client CRM completion + WhatsApp flow) as well as
 * sub-hour rescheduling, duration changes (10-240m), and stylist reassignment with conflict checks.
 */
async function handleUpdateSalonAppointment(req: Request, res: Response) {
  try {
    const apptUpdateCtx = await resolveSalonPersonaContext(req);
    if (apptUpdateCtx.isExplicitPersona && (apptUpdateCtx.persona === 'accountant' || apptUpdateCtx.persona === 'viewer')) {
      return res.status(403).json({
        success: false,
        code: 'ROLE_ACCESS_DENIED',
        error: 'This role cannot modify salon appointments.',
      });
    }
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      status,
      stylistName,
      stylistId,
      chairNumber,
      scheduledTime,
      durationMinutes,
      serviceId,
      serviceName,
      price,
      notes,
      allowHolidayOverride,
      completionAction,
      customMessage,
      followUpBooking
    } = req.body;

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }

    const allowedStatuses = ['pending', 'booked', 'confirmed', 'checked_in', 'in_chair', 'completed', 'cancelled', 'no_show'];
    if (status && !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid appointment status.' });
    }

    const tenantScope = await getTenantQueryValue(tenantId);
    const existingAppt = await SalonAppointment.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!existingAppt) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }

    const prevStatus = existingAppt.status;
    const updateFields: any = {};
    if (status) updateFields.status = status;
    if (stylistName) updateFields.stylistName = stylistName;
    if (stylistId) updateFields.stylistId = stylistId;
    if (chairNumber) updateFields.chairNumber = chairNumber;
    if (serviceId !== undefined) updateFields.serviceId = serviceId;
    if (serviceName !== undefined && String(serviceName).trim()) {
      updateFields.serviceName = String(serviceName).trim();
    }
    if (price !== undefined && !Number.isNaN(Number(price))) {
      updateFields.price = Number(price);
    }
    if (notes !== undefined) updateFields.notes = notes;
    if (Array.isArray(req.body?.services) && req.body.services.length > 0) {
      let cursor = new Date((scheduledTime ? new Date(scheduledTime) : new Date(existingAppt.scheduledTime)).getTime());
      const nextSegments: any[] = [];
      for (const seg of req.body.services) {
        const sDur = Math.min(240, Math.max(10, Number(seg?.durationMinutes) || 30));
        const sBuf = Math.max(0, Math.min(60, Number(seg?.bufferMinutes) || 0));
        const segStart = new Date(cursor.getTime());
        const segEnd = new Date(segStart.getTime() + sDur * 60000);
        nextSegments.push({
          serviceId: seg?.serviceId ? String(seg.serviceId) : undefined,
          serviceName: String(seg?.serviceName || 'Service').trim(),
          category: seg?.category ? String(seg.category) : existingAppt.serviceCategory,
          stylistId: seg?.stylistId ? String(seg.stylistId) : undefined,
          stylistName: String(seg?.stylistName || existingAppt.stylistName).trim(),
          chairNumber: String(seg?.chairNumber || existingAppt.chairNumber || 'Station 1').trim(),
          durationMinutes: sDur,
          bufferMinutes: sBuf,
          price: Math.max(0, Number(seg?.price) || 0),
          startTime: segStart,
          endTime: segEnd,
        });
        cursor = new Date(segEnd.getTime() + sBuf * 60000);
      }
      updateFields.services = nextSegments;
      updateFields.serviceName = nextSegments.map((s) => s.serviceName).join(' + ');
      updateFields.price = round2(nextSegments.reduce((sum, s) => sum + Number(s.price || 0), 0));
      updateFields.endTime = nextSegments[nextSegments.length - 1].endTime;
      updateFields.durationMinutes = Math.max(
        10,
        Math.round((updateFields.endTime.getTime() - (scheduledTime ? new Date(scheduledTime) : new Date(existingAppt.scheduledTime)).getTime()) / 60000)
      );
    }

    const hasTimeChange = scheduledTime !== undefined;
    const hasDurationChange = durationMinutes !== undefined;
    const nextDuration = hasDurationChange
      ? Math.min(240, Math.max(10, Number(durationMinutes) || Number(existingAppt.durationMinutes || 45)))
      : Number(existingAppt.durationMinutes || 45);
    const nextStart = hasTimeChange ? new Date(scheduledTime) : new Date(existingAppt.scheduledTime);
    if (Number.isNaN(nextStart.getTime())) {
      return res.status(400).json({ success: false, error: 'Invalid appointment date/time.' });
    }

    const nextStylist = stylistName || existingAppt.stylistName;
    const nextStylistId = stylistId || existingAppt.stylistId;
    const nextStatus = status || existingAppt.status;
    const isCancellingOrInactive = nextStatus === 'cancelled' || nextStatus === 'no_show';
    const hasServicesUpdate = Array.isArray(req.body?.services) && req.body.services.length > 0;
    const scheduleTouched =
      hasTimeChange ||
      hasDurationChange ||
      hasServicesUpdate ||
      (stylistName && stylistName !== existingAppt.stylistName) ||
      (stylistId && stylistId !== existingAppt.stylistId);

    if (scheduleTouched) {
      const nextEnd =
        hasServicesUpdate && updateFields.endTime
          ? new Date(updateFields.endTime)
          : new Date(nextStart.getTime() + nextDuration * 60000);
      const effectiveDuration =
        hasServicesUpdate && updateFields.durationMinutes
          ? updateFields.durationMinutes
          : nextDuration;
      if (!isCancellingOrInactive) {
        const dateStr = getIstComponents(nextStart).isoDate;
        if (hasTimeChange && !allowHolidayOverride) {
          const settings = await getOrCreateSalonSettings(tenantId, existingAppt.branchId || branchId);
          const closure = checkSalonDateClosure({
            holidays: settings.holidays,
            weeklyOffDays: settings.weeklyOffDays,
            holidayWorkOverrides: settings.holidayWorkOverrides,
            startDt: nextStart,
            endDt: nextEnd,
          });
          if (closure.closed) {
            return res.status(409).json({
              success: false,
              error: `${closure.error || `${dateStr} is marked closed.`} Enable holiday work override to book.`,
            });
          }
        }

        const segmentsToValidate =
          hasServicesUpdate && Array.isArray(updateFields.services)
            ? updateFields.services
            : [
                {
                  stylistId: nextStylistId,
                  stylistName: nextStylist,
                  chairNumber: chairNumber || existingAppt.chairNumber || 'Station 1',
                  startTime: nextStart,
                  endTime: nextEnd,
                },
              ];

        const hasClientOverlap = await checkSalonClientDoubleBooking({
          tenantScope,
          clientId: existingAppt.clientId ? String(existingAppt.clientId) : undefined,
          clientPhone: existingAppt.clientPhone,
          startDt: nextStart,
          endDt: nextEnd,
          excludeAppointmentId: existingAppt._id,
        });
        if (hasClientOverlap) {
          return res.status(409).json({
            success: false,
            code: 'CLIENT_DOUBLE_BOOKING',
            error: `${existingAppt.clientName || 'Client'} already has another appointment during this time slot.`
          });
        }

        const activeOtherAppts = await SalonAppointment.find({
          _id: { $ne: existingAppt._id },
          tenantId: tenantScope,
          status: { $nin: ['cancelled', 'no_show', 'completed'] },
          scheduledTime: { $lt: nextEnd },
        }).lean();

        for (const seg of segmentsToValidate) {
          const segStaff: any =
            seg.stylistId && mongoose.Types.ObjectId.isValid(String(seg.stylistId))
              ? await SalonStaff.findOne({ _id: seg.stylistId, tenantId: tenantScope }).lean()
              : await SalonStaff.findOne({ tenantId: tenantScope, name: seg.stylistName }).lean();
          const segStart = new Date(seg.startTime || nextStart);
          const segEnd = new Date(seg.endTime || nextEnd);

          for (const a of activeOtherAppts as any[]) {
            const existingSegs =
              Array.isArray(a.services) && a.services.length > 0
                ? a.services
                : [
                    {
                      stylistId: a.stylistId,
                      stylistName: a.stylistName,
                      chairNumber: a.chairNumber,
                      startTime: a.scheduledTime,
                      endTime: a.endTime || new Date(new Date(a.scheduledTime).getTime() + Number(a.durationMinutes || 45) * 60000),
                    },
                  ];
            for (const es of existingSegs) {
              const esStart = new Date(es.startTime || a.scheduledTime);
              const esEnd = new Date(es.endTime || a.endTime || esStart.getTime() + Number(es.durationMinutes || a.durationMinutes || 45) * 60000);
              if (!(esStart < segEnd && esEnd > segStart)) continue;

              const sameStylist =
                (segStaff && (String(es.stylistId || '') === String(segStaff._id) || es.stylistName === segStaff.name)) ||
                es.stylistName === seg.stylistName;
              if (sameStylist) {
                return res.status(409).json({
                  success: false,
                  code: 'SLOT_CONFLICT',
                  error: `${seg.stylistName} already has a booking during this time slot.`
                });
              }
              if (seg.chairNumber && es.chairNumber && seg.chairNumber === es.chairNumber) {
                return res.status(409).json({
                  success: false,
                  code: 'CHAIR_CONFLICT',
                  error: `${seg.chairNumber} is already occupied during this time slot.`
                });
              }
            }
          }
        }
      }

      updateFields.scheduledTime = nextStart;
      updateFields.durationMinutes = effectiveDuration;
      updateFields.endTime = nextEnd;
    }

    if ((hasServicesUpdate || serviceName !== undefined) && !req.body?.consentOverride) {
      const effUpdPolicy = await getEffectiveSalonPolicy(tenantId, existingAppt.branchId || branchId);
      if (effUpdPolicy.requireConsentForChemical) {
        const chemicalRegex = /color|keratin|botox|smoothen|rebond|bleach|chemical|perm|peel|balayage|highlight/i;
        const updSegs = Array.isArray(updateFields.services) ? updateFields.services : [];
        const hasChem =
          updSegs.some((s: any) => chemicalRegex.test(`${s?.category || ''} ${s?.serviceName || ''}`)) ||
          chemicalRegex.test(`${req.body?.serviceCategory || existingAppt.serviceCategory || ''} ${serviceName || existingAppt.serviceName || ''}`);
        if (hasChem) {
          const consentCutoff = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
          const signedConsent = await SalonFormSubmission.findOne({
            tenantId: tenantScope,
            clientPhone: existingAppt.clientPhone,
            status: 'signed',
            $or: [{ submittedAt: { $gte: consentCutoff } }, { createdAt: { $gte: consentCutoff } }],
          })
            .select('_id')
            .lean();
          if (!signedConsent) {
            return res.status(409).json({
              success: false,
              code: 'CHEMICAL_CONSENT_REQUIRED',
              error: 'A signed digital patch-test / chemical consent form is required before adding this chemical treatment.',
            });
          }
        }
      }
    }

    if (status === 'checked_in' && !existingAppt.checkedInAt) {
      updateFields.checkedInAt = new Date();
    } else if (status === 'in_chair' && !existingAppt.chairStartedAt) {
      updateFields.chairStartedAt = new Date();
    } else if (status === 'completed' && !existingAppt.completedAt) {
      updateFields.completedAt = new Date();
    }

    const normalizedAction = (completionAction || 'complete_only') as BookingCompletionAction;
    if (status === 'completed') {
      updateFields.completionAction = normalizedAction;
    }

    const shouldProcessCompletion = status === 'completed' && !existingAppt.completionProcessed;
    if (shouldProcessCompletion) {
      updateFields.completionProcessed = true;
    }

    const appointment = await SalonAppointment.findOneAndUpdate(
      { _id: req.params.id, tenantId: tenantScope },
      { $set: updateFields },
      { new: true }
    );

    const { mongoTenantId, tenantName } = await resolveMongoTenantId(tenantId);
    const salonName = tenantName || 'Tharo Salon';
    let whatsappDispatch: any = { dispatched: false, mode: 'crm_queue' };
    let followUpAppointment: any = null;

    if (appointment) {
      const cleanPhone = normalizeIndianPhone(appointment.clientPhone) || appointment.clientPhone;
      const wasStylistAssigned = Boolean(stylistName && stylistName !== existingAppt.stylistName);
      const isRescheduled = !isCancellingOrInactive && nextStatus !== 'completed' && hasTimeChange;
      const shouldSendBookingConfirmation =
        !isCancellingOrInactive &&
        nextStatus !== 'completed' &&
        !isRescheduled &&
        (wasStylistAssigned || (status === 'confirmed' && prevStatus !== 'confirmed'));

      if (isRescheduled) {
        try {
          const wfRes = await dispatchSalonRescheduledAndSyncReminder({
            tenantId,
            appointment,
            customMessage,
          });
          whatsappDispatch = {
            ...wfRes.whatsappConfirmation,
            reminderScheduled: wfRes.reminderResult.scheduled,
            reminderSkippedReason: wfRes.reminderResult.skippedReason,
          };
        } catch (err: any) {
          console.warn('[SalonRouter] Reschedule WhatsApp notice:', err.message);
        }

        if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
          const reschCust = await findCustomerByPhoneOrIdForSalon(mongoTenantId, {
            salonClientId: appointment.clientId ? String(appointment.clientId) : undefined,
            phone: cleanPhone,
          });
          if (reschCust) {
            const reschCtx = await buildSalonWorkflowContext({
              tenantId,
              branchId: appointment.branchId || branchId,
              appointment,
            }).catch(() => ({
              vertical: 'salon',
              appointmentId: appointment._id.toString(),
              serviceName: appointment.serviceName,
              stylistName: appointment.stylistName,
              branchId: appointment.branchId || branchId,
            }));
            void triggerWorkflowsForEvent(mongoTenantId, 'appointment_rescheduled', reschCust, reschCtx).catch(() => {});
          }
        }
      } else if (shouldSendBookingConfirmation) {
        try {
          const wfRes = await dispatchSalonBookingConfirmationAndReminder({
            tenantId,
            appointment,
            customMessage,
            triggerEventForSuppression:
              status === 'confirmed' && prevStatus !== 'confirmed'
                ? 'appointment_confirmed'
                : 'appointment_booked',
          });
          whatsappDispatch = {
            ...wfRes.whatsappConfirmation,
            reminderScheduled: wfRes.reminderResult.scheduled,
            reminderSkippedReason: wfRes.reminderResult.skippedReason,
          };
        } catch (err: any) {
          console.warn('[SalonRouter] Confirmation/assignment WhatsApp notice:', err.message);
        }
      }

      if (
        status === 'confirmed' &&
        prevStatus !== 'confirmed' &&
        mongoTenantId &&
        mongoose.Types.ObjectId.isValid(mongoTenantId)
      ) {
        const confCust = await findCustomerByPhoneOrIdForSalon(mongoTenantId, {
          salonClientId: appointment.clientId ? String(appointment.clientId) : undefined,
          phone: cleanPhone,
        });
        if (confCust) {
          const confCtx = await buildSalonWorkflowContext({
            tenantId,
            branchId: appointment.branchId || branchId,
            appointment,
          }).catch(() => ({
            vertical: 'salon',
            appointmentId: appointment._id.toString(),
            serviceName: appointment.serviceName,
            stylistName: appointment.stylistName,
            branchId: appointment.branchId || branchId,
          }));
          void triggerWorkflowsForEvent(mongoTenantId, 'appointment_confirmed', confCust, confCtx).catch(() => {});
        }
      }

      // Cancel scheduled reminders strictly for THIS appointment on cancelled/completed & notify client on cancellation
      if (status === 'cancelled' || status === 'completed') {
        try {
          if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
            await ScheduledMessage.updateMany(
              {
                tenantId: mongoTenantId,
                'payload.appointmentId': appointment._id.toString(),
                jobType: 'appointment_reminder',
                status: 'pending',
              },
              { $set: { status: 'cancelled' } }
            );
          }
          if (status === 'cancelled' && prevStatus !== 'cancelled') {
            whatsappDispatch = await dispatchSalonCancelledNotification({
              tenantId,
              appointment,
              customMessage,
            });
            if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
              const cancelCust = await findCustomerByPhoneOrIdForSalon(mongoTenantId, {
                salonClientId: appointment.clientId ? String(appointment.clientId) : undefined,
                phone: cleanPhone,
              });
              if (cancelCust) {
                const cancelCtx = await buildSalonWorkflowContext({
                  tenantId,
                  branchId: appointment.branchId || branchId,
                  appointment,
                }).catch(() => ({
                  vertical: 'salon',
                  appointmentId: appointment._id.toString(),
                  serviceName: appointment.serviceName,
                  stylistName: appointment.stylistName,
                  branchId: appointment.branchId || branchId,
                }));
                void triggerWorkflowsForEvent(mongoTenantId, 'appointment_cancelled', cancelCust, cancelCtx).catch(() => {});
              }
            }
          }
        } catch (err: any) {
          console.warn('[SalonRouter] Cancellation cleanup notice:', err.message);
        }
      }

      // Completion actions + client CRM sync + Service-to-Backbar Recipe auto-deduction
      if (shouldProcessCompletion) {
        try {
          await deductAppointmentBackbarConsumables({
            tenantId,
            branchId: appointment.branchId || branchId,
            appointment,
          });
        } catch (backbarErr: any) {
          console.warn('[SalonRouter] Backbar consumable auto-deduction warning:', backbarErr?.message || backbarErr);
        }
        if (!existingAppt.crmRecordedByInvoice && !existingAppt.crmRecordedByAppointment) {
          try {
            await SalonClient.findOneAndUpdate(
              {
                tenantId: tenantScope,
                $or: [
                  ...(appointment.clientId ? [{ _id: appointment.clientId }] : []),
                  { phone: { $in: [cleanPhone, appointment.clientPhone] } }
                ]
              },
              {
                $push: {
                  treatmentHistory: {
                    $each: [
                      {
                        date: new Date(),
                        serviceName: appointment.serviceName,
                        stylistName: appointment.stylistName,
                        price: appointment.price,
                        notes: appointment.notes
                      }
                    ],
                    $position: 0
                  }
                },
                $inc: {
                  totalVisits: 1,
                  totalSpent: appointment.price || 0,
                  loyaltyPoints: Math.floor((appointment.price || 0) / 100)
                },
                $set: { lastVisit: new Date() }
              }
            );
            await SalonAppointment.updateOne(
              { _id: appointment._id, tenantId: tenantScope },
              { $set: { crmRecordedByAppointment: true } }
            );
            appointment.crmRecordedByAppointment = true;
          } catch (logErr) {
            console.warn('[SalonRouter] Client history sync warning:', logErr);
          }
        }

        const createsFollowUp = ['schedule_followup', 'followup_and_review', 'complete_all_three'].includes(
          normalizedAction
        );
        if (createsFollowUp && followUpBooking?.date) {
          try {
            const followUpTimeStr = followUpBooking.time || '15:00';
            const followUpStart = new Date(`${followUpBooking.date}T${followUpTimeStr}:00+05:30`);
            const dur = Math.max(15, Number(appointment.durationMinutes || 45));
            followUpAppointment = await SalonAppointment.create({
              tenantId: appointment.tenantId,
              branchId: appointment.branchId || 'main',
              clientId: appointment.clientId,
              clientName: appointment.clientName,
              clientPhone: cleanPhone,
              serviceId: appointment.serviceId,
              serviceName: followUpBooking.serviceName || `Follow-up: ${appointment.serviceName}`,
              stylistId: followUpBooking.stylistId || appointment.stylistId,
              stylistName: followUpBooking.stylistName || appointment.stylistName,
              chairNumber: followUpBooking.chairNumber || appointment.chairNumber || 'Station 1',
              scheduledTime: followUpStart,
              endTime: new Date(followUpStart.getTime() + dur * 60000),
              durationMinutes: dur,
              price: Number(appointment.price) || 0,
              status: 'confirmed',
              notes: followUpBooking.notes || `Follow-up from ${appointment.serviceName}`
            });
            await SalonAppointment.findOneAndUpdate(
              { _id: appointment._id, tenantId: appointment.tenantId || tenantId },
              { $set: { followUpAppointmentId: followUpAppointment._id.toString() } }
            );
          } catch (fErr: any) {
            console.warn('[SalonRouter] Follow-up booking warning:', fErr.message);
          }
        }

        if (mongoTenantId && mongoose.Types.ObjectId.isValid(mongoTenantId)) {
          const compCust = await findCustomerByPhoneOrIdForSalon(mongoTenantId, {
            salonClientId: appointment.clientId ? String(appointment.clientId) : undefined,
            phone: cleanPhone,
          });
          if (compCust) {
            const compCtx = await buildSalonWorkflowContext({
              tenantId,
              branchId: appointment.branchId || branchId,
              appointment,
              followUpAppointment,
            }).catch(() => ({
              vertical: 'salon',
              appointmentId: appointment._id.toString(),
              serviceName: appointment.serviceName,
              stylistName: appointment.stylistName,
              price: Number(appointment.price || 0),
              branchId: appointment.branchId || branchId,
            }));
            void triggerWorkflowsForEvent(mongoTenantId, 'appointment_completed', compCust, compCtx).catch(() => {});
            if (followUpAppointment) {
              void triggerWorkflowsForEvent(mongoTenantId, 'followup_scheduled', compCust, compCtx).catch(() => {});
            }
          }
        }

        if (normalizedAction !== 'complete_only') {
          try {
            whatsappDispatch = await dispatchSalonCompletionWorkflow({
              tenantId,
              appointment,
              action: normalizedAction,
              customMessage,
              followUpAppointment,
            });
          } catch (msgErr: any) {
            console.warn('[SalonRouter] Completion WhatsApp notice:', msgErr.message);
          }
        }
      }
    }

    let waitlistSlotCheck: { freedSlot: any; matches: any[] } = { freedSlot: null, matches: [] };
    if (appointment && status === 'cancelled' && prevStatus !== 'cancelled') {
      try {
        waitlistSlotCheck = await findMatchingWaitlistOnSlotFreed({
          tenantId,
          branchId: appointment.branchId || extractBranchId(req),
          scheduledTime: appointment.scheduledTime,
          stylistName: appointment.stylistName,
        });
      } catch (wlCheckErr: any) {
        console.warn('[SalonRouter] Waitlist cancellation match check warning:', wlCheckErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      appointment,
      followUpAppointment,
      whatsappDispatch,
      freedSlot: waitlistSlotCheck.freedSlot,
      waitlistMatches: waitlistSlotCheck.matches,
    });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /appointments/:id/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
}

router.patch('/appointments/:id/status', handleUpdateSalonAppointment);
router.put('/appointments/:id', handleUpdateSalonAppointment);

/**
 * DELETE /api/salon/appointments/:id
 * Remove or cancel appointment.
 */
router.delete('/appointments/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }
    const deleted: any = await SalonAppointment.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Appointment not found.' });
    }

    let waitlistSlotCheck: { freedSlot: any; matches: any[] } = { freedSlot: null, matches: [] };
    if (deleted.status !== 'cancelled' && deleted.status !== 'completed') {
      try {
        waitlistSlotCheck = await findMatchingWaitlistOnSlotFreed({
          tenantId,
          branchId: deleted.branchId || extractBranchId(req),
          scheduledTime: deleted.scheduledTime,
          stylistName: deleted.stylistName,
        });
      } catch (wlCheckErr: any) {
        console.warn('[SalonRouter] Waitlist delete match check warning:', wlCheckErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Appointment removed.',
      freedSlot: waitlistSlotCheck.freedSlot,
      waitlistMatches: waitlistSlotCheck.matches,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// STAFF & COMMISSIONS ROUTES (MODULE 4)
// ─────────────────────────────────────────────────────────────────────────────

function getLocalIsoDateString(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * GET /api/salon/staff
 * Fetch all staff members for the tenant with optional role/status filter.
 */
router.get('/staff', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedStaffIfEmpty(tenantId);

    const { role, status, search, includeInactive } = req.query;
    const extra: Record<string, any> = {};
    if (includeInactive !== 'true') {
      extra.isActive = { $ne: false };
    }
    if (role && role !== 'all' && role !== 'All') {
      extra.role = role;
    }
    if (status && status !== 'all') {
      extra.status = status;
    }

    let searchOr: any[] | undefined;
    if (search && String(search).trim()) {
      const safe = escapeRegex(String(search));
      searchOr = [
        { name: { $regex: safe, $options: 'i' } },
        { phone: { $regex: safe, $options: 'i' } },
        { chairNumber: { $regex: safe, $options: 'i' } },
        { role: { $regex: safe, $options: 'i' } }
      ];
    }

    const baseFilter = await buildSalonFilter(tenantId, { branchId });
    const allStaff = await SalonStaff.find(baseFilter).lean();
    const ABBREV_FALLBACK_NAMES = new Set(['Rahul M.', 'Simran K.', 'Arjun P.', 'Meera T.', 'Priya N.', 'Ananya S.']);
    const hasFullSeedStylists = allStaff.some((s) =>
      ['Ananya Sengupta', 'Meera Thomas', 'Priya Nair', 'Rahul Verma'].includes(s.name)
    );
    if (hasFullSeedStylists) {
      const abbrevIds = allStaff.filter((s) => ABBREV_FALLBACK_NAMES.has(s.name)).map((s) => s._id);
      if (abbrevIds.length > 0) {
        const scopedTenant = await getTenantQueryValue(tenantId);
        await SalonStaff.deleteMany({ _id: { $in: abbrevIds }, tenantId: scopedTenant });
        await SalonAttendance.deleteMany({ tenantId: scopedTenant, staffName: { $in: Array.from(ABBREV_FALLBACK_NAMES) } });
      }
    }
    const seen = new Set<string>();
    for (const s of allStaff) {
      if (hasFullSeedStylists && ABBREV_FALLBACK_NAMES.has(s.name)) continue;
      if (seen.has(s.phone)) {
        await SalonStaff.deleteOne({ _id: s._id });
      } else {
        seen.add(s.phone);
      }
    }

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const staff = await SalonStaff.find(filter).sort({ name: 1 }).lean();
    return res.status(200).json({ success: true, staff });
  } catch (err: any) {
    console.error('[SalonRouter] GET /staff error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/staff
 * Create a new staff member with Indian Statutory, KYC, Shift, and Payroll fields.
 */
router.post('/staff', requireSalonAdmin, async (req: Request, res: Response) => {
  invalidateSalonBranchCache(getTenantId(req), req.body?.email);
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      employeeCode,
      name,
      phone,
      email,
      role,
      roleId,
      chairNumber,
      specialties,
      commissionRate,
      commissionRules,
      salaryBase,
      shiftHours,
      avatarColor,
      joiningDate,
      employmentType,
      weeklyOffDay,
      breakMinutesDefault,
      fatherOrSpouseName,
      dateOfBirth,
      gender,
      bloodGroup,
      maritalStatus,
      currentAddress,
      permanentAddress,
      emergencyContact,
      aadhaarNumber,
      panNumber,
      photoUrl,
      documents,
      education,
      experience,
      leaveLedger,
      bankDetails,
      salaryStructure,
    } = req.body;

    if (!name || !phone || !role) {
      return res.status(400).json({
        success: false,
        error: 'Name, phone, and role are required.'
      });
    }

    const staffCaps = await loadSalonTenantCapabilities(tenantId);
    if (staffCaps.maxRosterStaff > 0 && staffCaps.maxRosterStaff < 9000) {
      const staffScope = await getTenantQueryValue(tenantId);
      const activeStaffCount = await SalonStaff.countDocuments({
        tenantId: staffScope,
        isActive: { $ne: false },
      });
      if (activeStaffCount >= staffCaps.maxRosterStaff) {
        return res.status(403).json({
          success: false,
          code: 'STAFF_ROSTER_LIMIT_REACHED',
          currentTier: staffCaps.id,
          requiredTier: staffCaps.id === 'basic' ? 'pro' : 'ultra',
          maxRosterStaff: staffCaps.maxRosterStaff,
          existingCount: activeStaffCount,
          error: `Your ${staffCaps.label} plan allows up to ${staffCaps.maxRosterStaff} active staff members. Upgrade to add more.`,
        });
      }
    }

    const numericSalaryBase = salaryBase !== undefined ? Number(salaryBase) : 22000;
    const empType = (employmentType as 'Full-Time' | 'Part-Time' | 'Consultant') || 'Full-Time';
    const normalizedSalStruct = buildNormalizedSalaryStructure(
      numericSalaryBase,
      salaryStructure,
      empType
    );

    const parsedCommissionRate =
      commissionRate === null || commissionRate === undefined || commissionRate === ''
        ? null
        : Number.isFinite(Number(commissionRate))
          ? Math.min(100, Math.max(0, Number(commissionRate)))
          : null;
    const sanitizedRules = sanitizeStaffCommissionRules(commissionRules);

    const newStaff = await SalonStaff.create({
      tenantId,
      branchId,
      employeeCode: employeeCode ? String(employeeCode).trim() : generateSalonCode('EMP-SLN'),
      name: String(name).trim(),
      phone: normalizeIndianPhone(String(phone)) || String(phone).trim(),
      email,
      role,
      ...(roleId ? { roleId: String(roleId).trim() } : {}),
      chairNumber: chairNumber || 'Station 1',
      specialties: Array.isArray(specialties) ? specialties : [],
      commissionRate: parsedCommissionRate,
      commissionRules: sanitizedRules,
      salaryBase: numericSalaryBase,
      shiftHours: shiftHours || { start: '09:30', end: '19:30' },
      avatarColor: avatarColor || 'teal',
      joiningDate: joiningDate || getIstDateKey(),
      hireDate: joiningDate ? getIstDayBounds(String(joiningDate).slice(0, 10)).start : new Date(),
      employmentType: empType,
      weeklyOffDay: weeklyOffDay || 'Wednesday',
      breakMinutesDefault: breakMinutesDefault !== undefined ? Number(breakMinutesDefault) : 60,
      fatherOrSpouseName,
      dateOfBirth,
      gender: gender || 'Female',
      bloodGroup,
      maritalStatus: maritalStatus || 'Single',
      currentAddress,
      permanentAddress,
      emergencyContact,
      aadhaarNumber,
      panNumber: panNumber ? String(panNumber).trim().toUpperCase() : undefined,
      photoUrl: photoUrl || documents?.profilePhoto?.dataUrl,
      documents,
      education,
      experience,
      leaveLedger: leaveLedger || {
        earnedTotal: 15,
        earnedUsed: 0,
        sickTotal: 12,
        sickUsed: 0,
        casualTotal: 12,
        casualUsed: 0,
        lopDays: 0,
      },
      bankDetails,
      salaryStructure: normalizedSalStruct,
      status: 'available',
      isActive: true
    });

    return res.status(201).json({ success: true, staff: newStaff });
  } catch (err: any) {
    console.error('[SalonRouter] POST /staff error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/staff/status
 * Update a stylist's live floor status ('available' | 'in_chair' | 'break' | 'off_duty') from Schedule or Staff views.
 */
router.patch('/staff/status', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { staffId, name, stylistName, status } = req.body;
    const allowedStatuses = ['available', 'in_chair', 'break', 'off_duty'];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, error: 'Valid status (available | in_chair | break | off_duty) is required.' });
    }

    let updated = null;

    if (staffId && mongoose.Types.ObjectId.isValid(staffId)) {
      updated = await SalonStaff.findOneAndUpdate(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: staffId } }),
        { $set: { status } },
        { new: true }
      );
    }

    const targetName = (name || stylistName || '').trim();
    if (!updated && targetName) {
      updated = await SalonStaff.findOneAndUpdate(
        await buildSalonFilter(tenantId, { branchId, extra: { name: targetName } }),
        { $set: { status } },
        { new: true }
      );
    }

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }

    return res.status(200).json({ success: true, staff: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /staff/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/staff/:id
 * Update an existing staff member including statutory, KYC, education, shift & payroll structure.
 */
router.put('/staff/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  invalidateSalonBranchCache(getTenantId(req), req.body?.email);
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const staffFilter = await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } });
    const existingStaff = await SalonStaff.findOne(staffFilter).lean() as any;
    if (!existingStaff) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }

    const updateData = pickAllowedFields(req.body, [
      'employeeCode',
      'name',
      'phone',
      'email',
      'role',
      'roleId',
      'chairNumber',
      'specialties',
      'commissionRate',
      'commissionRules',
      'salaryBase',
      'shiftHours',
      'avatarColor',
      'status',
      'isActive',
      'branchId',
      'joiningDate',
      'employmentType',
      'weeklyOffDay',
      'breakMinutesDefault',
      'fatherOrSpouseName',
      'dateOfBirth',
      'gender',
      'bloodGroup',
      'maritalStatus',
      'currentAddress',
      'permanentAddress',
      'emergencyContact',
      'aadhaarNumber',
      'panNumber',
      'photoUrl',
      'documents',
      'education',
      'experience',
      'leaveLedger',
      'bankDetails',
      'salaryStructure',
    ]);

    if (updateData.joiningDate) {
      updateData.hireDate = getIstDayBounds(String(updateData.joiningDate).slice(0, 10)).start;
    }
    if (req.body.commissionRate !== undefined) {
      const rawRate = req.body.commissionRate;
      updateData.commissionRate =
        rawRate === null || rawRate === ''
          ? null
          : Number.isFinite(Number(rawRate))
            ? Math.min(100, Math.max(0, Number(rawRate)))
            : null;
    }
    if (req.body.commissionRules !== undefined) {
      updateData.commissionRules = sanitizeStaffCommissionRules(req.body.commissionRules);
    }
    if (updateData.panNumber) {
      updateData.panNumber = String(updateData.panNumber).trim().toUpperCase();
    }
    if (!updateData.photoUrl && updateData.documents?.profilePhoto?.dataUrl) {
      updateData.photoUrl = updateData.documents.profilePhoto.dataUrl;
    }
    if (updateData.salaryBase !== undefined || updateData.salaryStructure !== undefined) {
      const nextBase = updateData.salaryBase !== undefined ? Number(updateData.salaryBase) : Number(existingStaff.salaryBase || 22000);
      const nextType = (updateData.employmentType || existingStaff.employmentType || 'Full-Time') as 'Full-Time' | 'Part-Time' | 'Consultant';
      updateData.salaryStructure = buildNormalizedSalaryStructure(
        nextBase,
        updateData.salaryStructure || existingStaff.salaryStructure,
        nextType
      );
    }

    const updated = await SalonStaff.findOneAndUpdate(
      staffFilter,
      { $set: updateData },
      { new: true }
    );

    if (updated && (updateData.isActive === false || String(req.body?.status || '').toLowerCase() === 'suspended')) {
      await revokeSalonStaffUserAccess(tenantId, updated).catch(() => {});
    }

    return res.status(200).json({ success: true, staff: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /staff/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/staff/:id
 * Deactivate a staff member.
 */
router.delete('/staff/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  invalidateSalonBranchCache(getTenantId(req));
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }
    const updated = await SalonStaff.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: { isActive: false, status: 'off_duty' } },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }

    await revokeSalonStaffUserAccess(tenantId, updated).catch(() => {});

    return res.status(200).json({ success: true, message: 'Staff member deactivated.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /staff/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/payroll
 * Persisted monthly payroll reconciliation (Attendance LOP/OT + Service/Retail Commissions + Indian Statutory Deductions).
 */
router.get('/payroll', requireSalonManagerOrAccountant, async (req: Request, res: Response) => {
  try {
    const personaCtx = await resolveSalonPersonaContext(req);
    if (personaCtx.isExplicitPersona && (personaCtx.persona === 'stylist' || personaCtx.persona === 'receptionist')) {
      return res.status(403).json({
        success: false,
        code: 'ROLE_ACCESS_DENIED',
        error: 'Payroll ledger is restricted to Owners, Managers, and Accountants.',
      });
    }
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedStaffIfEmpty(tenantId);
    const rawMonth = req.query.month ? String(req.query.month).trim() : '';
    const month = rawMonth || getIstMonthKey();
    const search = req.query.search ? String(req.query.search) : '';
    const staffId = req.query.staffId ? String(req.query.staffId).trim() : '';

    const data =
      month.toLowerCase() === 'all'
        ? await getAllMonthsSalonPayroll({
            tenantId,
            branchId,
            search,
            staffId,
          })
        : await reconcileSalonPayrollForMonth({
            tenantId,
            branchId,
            month,
            search,
            staffId,
          });

    return res.status(200).json({
      success: true,
      month: data.month,
      summary: data.summary,
      records: data.records,
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /payroll error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/payroll/approve-all
 * Batch approves all draft payroll slips for a selected month (or all months) & branch.
 */
router.post(
  '/payroll/approve-all',
  requireSalonAdmin,
  requireSalonPlanFeature('statutoryPayrollAndSlabs', 'Payroll approvals and statutory deductions require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const rawMonth = (req.body?.month as string) || (req.query.month as string) || '';
    const month = rawMonth.trim() || getIstMonthKey();
    const staffId = req.body?.staffId ? String(req.body.staffId).trim() : '';
    const extra: Record<string, any> = { status: 'draft' };
    if (month.toLowerCase() !== 'all') extra.month = month;
    if (staffId) extra.staffId = staffId;

    const filter = await buildSalonFilter(tenantId, {
      branchId,
      extra,
    });
    const result = await SalonPayroll.updateMany(filter, { $set: { status: 'approved' } });
    return res.status(200).json({
      success: true,
      modifiedCount: result.modifiedCount ?? 0,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /payroll/approve-all error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

function applyPayrollAdjustmentsAndTotals(
  doc: any,
  body: Record<string, any>
) {
  let cleanNotes = String(body.notes !== undefined ? body.notes : doc.notes || '')
    .replace(/\[(ot_override|tds_override)\]\s*/g, '')
    .trim();
  const hasOtOverride =
    body.overtimePay !== undefined && Number(body.overtimePay) !== Number(doc.overtimePay)
      ? true
      : String(doc.notes || '').includes('[ot_override]');
  const hasTdsOverride =
    body.tdsRate !== undefined && Number(body.tdsRate) !== Number(doc.tdsRate)
      ? true
      : String(doc.notes || '').includes('[tds_override]');

  if (body.bonus !== undefined) doc.bonus = Math.max(0, Number(body.bonus));
  if (body.advanceDeduction !== undefined) doc.advanceDeduction = Math.max(0, Number(body.advanceDeduction));
  if (body.tdsRate !== undefined) doc.tdsRate = Math.max(0, Math.min(30, Number(body.tdsRate)));
  if (body.overtimePay !== undefined) doc.overtimePay = Math.max(0, Number(body.overtimePay));
  if (body.paymentMode) doc.paymentMode = body.paymentMode;
  if (body.status && ['draft', 'approved'].includes(body.status)) {
    doc.status = body.status;
  }

  const prefixes: string[] = [];
  if (hasOtOverride) prefixes.push('[ot_override]');
  if (hasTdsOverride) prefixes.push('[tds_override]');
  if (body.notes !== undefined || prefixes.length > 0) {
    doc.notes = [...prefixes, cleanNotes].filter(Boolean).join(' ').trim();
  }

  const totals = recalculateSinglePayrollTotals({
    salaryBase: doc.salaryBase,
    overtimePay: doc.overtimePay,
    bonus: doc.bonus,
    serviceCommissionEarned: doc.serviceCommissionEarned,
    productCommissionEarned: doc.productCommissionEarned,
    professionalTax: doc.professionalTax,
    epfEmployee: doc.epfEmployee,
    esicEmployee: doc.esicEmployee,
    tdsRate: doc.tdsRate,
    lopDeduction: doc.lopDeduction,
    advanceDeduction: doc.advanceDeduction,
  });

  doc.grossEarnings = totals.grossEarnings;
  doc.tdsAmount = totals.tdsAmount;
  doc.totalDeductions = totals.totalDeductions;
  doc.netPayable = totals.netPayable;
}

/**
 * PUT /api/salon/payroll/:id
 * Adjust bonus, advance deduction, overtime pay, TDS rate, payment mode or status before settlement.
 */
router.put(
  '/payroll/:id',
  requireSalonAdmin,
  requireSalonPlanFeature('statutoryPayrollAndSlabs', 'Payroll adjustments require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Payroll record not found.' });
    }
    const doc = await SalonPayroll.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Payroll record not found.' });
    }
    if (doc.status === 'paid' && req.body.status !== 'approved' && req.body.status !== 'draft') {
      return res.status(400).json({
        success: false,
        error: 'Settled payslip is locked. Reopen to Approved first if adjustments are required.',
      });
    }

    const wasPaid = doc.status === 'paid';
    const nextStatus = req.body?.status;
    applyPayrollAdjustmentsAndTotals(doc, req.body || {});
    if (wasPaid && (nextStatus === 'approved' || nextStatus === 'draft')) {
      if (doc.linkedExpenseId && mongoose.Types.ObjectId.isValid(String(doc.linkedExpenseId))) {
        const expTenantScope = await getTenantQueryValue(tenantId);
        await SalonExpense.findOneAndUpdate(
          { _id: doc.linkedExpenseId, tenantId: expTenantScope },
          {
            $set: {
              status: 'cancelled',
              amount: 0,
              notes: `Voided automatically when payroll slip ${doc.month} for ${doc.staffName} was reopened to ${nextStatus}.`,
            },
          }
        ).catch(() => {});
      }
      doc.linkedExpenseId = '';
    }
    await doc.save();
    invalidateSalonReportCache(tenantId);

    return res.status(200).json({ success: true, record: doc });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /payroll/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/payroll/:id/pay
 * Disburse a payslip with optional inline adjustments, UTR/Ref, and atomic linked SalonExpense sync.
 */
router.post(
  '/payroll/:id/pay',
  requireSalonAdmin,
  requireSalonPlanFeature('statutoryPayrollAndSlabs', 'Payroll payouts require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Payroll record not found.' });
    }
    const doc = await SalonPayroll.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Payroll record not found.' });
    }

    // Apply pending adjustments atomically if sent alongside disbursement (before marking paid)
    if (doc.status !== 'paid' && req.body) {
      const hasInlineAdjustments =
        req.body.bonus !== undefined ||
        req.body.advanceDeduction !== undefined ||
        req.body.overtimePay !== undefined ||
        req.body.tdsRate !== undefined;
      if (hasInlineAdjustments) {
        applyPayrollAdjustmentsAndTotals(doc, req.body);
      }
    }

    const paymentMode = (req.body?.paymentMode || doc.paymentMode || 'NEFT/IMPS') as
      | 'NEFT/IMPS'
      | 'UPI'
      | 'Cash'
      | 'Cheque';
    const transactionRef = req.body?.transactionRef ? String(req.body.transactionRef).trim() : undefined;
    const rawPaidAt = req.body?.paidAt ? new Date(req.body.paidAt) : new Date();
    const paidAt = Number.isNaN(rawPaidAt.getTime()) ? new Date() : rawPaidAt;
    const notes = doc.notes || (req.body?.notes !== undefined ? String(req.body.notes).trim() : undefined);

    const settled = await settleSalonPayrollPayout({
      payrollDoc: doc,
      tenantId,
      paymentMode,
      transactionRef,
      paidAt,
      notes,
    });

    return res.status(200).json({
      success: true,
      record: settled.payroll,
      expense: settled.expense,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /payroll/:id/pay error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/staff/commissions
 * Backwards-compatible commission summary backed by reconcileSalonPayrollForMonth.
 */
router.get('/staff/my-commissions', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedStaffIfEmpty(tenantId);
    const personaCtx = await resolveSalonPersonaContext(req);
    if (personaCtx.isExplicitPersona && (personaCtx.persona === 'receptionist' || personaCtx.persona === 'viewer')) {
      return res.status(403).json({
        success: false,
        code: 'ROLE_ACCESS_DENIED',
        error: 'Staff commission statements are not accessible for this role.',
      });
    }
    const month = (req.query.month as string) || getIstMonthKey();
    const data = await reconcileSalonPayrollForMonth({
      tenantId,
      branchId,
      month,
      staffId: personaCtx.salonStaffId || undefined,
    });
    const ownRecords = personaCtx.salonStaffId
      ? data.records.filter((r) => String(r.staffId) === String(personaCtx.salonStaffId))
      : personaCtx.salonStaffName
      ? data.records.filter((r) => String(r.staffName).toLowerCase() === String(personaCtx.salonStaffName).toLowerCase())
      : [];
    return res.status(200).json({
      success: true,
      month: data.month,
      records: ownRecords.map((r) => ({
        staffId: r.staffId,
        staffName: r.staffName,
        role: r.role,
        serviceCount: r.serviceCount,
        productCount: r.productCount,
        serviceCommissionEarned: r.serviceCommissionEarned,
        productCommissionEarned: r.productCommissionEarned,
        totalCommissionEarned: round2(r.serviceCommissionEarned + r.productCommissionEarned),
        attributedItems: r.attributedItems || [],
        status: r.status,
      })),
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /staff/my-commissions error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/staff/commissions', requireSalonManagerOrAccountant, async (req: Request, res: Response) => {
  try {
    const personaCtx = await resolveSalonPersonaContext(req);
    if (personaCtx.isExplicitPersona && (personaCtx.persona === 'stylist' || personaCtx.persona === 'receptionist')) {
      return res.status(403).json({
        success: false,
        code: 'ROLE_ACCESS_DENIED',
        error: 'Team commission summaries are restricted to Owners, Managers, and Accountants. Use /api/salon/staff/my-commissions for your own commissions.',
      });
    }
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedStaffIfEmpty(tenantId);
    const month = (req.query.month as string) || getIstMonthKey();
    const search = req.query.search ? String(req.query.search) : '';

    const data = await reconcileSalonPayrollForMonth({
      tenantId,
      branchId,
      month,
      search,
    });

    const report = {
      month: data.month,
      totalGrossRevenue: data.summary.totalGrossSales,
      totalCommissionsPayable: data.summary.totalCommissionsPayable,
      totalSalariesBase: data.summary.totalFixedBase,
      totalPayoutPool: data.summary.totalNetPayoutPool,
      items: data.records.map((r) => ({
        staffId: r.staffId,
        staffName: r.staffName,
        role: r.role,
        chairNumber: r.chairNumber,
        commissionRate: r.serviceCommissionRate,
        salaryBase: r.salaryBase,
        totalServices: r.serviceCount + r.productCount,
        totalRevenue: r.serviceRevenue + r.productRevenue,
        commissionEarned: r.serviceCommissionEarned + r.productCommissionEarned,
        totalPayout: r.netPayable,
        status: r.status === 'paid' ? 'paid' : 'calculated',
      })),
    };

    return res.status(200).json({ success: true, report });
  } catch (err: any) {
    console.error('[SalonRouter] GET /staff/commissions error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ATTENDANCE & SHIFTS ROUTES (MODULE 4)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/attendance
 * Get daily attendance roster for a specific date (defaults to today).
 */
router.get('/attendance', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedStaffIfEmpty(tenantId);

    const todayStr = getLocalIsoDateString();
    const dateStr = typeof req.query.date === 'string' && req.query.date.trim() ? req.query.date.trim() : todayStr;
    const startDate = typeof req.query.startDate === 'string' ? req.query.startDate.trim() : '';
    const endDate = typeof req.query.endDate === 'string' ? req.query.endDate.trim() : '';
    const includeAll = req.query.includeAll === 'true' || req.query.mode === 'all';

    if (await isDemoTenantId(tenantId)) {
      const scopedTenant = await getTenantQueryValue(tenantId);
      const ABBREV_FALLBACK_NAMES = ['Rahul M.', 'Simran K.', 'Arjun P.', 'Meera T.', 'Priya N.', 'Ananya S.'];
      const fullStylistCount = await SalonStaff.countDocuments({
        tenantId: scopedTenant,
        name: { $in: ['Ananya Sengupta', 'Meera Thomas', 'Priya Nair', 'Rahul Verma'] }
      });
      if (fullStylistCount > 0) {
        await SalonStaff.deleteMany({ tenantId: scopedTenant, name: { $in: ABBREV_FALLBACK_NAMES } });
        await SalonAttendance.deleteMany({ tenantId: scopedTenant, staffName: { $in: ABBREV_FALLBACK_NAMES } });
      }
      await seedAttendanceIfEmpty(tenantId, todayStr);
      if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr) && dateStr !== todayStr) {
        await seedAttendanceIfEmpty(tenantId, dateStr);
      }
    }

    let searchOr: any[] | undefined;
    if (req.query.search && String(req.query.search).trim()) {
      const safe = escapeRegex(String(req.query.search));
      searchOr = [
        { staffName: { $regex: safe, $options: 'i' } },
        { staffRole: { $regex: safe, $options: 'i' } }
      ];
    }

    const extra: Record<string, any> = {};
    if (!includeAll) {
      if (startDate || endDate) {
        extra.date = {};
        if (startDate) extra.date.$gte = startDate;
        if (endDate) extra.date.$lte = endDate;
      } else {
        extra.date = dateStr;
      }
    }

    const attendanceFilter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const attPersonaCtx = await resolveSalonPersonaContext(req);
    if (attPersonaCtx.isExplicitPersona && attPersonaCtx.persona === 'stylist') {
      const attOr: any[] = [];
      if (attPersonaCtx.salonStaffId) attOr.push({ staffId: attPersonaCtx.salonStaffId });
      if (attPersonaCtx.salonStaffName) {
        attOr.push({ staffName: { $regex: `^${escapeRegex(attPersonaCtx.salonStaffName)}$`, $options: 'i' } });
      }
      if (attOr.length === 0) {
        return res.status(200).json({ success: true, date: dateStr, records: [] });
      }
      (attendanceFilter as any).$and = [...((attendanceFilter as any).$and || []), { $or: attOr }];
    }
    const rawRecords = await SalonAttendance.find(attendanceFilter).sort({ date: -1, updatedAt: -1, staffName: 1 });
    const seenAttendanceKeys = new Set<string>();
    const duplicateAttendanceIds: any[] = [];
    const records: any[] = [];
    for (const rec of rawRecords) {
      const key = `${rec.date}::${String(rec.staffName || '').trim().toLowerCase()}`;
      if (seenAttendanceKeys.has(key)) {
        duplicateAttendanceIds.push(rec._id);
      } else {
        seenAttendanceKeys.add(key);
        records.push(rec);
      }
    }
    if (duplicateAttendanceIds.length > 0) {
      const scopedTenant = await getTenantQueryValue(tenantId);
      await SalonAttendance.deleteMany({ _id: { $in: duplicateAttendanceIds }, tenantId: scopedTenant });
    }
    records.sort((a, b) => b.date.localeCompare(a.date) || String(a.staffName || '').localeCompare(String(b.staffName || '')));
    const summary = {
      present: records.filter((r: any) => r.status === 'Present').length,
      late: records.filter((r: any) => r.status === 'Late').length,
      halfDay: records.filter((r: any) => r.status === 'Half_Day').length,
      onLeave: records.filter((r: any) => r.status === 'On_Leave').length,
      weeklyOff: records.filter((r: any) => r.status === 'Weekly_Off').length,
      absent: records.filter((r: any) => r.status === 'Absent').length,
      total: records.length,
      totalWorkingHours:
        Math.round(
          records.reduce((acc: number, r: any) => acc + (Number(r.workingHours) || 0), 0) * 10
        ) / 10,
      totalOvertimeHours:
        Math.round(
          records.reduce((acc: number, r: any) => acc + (Number(r.overtimeHours) || 0), 0) * 10
        ) / 10,
    };
    return res.status(200).json({ success: true, date: dateStr, summary, records });
  } catch (err: any) {
    console.error('[SalonRouter] GET /attendance error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

function parseDateAndTimeToDate(targetDate: string, rawVal?: string | Date | null): Date | undefined {
  if (!rawVal) return undefined;
  if (rawVal instanceof Date) return Number.isNaN(rawVal.getTime()) ? undefined : rawVal;
  const s = String(rawVal).trim();
  if (!s) return undefined;
  if (/^\d{1,2}:\d{2}$/.test(s)) {
    const [hh, mm] = s.split(':').map(Number);
    const [y, m, d] = targetDate.split('-').map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d, hh, mm, 0, 0);
    }
  }
  const dt = new Date(s);
  return Number.isNaN(dt.getTime()) ? undefined : dt;
}

/**
 * POST /api/salon/attendance/clock-in
 * Clock in a staff member, auto-detecting Late vs Present against assigned shift start + 15m grace.
 */
router.post('/attendance/clock-in', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { staffId, staffName, date: customDate, checkInTime: customCheckIn } = req.body;
    const dateStr = customDate || getLocalIsoDateString();
    const tenantScope = await getTenantQueryValue(tenantId);
    const isDemo = await isDemoTenantId(tenantId);

    let staff: any = staffId && mongoose.Types.ObjectId.isValid(staffId)
      ? await SalonStaff.findOne({ _id: staffId, tenantId: tenantScope })
      : null;
    if (!staff && staffName) {
      staff = await SalonStaff.findOne({ name: String(staffName).trim(), tenantId: tenantScope });
    }
    if (!staff) {
      return res.status(404).json({ success: false, error: 'Staff member not found.' });
    }

    const effectiveStaffId = String(staff._id);
    const now = parseDateAndTimeToDate(dateStr, customCheckIn) || new Date();
    const shiftStart = staff.shiftHours?.start || '09:30';
    const shiftEnd = staff.shiftHours?.end || '19:30';
    const breakMinutes = Number(staff.breakMinutesDefault ?? 60);
    const scheduledHours = computeShiftHoursDuration(shiftStart, shiftEnd, breakMinutes);
    const autoStatus = evaluateClockInPunctuality(now, shiftStart, 15);
    const initialWorkedHours = autoStatus === 'Late' ? Math.min(scheduledHours, 8.2) : scheduledHours;
    const initialOvertimeHours = Math.max(0, Math.round((initialWorkedHours - 9) * 10) / 10);

    const record = await SalonAttendance.findOneAndUpdate(
      { tenantId: staff.tenantId, staffId: effectiveStaffId, date: dateStr },
      {
        $set: {
          branchId: staff.branchId || branchId,
          staffName: staff.name,
          staffRole: staff.role,
          shiftStart,
          shiftEnd,
          breakMinutes,
          scheduledHours,
          checkInTime: now,
          status: autoStatus,
          leaveType: '',
          workingHours: initialWorkedHours,
          overtimeHours: initialOvertimeHours,
          notes: autoStatus === 'Late' ? `Checked in past ${shiftStart} shift start` : 'Clocked in on shift roster',
        },
        $unset: {
          checkOutTime: 1,
        },
      },
      { upsert: true, new: true }
    );

    const todayIso = getLocalIsoDateString();
    if (dateStr === todayIso) {
      await SalonStaff.updateOne({ _id: staff._id, tenantId: staff.tenantId || tenantId }, { status: 'available' });
    }
    await reconcileStaffLeaveLedger({ tenantId: staff.tenantId || tenantId, staffId: effectiveStaffId, year: dateStr.slice(0, 4) });

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    console.error('[SalonRouter] POST /attendance/clock-in error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/attendance/clock-out
 * Clock out a staff member, computing net workingHours minus breakMinutes and >9h overtimeHours.
 */
router.post('/attendance/clock-out', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { staffId, staffName, date: customDate, checkOutTime: customCheckOut } = req.body;
    const dateStr = customDate || getLocalIsoDateString();
    const tenantScope = await getTenantQueryValue(tenantId);
    const isDemo = await isDemoTenantId(tenantId);

    let staff: any = staffId && mongoose.Types.ObjectId.isValid(staffId)
      ? await SalonStaff.findOne({ _id: staffId, tenantId: tenantScope })
      : null;
    if (!staff && staffName) {
      staff = await SalonStaff.findOne({ name: String(staffName).trim(), tenantId: tenantScope });
    }

    const effectiveStaffId = staff ? String(staff._id) : String(staffId || '');
    let existing = effectiveStaffId
      ? await SalonAttendance.findOne({ tenantId: tenantScope, staffId: effectiveStaffId, date: dateStr })
      : null;
    if (!existing && staffName) {
      existing = await SalonAttendance.findOne({ tenantId: tenantScope, staffName: String(staffName).trim(), date: dateStr });
      if (!existing && isDemo) {
        existing = await SalonAttendance.findOne({ tenantId: tenantScope, staffName: String(staffName).trim(), date: dateStr });
      }
    }

    const checkOut = parseDateAndTimeToDate(dateStr, customCheckOut) || new Date();
    const breakMinutes = Number(existing?.breakMinutes ?? staff?.breakMinutesDefault ?? 60);
    const shiftStart = existing?.shiftStart || staff?.shiftHours?.start || '09:30';
    const shiftEnd = existing?.shiftEnd || staff?.shiftHours?.end || '19:30';
    const scheduledHours = computeShiftHoursDuration(shiftStart, shiftEnd, breakMinutes);
    const defaultCheckIn = new Date(checkOut.getTime() - scheduledHours * 60 * 60 * 1000);
    const effectiveCheckIn = existing?.checkInTime || defaultCheckIn;
    const nextStatus =
      existing?.status && !['Absent', 'On_Leave', 'Weekly_Off'].includes(existing.status)
        ? existing.status
        : 'Present';

    const { workingHours, overtimeHours } = computeWorkedAndOvertimeHours({
      checkInTime: effectiveCheckIn,
      checkOutTime: checkOut,
      breakMinutes,
      status: nextStatus,
      scheduledHours,
    });

    const record = await SalonAttendance.findOneAndUpdate(
      existing
        ? { _id: existing._id, tenantId: existing.tenantId || tenantId }
        : { tenantId: staff?.tenantId || tenantId, staffId: effectiveStaffId, date: dateStr },
      {
        $set: {
          branchId: existing?.branchId || staff?.branchId || branchId,
          staffName: existing?.staffName || staff?.name || String(staffName || 'Stylist'),
          staffRole: existing?.staffRole || staff?.role || 'Stylist',
          shiftStart,
          shiftEnd,
          breakMinutes,
          scheduledHours,
          status: nextStatus,
          leaveType: '',
          checkInTime: effectiveCheckIn,
          checkOutTime: checkOut,
          workingHours,
          overtimeHours,
        },
      },
      { upsert: true, new: true }
    );

    const todayIso = getLocalIsoDateString();
    if (staff && dateStr === todayIso) {
      await SalonStaff.updateOne({ _id: staff._id, tenantId: staff.tenantId || tenantId }, { status: 'off_duty' });
    }
    if (effectiveStaffId) {
      await reconcileStaffLeaveLedger({ tenantId: staff?.tenantId || tenantId, staffId: effectiveStaffId, year: dateStr.slice(0, 4) });
    }

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    console.error('[SalonRouter] POST /attendance/clock-out error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/attendance/:id
 * Full Timecard, Leave Type & Shift Compliance update (syncs floor status + Leave Ledger).
 */
router.put('/attendance/:id', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      status,
      leaveType,
      notes,
      workingHours: workingHoursOverride,
      breakMinutes: breakMinsInput,
      checkInTime: checkInInput,
      checkOutTime: checkOutInput,
      staffId,
      staffName,
      date,
    } = req.body;
    const tenantScope = await getTenantQueryValue(tenantId);
    const isDemo = await isDemoTenantId(tenantId);
    const targetDate = typeof date === 'string' && date.trim() ? date.trim() : getLocalIsoDateString();

    let existing = mongoose.Types.ObjectId.isValid(req.params.id)
      ? await SalonAttendance.findOne(
          await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
        )
      : null;

    let matchedStaff: any = null;
    if (staffId && mongoose.Types.ObjectId.isValid(staffId)) {
      matchedStaff = await SalonStaff.findOne({ _id: staffId, tenantId: tenantScope });
    }
    if (!matchedStaff && existing?.staffId && mongoose.Types.ObjectId.isValid(existing.staffId)) {
      matchedStaff = await SalonStaff.findOne({ _id: existing.staffId, tenantId: tenantScope });
    }
    if (!matchedStaff && (staffName || existing?.staffName)) {
      matchedStaff = await SalonStaff.findOne({
        name: String(staffName || existing?.staffName).trim(),
        tenantId: tenantScope,
      });
    }

    if (!existing && (staffId || staffName)) {
      if (staffId) {
        existing = await SalonAttendance.findOne({ tenantId: tenantScope, staffId: String(staffId), date: targetDate });
      }
      if (!existing && staffName) {
        existing = await SalonAttendance.findOne({ tenantId: tenantScope, staffName: String(staffName).trim(), date: targetDate });
      }
      if (!existing && isDemo && staffName) {
        existing = await SalonAttendance.findOne({ tenantId: tenantScope, staffName: String(staffName).trim(), date: targetDate });
      }
      if (!existing && matchedStaff) {
        existing = await SalonAttendance.create({
          tenantId: matchedStaff.tenantId || tenantId,
          branchId: matchedStaff.branchId || branchId,
          staffId: String(matchedStaff._id),
          staffName: matchedStaff.name,
          staffRole: matchedStaff.role,
          shiftStart: matchedStaff.shiftHours?.start || '09:30',
          shiftEnd: matchedStaff.shiftHours?.end || '19:30',
          breakMinutes: matchedStaff.breakMinutesDefault ?? 60,
          date: targetDate,
          status: status || 'Present',
          leaveType: status === 'On_Leave' ? (leaveType || 'CL') : '',
          workingHours: 0,
        });
      }
    }

    if (!existing) {
      return res.status(404).json({ success: false, error: 'Attendance record not found.' });
    }

    const nextStatus = status || existing.status;
    const statusChanged = Boolean(status && status !== existing.status);
    const isOffStatus =
      nextStatus === 'Absent' || nextStatus === 'On_Leave' || nextStatus === 'Weekly_Off';
    const nextBreakMinutes =
      breakMinsInput !== undefined
        ? Math.max(0, Number(breakMinsInput))
        : Number(existing.breakMinutes ?? matchedStaff?.breakMinutesDefault ?? 60);
    const shiftStart = existing.shiftStart || matchedStaff?.shiftHours?.start || '09:30';
    const shiftEnd = existing.shiftEnd || matchedStaff?.shiftHours?.end || '19:30';
    const scheduledHours = computeShiftHoursDuration(shiftStart, shiftEnd, nextBreakMinutes);

    const parsedCheckIn =
      checkInInput !== undefined
        ? parseDateAndTimeToDate(existing.date || targetDate, checkInInput)
        : existing.checkInTime;
    const parsedCheckOut =
      checkOutInput !== undefined
        ? parseDateAndTimeToDate(existing.date || targetDate, checkOutInput)
        : existing.checkOutTime;

    const { workingHours, overtimeHours } = computeWorkedAndOvertimeHours({
      checkInTime: isOffStatus ? null : parsedCheckIn,
      checkOutTime: isOffStatus ? null : parsedCheckOut,
      breakMinutes: nextBreakMinutes,
      status: nextStatus,
      workingHoursOverride:
        isOffStatus
          ? 0
          : workingHoursOverride !== undefined
            ? Number(workingHoursOverride)
            : checkInInput !== undefined || checkOutInput !== undefined || statusChanged
              ? undefined
              : existing.workingHours || scheduledHours,
      scheduledHours,
    });

    const setFields: Record<string, any> = {
      status: nextStatus,
      leaveType: nextStatus === 'On_Leave' ? (leaveType || existing.leaveType || 'CL') : '',
      breakMinutes: nextBreakMinutes,
      shiftStart,
      shiftEnd,
      scheduledHours,
      workingHours,
      overtimeHours,
    };
    const unsetFields: Record<string, any> = {};

    if (notes !== undefined) {
      setFields.notes = notes;
    }

    if (isOffStatus) {
      unsetFields.checkInTime = 1;
      unsetFields.checkOutTime = 1;
    } else {
      setFields.checkInTime = parsedCheckIn || new Date();
      if (parsedCheckOut) {
        setFields.checkOutTime = parsedCheckOut;
      } else if (checkOutInput === '' || checkOutInput === null) {
        unsetFields.checkOutTime = 1;
      }
    }

    const updateDoc: Record<string, any> = { $set: setFields };
    if (Object.keys(unsetFields).length > 0) {
      updateDoc.$unset = unsetFields;
    }

    const record = await SalonAttendance.findOneAndUpdate(
      { _id: existing._id, tenantId: existing.tenantId || tenantId },
      updateDoc,
      { new: true }
    );

    const todayStr = getLocalIsoDateString();
    if (record && record.date === todayStr && record.staffId && mongoose.Types.ObjectId.isValid(record.staffId)) {
      await SalonStaff.updateOne(
        { _id: record.staffId, tenantId: record.tenantId || tenantId },
        { $set: { status: isOffStatus ? 'off_duty' : 'available' } }
      );
    }

    if (record?.staffId) {
      await reconcileStaffLeaveLedger({
        tenantId: record.tenantId || tenantId,
        staffId: String(record.staffId),
        year: (record.date || targetDate).slice(0, 4),
      });
    }

    return res.status(200).json({ success: true, record });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /attendance/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POINT OF SALE (POS) & INVOICES ROUTES (MODULE 5)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/products
 * Return list of all retail and supply products in inventory with search and stock filtering.
 */
router.get('/products', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedProductsIfEmpty(tenantId);

    const { category, subCategory, search, stockStatus, startDate, endDate } = req.query;
    const extra: Record<string, any> = { isActive: true };

    if (category && category !== 'all') {
      extra.category = category;
    }

    if (subCategory && subCategory !== 'all') {
      extra.subCategory = subCategory;
    }

    let searchOr: any[] | undefined;
    if (search) {
      const q = escapeRegex(String(search));
      searchOr = [
        { name: { $regex: q, $options: 'i' } },
        { sku: { $regex: q, $options: 'i' } },
        { barcode: { $regex: q, $options: 'i' } },
        { brand: { $regex: q, $options: 'i' } },
        { supplierName: { $regex: q, $options: 'i' } },
        { subCategory: { $regex: q, $options: 'i' } }
      ];
    }

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    let products = await SalonProduct.find(filter).sort({ name: 1 }).lean();

    if (startDate || endDate) {
      const sRaw = typeof startDate === 'string' ? startDate.trim() : '';
      const eRaw = typeof endDate === 'string' ? endDate.trim() : '';
      const sIsIso = /^\d{4}-\d{2}-\d{2}$/.test(sRaw);
      const eIsIso = /^\d{4}-\d{2}-\d{2}$/.test(eRaw);
      const sParsed = sRaw && !sIsIso ? new Date(sRaw) : null;
      const eParsed = eRaw && !eIsIso ? new Date(eRaw) : null;
      const sBound = sIsIso
        ? getIstDayBounds(sRaw).start
        : sParsed && !Number.isNaN(sParsed.getTime())
        ? getIstDayBounds(sParsed).start
        : null;
      const eBound = eIsIso
        ? getIstDayBounds(eRaw).end
        : eParsed && !Number.isNaN(eParsed.getTime())
        ? getIstDayBounds(eParsed).end
        : null;
      const inRange = (d?: Date | string | null): boolean => {
        if (!d) return false;
        const dt = d instanceof Date ? d : new Date(d);
        if (Number.isNaN(dt.getTime())) return false;
        if (sBound && dt < sBound) return false;
        if (eBound && dt > eBound) return false;
        return true;
      };
      products = products.filter((p: any) => {
        const historyHit =
          Array.isArray(p.stockHistory) && p.stockHistory.some((m: any) => inRange(m?.date));
        return historyHit || inRange(p.lastRestockedAt) || inRange(p.updatedAt) || inRange(p.createdAt);
      });
    }

    const nowMs = Date.now();
    const soonThresholdMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    if (stockStatus === 'critical') {
      products = products.filter((p: any) => p.stockLevel <= p.lowStockThreshold);
    } else if (stockStatus === 'low_stock') {
      products = products.filter((p: any) => p.stockLevel <= p.lowStockThreshold && p.stockLevel > 0);
    } else if (stockStatus === 'out_of_stock') {
      products = products.filter((p: any) => p.stockLevel === 0);
    } else if (stockStatus === 'in_stock') {
      products = products.filter((p: any) => p.stockLevel > p.lowStockThreshold);
    } else if (stockStatus === 'expiring_soon') {
      products = products.filter((p: any) => {
        if (!p.expiryDate) return false;
        const expMs = new Date(p.expiryDate).getTime();
        return !Number.isNaN(expMs) && expMs >= nowMs && expMs <= soonThresholdMs;
      });
    } else if (stockStatus === 'expired') {
      products = products.filter((p: any) => {
        if (!p.expiryDate) return false;
        const expMs = new Date(p.expiryDate).getTime();
        return !Number.isNaN(expMs) && expMs < nowMs;
      });
    }

    // Enrich catalog items with live statistical velocity + retail economics without N+1 queries
    const settings = await getResolvedInventorySettings(tenantId, branchId);
    const deadDays = Math.max(30, settings.deadStockThresholdDays || 60);
    const [recentMoves, openPos] = await Promise.all([
      SalonStockMovement.find(
        await buildSalonFilter(tenantId, {
          branchId,
          extra: { createdAt: { $gte: new Date(nowMs - deadDays * 86400000) } },
        })
      )
        .select('productId type delta totalCostImpact createdAt')
        .lean(),
      SalonPurchaseOrder.find(
        await buildSalonFilter(tenantId, {
          branchId,
          extra: { status: { $in: ['ordered', 'partially_received'] } },
        })
      )
        .select('items')
        .lean(),
    ]);
    const onOrderMap: Record<string, number> = {};
    for (const po of openPos as any[]) {
      for (const it of po.items || []) {
        const rem = Math.max(0, Number(it.orderedQty || 0) - Number(it.receivedQty || 0) - Number(it.damagedQty || 0));
        if (rem > 0 && it.productId) {
          onOrderMap[String(it.productId)] = (onOrderMap[String(it.productId)] || 0) + rem;
        }
      }
    }
    const statsByProd = computePortfolioStatistics({
      products: products as any[],
      movements: recentMoves as any[],
      settings,
      onOrderUnitsMap: onOrderMap,
    });
    const enrichedProducts = (products as any[]).map((p) => {
      const effectiveSelling = Number(p.sellingPrice || p.price || 0);
      const effectiveMrp = Number(p.mrp || 0) >= effectiveSelling ? Number(p.mrp || 0) : effectiveSelling;
      const inferred = inferNetContentFromVolume(p.volume, p.unitOfMeasure);
      const netContentValue = Number(p.netContentValue || 0) > 0 ? Number(p.netContentValue) : inferred.netContentPerPiece;
      const contentUnit = p.contentUnit || inferred.contentUnit;
      const costPerPiece = round2(Number(p.costPrice || 0));
      const costPerContentUnit =
        Number(p.costPerContentUnit || 0) > 0
          ? Number(p.costPerContentUnit)
          : netContentValue > 0
          ? round4(costPerPiece / netContentValue)
          : round4(costPerPiece);
      const totalBatchValue =
        Number(p.totalBatchValue || 0) > 0
          ? Number(p.totalBatchValue)
          : round2(Number(p.stockLevel || 0) * costPerPiece);
      const economics = calculateRetailEconomics({
        category: p.category,
        mrp: effectiveMrp,
        sellingPrice: effectiveSelling,
        price: effectiveSelling,
        costPrice: costPerPiece,
        gstRate: p.gstRate,
        taxInclusive: p.taxInclusive,
        commissionRate: p.commissionRate,
        commissionBasis: settings.commissionBasis,
      });
      return {
        ...p,
        mrp: effectiveMrp,
        sellingPrice: effectiveSelling,
        price: effectiveSelling,
        netContentValue,
        contentUnit,
        defaultPiecesPerBatch: Math.max(1, Number(p.defaultPiecesPerBatch || 1)),
        activeBatchCount: Number(p.activeBatchCount || (Number(p.stockLevel || 0) > 0 ? 1 : 0)),
        totalBatchValue,
        costPerContentUnit,
        economics,
        analytics: statsByProd[String(p._id)],
      };
    });

    const prodPersonaCtx = await resolveSalonPersonaContext(req);
    const hideInventoryMargins =
      prodPersonaCtx.isExplicitPersona &&
      (prodPersonaCtx.persona === 'stylist' || prodPersonaCtx.persona === 'receptionist');
    const safeProducts = hideInventoryMargins
      ? enrichedProducts.map((item: any) => {
          const clone = { ...item };
          delete clone.costPrice;
          delete clone.unitCost;
          delete clone.landedCost;
          delete clone.marginPct;
          delete clone.marginRupees;
          delete clone.costPerPiece;
          delete clone.costPerContentUnit;
          delete clone.totalBatchValue;
          if (clone.economics && typeof clone.economics === 'object') {
            clone.economics = {
              ...clone.economics,
              costPrice: undefined,
              grossMargin: undefined,
              grossMarginPct: undefined,
              netMargin: undefined,
              netMarginPct: undefined,
            };
          }
          return clone;
        })
      : enrichedProducts;

    return res.status(200).json({ success: true, products: safeProducts });
  } catch (err: any) {
    console.error('[SalonRouter] GET /products error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/inventory/stats
 * Real-time inventory valuations, active SKUs, and low-stock alerts.
 */
router.get('/inventory/stats', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedProductsIfEmpty(tenantId);

    const settings = await getResolvedInventorySettings(tenantId, branchId);
    const deadWindowMs = Math.max(30, settings.deadStockThresholdDays || 60) * 86400000;
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const deadSinceDate = new Date(Date.now() - deadWindowMs);

    const [prodFilter, poFilter, moveFilter, auditFilter, activeBatchFilter] = await Promise.all([
      buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }),
      buildSalonFilter(tenantId, { branchId, extra: { status: { $in: ['ordered', 'partially_received'] } } }),
      buildSalonFilter(tenantId, {
        branchId,
        extra: { createdAt: { $gte: deadSinceDate } },
      }),
      buildSalonFilter(tenantId, { branchId, extra: { status: 'completed' } }),
      buildSalonFilter(tenantId, { branchId, extra: { status: { $in: ['active', 'expired'] }, remainingPieces: { $gt: 0 } } }),
    ]);

    const [products, openPOs, recentMovements, latestAudit, activeBatchCount] = await Promise.all([
      SalonProduct.find(prodFilter)
        .select('category stockLevel lowStockThreshold parLevel price sellingPrice mrp costPrice totalBatchValue gstRate taxInclusive expiryDate defaultPiecesPerBatch')
        .lean(),
      SalonPurchaseOrder.find(poFilter).select('status items').lean(),
      SalonStockMovement.find(moveFilter).select('productId type delta totalCostImpact createdAt').lean(),
      SalonStockAudit.findOne(auditFilter).sort({ completedAt: -1 }).select('completedAt').lean(),
      SalonInventoryBatch.countDocuments(activeBatchFilter),
    ]);

    const totalProducts = products.length;
    let retailCount = 0;
    let supplyCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    let expiringSoonCount = 0;
    let expiredCount = 0;
    let totalRetailValue = 0;
    let totalRetailNetExTax = 0;
    let retailCostValue = 0;
    let backbarCostValue = 0;

    const nowMs = Date.now();
    const soonThresholdMs = nowMs + 30 * 24 * 60 * 60 * 1000;

    for (const p of products as any[]) {
      const qty = Math.max(0, Number(p.stockLevel || 0));
      const unitSelling = Math.max(0, Number(p.sellingPrice || p.price || 0));
      const unitCost = Math.max(0, Number(p.costPrice || 0));
      const batchVal = Number(p.totalBatchValue || 0) > 0 ? Number(p.totalBatchValue) : round2(qty * unitCost);

      if (p.category === 'Retail') {
        retailCount++;
        totalRetailValue += qty * unitSelling;
        const exTax = extractTaxBreakdown(unitSelling, Number(p.gstRate ?? 18), p.taxInclusive !== false).netExTax;
        totalRetailNetExTax += qty * exTax;
        retailCostValue += batchVal;
      } else {
        supplyCount++;
        backbarCostValue += batchVal;
      }

      if (qty === 0) {
        outOfStockCount++;
      } else if (qty <= Number(p.lowStockThreshold ?? settings.lowStockDefaultThreshold)) {
        lowStockCount++;
      }

      if (p.expiryDate) {
        const expMs = new Date(p.expiryDate).getTime();
        if (!Number.isNaN(expMs)) {
          if (expMs < nowMs) expiredCount++;
          else if (expMs <= soonThresholdMs) expiringSoonCount++;
        }
      }
    }

    const totalCostValue = round2(retailCostValue + backbarCostValue);
    const potentialMargin = round2(totalRetailNetExTax - retailCostValue);
    const retailMarginPct =
      totalRetailNetExTax > 0 ? round2((potentialMargin / totalRetailNetExTax) * 100) : 0;

    const onOrderUnitsMap: Record<string, number> = {};
    let onOrderUnitsTotal = 0;
    for (const po of openPOs as any[]) {
      for (const item of po.items || []) {
        const pendingQty = Math.max(0, Number(item.orderedQty || 0) - Number(item.receivedQty || 0) - Number(item.damagedQty || 0));
        if (pendingQty > 0 && item.productId) {
          const pid = String(item.productId);
          onOrderUnitsMap[pid] = (onOrderUnitsMap[pid] || 0) + pendingQty;
          onOrderUnitsTotal += pendingQty;
        }
      }
    }

    let shrinkageRaw = 0;
    let cogs30dValue = 0;
    let backbarBurnCost30d = 0;
    const cutoff30Ms = thirtyDaysAgo.getTime();
    for (const m of recentMovements as any[]) {
      if (new Date(m.createdAt).getTime() < cutoff30Ms) continue;
      const impact = Number(m.totalCostImpact || 0);
      if (m.type === 'wastage') {
        shrinkageRaw += Math.abs(impact);
      } else if (m.type === 'audit_adjustment') {
        // Net positive found stock against negative shortage
        shrinkageRaw += impact < 0 ? Math.abs(impact) : -Math.abs(impact);
      } else if (m.type === 'pos_sale') {
        cogs30dValue += Math.abs(impact);
      } else if (m.type === 'pos_return') {
        cogs30dValue -= Math.abs(impact);
      } else if (m.type === 'service_consumption' || m.type === 'backbar_usage') {
        backbarBurnCost30d += Math.abs(impact);
        cogs30dValue += Math.abs(impact);
      }
    }
    const shrinkage30dValue = Math.max(0, round2(shrinkageRaw));

    const portfolioStats = computePortfolioStatistics({
      products: products as any[],
      movements: recentMovements as any[],
      settings,
      onOrderUnitsMap,
    });
    const deadStockCount = Object.values(portfolioStats).filter((s) => s.velocityStatus === 'dead_stock').length;

    const invStatsPersonaCtx = await resolveSalonPersonaContext(req);
    const hideInvStatsCosts =
      invStatsPersonaCtx.isExplicitPersona &&
      (invStatsPersonaCtx.persona === 'stylist' || invStatsPersonaCtx.persona === 'receptionist');
    return res.status(200).json({
      success: true,
      stats: {
        totalProducts,
        retailCount,
        supplyCount,
        lowStockCount,
        outOfStockCount,
        expiringSoonCount,
        expiredCount,
        deadStockCount,
        activeBatchCount,
        totalRetailValue: Math.round(totalRetailValue),
        totalRetailNetExTax: hideInvStatsCosts ? undefined : Math.round(totalRetailNetExTax),
        retailCostValue: hideInvStatsCosts ? undefined : Math.round(retailCostValue),
        backbarCostValue: hideInvStatsCosts ? undefined : Math.round(backbarCostValue),
        totalCostValue: hideInvStatsCosts ? undefined : Math.round(totalCostValue),
        potentialMargin: hideInvStatsCosts ? undefined : Math.round(potentialMargin),
        retailMarginPct: hideInvStatsCosts ? undefined : retailMarginPct,
        pendingPoCount: openPOs.length,
        onOrderUnitsTotal,
        onOrderUnitsMap,
        shrinkage30dValue: hideInvStatsCosts ? undefined : shrinkage30dValue,
        cogs30dValue: hideInvStatsCosts ? undefined : round2(Math.max(0, cogs30dValue)),
        backbarBurnCost30d: hideInvStatsCosts ? undefined : round2(backbarBurnCost30d),
        lastAuditDate: (latestAudit as any)?.completedAt || null,
      },
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /inventory/stats error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * Automatically replenishes a product if autoRestockEnabled is true
 * and stockLevel is at or below lowStockThreshold.
 */
/**
 * Automatically replenishes a product if eligible by stock threshold OR scheduled date.
 * Stock threshold: autoRestockEnabled is true and stockLevel <= lowStockThreshold.
 * Scheduled date: autoRestockDate is set and <= now.
 */
const applyAutoRestockIfEligible = async (product: any, triggerContext: string): Promise<number> => {
  if (!product || (Number(product.autoRestockQuantity) || 0) <= 0) return 0;

  const now = new Date();
  const isThresholdEligible = Boolean(product.autoRestockEnabled) && product.stockLevel <= product.lowStockThreshold;
  const isDateEligible = product.autoRestockDate && new Date(product.autoRestockDate) <= now;

  if (isThresholdEligible || isDateEligible) {
    const autoQty = Math.max(1, Number(product.autoRestockQuantity) || 5);
    const preStock = product.stockLevel || 0;
    const newStock = preStock + autoQty;
    const hist = Array.isArray(product.stockHistory) ? product.stockHistory : [];

    let reasonText = `Auto-Replenish (+${autoQty}): Stock reached threshold (${preStock} <= ${product.lowStockThreshold})`;
    if (isDateEligible) {
      const scheduledIso = new Date(product.autoRestockDate).toISOString().split('T')[0];
      reasonText = `Auto-Replenish (+${autoQty}): Scheduled date restock (${scheduledIso})`;

      // Advance recurring interval or clear one-time date
      if (product.autoRestockInterval === 'weekly') {
        const next = new Date(product.autoRestockDate);
        next.setDate(next.getDate() + 7);
        product.autoRestockDate = next;
      } else if (product.autoRestockInterval === 'biweekly') {
        const next = new Date(product.autoRestockDate);
        next.setDate(next.getDate() + 14);
        product.autoRestockDate = next;
      } else if (product.autoRestockInterval === 'monthly') {
        const next = new Date(product.autoRestockDate);
        next.setMonth(next.getMonth() + 1);
        product.autoRestockDate = next;
      } else {
        product.autoRestockDate = null;
      }
    }

    product.stockLevel = newStock;
    product.stockHistory = [
      ...hist,
      {
        date: new Date(),
        type: 'restock',
        delta: autoQty,
        previousStock: preStock,
        newStock,
        reason: reasonText,
        notes: triggerContext
      }
    ].slice(-25);
    await product.save();
    return autoQty;
  }
  return 0;
};

/**
 * POST /api/salon/inventory/auto-restock
 * Retired: Phantom date-based stock inflation is disabled in favor of verified PO & GRN receiving.
 */
router.post('/inventory/auto-restock', async (_req: Request, res: Response) => {
  return res.status(410).json({
    success: false,
    error:
      'Automatic stock inflation by date is retired. Use Purchase Orders & GRN Receiving to add physically verified inventory.',
  });
});

/**
 * GET /api/salon/inventory/settings
 * Fetch custom categories for the active tenant & branch.
 */
router.get('/inventory/settings', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    let settings =
      (await SalonInventorySettings.findOne({ tenantId: tenantScope, branchId })) ||
      (await SalonInventorySettings.findOne({ tenantId: tenantScope }));
    if (!settings) {
      settings = await SalonInventorySettings.create({
        tenantId,
        branchId,
        ...normalizeSettingsDoc(null),
      });
    }
    return res.status(200).json({ success: true, settings: normalizeSettingsDoc(settings.toObject ? settings.toObject() : settings) });
  } catch (err: any) {
    console.error('[SalonRouter] GET /inventory/settings error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/inventory/settings
 * Full CRUD for inventory categories, accounting valuation, tax slabs, commission basis & statistical defaults.
 */
router.put('/inventory/settings', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      retailLabel,
      backbarLabel,
      customCategories,
      renameCategories,
      valuationMethod,
      gstInputCreditEligible,
      availableGstRates,
      defaultGstRate,
      defaultHsnCode,
      commissionBasis,
      deductBackbarFromServiceCommission,
      defaultLeadTimeDays,
      defaultSafetyStockDays,
      deadStockThresholdDays,
      lowStockDefaultThreshold,
      parDefaultQuantity,
    } = req.body;

    const update: Record<string, any> = { branchId };
    if (retailLabel !== undefined && String(retailLabel).trim()) update.retailLabel = String(retailLabel).trim();
    if (backbarLabel !== undefined && String(backbarLabel).trim()) update.backbarLabel = String(backbarLabel).trim();
    if (Array.isArray(customCategories)) {
      update.customCategories = Array.from(
        new Set(customCategories.map((c: string) => String(c).trim()).filter(Boolean))
      );
    }
    if (['fefo', 'fifo', 'wac'].includes(valuationMethod)) update.valuationMethod = valuationMethod;
    if (gstInputCreditEligible !== undefined) update.gstInputCreditEligible = Boolean(gstInputCreditEligible);
    if (Array.isArray(availableGstRates)) {
      const cleanedRates = Array.from(
        new Set(
          availableGstRates
            .map((r: any) => Number(r))
            .filter((r: number) => Number.isFinite(r) && r >= 0 && r <= 100)
        )
      ).sort((a, b) => a - b);
      if (cleanedRates.length > 0) update.availableGstRates = cleanedRates;
    }
    if (defaultGstRate !== undefined && Number.isFinite(Number(defaultGstRate))) {
      update.defaultGstRate = Math.max(0, Math.min(100, Number(defaultGstRate)));
    }
    if (defaultHsnCode !== undefined && String(defaultHsnCode).trim()) {
      update.defaultHsnCode = String(defaultHsnCode).trim();
    }
    if (['net_ex_gst', 'net_after_discount', 'gross_selling'].includes(commissionBasis)) {
      update.commissionBasis = commissionBasis;
    }
    if (deductBackbarFromServiceCommission !== undefined) {
      update.deductBackbarFromServiceCommission = Boolean(deductBackbarFromServiceCommission);
    }
    if (defaultLeadTimeDays !== undefined && Number.isFinite(Number(defaultLeadTimeDays))) {
      update.defaultLeadTimeDays = Math.max(0, Math.min(365, Math.round(Number(defaultLeadTimeDays))));
    }
    if (defaultSafetyStockDays !== undefined && Number.isFinite(Number(defaultSafetyStockDays))) {
      update.defaultSafetyStockDays = Math.max(0, Math.min(365, Math.round(Number(defaultSafetyStockDays))));
    }
    if (deadStockThresholdDays !== undefined && Number.isFinite(Number(deadStockThresholdDays))) {
      update.deadStockThresholdDays = Math.max(7, Math.min(730, Math.round(Number(deadStockThresholdDays))));
    }
    if (lowStockDefaultThreshold !== undefined && Number.isFinite(Number(lowStockDefaultThreshold))) {
      update.lowStockDefaultThreshold = Math.max(0, Math.round(Number(lowStockDefaultThreshold)));
    }
    if (parDefaultQuantity !== undefined && Number.isFinite(Number(parDefaultQuantity))) {
      update.parDefaultQuantity = Math.max(1, Math.round(Number(parDefaultQuantity)));
    }

    const tenantScope = await getTenantQueryValue(tenantId);
    if (renameCategories && typeof renameCategories === 'object') {
      for (const [oldName, nextName] of Object.entries(renameCategories)) {
        const cleanNext = String(nextName || '').trim();
        if (oldName && cleanNext && oldName !== cleanNext) {
          await SalonProduct.updateMany(
            await buildSalonFilter(tenantId, { branchId, extra: { subCategory: oldName } }),
            { $set: { subCategory: cleanNext } }
          );
        }
      }
    }
    const existing = await SalonInventorySettings.findOne({ tenantId: tenantScope, branchId });
    const settings = existing
      ? await SalonInventorySettings.findOneAndUpdate(
          { _id: existing._id, tenantId: existing.tenantId || tenantId },
          { $set: update },
          { new: true }
        )
      : await SalonInventorySettings.findOneAndUpdate(
          { tenantId, branchId },
          { $set: update },
          { new: true, upsert: true }
        );
    return res.status(200).json({
      success: true,
      settings: normalizeSettingsDoc(settings?.toObject ? settings.toObject() : settings),
    });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /inventory/settings error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// Alias /channel-settings for backward compatibility
router.get('/channel-settings', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    const settings =
      (await SalonInventorySettings.findOne({ tenantId: tenantScope, branchId })) ||
      (await SalonInventorySettings.findOne({ tenantId: tenantScope }));
    return res.status(200).json({
      success: true,
      settings: settings || {
        tenantId,
        branchId,
        retailLabel: 'Retail',
        backbarLabel: 'Backbar',
        customCategories: [
          'Hair Care',
          'Color & Developer',
          'Skin & Facial',
          'Wax & Depilatory',
          'Nails & Lashes',
          'Sanitization & Tools',
          "Men's Grooming",
        ],
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/channel-settings', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { customCategories, renameCategories } = req.body;
    const update: any = { retailLabel: 'Retail', backbarLabel: 'Backbar', branchId };
    if (Array.isArray(customCategories)) {
      update.customCategories = Array.from(
        new Set(customCategories.map((c: string) => String(c).trim()).filter(Boolean))
      );
    }
    if (renameCategories && typeof renameCategories === 'object') {
      for (const [oldName, nextName] of Object.entries(renameCategories)) {
        const cleanNext = String(nextName || '').trim();
        if (oldName && cleanNext && oldName !== cleanNext) {
          await SalonProduct.updateMany(
            await buildSalonFilter(tenantId, { branchId, extra: { subCategory: oldName } }),
            { $set: { subCategory: cleanNext } }
          );
        }
      }
    }
    const settings = await SalonInventorySettings.findOneAndUpdate(
      { tenantId, branchId },
      { $set: update },
      { new: true, upsert: true }
    );
    return res.status(200).json({ success: true, settings });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/products
 * Add a new product to inventory.
 */
router.post('/products', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const settings = await getResolvedInventorySettings(tenantId, branchId);
    const {
      name,
      sku,
      barcode,
      category,
      subCategory,
      brand,
      volume,
      unitOfMeasure,
      netContentValue,
      contentUnit,
      defaultPiecesPerBatch,
      initialBatchCount,
      piecesPerBatch,
      supplierId,
      supplierName,
      stockLevel,
      lowStockThreshold,
      parLevel,
      mrp,
      sellingPrice,
      price,
      costPrice,
      taxInclusivePurchase,
      discountPerPiece,
      freightPerPiece,
      hsnCode,
      gstRate,
      taxInclusive,
      commissionRate,
      batchNumber,
      expiryDate,
      description,
    } = req.body;

    const trimmedName = String(name || '').trim();
    const resolvedCategory =
      category === 'Professional_Supply' ? 'Professional_Supply' : 'Retail';
    const isBackbar = resolvedCategory === 'Professional_Supply';
    if (!trimmedName) {
      return res.status(400).json({ success: false, error: 'Product name is required.' });
    }
    const rawSelling = sellingPrice !== undefined && sellingPrice !== '' ? sellingPrice : price;
    if (!isBackbar && (rawSelling === undefined || rawSelling === '' || Number(rawSelling) < 0)) {
      return res.status(400).json({ success: false, error: 'Selling / Discounted price is required for Retail SKUs.' });
    }

    const normalizedSku = String(sku || `SKU-${Date.now().toString().slice(-6)}`).trim();
    const duplicateFilter = await buildSalonFilter(tenantId, {
      branchId,
      extra: {
        isActive: true,
        sku: { $regex: `^${escapeRegex(normalizedSku)}$`, $options: 'i' },
      },
    });
    const duplicateSku = await SalonProduct.findOne(duplicateFilter).lean();
    if (duplicateSku) {
      return res.status(409).json({
        success: false,
        error: `SKU "${normalizedSku}" already exists on "${(duplicateSku as any).name}" in this branch.`,
      });
    }

    const safePiecesPerBatch = Math.max(
      1,
      Math.round(Number(piecesPerBatch ?? defaultPiecesPerBatch ?? 1))
    );
    const batchCountNum =
      initialBatchCount !== undefined && initialBatchCount !== ''
        ? Math.max(0, Number(initialBatchCount) || 0)
        : undefined;
    const initialStock =
      stockLevel !== undefined && stockLevel !== ''
        ? Math.max(0, round4(Number(stockLevel) || 0))
        : batchCountNum !== undefined
        ? round4(batchCountNum * safePiecesPerBatch)
        : 0;

    const safeLowThreshold =
      lowStockThreshold !== undefined && lowStockThreshold !== ''
        ? Math.max(0, Number(lowStockThreshold) || 0)
        : settings.lowStockDefaultThreshold;
    const safeParLevel =
      parLevel !== undefined && parLevel !== ''
        ? Math.max(safeLowThreshold, Number(parLevel) || 0)
        : Math.max(safeLowThreshold * 2, settings.parDefaultQuantity);
    const parsedExp = expiryDate ? new Date(expiryDate) : null;
    const validExp = parsedExp && !Number.isNaN(parsedExp.getTime()) ? parsedExp : null;

    const effectiveUom = ['pcs', 'ml', 'g', 'bottle', 'tube', 'box', 'pack'].includes(unitOfMeasure)
      ? unitOfMeasure
      : 'pcs';
    const inferredContent = inferNetContentFromVolume(volume, effectiveUom);
    const safeNetContent =
      netContentValue !== undefined && netContentValue !== '' && Number(netContentValue) > 0
        ? round4(Number(netContentValue))
        : inferredContent.netContentPerPiece;
    const safeContentUnit = ['ml', 'g', 'pcs'].includes(contentUnit)
      ? contentUnit
      : inferredContent.contentUnit;

    const safeGstRate =
      gstRate !== undefined && gstRate !== '' && Number.isFinite(Number(gstRate))
        ? Math.max(0, Math.min(100, Number(gstRate)))
        : settings.defaultGstRate;

    const rawPurchaseCost = Math.max(0, Number(costPrice) || 0);
    const landed = calculateLandedCostPerPiece({
      purchaseUnitCost: rawPurchaseCost,
      discountPerPiece: Math.max(0, Number(discountPerPiece) || 0),
      freightPerPiece: Math.max(0, Number(freightPerPiece) || 0),
      gstRate: safeGstRate,
      taxInclusivePurchase: Boolean(taxInclusivePurchase),
      gstInputCreditEligible: settings.gstInputCreditEligible,
    });
    const effectiveCostPerPiece = initialStock > 0 ? landed.landedCostPerPiece : round2(rawPurchaseCost);

    const safeSelling = isBackbar ? 0 : Math.max(0, round2(Number(rawSelling) || 0));
    const safeMrp = isBackbar
      ? 0
      : mrp !== undefined && mrp !== '' && Number(mrp) >= safeSelling
      ? round2(Number(mrp))
      : safeSelling;

    const hierarchy = calculateBatchHierarchy({
      batchCount: batchCountNum,
      piecesPerBatch: safePiecesPerBatch,
      explicitTotalPieces: initialStock,
      netContentPerPiece: safeNetContent,
      contentUnit: safeContentUnit,
      landedCostPerPiece: effectiveCostPerPiece,
    });

    const initialHistory =
      initialStock > 0
        ? [
            {
              date: new Date(),
              type: 'restock',
              delta: initialStock,
              previousStock: 0,
              newStock: initialStock,
              reason: 'Opening Stock / SKU Created',
              notes: supplierName ? `Supplier: ${String(supplierName).trim()}` : undefined,
            },
          ]
        : [];

    const batchCode = batchNumber ? String(batchNumber).trim() : initialStock > 0 ? `OPEN-${normalizedSku}` : '';

    const newProd = await SalonProduct.create({
      tenantId,
      branchId,
      name: trimmedName,
      sku: normalizedSku,
      barcode: barcode ? String(barcode).trim() : '',
      category: resolvedCategory,
      subCategory: subCategory ? String(subCategory).trim() : settings.customCategories[0] || 'Hair Care',
      brand: brand ? String(brand).trim() : '',
      volume: volume ? String(volume).trim() : '',
      unitOfMeasure: effectiveUom,
      netContentValue: safeNetContent,
      contentUnit: safeContentUnit,
      defaultPiecesPerBatch: safePiecesPerBatch,
      supplierId: supplierId ? String(supplierId).trim() : '',
      supplierName: supplierName ? String(supplierName).trim() : '',
      stockLevel: initialStock,
      lowStockThreshold: safeLowThreshold,
      parLevel: safeParLevel,
      mrp: safeMrp,
      sellingPrice: safeSelling,
      price: safeSelling,
      costPrice: effectiveCostPerPiece,
      costPerContentUnit: hierarchy.costPerContentUnit,
      activeBatchCount: initialStock > 0 ? 1 : 0,
      totalBatchValue: initialStock > 0 ? hierarchy.batchTotalCost : 0,
      hsnCode: hsnCode ? String(hsnCode).trim() : settings.defaultHsnCode,
      gstRate: safeGstRate,
      taxInclusive: taxInclusive !== false,
      commissionRate: isBackbar
        ? 0
        : commissionRate === null || commissionRate === undefined || commissionRate === ''
          ? null
          : Number.isFinite(Number(commissionRate))
            ? Math.min(100, Math.max(0, Number(commissionRate)))
            : null,
      batchNumber: batchCode,
      expiryDate: validExp,
      lastRestockedAt: initialStock > 0 ? new Date() : null,
      description: description ? String(description).trim() : '',
      stockHistory: initialHistory,
      isActive: true,
    });

    if (initialStock > 0) {
      await SalonInventoryBatch.create({
        tenantId,
        branchId,
        productId: String(newProd._id),
        sku: newProd.sku,
        batchNumber: batchCode,
        supplierId: newProd.supplierId || undefined,
        supplierName: newProd.supplierName || '',
        receivedAt: new Date(),
        expiryDate: validExp,
        batchCount: hierarchy.batchCount,
        piecesPerBatch: hierarchy.piecesPerBatch,
        totalPieces: initialStock,
        remainingPieces: initialStock,
        unitOfMeasure: effectiveUom,
        netContentPerPiece: hierarchy.effectiveContentPerPiece,
        contentUnit: hierarchy.contentUnit,
        totalContent: hierarchy.totalContent,
        remainingContent: hierarchy.totalContent,
        purchaseUnitCost: rawPurchaseCost,
        discountPerPiece: round2(Number(discountPerPiece) || 0),
        freightPerPiece: round2(Number(freightPerPiece) || 0),
        gstRate: safeGstRate,
        taxInclusivePurchase: Boolean(taxInclusivePurchase),
        itcApplied: settings.gstInputCreditEligible,
        landedCostPerPiece: effectiveCostPerPiece,
        costPerContentUnit: hierarchy.costPerContentUnit,
        batchTotalCost: hierarchy.batchTotalCost,
        remainingValue: hierarchy.batchTotalCost,
        status: validExp && validExp.getTime() < Date.now() ? 'expired' : 'active',
        notes: 'Opening SKU stock lot',
      });

      await recordSalonStockMovement({
        tenantId,
        branchId,
        product: newProd,
        type: 'opening',
        delta: initialStock,
        previousStock: 0,
        newStock: initialStock,
        unitCost: effectiveCostPerPiece,
        reason: 'Opening Stock / SKU Created',
        notes: [
          supplierName ? `Supplier: ${String(supplierName).trim()}` : '',
          `${hierarchy.batchCount}×${safePiecesPerBatch} pcs @ ₹${effectiveCostPerPiece}/pc`,
        ]
          .filter(Boolean)
          .join(' · '),
        batchNumber: batchCode || undefined,
        expiryDate: validExp,
      }).catch(() => {});
    }

    return res.status(201).json({ success: true, product: newProd });
  } catch (err: any) {
    console.error('[SalonRouter] POST /products error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/products/:id
 * Update product metadata, MRP/selling price, packaging, compliance, par levels, and supplier linkage.
 */
router.put('/products/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }
    const productFilter = await buildSalonFilter(tenantId, { branchId, extra: { _id: id } });
    const existing = await SalonProduct.findOne(productFilter);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const prodBranch = existing.branchId || branchId;
    const settings = await getResolvedInventorySettings(tenantId, prodBranch);

    const updateData = pickAllowedFields(req.body, [
      'name',
      'sku',
      'barcode',
      'category',
      'subCategory',
      'brand',
      'volume',
      'unitOfMeasure',
      'netContentValue',
      'contentUnit',
      'defaultPiecesPerBatch',
      'supplierId',
      'supplierName',
      'lowStockThreshold',
      'parLevel',
      'mrp',
      'sellingPrice',
      'price',
      'costPrice',
      'hsnCode',
      'gstRate',
      'taxInclusive',
      'commissionRate',
      'batchNumber',
      'expiryDate',
      'description',
    ]);

    if (updateData.name !== undefined) {
      updateData.name = String(updateData.name).trim();
      if (!updateData.name) {
        return res.status(400).json({ success: false, error: 'Product name cannot be empty.' });
      }
    }
    if (updateData.category !== undefined && !['Retail', 'Professional_Supply'].includes(updateData.category)) {
      return res.status(400).json({ success: false, error: 'Invalid product channel.' });
    }
    if (updateData.sku !== undefined) {
      updateData.sku = String(updateData.sku).trim();
      if (!updateData.sku) {
        return res.status(400).json({ success: false, error: 'SKU cannot be empty.' });
      }
      if (updateData.sku.toLowerCase() !== String(existing.sku || '').toLowerCase()) {
        const dupFilter = await buildSalonFilter(tenantId, {
          branchId: prodBranch,
          extra: {
            _id: { $ne: existing._id },
            isActive: true,
            sku: { $regex: `^${escapeRegex(updateData.sku)}$`, $options: 'i' },
          },
        });
        const dup = await SalonProduct.findOne(dupFilter).lean();
        if (dup) {
          return res.status(409).json({
            success: false,
            error: `SKU "${updateData.sku}" already exists on "${(dup as any).name}" in this branch.`,
          });
        }
      }
    }
    if (updateData.barcode !== undefined) updateData.barcode = String(updateData.barcode).trim();
    if (updateData.subCategory !== undefined) updateData.subCategory = String(updateData.subCategory).trim() || 'Hair Care';
    if (updateData.brand !== undefined) updateData.brand = String(updateData.brand).trim();
    if (updateData.volume !== undefined) updateData.volume = String(updateData.volume).trim();
    if (updateData.unitOfMeasure !== undefined) {
      updateData.unitOfMeasure = ['pcs', 'ml', 'g', 'bottle', 'tube', 'box', 'pack'].includes(updateData.unitOfMeasure)
        ? updateData.unitOfMeasure
        : existing.unitOfMeasure || 'pcs';
    }
    if (updateData.netContentValue !== undefined) {
      updateData.netContentValue = Math.max(0, round4(Number(updateData.netContentValue) || 0));
    }
    if (updateData.contentUnit !== undefined && ['ml', 'g', 'pcs'].includes(updateData.contentUnit)) {
      updateData.contentUnit = updateData.contentUnit;
    }
    if (updateData.defaultPiecesPerBatch !== undefined) {
      updateData.defaultPiecesPerBatch = Math.max(1, Math.round(Number(updateData.defaultPiecesPerBatch) || 1));
    }
    if (updateData.supplierId !== undefined) updateData.supplierId = String(updateData.supplierId).trim();
    if (updateData.supplierName !== undefined) updateData.supplierName = String(updateData.supplierName).trim();

    const targetCategory = updateData.category || existing.category;
    if (targetCategory === 'Professional_Supply') {
      updateData.mrp = 0;
      updateData.sellingPrice = 0;
      updateData.price = 0;
      updateData.commissionRate = 0;
    } else {
      const nextSellRaw =
        updateData.sellingPrice !== undefined && updateData.sellingPrice !== ''
          ? updateData.sellingPrice
          : updateData.price !== undefined && updateData.price !== ''
          ? updateData.price
          : existing.sellingPrice || existing.price || 0;
      const nextSelling = Math.max(0, round2(Number(nextSellRaw) || 0));
      updateData.sellingPrice = nextSelling;
      updateData.price = nextSelling;
      const nextMrpRaw =
        updateData.mrp !== undefined && updateData.mrp !== '' ? Number(updateData.mrp) : Number(existing.mrp || nextSelling);
      updateData.mrp = round2(Math.max(nextSelling, nextMrpRaw || 0));
    }

    if (updateData.costPrice !== undefined) {
      updateData.costPrice = Math.max(0, round2(Number(updateData.costPrice) || 0));
    }
    if (updateData.lowStockThreshold !== undefined) {
      updateData.lowStockThreshold = Math.max(0, Number(updateData.lowStockThreshold) || 0);
    }
    if (updateData.parLevel !== undefined) {
      updateData.parLevel = Math.max(0, Number(updateData.parLevel) || 0);
    }
    if (updateData.hsnCode !== undefined) {
      updateData.hsnCode = String(updateData.hsnCode).trim() || settings.defaultHsnCode;
    }
    if (updateData.gstRate !== undefined && Number.isFinite(Number(updateData.gstRate))) {
      updateData.gstRate = Math.max(0, Math.min(100, Number(updateData.gstRate)));
    }
    if (updateData.taxInclusive !== undefined) updateData.taxInclusive = Boolean(updateData.taxInclusive);
    if (updateData.batchNumber !== undefined) updateData.batchNumber = String(updateData.batchNumber).trim();
    if (updateData.expiryDate !== undefined) {
      if (!updateData.expiryDate) {
        updateData.expiryDate = null;
      } else {
        const d = new Date(updateData.expiryDate);
        updateData.expiryDate = Number.isNaN(d.getTime()) ? null : d;
      }
    }

    if (targetCategory !== 'Professional_Supply' && req.body.commissionRate !== undefined) {
      const rawProdRate = req.body.commissionRate;
      updateData.commissionRate =
        rawProdRate === null || rawProdRate === ''
          ? null
          : Number.isFinite(Number(rawProdRate))
            ? Math.min(100, Math.max(0, Number(rawProdRate)))
            : null;
    }

    // Recompute costPerContentUnit cleanly
    const effCost = Number(updateData.costPrice ?? existing.costPrice ?? 0);
    const effNet =
      Number(updateData.netContentValue ?? existing.netContentValue ?? 0) > 0
        ? Number(updateData.netContentValue ?? existing.netContentValue)
        : 1;
    updateData.costPerContentUnit = round4(effCost / effNet);

    const updated = await SalonProduct.findOneAndUpdate(
      productFilter,
      { $set: updateData },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    await refreshServicesProductLoadForProduct(tenantId, prodBranch, String(updated._id)).catch(() => {});

    return res.status(200).json({ success: true, product: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /products/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/products/:id/history
 * Fetch uncapped stock movement ledger for a product (with fallback to embedded history for legacy items).
 */
router.get('/products/:id/history', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }
    const tenantScope = await getTenantQueryValue(tenantId);

    const product = await SalonProduct.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
    )
      .select('name sku barcode stockLevel stockHistory supplierName brand volume lowStockThreshold parLevel costPrice price hsnCode gstRate batchNumber expiryDate')
      .lean();

    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const ledgerRows = await SalonStockMovement.find({
      tenantId: tenantScope,
      productId: String(id),
    })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    const history =
      ledgerRows.length > 0
        ? ledgerRows.map((m: any) => ({
            _id: m._id,
            date: m.createdAt,
            type: m.type,
            delta: m.delta,
            previousStock: m.previousStock,
            newStock: m.newStock,
            unitCost: m.unitCost,
            totalCostImpact: m.totalCostImpact,
            reason: m.reason || m.type,
            notes: m.notes,
            staffName: m.staffName,
            invoiceId: m.invoiceId,
            purchaseOrderId: m.purchaseOrderId,
          }))
        : Array.isArray((product as any).stockHistory)
          ? [...(product as any).stockHistory].reverse()
          : [];

    return res.status(200).json({ success: true, product, history });
  } catch (err: any) {
    console.error('[SalonRouter] GET /products/:id/history error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/products/:id/stock
 * Adjust product stock level, log uncapped stock movement, update WAC on restock, and optionally record a linked SalonExpense.
 */
router.patch('/products/:id/stock', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }
    const {
      delta,
      newStockLevel,
      reason,
      notes,
      recordExpense,
      supplierName,
      unitCost,
      paymentMethod,
      batchNumber,
      expiryDate,
    } = req.body;
    const tenantScope = await getTenantQueryValue(tenantId);

    const product = await SalonProduct.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: id } })
    );

    if (!product) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const prodBranch = product.branchId || branchId;
    const settings = await getResolvedInventorySettings(tenantId, prodBranch);
    await ensureOpeningBatchForProduct(product, settings);

    const previousStock = Math.max(0, Number(product.stockLevel || 0));
    let calculatedStock = previousStock;
    const isAuditSet = newStockLevel !== undefined && newStockLevel !== '' && !Number.isNaN(Number(newStockLevel));
    if (isAuditSet) {
      calculatedStock = Math.max(0, round4(Number(newStockLevel)));
    } else if (delta !== undefined && delta !== '' && !Number.isNaN(Number(delta))) {
      const requestedDelta = Number(delta);
      if (requestedDelta < 0 && Math.abs(requestedDelta) > previousStock + 0.0005) {
        return res.status(409).json({
          success: false,
          error: `Only ${previousStock} ${product.unitOfMeasure || 'pcs'} available in stock for "${product.name}".`,
        });
      }
      calculatedStock = Math.max(0, round4(previousStock + requestedDelta));
    } else {
      return res.status(400).json({ success: false, error: 'Provide a non-zero quantity adjustment.' });
    }

    const actualDelta = round4(calculatedStock - previousStock);
    if (Math.abs(actualDelta) <= 0.0001) {
      return res.status(400).json({ success: false, error: 'Stock level is unchanged (0 delta).' });
    }

    const parsedUnitCost =
      unitCost !== undefined && unitCost !== '' && Number.isFinite(Number(unitCost))
        ? Math.max(0, round2(Number(unitCost)))
        : Math.max(0, round2(Number(product.costPrice || 0)));

    const movementTypeLegacy: 'restock' | 'deduct' | 'audit' = isAuditSet
      ? 'audit'
      : actualDelta > 0
      ? 'restock'
      : 'deduct';
    const ledgerType = isAuditSet
      ? 'audit_adjustment'
      : actualDelta > 0
      ? 'manual_add'
      : String(reason || '').toLowerCase().includes('wast') ||
        String(reason || '').toLowerCase().includes('damag') ||
        String(reason || '').toLowerCase().includes('expir') ||
        String(reason || '').toLowerCase().includes('spill')
      ? 'wastage'
      : 'manual_deduct';

    const parsedExp = expiryDate ? new Date(expiryDate) : null;
    const validExp = parsedExp && !Number.isNaN(parsedExp.getTime()) ? parsedExp : null;
    const batchNumClean = batchNumber ? String(batchNumber).trim() : '';

    if (actualDelta > 0) {
      if (!isAuditSet) {
        product.lastRestockedAt = new Date();
      } else {
        product.lastAuditedAt = new Date();
      }
      if (supplierName && String(supplierName).trim()) {
        product.supplierName = String(supplierName).trim();
      }
      await product.save();

      const lotNumber = batchNumClean || (isAuditSet ? `ADJ-${Date.now().toString().slice(-4)}` : generateSalonCode('LOT'));
      const inferred = inferNetContentFromVolume(product.volume, product.unitOfMeasure);
      const netContentPerPiece =
        Number(product.netContentValue || 0) > 0
          ? Number(product.netContentValue)
          : inferred.netContentPerPiece;
      const contentUnit = product.contentUnit || inferred.contentUnit;
      const effCost = isAuditSet ? Number(product.costPrice || parsedUnitCost) : parsedUnitCost;
      const restockGstRate = Number(product.gstRate ?? settings.defaultGstRate ?? 18);
      const restockTaxIncl = Boolean(req.body?.taxInclusive);
      const landedRestock = isAuditSet
        ? { netExTaxUnitCost: effCost, gstPerPiece: 0, landedCostPerPiece: effCost }
        : calculateLandedCostPerPiece({
            purchaseUnitCost: parsedUnitCost,
            gstRate: restockGstRate,
            taxInclusivePurchase: restockTaxIncl,
            gstInputCreditEligible: settings.gstInputCreditEligible,
          });
      const hier = calculateBatchHierarchy({
        explicitTotalPieces: actualDelta,
        piecesPerBatch: Number(product.defaultPiecesPerBatch || 1),
        netContentPerPiece,
        contentUnit,
        landedCostPerPiece: landedRestock.landedCostPerPiece,
      });

      await SalonInventoryBatch.create({
        tenantId,
        branchId: prodBranch,
        productId: String(product._id),
        sku: product.sku,
        batchNumber: lotNumber,
        supplierId: product.supplierId || undefined,
        supplierName: supplierName ? String(supplierName).trim() : product.supplierName || '',
        receivedAt: new Date(),
        expiryDate: validExp || product.expiryDate || null,
        batchCount: hier.batchCount,
        piecesPerBatch: hier.piecesPerBatch,
        totalPieces: actualDelta,
        remainingPieces: actualDelta,
        unitOfMeasure: product.unitOfMeasure || 'pcs',
        netContentPerPiece: hier.effectiveContentPerPiece,
        contentUnit: hier.contentUnit,
        totalContent: hier.totalContent,
        remainingContent: hier.totalContent,
        purchaseUnitCost: effCost,
        gstRate: restockGstRate,
        taxInclusivePurchase: restockTaxIncl,
        itcApplied: settings.gstInputCreditEligible,
        landedCostPerPiece: landedRestock.landedCostPerPiece,
        costPerContentUnit: hier.costPerContentUnit,
        batchTotalCost: hier.batchTotalCost,
        remainingValue: hier.batchTotalCost,
        status: validExp && validExp.getTime() < Date.now() ? 'expired' : 'active',
        notes: isAuditSet ? 'Audit recount addition' : String(reason || 'Manual restock'),
      });
    } else {
      if (isAuditSet) {
        product.lastAuditedAt = new Date();
        await product.save();
      }
      await depleteProductBatches({
        tenantId,
        branchId: prodBranch,
        product,
        requestedQty: Math.abs(actualDelta),
        qtyKind: 'pieces',
        valuationMethod: settings.valuationMethod,
        allowExpiredFallback: true,
      });
    }

    const refreshedProduct =
      (await syncProductRollupFromBatches(String(product._id), tenantId, prodBranch)) || product;
    const finalStock = Number(refreshedProduct.stockLevel || calculatedStock);

    const cleanReason = String(reason || (actualDelta > 0 ? 'Stock Received' : 'Manual Deduction')).trim();
    const movement = {
      date: new Date(),
      type: movementTypeLegacy,
      delta: actualDelta,
      previousStock,
      newStock: finalStock,
      reason: cleanReason,
      notes: notes ? String(notes).trim() : undefined,
    };

    const existingHistory = Array.isArray(refreshedProduct.stockHistory)
      ? refreshedProduct.stockHistory
      : [];
    refreshedProduct.stockHistory = [...existingHistory, movement].slice(-25);
    await refreshedProduct.save();

    const actorUser: any = (req as any).user;
    const actorName = String(actorUser?.name || actorUser?.email || 'Salon Manager').trim();
    const restockGstRateForMove = Number(product.gstRate ?? settings.defaultGstRate ?? 18);
    const landedForMove = isAuditSet
      ? { netExTaxUnitCost: Number(refreshedProduct.costPrice || parsedUnitCost), gstPerPiece: 0, landedCostPerPiece: Number(refreshedProduct.costPrice || parsedUnitCost) }
      : calculateLandedCostPerPiece({
          purchaseUnitCost: parsedUnitCost,
          gstRate: restockGstRateForMove,
          taxInclusivePurchase: Boolean(req.body?.taxInclusive),
          gstInputCreditEligible: settings.gstInputCreditEligible,
        });

    const ledgerEntry = await recordSalonStockMovement({
      tenantId,
      branchId: prodBranch,
      product: refreshedProduct,
      type: ledgerType,
      delta: actualDelta,
      previousStock,
      newStock: finalStock,
      unitCost: actualDelta > 0 && !isAuditSet ? landedForMove.landedCostPerPiece : Number(refreshedProduct.costPrice || parsedUnitCost),
      reason: cleanReason,
      notes: notes ? String(notes).trim() : '',
      performedBy: actorName,
      batchNumber: batchNumClean || undefined,
      expiryDate: validExp,
    });

    let createdExpense = null;
    if (recordExpense && actualDelta > 0 && !isAuditSet) {
      const totalExpenseAmount = round2(
        Math.max(0, actualDelta * (landedForMove.netExTaxUnitCost + landedForMove.gstPerPiece))
      );
      if (totalExpenseAmount > 0) {
        createdExpense = await SalonExpense.create({
          tenantId,
          branchId: prodBranch,
          expenseId: generateSalonCode('EXP-SLN'),
          title: `Restock: ${product.name} (+${actualDelta} ${product.unitOfMeasure || 'pcs'})`,
          category: 'Salon Supplies & Products',
          amount: totalExpenseAmount,
          paymentMethod: ['upi', 'bank_transfer', 'cash', 'card', 'petty_cash'].includes(paymentMethod)
            ? paymentMethod
            : 'bank_transfer',
          paidTo: (supplierName || product.supplierName || product.brand || 'Wholesale Vendor').trim(),
          invoiceRefNumber: notes ? String(notes).trim() : product.sku,
          expenseDate: new Date(),
          status: 'paid',
          stockMovementId: String(ledgerEntry._id),
          notes: `Auto-logged from Inventory stock receipt (${product.sku} @ ₹${parsedUnitCost}/pc).`,
        });
      }
    }

    await refreshServicesProductLoadForProduct(tenantId, prodBranch, String(refreshedProduct._id)).catch(() => {});

    return res.status(200).json({
      success: true,
      product: refreshedProduct,
      movement: ledgerEntry,
      expense: createdExpense,
      message: `Stock updated to ${finalStock} (${cleanReason})`,
    });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /products/:id/stock error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/products/:id
 * Soft delete / deactivate product.
 */
router.delete('/products/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    const deactivated = await SalonProduct.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: id } }),
      { $set: { isActive: false } },
      { new: true }
    );

    if (!deactivated) {
      return res.status(404).json({ success: false, error: 'Product not found.' });
    }

    return res.status(200).json({ success: true, message: 'Product deactivated successfully.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /products/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/invoices
 * Fetch salon invoices with search and status filtering.
 */
router.get('/invoices', blockExplicitSalonPersonas(['stylist']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedInvoicesIfEmpty(tenantId);

    const { status, search, paymentMethod, startDate, endDate, sort } = req.query;
    const extra: Record<string, any> = {};

    if (status && status !== 'all') {
      extra.status = status;
    }

    if (paymentMethod && paymentMethod !== 'all') {
      extra.paymentMethod = paymentMethod;
    }

    if (startDate || endDate) {
      const dateCond: Record<string, Date> = {};
      if (startDate) {
        const sStr = String(startDate).trim();
        const sIsIso = /^\d{4}-\d{2}-\d{2}$/.test(sStr);
        const sParsed = sIsIso ? null : new Date(sStr);
        if (sIsIso || (sParsed && !Number.isNaN(sParsed.getTime()))) {
          dateCond.$gte = getIstDayBounds(sIsIso ? sStr : sParsed!).start;
        }
      }
      if (endDate) {
        const eStr = String(endDate).trim();
        const eIsIso = /^\d{4}-\d{2}-\d{2}$/.test(eStr);
        const eParsed = eIsIso ? null : new Date(eStr);
        if (eIsIso || (eParsed && !Number.isNaN(eParsed.getTime()))) {
          dateCond.$lte = getIstDayBounds(eIsIso ? eStr : eParsed!).end;
        }
      }
      if (Object.keys(dateCond).length > 0) {
        extra.$or = [{ paidAt: dateCond }, { createdAt: dateCond }];
      }
    }

    let searchOr: any[] | undefined;
    if (search) {
      const q = escapeRegex(String(search));
      searchOr = [
        { clientName: { $regex: q, $options: 'i' } },
        { clientPhone: { $regex: q, $options: 'i' } },
        { invoiceId: { $regex: q, $options: 'i' } },
        { 'lineItems.name': { $regex: q, $options: 'i' } }
      ];
    }

    let sortStage: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === 'amount_desc') sortStage = { totalAmount: -1, createdAt: -1 };
    else if (sort === 'amount_asc') sortStage = { totalAmount: 1, createdAt: -1 };
    else if (sort === 'client_asc') sortStage = { clientName: 1, createdAt: -1 };

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const [rawInvoices, defaultSnapshot] = await Promise.all([
      SalonInvoice.find(filter).sort(sortStage).lean(),
      resolveSalonInvoiceSnapshot(tenantId, branchId),
    ]);
    const publicBaseUrl = getPublicAppBaseUrl(req);
    const enrichedInvoices = rawInvoices.map((inv: any) => ({
      ...inv,
      salonSnapshot: inv.salonSnapshot?.branchName ? inv.salonSnapshot : defaultSnapshot,
      paymentLinkUrl:
        inv.paymentLinkUrl ||
        appendPublicLinkToken(`${publicBaseUrl}/pay/salon/${String(inv._id)}`, {
          scope: 'salon_invoice',
          resourceId: String(inv._id),
          tenantId: String(inv.tenantId || tenantId),
        }),
    }));
    const invoices = await attachClientMembershipTiers(tenantId, enrichedInvoices);
    return res.status(200).json({ success: true, invoices });
  } catch (err: any) {
    console.error('[SalonRouter] GET /invoices error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

async function seedCouponsIfEmpty(tenantId: string, branchId?: string) {
  const memoKey = `${tenantId}:${branchId || 'all'}`;
  if (isSeedCheckMemoizedNonEmpty('coupons', memoKey)) return;
  const filter = await buildSalonFilter(tenantId, { branchId });
  const existingCount = await SalonCoupon.countDocuments(filter);
  markSeedCheckNonEmpty('coupons', memoKey);
  if (existingCount > 0) return;

  const settings = await getOrCreateSalonSettings(tenantId, branchId);
  const settingsCoupons = Array.isArray(settings?.coupons) ? settings.coupons : [];
  const effectiveBranch = branchId && branchId !== 'all' ? branchId : 'main';

  const starterMap = new Map<string, Partial<ISalonCoupon>>();
  for (const sc of settingsCoupons) {
    const code = String((sc as any).code || '').trim().toUpperCase();
    if (!code) continue;
    starterMap.set(code, {
      code,
      title:
        code === 'WELCOME10'
          ? 'New Client Welcome Offer'
          : code === 'THARO500'
          ? 'Flat ₹500 Privilege'
          : code === 'VIP20'
          ? 'VIP 20% Off'
          : code,
      description:
        code === 'WELCOME10'
          ? '10% off first visit or package'
          : code === 'THARO500'
          ? 'Flat ₹500 off bills ₹1,500+'
          : 'Promotional discount',
      type: (sc as any).type === 'fixed' ? 'fixed' : 'percentage',
      value: Math.max(0, Number((sc as any).value) || 10),
      maxDiscountAmount: code === 'VIP20' ? 1500 : 0,
      minSubtotal: Math.max(0, Number((sc as any).minSubtotal) || 0),
      applicableTo: 'all',
      validFrom: '',
      validUntil: '',
      perUserLimit: code === 'WELCOME10' ? 1 : code === 'VIP20' ? 2 : 0,
      totalMaxUses: 0,
      usedCount: 0,
      active: (sc as any).active !== false,
    });
  }

  if (!starterMap.has('PKG15')) {
    starterMap.set('PKG15', {
      code: 'PKG15',
      title: 'Package Bundle 15% Off',
      description: '15% savings on Salon Packages & Multi-Session Passes (up to ₹1,500)',
      type: 'percentage',
      value: 15,
      maxDiscountAmount: 1500,
      minSubtotal: 2000,
      applicableTo: 'packages',
      validFrom: '',
      validUntil: '',
      perUserLimit: 1,
      totalMaxUses: 100,
      usedCount: 0,
      active: true,
    });
  }

  const docs = Array.from(starterMap.values()).map(item => ({
    ...item,
    tenantId,
    branchId: effectiveBranch,
    redemptions: [],
  }));

  if (docs.length > 0) {
    await SalonCoupon.insertMany(docs, { ordered: false }).catch(() => {});
  }
}

function getCouponScopeLabel(scope: CouponApplicableScope): string {
  switch (scope) {
    case 'packages':
      return 'packages & passes';
    case 'services':
      return 'salon services';
    case 'retail':
      return 'retail products';
    default:
      return 'all items';
  }
}

async function evaluateAndValidateSalonCoupon({
  tenantId,
  branchId,
  code,
  subtotal,
  clientId,
  clientPhone,
  itemTypes,
  lineItems,
}: {
  tenantId: string;
  branchId?: string;
  code: string;
  subtotal: number;
  clientId?: string;
  clientPhone?: string;
  itemTypes?: string[];
  lineItems?: Array<{ itemType?: string; totalPrice?: number }>;
}): Promise<
  | {
      valid: true;
      coupon: ISalonCoupon;
      discountAmount: number;
      eligibleSubtotal: number;
      matchedItemType: 'service' | 'product' | 'package' | null;
      clientUses: number;
      remainingGlobalUses: number | null;
    }
  | { valid: false; status: number; error: string }
> {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!normalizedCode) {
    return { valid: false, status: 400, error: 'Promo code is required.' };
  }

  await seedCouponsIfEmpty(tenantId, branchId);
  const couponFilter = await buildSalonFilter(tenantId, {
    branchId,
    extra: { code: normalizedCode },
  });
  const coupon: ISalonCoupon | null = await SalonCoupon.findOne(couponFilter);

  if (!coupon) {
    return { valid: false, status: 404, error: `Promo code "${normalizedCode}" was not found.` };
  }
  if (!coupon.active) {
    return { valid: false, status: 400, error: `Promo code "${normalizedCode}" is currently paused.` };
  }

  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  if (coupon.validFrom && todayIso < coupon.validFrom) {
    return {
      valid: false,
      status: 400,
      error: `Promo code "${normalizedCode}" starts on ${coupon.validFrom}.`,
    };
  }
  if (coupon.validUntil && todayIso > coupon.validUntil) {
    return {
      valid: false,
      status: 400,
      error: `Promo code "${normalizedCode}" expired on ${coupon.validUntil}.`,
    };
  }

  if (Array.isArray(coupon.validDaysOfWeek) && coupon.validDaysOfWeek.length > 0) {
    const allowedDays = coupon.validDaysOfWeek
      .map((d: any) => Number(d))
      .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6);
    if (allowedDays.length > 0) {
      const istDow = new Date(`${todayIso}T12:00:00Z`).getUTCDay();
      if (!allowedDays.includes(istDow)) {
        return {
          valid: false,
          status: 400,
          error: `Promo code "${normalizedCode}" is only valid on scheduled Happy Hour days.`,
        };
      }
    }
  }

  if (coupon.firstVisitOnly) {
    const cleanPhoneFv = normalizeIndianPhone(String(clientPhone || '')) || String(clientPhone || '').trim();
    const rawDigitsFv = cleanPhoneFv.replace(/\D/g, '');
    const isPlaceholderFv = !rawDigitsFv || rawDigitsFv === '9800000000' || rawDigitsFv === '919800000000';
    if (!clientId && isPlaceholderFv) {
      return {
        valid: false,
        status: 400,
        error: `Select a CRM client or enter client phone to verify ${normalizedCode} (first-visit offer).`,
      };
    }
    const fvScope = await getTenantQueryValue(tenantId);
    const [existingVisitsClient, priorPaidInvoice] = await Promise.all([
      clientId && mongoose.Types.ObjectId.isValid(String(clientId))
        ? SalonClient.findOne({ _id: clientId, tenantId: fvScope }).select('totalVisits').lean()
        : SalonClient.findOne({ tenantId: fvScope, phone: cleanPhoneFv }).select('totalVisits').lean(),
      SalonInvoice.findOne({
        tenantId: fvScope,
        status: 'paid',
        ...(clientId && mongoose.Types.ObjectId.isValid(String(clientId))
          ? { $or: [{ clientId: String(clientId) }, ...(cleanPhoneFv ? [{ clientPhone: cleanPhoneFv }] : [])] }
          : { clientPhone: cleanPhoneFv }),
      })
        .select('_id')
        .lean(),
    ]);
    if (Number((existingVisitsClient as any)?.totalVisits || 0) > 0 || Boolean(priorPaidInvoice)) {
      return {
        valid: false,
        status: 400,
        error: `Promo code "${normalizedCode}" is valid exclusively for first-visit clients.`,
      };
    }
  }

  const scope = (coupon.applicableTo || 'all') as CouponApplicableScope;
  const matchedItemType: 'service' | 'product' | 'package' | null =
    scope === 'packages'
      ? 'package'
      : scope === 'services'
      ? 'service'
      : scope === 'retail'
      ? 'product'
      : null;

  let eligibleSubtotal = Math.max(0, Number(subtotal) || 0);
  if (scope !== 'all') {
    if (Array.isArray(lineItems) && lineItems.length > 0) {
      const scopedLines = lineItems.filter(
        (li) => String(li?.itemType || 'service').toLowerCase() === matchedItemType
      );
      if (scopedLines.length === 0) {
        return {
          valid: false,
          status: 400,
          error: `Promo code "${normalizedCode}" applies only to ${getCouponScopeLabel(scope)}.`,
        };
      }
      eligibleSubtotal = round2(
        scopedLines.reduce((sum, li) => sum + Math.max(0, Number(li?.totalPrice || 0)), 0)
      );
    } else if (Array.isArray(itemTypes) && itemTypes.length > 0) {
      const normalizedTypes = itemTypes.map((t) => String(t).toLowerCase());
      if (!normalizedTypes.includes(matchedItemType!)) {
        return {
          valid: false,
          status: 400,
          error: `Promo code "${normalizedCode}" applies only to ${getCouponScopeLabel(scope)}.`,
        };
      }
    }
  } else if (Array.isArray(lineItems) && lineItems.length > 0) {
    eligibleSubtotal = round2(
      lineItems.reduce((sum, li) => sum + Math.max(0, Number(li?.totalPrice || 0)), 0)
    );
  }

  if (coupon.minSubtotal && eligibleSubtotal < coupon.minSubtotal) {
    return {
      valid: false,
      status: 400,
      error: `Minimum amount of ₹${coupon.minSubtotal.toLocaleString('en-IN')} on ${scope === 'all' ? 'cart' : getCouponScopeLabel(scope)} required for ${normalizedCode}.`,
    };
  }

  const totalMaxUses = Math.max(0, Number(coupon.totalMaxUses) || 0);
  const usedCount = Math.max(0, Number(coupon.usedCount) || 0);
  if (totalMaxUses > 0 && usedCount >= totalMaxUses) {
    return {
      valid: false,
      status: 400,
      error: `Promo code "${normalizedCode}" has reached its maximum usage limit (${usedCount}/${totalMaxUses}).`,
    };
  }

  const perUserLimit = Math.max(0, Number(coupon.perUserLimit) || 0);
  const rawPhoneDigits = String(clientPhone || '').replace(/\D/g, '');
  const cleanPhone = normalizeIndianPhone(String(clientPhone || '')) || String(clientPhone || '').trim();
  const isPlaceholderWalkIn =
    !rawPhoneDigits || rawPhoneDigits === '9800000000' || rawPhoneDigits === '919800000000';

  let clientUses = 0;
  if (perUserLimit > 0) {
    if (!clientId && isPlaceholderWalkIn) {
      return {
        valid: false,
        status: 400,
        error: `Select a CRM client or enter client phone to verify ${normalizedCode} (${perUserLimit}x per-client limit).`,
      };
    }
    const redemptions = Array.isArray(coupon.redemptions) ? coupon.redemptions : [];
    clientUses = redemptions.filter(r => {
      if (clientId && r.clientId && String(r.clientId) === String(clientId)) return true;
      if (cleanPhone && r.clientPhone) {
        const rClean = normalizeIndianPhone(r.clientPhone) || r.clientPhone;
        return rClean === cleanPhone;
      }
      return false;
    }).length;

    if (clientUses >= perUserLimit) {
      return {
        valid: false,
        status: 400,
        error: `Client has already used ${normalizedCode} (${clientUses}/${perUserLimit} allowed per client).`,
      };
    }
  }

  let discountAmount =
    coupon.type === 'percentage'
      ? Math.round(((eligibleSubtotal * Number(coupon.value || 0)) / 100) * 100) / 100
      : Math.max(0, Number(coupon.value) || 0);

  if (coupon.type === 'percentage' && coupon.maxDiscountAmount && coupon.maxDiscountAmount > 0) {
    discountAmount = Math.min(discountAmount, coupon.maxDiscountAmount);
  }
  discountAmount = Math.min(eligibleSubtotal, Math.max(0, discountAmount));

  return {
    valid: true,
    coupon,
    discountAmount,
    eligibleSubtotal,
    matchedItemType,
    clientUses,
    remainingGlobalUses: totalMaxUses > 0 ? Math.max(0, totalMaxUses - usedCount) : null,
  };
}

async function recordSalonCouponRedemption({
  tenantScope,
  couponId,
  clientId,
  clientPhone,
  clientName,
  invoiceId,
  discountAmount,
}: {
  tenantScope: any;
  couponId: string;
  clientId?: string;
  clientPhone: string;
  clientName?: string;
  invoiceId: string;
  discountAmount: number;
}): Promise<boolean> {
  if (!couponId || !invoiceId) return false;
  const cleanPhone = normalizeIndianPhone(clientPhone) || clientPhone;
  const updated = await SalonCoupon.findOneAndUpdate(
    {
      _id: couponId,
      tenantId: tenantScope,
      'redemptions.invoiceId': { $ne: invoiceId },
      $or: [
        { totalMaxUses: { $exists: false } },
        { totalMaxUses: { $lte: 0 } },
        { $expr: { $lt: [{ $ifNull: ['$usedCount', 0] }, '$totalMaxUses'] } },
      ],
    },
    {
      $inc: { usedCount: 1 },
      $push: {
        redemptions: {
          ...(clientId ? { clientId } : {}),
          clientPhone: cleanPhone,
          ...(clientName ? { clientName } : {}),
          invoiceId,
          discountAmount: Math.max(0, Number(discountAmount) || 0),
          redeemedAt: new Date(),
        },
      },
    },
    { new: true }
  );
  return Boolean(updated);
}

/**
 * POST /api/salon/invoices/validate-coupon
 * Validate promo code against SalonCoupon rules (dates, scope, total cap, per-client frequency).
 */
router.post(
  '/invoices/validate-coupon',
  requireSalonPlanFeature('couponsAndAutoTierDiscounts', 'Promo coupons & Happy Hour rules require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { code, subtotal, clientId, clientPhone, itemTypes, lineItems } = req.body;

    const result = await evaluateAndValidateSalonCoupon({
      tenantId,
      branchId,
      code,
      subtotal: Number(subtotal) || 0,
      clientId: clientId ? String(clientId) : undefined,
      clientPhone: clientPhone ? String(clientPhone) : undefined,
      itemTypes: Array.isArray(itemTypes) ? itemTypes : undefined,
      lineItems: Array.isArray(lineItems) ? lineItems : undefined,
    });

    if (!result.valid) {
      return res.status(result.status).json({ success: false, error: result.error });
    }

    const { coupon, discountAmount, clientUses, remainingGlobalUses } = result;
    return res.status(200).json({
      success: true,
      coupon: {
        _id: coupon._id,
        code: coupon.code,
        title: coupon.title,
        discountType: coupon.type,
        value: coupon.value,
        maxDiscountAmount: coupon.maxDiscountAmount || 0,
        minSubtotal: coupon.minSubtotal || 0,
        applicableTo: coupon.applicableTo || 'all',
        validFrom: coupon.validFrom || '',
        validUntil: coupon.validUntil || '',
        perUserLimit: coupon.perUserLimit || 0,
        totalMaxUses: coupon.totalMaxUses || 0,
        usedCount: coupon.usedCount || 0,
        discountAmount,
        clientUses,
        remainingGlobalUses,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/invoices
 * Complete POS Checkout, create invoice, deduct product inventory, and update client CRM loyalty.
 */
router.post('/invoices', blockExplicitSalonPersonas(['stylist', 'accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    let branchId = normalizeSalonBranchId(extractBranchId(req));
    if (branchId === 'all') {
      const callerUser = (req as any).user;
      const callerOr: any[] = [];
      if (callerUser?.userId) callerOr.push({ userId: String(callerUser.userId) });
      if (callerUser?.email) callerOr.push({ email: String(callerUser.email).trim().toLowerCase() });
      let resolvedBranch: string | null = null;
      if (callerOr.length > 0) {
        const tScope = await getTenantQueryValue(tenantId);
        const callerStaff: any = await SalonStaff.findOne({ tenantId: tScope, isActive: true, $or: callerOr })
          .select('branchId')
          .lean();
        if (callerStaff?.branchId && callerStaff.branchId !== 'all') {
          resolvedBranch = normalizeSalonBranchId(String(callerStaff.branchId));
        }
      }
      if (
        !resolvedBranch &&
        callerUser?.userId &&
        mongoose.Types.ObjectId.isValid(tenantId) &&
        mongoose.Types.ObjectId.isValid(String(callerUser.userId))
      ) {
        const mem: any = await Membership.findOne({
          tenantId,
          userId: callerUser.userId,
          status: 'active',
        })
          .select('subEntityId')
          .lean();
        if (mem?.subEntityId && mem.subEntityId !== 'all') {
          resolvedBranch = normalizeSalonBranchId(String(mem.subEntityId));
        }
      }
      branchId = resolvedBranch || 'main';
    }
    const {
      clientId,
      appointmentId,
      clientName,
      clientPhone,
      clientEmail,
      clientGstin,
      lineItems,
      subtotal,
      discountType,
      discountValue,
      discountAmount,
      couponCode,
      giftCardCode,
      giftCardAmount,
      taxPercentage,
      cgstAmount,
      sgstAmount,
      totalAmount,
      paymentMethod,
      splitDetails,
      status: requestedStatus,
      sendWhatsApp,
      notes
    } = req.body;

    if (!clientName || !clientPhone || !lineItems || lineItems.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Client details and at least one line item are required for checkout.'
      });
    }

    const effectiveStatus: 'paid' | 'pending' | 'draft' =
      requestedStatus === 'pending' || requestedStatus === 'draft' ? requestedStatus : 'paid';
    const isPending = effectiveStatus !== 'paid';

    const tenantScope = await getTenantQueryValue(tenantId);
    const normalizedPhone = normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim();
    const callerRole = String((req as any).user?.role || '').toUpperCase();
    const allowPriceOverride =
      Boolean(req.body?.adminPriceOverride) &&
      ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'].includes(callerRole);

    // Resolve authoritative Staff, Service, Product & Package metadata onto invoice line items
    const [invStaffDocs, invServiceDocs, invProductDocs, invPackageDocs, salonSnapshot, invSettings, effPosPolicy] = await Promise.all([
      SalonStaff.find(await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }))
        .select('_id name commissionRate productCommissionRate commissionRules')
        .lean(),
      SalonService.find(await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }))
        .select('_id name category price costPrice productLoadCost gstRate taxInclusive hsnSac')
        .lean(),
      SalonProduct.find(await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } }))
        .select('_id name category commissionRate hsnCode gstRate taxInclusive mrp sellingPrice price costPrice')
        .lean(),
      SalonPackageTemplate.find(await buildSalonFilter(tenantId, { branchId }))
        .select('_id name category price sessionsCount validityDays description')
        .lean(),
      resolveSalonInvoiceSnapshot(tenantId, branchId),
      getResolvedInventorySettings(tenantId, branchId),
      resolveEffectiveSalonPolicy(tenantId, branchId),
    ]);
    const invStaffById = new Map<string, any>();
    const invStaffByName = new Map<string, any>();
    invStaffDocs.forEach((s: any) => {
      invStaffById.set(String(s._id), s);
      if (s.name) invStaffByName.set(String(s.name).trim().toLowerCase(), s);
    });
    const invSvcById = new Map<string, any>();
    const invSvcByName = new Map<string, any>();
    invServiceDocs.forEach((sv: any) => {
      invSvcById.set(String(sv._id), sv);
      if (sv.name) invSvcByName.set(String(sv.name).trim().toLowerCase(), sv);
    });
    const invProdById = new Map<string, any>();
    const invProdByName = new Map<string, any>();
    invProductDocs.forEach((pr: any) => {
      invProdById.set(String(pr._id), pr);
      if (pr.name) invProdByName.set(String(pr.name).trim().toLowerCase(), pr);
    });
    const invPkgById = new Map<string, any>();
    const invPkgByName = new Map<string, any>();
    invPackageDocs.forEach((pk: any) => {
      invPkgById.set(String(pk._id), pk);
      if (pk.name) invPkgByName.set(String(pk.name).trim().toLowerCase(), pk);
    });

    const baseLineItems = (Array.isArray(lineItems) ? lineItems : []).map((li: any) => {
      const qty = Math.max(1, Math.round(Number(li.quantity) || 1));
      const matchedStaff =
        (li.staffId ? invStaffById.get(String(li.staffId)) : undefined) ||
        (li.staffName ? invStaffByName.get(String(li.staffName).trim().toLowerCase()) : undefined);
      if (li.itemType === 'product') {
        const matchedProd =
          (li.itemId ? invProdById.get(String(li.itemId)) : undefined) ||
          (li.name ? invProdByName.get(String(li.name).trim().toLowerCase()) : undefined);
        const effRate = resolveProductRetailCommissionRate(
          matchedProd,
          li.commissionRate ?? matchedStaff?.productCommissionRate ?? null
        );
        const authoritativeUnitPrice =
          matchedProd && !allowPriceOverride
            ? Math.max(0, Number(matchedProd.sellingPrice || matchedProd.price || matchedProd.mrp || 0))
            : Math.max(0, Number(li.unitPrice ?? (Number(li.totalPrice || 0) / qty)) || 0);
        const lineTotalVal = round2(authoritativeUnitPrice * qty);
        const skuGst =
          matchedProd?.gstRate !== undefined && Number.isFinite(Number(matchedProd.gstRate))
            ? Number(matchedProd.gstRate)
            : li.gstRate !== undefined && Number.isFinite(Number(li.gstRate))
            ? Number(li.gstRate)
            : Number(invSettings.defaultGstRate);
        const skuInclusive =
          li.taxInclusive !== undefined
            ? Boolean(li.taxInclusive)
            : matchedProd?.taxInclusive !== undefined
            ? matchedProd.taxInclusive !== false
            : Boolean(effPosPolicy.taxInclusiveDefault);
        const skuMrp = Number(matchedProd?.mrp || matchedProd?.price || li.mrp || authoritativeUnitPrice);

        return {
          ...li,
          itemType: 'product',
          itemId: li.itemId || (matchedProd?._id ? String(matchedProd._id) : 'product'),
          quantity: qty,
          unitPrice: authoritativeUnitPrice,
          totalPrice: lineTotalVal,
          hsnSac: li.hsnSac || matchedProd?.hsnCode || invSettings.defaultHsnCode,
          gstRate: skuGst,
          taxInclusive: skuInclusive,
          mrp: skuMrp,
          unitCostSnapshot: Number(matchedProd?.costPrice || 0),
          ...(matchedStaff?._id && !li.staffId ? { staffId: String(matchedStaff._id) } : {}),
          commissionRate: effRate,
        };
      }
      if (li.itemType === 'package') {
        const matchedPkg =
          (li.itemId ? invPkgById.get(String(li.itemId)) : undefined) ||
          (li.name ? invPkgByName.get(String(li.name).trim().toLowerCase()) : undefined);
        const authoritativeUnitPrice =
          matchedPkg && !allowPriceOverride
            ? Math.max(0, Number(matchedPkg.price || 0))
            : Math.max(0, Number(li.unitPrice ?? (Number(li.totalPrice || 0) / qty)) || 0);
        const lineTotalVal = round2(authoritativeUnitPrice * qty);
        const effCategory = li.category || matchedPkg?.category || 'Package Pass';
        const effRate = resolveStaffServiceCommissionRate(matchedStaff, {
          itemId: li.itemId ? String(li.itemId) : matchedPkg?._id ? String(matchedPkg._id) : undefined,
          itemName: li.name,
          category: effCategory,
        });
        return {
          ...li,
          itemType: 'package',
          itemId: li.itemId || (matchedPkg?._id ? String(matchedPkg._id) : 'package'),
          quantity: qty,
          unitPrice: authoritativeUnitPrice,
          totalPrice: lineTotalVal,
          category: effCategory,
          gstRate:
            li.gstRate !== undefined && Number.isFinite(Number(li.gstRate))
              ? Number(li.gstRate)
              : undefined,
          taxInclusive: li.taxInclusive !== undefined ? Boolean(li.taxInclusive) : Boolean(effPosPolicy.taxInclusiveDefault),
          sessionsCount: Number(li.sessionsCount || matchedPkg?.sessionsCount || 3),
          validityDays: Number(li.validityDays || matchedPkg?.validityDays || 90),
          packageDescription: li.packageDescription || matchedPkg?.description || '',
          hsnSac: li.hsnSac || '999721',
          ...(matchedStaff?._id && !li.staffId ? { staffId: String(matchedStaff._id) } : {}),
          commissionRate: effRate,
        };
      }
      const matchedSvc =
        (li.itemId ? invSvcById.get(String(li.itemId)) : undefined) ||
        (li.name ? invSvcByName.get(String(li.name).trim().toLowerCase()) : undefined);
      const authoritativeUnitPrice =
        matchedSvc && !allowPriceOverride
          ? Math.max(0, Number(matchedSvc.price || 0))
          : Math.max(0, Number(li.unitPrice ?? (Number(li.totalPrice || 0) / qty)) || 0);
      const lineTotalVal = round2(authoritativeUnitPrice * qty);
      const effCategory =
        li.category && li.category !== 'General' ? li.category : matchedSvc?.category || li.category || '';
      const effRate = resolveStaffServiceCommissionRate(matchedStaff, {
        itemId: li.itemId ? String(li.itemId) : matchedSvc?._id ? String(matchedSvc._id) : undefined,
        itemName: li.name,
        category: effCategory,
      });
      return {
        ...li,
        itemType: 'service',
        itemId: li.itemId || (matchedSvc?._id ? String(matchedSvc._id) : 'service'),
        quantity: qty,
        unitPrice: authoritativeUnitPrice,
        totalPrice: lineTotalVal,
        category: effCategory || 'General',
        gstRate:
          li.gstRate !== undefined && Number.isFinite(Number(li.gstRate))
            ? Number(li.gstRate)
            : matchedSvc?.gstRate !== undefined && Number.isFinite(Number(matchedSvc.gstRate))
            ? Number(matchedSvc.gstRate)
            : undefined,
        taxInclusive:
          li.taxInclusive !== undefined
            ? Boolean(li.taxInclusive)
            : matchedSvc?.taxInclusive !== undefined
            ? Boolean(matchedSvc.taxInclusive)
            : Boolean(effPosPolicy.taxInclusiveDefault),
        hsnSac: li.hsnSac || matchedSvc?.hsnSac || '999721',
        unitCostSnapshot: Number(matchedSvc?.productLoadCost || matchedSvc?.costPrice || 0),
        ...(matchedStaff?._id && !li.staffId ? { staffId: String(matchedStaff._id) } : {}),
        commissionRate: effRate,
      };
    });

    const computedSubtotal = round2(
      baseLineItems.reduce((sum: number, li: any) => sum + Math.max(0, Number(li.totalPrice || 0)), 0)
    );

    let verifiedCoupon: ISalonCoupon | null = null;
    let couponMatchedItemType: 'service' | 'product' | 'package' | null = null;
    let verifiedDiscountAmount = 0;

    if (couponCode && String(couponCode).trim()) {
      const couponTierCaps = await loadSalonTenantCapabilities(tenantId);
      if (!couponTierCaps.features.couponsAndAutoTierDiscounts) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'couponsAndAutoTierDiscounts',
          currentTier: couponTierCaps.id,
          requiredTier: 'pro',
          error: 'Applying promo coupons requires Salon Pro or higher.',
        });
      }
      const couponCheck = await evaluateAndValidateSalonCoupon({
        tenantId,
        branchId,
        code: String(couponCode),
        subtotal: computedSubtotal,
        clientId: clientId ? String(clientId) : undefined,
        clientPhone: normalizedPhone,
        itemTypes: baseLineItems.map((li: any) => String(li.itemType || 'service')),
        lineItems: baseLineItems,
      });
      if (!couponCheck.valid) {
        return res.status(couponCheck.status).json({ success: false, error: couponCheck.error });
      }
      verifiedCoupon = couponCheck.coupon;
      couponMatchedItemType = couponCheck.matchedItemType;
      verifiedDiscountAmount = couponCheck.discountAmount;
    } else {
      const requestedDiscType = discountType === 'percentage' ? 'percentage' : 'fixed';
      if (requestedDiscType === 'percentage' && discountValue !== undefined && Number(discountValue) > 0) {
        const pctVal = Math.min(100, Math.max(0, Number(discountValue) || 0));
        verifiedDiscountAmount = round2((computedSubtotal * pctVal) / 100);
      } else {
        verifiedDiscountAmount = Math.min(
          computedSubtotal,
          Math.max(0, round2(Number(discountAmount) || 0))
        );
      }

      // Automatic Membership Tier Discount when no promo coupon or manual discount was supplied
      if (verifiedDiscountAmount <= 0 && computedSubtotal > 0) {
        const tierLookupClient: any =
          clientId && mongoose.Types.ObjectId.isValid(String(clientId))
            ? await SalonClient.findOne({ _id: clientId, tenantId: tenantScope }).select('membershipTier').lean()
            : await SalonClient.findOne({ tenantId: tenantScope, phone: normalizedPhone }).select('membershipTier').lean();
        const tierKey = String(tierLookupClient?.membershipTier || '').trim().toLowerCase();
        const autoTierPct =
          tierKey === 'silver' || tierKey === 'gold' || tierKey === 'platinum'
            ? Number(effPosPolicy.tierAutoDiscounts?.[tierKey] || 0)
            : 0;
        if (autoTierPct > 0) {
          verifiedDiscountAmount = round2((computedSubtotal * Math.min(100, autoTierPct)) / 100);
        }
      } else if (verifiedDiscountAmount > 0 && computedSubtotal > 0) {
        // Enforce role-based manual discount cap (Admins bypass cap)
        const roleCapPct =
          callerRole === 'SUPER_ADMIN' || callerRole === 'TENANT_ADMIN'
            ? 100
            : callerRole === 'MANAGER'
            ? Number(effPosPolicy.roleMaxDiscountPct?.manager ?? 30)
            : Number(effPosPolicy.roleMaxDiscountPct?.cashier ?? 10);
        const requestedDiscountPct = round2((verifiedDiscountAmount / computedSubtotal) * 100);
        if (requestedDiscountPct > roleCapPct + 0.01) {
          return res.status(403).json({
            success: false,
            code: 'ROLE_DISCOUNT_LIMIT_EXCEEDED',
            error: `Discount of ${requestedDiscountPct}% exceeds maximum ${roleCapPct}% allowed for ${callerRole || 'cashier'}.`,
          });
        }
      }
    }

    // Pro-rata discount allocation strictly across matching scope items (or all items if unscoped) + GST after discount
    const salonStateMatch = String(salonSnapshot?.gstin || '').trim().match(/^(\d{2})/);
    const clientStateMatch = String(clientGstin || '').trim().match(/^(\d{2})/);
    const isInterState =
      req.body?.isInterState === true ||
      Boolean(salonStateMatch && clientStateMatch && salonStateMatch[1] !== clientStateMatch[1]);

    const applyGst = req.body?.applyGst !== false && Number(taxPercentage) !== 0;
    const reqFallbackGst =
      taxPercentage !== undefined && Number.isFinite(Number(taxPercentage)) && Number(taxPercentage) > 0
        ? Number(taxPercentage)
        : Number(invSettings.defaultGstRate ?? effPosPolicy.defaultGstSlab ?? 18);

    const discountEligibleIndexes: number[] = [];
    baseLineItems.forEach((li: any, idx: number) => {
      if (!couponMatchedItemType || li.itemType === couponMatchedItemType) {
        discountEligibleIndexes.push(idx);
      }
    });
    const discountEligibleBase = round2(
      discountEligibleIndexes.reduce((sum, idx) => sum + Number(baseLineItems[idx].totalPrice || 0), 0)
    );
    let remainingDiscToAllocate = round2(Math.min(discountEligibleBase, verifiedDiscountAmount));

    let totalTaxableAmount = 0;
    let totalGstAmount = 0;

    const resolvedLineItems = baseLineItems.map((li: any, idx: number) => {
      const eligiblePos = discountEligibleIndexes.indexOf(idx);
      let lineDiscount = 0;
      if (eligiblePos >= 0 && discountEligibleBase > 0 && remainingDiscToAllocate > 0) {
        if (eligiblePos === discountEligibleIndexes.length - 1) {
          lineDiscount = round2(Math.min(Number(li.totalPrice || 0), remainingDiscToAllocate));
        } else {
          lineDiscount = round2(
            Math.min(
              Number(li.totalPrice || 0),
              (verifiedDiscountAmount * Number(li.totalPrice || 0)) / discountEligibleBase
            )
          );
          remainingDiscToAllocate = round2(Math.max(0, remainingDiscToAllocate - lineDiscount));
        }
      }

      const afterDisc = round2(Math.max(0, Number(li.totalPrice || 0) - lineDiscount));
      const effectiveLineGstRate = !applyGst
        ? 0
        : li.gstRate !== undefined && Number.isFinite(Number(li.gstRate))
        ? Math.max(0, Number(li.gstRate))
        : reqFallbackGst;
      const lineInclusive = li.itemType === 'product' ? Boolean(li.taxInclusive) : Boolean(li.taxInclusive);
      const taxBreak = extractTaxBreakdown(afterDisc, effectiveLineGstRate, lineInclusive);

      const lineIgst = isInterState ? taxBreak.gstAmount : 0;
      const lineCgst = isInterState ? 0 : round2(taxBreak.gstAmount / 2);
      const lineSgst = isInterState ? 0 : round2(taxBreak.gstAmount - lineCgst);

      totalTaxableAmount = round2(totalTaxableAmount + taxBreak.netExTax);
      totalGstAmount = round2(totalGstAmount + taxBreak.gstAmount);

      return {
        ...li,
        gstRate: effectiveLineGstRate,
        discountAmount: lineDiscount,
        netTaxableAmount: taxBreak.netExTax,
        cgstAmount: lineCgst,
        sgstAmount: lineSgst,
        igstAmount: lineIgst,
      };
    });

    const computedIgstAmount = isInterState ? totalGstAmount : 0;
    const computedCgstAmount = isInterState ? 0 : round2(totalGstAmount / 2);
    const computedSgstAmount = isInterState ? 0 : round2(totalGstAmount - computedCgstAmount);
    const rawNumericTotal = round2(totalTaxableAmount + computedIgstAmount + computedCgstAmount + computedSgstAmount);
    const effectiveInvMethod = isPending ? (paymentMethod || 'online_link') : (paymentMethod || 'upi');
    const numericTotal =
      effPosPolicy.roundOffCash && !isPending && effectiveInvMethod === 'cash'
        ? Math.round(rawNumericTotal)
        : rawNumericTotal;
    const computedTaxPercentage = !applyGst
      ? 0
      : totalTaxableAmount > 0
      ? round2((totalGstAmount / totalTaxableAmount) * 100)
      : reqFallbackGst;

    // Validate Gift Card redemption if giftCardCode is supplied
    let cleanGiftCardCode: string | undefined;
    let appliedGiftCardAmount = 0;
    if (giftCardCode && String(giftCardCode).trim()) {
      cleanGiftCardCode = String(giftCardCode).trim().toUpperCase();
      const nowGc = new Date();
      const giftCardDoc: any = await SalonGiftCard.findOne({
        tenantId: tenantScope,
        code: cleanGiftCardCode,
      }).lean();
      if (!giftCardDoc) {
        return res.status(404).json({
          success: false,
          error: `Gift card "${cleanGiftCardCode}" not found.`,
          code: 'GIFT_CARD_NOT_FOUND',
        });
      }
      const posGcCaps = await loadSalonTenantCapabilities(tenantId);
      if (!posGcCaps.features.packagesAndGiftCards) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'packagesAndGiftCards',
          currentTier: posGcCaps.id,
          requiredTier: 'pro',
          error: 'Gift card redemption at POS requires Salon Pro or higher.',
        });
      }
      if (
        giftCardDoc.branchId &&
        branchId &&
        branchId !== 'all' &&
        normalizeSalonBranchId(String(giftCardDoc.branchId)) !== normalizeSalonBranchId(String(branchId)) &&
        !posGcCaps.features.crossBranchPackageRoaming
      ) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'crossBranchPackageRoaming',
          currentTier: posGcCaps.id,
          requiredTier: 'ultra',
          error: `Cross-branch gift card redemption (${giftCardDoc.branchId} -> ${branchId}) requires Salon Ultra.`,
        });
      }
      if (giftCardDoc.status === 'void' || giftCardDoc.status === 'redeemed') {
        return res.status(400).json({
          success: false,
          error: `Gift card "${cleanGiftCardCode}" is ${giftCardDoc.status}.`,
          code: 'GIFT_CARD_UNAVAILABLE',
        });
      }
      if (
        giftCardDoc.status === 'expired' ||
        (giftCardDoc.expiresAt && new Date(giftCardDoc.expiresAt).getTime() <= nowGc.getTime())
      ) {
        return res.status(400).json({
          success: false,
          error: `Gift card "${cleanGiftCardCode}" has expired.`,
          code: 'GIFT_CARD_EXPIRED',
        });
      }
      const availGcBal = round2(Number(giftCardDoc.remainingBalance || 0));
      if (availGcBal <= 0) {
        return res.status(400).json({
          success: false,
          error: `Gift card "${cleanGiftCardCode}" has zero remaining balance.`,
          code: 'GIFT_CARD_ZERO_BALANCE',
        });
      }
      const requestedGcAmt =
        giftCardAmount !== undefined && giftCardAmount !== null && String(giftCardAmount).trim() !== ''
          ? round2(Number(giftCardAmount))
          : Math.min(availGcBal, numericTotal);
      if (!Number.isFinite(requestedGcAmt) || requestedGcAmt <= 0) {
        return res.status(400).json({
          success: false,
          error: 'giftCardAmount must be a positive amount.',
          code: 'INVALID_GIFT_CARD_AMOUNT',
        });
      }
      if (requestedGcAmt > availGcBal) {
        return res.status(400).json({
          success: false,
          error: `Requested gift card amount (₹${requestedGcAmt}) exceeds remaining balance (₹${availGcBal}).`,
          code: 'GIFT_CARD_INSUFFICIENT_BALANCE',
        });
      }
      appliedGiftCardAmount = Math.min(requestedGcAmt, numericTotal);
    }

    const remainingAfterGiftCard = Math.max(0, round2(numericTotal - appliedGiftCardAmount));

    // Validate splitDetails >= 0 and summing to remaining balance due after gift card
    let sanitizedSplitDetails: { cash: number; card: number; upi: number; wallet: number } | undefined;
    if (paymentMethod === 'split') {
      if (!splitDetails || typeof splitDetails !== 'object') {
        return res.status(400).json({ success: false, error: 'splitDetails breakdown is required for split payments.' });
      }
      const cashAmt = Number(splitDetails.cash ?? 0);
      const cardAmt = Number(splitDetails.card ?? 0);
      const upiAmt = Number(splitDetails.upi ?? 0);
      const walletAmt = Number(splitDetails.wallet ?? 0);
      if (
        !Number.isFinite(cashAmt) || cashAmt < 0 ||
        !Number.isFinite(cardAmt) || cardAmt < 0 ||
        !Number.isFinite(upiAmt) || upiAmt < 0 ||
        !Number.isFinite(walletAmt) || walletAmt < 0
      ) {
        return res.status(400).json({ success: false, error: 'Split payment tender amounts must be non-negative numbers.' });
      }
      const splitSum = round2(cashAmt + cardAmt + upiAmt + walletAmt);
      if (!isPending && Math.abs(splitSum - remainingAfterGiftCard) > 0.5) {
        return res.status(400).json({
          success: false,
          error: `Split tender sum (₹${splitSum}) must equal remaining payable total (₹${remainingAfterGiftCard}).`,
          code: 'INVALID_SPLIT_TOTAL',
        });
      }
      sanitizedSplitDetails = {
        cash: round2(cashAmt),
        card: round2(cardAmt),
        upi: round2(upiAmt),
        wallet: round2(walletAmt),
      };
    }

    const walletDeduction =
      !isPending && paymentMethod === 'wallet'
        ? remainingAfterGiftCard
        : !isPending && paymentMethod === 'split' && sanitizedSplitDetails?.wallet
          ? sanitizedSplitDetails.wallet
          : 0;

    if (walletDeduction > 0) {
      const clientFilter = clientId && mongoose.Types.ObjectId.isValid(clientId)
        ? { _id: clientId, tenantId: tenantScope }
        : { phone: { $in: [normalizedPhone, clientPhone] }, tenantId: tenantScope };
      const walletClient = await SalonClient.findOne(clientFilter);
      if (!walletClient) {
        return res.status(404).json({ success: false, error: 'Client profile required for wallet deduction.' });
      }
      if ((walletClient.walletBalance || 0) < walletDeduction) {
        return res.status(400).json({
          success: false,
          error: `Insufficient client wallet balance (₹${(walletClient.walletBalance || 0).toLocaleString('en-IN')} available).`
        });
      }
    }

    const invoiceId = generateSalonCode('INV-SLN');
    const validAppointmentId =
      appointmentId && mongoose.Types.ObjectId.isValid(String(appointmentId))
        ? String(appointmentId)
        : undefined;

    if (effectiveStatus === 'paid') {
      const stockCheck = await validateRetailCheckoutAvailability({
        tenantId,
        branchId,
        lineItems: resolvedLineItems,
      });
      if (!stockCheck.ok) {
        return res.status(409).json({ success: false, error: stockCheck.error });
      }
    }

    let deductedGiftCardDoc: any = null;
    if (!isPending && cleanGiftCardCode && appliedGiftCardAmount > 0) {
      const gcNow = new Date();
      deductedGiftCardDoc = await SalonGiftCard.findOneAndUpdate(
        {
          tenantId: tenantScope,
          code: cleanGiftCardCode,
          status: 'active',
          remainingBalance: { $gte: appliedGiftCardAmount },
          $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: gcNow } }],
        },
        {
          $inc: { remainingBalance: -appliedGiftCardAmount },
          $push: {
            redemptions: {
              invoiceId,
              amount: appliedGiftCardAmount,
              redeemedAt: gcNow,
              clientId: clientId ? String(clientId) : undefined,
              clientPhone: normalizedPhone,
            },
          },
        },
        { new: true }
      );
      if (!deductedGiftCardDoc) {
        return res.status(409).json({
          success: false,
          error: `Gift card "${cleanGiftCardCode}" balance changed or became unavailable.`,
          code: 'GIFT_CARD_REDEEM_CONFLICT',
        });
      }
      const nextRemGc = round2(Math.max(0, Number(deductedGiftCardDoc.remainingBalance || 0)));
      deductedGiftCardDoc.remainingBalance = nextRemGc;
      if (nextRemGc <= 0) {
        deductedGiftCardDoc.remainingBalance = 0;
        deductedGiftCardDoc.status = 'redeemed';
      }
      await deductedGiftCardDoc.save();
    }

    const newInvoice = await SalonInvoice.create({
      tenantId,
      branchId,
      invoiceId,
      clientId,
      ...(validAppointmentId ? { appointmentId: validAppointmentId } : {}),
      clientName: String(clientName).trim(),
      clientPhone: normalizedPhone,
      clientEmail: clientEmail ? String(clientEmail).trim() : undefined,
      clientGstin: clientGstin ? String(clientGstin).trim().toUpperCase() : undefined,
      salonSnapshot,
      lineItems: resolvedLineItems,
      subtotal: computedSubtotal,
      discountType: discountType || 'fixed',
      discountValue: Number(discountValue) || 0,
      discountAmount: Math.max(0, round2(verifiedDiscountAmount)),
      couponCode: verifiedCoupon ? verifiedCoupon.code : couponCode,
      giftCardCode: cleanGiftCardCode,
      giftCardAmount: appliedGiftCardAmount,
      taxPercentage: computedTaxPercentage,
      cgstAmount: computedCgstAmount,
      sgstAmount: computedSgstAmount,
      igstAmount: computedIgstAmount,
      totalAmount: numericTotal,
      paymentMethod: isPending ? (paymentMethod || 'online_link') : (paymentMethod || 'upi'),
      splitDetails: !isPending ? sanitizedSplitDetails : undefined,
      status: effectiveStatus,
      ...(effectiveStatus === 'paid' ? { paidAt: new Date() } : {}),
      notes,
      whatsappReceiptSent: false
    });

    // Attach hosted public invoice & payment link URL
    const publicBaseUrl = getPublicAppBaseUrl(req);
    const paymentLinkUrl = appendPublicLinkToken(`${publicBaseUrl}/pay/salon/${newInvoice._id.toString()}`, {
      scope: 'salon_invoice',
      resourceId: newInvoice._id.toString(),
      tenantId: String(newInvoice.tenantId || tenantId),
    });
    newInvoice.paymentLinkUrl = paymentLinkUrl;
    await newInvoice.save();

    if (verifiedCoupon && effectiveStatus !== 'draft') {
      const recorded = await recordSalonCouponRedemption({
        tenantScope,
        couponId: String(verifiedCoupon._id),
        clientId: clientId ? String(clientId) : undefined,
        clientPhone: normalizedPhone,
        clientName: String(clientName).trim(),
        invoiceId: newInvoice.invoiceId,
        discountAmount: verifiedDiscountAmount,
      });
      if (!recorded && Number(verifiedCoupon.totalMaxUses || 0) > 0) {
        if (deductedGiftCardDoc && appliedGiftCardAmount > 0) {
          deductedGiftCardDoc.remainingBalance = Math.min(
            round2(Number(deductedGiftCardDoc.initialBalance || 0)),
            round2(Number(deductedGiftCardDoc.remainingBalance || 0) + appliedGiftCardAmount)
          );
          if (deductedGiftCardDoc.status === 'redeemed') {
            deductedGiftCardDoc.status = 'active';
          }
          deductedGiftCardDoc.redemptions = (deductedGiftCardDoc.redemptions || []).filter(
            (r: any) => String(r?.invoiceId || '') !== invoiceId
          );
          await deductedGiftCardDoc.save().catch(() => {});
        }
        await SalonInvoice.deleteOne({ _id: newInvoice._id, tenantId: tenantScope }).catch(() => {});
        return res.status(409).json({
          success: false,
          error: `Promo code "${verifiedCoupon.code}" has reached its maximum usage limit.`,
          code: 'COUPON_USAGE_LIMIT_REACHED',
        });
      }
    }

    let updatedAppointment: any = null;
    let enrolledPackages: any[] = [];
    if (effectiveStatus === 'paid') {
      const settled = await settleSalonInvoiceSideEffects({
        invoice: newInvoice,
        tenantId,
        branchId,
        walletDeduction,
      });
      updatedAppointment = settled.updatedAppointment;
      enrolledPackages = settled.enrolledPackages;
    }

    const shouldSendWhatsApp =
      sendWhatsApp === undefined ? Boolean(effPosPolicy.autoSendWhatsappReceipt) : sendWhatsApp === true;
    let whatsappDispatched = false;
    if (shouldSendWhatsApp) {
      try {
        const waText = buildSalonInvoiceWhatsAppMessage({
          invoice: newInvoice,
          salonName: salonSnapshot.branchName,
          salonAddress: salonSnapshot.address,
          salonGstin: salonSnapshot.gstin,
          paymentLinkUrl,
        });
        await dispatchSalonWhatsApp({
          tenantId,
          clientName: newInvoice.clientName,
          clientPhone: newInvoice.clientPhone,
          text: waText,
          sourceTag: isPending ? 'Online Payment Link' : 'POS Receipt',
        });
        newInvoice.whatsappReceiptSent = true;
        await newInvoice.save();
        whatsappDispatched = true;
      } catch (waErr) {
        console.warn('[SalonRouter] Auto WhatsApp dispatch warning on invoice create:', waErr);
      }
    }

    systemLogService.logInfo(
      'SALON',
      isPending ? 'SALON_ONLINE_INVOICE_CREATED' : 'SALON_POS_INVOICE_CREATED',
      `Created ${isPending ? 'online pending' : 'POS'} invoice ${newInvoice.invoiceId} for ${newInvoice.clientName} (INR ${newInvoice.totalAmount}).`,
      {
        tenantId,
        req,
        vertical: 'salon',
        target: { type: 'salon_invoice', id: newInvoice._id?.toString(), name: newInvoice.invoiceId },
        details: {
          paymentMethod: newInvoice.paymentMethod,
          totalAmount: newInvoice.totalAmount,
          status: newInvoice.status,
          enrolledPackagesCount: enrolledPackages.length,
          whatsappDispatched,
        }
      }
    );

    return res.status(201).json({
      success: true,
      invoice: newInvoice,
      paymentLinkUrl,
      whatsappDispatched,
      enrolledPackages,
      appointment: updatedAppointment
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /invoices error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/invoices/:id/send-whatsapp
 * Dispatch WhatsApp receipt or online payment link to the client and log in Message inbox.
 */
router.post(
  '/invoices/:id/send-whatsapp',
  blockExplicitSalonPersonas(['stylist', 'viewer']),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }
    const invoice: any = await SalonInvoice.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    const publicBaseUrl = getPublicAppBaseUrl(req);
    const paymentLinkUrl =
      invoice.paymentLinkUrl ||
      appendPublicLinkToken(`${publicBaseUrl}/pay/salon/${invoice._id.toString()}`, {
        scope: 'salon_invoice',
        resourceId: invoice._id.toString(),
        tenantId: String(invoice.tenantId || tenantId),
      });
    const salonSnap = invoice.salonSnapshot?.branchName
      ? invoice.salonSnapshot
      : await resolveSalonInvoiceSnapshot(tenantId, invoice.branchId || branchId);

    const receiptMessage = buildSalonInvoiceWhatsAppMessage({
      invoice,
      salonName: salonSnap.branchName || 'Tharo Salon & Spa',
      salonAddress: salonSnap.address,
      salonGstin: salonSnap.gstin,
      paymentLinkUrl,
    });

    const dispatch = await dispatchSalonWhatsApp({
      tenantId,
      clientName: invoice.clientName,
      clientPhone: invoice.clientPhone,
      text: receiptMessage,
      sourceTag: invoice.status === 'pending' ? 'Online Payment Link' : 'POS Receipt',
    });

    invoice.whatsappReceiptSent = true;
    if (!invoice.paymentLinkUrl) invoice.paymentLinkUrl = paymentLinkUrl;
    await invoice.save();

    systemLogService.logInfo(
      'SALON',
      'SALON_INVOICE_WHATSAPP_SENT',
      `Dispatched WhatsApp ${invoice.status === 'pending' ? 'online payment link' : 'tax invoice'} to ${invoice.clientPhone} for invoice ${invoice.invoiceId}.`,
      {
        tenantId,
        req,
        vertical: 'salon',
        target: { type: 'salon_invoice', id: invoice._id?.toString(), name: invoice.invoiceId }
      }
    );

    return res.status(200).json({
      success: true,
      message: `WhatsApp ${invoice.status === 'pending' ? 'online payment link' : 'tax invoice'} sent to ${invoice.clientPhone} for ${invoice.invoiceId}.`,
      deliveryMode: dispatch.mode,
      paymentLinkUrl,
      invoice
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /invoices/:id/send-whatsapp error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/invoices/:id/status
 * Update status of an invoice (e.g. mark paid, refunded, cancelled).
 * Marking a pending invoice as paid automatically activates any included packages and updates CRM/inventory.
 */
router.patch('/invoices/:id/status', blockExplicitSalonPersonas(['stylist', 'viewer']), async (req: Request, res: Response) => {
  try {
    if (String((req as any).user?.role || '').toUpperCase() === 'VIEWER') {
      return res.status(403).json({ success: false, code: 'ROLE_ACCESS_DENIED', error: 'Read-only accounts cannot update invoice status.' });
    }
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }
    const { status, notes, paymentMethod, splitDetails } = req.body;
    if (!['paid', 'pending', 'draft', 'refunded'].includes(String(status || ''))) {
      return res.status(400).json({ success: false, error: 'Invalid invoice status.' });
    }
    const tenantScope = await getTenantQueryValue(tenantId);

    const invoice: any = await SalonInvoice.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );

    if (!invoice) {
      return res.status(404).json({ success: false, error: 'Invoice not found.' });
    }

    const previousStatus = invoice.status;
    if (previousStatus === 'refunded') {
      return res.status(400).json({
        success: false,
        error: 'Refunded invoices are locked and cannot transition back to paid, pending, or draft.',
        code: 'INVOICE_ALREADY_REFUNDED',
      });
    }
    if (status === 'refunded') {
      const callerRoleUpper = String((req as any).user?.role || '').toUpperCase();
      const invStatusCtx = await resolveSalonPersonaContext(req);
      const canRefund =
        ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'].includes(callerRoleUpper) ||
        (invStatusCtx.isExplicitPersona && ['owner', 'branch_manager', 'accountant'].includes(invStatusCtx.persona));
      if (!canRefund) {
        return res.status(403).json({
          success: false,
          code: 'ROLE_ACCESS_DENIED',
          error: 'Voiding or refunding settled bills requires Owner, Manager, or Accountant authorization.',
        });
      }
    }
    const statusPolicy = await resolveEffectiveSalonPolicy(tenantId, invoice.branchId || branchId);
    const refundReasonText = String(notes || req.body?.refundReason || req.body?.reason || '').trim();
    if (status === 'refunded' && statusPolicy.requireVoidRefundReason && refundReasonText.length < 3) {
      return res.status(400).json({
        success: false,
        code: 'REFUND_REASON_REQUIRED',
        error: 'A void/refund reason is required by workspace policy before issuing a refund.',
      });
    }
    if (status === 'paid' && previousStatus !== 'paid' && !invoice.inventoryDeducted) {
      const stockCheck = await validateRetailCheckoutAvailability({
        tenantId,
        branchId: invoice.branchId || branchId,
        lineItems: invoice.lineItems || [],
      });
      if (!stockCheck.ok) {
        return res.status(409).json({ success: false, error: stockCheck.error });
      }
    }

    const effectiveMethod =
      paymentMethod && ['cash', 'card', 'upi', 'wallet', 'split', 'online_link'].includes(String(paymentMethod))
        ? String(paymentMethod)
        : String(invoice.paymentMethod || 'cash');

    let sanitizedSplit: { cash: number; upi: number; card: number; wallet: number } | undefined;
    if (status === 'paid' && previousStatus !== 'paid' && effectiveMethod === 'split') {
      const rawSplit = splitDetails !== undefined ? splitDetails : invoice.splitDetails;
      if (!rawSplit || typeof rawSplit !== 'object') {
        return res.status(400).json({ success: false, error: 'Split payment breakdown is required.' });
      }
      const splitCash = round2(Number(rawSplit.cash ?? 0));
      const splitUpi = round2(Number(rawSplit.upi ?? 0));
      const splitCard = round2(Number(rawSplit.card ?? 0));
      const splitWallet = round2(Number(rawSplit.wallet ?? 0));
      if (
        !Number.isFinite(splitCash) ||
        !Number.isFinite(splitUpi) ||
        !Number.isFinite(splitCard) ||
        !Number.isFinite(splitWallet) ||
        splitCash < 0 ||
        splitUpi < 0 ||
        splitCard < 0 ||
        splitWallet < 0
      ) {
        return res.status(400).json({
          success: false,
          error: 'Split payment tender amounts must be non-negative finite numbers.',
        });
      }
      const splitSum = round2(splitCash + splitUpi + splitCard + splitWallet);
      const expectedTotal = Math.max(0, round2(Number(invoice.totalAmount || 0) - Number(invoice.giftCardAmount || 0)));
      if (Math.abs(splitSum - expectedTotal) > 1) {
        return res.status(400).json({
          success: false,
          error: `Split tender breakdown (${splitSum}) must match payable balance (${expectedTotal}).`,
        });
      }
      if (splitWallet > 0) {
        const splitPhone =
          normalizeIndianPhone(String(invoice.clientPhone || '')) || String(invoice.clientPhone || '').trim();
        const splitClientQuery =
          invoice.clientId && mongoose.Types.ObjectId.isValid(String(invoice.clientId))
            ? { _id: invoice.clientId, tenantId: tenantScope }
            : { tenantId: tenantScope, phone: { $in: [splitPhone, invoice.clientPhone] } };
        const splitClient: any = await SalonClient.findOne(splitClientQuery).select('walletBalance').lean();
        if (!splitClient || round2(Number(splitClient.walletBalance || 0)) < splitWallet) {
          return res.status(400).json({
            success: false,
            error: 'Insufficient client wallet balance for split tender.',
          });
        }
      }
      sanitizedSplit = { cash: splitCash, upi: splitUpi, card: splitCard, wallet: splitWallet };
    }

    invoice.status = status;
    if (notes) invoice.notes = notes;
    invoice.paymentMethod = effectiveMethod;
    if (sanitizedSplit) {
      invoice.splitDetails = sanitizedSplit;
    }
    if (status === 'paid' && previousStatus !== 'paid') {
      invoice.paidAt = new Date();
    }
    await invoice.save();

    let enrolledPackages: any[] = [];
    let restockedUnits = 0;
    if (status === 'paid' && previousStatus !== 'paid') {
      const gcAmtPending = Math.max(0, round2(Number(invoice.giftCardAmount || 0)));
      if (invoice.giftCardCode && gcAmtPending > 0) {
        const gcNow = new Date();
        const gcCodeUpper = String(invoice.giftCardCode).trim().toUpperCase();
        const gcClaimed = await SalonGiftCard.findOneAndUpdate(
          {
            tenantId: tenantScope,
            code: gcCodeUpper,
            status: 'active',
            remainingBalance: { $gte: gcAmtPending },
            'redemptions.invoiceId': { $ne: invoice.invoiceId },
            $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: gcNow } }],
          },
          {
            $inc: { remainingBalance: -gcAmtPending },
            $push: {
              redemptions: {
                invoiceId: invoice.invoiceId,
                amount: gcAmtPending,
                redeemedAt: gcNow,
                clientId: invoice.clientId ? String(invoice.clientId) : undefined,
                clientPhone: invoice.clientPhone,
              },
            },
          },
          { new: true }
        );
        if (gcClaimed) {
          const nextRem = round2(Math.max(0, Number(gcClaimed.remainingBalance || 0)));
          gcClaimed.remainingBalance = nextRem;
          if (nextRem <= 0) {
            gcClaimed.remainingBalance = 0;
            gcClaimed.status = 'redeemed';
          }
          await gcClaimed.save();
        }
      }
      const pendingWalletAmt =
        invoice.paymentMethod === 'wallet'
          ? Math.max(0, round2(Number(invoice.totalAmount || 0) - gcAmtPending))
          : invoice.paymentMethod === 'split'
          ? Math.max(0, Number(invoice.splitDetails?.wallet || 0))
          : 0;
      const settled = await settleSalonInvoiceSideEffects({
        invoice,
        tenantId,
        branchId: invoice.branchId || branchId,
        walletDeduction: pendingWalletAmt,
      });
      enrolledPackages = settled.enrolledPackages;
    } else if (status === 'refunded' && previousStatus === 'paid') {
      restockedUnits = await restockRefundedInvoiceItems({
        tenantId,
        branchId: invoice.branchId || branchId,
        invoice,
      });
      // Reverse client CRM totals & coupon/gift-card redemption safely on refund
      try {
        const revPhone = normalizeIndianPhone(String(invoice.clientPhone || '')) || String(invoice.clientPhone || '').trim();
        const revClientQuery =
          invoice.clientId && mongoose.Types.ObjectId.isValid(String(invoice.clientId))
            ? { _id: invoice.clientId, tenantId: tenantScope }
            : { tenantId: tenantScope, phone: { $in: [revPhone, invoice.clientPhone] } };
        const revClient = await SalonClient.findOne(revClientQuery);
        const gcRefundAmt = Math.max(0, round2(Number(invoice.giftCardAmount || 0)));
        if (revClient) {
          const revPolicy = await getEffectiveSalonPolicy(tenantId, invoice.branchId || branchId);
          const revPtsPer100 = Math.max(0, Number(revPolicy.pointsEarnPer100Inr ?? 1));
          const earnedPts = Math.floor((Number(invoice.totalAmount || 0) / 100) * revPtsPer100);
          const walletPaidAmt =
            invoice.paymentMethod === 'wallet'
              ? Math.max(0, round2(Number(invoice.totalAmount || 0) - gcRefundAmt))
              : invoice.paymentMethod === 'split'
              ? Math.max(0, Number(invoice.splitDetails?.wallet || 0))
              : 0;
          revClient.totalSpent = Math.max(0, round2(Number(revClient.totalSpent || 0) - Number(invoice.totalAmount || 0)));
          revClient.totalVisits = Math.max(0, Number(revClient.totalVisits || 0) - 1);
          revClient.loyaltyPoints = Math.max(0, Number(revClient.loyaltyPoints || 0) - earnedPts);
          if (walletPaidAmt > 0) {
            revClient.walletBalance = round2(Number(revClient.walletBalance || 0) + walletPaidAmt);
          }
          // Revoke packages issued by this invoice
          if (Array.isArray(revClient.packages)) {
            revClient.packages = revClient.packages.map((p: any) => {
              if (p.invoiceId === invoice.invoiceId) {
                p.remainingSessions = 0;
                p.isActive = false;
              }
              return p;
            });
          }
          // Revert treatmentHistory entries added by this invoice
          if (Array.isArray(revClient.treatmentHistory)) {
            const targetNote = `POS Bill #${invoice.invoiceId}`;
            revClient.treatmentHistory = revClient.treatmentHistory.filter(
              (th: any) => th?.notes !== targetNote
            );
          }
          await revClient.save();
          await syncSalonClientToCustomer(revClient, { branchId: invoice.branchId || branchId }).catch(() => null);
        }
        if (invoice.appointmentId && mongoose.Types.ObjectId.isValid(String(invoice.appointmentId))) {
          await SalonAppointment.updateOne(
            { _id: invoice.appointmentId, tenantId: tenantScope },
            { $set: { crmRecordedByInvoice: false, completionProcessed: false } }
          ).catch(() => {});
        }
        if (invoice.couponCode) {
          await SalonCoupon.updateOne(
            {
              tenantId: tenantScope,
              code: String(invoice.couponCode).trim().toUpperCase(),
              'redemptions.invoiceId': invoice.invoiceId,
              usedCount: { $gt: 0 },
            },
            {
              $inc: { usedCount: -1 },
              $pull: { redemptions: { invoiceId: invoice.invoiceId } },
            }
          ).catch(() => {});
        }
        if (invoice.giftCardCode && gcRefundAmt > 0) {
          const gcDoc = await SalonGiftCard.findOne({
            tenantId: tenantScope,
            code: String(invoice.giftCardCode).trim().toUpperCase(),
            'redemptions.invoiceId': invoice.invoiceId,
          });
          if (gcDoc) {
            gcDoc.remainingBalance = Math.min(
              round2(Number(gcDoc.initialBalance || 0)),
              round2(Number(gcDoc.remainingBalance || 0) + gcRefundAmt)
            );
            if (gcDoc.status === 'redeemed') {
              const notExpired = !gcDoc.expiresAt || new Date(gcDoc.expiresAt).getTime() > Date.now();
              gcDoc.status = notExpired ? 'active' : 'expired';
            }
            gcDoc.redemptions = (gcDoc.redemptions || []).filter(
              (r: any) => String(r?.invoiceId || '') !== String(invoice.invoiceId)
            );
            await gcDoc.save().catch(() => {});
          }
        }
      } catch (revErr) {
        console.warn('[SalonRouter] Refund CRM/coupon reversal warning:', revErr);
      }
      try {
        const settleDate = invoice.paidAt || invoice.createdAt || new Date();
        await reconcileSalonPayrollForMonth({
          tenantId,
          branchId: invoice.branchId || branchId,
          month: getIstMonthKey(settleDate),
        });
      } catch (payErr) {
        console.warn('[SalonRouter] Refund payroll reconciliation warning:', payErr);
      }
    }

    systemLogService.logInfo(
      'SALON',
      'SALON_INVOICE_STATUS_UPDATED',
      `Updated POS invoice ${invoice.invoiceId} status to ${status}.`,
      {
        tenantId,
        req,
        vertical: 'salon',
        target: { type: 'salon_invoice', id: invoice._id?.toString(), name: invoice.invoiceId },
        details: { status, notes, enrolledPackagesCount: enrolledPackages.length }
      }
    );

    return res.status(200).json({ success: true, invoice, enrolledPackages, restockedUnits });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SALON OPERATIONAL EXPENSES & CASH FLOW TRACKER (MODULE 8)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/expenses
 * List all salon operational expenses with search, category, status, paymentMethod, and date filtering.
 */
router.get(
  '/expenses',
  requireSalonManagerOrAccountant,
  blockExplicitSalonPersonas(['stylist', 'receptionist']),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedExpensesIfEmpty(tenantId);

    const { category, status, paymentMethod, search, startDate, endDate, sort } = req.query;
    const extra: Record<string, any> = {};

    if (category && category !== 'all') {
      extra.category = category;
    }

    if (status && status !== 'all') {
      extra.status = status;
    }

    if (paymentMethod && paymentMethod !== 'all') {
      extra.paymentMethod = paymentMethod;
    }

    if (startDate || endDate) {
      const dateCond: Record<string, Date> = {};
      if (startDate) {
        const sStr = String(startDate).trim();
        const sIsIso = /^\d{4}-\d{2}-\d{2}$/.test(sStr);
        const sParsed = sIsIso ? null : new Date(sStr);
        if (sIsIso || (sParsed && !Number.isNaN(sParsed.getTime()))) {
          dateCond.$gte = getIstDayBounds(sIsIso ? sStr : sParsed!).start;
        }
      }
      if (endDate) {
        const eStr = String(endDate).trim();
        const eIsIso = /^\d{4}-\d{2}-\d{2}$/.test(eStr);
        const eParsed = eIsIso ? null : new Date(eStr);
        if (eIsIso || (eParsed && !Number.isNaN(eParsed.getTime()))) {
          dateCond.$lte = getIstDayBounds(eIsIso ? eStr : eParsed!).end;
        }
      }
      if (Object.keys(dateCond).length > 0) {
        extra.expenseDate = dateCond;
      }
    }

    let searchOr: any[] | undefined;
    if (search) {
      const q = escapeRegex(String(search));
      searchOr = [
        { title: { $regex: q, $options: 'i' } },
        { expenseId: { $regex: q, $options: 'i' } },
        { paidTo: { $regex: q, $options: 'i' } },
        { invoiceRefNumber: { $regex: q, $options: 'i' } }
      ];
    }

    let sortStage: Record<string, 1 | -1> = { expenseDate: -1, createdAt: -1 };
    if (sort === 'amount_desc') sortStage = { amount: -1, expenseDate: -1 };
    else if (sort === 'amount_asc') sortStage = { amount: 1, expenseDate: -1 };
    else if (sort === 'title_asc') sortStage = { title: 1, expenseDate: -1 };

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const expenses = await SalonExpense.find(filter).sort(sortStage).lean();
    return res.status(200).json({ success: true, count: expenses.length, expenses });
  } catch (err: any) {
    console.error('[SalonRouter] GET /expenses error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/expenses/stats
 * Financial overview: total monthly expenses, top spending category, petty cash spent, pending vendor bills.
 */
router.get(
  '/expenses/stats',
  requireSalonManagerOrAccountant,
  blockExplicitSalonPersonas(['stylist', 'receptionist']),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedExpensesIfEmpty(tenantId);

    const filter = await buildSalonFilter(tenantId, { branchId });
    const expenses = await SalonExpense.find(filter).lean();

    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalExpenses = 0;
    let monthlyTotal = 0;
    let pendingExpenses = 0;
    let pendingCount = 0;
    let pettyCashSpent = 0;
    const categoryBreakdown: { [category: string]: number } = {};

    for (const exp of expenses) {
      if (exp.status === 'cancelled') continue;

      const amt = Number(exp.amount) || 0;
      totalExpenses += amt;

      const expDate = new Date(exp.expenseDate);
      if (expDate.getMonth() === currentMonth && expDate.getFullYear() === currentYear) {
        monthlyTotal += amt;
      }

      if (exp.status === 'pending') {
        pendingExpenses += amt;
        pendingCount += 1;
      }

      if (exp.paymentMethod === 'petty_cash' || exp.paymentMethod === 'cash') {
        pettyCashSpent += amt;
      }

      const cat = exp.category || 'Miscellaneous';
      categoryBreakdown[cat] = (categoryBreakdown[cat] || 0) + amt;
    }

    let topCategory = 'None';
    let topCategoryAmount = 0;
    for (const [cat, amt] of Object.entries(categoryBreakdown)) {
      if (amt > topCategoryAmount) {
        topCategory = cat;
        topCategoryAmount = amt;
      }
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalExpenses,
        monthlyTotal,
        pendingExpenses,
        pendingCount,
        pettyCashSpent,
        totalCount: expenses.length,
        topCategory,
        topCategoryAmount,
        categoryBreakdown
      }
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /expenses/stats error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/expenses
 * Create new salon operational expense.
 */
router.post('/expenses', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      title,
      category,
      amount,
      paymentMethod,
      paidTo,
      invoiceRefNumber,
      expenseDate,
      receiptUrl,
      status,
      notes,
      isRecurring,
      recurrenceRule
    } = req.body;

    if (!title || amount === undefined) {
      return res.status(400).json({ success: false, error: 'Title and amount are required.' });
    }

    if (Boolean(isRecurring) || Boolean(String(receiptUrl || '').trim())) {
      const expCaps = await loadSalonTenantCapabilities(tenantId);
      if (!expCaps.features.recurringExpensesAndReceipts) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'recurringExpensesAndReceipts',
          currentTier: expCaps.id,
          requiredTier: 'pro',
          error: 'Recurring expenses & R2 receipt attachments require Salon Pro or higher.',
        });
      }
    }

    const expenseId = generateSalonCode('EXP-SLN');

    const newExpense = await SalonExpense.create({
      tenantId,
      branchId,
      expenseId,
      title: String(title).trim(),
      category: category || 'Miscellaneous',
      amount: Number(amount),
      paymentMethod: paymentMethod || 'upi',
      paidTo: paidTo?.trim() || '',
      invoiceRefNumber: invoiceRefNumber?.trim() || '',
      expenseDate: expenseDate ? new Date(expenseDate) : new Date(),
      receiptUrl: receiptUrl || '',
      status: status || 'paid',
      isRecurring: Boolean(isRecurring),
      recurrenceRule: recurrenceRule ? String(recurrenceRule).trim() : '',
      notes: notes?.trim() || ''
    });

    return res.status(201).json({ success: true, expense: newExpense });
  } catch (err: any) {
    console.error('[SalonRouter] POST /expenses error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/expenses/:id
 * Update an existing salon expense.
 */
router.put('/expenses/:id', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }
    if (Boolean(req.body?.isRecurring) || Boolean(String(req.body?.receiptUrl || '').trim())) {
      const expUpdCaps = await loadSalonTenantCapabilities(tenantId);
      if (!expUpdCaps.features.recurringExpensesAndReceipts) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'recurringExpensesAndReceipts',
          currentTier: expUpdCaps.id,
          requiredTier: 'pro',
          error: 'Recurring expenses & R2 receipt attachments require Salon Pro or higher.',
        });
      }
    }
    const updateData = pickAllowedFields(req.body, [
      'title',
      'category',
      'amount',
      'paymentMethod',
      'paidTo',
      'invoiceRefNumber',
      'expenseDate',
      'receiptUrl',
      'status',
      'notes',
      'isRecurring',
      'recurrenceRule',
      'branchId'
    ]);

    if (updateData.title !== undefined) updateData.title = String(updateData.title).trim();
    if (updateData.expenseDate) {
      updateData.expenseDate = new Date(updateData.expenseDate);
    }
    if (updateData.amount !== undefined) {
      updateData.amount = Number(updateData.amount);
    }
    if (updateData.isRecurring !== undefined) {
      updateData.isRecurring = Boolean(updateData.isRecurring);
    }
    if (updateData.recurrenceRule !== undefined) {
      updateData.recurrenceRule = String(updateData.recurrenceRule || '').trim();
    }

    const updated = await SalonExpense.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: updateData },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, expense: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /expenses/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

const salonReceiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

/**
 * POST /api/salon/expenses/receipt-upload
 * Upload an expense invoice/receipt image or PDF cleanly to Cloudflare R2 (local dev fallback).
 */
router.post(
  '/expenses/receipt-upload',
  requireSalonManager,
  salonReceiptUpload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = getTenantId(req);
      const uploaded = req.file;
      if (!uploaded || !uploaded.buffer || uploaded.buffer.length === 0) {
        return res.status(400).json({ success: false, error: 'Multipart receipt file ("file") is required.' });
      }
      const allowedMimes = new Set([
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
        'application/pdf',
      ]);
      const mime = String(uploaded.mimetype || 'application/octet-stream').toLowerCase();
      if (!allowedMimes.has(mime)) {
        return res.status(400).json({
          success: false,
          error: 'Only JPEG, PNG, WebP images or PDF receipts are supported.',
        });
      }
      const { mongoTenantId } = await resolveMongoTenantId(tenantId);
      const uploadTenantKey = mongoTenantId || tenantId;
      const receiptUrl = await uploadDirectBufferToR2(
        uploadTenantKey,
        uploaded.originalname || `salon-receipt-${Date.now()}.pdf`,
        uploaded.buffer,
        mime,
        {
          r2Subdir: 'salon-receipts',
          localSubdir: 'salon-receipts',
          localUrlPrefix: '/api/salon/expenses/receipt-files',
        }
      );
      return res.status(200).json({
        success: true,
        receiptUrl,
        fileName: uploaded.originalname,
        mimeType: mime,
        sizeBytes: uploaded.size,
      });
    } catch (err: any) {
      return res.status(err?.status || 500).json({ success: false, error: err?.message || 'Failed to upload receipt.' });
    }
  }
);

/**
 * GET /api/salon/expenses/receipt-files/:fileName
 * Authenticated local fallback stream for Expense receipts when Cloudflare R2 env vars are unset.
 */
router.get('/expenses/receipt-files/:fileName', (req: Request, res: Response) => {
  try {
    const safeFile = path.basename(String(req.params.fileName || ''));
    if (!safeFile || safeFile === '.' || safeFile === '..') {
      return res.status(400).json({ success: false, error: 'Invalid receipt file name.' });
    }
    const uploadsDir = path.resolve(process.cwd(), 'uploads', 'salon-receipts');
    const resolvedPath = path.resolve(uploadsDir, safeFile);
    if (!resolvedPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
      return res.status(404).json({ success: false, error: 'Receipt file not found.' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.sendFile(resolvedPath);
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Failed to read receipt file.' });
  }
});

/**
 * PATCH /api/salon/expenses/:id/status
 * Quick toggle or update of expense payment status.
 */
router.patch('/expenses/:id/status', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }
    if (Boolean(req.body?.isRecurring) || Boolean(String(req.body?.receiptUrl || '').trim())) {
      const expUpdCaps = await loadSalonTenantCapabilities(tenantId);
      if (!expUpdCaps.features.recurringExpensesAndReceipts) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'recurringExpensesAndReceipts',
          currentTier: expUpdCaps.id,
          requiredTier: 'pro',
          error: 'Recurring expenses & R2 receipt attachments require Salon Pro or higher.',
        });
      }
    }
    const { status, notes } = req.body;

    const updated = await SalonExpense.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: { status, ...(notes ? { notes } : {}) } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, expense: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /expenses/:id/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/expenses/:id
 * Delete a salon expense record.
 */
router.delete('/expenses/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }
    if (Boolean(req.body?.isRecurring) || Boolean(String(req.body?.receiptUrl || '').trim())) {
      const expUpdCaps = await loadSalonTenantCapabilities(tenantId);
      if (!expUpdCaps.features.recurringExpensesAndReceipts) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'recurringExpensesAndReceipts',
          currentTier: expUpdCaps.id,
          requiredTier: 'pro',
          error: 'Recurring expenses & R2 receipt attachments require Salon Pro or higher.',
        });
      }
    }
    const deleted = await SalonExpense.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );

    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Expense not found.' });
    }

    return res.status(200).json({ success: true, message: 'Expense deleted successfully.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /expenses/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SMART WAITLIST ENGINE ROUTES (MODULE 9)
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_SALON_WAITLIST = [
  {
    clientName: 'Priya Sharma',
    clientPhone: '+91 98765 43210',
    serviceName: 'French Balayage & Gloss Toner',
    stylistName: 'Zoya Khan',
    requestedDate: new Date().toISOString().split('T')[0],
    preferredTime: 'Afternoon (1:00 PM - 5:00 PM)',
    notes: 'Prefers Chair 1 near window. Needs patch test on arrival.',
    status: 'Waiting'
  },
  {
    clientName: 'Vikram Malhotra',
    clientPhone: '+91 98111 22334',
    serviceName: 'Classic Scissor Cut & Texture Beard Trim',
    stylistName: 'Rahul Verma',
    requestedDate: new Date().toISOString().split('T')[0],
    preferredTime: 'Evening (5:00 PM - 8:30 PM)',
    notes: 'Offered 6:15 PM slot opening due to appointment cancellation.',
    status: 'Notified',
    notifiedAt: new Date(Date.now() - 3600000 * 2),
    notifiedMessage: 'Hi Vikram, a slot for Beard Trim with Rahul opened up at 6:15 PM today at Aura Salon. Reply YES to confirm.'
  },
  {
    clientName: 'Ananya Sen',
    clientPhone: '+91 97234 56789',
    serviceName: 'Hydra-Gloss Keratin Spa & Smoothing',
    stylistName: 'Priya Nair',
    requestedDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    preferredTime: 'Morning (10:00 AM - 1:00 PM)',
    notes: 'Requested organic sulfate-free shampoo prep.',
    status: 'Waiting'
  },
  {
    clientName: 'Deepika Patel',
    clientPhone: '+91 99887 76655',
    serviceName: 'Bridal HD Airbrush Makeup & Royal Hairdo',
    stylistName: 'Zoya Khan',
    requestedDate: new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0],
    preferredTime: 'Morning (10:00 AM - 1:00 PM)',
    notes: 'Slot confirmed and appointment booked for engagement trial.',
    status: 'Booked'
  }
];

async function seedWaitlistIfEmpty(tenantId: string) {
  if (isSeedCheckMemoizedNonEmpty('waitlist', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('waitlist', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonWaitlist.countDocuments({ tenantId: tenantScope });
  markSeedCheckNonEmpty('waitlist', tenantId);
  if (count === 0) {
    const seeded = DEFAULT_SALON_WAITLIST.map(w => ({ ...w, tenantId, branchId: 'main' }));
    await SalonWaitlist.insertMany(seeded);
  }
}

/**
 * GET /api/salon/waitlist
 * List all waitlist queue entries for tenant with aggregate queue statistics.
 */
router.get('/waitlist', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedWaitlistIfEmpty(tenantId);

    const { status, date, search } = req.query;
    const extra: Record<string, any> = {};

    if (status && status !== 'all') {
      extra.status = status;
    }
    if (date) {
      extra.requestedDate = date;
    }

    let searchOr: any[] | undefined;
    if (search && String(search).trim()) {
      const searchRegex = new RegExp(escapeRegex(String(search)), 'i');
      searchOr = [
        { clientName: searchRegex },
        { clientPhone: searchRegex },
        { serviceName: searchRegex },
        { stylistName: searchRegex }
      ];
    }

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const baseFilter = await buildSalonFilter(tenantId, { branchId });

    const rawWaitlist = await SalonWaitlist.find(filter).sort({ requestedDate: 1, createdAt: -1 }).lean();
    const waitlist = await attachClientMembershipTiers(tenantId, rawWaitlist);

    const [total, waiting, notified, booked, cancelled] = await Promise.all([
      SalonWaitlist.countDocuments(baseFilter),
      SalonWaitlist.countDocuments({ ...baseFilter, status: 'Waiting' }),
      SalonWaitlist.countDocuments({ ...baseFilter, status: 'Notified' }),
      SalonWaitlist.countDocuments({ ...baseFilter, status: 'Booked' }),
      SalonWaitlist.countDocuments({ ...baseFilter, status: 'Cancelled' })
    ]);

    return res.status(200).json({
      success: true,
      waitlist,
      stats: {
        total,
        waiting,
        notified,
        booked,
        cancelled,
        fillRate: total > 0 ? Math.round((booked / total) * 100) : 0
      }
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /waitlist error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/waitlist
router.post('/waitlist', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      clientName,
      clientPhone,
      clientId,
      serviceId,
      serviceName,
      stylistId,
      stylistName,
      requestedDate,
      preferredTime,
      notes
    } = req.body;

    if (!clientName || !clientPhone || !requestedDate) {
      return res.status(400).json({
        success: false,
        error: 'Client name, phone number, and requested date are required.'
      });
    }

    const cleanPhone = normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim();
    let resolvedClient = await findSalonClientByPhoneOrId(tenantId, {
      clientId: clientId ? String(clientId) : undefined,
      phone: cleanPhone,
      branchId,
    });
    if (!resolvedClient) {
      resolvedClient = await SalonClient.create({
        tenantId,
        branchId,
        name: String(clientName).trim(),
        phone: cleanPhone,
        segment: 'New',
        preferredStylist: stylistName || undefined,
        tags: ['Waitlist Guest'],
        loyaltyPoints: 0,
        walletBalance: 0,
        totalVisits: 0,
        totalSpent: 0,
      });
    }
    await syncSalonClientToCustomer(resolvedClient, { branchId }).catch(() => null);

    const newEntry = await SalonWaitlist.create({
      tenantId,
      branchId,
      clientName: String(clientName).trim(),
      clientPhone: cleanPhone,
      clientId: resolvedClient?._id?.toString() || clientId,
      serviceId,
      serviceName: serviceName || 'Haircut & Styling',
      stylistId,
      stylistName: stylistName || 'Any Available Stylist',
      requestedDate,
      preferredTime: preferredTime || 'Morning (10:00 AM - 1:00 PM)',
      notes: notes || '',
      status: 'Waiting'
    });

    systemLogService.logInfo(
      'SALON',
      'WAITLIST_CLIENT_ADDED',
      `Added ${clientName} (${clientPhone}) to waitlist for ${requestedDate} (${preferredTime}).`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: { clientName, serviceName, requestedDate, preferredTime },
        target: { type: 'salon_waitlist', id: (newEntry as any)._id?.toString() }
      }
    );

    return res.status(201).json({ success: true, entry: newEntry });
  } catch (err: any) {
    console.error('[SalonRouter] POST /waitlist error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/waitlist/:id
 * Update waitlist entry details.
 */
router.put('/waitlist/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }
    const updateData = pickAllowedFields(req.body, [
      'clientName',
      'clientPhone',
      'serviceId',
      'serviceName',
      'stylistId',
      'stylistName',
      'requestedDate',
      'preferredTime',
      'notes',
      'status',
      'branchId'
    ]);
    const updated = await SalonWaitlist.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: updateData },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }

    return res.status(200).json({ success: true, entry: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /waitlist/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/waitlist/:id/status
 * Update status ('Waiting' | 'Notified' | 'Booked' | 'Cancelled').
 */
router.put('/waitlist/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }
    const { status } = req.body;

    if (!['Waiting', 'Notified', 'Booked', 'Cancelled'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Invalid waitlist status.' });
    }

    const updated = await SalonWaitlist.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: { status } },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }

    return res.status(200).json({ success: true, entry: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /waitlist/:id/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/waitlist/:id/notify
 * Dispatch WhatsApp notification to client offering an opened slot and mark status as 'Notified'.
 */
router.post('/waitlist/:id/notify', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }
    const entry = await SalonWaitlist.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );

    if (!entry) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }

    const { mongoTenantId: waitlistTenantId, tenantName, tenantSlug } = await resolveMongoTenantId(tenantId);
    const {
      message: bodyMessage,
      origin: bodyOrigin,
      salonSlug: bodySlug,
      freedTime,
    } = req.body || {};

    const resolvedSlug =
      (typeof bodySlug === 'string' && bodySlug.trim()) ||
      tenantSlug ||
      'tharo-salon';
    const baseUrl =
      (typeof bodyOrigin === 'string' && bodyOrigin.trim()) ||
      process.env.PUBLIC_APP_URL ||
      process.env.APP_URL ||
      req.headers.origin ||
      'http://localhost:3000';

    const bookingUrl = buildWaitlistBookingUrl({
      baseUrl: String(baseUrl),
      slug: resolvedSlug,
      entry,
    });

    const hasSpecificStylist =
      entry.stylistName && !String(entry.stylistName).toLowerCase().includes('any');
    const slotDetail = freedTime
      ? `at ${freedTime} on ${entry.requestedDate}`
      : `on ${entry.requestedDate} (${entry.preferredTime})`;

    const customMessage =
      (typeof bodyMessage === 'string' && bodyMessage.trim()) ||
      `Hi ${entry.clientName}, a styling slot for ${entry.serviceName}${hasSpecificStylist ? ` with ${entry.stylistName}` : ''} ${slotDetail} has just opened up at ${tenantName}! Tap your personal link to lock in your time:\n\n${bookingUrl}`;

    const dispatch = await dispatchSalonWhatsApp({
      tenantId,
      clientName: entry.clientName,
      clientPhone: entry.clientPhone,
      text: customMessage,
      sourceTag: 'Waitlist Notify',
    });

    const holdMins = Math.max(5, Math.min(1440, Math.round(Number(req.body?.holdMinutes || entry.holdMinutes || 30))));
    entry.status = 'Notified';
    entry.notifiedAt = new Date();
    entry.holdMinutes = holdMins;
    entry.offerExpiresAt = new Date(Date.now() + holdMins * 60000);
    entry.notifiedMessage = customMessage;
    await entry.save();

    if (waitlistTenantId && mongoose.Types.ObjectId.isValid(waitlistTenantId)) {
      const wlCust = await findCustomerByPhoneOrIdForSalon(waitlistTenantId, {
        phone: normalizeIndianPhone(entry.clientPhone) || entry.clientPhone,
      });
      if (wlCust) {
        const wlCtx = await buildSalonWorkflowContext({
          tenantId,
          branchId: entry.branchId || branchId,
          serviceName: entry.serviceName,
          stylistName: hasSpecificStylist ? entry.stylistName : 'Available Stylist',
          bookingUrl,
          extra: {
            waitlistId: entry._id.toString(),
            appointmentDateTime: slotDetail,
            appointmentTime: freedTime || entry.preferredTime || slotDetail,
          },
        }).catch(() => ({
          vertical: 'salon',
          branchId: entry.branchId || branchId,
          serviceName: entry.serviceName,
          stylistName: entry.stylistName || 'Available Stylist',
          appointmentDateTime: slotDetail,
          bookingUrl,
        }));
        void triggerWorkflowsForEvent(waitlistTenantId, 'waitlist_slot_open', wlCust, wlCtx).catch(() => {});
      }
    }

    systemLogService.logInfo(
      'SALON',
      'WAITLIST_WHATSAPP_NOTIFIED',
      `Dispatched WhatsApp booking link to ${entry.clientName} (${entry.clientPhone}) for ${entry.serviceName}.`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: {
          clientName: entry.clientName,
          phone: entry.clientPhone,
          message: customMessage,
          bookingUrl,
          mode: dispatch.mode,
        },
        target: { type: 'salon_waitlist', id: (entry as any)._id?.toString() }
      }
    );

    return res.status(200).json({
      success: true,
      message: `WhatsApp booking link sent to ${entry.clientPhone}.`,
      bookingUrl,
      deliveryMode: dispatch.mode,
      entry
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /waitlist/:id/notify error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/waitlist/:id
 * Remove an entry from the waitlist.
 */
router.delete('/waitlist/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }
    const deleted = await SalonWaitlist.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );

    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Waitlist entry not found.' });
    }

    return res.status(200).json({ success: true, message: 'Waitlist entry removed.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /waitlist/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// LOYALTY & PACKAGES ROUTES (MODULE 10)
// ─────────────────────────────────────────────────────────────────────────────

const DEFAULT_SALON_PACKAGE_TEMPLATES = [
  {
    name: 'Bridal Radiance & Wellness Ritual',
    category: 'Bridal & Wellness',
    description: 'Complete pre-bridal skin therapy, 2 HD hair spas, express glow facials, and wedding trial styling.',
    sessionsCount: 5,
    validityDays: 180,
    price: 18500,
    originalValue: 24000,
    savingsAmount: 5500,
    badgeText: 'Most Loved',
    servicesIncluded: [
      { serviceName: 'Hydra-Gloss Keratin Spa & Smoothing', quantity: 2 },
      { serviceName: 'Bridal HD Airbrush Makeup & Royal Hairdo', quantity: 1 },
      { serviceName: 'Aroma Spa Pedicure & Reflexology', quantity: 2 }
    ],
    isActive: true
  },
  {
    name: 'Keratin & Scalp Detox Pass',
    category: 'Hair Therapy',
    description: '3 sessions of intensive Brazilian keratin infusion, deep scalp clarifying scrub, and split-end seal.',
    sessionsCount: 3,
    validityDays: 90,
    price: 9200,
    originalValue: 12000,
    savingsAmount: 2800,
    badgeText: 'Popular Pass',
    servicesIncluded: [
      { serviceName: 'Hydra-Gloss Keratin Spa & Smoothing', quantity: 3 }
    ],
    isActive: true
  },
  {
    name: "Gentleman's Signature Grooming Club",
    category: "Men's Grooming",
    description: '6 sessions of precision shear hair styling, hot towel beard steam, charcoal peel, and scalp massage.',
    sessionsCount: 6,
    validityDays: 120,
    price: 3900,
    originalValue: 5400,
    savingsAmount: 1500,
    badgeText: 'Best Value',
    servicesIncluded: [
      { serviceName: 'Classic Scissor Cut & Texture Beard Trim', quantity: 6 }
    ],
    isActive: true
  },
  {
    name: 'Aroma Luxe Spa & Reflexology Series',
    category: 'Spa & Aesthetics',
    description: '4 sessions of rejuvenating therapeutic aromatherapy pedicure, botanical scrub, and hand acupressure.',
    sessionsCount: 4,
    validityDays: 90,
    price: 5600,
    originalValue: 7500,
    savingsAmount: 1900,
    badgeText: 'Seasonal Ritual',
    servicesIncluded: [
      { serviceName: 'Aroma Spa Pedicure & Reflexology', quantity: 4 }
    ],
    isActive: true
  }
];

async function seedPackagesIfEmpty(tenantId: string) {
  if (isSeedCheckMemoizedNonEmpty('packages', tenantId)) return;
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) {
    markSeedCheckNonEmpty('packages', tenantId);
    return;
  }
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonPackageTemplate.countDocuments({ tenantId: tenantScope });
  markSeedCheckNonEmpty('packages', tenantId);
  if (count === 0) {
    const seeded = DEFAULT_SALON_PACKAGE_TEMPLATES.map(p => ({ ...p, tenantId, branchId: 'main' }));
    await SalonPackageTemplate.insertMany(seeded);
  }
}

/**
 * GET /api/salon/loyalty/summary
 * Aggregate analytics for Loyalty Points, Membership Tiers, and Prepaid Packages.
 */
router.get('/loyalty/summary', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedPackagesIfEmpty(tenantId);

    const clientFilter = await buildSalonFilter(tenantId, { branchId });
    const tplFilter = await buildSalonFilter(tenantId, { branchId, extra: { isActive: true } });
    const clients = await SalonClient.find(clientFilter).lean();

    let totalPoints = 0;
    let totalWallet = 0;
    const tierCounts = { Platinum: 0, Gold: 0, Silver: 0, None: 0 };
    let totalPackagesEnrolled = 0;
    let activePackagesCount = 0;
    const nowMs = Date.now();

    clients.forEach(c => {
      totalPoints += c.loyaltyPoints || 0;
      totalWallet += c.walletBalance || 0;
      const tier = c.membershipTier || 'None';
      if (tier in tierCounts) {
        tierCounts[tier as keyof typeof tierCounts]++;
      } else {
        tierCounts.None++;
      }
      if (c.packages && Array.isArray(c.packages)) {
        totalPackagesEnrolled += c.packages.length;
        activePackagesCount += c.packages.filter((p: any) => {
          const isExpired = Boolean(p.expiryDate && new Date(p.expiryDate).getTime() < nowMs);
          return p.isActive !== false && p.remainingSessions > 0 && !isExpired;
        }).length;
      }
    });

    const templatesCount = await SalonPackageTemplate.countDocuments(tplFilter);

    return res.status(200).json({
      success: true,
      summary: {
        totalClients: clients.length,
        totalPointsOutstanding: totalPoints,
        totalWalletBalance: totalWallet,
        tierCounts,
        activePackagesCount,
        totalPackagesEnrolled,
        templatesCount
      }
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /loyalty/summary error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/loyalty/members
 * Get client list sorted by points or tier with search filter.
 */
router.get('/loyalty/members', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { tier, search, limit = 250 } = req.query;

    const extra: Record<string, any> = {};
    if (tier && tier !== 'all') {
      extra.membershipTier = tier;
    }

    let searchOr: any[] | undefined;
    if (search && String(search).trim()) {
      const searchRegex = new RegExp(escapeRegex(String(search)), 'i');
      searchOr = [
        { name: searchRegex },
        { phone: searchRegex },
        { email: searchRegex },
        { tags: searchRegex }
      ];
    }

    const safeLimit = Math.min(1000, Math.max(1, Number(limit) || 250));
    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const members = await SalonClient.find(filter)
      .sort({ loyaltyPoints: -1, totalSpent: -1 })
      .limit(safeLimit)
      .lean();

    return res.status(200).json({ success: true, members });
  } catch (err: any) {
    console.error('[SalonRouter] GET /loyalty/members error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/loyalty/adjust-points
 * Credit or debit loyalty points for a client with an audit reason.
 */
router.post('/loyalty/adjust-points', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { clientId, points, type, reason } = req.body;
    const numericPoints = Math.round(Number(points));

    if (!clientId || !mongoose.Types.ObjectId.isValid(String(clientId)) || !Number.isFinite(numericPoints) || numericPoints <= 0 || !['credit', 'debit'].includes(String(type))) {
      return res.status(400).json({
        success: false,
        error: 'Valid clientId, positive numeric points amount, and type (credit/debit) are required.'
      });
    }

    const existingClient = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: clientId } })
    );

    if (!existingClient) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    if (type === 'debit' && (existingClient.loyaltyPoints || 0) < numericPoints) {
      return res.status(400).json({
        success: false,
        error: `Insufficient points balance: ${existingClient.name} has ${existingClient.loyaltyPoints || 0} pts available.`
      });
    }

    const delta = type === 'credit' ? numericPoints : -numericPoints;
    existingClient.loyaltyPoints = Math.max(0, (existingClient.loyaltyPoints || 0) + delta);
    await existingClient.save();
    await syncSalonClientToCustomer(existingClient, { branchId }).catch(() => null);
    const client = existingClient;

    systemLogService.logInfo(
      'SALON',
      'LOYALTY_POINTS_ADJUSTED',
      `${type.toUpperCase()} ${numericPoints} points for ${client.name} (${client.phone}). New balance: ${client.loyaltyPoints}. Reason: ${reason || 'Manual adjustment'}.`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: { clientId, delta, currentPoints: client.loyaltyPoints, reason },
        target: { type: 'salon_client', id: clientId }
      }
    );

    return res.status(200).json({
      success: true,
      client,
      message: `${numericPoints} points ${type === 'credit' ? 'credited to' : 'debited from'} ${client.name}.`
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /loyalty/adjust-points error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/loyalty/redeem
 * Redeem client loyalty points enforcing SalonPolicy.pointsBurnValueInr & maxPointsRedeemPct.
 */
router.post('/loyalty/redeem', async (req: Request, res: Response) => {
  try {
    const actorRole = String((req as any).user?.role || 'AGENT').toUpperCase();
    if (actorRole === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot redeem loyalty points.' });
    }
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { clientId, points, billAmount, reason } = req.body || {};
    const numericPoints = Math.round(Number(points));

    if (!clientId || !mongoose.Types.ObjectId.isValid(String(clientId)) || !Number.isFinite(numericPoints) || numericPoints <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Valid clientId and positive points amount are required.',
      });
    }

    const [client, effPolicy] = await Promise.all([
      SalonClient.findOne(await buildSalonFilter(tenantId, { branchId, extra: { _id: clientId } })),
      getEffectiveSalonPolicy(tenantId, branchId),
    ]);
    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    if ((client.loyaltyPoints || 0) < numericPoints) {
      return res.status(400).json({
        success: false,
        code: 'INSUFFICIENT_LOYALTY_POINTS',
        error: `Insufficient points balance: ${client.name} has ${client.loyaltyPoints || 0} pts available.`,
      });
    }

    const burnValuePerPoint = Math.max(0.1, Number(effPolicy.pointsBurnValueInr ?? 1));
    const discountValueInr = round2(numericPoints * burnValuePerPoint);
    const maxPct = Math.max(0, Math.min(100, Number(effPolicy.maxPointsRedeemPct ?? 50)));
    const parsedBill = Number(billAmount);
    if (Number.isFinite(parsedBill) && parsedBill > 0) {
      const maxAllowedInr = round2((parsedBill * maxPct) / 100);
      if (discountValueInr > maxAllowedInr + 0.01) {
        return res.status(400).json({
          success: false,
          code: 'MAX_POINTS_REDEEM_EXCEEDED',
          error: `Redemption value (₹${discountValueInr}) exceeds ${maxPct}% bill limit (max ₹${maxAllowedInr}).`,
          maxAllowedInr,
        });
      }
    }

    client.loyaltyPoints = Math.max(0, Number(client.loyaltyPoints || 0) - numericPoints);
    await client.save();
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    return res.status(200).json({
      success: true,
      pointsRedeemed: numericPoints,
      discountValueInr,
      burnValueInr: burnValuePerPoint,
      reason: typeof reason === 'string' ? reason.trim() : '',
      client,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /loyalty/redeem error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/loyalty/update-tier
 * Update client membership tier (Silver / Gold / Platinum / None).
 */
router.post('/loyalty/update-tier', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { clientId, membershipTier } = req.body;

    if (!clientId || !mongoose.Types.ObjectId.isValid(String(clientId)) || !['Platinum', 'Gold', 'Silver', 'None'].includes(membershipTier)) {
      return res.status(400).json({ success: false, error: 'Valid clientId and membershipTier are required.' });
    }

    const client = await SalonClient.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: clientId } }),
      { $set: { membershipTier } },
      { new: true }
    );

    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    systemLogService.logInfo(
      'SALON',
      'MEMBERSHIP_TIER_UPDATED',
      `Assigned ${membershipTier} tier to ${client.name}.`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: { clientId, membershipTier },
        target: { type: 'salon_client', id: clientId }
      }
    );

    return res.status(200).json({ success: true, client });
  } catch (err: any) {
    console.error('[SalonRouter] POST /loyalty/update-tier error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/packages/templates
 * Get all reusable salon package templates.
 */
router.get(
  '/packages/templates',
  requireSalonPlanFeature('packagesAndGiftCards', 'Packages & Memberships require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedPackagesIfEmpty(tenantId);

    const { category, search } = req.query;
    const extra: Record<string, any> = {};
    if (category && category !== 'all') {
      extra.category = category;
    }

    let searchOr: any[] | undefined;
    if (search && String(search).trim()) {
      const safe = escapeRegex(String(search));
      searchOr = [
        { name: { $regex: safe, $options: 'i' } },
        { category: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } }
      ];
    }

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const templates = await SalonPackageTemplate.find(filter).sort({ price: -1 }).lean();

    return res.status(200).json({ success: true, templates });
  } catch (err: any) {
    console.error('[SalonRouter] GET /packages/templates error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/packages/templates
 * Create a new salon package definition.
 */
router.post(
  '/packages/templates',
  requireSalonPlanFeature('packagesAndGiftCards', 'Packages & Memberships require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      name,
      category,
      description,
      sessionsCount,
      validityDays,
      price,
      originalValue,
      savingsAmount,
      servicesIncluded,
      includedServices,
      badgeText
    } = req.body;

    if (!name || !price) {
      return res.status(400).json({ success: false, error: 'Package name and price are required.' });
    }

    const numericPrice = Math.max(0, Number(price) || 0);
    const numericOriginal = Math.max(numericPrice, Number(originalValue) || numericPrice);
    const computedSavings = Math.max(
      0,
      savingsAmount !== undefined ? Number(savingsAmount) : numericOriginal - numericPrice
    );
    const normalizedIncludedServices = Array.isArray(includedServices)
      ? Array.from(new Set(includedServices.map((s: any) => String(s || '').trim()).filter(Boolean)))
      : [];

    const newTemplate = await SalonPackageTemplate.create({
      tenantId,
      branchId,
      name: String(name).trim(),
      category: category || 'Wellness & Bundles',
      description: description || '',
      sessionsCount: Math.max(1, Math.round(Number(sessionsCount) || 3)),
      validityDays: Math.max(1, Math.round(Number(validityDays) || 90)),
      price: numericPrice,
      originalValue: numericOriginal,
      savingsAmount: computedSavings,
      servicesIncluded: Array.isArray(servicesIncluded) ? servicesIncluded : [],
      includedServices: normalizedIncludedServices,
      badgeText: badgeText || 'Popular Pass',
      isActive: true
    });

    return res.status(201).json({ success: true, template: newTemplate });
  } catch (err: any) {
    console.error('[SalonRouter] POST /packages/templates error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/packages/templates/:id
 * Update an existing salon package template.
 */
router.put(
  '/packages/templates/:id',
  requireSalonPlanFeature('packagesAndGiftCards', 'Packages & Memberships require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Package template not found.' });
    }
    const updateData = pickAllowedFields(req.body, [
      'name',
      'category',
      'description',
      'sessionsCount',
      'validityDays',
      'price',
      'originalValue',
      'savingsAmount',
      'servicesIncluded',
      'includedServices',
      'badgeText',
      'isActive',
      'branchId'
    ]);
    if (Array.isArray(updateData.includedServices)) {
      updateData.includedServices = Array.from(
        new Set(updateData.includedServices.map((s: any) => String(s || '').trim()).filter(Boolean))
      );
    }
    if (updateData.sessionsCount !== undefined) {
      updateData.sessionsCount = Math.max(1, Math.round(Number(updateData.sessionsCount) || 1));
    }
    if (updateData.validityDays !== undefined) {
      updateData.validityDays = Math.max(1, Math.round(Number(updateData.validityDays) || 1));
    }
    if (updateData.price !== undefined) {
      updateData.price = Math.max(0, Number(updateData.price) || 0);
    }
    if (updateData.originalValue !== undefined) {
      updateData.originalValue = Math.max(0, Number(updateData.originalValue) || 0);
    }
    if (updateData.savingsAmount !== undefined) {
      updateData.savingsAmount = Math.max(0, Number(updateData.savingsAmount) || 0);
    } else if (updateData.price !== undefined && updateData.originalValue !== undefined) {
      updateData.savingsAmount = Math.max(0, updateData.originalValue - updateData.price);
    }
    const updated = await SalonPackageTemplate.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: updateData },
      { new: true }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Package template not found.' });
    }
    return res.status(200).json({ success: true, template: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /packages/templates/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/packages/templates/:id
 * Delete a package template.
 */
router.delete('/packages/templates/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Package template not found.' });
    }
    const deleted = await SalonPackageTemplate.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );

    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Package template not found.' });
    }

    return res.status(200).json({ success: true, message: 'Package template deleted.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /packages/templates/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/packages/active
 * Get active client package enrollments with sessions remaining and expiry dates.
 */
router.get('/packages/active', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const filter = await buildSalonFilter(tenantId, {
      branchId,
      extra: { 'packages.0': { $exists: true } }
    });
    const clientsWithPackages = await SalonClient.find(filter).lean();

    const activeList: any[] = [];
    const nowMs = Date.now();
    clientsWithPackages.forEach(client => {
      if (client.packages && Array.isArray(client.packages)) {
        client.packages.forEach((pkg: any) => {
          const isExpired = Boolean(pkg.expiryDate && new Date(pkg.expiryDate).getTime() < nowMs);
          const isExhausted = (pkg.remainingSessions || 0) <= 0;
          const isActive = pkg.isActive !== false && !isExhausted && !isExpired;
          activeList.push({
            clientId: client._id,
            clientName: client.name,
            clientPhone: client.phone,
            membershipTier: client.membershipTier,
            packageId: pkg._id,
            templateId: pkg.templateId,
            invoiceId: pkg.invoiceId,
            packageName: pkg.name,
            totalSessions: pkg.totalSessions,
            remainingSessions: pkg.remainingSessions,
            purchasedAt: pkg.purchasedAt,
            expiryDate: pkg.expiryDate,
            isExpired,
            isActive
          });
        });
      }
    });

    activeList.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const expA = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
      const expB = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
      return expA - expB;
    });

    const searchQuery = req.query.search ? String(req.query.search).trim().toLowerCase() : '';
    const statusFilter = req.query.status ? String(req.query.status) : 'all';

    let filteredActiveList = activeList;
    if (statusFilter === 'active') {
      filteredActiveList = filteredActiveList.filter(p => p.isActive);
    } else if (statusFilter === 'expired') {
      filteredActiveList = filteredActiveList.filter(p => p.isExpired && p.remainingSessions > 0);
    } else if (statusFilter === 'exhausted') {
      filteredActiveList = filteredActiveList.filter(p => p.remainingSessions <= 0);
    }
    if (searchQuery) {
      filteredActiveList = filteredActiveList.filter(
        p =>
          (p.clientName || '').toLowerCase().includes(searchQuery) ||
          (p.clientPhone || '').toLowerCase().includes(searchQuery) ||
          (p.packageName || '').toLowerCase().includes(searchQuery)
      );
    }

    return res.status(200).json({ success: true, activePackages: filteredActiveList });
  } catch (err: any) {
    console.error('[SalonRouter] GET /packages/active error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/packages/sell
 * Sell/assign a package template to a client.
 */
router.post('/packages/sell', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      clientId,
      templateId,
      customName,
      sessionsCount,
      validityDays,
      price,
      paymentMethod = 'UPI',
      couponCode,
      notes,
    } = req.body;

    if (!clientId || !mongoose.Types.ObjectId.isValid(String(clientId))) {
      return res.status(400).json({ success: false, error: 'Valid clientId is required.' });
    }

    const tenantScope = await getTenantQueryValue(tenantId);
    const client = await SalonClient.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: clientId } })
    );

    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    const sellCaps = await loadSalonTenantCapabilities(tenantId);
    if (!sellCaps.features.packagesAndGiftCards) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        requiredTier: 'pro',
        currentTier: sellCaps.id,
        feature: 'packagesAndGiftCards',
        error: 'Selling packages & memberships requires Salon Pro or higher.',
      });
    }

    let packageName = customName ? String(customName).trim() : '';
    let totalSessions = Math.max(1, Math.round(Number(sessionsCount) || 5));
    let days = Math.max(1, Math.round(Number(validityDays) || 90));
    let packagePrice = Math.max(0, Number(price) || 0);
    let packageDescription = '';
    let resolvedTemplateId: string | undefined;

    if (templateId) {
      if (!mongoose.Types.ObjectId.isValid(String(templateId))) {
        return res.status(400).json({ success: false, error: 'Invalid package template identifier.' });
      }
      const template = await SalonPackageTemplate.findOne(
        await buildSalonFilter(tenantId, { branchId, extra: { _id: templateId } })
      );
      if (!template) {
        return res.status(404).json({ success: false, error: 'Package template not found.' });
      }
      packageName = template.name;
      totalSessions = Math.max(1, Number(template.sessionsCount) || 1);
      days = Math.max(1, Number(template.validityDays) || 90);
      packagePrice = Math.max(0, Number(template.price) || 0);
      packageDescription = template.description || '';
      resolvedTemplateId = template._id.toString();
    }

    const rawModeStr = String(paymentMethod || '').trim().toLowerCase();
    const normalizedMode =
      rawModeStr === 'cash'
        ? 'Cash'
        : rawModeStr === 'card'
        ? 'Card'
        : rawModeStr === 'wallet'
        ? 'Wallet'
        : rawModeStr === 'split'
        ? 'Split'
        : rawModeStr === 'complimentary'
        ? 'Complimentary'
        : 'UPI';

    const pkgSplitRaw = req.body?.splitDetails;
    let sanitizedPkgSplit: { cash: number; card: number; upi: number; wallet: number } | undefined;

    let appliedCouponDoc: ISalonCoupon | null = null;
    let couponDiscountAmount = 0;
    let appliedCouponCode: string | undefined;

    if (couponCode && String(couponCode).trim() && normalizedMode !== 'Complimentary' && packagePrice > 0) {
      const couponCheck = await evaluateAndValidateSalonCoupon({
        tenantId,
        branchId,
        code: String(couponCode),
        subtotal: packagePrice,
        clientId: client._id.toString(),
        clientPhone: client.phone,
        itemTypes: ['package'],
      });
      if (!couponCheck.valid) {
        return res.status(couponCheck.status).json({ success: false, error: couponCheck.error });
      }
      appliedCouponDoc = couponCheck.coupon;
      couponDiscountAmount = couponCheck.discountAmount;
      appliedCouponCode = couponCheck.coupon.code;
    }

    const taxableBeforeGst = Math.max(0, round2(packagePrice - couponDiscountAmount));
    const pkgInvSettings = await getResolvedInventorySettings(tenantId, branchId);
    const pkgApplyGst = req.body?.applyGst !== false && Number(req.body?.taxPercentage) !== 0;
    const pkgGstRate = !pkgApplyGst
      ? 0
      : req.body?.taxPercentage !== undefined && Number.isFinite(Number(req.body.taxPercentage)) && Number(req.body.taxPercentage) > 0
      ? Number(req.body.taxPercentage)
      : Number(pkgInvSettings.defaultGstRate ?? 18);
    const pkgTaxBreak = extractTaxBreakdown(taxableBeforeGst, pkgGstRate, false);
    const salonSnapshotForPkg = await resolveSalonInvoiceSnapshot(tenantId, branchId);
    const salonStateMatchPkg = String(salonSnapshotForPkg?.gstin || '').trim().match(/^(\d{2})/);
    const clientStateMatchPkg = String(req.body?.clientGstin || '').trim().match(/^(\d{2})/);
    const isPkgInterState =
      req.body?.isInterState === true ||
      Boolean(salonStateMatchPkg && clientStateMatchPkg && salonStateMatchPkg[1] !== clientStateMatchPkg[1]);
    const pkgIgst = isPkgInterState ? pkgTaxBreak.gstAmount : 0;
    const pkgCgst = isPkgInterState ? 0 : round2(pkgTaxBreak.gstAmount / 2);
    const pkgSgst = isPkgInterState ? 0 : round2(pkgTaxBreak.gstAmount - pkgCgst);
    const netPayable = round2(pkgTaxBreak.netExTax + pkgIgst + pkgCgst + pkgSgst);

    if (normalizedMode === 'Wallet' && netPayable > 0 && (client.walletBalance || 0) < netPayable) {
      return res.status(400).json({
        success: false,
        error: `Insufficient wallet balance. ${client.name} has ₹${(client.walletBalance || 0).toLocaleString('en-IN')} available, but package fee is ₹${netPayable.toLocaleString('en-IN')}.`
      });
    }

    if (normalizedMode === 'Split' && netPayable > 0) {
      if (!pkgSplitRaw || typeof pkgSplitRaw !== 'object') {
        return res.status(400).json({
          success: false,
          error: 'splitDetails breakdown is required for split package payments.',
        });
      }
      const sCash = round2(Number(pkgSplitRaw.cash ?? 0));
      const sUpi = round2(Number(pkgSplitRaw.upi ?? 0));
      const sCard = round2(Number(pkgSplitRaw.card ?? 0));
      const sWallet = round2(Number(pkgSplitRaw.wallet ?? 0));
      if (
        !Number.isFinite(sCash) || sCash < 0 ||
        !Number.isFinite(sUpi) || sUpi < 0 ||
        !Number.isFinite(sCard) || sCard < 0 ||
        !Number.isFinite(sWallet) || sWallet < 0
      ) {
        return res.status(400).json({
          success: false,
          error: 'Split payment tender amounts must be non-negative numbers.',
        });
      }
      const splitSum = round2(sCash + sUpi + sCard + sWallet);
      if (Math.abs(splitSum - netPayable) > 1) {
        return res.status(400).json({
          success: false,
          error: `Split tender breakdown (${splitSum}) must match net payable (${netPayable}).`,
        });
      }
      if (sWallet > 0 && round2(Number(client.walletBalance || 0)) < sWallet) {
        return res.status(400).json({
          success: false,
          error: `Insufficient wallet balance. ${client.name} has ₹${(client.walletBalance || 0).toLocaleString('en-IN')} available.`,
        });
      }
      sanitizedPkgSplit = { cash: sCash, card: sCard, upi: sUpi, wallet: sWallet };
    }

    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + days);

    let createdInvoice: any = null;
    if ((packagePrice > 0 || appliedCouponCode) && normalizedMode !== 'Complimentary') {
      const invoiceId = generateSalonCode('INV-SLN');
      const invoicePaymentMethod =
        normalizedMode === 'Cash'
          ? 'cash'
          : normalizedMode === 'Card'
          ? 'card'
          : normalizedMode === 'Wallet'
          ? 'wallet'
          : normalizedMode === 'Split'
          ? 'split'
          : 'upi';

      createdInvoice = await SalonInvoice.create({
        tenantId,
        branchId,
        invoiceId,
        clientId: client._id.toString(),
        clientName: client.name,
        clientPhone: client.phone,
        clientEmail: client.email || undefined,
        salonSnapshot: salonSnapshotForPkg,
        lineItems: [
          {
            itemType: 'package',
            itemId: resolvedTemplateId,
            name: packageName || 'Custom Styling Pass',
            category: 'Packages & Passes',
            hsnSac: '999729',
            sessionsCount: totalSessions,
            validityDays: days,
            packageDescription,
            quantity: 1,
            unitPrice: packagePrice,
            totalPrice: packagePrice,
            gstRate: pkgGstRate,
            taxInclusive: false,
            discountAmount: couponDiscountAmount,
            netTaxableAmount: pkgTaxBreak.netExTax,
            cgstAmount: pkgCgst,
            sgstAmount: pkgSgst,
            igstAmount: pkgIgst,
          }
        ],
        subtotal: packagePrice,
        discountType: appliedCouponDoc ? appliedCouponDoc.type : 'fixed',
        discountValue: appliedCouponDoc ? appliedCouponDoc.value : 0,
        discountAmount: couponDiscountAmount,
        ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
        taxPercentage: pkgGstRate,
        cgstAmount: pkgCgst,
        sgstAmount: pkgSgst,
        igstAmount: pkgIgst,
        totalAmount: netPayable,
        paymentMethod: invoicePaymentMethod,
        ...(sanitizedPkgSplit ? { splitDetails: sanitizedPkgSplit } : {}),
        status: 'paid',
        paidAt: new Date(),
        packagesProvisioned: true,
        inventoryDeducted: true,
        crmSettled: true,
        notes: notes
          ? String(notes).trim()
          : `Prepaid package pass enrolled via Loyalty & Packages (${totalSessions} sessions · ${days} days${appliedCouponCode ? ` · Coupon ${appliedCouponCode}` : ''})`,
      });

      if (appliedCouponDoc) {
        const pkgCouponOk = await recordSalonCouponRedemption({
          tenantScope,
          couponId: String(appliedCouponDoc._id),
          clientId: client._id.toString(),
          clientPhone: client.phone,
          clientName: client.name,
          invoiceId: createdInvoice.invoiceId,
          discountAmount: couponDiscountAmount,
        });
        if (!pkgCouponOk && Number(appliedCouponDoc.totalMaxUses || 0) > 0) {
          await SalonInvoice.deleteOne({ _id: createdInvoice._id, tenantId: tenantScope }).catch(() => {});
          return res.status(409).json({
            success: false,
            error: `Promo code "${appliedCouponDoc.code}" has reached its maximum usage limit.`,
            code: 'COUPON_USAGE_LIMIT_REACHED',
          });
        }
      }

      const pkgPolicy = await getEffectiveSalonPolicy(tenantId, branchId);
      const pkgPtsPer100 = Math.max(0, Number(pkgPolicy.pointsEarnPer100Inr ?? 1));
      client.totalSpent = (client.totalSpent || 0) + netPayable;
      client.loyaltyPoints = (client.loyaltyPoints || 0) + Math.floor((netPayable / 100) * pkgPtsPer100);
      if (normalizedMode === 'Wallet') {
        client.walletBalance = Math.max(0, (client.walletBalance || 0) - netPayable);
      } else if (normalizedMode === 'Split' && sanitizedPkgSplit?.wallet) {
        client.walletBalance = Math.max(0, round2((client.walletBalance || 0) - sanitizedPkgSplit.wallet));
      }
      client.lastVisit = new Date();
      if (!client.branchId) client.branchId = branchId;
    }

    const newPkg: any = {
      name: packageName || 'Custom Styling Pass',
      templateId: resolvedTemplateId,
      invoiceId: createdInvoice ? createdInvoice.invoiceId : undefined,
      branchId: branchId && branchId !== 'all' ? branchId : client.branchId || 'main',
      totalSessions,
      remainingSessions: totalSessions,
      purchasedAt: new Date(),
      expiryDate,
      isActive: true
    };

    client.packages = client.packages || [];
    client.packages.push(newPkg);
    await client.save();
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    systemLogService.logInfo(
      'SALON',
      'PACKAGE_ENROLLED',
      `Assigned ${newPkg.name} (${totalSessions} sessions, ${normalizedMode}${packagePrice > 0 ? `, ₹${packagePrice}` : ''}) to ${client.name}.`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: {
          clientId,
          templateId: resolvedTemplateId,
          invoiceId: createdInvoice?.invoiceId,
          paymentMethod: normalizedMode,
          packageName: newPkg.name,
          totalSessions,
          packagePrice,
          expiryDate
        },
        target: { type: 'salon_client', id: clientId }
      }
    );

    return res.status(200).json({
      success: true,
      client,
      package: client.packages[client.packages.length - 1],
      invoice: createdInvoice
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /packages/sell error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/packages/redeem
 * Redeem 1 session from a client's active package.
 */
router.post('/packages/redeem', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { clientId, packageId, serviceId, serviceName, staffId, staffName, notes } = req.body;

    if (!clientId || !mongoose.Types.ObjectId.isValid(String(clientId)) || !packageId) {
      return res.status(400).json({ success: false, error: 'Valid clientId and packageId are required.' });
    }

    const tenantScope = await getTenantQueryValue(tenantId);
    const client = await SalonClient.findOne({
      _id: clientId,
      tenantId: tenantScope
    });

    if (!client) {
      return res.status(404).json({ success: false, error: 'Client not found.' });
    }

    const pkg = (client.packages || []).find((p: any) => p._id.toString() === String(packageId));
    if (!pkg) {
      return res.status(404).json({ success: false, error: 'Package not found on client profile.' });
    }

    if (pkg.expiryDate && new Date(pkg.expiryDate).getTime() < Date.now()) {
      pkg.isActive = false;
      await client.save();
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);
      return res.status(400).json({
        success: false,
        error: `This package expired on ${new Date(pkg.expiryDate).toLocaleDateString('en-IN')}.`
      });
    }

    if (pkg.remainingSessions <= 0) {
      return res.status(400).json({ success: false, error: 'No remaining sessions in this package.' });
    }
    const redeemCaps = await loadSalonTenantCapabilities(tenantId);
    if (!redeemCaps.features.packagesAndGiftCards) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        requiredTier: 'pro',
        currentTier: redeemCaps.id,
        feature: 'packagesAndGiftCards',
        error: 'Package redemption requires Salon Pro or higher.',
      });
    }
    const pkgOriginBranch = String(pkg.branchId || client.branchId || '').trim();
    if (
      pkgOriginBranch &&
      branchId &&
      branchId !== 'all' &&
      normalizeSalonBranchId(pkgOriginBranch) !== normalizeSalonBranchId(String(branchId)) &&
      !redeemCaps.features.crossBranchPackageRoaming
    ) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        requiredTier: 'ultra',
        currentTier: redeemCaps.id,
        feature: 'crossBranchPackageRoaming',
        error: `Cross-branch package redemption (${pkgOriginBranch} -> ${branchId}) requires Salon Ultra.`,
      });
    }

    let resolvedServiceName = typeof serviceName === 'string' && serviceName.trim() ? serviceName.trim() : '';
    let resolvedPkgTpl: any = null;
    if (pkg.templateId && mongoose.Types.ObjectId.isValid(String(pkg.templateId))) {
      resolvedPkgTpl = await SalonPackageTemplate.findOne({ _id: pkg.templateId, tenantId: tenantScope })
        .select('servicesIncluded includedServices name')
        .lean()
        .catch(() => null);
    }
    if (!resolvedServiceName && resolvedPkgTpl) {
      if (resolvedPkgTpl.includedServices?.length > 0) {
        resolvedServiceName = String(resolvedPkgTpl.includedServices[0]).trim();
      } else if (resolvedPkgTpl.servicesIncluded?.[0]?.serviceName) {
        resolvedServiceName = String(resolvedPkgTpl.servicesIncluded[0].serviceName).trim();
      }
    }

    // BUG-97 BE: Enforce package includedServices whitelist when configured on the template
    const allowedIncludedList: string[] = Array.isArray(resolvedPkgTpl?.includedServices)
      ? resolvedPkgTpl.includedServices.map((s: any) => String(s || '').trim()).filter(Boolean)
      : [];
    if (allowedIncludedList.length > 0) {
      let checkName = resolvedServiceName;
      if (!checkName && serviceId && mongoose.Types.ObjectId.isValid(String(serviceId))) {
        const svcDoc: any = await SalonService.findOne({ _id: serviceId, tenantId: tenantScope }).select('name').lean().catch(() => null);
        if (svcDoc?.name) checkName = String(svcDoc.name).trim();
      }
      if (checkName) {
        const normalizedAllowed = new Set(allowedIncludedList.map((s) => s.toLowerCase()));
        if (!normalizedAllowed.has(checkName.toLowerCase())) {
          return res.status(400).json({
            success: false,
            code: 'SERVICE_NOT_IN_PACKAGE',
            error: `"${checkName}" is not eligible for package "${pkg.name}". Allowed services: ${allowedIncludedList.join(', ')}.`,
          });
        }
      }
    }
    const historyServiceLabel = resolvedServiceName || `${pkg.name} (Session)`;

    pkg.remainingSessions -= 1;
    if (pkg.remainingSessions === 0) {
      pkg.isActive = false;
    }
    client.totalVisits = (client.totalVisits || 0) + 1;
    client.lastVisit = new Date();
    client.treatmentHistory = client.treatmentHistory || [];
    client.treatmentHistory.unshift({
      date: new Date(),
      serviceName: historyServiceLabel,
      stylistName: typeof staffName === 'string' && staffName.trim() ? staffName.trim() : 'Stylist',
      price: 0,
      notes: notes ? String(notes).trim() : `Package Redemption: ${pkg.name} (${pkg.remainingSessions} left)`,
    });

    await client.save();
    await syncSalonClientToCustomer(client, { branchId }).catch(() => null);

    let backbarResult = { deductedCount: 0, totalBackbarCost: 0 };
    if (serviceId || resolvedServiceName) {
      backbarResult = await deductServiceRecipeConsumables({
        tenantId,
        branchId: client.branchId || branchId,
        serviceId: serviceId ? String(serviceId) : undefined,
        serviceName: historyServiceLabel,
        quantity: 1,
        clientName: client.name,
        staffId: staffId ? String(staffId) : undefined,
        staffName: staffName ? String(staffName) : undefined,
        performedBy: String((req as any).user?.name || (req as any).user?.email || 'Salon Staff'),
      }).catch(() => ({ deductedCount: 0, totalBackbarCost: 0 }));
    }

    systemLogService.logInfo(
      'SALON',
      'PACKAGE_SESSION_REDEEMED',
      `Redeemed 1 session from ${pkg.name} for ${client.name}. (${pkg.remainingSessions} remaining).`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: {
          clientId,
          packageId,
          remainingSessions: pkg.remainingSessions,
          serviceName: historyServiceLabel,
          backbarDeductedCount: backbarResult.deductedCount,
        },
        target: { type: 'salon_client', id: clientId }
      }
    );

    return res.status(200).json({
      success: true,
      remainingSessions: pkg.remainingSessions,
      backbarDeducted: backbarResult.deductedCount,
      message: `Session redeemed successfully. ${pkg.remainingSessions} sessions left.`
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /packages/redeem error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PROMO COUPONS & USAGE GOVERNANCE ROUTES
// ─────────────────────────────────────────────────────────────────────────────

/**
 * GET /api/salon/coupons
 * List all promo coupons with validity dates, frequency limits, total caps & redemption stats.
 */
router.get(
  '/coupons',
  requireSalonManager,
  requireSalonPlanFeature('couponsAndAutoTierDiscounts', 'Promo coupons & Happy Hour rules require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await seedCouponsIfEmpty(tenantId, branchId);

    const { status, scope, search } = req.query;
    const baseFilter = await buildSalonFilter(tenantId, { branchId });
    const extra: Record<string, any> = {};
    if (scope && scope !== 'all_scopes') {
      extra.applicableTo = scope;
    }
    let searchOr: any[] | undefined;
    if (search && String(search).trim()) {
      const safe = escapeRegex(String(search));
      searchOr = [
        { code: { $regex: safe, $options: 'i' } },
        { title: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
      ];
    }

    const filter = await buildSalonFilter(tenantId, { branchId, extra, searchOr });
    const allBranchCoupons = await SalonCoupon.find(baseFilter).sort({ createdAt: -1 }).lean();
    let coupons = await SalonCoupon.find(filter).sort({ createdAt: -1 }).lean();

    const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const computeLifecycleStatus = (c: any): 'active' | 'scheduled' | 'expired' | 'exhausted' | 'inactive' => {
      if (c.active === false) return 'inactive';
      if (c.validFrom && todayIso < c.validFrom) return 'scheduled';
      if (c.validUntil && todayIso > c.validUntil) return 'expired';
      if (c.totalMaxUses > 0 && (c.usedCount || 0) >= c.totalMaxUses) return 'exhausted';
      return 'active';
    };

    const stats = {
      total: allBranchCoupons.length,
      active: 0,
      scheduled: 0,
      expired: 0,
      exhausted: 0,
      inactive: 0,
      totalRedemptions: 0,
    };
    allBranchCoupons.forEach((c: any) => {
      const st = computeLifecycleStatus(c);
      stats[st] += 1;
      stats.totalRedemptions += Number(c.usedCount || 0);
    });

    if (status && status !== 'all') {
      coupons = coupons.filter((c: any) => computeLifecycleStatus(c) === status);
    }

    return res.status(200).json({
      success: true,
      coupons: coupons.map((c: any) => ({
        ...c,
        lifecycleStatus: computeLifecycleStatus(c),
      })),
      stats,
    });
  } catch (err: any) {
    console.error('[SalonRouter] GET /coupons error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/coupons
 * Create a governed promo coupon with validity dates, per-client frequency & total user cap.
 */
router.post(
  '/coupons',
  requireSalonManager,
  requireSalonPlanFeature('couponsAndAutoTierDiscounts', 'Promo coupons & Happy Hour rules require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      code,
      title,
      description,
      type,
      value,
      maxDiscountAmount,
      minSubtotal,
      applicableTo,
      validFrom,
      validUntil,
      firstVisitOnly,
      validDaysOfWeek,
      perUserLimit,
      totalMaxUses,
      active,
    } = req.body;

    const normalizedCode = String(code || '').trim().toUpperCase().replace(/\s+/g, '');
    if (!normalizedCode || normalizedCode.length < 3) {
      return res.status(400).json({ success: false, error: 'Coupon code must be at least 3 characters (no spaces).' });
    }
    const numericValue = Math.max(0, Number(value) || 0);
    if (numericValue <= 0) {
      return res.status(400).json({ success: false, error: 'Discount value must be greater than zero.' });
    }
    if (type === 'percentage' && numericValue > 100) {
      return res.status(400).json({ success: false, error: 'Percentage discount cannot exceed 100%.' });
    }

    const fromStr = validFrom ? String(validFrom).trim() : '';
    const untilStr = validUntil ? String(validUntil).trim() : '';
    if (fromStr && untilStr && fromStr > untilStr) {
      return res.status(400).json({ success: false, error: 'End date must be on or after the start date.' });
    }

    const existing = await SalonCoupon.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { code: normalizedCode } })
    );
    if (existing) {
      return res.status(409).json({ success: false, error: `Coupon code "${normalizedCode}" already exists.` });
    }

    const coupon = await SalonCoupon.create({
      tenantId,
      branchId: branchId && branchId !== 'all' ? branchId : 'main',
      code: normalizedCode,
      title: title ? String(title).trim() : normalizedCode,
      description: description ? String(description).trim() : '',
      type: type === 'fixed' ? 'fixed' : 'percentage',
      value: numericValue,
      maxDiscountAmount: Math.max(0, Number(maxDiscountAmount) || 0),
      minSubtotal: Math.max(0, Number(minSubtotal) || 0),
      applicableTo: ['all', 'packages', 'services', 'retail'].includes(String(applicableTo))
        ? applicableTo
        : 'all',
      validFrom: fromStr,
      validUntil: untilStr,
      firstVisitOnly: Boolean(firstVisitOnly),
      validDaysOfWeek: Array.isArray(validDaysOfWeek)
        ? Array.from(new Set(validDaysOfWeek.map((d: any) => Number(d)).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)))
        : [],
      perUserLimit: Math.max(0, Math.round(Number(perUserLimit) || 0)),
      totalMaxUses: Math.max(0, Math.round(Number(totalMaxUses) || 0)),
      usedCount: 0,
      active: active !== false,
      redemptions: [],
    });

    systemLogService.logInfo(
      'SALON',
      'COUPON_CREATED',
      `Created promo coupon ${coupon.code} (${coupon.type === 'percentage' ? `${coupon.value}%` : `₹${coupon.value}`}, per-client limit: ${coupon.perUserLimit || 'Unlimited'}).`,
      {
        tenantId,
        req,
        vertical: 'salon',
        target: { type: 'salon_coupon', id: String(coupon._id), name: coupon.code },
      }
    );

    return res.status(201).json({ success: true, coupon });
  } catch (err: any) {
    console.error('[SalonRouter] POST /coupons error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/coupons/:id
 * Update coupon configuration (validity dates, per-client frequency, total cap, active state, discount).
 */
router.put(
  '/coupons/:id',
  requireSalonManager,
  requireSalonPlanFeature('couponsAndAutoTierDiscounts', 'Promo coupons & Happy Hour rules require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Coupon not found.' });
    }
    const tenantScope = await getTenantQueryValue(tenantId);
    const couponFilter = await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } });
    const updateData = pickAllowedFields(req.body, [
      'code',
      'title',
      'description',
      'type',
      'value',
      'maxDiscountAmount',
      'minSubtotal',
      'applicableTo',
      'validFrom',
      'validUntil',
      'firstVisitOnly',
      'validDaysOfWeek',
      'perUserLimit',
      'totalMaxUses',
      'active',
    ]);
    if (updateData.firstVisitOnly !== undefined) {
      updateData.firstVisitOnly = Boolean(updateData.firstVisitOnly);
    }
    if (Array.isArray(updateData.validDaysOfWeek)) {
      updateData.validDaysOfWeek = Array.from(
        new Set(updateData.validDaysOfWeek.map((d: any) => Number(d)).filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6))
      );
    }

    if (updateData.code !== undefined) {
      updateData.code = String(updateData.code).trim().toUpperCase().replace(/\s+/g, '');
      if (updateData.code.length < 3) {
        return res.status(400).json({ success: false, error: 'Coupon code must be at least 3 characters.' });
      }
      const dup = await SalonCoupon.findOne({
        _id: { $ne: req.params.id },
        tenantId: tenantScope,
        code: updateData.code,
      });
      if (dup) {
        return res.status(409).json({ success: false, error: `Coupon code "${updateData.code}" already exists.` });
      }
    }
    if (updateData.value !== undefined) {
      updateData.value = Math.max(0, Number(updateData.value) || 0);
      if (updateData.value <= 0) {
        return res.status(400).json({ success: false, error: 'Discount value must be greater than zero.' });
      }
    }
    if (updateData.type === 'percentage' && Number(updateData.value) > 100) {
      return res.status(400).json({ success: false, error: 'Percentage discount cannot exceed 100%.' });
    }
    if (updateData.maxDiscountAmount !== undefined) {
      updateData.maxDiscountAmount = Math.max(0, Number(updateData.maxDiscountAmount) || 0);
    }
    if (updateData.minSubtotal !== undefined) {
      updateData.minSubtotal = Math.max(0, Number(updateData.minSubtotal) || 0);
    }
    if (updateData.perUserLimit !== undefined) {
      updateData.perUserLimit = Math.max(0, Math.round(Number(updateData.perUserLimit) || 0));
    }
    if (updateData.totalMaxUses !== undefined) {
      updateData.totalMaxUses = Math.max(0, Math.round(Number(updateData.totalMaxUses) || 0));
    }
    const existingDoc: any = await SalonCoupon.findOne(couponFilter).lean();
    if (!existingDoc) {
      return res.status(404).json({ success: false, error: 'Coupon not found.' });
    }
    const nextFrom = updateData.validFrom !== undefined ? String(updateData.validFrom || '').trim() : existingDoc.validFrom;
    const nextUntil = updateData.validUntil !== undefined ? String(updateData.validUntil || '').trim() : existingDoc.validUntil;
    if (nextFrom && nextUntil && nextFrom > nextUntil) {
      return res.status(400).json({ success: false, error: 'End date must be on or after the start date.' });
    }

    const updated = await SalonCoupon.findOneAndUpdate(
      couponFilter,
      { $set: updateData },
      { new: true }
    );
    return res.status(200).json({ success: true, coupon: updated });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /coupons/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/coupons/:id
 * Delete a promo coupon.
 */
router.delete('/coupons/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Coupon not found.' });
    }
    const deleted = await SalonCoupon.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Coupon not found.' });
    }
    return res.status(200).json({ success: true, message: 'Coupon deleted.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /coupons/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/seed-mock
 * Isolated demo seeder for Salon & Spa OS.
 * Supports ?reset=true to wipe only salon collections and repopulate fresh mock dataset.
 */
router.post('/seed-mock', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const demo = await isDemoTenantId(tenantId);
    if (!demo && req.body?.confirmSeed !== true) {
      return res.status(403).json({
        success: false,
        error: 'Mock dataset seeding is restricted to demo workspaces unless explicitly confirmed.'
      });
    }
    const rawSize = req.query.size ?? req.body?.size;
    const isReset = req.query.reset === 'true' || req.body?.reset === true;
    const hasExplicitSize = rawSize !== undefined && rawSize !== null && String(rawSize).trim() !== '';

    if (!isReset && !hasExplicitSize) {
      const existingCount = await SalonAppointment.countDocuments({ tenantId });
      if (existingCount > 0) {
        return res.status(200).json({
          message: 'Salon data already exists',
          seeded: false,
          appointmentsCount: existingCount
        });
      }
    }

    const size = normalizeDemoSize(rawSize, 'medium');
    clearSecondarySalonBranchSeedCache(tenantId);
    const summary = await seedSalonDataset(tenantId, size, true, { preserveBranches: !demo });

    systemLogService.logInfo(
      'SALON',
      'SALON_MOCK_SEEDED',
      `Salon ${size} mock dataset seeded (${summary.appointmentsCount} appointments, ${summary.staffCount} stylists, ${summary.productsCount} products, ${summary.invoicesCount} invoices).`,
      {
        tenantId,
        req,
        vertical: 'salon',
        details: { ...summary, isReset },
        target: { type: 'salon_dataset', id: tenantId }
      }
    );

    return res.status(201).json({
      message: `Seeded Salon & Spa OS (${size}) mock dataset successfully`,
      seeded: true,
      ...summary
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /seed-mock error:', err);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/salon/reputation
 * Load persisted Google Business Profile & review telemetry from SalonSettings.
 */
router.get('/reputation', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const settings = await getOrCreateSalonSettings(tenantId, branchId);
    return res.status(200).json({
      success: true,
      reputation: settings.googleProfile || {
        businessName: settings.branchName || 'Tharo Salon & Spa',
        placeId: '',
        rating: 4.8,
        reviewCount: 0,
        directCount: 0,
        mapsUrl: '',
        reviewUrl: ''
      }
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/reputation
 * Save Google Business Profile link, Place ID, rating, and review URL to SalonSettings.
 */
router.put('/reputation', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const settings = await getOrCreateSalonSettings(tenantId, branchId);
    const { businessName, placeId, rating, reviewCount, directCount, mapsUrl, reviewUrl } = req.body;
    settings.googleProfile = {
      businessName: businessName !== undefined ? String(businessName).trim() : (settings.googleProfile?.businessName || settings.branchName),
      placeId: placeId !== undefined ? String(placeId).trim() : (settings.googleProfile?.placeId || ''),
      rating: rating !== undefined ? Number(rating) : (settings.googleProfile?.rating ?? 4.8),
      reviewCount: reviewCount !== undefined ? Number(reviewCount) : (settings.googleProfile?.reviewCount ?? 0),
      directCount: directCount !== undefined ? Number(directCount) : (settings.googleProfile?.directCount ?? 0),
      mapsUrl: mapsUrl !== undefined ? String(mapsUrl).trim() : (settings.googleProfile?.mapsUrl || ''),
      reviewUrl: reviewUrl !== undefined ? String(reviewUrl).trim() : (settings.googleProfile?.reviewUrl || ''),
      lastSyncedAt: new Date()
    };
    await settings.save();
    return res.status(200).json({ success: true, reputation: settings.googleProfile });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/reputation/resolve-link
 * Resolves a Google Maps shortlink, g.page review link, or Google Place link and persists metadata to SalonSettings.
 */
router.post('/reputation/resolve-link', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { url } = req.body;
    if (!url || typeof url !== 'string') {
      return res.status(400).json({ success: false, error: 'Google link is required' });
    }

    const trimmedUrl = url.trim();
    if (!/^https?:\/\//i.test(trimmedUrl)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid http/https Google Business link' });
    }

    const { tenantName } = await resolveMongoTenantId(tenantId);
    const settings = await getOrCreateSalonSettings(tenantId, branchId);

    let placeId = settings.googleProfile?.placeId || '';
    let businessName = '';
    let rating = settings.googleProfile?.rating ?? 4.8;
    let reviewCount = settings.googleProfile?.reviewCount ?? 0;
    const directCount = settings.googleProfile?.directCount ?? 0;
    let finalUrl = trimmedUrl;

    try {
      // Follow HTTP redirects (supports maps.app.goo.gl, g.page/r/..., share.google, etc.) with full SSRF validation
      const response = await safeFollowGet(trimmedUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        timeout: 8000,
      });
      finalUrl = response.finalUrl || trimmedUrl;

      // Extract placeid from query parameter (?placeid=...) or write-review CID pattern
      const pidMatch = finalUrl.match(/placeid=([A-Za-z0-9_-]+)/i) || finalUrl.match(/!1s(ChIJ[A-Za-z0-9_-]+)/);
      if (pidMatch) {
        placeId = pidMatch[1];
      }

      // Extract business name from URL path (/maps/place/Business+Name/...)
      const nameMatch = finalUrl.match(/\/maps\/place\/([^/@?]+)/i);
      if (nameMatch) {
        businessName = decodeURIComponent(nameMatch[1].replace(/\+/g, ' '));
      }

      // Attempt lightweight <title> extraction when HTML is returned
      if (!businessName) {
        const contentType = String(response.headers?.['content-type'] || '');
        if (contentType.includes('text/html')) {
          const html = response.text || '';
          const titleMatch = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i) || html.match(/<title>([^<]+)<\/title>/i);
          if (titleMatch?.[1]) {
            const rawTitle = titleMatch[1].replace(/\s*[-|·]\s*Google Maps.*$/i, '').trim();
            if (rawTitle && !rawTitle.toLowerCase().includes('google maps')) {
              businessName = rawTitle;
            }
          }
        }
      }
    } catch (fetchErr: any) {
      if (fetchErr instanceof SsrfBlockedError || fetchErr?.code === 'SSRF_BLOCKED') {
        return res.status(400).json({
          success: false,
          code: 'SSRF_BLOCKED',
          error: fetchErr.message || 'Blocked unsafe or private network URL.',
        });
      }
      console.warn('[ReputationResolver] External link follow warning:', fetchErr.message);
    }

    if (!businessName) {
      businessName = settings.googleProfile?.businessName || tenantName || 'Verified Google Business';
    }

    // If an official GOOGLE_MAPS_API_KEY is configured in .env, query Places API v1 live
    if (process.env.GOOGLE_MAPS_API_KEY && placeId) {
      try {
        const gRes = await safeAxiosRequest<any>(
          `https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?fields=displayName,rating,userRatingCount&key=${encodeURIComponent(process.env.GOOGLE_MAPS_API_KEY)}`,
          { method: 'GET', allowedHosts: ['places.googleapis.com'], timeout: 8000 }
        );
        const gData = gRes.data;
        if (gData?.displayName?.text) businessName = gData.displayName.text;
        if (gData?.rating) rating = gData.rating;
        if (gData?.userRatingCount !== undefined) reviewCount = gData.userRatingCount;
      } catch (gErr: any) {
        console.warn('[ReputationResolver] Google Places API live query warning:', gErr.message);
      }
    }

    settings.googleProfile = {
      businessName,
      placeId,
      rating,
      reviewCount,
      directCount,
      mapsUrl: trimmedUrl,
      reviewUrl: placeId ? `https://search.google.com/local/writereview?placeid=${placeId}` : finalUrl,
      lastSyncedAt: new Date()
    };
    await settings.save();

    return res.status(200).json({
      success: true,
      placeId,
      businessName,
      rating,
      reviewCount,
      directCount,
      googleMapsUrl: trimmedUrl,
      reviewUrl: settings.googleProfile.reviewUrl,
      finalResolvedUrl: finalUrl
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /reputation/resolve-link error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * ── SALON DIGITAL FORMS (CONSULTATIONS & CONSENT) ──────────────────────────
 */

const DEFAULT_SALON_TEMPLATES = [
  {
    title: 'Chemical Hair Color & Lightening Consent',
    category: 'Chemical & Color',
    description: 'Required liability waiver, scalp condition check, and 48-hour PPD patch test verification before bleaching or tinting.',
    estimatedMinutes: 3,
    requiresPatchTest: true,
    requiredForServices: ['French Balayage & Gloss Toner', 'Express Root Touch-Up & Color Lock', 'Full Head Platinum Lightening'],
    isPopular: true,
    fields: [
      { id: 'f1', label: 'Have you had a PPD skin patch test in the last 48 hours?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f2', label: 'Have you ever had an allergic reaction, burning, or blisters from hair dye?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f3', label: 'Have you used Henna or metallic salts on your hair in the past 12 months?', type: 'boolean', required: true, helpText: 'Metallic salts may cause chemical breakage when mixed with salon bleach.' },
      { id: 'f4', label: 'Do you currently have scalp abrasions, eczema, or sensitive irritation?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f5', label: 'Are you currently pregnant or nursing?', type: 'boolean', required: false, helpText: 'Hormonal changes can alter color absorption.' },
      { id: 'f6', label: 'Client Liability & Color Maintenance Consent', type: 'boolean', required: true, helpText: 'I understand that drastic color changes require multiple sessions and home care.' }
    ]
  },
  {
    title: 'Hydra-Oxygen Facial & Skin Care Consultation',
    category: 'Skin & Spa',
    description: 'Medical contraindications and dermatological check for extractions, peel serums, and suction facials.',
    estimatedMinutes: 4,
    requiresPatchTest: false,
    requiredForServices: ['Hydra-Oxygen Glow Facial', 'Charcoal Detox Deep Pore Cleansing'],
    isPopular: true,
    fields: [
      { id: 'f1', label: 'Primary Skin Concerns & Goals', type: 'select', options: ['Hydration & Glow', 'Acne & Blackheads', 'Anti-Aging & Fine Lines', 'Hyperpigmentation'], required: true },
      { id: 'f2', label: 'Are you currently using Retin-A, Tretinoin, or Glycolic Acid?', type: 'boolean', required: true, isAllergyTrigger: true, helpText: 'Must discontinue active retinoids 3 days prior to chemical extraction.' },
      { id: 'f3', label: 'Have you taken oral Accutane / Isotretinoin in the last 6 months?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f4', label: 'Have you received Botox or Dermal Fillers in the last 14 days?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f5', label: 'Do you have active cold sores, open blemishes, or sunburn?', type: 'boolean', required: true, isAllergyTrigger: true }
    ]
  },
  {
    title: 'Keratin Smoothing & Protein Treatment Waiver',
    category: 'Hair',
    description: 'Safety consultation and post-treatment 72-hour wash instructions for Brazilian Keratin & Cysteine.',
    estimatedMinutes: 2,
    requiresPatchTest: false,
    requiredForServices: ['Keratin Express Blowout & Frizz Seal', 'Cysteine Protein Smoothing'],
    isPopular: false,
    fields: [
      { id: 'f1', label: 'Hair Texture & Frizz Level', type: 'select', options: ['Fine / Wavy', 'Medium / Frizzy', 'Coarse / Coily / Resistant'], required: true },
      { id: 'f2', label: 'Do you experience respiratory sensitivities to thermal steam?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f3', label: 'I agree not to wash, tie, or pin my hair for 72 hours post-treatment', type: 'boolean', required: true }
    ]
  },
  {
    title: 'Nail Enhancements & Lash Extension Release',
    category: 'Nails & Lashes',
    description: 'Adhesive allergy screening and eye/nail bed contraindication waiver.',
    estimatedMinutes: 2,
    requiresPatchTest: true,
    requiredForServices: ['Russian Volume Lash Set', 'Gel Acrylic Sculpting'],
    isPopular: false,
    fields: [
      { id: 'f1', label: 'Do you have known sensitivities to cyanoacrylate or latex?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f2', label: 'Do you wear contact lenses?', type: 'boolean', required: true, helpText: 'Must be removed before lash application.' },
      { id: 'f3', label: 'Any active eye irritation, stye, or conjunctivitis?', type: 'boolean', required: true, isAllergyTrigger: true }
    ]
  },
  {
    title: 'Deep Tissue & Aromatherapy Massage Health Intake',
    category: 'Body & Massage',
    description: 'Physical health assessment, pressure preferences, and essential oil allergy screening.',
    estimatedMinutes: 3,
    requiresPatchTest: false,
    requiredForServices: ['Balinese Deep Tissue Massage', 'Swedish Aromatherapy Relaxation'],
    isPopular: false,
    fields: [
      { id: 'f1', label: 'Preferred Massage Pressure', type: 'select', options: ['Soft / Gentle Relaxation', 'Medium Stress Relief', 'Firm Deep Tissue'], required: true },
      { id: 'f2', label: 'Do you have high blood pressure or cardiac conditions?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f3', label: 'Any recent surgeries, spinal discs issues, or fractures?', type: 'boolean', required: true, isAllergyTrigger: true },
      { id: 'f4', label: 'Specific focus or injury areas to avoid', type: 'text', required: false }
    ]
  }
];

async function ensureSalonTemplates(tenantId: string) {
  if (!(await isDemoTenantId(tenantId)) || (await isSmallSeedMode(tenantId, 'salon'))) return;
  const tenantScope = await getTenantQueryValue(tenantId);
  const count = await SalonFormTemplate.countDocuments({ tenantId: tenantScope });
  if (count === 0) {
    const templatesWithTenant = DEFAULT_SALON_TEMPLATES.map(t => ({ ...t, tenantId }));
    await SalonFormTemplate.insertMany(templatesWithTenant);

    const createdTemplates = await SalonFormTemplate.find({ tenantId });
    const colorTemplate = createdTemplates.find(t => t.category === 'Chemical & Color');
    const facialTemplate = createdTemplates.find(t => t.category === 'Skin & Spa');
    const keratinTemplate = createdTemplates.find(t => t.category === 'Hair');

    if (colorTemplate) {
      await SalonFormSubmission.create([
        {
          tenantId,
          templateId: colorTemplate._id.toString(),
          formTitle: colorTemplate.title,
          category: colorTemplate.category,
          clientName: 'Kavita Sundaram',
          clientPhone: '+91 98201 11223',
          clientEmail: 'kavita@sundaram.in',
          stylistName: 'Simran K.',
          status: 'signed',
          submittedAt: new Date(Date.now() - 2 * 3600 * 1000),
          expiresAt: new Date(Date.now() + 180 * 24 * 3600 * 1000),
          hasAllergies: false,
          allergyDetails: [],
          signatureData: 'Signed on iPad Terminal (Biometric Verified)',
          patchTestDate: new Date(Date.now() - 48 * 3600 * 1000).toISOString().split('T')[0],
          answers: { f1: true, f2: false, f3: false, f4: false, f5: false, f6: true },
          notes: 'Patch test verified at Salon front desk on Nov 3. Clean result.'
        },
        {
          tenantId,
          templateId: colorTemplate._id.toString(),
          formTitle: colorTemplate.title,
          category: colorTemplate.category,
          clientName: 'Rohan Deshmukh',
          clientPhone: '+91 98450 66778',
          clientEmail: 'rohan.d@gmail.com',
          stylistName: 'Rahul M.',
          status: 'flagged',
          submittedAt: new Date(Date.now() - 24 * 3600 * 1000),
          expiresAt: new Date(Date.now() + 180 * 24 * 3600 * 1000),
          hasAllergies: true,
          allergyDetails: ['Scalp Sensitivity / Eczema reported', 'Previous mild tingling with bleach'],
          signatureData: 'Signed on Client Smartphone via WhatsApp Link',
          answers: { f1: true, f2: false, f3: false, f4: true, f5: false, f6: true },
          notes: 'Use Scalp Barrier Oil & 20-Vol Developer only. Avoid heat lamps.'
        }
      ]);
    }

    if (facialTemplate) {
      await SalonFormSubmission.create([
        {
          tenantId,
          templateId: facialTemplate._id.toString(),
          formTitle: facialTemplate.title,
          category: facialTemplate.category,
          clientName: 'Ananya Sharma',
          clientPhone: '+91 99120 33445',
          clientEmail: 'ananya.sharma@yahoo.com',
          stylistName: 'Priya N. (Spa Room 1)',
          status: 'signed',
          submittedAt: new Date(Date.now() - 3 * 3600 * 1000),
          expiresAt: new Date(Date.now() + 90 * 24 * 3600 * 1000),
          hasAllergies: false,
          allergyDetails: [],
          signatureData: 'Signed on iPad Terminal',
          answers: { f1: 'Hydration & Glow', f2: false, f3: false, f4: false, f5: false },
          notes: 'No active retinoid use. Client requested oxygen infusion boost.'
        },
        {
          tenantId,
          templateId: facialTemplate._id.toString(),
          formTitle: facialTemplate.title,
          category: facialTemplate.category,
          clientName: 'Sneha Patel',
          clientPhone: '+91 98111 22334',
          stylistName: 'Priya N. (Spa Room 1)',
          status: 'pending',
          submittedAt: new Date(),
          hasAllergies: false,
          allergyDetails: [],
          answers: {}
        }
      ]);
    }

    if (keratinTemplate) {
      await SalonFormSubmission.create({
        tenantId,
        templateId: keratinTemplate._id.toString(),
        formTitle: keratinTemplate.title,
        category: keratinTemplate.category,
        clientName: 'Meenakshi Sundaram',
        clientPhone: '+91 98201 11223',
        stylistName: 'Meera T.',
        status: 'signed',
        submittedAt: new Date(Date.now() - 1 * 3600 * 1000),
        expiresAt: new Date(Date.now() + 180 * 24 * 3600 * 1000),
        hasAllergies: false,
        allergyDetails: [],
        signatureData: 'Signed on Client Smartphone via WhatsApp Link',
        answers: { f1: 'Medium / Frizzy', f2: false, f3: true },
        notes: 'Advised client on sulfate-free shampoo home kit.'
      });
    }
  }
}

/**
 * GET /api/salon/forms/templates
 * Lists all active digital consultation & consent form templates
 */
router.get('/forms/templates', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await ensureSalonTemplates(tenantId);

    const extra: Record<string, any> = {};
    if (req.query.category && req.query.category !== 'all') {
      extra.category = req.query.category;
    }

    let searchOr: any[] | undefined;
    if (req.query.search && String(req.query.search).trim()) {
      const safe = escapeRegex(String(req.query.search));
      searchOr = [
        { title: { $regex: safe, $options: 'i' } },
        { category: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } }
      ];
    }

    const filter = await buildSalonFilter(tenantId, {
      branchId,
      extra,
      searchOr,
      includeDefaultFormTemplates: await isDemoTenantId(tenantId)
    });
    const templatesRaw = await SalonFormTemplate.find(filter).sort({ isPopular: -1, createdAt: 1 }).lean();
    const templates = templatesRaw.map((t: any) => ({
      ...t,
      publicToken: signPublicLinkToken({
        scope: 'salon_form',
        resourceId: String(t._id),
        tenantId: t.tenantId && t.tenantId !== 'default' ? String(t.tenantId) : undefined,
      }),
    }));
    return res.status(200).json({ success: true, templates });
  } catch (err: any) {
    console.error('[SalonRouter] GET /forms/templates error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/forms/templates
 * Create a reusable consultation/consent form template.
 */
router.post('/forms/templates', blockExplicitSalonPersonas(['accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      title,
      category,
      description,
      estimatedMinutes,
      requiresPatchTest,
      requiredForServices,
      fields,
      isPopular
    } = req.body;

    if (!title || !category) {
      return res.status(400).json({ success: false, error: 'Title and category are required.' });
    }

    const sanitizedFields = Array.isArray(fields) && fields.length > 0
      ? fields
          .filter((f: any) => f && String(f.label || '').trim())
          .map((f: any, idx: number) => ({
            id: String(f.id || `field_${idx + 1}`).trim(),
            label: String(f.label).trim(),
            type: ['text', 'select', 'checkbox', 'radio', 'textarea', 'boolean', 'date'].includes(String(f.type))
              ? String(f.type)
              : 'text',
            required: Boolean(f.required),
            isAllergyTrigger: Boolean(f.isAllergyTrigger),
            helpText: f.helpText ? String(f.helpText).trim() : undefined,
            options: Array.isArray(f.options)
              ? f.options.map((o: any) => String(o).trim()).filter(Boolean)
              : undefined
          }))
      : [
          { id: 'f1', label: 'Any known scalp, skin, or chemical allergies?', type: 'boolean', required: true, isAllergyTrigger: true },
          { id: 'f2', label: 'Additional medical or service notes', type: 'text', required: false }
        ];

    const template = await SalonFormTemplate.create({
      tenantId,
      branchId,
      title: String(title).trim(),
      category: String(category).trim(),
      description: description ? String(description).trim() : '',
      estimatedMinutes: Math.max(1, Math.min(60, Number(estimatedMinutes) || 3)),
      requiresPatchTest: Boolean(requiresPatchTest),
      requiredForServices: Array.isArray(requiredForServices)
        ? requiredForServices.map((s: any) => String(s).trim()).filter(Boolean)
        : [],
      isPopular: Boolean(isPopular),
      activeSubmissionsCount: 0,
      fields: sanitizedFields
    });

    if (!template.publicToken) {
      template.publicToken = signPublicLinkToken({
        scope: 'salon_form',
        resourceId: String(template._id),
        tenantId: template.tenantId && template.tenantId !== 'default' ? String(template.tenantId) : undefined,
      });
      await template.save();
    }

    return res.status(201).json({ success: true, template });
  } catch (err: any) {
    console.error('[SalonRouter] POST /forms/templates error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PUT /api/salon/forms/templates/:id
 * Update an existing consultation/consent form template.
 */
router.put('/forms/templates/:id', blockExplicitSalonPersonas(['accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Form template not found.' });
    }
    const {
      title,
      category,
      description,
      estimatedMinutes,
      requiresPatchTest,
      requiredForServices,
      fields,
      isPopular
    } = req.body;

    const update: Record<string, any> = {};
    if (title !== undefined) update.title = String(title).trim();
    if (category !== undefined) update.category = String(category).trim();
    if (description !== undefined) update.description = String(description).trim();
    if (estimatedMinutes !== undefined) update.estimatedMinutes = Math.max(1, Math.min(60, Number(estimatedMinutes) || 3));
    if (requiresPatchTest !== undefined) update.requiresPatchTest = Boolean(requiresPatchTest);
    if (isPopular !== undefined) update.isPopular = Boolean(isPopular);
    if (Array.isArray(requiredForServices)) {
      update.requiredForServices = requiredForServices.map((s: any) => String(s).trim()).filter(Boolean);
    }
    if (Array.isArray(fields) && fields.length > 0) {
      update.fields = fields
        .filter((f: any) => f && String(f.label || '').trim())
        .map((f: any, idx: number) => ({
          id: String(f.id || `field_${idx + 1}`).trim(),
          label: String(f.label).trim(),
          type: ['text', 'select', 'checkbox', 'radio', 'textarea', 'boolean', 'date'].includes(String(f.type))
            ? String(f.type)
            : 'text',
          required: Boolean(f.required),
          isAllergyTrigger: Boolean(f.isAllergyTrigger),
          helpText: f.helpText ? String(f.helpText).trim() : undefined,
          options: Array.isArray(f.options)
            ? f.options.map((o: any) => String(o).trim()).filter(Boolean)
            : undefined
        }));
    }

    const template = await SalonFormTemplate.findOneAndUpdate(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } }),
      { $set: update },
      { new: true }
    );
    if (!template) {
      return res.status(404).json({ success: false, error: 'Form template not found.' });
    }

    return res.status(200).json({ success: true, template });
  } catch (err: any) {
    console.error('[SalonRouter] PUT /forms/templates/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/forms/templates/:id
 * Delete a consultation/consent form template.
 */
router.delete('/forms/templates/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Form template not found.' });
    }
    const deleted = await SalonFormTemplate.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Form template not found.' });
    }
    return res.status(200).json({ success: true, message: 'Form template deleted.' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /forms/templates/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/forms/submissions
 * Lists all client submissions with filters by status, category, and search query
 */
router.get('/forms/submissions', blockExplicitSalonPersonas(['accountant']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    await ensureSalonTemplates(tenantId);
    const demo = await isDemoTenantId(tenantId);

    const extra: Record<string, any> = {};
    if (req.query.status && req.query.status !== 'all') {
      extra.status = req.query.status;
    }
    if (req.query.category && req.query.category !== 'all') {
      extra.category = req.query.category;
    }

    let searchOr: any[] | undefined;
    if (req.query.search && String(req.query.search).trim()) {
      const s = escapeRegex(String(req.query.search));
      searchOr = [
        { clientName: { $regex: s, $options: 'i' } },
        { clientPhone: { $regex: s, $options: 'i' } },
        { formTitle: { $regex: s, $options: 'i' } },
        { stylistName: { $regex: s, $options: 'i' } }
      ];
    }

    const query = await buildSalonFilter(tenantId, { branchId, extra, searchOr, includeDefaultFormTemplates: demo });
    const baseSubFilter = await buildSalonFilter(tenantId, { branchId, includeDefaultFormTemplates: demo });
    const baseTplFilter = await buildSalonFilter(tenantId, { branchId, includeDefaultFormTemplates: demo });

    const rawSubmissions = await SalonFormSubmission.find(query).sort({ submittedAt: -1, createdAt: -1 }).lean();
    const tieredSubmissions = await attachClientMembershipTiers(tenantId, rawSubmissions);
    const submissions = tieredSubmissions.map((sub: any) => ({
      ...sub,
      publicToken: signPublicLinkToken({
        scope: 'salon_form',
        resourceId: String(sub._id),
        tenantId: String(sub.tenantId || ''),
      }),
    }));

    // Summary stats
    const allSubs = await SalonFormSubmission.find(baseSubFilter).lean();
    const { start: startOfToday } = getIstDayBounds();

    const stats = {
      totalTemplates: await SalonFormTemplate.countDocuments(baseTplFilter),
      totalSubmissions: allSubs.length,
      signedToday: allSubs.filter(s => s.status === 'signed' && new Date(s.submittedAt || s.createdAt) >= startOfToday).length,
      pendingSignature: allSubs.filter(s => s.status === 'pending').length,
      flaggedAllergies: allSubs.filter(s => s.status === 'flagged' || s.hasAllergies).length
    };

    return res.status(200).json({ success: true, submissions, stats });
  } catch (err: any) {
    console.error('[SalonRouter] GET /forms/submissions error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/forms/submit
 * Submits a completed digital form with answers, signature, and allergy checks
 */
router.post('/forms/submit', blockExplicitSalonPersonas(['accountant', 'viewer']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const {
      templateId,
      formTitle,
      category,
      clientName,
      clientPhone,
      clientEmail,
      stylistName,
      answers = {},
      signatureData,
      notes,
      patchTestDate
    } = req.body;

    if (!templateId || !clientName || !clientPhone) {
      return res.status(400).json({ success: false, error: 'templateId, clientName, and clientPhone are required' });
    }

    const trimmedSig = String(signatureData || '').trim();
    if (!trimmedSig) {
      return res.status(400).json({ success: false, error: 'Client digital signature is required.' });
    }

    const tenantScope = await getTenantQueryValue(tenantId);
    const tenantIdsForTpl =
      typeof tenantScope === 'object' && Array.isArray((tenantScope as any)?.$in)
        ? Array.from(new Set([...(tenantScope as any).$in, 'default']))
        : [String(tenantScope), 'default'];
    const template = mongoose.Types.ObjectId.isValid(templateId)
      ? await SalonFormTemplate.findOne({ _id: templateId, tenantId: { $in: tenantIdsForTpl } })
      : null;
    let hasAllergies = false;
    const allergyDetails: string[] = [];

    if (template && template.fields) {
      for (const f of template.fields) {
        if (f.isAllergyTrigger && isDescriptiveAllergyPositive(answers[f.id])) {
          hasAllergies = true;
          allergyDetails.push(f.label);
        }
      }
    }

    const status = hasAllergies ? 'flagged' : 'signed';
    const expiresAt = new Date(Date.now() + 180 * 24 * 3600 * 1000); // 6 months validity

    const submission = await SalonFormSubmission.create({
      tenantId,
      branchId,
      templateId,
      formTitle: formTitle || template?.title || 'Salon Consultation Form',
      category: category || template?.category || 'Hair',
      clientName: String(clientName).trim(),
      clientPhone: normalizeIndianPhone(String(clientPhone)) || String(clientPhone).trim(),
      clientEmail: clientEmail?.trim(),
      stylistName: stylistName?.trim() || 'Any Senior Stylist',
      status,
      submittedAt: new Date(),
      expiresAt,
      hasAllergies,
      allergyDetails,
      signatureData: trimmedSig,
      notes,
      patchTestDate,
      answers,
      ipAddress: req.ip,
      device: req.headers['user-agent']
    });

    if (template) {
      template.activeSubmissionsCount = (template.activeSubmissionsCount || 0) + 1;
      await template.save();
    }

    return res.status(201).json({ success: true, submission });
  } catch (err: any) {
    console.error('[SalonRouter] POST /forms/submit error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/forms/send-whatsapp
 * Dispatches a WhatsApp message to the client with a direct public link to complete the form
 */
router.post('/forms/send-whatsapp', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { clientName, clientPhone, formTitle, templateId, stylistName, category, notes } = req.body;

    if (!clientPhone || !clientName) {
      return res.status(400).json({ success: false, error: 'clientPhone and clientName are required' });
    }

    const tenantScope = await getTenantQueryValue(tenantId);
    const template = templateId && mongoose.Types.ObjectId.isValid(templateId)
      ? await SalonFormTemplate.findOne({ _id: templateId, tenantId: tenantScope }).lean()
      : null;

    const cleanPhone = normalizeIndianPhone(clientPhone) || clientPhone.trim();
    const submission = await SalonFormSubmission.create({
      tenantId,
      branchId,
      templateId: templateId || 'tpl_custom',
      formTitle: formTitle || (template as any)?.title || 'Salon Consultation & Consent Form',
      category: category || (template as any)?.category || 'Hair',
      clientName: clientName.trim(),
      clientPhone: cleanPhone,
      stylistName: stylistName || 'Senior Stylist',
      notes: notes ? String(notes).trim() : undefined,
      status: 'pending',
      hasAllergies: false,
      allergyDetails: [],
      answers: {}
    });

    const { tenantName } = await resolveMongoTenantId(tenantId);
    const baseUrl = getPublicAppBaseUrl(req);
    const secureUrl = appendPublicLinkToken(`${baseUrl}/forms/fill?id=${submission._id}`, {
      scope: 'salon_form',
      resourceId: String(submission._id),
      tenantId: String(submission.tenantId || tenantId),
    });
    const messageText = `Hi ${clientName.trim()}, before your ${submission.formTitle} session at ${tenantName}, please review & digitally sign your consultation form here: ${secureUrl}`;

    const dispatch = await dispatchSalonWhatsApp({
      tenantId,
      clientName: clientName.trim(),
      clientPhone: cleanPhone,
      text: messageText,
      sourceTag: 'Digital Waiver',
    });

    return res.status(200).json({
      success: true,
      message: `Digital consultation form sent via WhatsApp to ${cleanPhone}`,
      secureUrl,
      deliveryMode: dispatch.mode,
      submission
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /forms/send-whatsapp error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/forms/submissions/:id/send-copy
 * Dispatches a signed copy / summary of a completed consultation form via WhatsApp.
 */
router.post('/forms/submissions/:id/send-copy', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }
    const submission = await SalonFormSubmission.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!submission) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }

    const { tenantName } = await resolveMongoTenantId(tenantId);
    const signedDate = new Date(submission.submittedAt || submission.createdAt).toLocaleDateString('en-IN');
    const summaryUrl = appendPublicLinkToken(`${getPublicAppBaseUrl(req)}/forms/fill?id=${submission._id}`, {
      scope: 'salon_form',
      resourceId: String(submission._id),
      tenantId: String(submission.tenantId || tenantId),
    });
    const copyText = `Hi ${submission.clientName}, here is your signed consultation record for "${submission.formTitle}" at ${tenantName} (Status: ${String(submission.status).toUpperCase()}, Date: ${signedDate}). View record: ${summaryUrl}`;

    const dispatch = await dispatchSalonWhatsApp({
      tenantId,
      clientName: submission.clientName,
      clientPhone: submission.clientPhone,
      text: copyText,
      sourceTag: 'Signed Waiver Copy',
    });

    return res.status(200).json({
      success: true,
      message: `Signed copy dispatched via WhatsApp to ${submission.clientPhone}`,
      deliveryMode: dispatch.mode,
    });
  } catch (err: any) {
    console.error('[SalonRouter] POST /forms/submissions/:id/send-copy error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/forms/submissions/:id
 * Fetch latest state of a single consultation submission (for live phone-to-desktop sync).
 */
router.get('/forms/submissions/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }
    const submission = await SalonFormSubmission.findOne(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    ).lean();
    if (!submission) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }
    return res.status(200).json({ success: true, submission });
  } catch (err: any) {
    console.error('[SalonRouter] GET /forms/submissions/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/forms/submissions/:id/status
 * Updates status of a submission (e.g. resolve flagged after review)
 */
router.patch('/forms/submissions/:id/status', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }
    const { status, notes } = req.body;
    if (!['signed', 'pending', 'flagged'].includes(String(status))) {
      return res.status(400).json({ success: false, error: 'Status must be signed, pending, or flagged.' });
    }
    const submissionFilter = await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } });
    const existing = await SalonFormSubmission.findOne(submissionFilter);
    if (!existing) return res.status(404).json({ success: false, error: 'Submission not found' });

    if (status === 'signed' && !String(existing.signatureData || '').trim()) {
      return res.status(400).json({
        success: false,
        error: 'Client signature has not been captured yet. Send the link to the client phone to sign in landscape mode.'
      });
    }

    const update: Record<string, any> = { status };
    if (notes !== undefined) update.notes = notes;
    if (status === 'signed') {
      update.hasAllergies = false;
      if (!existing.submittedAt) update.submittedAt = new Date();
    }
    const submission = await SalonFormSubmission.findOneAndUpdate(
      submissionFilter,
      { $set: update },
      { new: true }
    );
    if (!submission) return res.status(404).json({ success: false, error: 'Submission not found' });

    systemLogService.logInfo(
      'SALON',
      'SALON_FORM_STATUS_UPDATED',
      `Updated digital consent form status to ${status} (${submission.clientName || submission._id}).`,
      {
        tenantId: getTenantId(req),
        req,
        vertical: 'salon',
        target: { type: 'salon_form', id: submission._id?.toString(), name: submission.formTitle || submission.clientName },
        details: { status }
      }
    );

    return res.status(200).json({ success: true, submission });
  } catch (err: any) {
    console.error('[SalonRouter] PATCH /forms/submissions/:id/status error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * DELETE /api/salon/forms/submissions/:id
 */
router.delete('/forms/submissions/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ success: false, error: 'Submission not found' });
    }
    const tenantScope = await getTenantQueryValue(tenantId);
    const submission = await SalonFormSubmission.findOneAndDelete(
      await buildSalonFilter(tenantId, { branchId, extra: { _id: req.params.id } })
    );
    if (!submission) return res.status(404).json({ success: false, error: 'Submission not found' });

    if (
      submission.status !== 'pending' &&
      submission.templateId &&
      mongoose.Types.ObjectId.isValid(String(submission.templateId))
    ) {
      await SalonFormTemplate.updateOne(
        { _id: submission.templateId, tenantId: submission.tenantId || tenantScope, activeSubmissionsCount: { $gt: 0 } },
        { $inc: { activeSubmissionsCount: -1 } }
      );
    }

    systemLogService.logWarn(
      'SALON',
      'SALON_FORM_DELETED',
      `Deleted digital consent form submission (${submission.formTitle || submission.clientName || req.params.id}).`,
      {
        tenantId: getTenantId(req),
        req,
        vertical: 'salon',
        target: { type: 'salon_form', id: req.params.id, name: submission.formTitle || submission.clientName }
      }
    );

    return res.status(200).json({ success: true, message: 'Submission deleted' });
  } catch (err: any) {
    console.error('[SalonRouter] DELETE /forms/submissions/:id error:', err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// SALON BRANCHES CRUD (/api/salon/branches)
// ─────────────────────────────────────────────────────────────────────────────

function formatSalonBranchPayload(doc: any, idx: number = 0) {
  const bId = String(doc.branchId || 'main');
  const chairs = Number(doc.chairsCount ?? doc.defaultCapacityCount ?? 4);
  return {
    id: bId,
    branchId: bId,
    name: doc.branchName || (bId === 'main' ? 'Main Studio' : bId),
    branchName: doc.branchName || (bId === 'main' ? 'Main Studio' : bId),
    code: doc.code || `BR-${idx + 1}`,
    type: doc.type || (doc.isPrimary || isPrimarySalonBranchId(bId) ? 'Flagship' : 'Satellite'),
    address: doc.address || '',
    city: doc.city || '',
    state: doc.state || '',
    pincode: doc.pincode || '',
    phone: doc.phone || '',
    email: doc.email || '',
    branchManager: doc.branchManager || '',
    chairsCount: chairs,
    stationsCount: Number(doc.stationsCount ?? chairs),
    workingHours: doc.businessHours?.start
      ? `${doc.businessHours.start} - ${doc.businessHours.end}`
      : '09:00 - 20:00',
    businessHours: doc.businessHours || { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' },
    gstin: doc.gstin || '',
    upiVpa: doc.upiVpa || '',
    googleProfile: doc.googleProfile || {},
    isPrimary: Boolean(doc.isPrimary ?? (idx === 0 || isPrimarySalonBranchId(bId))),
    isActive: doc.isActive !== false,
  };
}

router.get('/branches', async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    await getOrCreateSalonSettings(tenantId, 'main');
    const [caps, personaCtx, docs] = await Promise.all([
      loadSalonTenantCapabilities(tenantId),
      resolveSalonPersonaContext(req),
      SalonSettings.find({
        tenantId,
        isActive: { $ne: false },
      })
        .sort({ isPrimary: -1, createdAt: 1 })
        .lean(),
    ]);

    const branchLimit = caps.maxBranches;
    const isMultiBranch = branchLimit > 1 || caps.hasMultiBranchRouting;
    const branches = docs.map((d: any, idx: number) => formatSalonBranchPayload(d, idx));
    const currentBranch = branches.find((b) => b.isPrimary) || branches[0] || null;
    return res.status(200).json({
      success: true,
      isMultiBranch,
      planTier: caps.uiTier,
      legacyPlanTier: caps.legacyUiTier,
      canonicalPlanTier: caps.id,
      planLabel: caps.label,
      branchLimit,
      canAddBranch: isMultiBranch && branches.length < branchLimit,
      maxWhatsAppNumbers: caps.maxWhatsAppNumbers,
      maxAgentSeats: caps.maxAgentSeats,
      maxRosterStaff: caps.maxRosterStaff,
      maxAutomationWorkflows: caps.maxAutomationWorkflows,
      monthlyPipoCredits: caps.monthlyPipoCredits,
      capabilities: caps.features,
      salonPersona: {
        persona: personaCtx.persona,
        isExplicitPersona: personaCtx.isExplicitPersona,
        salonStaffId: personaCtx.salonStaffId,
        salonStaffName: personaCtx.salonStaffName,
        assignedBranchId: personaCtx.assignedBranchId,
      },
      branchesCount: branches.length,
      currentBranch,
      branches,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/plan', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const allowSelfSwitch = process.env.NODE_ENV !== 'production';
    if (!allowSelfSwitch) {
      return res.status(403).json({
        success: false,
        code: 'SELF_UPGRADE_REQUIRES_CHECKOUT',
        error: 'Live workspace plan changes require Cashfree SaaS checkout (/api/saas/addons/checkout) or HQ provisioning.',
      });
    }

    const tenantId = getTenantId(req);
    const { mongoTenantId } = await resolveMongoTenantId(tenantId);
    if (!mongoTenantId) {
      return res.status(404).json({ success: false, error: 'Workspace tenant not found.' });
    }
    const tenant = await Tenant.findById(mongoTenantId);
    if (!tenant) {
      return res.status(404).json({ success: false, error: 'Workspace tenant not found.' });
    }

    const rawRequested = String(req.body?.planTier || '').trim().toLowerCase();
    if (!['basic', 'starter', 'pro', 'standard_pro', 'ultra', 'enterprise', 'custom'].includes(rawRequested)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid planTier. Must be basic, pro, ultra, or custom.',
      });
    }
    const nextCanonical = normalizeCanonicalPlanTier(rawRequested);
    const spec = buildEntitlementsForPlanTier(nextCanonical);
    tenant.planTier = nextCanonical;
    tenant.entitlements.maxBranches = spec.entitlements.maxBranches;
    tenant.entitlements.maxWhatsAppNumbers = spec.entitlements.maxWhatsAppNumbers;
    tenant.entitlements.maxAgentSeats = spec.entitlements.maxAgentSeats;
    tenant.entitlements.maxRosterStaff = spec.entitlements.maxRosterStaff;
    tenant.entitlements.maxAutomationWorkflows = spec.entitlements.maxAutomationWorkflows;
    tenant.entitlements.hasMultiBranchRouting = spec.entitlements.hasMultiBranchRouting;
    tenant.entitlements.featureOverrides = {};
    tenant.markModified('entitlements');
    if (tenant.pipoCredits) {
      const prevQuota = Number(tenant.pipoCredits.monthlyQuota || 0);
      const prevRemaining = Number(tenant.pipoCredits.monthlyRemaining ?? prevQuota);
      const delta = spec.monthlyPipoCredits - prevQuota;
      tenant.pipoCredits.planTierKey = spec.pipoTierKey;
      tenant.pipoCredits.monthlyQuota = spec.monthlyPipoCredits;
      tenant.pipoCredits.monthlyRemaining = Math.max(0, Math.min(spec.monthlyPipoCredits, prevRemaining + delta));
      tenant.markModified('pipoCredits');
    }
    await tenant.save();
    await invalidateTenantCache(tenant);
    invalidateSalonTierCache(tenant._id.toString(), tenant.slug);

    const updatedCaps = await loadSalonTenantCapabilities(tenant._id.toString());
    return res.status(200).json({
      success: true,
      planTier: updatedCaps.uiTier,
      legacyPlanTier: updatedCaps.legacyUiTier,
      canonicalPlanTier: updatedCaps.id,
      branchLimit: updatedCaps.maxBranches,
      maxAutomationWorkflows: updatedCaps.maxAutomationWorkflows,
      capabilities: updatedCaps.features,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/branches', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const name = String(req.body?.name || req.body?.branchName || '').trim();
    if (name.length < 2) {
      return res.status(400).json({ success: false, error: 'Branch name must be at least 2 characters.' });
    }

    await getOrCreateSalonSettings(tenantId, 'main');
    const branchCaps = await loadSalonTenantCapabilities(tenantId);
    const branchLimit = branchCaps.maxBranches;

    const activeCount = await SalonSettings.countDocuments({ tenantId, isActive: { $ne: false } });
    if (activeCount >= branchLimit) {
      return res.status(403).json({
        success: false,
        code: 'BRANCH_LIMIT_REACHED',
        currentTier: branchCaps.id,
        requiredTier: branchLimit < 3 ? 'pro' : branchLimit < 15 ? 'ultra' : 'custom',
        error: `Your ${branchCaps.label} plan allows up to ${branchLimit} branch(es). Upgrade to add more.`,
        branchLimit,
        existingCount: activeCount,
      });
    }
    if (!branchCaps.features.multiBranch) {
      return res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        feature: 'multiBranch',
        currentTier: branchCaps.id,
        requiredTier: 'pro',
        error: 'Adding additional branches requires Salon Pro or higher.',
      });
    }

    const duplicate = await SalonSettings.findOne({
      tenantId,
      branchName: { $regex: `^${escapeRegex(name)}$`, $options: 'i' },
      isActive: { $ne: false },
    }).lean();
    if (duplicate) {
      return res.status(409).json({ success: false, error: 'A branch with this name already exists.' });
    }

    const requestedBranchId = req.body?.branchId ? normalizeSalonBranchId(String(req.body.branchId)) : '';
    if (requestedBranchId === 'all') {
      return res.status(400).json({ success: false, error: 'Branch ID "all" is reserved.' });
    }
    const slugPart = name.toLowerCase().replace(/[^a-z0-9]/g, '_').replace(/_+/g, '_').slice(0, 20) || 'branch';
    const branchId = requestedBranchId || `branch_${slugPart}_${Date.now().toString(36)}`;
    const dupBranchId = await SalonSettings.findOne({ tenantId, branchId, isActive: { $ne: false } }).select('_id').lean();
    if (dupBranchId) {
      return res.status(409).json({ success: false, error: `Branch ID "${branchId}" already exists.` });
    }
    const isPrimary = Boolean(req.body?.isPrimary);
    if (isPrimary) {
      await SalonSettings.updateMany({ tenantId }, { $set: { isPrimary: false } });
    }

    const chairs = Math.max(1, Math.min(50, Number(req.body?.chairsCount ?? req.body?.stationsCount ?? req.body?.defaultCapacityCount ?? 4) || 4));
    const created = await SalonSettings.create({
      tenantId,
      branchId,
      branchName: name,
      code: req.body?.code ? String(req.body.code).trim() : `BR-${activeCount + 1}`,
      type: ['Flagship', 'Satellite', 'Specialist', 'Express'].includes(String(req.body?.type))
        ? String(req.body.type)
        : isPrimary
          ? 'Flagship'
          : 'Satellite',
      address: String(req.body?.address || '').trim(),
      city: String(req.body?.city || '').trim(),
      state: String(req.body?.state || '').trim(),
      pincode: String(req.body?.pincode || '').trim(),
      phone: String(req.body?.phone || '').trim(),
      email: String(req.body?.email || '').trim(),
      branchManager: String(req.body?.branchManager || '').trim(),
      chairsCount: chairs,
      stationsCount: chairs,
      defaultCapacityCount: chairs,
      gstin: String(req.body?.gstin || '').trim().toUpperCase(),
      upiVpa: String(req.body?.upiVpa || '').trim(),
      isPrimary,
      isActive: true,
      businessHours: req.body?.businessHours || { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' },
    });

    return res.status(201).json({
      success: true,
      branch: formatSalonBranchPayload(created, activeCount),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/branches/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = normalizeSalonBranchId(req.params.id);
    const doc = await SalonSettings.findOne({ tenantId, branchId, isActive: { $ne: false } });
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Salon branch not found.' });
    }

    if (req.body?.isPrimary === true) {
      await SalonSettings.updateMany({ tenantId }, { $set: { isPrimary: false } });
      doc.isPrimary = true;
    }
    const nextName = req.body?.name ?? req.body?.branchName;
    if (nextName !== undefined && String(nextName).trim()) {
      doc.branchName = String(nextName).trim();
    }
    if (req.body?.code !== undefined) doc.code = String(req.body.code).trim();
    if (['Flagship', 'Satellite', 'Specialist', 'Express'].includes(String(req.body?.type))) {
      doc.type = req.body.type;
    }
    if (req.body?.address !== undefined) doc.address = String(req.body.address).trim();
    if (req.body?.city !== undefined) doc.city = String(req.body.city).trim();
    if (req.body?.state !== undefined) doc.state = String(req.body.state).trim();
    if (req.body?.pincode !== undefined) doc.pincode = String(req.body.pincode).trim();
    if (req.body?.phone !== undefined) doc.phone = String(req.body.phone).trim();
    if (req.body?.email !== undefined) doc.email = String(req.body.email).trim();
    if (req.body?.branchManager !== undefined) doc.branchManager = String(req.body.branchManager).trim();
    if (req.body?.gstin !== undefined) doc.gstin = String(req.body.gstin).trim().toUpperCase();
    if (req.body?.upiVpa !== undefined) doc.upiVpa = String(req.body.upiVpa).trim();
    if (req.body?.chairsCount !== undefined || req.body?.stationsCount !== undefined) {
      const c = Math.max(1, Math.min(50, Number(req.body?.chairsCount ?? req.body?.stationsCount) || 3));
      doc.chairsCount = c;
      doc.stationsCount = c;
      doc.defaultCapacityCount = c;
    }
    await doc.save();

    return res.status(200).json({
      success: true,
      branch: formatSalonBranchPayload(doc),
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/branches/:id', requireSalonAdmin, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = normalizeSalonBranchId(req.params.id);
    const doc = await SalonSettings.findOne({ tenantId, branchId, isActive: { $ne: false } });
    if (!doc) {
      return res.status(404).json({ success: false, error: 'Salon branch not found.' });
    }
    if (doc.isPrimary || isPrimarySalonBranchId(doc.branchId)) {
      return res.status(400).json({
        success: false,
        error: 'Cannot deactivate the primary flagship branch.',
      });
    }
    doc.isActive = false;
    await doc.save();
    return res.status(200).json({ success: true, message: 'Salon branch deactivated.' });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// CASH REGISTER SHIFT CLOSE & Z-REPORT (WAVE 4 C5.1)
// ─────────────────────────────────────────────────────────────────────────────

async function computeLiveCashShiftSummary(params: {
  tenantId: string;
  tenantScope: any;
  branchId: string;
  openedAt: Date;
  closedAt: Date;
  openingCash: number;
}) {
  const { tenantScope, branchId, openedAt, closedAt, openingCash } = params;

  const [paidCashInvoices, refundedCashInvoices, pettyCashExpensesDocs, cashGiftCardsDocs] = await Promise.all([
    SalonInvoice.find({
      tenantId: tenantScope,
      branchId,
      status: 'paid',
      paymentMethod: { $in: ['cash', 'split'] },
      $or: [
        { paidAt: { $gte: openedAt, $lte: closedAt } },
        { paidAt: { $exists: false }, createdAt: { $gte: openedAt, $lte: closedAt } },
      ],
    })
      .select('paymentMethod totalAmount splitDetails giftCardAmount')
      .lean(),
    SalonInvoice.find({
      tenantId: tenantScope,
      branchId,
      status: 'refunded',
      paymentMethod: { $in: ['cash', 'split'] },
      updatedAt: { $gte: openedAt, $lte: closedAt },
    })
      .select('paymentMethod totalAmount splitDetails giftCardAmount')
      .lean(),
    SalonExpense.find({
      tenantId: tenantScope,
      branchId,
      status: 'paid',
      paymentMethod: { $in: ['cash', 'petty_cash'] },
      expenseDate: { $gte: openedAt, $lte: closedAt },
    })
      .select('amount')
      .lean(),
    SalonGiftCard.find({
      tenantId: tenantScope,
      branchId,
      paymentMethod: 'cash',
      createdAt: { $gte: openedAt, $lte: closedAt },
    })
      .select('initialBalance')
      .lean(),
  ]);

  const cashSales = round2(
    paidCashInvoices.reduce((sum: number, inv: any) => {
      if (inv.paymentMethod === 'cash') {
        return sum + Math.max(0, round2(Number(inv.totalAmount || 0) - Number(inv.giftCardAmount || 0)));
      }
      if (inv.paymentMethod === 'split') {
        return sum + Math.max(0, Number(inv.splitDetails?.cash || 0));
      }
      return sum;
    }, 0)
  );
  const cashRefunds = round2(
    refundedCashInvoices.reduce((sum: number, inv: any) => {
      if (inv.paymentMethod === 'cash') {
        return sum + Math.max(0, round2(Number(inv.totalAmount || 0) - Number(inv.giftCardAmount || 0)));
      }
      if (inv.paymentMethod === 'split') {
        return sum + Math.max(0, Number(inv.splitDetails?.cash || 0));
      }
      return sum;
    }, 0)
  );
  const giftCardCashSales = round2(
    cashGiftCardsDocs.reduce((sum: number, gc: any) => sum + Math.max(0, Number(gc.initialBalance || 0)), 0)
  );
  const pettyCashExpenses = round2(
    pettyCashExpensesDocs.reduce((sum: number, exp: any) => sum + Math.max(0, Number(exp.amount || 0)), 0)
  );
  const expectedCash = round2(
    Number(openingCash || 0) + cashSales + giftCardCashSales - pettyCashExpenses - cashRefunds
  );

  return {
    cashSales,
    giftCardCashSales,
    cashRefunds,
    pettyCashExpenses,
    expectedCash,
  };
}

router.get('/cash-shifts', blockExplicitSalonPersonas(['stylist']), async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const filter = await buildSalonFilter(tenantId, { branchId });
    const shifts = await SalonCashShift.find(filter).sort({ openedAt: -1 }).limit(30).lean();

    const openShift: any = shifts.find((s: any) => s.status === 'open') || null;
    let liveSummary: {
      cashSales: number;
      giftCardCashSales: number;
      cashRefunds: number;
      pettyCashExpenses: number;
      expectedCash: number;
    } | null = null;
    if (openShift) {
      const tenantScope = await getTenantQueryValue(tenantId);
      liveSummary = await computeLiveCashShiftSummary({
        tenantId,
        tenantScope,
        branchId: openShift.branchId || 'main',
        openedAt: new Date(openShift.openedAt),
        closedAt: new Date(),
        openingCash: Number(openShift.openingCash || 0),
      });
    }

    return res.status(200).json({ success: true, shifts, liveSummary });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/cash-shifts/open', blockExplicitSalonPersonas(['stylist', 'accountant']), async (req: Request, res: Response) => {
  try {
    if (String((req as any).user?.role || '').toUpperCase() === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot open cash shifts.' });
    }
    const tenantId = getTenantId(req);
    const branchId = normalizeSalonBranchId(extractBranchId(req));
    const effectiveBranch = branchId === 'all' ? 'main' : branchId;
    const openingCash = Math.max(0, round2(Number(req.body?.openingCash ?? 0)));

    const existingOpen = await SalonCashShift.findOne({
      tenantId,
      branchId: effectiveBranch,
      status: 'open',
    });
    if (existingOpen) {
      return res.status(409).json({
        success: false,
        code: 'SHIFT_ALREADY_OPEN',
        error: 'An open cash shift already exists for this branch. Close it before opening a new shift.',
        shift: existingOpen,
      });
    }

    const shift = await SalonCashShift.create({
      tenantId,
      branchId: effectiveBranch,
      openedAt: new Date(),
      status: 'open',
      openingCash,
      openedBy: String((req as any).user?.name || (req as any).user?.email || 'Cashier'),
      notes: String(req.body?.notes || '').trim(),
    });
    return res.status(201).json({ success: true, shift });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/cash-shifts/close', blockExplicitSalonPersonas(['stylist', 'accountant']), async (req: Request, res: Response) => {
  try {
    if (String((req as any).user?.role || '').toUpperCase() === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot close cash shifts.' });
    }
    const tenantId = getTenantId(req);
    const branchId = normalizeSalonBranchId(extractBranchId(req));
    const effectiveBranch = branchId === 'all' ? 'main' : branchId;
    const { shiftId, countedNotes, notes } = req.body || {};

    const shiftQuery: Record<string, any> =
      shiftId && mongoose.Types.ObjectId.isValid(String(shiftId))
        ? { _id: shiftId, tenantId, status: 'open' }
        : { tenantId, branchId: effectiveBranch, status: 'open' };
    const shift: any = await SalonCashShift.findOne(shiftQuery);
    if (!shift) {
      return res.status(404).json({ success: false, error: 'No open cash register shift found to close.' });
    }

    const openedAt = new Date(shift.openedAt);
    const closedAt = new Date();
    const tenantScope = await getTenantQueryValue(tenantId);

    const { cashSales, giftCardCashSales, cashRefunds, pettyCashExpenses, expectedCash } =
      await computeLiveCashShiftSummary({
        tenantId,
        tenantScope,
        branchId: shift.branchId,
        openedAt,
        closedAt,
        openingCash: Number(shift.openingCash || 0),
      });

    const notesObj = countedNotes && typeof countedNotes === 'object' ? countedNotes : {};
    const sanitizedNotes = {
      500: Math.max(0, Math.round(Number(notesObj['500'] ?? 0) || 0)),
      200: Math.max(0, Math.round(Number(notesObj['200'] ?? 0) || 0)),
      100: Math.max(0, Math.round(Number(notesObj['100'] ?? 0) || 0)),
      50: Math.max(0, Math.round(Number(notesObj['50'] ?? 0) || 0)),
      20: Math.max(0, Math.round(Number(notesObj['20'] ?? 0) || 0)),
      10: Math.max(0, Math.round(Number(notesObj['10'] ?? 0) || 0)),
      coins: Math.max(0, round2(Number(notesObj.coins ?? 0) || 0)),
    };
    const denomTotal = round2(
      sanitizedNotes[500] * 500 +
        sanitizedNotes[200] * 200 +
        sanitizedNotes[100] * 100 +
        sanitizedNotes[50] * 50 +
        sanitizedNotes[20] * 20 +
        sanitizedNotes[10] * 10 +
        sanitizedNotes.coins
    );
    const actualCash =
      countedNotes !== undefined
        ? denomTotal
        : Math.max(0, round2(Number(req.body?.actualCash ?? expectedCash)));
    const variance = round2(actualCash - expectedCash);

    shift.status = 'closed';
    shift.closedAt = closedAt;
    shift.cashSales = cashSales;
    shift.giftCardCashSales = giftCardCashSales;
    shift.pettyCashExpenses = pettyCashExpenses;
    shift.cashRefunds = cashRefunds;
    shift.expectedCash = expectedCash;
    shift.countedNotes = sanitizedNotes;
    shift.actualCash = actualCash;
    shift.variance = variance;
    shift.closedBy = String((req as any).user?.name || (req as any).user?.email || 'Cashier');
    if (notes !== undefined) shift.notes = String(notes).trim();
    await shift.save();

    // Dispatch EOD variance summary to owner WhatsApp when configured
    try {
      const { mongoTenantId } = await resolveMongoTenantId(tenantId);
      const [settingsDoc, tenantDoc] = await Promise.all([
        getOrCreateSalonSettings(tenantId, shift.branchId),
        mongoTenantId ? Tenant.findById(mongoTenantId).select('settings.slaEscalationPhone').lean() : Promise.resolve(null),
      ]);
      const ownerPhone = String(
        (tenantDoc as any)?.settings?.slaEscalationPhone || (settingsDoc as any)?.phone || ''
      ).trim();
      if (ownerPhone) {
        await dispatchSalonWhatsApp({
          tenantId,
          clientName: 'Salon Owner',
          clientPhone: ownerPhone,
          text: `Z-Report (${shift.branchId}): Opening ₹${shift.openingCash}, Cash Sales ₹${cashSales}, Gift Card Cash ₹${giftCardCashSales}, Petty Cash ₹${pettyCashExpenses}, Refunds ₹${cashRefunds}. Expected ₹${expectedCash}, Actual ₹${actualCash}, Variance ₹${variance}.`,
          sourceTag: 'Cash Shift Z-Report',
        }).catch(() => {});
      }
    } catch {}

    return res.status(200).json({ success: true, shift });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================================
// GIFT CARDS CRUD, ISSUE, LOOKUP, REDEEM & VOID
// =========================================================================

/**
 * GET /api/salon/gift-cards
 * List salon gift cards for the workspace/branch with dynamic expiry normalization.
 */
router.get(
  '/gift-cards',
  requireSalonPlanFeature('packagesAndGiftCards', 'Gift Cards require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const branchId = extractBranchId(req);
    const { status, search, code } = req.query;

    const extra: any = {};
    if (code && String(code).trim()) {
      extra.code = String(code).trim().toUpperCase();
    } else if (search && String(search).trim()) {
      const escaped = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      extra.$or = [{ code: regex }, { purchaserName: regex }, { recipientName: regex }, { recipientPhone: regex }];
    }

    const cards = await SalonGiftCard.find(await buildSalonFilter(tenantId, { branchId, extra }))
      .sort({ createdAt: -1 })
      .lean();

    const nowMs = Date.now();
    const normalized = cards.map((card: any) => {
      const isExpired =
        card.status === 'active' && card.expiresAt && new Date(card.expiresAt).getTime() <= nowMs;
      return {
        ...card,
        issuedBy: card.issuedBy || '',
        paymentMethod: card.paymentMethod || 'upi',
        effectiveStatus: isExpired ? 'expired' : card.status,
      };
    });

    const filtered =
      status && status !== 'all'
        ? normalized.filter((c: any) => c.effectiveStatus === String(status))
        : normalized;

    return res.status(200).json({
      success: true,
      giftCards: filtered,
      total: filtered.length,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/gift-cards/lookup
 * Lookup a gift card by code across the tenant for POS checkout or balance inquiry.
 */
router.get(
  '/gift-cards/lookup',
  requireSalonPlanFeature('packagesAndGiftCards', 'Gift Cards require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const rawCode = String(req.query?.code || '').trim().toUpperCase();
    if (!rawCode) {
      return res.status(400).json({ success: false, error: 'Gift card code is required.' });
    }
    const tenantScope = await getTenantQueryValue(tenantId);
    const card: any = await SalonGiftCard.findOne({
      tenantId: tenantScope,
      code: rawCode,
    }).lean();

    if (!card) {
      return res.status(404).json({ success: false, error: 'Gift card not found.' });
    }

    const isExpired =
      card.status === 'active' && card.expiresAt && new Date(card.expiresAt).getTime() <= Date.now();
    const effectiveStatus = isExpired ? 'expired' : card.status;
    const redeemable = effectiveStatus === 'active' && round2(Number(card.remainingBalance || 0)) > 0;

    return res.status(200).json({
      success: true,
      giftCard: {
        ...card,
        issuedBy: card.issuedBy || '',
        paymentMethod: card.paymentMethod || 'upi',
        effectiveStatus,
        redeemable,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/gift-cards
 * Issue a new Salon Gift Card.
 */
router.post(
  '/gift-cards',
  blockExplicitSalonPersonas(['stylist', 'accountant', 'viewer']),
  requireSalonPlanFeature('packagesAndGiftCards', 'Issuing Gift Cards requires Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const actorRole = String((req as any).user?.role || 'AGENT').toUpperCase();
    if (actorRole === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot issue gift cards.' });
    }
    const tenantId = getTenantId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    let branchId = normalizeSalonBranchId(extractBranchId(req));
    if (branchId === 'all') branchId = 'main';

    const {
      code,
      initialBalance,
      expiresAt,
      validityDays,
      purchaserName,
      recipientName,
      recipientPhone,
      paymentMethod: requestedGiftPaymentMethod,
      notes,
    } = req.body || {};

    const rawGiftPayMethod = String(requestedGiftPaymentMethod || 'upi').trim().toLowerCase();
    const allowedGiftPayMethods = new Set(['cash', 'upi', 'card', 'complimentary']);
    if (requestedGiftPaymentMethod !== undefined && !allowedGiftPayMethods.has(rawGiftPayMethod)) {
      return res.status(400).json({
        success: false,
        error: 'Gift card paymentMethod must be cash, upi, card, or complimentary.',
      });
    }
    const cleanGiftPayMethod = (allowedGiftPayMethods.has(rawGiftPayMethod)
      ? rawGiftPayMethod
      : 'upi') as 'cash' | 'upi' | 'card' | 'complimentary';

    const balance = round2(Number(initialBalance));
    if (!Number.isFinite(balance) || balance <= 0) {
      return res.status(400).json({ success: false, error: 'Gift card initialBalance must be greater than 0.' });
    }

    const cleanCode = code
      ? String(code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
      : generateSalonCode('SLN-GC');

    if (!cleanCode || cleanCode.length < 4) {
      return res.status(400).json({ success: false, error: 'Valid gift card code (min 4 characters) is required.' });
    }

    const dup = await SalonGiftCard.findOne({ tenantId: tenantScope, code: cleanCode }).select('_id').lean();
    if (dup) {
      return res.status(409).json({ success: false, error: `Gift card code "${cleanCode}" already exists.` });
    }

    let resolvedExpiresAt: Date;
    if (expiresAt) {
      const parsed = new Date(expiresAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ success: false, error: 'Invalid expiresAt date.' });
      }
      resolvedExpiresAt = parsed;
    } else {
      const days = Number.isFinite(Number(validityDays)) && Number(validityDays) > 0 ? Number(validityDays) : 365;
      resolvedExpiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    const normalizedRecipientPhone = recipientPhone
      ? normalizeIndianPhone(String(recipientPhone)) || String(recipientPhone).trim()
      : undefined;

    const created = await SalonGiftCard.create({
      tenantId,
      branchId,
      code: cleanCode,
      initialBalance: balance,
      remainingBalance: balance,
      expiresAt: resolvedExpiresAt,
      status: 'active',
      purchaserName: purchaserName ? String(purchaserName).trim() : undefined,
      recipientName: recipientName ? String(recipientName).trim() : undefined,
      recipientPhone: normalizedRecipientPhone,
      issuedBy: String((req as any).user?.name || (req as any).user?.email || 'Salon Staff'),
      paymentMethod: cleanGiftPayMethod,
      notes: notes ? String(notes).trim() : undefined,
      redemptions: [],
    });

    return res.status(201).json({ success: true, giftCard: created });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ success: false, error: 'Gift card code already exists.' });
    }
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * POST /api/salon/gift-cards/:id/redeem
 * Standalone atomic gift card redemption endpoint.
 */
router.post(
  '/gift-cards/:id/redeem',
  blockExplicitSalonPersonas(['stylist', 'accountant', 'viewer']),
  requireSalonPlanFeature('packagesAndGiftCards', 'Redeeming Gift Cards requires Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const actorRole = String((req as any).user?.role || 'AGENT').toUpperCase();
    if (actorRole === 'VIEWER') {
      return res.status(403).json({ success: false, error: 'Read-only accounts cannot redeem gift cards.' });
    }
    const tenantId = getTenantId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    const reqBranchId = extractBranchId(req);
    const { amount, invoiceId, clientId, clientPhone, notes } = req.body || {};
    const numericAmount = round2(Number(amount));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ success: false, error: 'Redeem amount must be greater than 0.' });
    }

    const idOrCodeFilter: any = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { _id: req.params.id, tenantId: tenantScope }
      : { code: String(req.params.id).trim().toUpperCase(), tenantId: tenantScope };

    const preCard: any = await SalonGiftCard.findOne(idOrCodeFilter).select('branchId').lean();
    if (
      preCard?.branchId &&
      reqBranchId &&
      reqBranchId !== 'all' &&
      normalizeSalonBranchId(String(preCard.branchId)) !== normalizeSalonBranchId(String(reqBranchId))
    ) {
      const gcRedeemCaps = await loadSalonTenantCapabilities(tenantId);
      if (!gcRedeemCaps.features.crossBranchPackageRoaming) {
        return res.status(403).json({
          success: false,
          code: 'PLAN_UPGRADE_REQUIRED',
          feature: 'crossBranchPackageRoaming',
          currentTier: gcRedeemCaps.id,
          requiredTier: 'ultra',
          error: `Cross-branch gift card redemption (${preCard.branchId} -> ${reqBranchId}) requires Salon Ultra.`,
        });
      }
    }

    const now = new Date();
    const updated = await SalonGiftCard.findOneAndUpdate(
      {
        ...idOrCodeFilter,
        status: 'active',
        remainingBalance: { $gte: numericAmount },
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
      },
      {
        $inc: { remainingBalance: -numericAmount },
        $push: {
          redemptions: {
            invoiceId: invoiceId ? String(invoiceId).trim() : 'STANDALONE',
            amount: numericAmount,
            redeemedAt: now,
            clientId: clientId ? String(clientId) : undefined,
            clientPhone: clientPhone ? String(clientPhone).trim() : undefined,
            notes: notes ? String(notes).trim() : undefined,
          },
        },
      },
      { new: true }
    );

    if (!updated) {
      const existing: any = await SalonGiftCard.findOne(idOrCodeFilter).lean();
      if (!existing) {
        return res.status(404).json({ success: false, error: 'Gift card not found.' });
      }
      if (existing.status === 'void' || existing.status === 'redeemed') {
        return res.status(400).json({ success: false, error: `Gift card is ${existing.status}.` });
      }
      if (existing.status === 'expired' || (existing.expiresAt && new Date(existing.expiresAt).getTime() <= now.getTime())) {
        return res.status(400).json({ success: false, error: 'Gift card has expired.' });
      }
      return res.status(409).json({
        success: false,
        error: `Insufficient gift card balance (₹${round2(Number(existing.remainingBalance || 0))} remaining).`,
      });
    }

    const nextBalance = round2(Math.max(0, Number(updated.remainingBalance || 0)));
    updated.remainingBalance = nextBalance;
    if (nextBalance <= 0) {
      updated.remainingBalance = 0;
      updated.status = 'redeemed';
    }
    await updated.save();

    return res.status(200).json({ success: true, giftCard: updated });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * PATCH /api/salon/gift-cards/:id/void
 * Void a gift card (Admin / Manager only).
 */
router.patch(
  '/gift-cards/:id/void',
  requireSalonManager,
  requireSalonPlanFeature('packagesAndGiftCards', 'Gift Cards require Salon Pro or higher.'),
  async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    const idOrCodeFilter: any = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { _id: req.params.id, tenantId: tenantScope }
      : { code: String(req.params.id).trim().toUpperCase(), tenantId: tenantScope };

    const card = await SalonGiftCard.findOne(idOrCodeFilter);
    if (!card) {
      return res.status(404).json({ success: false, error: 'Gift card not found.' });
    }
    card.status = 'void';
    if (req.body?.notes) {
      card.notes = String(req.body.notes).trim();
    }
    await card.save();
    return res.status(200).json({ success: true, giftCard: card });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/**
 * GET /api/salon/staff-bot/logs
 * Owner / Branch Manager 90-day audit trail of Staff WhatsApp Self-Service Bot queries.
 */
router.get('/staff-bot/logs', requireSalonManager, async (req: Request, res: Response) => {
  try {
    const tenantId = getTenantId(req);
    const tenantScope = await getTenantQueryValue(tenantId);
    const roleUpper = String((req as any).user?.role || '').toUpperCase();
    const requestedBranch = String(req.query.branchId || '').trim();
    const triggerKey = String(req.query.triggerKey || '').trim().toLowerCase();
    const limit = Math.min(200, Math.max(10, Number(req.query.limit || 60) || 60));

    const filter: Record<string, any> = { tenantId: tenantScope };
    if (roleUpper === 'MANAGER') {
      filter.branchId = normalizeSalonBranchId(extractBranchId(req));
    } else if (requestedBranch && requestedBranch !== 'all') {
      filter.branchId = normalizeSalonBranchId(requestedBranch);
    }
    if (triggerKey && triggerKey !== 'all') {
      filter.triggerKey = triggerKey;
    }

    const logs = await SalonStaffBotLog.find(filter)
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({
      success: true,
      count: logs.length,
      logs,
    });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

registerSalonInventorySubRoutes(router, getTenantId);

export default router;

