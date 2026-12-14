import getWeddingAgencyModel, { WeddingModuleKey, WeddingPlanType } from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';

export interface ApplyEntitlementUpdateInput {
  agencyId: string;
  idempotencyKey: string;
  planType?: WeddingPlanType;
  addEventCredits?: number;
  setEventCredits?: number;
  maxActiveWeddings?: number;
  maxGuestsPerWedding?: number;
  maxAdminSeats?: number;
  enabledModules?: WeddingModuleKey[];
  addWhatsappCredits?: number;
}

export function getAgencyMaxAdminSeats(entitlements?: {
  planType?: WeddingPlanType;
  maxAdminSeats?: number;
} | null): number {
  if (typeof entitlements?.maxAdminSeats === 'number' && entitlements.maxAdminSeats > 0) {
    return entitlements.maxAdminSeats;
  }
  switch (entitlements?.planType) {
    case 'pro_agency':
      return 10;
    case 'season_pack':
      return 3;
    case 'custom_plan':
      return 5;
    case 'single_event':
      return 1;
    case 'free_sandbox':
    default:
      return 2;
  }
}

/**
 * Enforces `agency.entitlements` before creating a real (non-demo) wedding.
 * Demo weddings (`isDemo: true`) bypass billing limits cleanly.
 */
export async function assertCanCreateWedding(agencyId: string, isDemo = false): Promise<void> {
  if (isDemo) return;

  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();

  const agency = await Agency.findById(agencyId).lean();
  if (!agency || !agency.isActive) {
    throw new Error('AGENCY_NOT_FOUND');
  }

  const activeNonDemoCount = await Wedding.countDocuments({
    agencyId,
    isDemo: false,
    status: { $in: ['draft', 'active', 'live'] },
  });

  const ent = agency.entitlements;
  const hasProCapacity =
    ent.planType === 'pro_agency' &&
    (ent.maxActiveWeddings === 0 || activeNonDemoCount < ent.maxActiveWeddings);
  const hasCredits =
    ent.eventCreditsRemaining > 0 &&
    (ent.maxActiveWeddings === 0 || activeNonDemoCount < ent.maxActiveWeddings);

  if (!hasProCapacity && !hasCredits) {
    const err: any = new Error(
      'Insufficient event credits or active wedding limit reached for current plan.'
    );
    err.code = 'ENTITLEMENT_LIMIT_REACHED';
    err.status = 402;
    throw err;
  }
}

/**
 * Consumes 1 event credit atomically when creating a non-demo wedding so concurrent
 * requests cannot double-spend or bypass zero credits.
 */
export async function consumeCreditForWeddingCreation(agencyId: string, isDemo = false): Promise<void> {
  if (isDemo) return;
  const Agency = getWeddingAgencyModel();
  const decremented = await Agency.findOneAndUpdate(
    {
      _id: agencyId,
      isActive: { $ne: false },
      'entitlements.eventCreditsRemaining': { $gte: 1 },
    },
    {
      $inc: { 'entitlements.eventCreditsRemaining': -1 },
      $set: { 'entitlements.updatedAt': new Date() },
    },
    { new: true }
  ).lean();

  if (decremented) return;

  // Allow `pro_agency` with remaining active-wedding capacity even when eventCreditsRemaining === 0
  const agency = await Agency.findById(agencyId).select('isActive entitlements').lean();
  if (!agency || agency.isActive === false) {
    const err: any = new Error('Agency not found or inactive.');
    err.code = 'AGENCY_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  if (agency.entitlements?.planType === 'pro_agency') {
    const Wedding = getWeddingModelDef();
    const activeNonDemoCount = await Wedding.countDocuments({
      agencyId,
      isDemo: false,
      status: { $in: ['draft', 'active', 'live'] },
    });
    const maxActive = Number(agency.entitlements.maxActiveWeddings || 0);
    if (maxActive === 0 || activeNonDemoCount <= maxActive) {
      return;
    }
  }

  const err: any = new Error(
    'Insufficient event credits or active wedding limit reached for current plan.'
  );
  err.code = 'ENTITLEMENT_LIMIT_REACHED';
  err.status = 402;
  throw err;
}

export interface PlannerPlanUpgradeInput {
  action: 'select_plan' | 'add_custom_events' | 'dev_topup';
  planType?: WeddingPlanType;
  customEventsCount?: number;
  maxGuestsPerWedding?: number;
}

/**
 * Allows an authenticated Planner Agency to select a Wedding Plan (1-Event / Season Pack / Pro Agency),
 * add customized extra event credits (+N weddings), or replenish dev credits in non-production mode.
 */
export async function upgradeAgencyPlanOrCustomCredits(
  agencyId: string,
  input: PlannerPlanUpgradeInput
) {
  const Agency = getWeddingAgencyModel();
  const agency = await Agency.findById(agencyId);
  if (!agency) {
    const err: any = new Error('Agency not found.');
    err.status = 404;
    throw err;
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const err: any = new Error(
      'Self-serve plan or credit changes are disabled in production. Use verified payment checkout.'
    );
    err.status = 403;
    err.code = 'PROD_PAYMENT_VERIFICATION_REQUIRED';
    throw err;
  }

  if (input.action === 'dev_topup') {
    agency.entitlements.planType = 'pro_agency';
    agency.entitlements.eventCreditsRemaining = Math.max(
      25,
      (agency.entitlements.eventCreditsRemaining || 0) + 10
    );
    agency.entitlements.maxActiveWeddings = 100;
    agency.entitlements.maxAdminSeats = Math.max(10, agency.entitlements.maxAdminSeats || 10);
    agency.entitlements.maxGuestsPerWedding = Math.max(
      2500,
      agency.entitlements.maxGuestsPerWedding || 2500
    );
  } else if (input.action === 'add_custom_events') {
    const qty = Math.min(100, Math.max(1, Math.round(Number(input.customEventsCount || 1))));
    const nextCredits = (agency.entitlements.eventCreditsRemaining || 0) + qty;
    if (agency.entitlements.planType === 'free_sandbox') {
      agency.entitlements.planType = 'custom_plan';
    }
    agency.entitlements.eventCreditsRemaining = nextCredits;
    agency.entitlements.maxActiveWeddings = 0; // Credit-governed concurrency
    if (typeof input.maxGuestsPerWedding === 'number' && input.maxGuestsPerWedding >= 100) {
      agency.entitlements.maxGuestsPerWedding = Math.max(
        agency.entitlements.maxGuestsPerWedding || 250,
        input.maxGuestsPerWedding
      );
    }
  } else {
    const targetPlan = input.planType || 'single_event';
    agency.entitlements.planType = targetPlan;
    if (targetPlan === 'single_event') {
      agency.entitlements.eventCreditsRemaining = Math.max(
        1,
        (agency.entitlements.eventCreditsRemaining || 0) + 1
      );
      // Wait: if switching explicitly to 1-event plan from free_sandbox/pro_agency with 0 unused paid or dev reset:
      agency.entitlements.maxActiveWeddings = 0;
      agency.entitlements.maxGuestsPerWedding = Math.max(
        350,
        agency.entitlements.maxGuestsPerWedding || 350
      );
      if (input.customEventsCount === 1) {
        agency.entitlements.eventCreditsRemaining = 1;
      }
    } else if (targetPlan === 'season_pack') {
      agency.entitlements.eventCreditsRemaining =
        (agency.entitlements.eventCreditsRemaining || 0) + 5;
      agency.entitlements.maxActiveWeddings = 0;
      agency.entitlements.maxGuestsPerWedding = Math.max(
        600,
        agency.entitlements.maxGuestsPerWedding || 600
      );
    } else if (targetPlan === 'pro_agency') {
      agency.entitlements.eventCreditsRemaining =
        (agency.entitlements.eventCreditsRemaining || 0) + 15;
      agency.entitlements.maxActiveWeddings = 100;
      agency.entitlements.maxGuestsPerWedding = 2500;
    } else if (targetPlan === 'custom_plan') {
      const qty = Math.min(100, Math.max(1, Math.round(Number(input.customEventsCount || 1))));
      agency.entitlements.eventCreditsRemaining =
        (agency.entitlements.eventCreditsRemaining || 0) + qty;
      agency.entitlements.maxActiveWeddings = 0;
      if (typeof input.maxGuestsPerWedding === 'number' && input.maxGuestsPerWedding >= 100) {
        agency.entitlements.maxGuestsPerWedding = input.maxGuestsPerWedding;
      }
    }
  }

  agency.entitlements.enabledModules = ['bts', 'games', 'custom_domain', 'extra_wa_pack', 'crew_pwa'];
  agency.entitlements.updatedAt = new Date();
  await agency.save();
  return agency.toObject();
}

/**
 * Validates guest headcount ceiling per wedding from agency entitlements.
 */
export async function assertWithinGuestQuota(
  agencyId: string,
  weddingId: string,
  additionalGuestsCount: number
): Promise<void> {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: weddingId, agencyId }).select('isDemo').lean();
  if (wedding?.isDemo) return;

  const Agency = getWeddingAgencyModel();
  const agency = await Agency.findById(agencyId).select('entitlements').lean();
  if (!agency) return;

  const maxGuests = agency.entitlements?.maxGuestsPerWedding || 250;
  if (additionalGuestsCount > maxGuests) {
    const err: any = new Error(`Plan allows at most ${maxGuests} guests per wedding.`);
    err.code = 'GUEST_QUOTA_EXCEEDED';
    err.status = 402;
    throw err;
  }
}

/**
 * Decoupled HMAC billing seam called by main website pricing backend.
 * Idempotent on `(agencyId, idempotencyKey)`.
 */
export async function applyInternalEntitlementUpdate(input: ApplyEntitlementUpdateInput) {
  const Agency = getWeddingAgencyModel();
  const agency = await Agency.findById(input.agencyId);
  if (!agency) {
    const err: any = new Error('Agency not found.');
    err.status = 404;
    throw err;
  }

  if (agency.processedEntitlementKeys.includes(input.idempotencyKey)) {
    return {
      deduped: true,
      entitlements: agency.entitlements,
    };
  }

  if (input.planType) agency.entitlements.planType = input.planType;
  if (typeof input.setEventCredits === 'number') {
    agency.entitlements.eventCreditsRemaining = Math.max(0, input.setEventCredits);
  }
  if (typeof input.addEventCredits === 'number') {
    agency.entitlements.eventCreditsRemaining = Math.max(
      0,
      agency.entitlements.eventCreditsRemaining + input.addEventCredits
    );
  }
  if (typeof input.maxActiveWeddings === 'number') {
    agency.entitlements.maxActiveWeddings = Math.max(0, input.maxActiveWeddings);
  }
  if (typeof input.maxGuestsPerWedding === 'number') {
    agency.entitlements.maxGuestsPerWedding = Math.max(1, input.maxGuestsPerWedding);
  }
  if (typeof input.maxAdminSeats === 'number') {
    agency.entitlements.maxAdminSeats = Math.max(1, input.maxAdminSeats);
  }
  if (Array.isArray(input.enabledModules)) {
    agency.entitlements.enabledModules = input.enabledModules;
  }
  if (typeof input.addWhatsappCredits === 'number') {
    agency.entitlements.whatsappCreditBalance = Math.max(
      0,
      agency.entitlements.whatsappCreditBalance + input.addWhatsappCredits
    );
  }

  agency.entitlements.updatedAt = new Date();
  agency.processedEntitlementKeys.push(input.idempotencyKey);
  if (agency.processedEntitlementKeys.length > 100) {
    agency.processedEntitlementKeys = agency.processedEntitlementKeys.slice(-100);
  }

  await agency.save();
  return {
    deduped: false,
    entitlements: agency.entitlements,
  };
}
