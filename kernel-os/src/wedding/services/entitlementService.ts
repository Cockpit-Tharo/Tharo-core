import { Types } from 'mongoose';
import getWeddingAgencyModel, { WeddingModuleKey, WeddingPlanType } from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getHouseholdModel from '../models/Household';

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
 * requests cannot double-spend, exceed maxActiveWeddings, or bypass zero credits.
 */
export async function consumeCreditForWeddingCreation(
  agencyId: string,
  isDemo = false
): Promise<{ consumedCredit: boolean }> {
  if (isDemo) return { consumedCredit: false };

  const Agency = getWeddingAgencyModel();
  const Wedding = getWeddingModelDef();
  const [agency, activeNonDemoCount] = await Promise.all([
    Agency.findById(agencyId).select('isActive entitlements').lean(),
    Wedding.countDocuments({
      agencyId,
      isDemo: false,
      status: { $in: ['draft', 'active', 'live'] },
    }),
  ]);

  if (!agency || agency.isActive === false) {
    const err: any = new Error('Agency not found or inactive.');
    err.code = 'AGENCY_NOT_FOUND';
    err.status = 404;
    throw err;
  }

  const maxActive = Number(agency.entitlements?.maxActiveWeddings || 0);
  if (maxActive > 0 && activeNonDemoCount >= maxActive) {
    const err: any = new Error(
      'Insufficient event credits or active wedding limit reached for current plan.'
    );
    err.code = 'ENTITLEMENT_LIMIT_REACHED';
    err.status = 402;
    throw err;
  }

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

  if (decremented) {
    await Agency.updateOne(
      { _id: agencyId },
      {
        $push: {
          creditLedger: {
            $each: [
              {
                entryId: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                type: 'wedding_consumed',
                deltaCredits: -1,
                balanceAfter: Number(decremented.entitlements?.eventCreditsRemaining || 0),
                note: 'Consumed 1 event credit for new wedding workspace creation',
                createdAt: new Date(),
              },
            ],
            $slice: -200,
          },
        },
      }
    ).catch(() => null);
    return { consumedCredit: true };
  }

  // Allow `pro_agency` with remaining active-wedding capacity even when eventCreditsRemaining === 0
  if (agency.entitlements?.planType === 'pro_agency') {
    if (maxActive === 0 || activeNonDemoCount < maxActive) {
      return { consumedCredit: false };
    }
  }

  const err: any = new Error(
    'Insufficient event credits or active wedding limit reached for current plan.'
  );
  err.code = 'ENTITLEMENT_LIMIT_REACHED';
  err.status = 402;
  throw err;
}

export async function refundCreditForWeddingCreation(
  agencyId: string,
  consumedCredit = true,
  options?: { note?: string; weddingId?: string; actorName?: string }
): Promise<void> {
  if (!consumedCredit) return;
  const refunded = await getWeddingAgencyModel()
    .findOneAndUpdate(
      { _id: agencyId },
      {
        $inc: { 'entitlements.eventCreditsRemaining': 1 },
        $set: { 'entitlements.updatedAt': new Date() },
      },
      { new: true }
    )
    .lean();
  if (refunded) {
    await getWeddingAgencyModel()
      .updateOne(
        { _id: agencyId },
        {
          $push: {
            creditLedger: {
              $each: [
                {
                  entryId: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                  type: 'wedding_refunded',
                  deltaCredits: 1,
                  balanceAfter: Number(refunded.entitlements?.eventCreditsRemaining || 0),
                  note:
                    options?.note ||
                    'Refunded 1 event credit after failed wedding creation',
                  ...(options?.weddingId ? { weddingId: options.weddingId as any } : {}),
                  ...(options?.actorName ? { actorName: options.actorName } : {}),
                  createdAt: new Date(),
                },
              ],
              $slice: -200,
            },
          },
        }
      )
      .catch(() => null);
  }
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

  const prevCredits = Number(agency.entitlements?.eventCreditsRemaining || 0);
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
  const nextCredits = Number(agency.entitlements.eventCreditsRemaining || 0);
  const delta = nextCredits - prevCredits;
  agency.creditLedger = [
    ...(agency.creditLedger || []),
    {
      entryId: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      type: input.action === 'add_custom_events' ? 'credit_pack' : 'plan_upgrade',
      deltaCredits: delta,
      balanceAfter: nextCredits,
      note:
        input.action === 'dev_topup'
          ? 'Dev/Admin sandbox top-up (+10 Pro Agency credits)'
          : input.action === 'add_custom_events'
          ? `Added ${Math.max(0, delta)} custom event credits`
          : `Updated plan to ${agency.entitlements.planType}`,
      createdAt: new Date(),
    },
  ];
  await agency.save();
  return agency.toObject();
}

/**
 * Validates guest headcount ceiling per wedding from agency entitlements
 * (existing persisted household members + newly requested guests).
 */
export async function assertWithinGuestQuota(
  agencyId: string,
  weddingId: string,
  additionalGuestsCount: number
): Promise<void> {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: weddingId, agencyId })
    .select('isDemo guestCapBoost')
    .lean();
  if (wedding?.isDemo) return;

  const Agency = getWeddingAgencyModel();
  const agency = await Agency.findById(agencyId).select('entitlements').lean();
  if (!agency) return;

  const baseMaxGuests = agency.entitlements?.maxGuestsPerWedding || 250;
  const boost = Math.max(0, Number(wedding?.guestCapBoost || 0));
  const maxGuests = baseMaxGuests + boost;
  const parsedAdditional = Number(additionalGuestsCount);
  const safeAdditional =
    Number.isFinite(parsedAdditional) && parsedAdditional > 0 ? Math.floor(parsedAdditional) : 0;

  let existingGuests = 0;
  if (Types.ObjectId.isValid(weddingId) && Types.ObjectId.isValid(agencyId)) {
    const agg = await getHouseholdModel().aggregate([
      {
        $match: {
          weddingId: new Types.ObjectId(weddingId),
          agencyId: new Types.ObjectId(agencyId),
        },
      },
      { $project: { memberCount: { $size: { $ifNull: ['$members', []] } } } },
      { $group: { _id: null, total: { $sum: '$memberCount' } } },
    ]);
    existingGuests = Number(agg[0]?.total || 0);
  }

  if (existingGuests + safeAdditional > maxGuests) {
    const err: any = new Error(
      `Plan allows at most ${maxGuests} guests per wedding (currently ${existingGuests}).`
    );
    err.code = 'GUEST_QUOTA_EXCEEDED';
    err.status = 402;
    throw err;
  }
}

function assertFiniteNumericField(
  raw: unknown,
  fieldName: string,
  minValue: number
): number | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < minValue) {
    const err: any = new Error(`${fieldName} must be a finite number >= ${minValue}.`);
    err.status = 400;
    err.code = 'INVALID_ENTITLEMENT_VALUE';
    throw err;
  }
  return Math.floor(raw);
}

/**
 * Decoupled HMAC billing seam called by main website pricing backend.
 * Atomic & idempotent on `(agencyId, idempotencyKey)`.
 */
export async function applyInternalEntitlementUpdate(input: ApplyEntitlementUpdateInput) {
  const Agency = getWeddingAgencyModel();
  if (!input.idempotencyKey || !String(input.idempotencyKey).trim()) {
    const err: any = new Error('idempotencyKey is required.');
    err.status = 400;
    throw err;
  }

  const setEventCredits = assertFiniteNumericField(input.setEventCredits, 'setEventCredits', 0);
  const addEventCredits = assertFiniteNumericField(input.addEventCredits, 'addEventCredits', 0);
  const maxActiveWeddings = assertFiniteNumericField(input.maxActiveWeddings, 'maxActiveWeddings', 0);
  const maxGuestsPerWedding = assertFiniteNumericField(
    input.maxGuestsPerWedding,
    'maxGuestsPerWedding',
    1
  );
  const maxAdminSeats = assertFiniteNumericField(input.maxAdminSeats, 'maxAdminSeats', 1);
  const addWhatsappCredits = assertFiniteNumericField(
    input.addWhatsappCredits,
    'addWhatsappCredits',
    0
  );

  const $set: Record<string, any> = { 'entitlements.updatedAt': new Date() };
  const $inc: Record<string, number> = {};

  if (input.planType) $set['entitlements.planType'] = input.planType;
  if (setEventCredits !== undefined) {
    $set['entitlements.eventCreditsRemaining'] = setEventCredits;
  } else if (addEventCredits !== undefined && addEventCredits > 0) {
    $inc['entitlements.eventCreditsRemaining'] = addEventCredits;
  }
  if (maxActiveWeddings !== undefined) $set['entitlements.maxActiveWeddings'] = maxActiveWeddings;
  if (maxGuestsPerWedding !== undefined) {
    $set['entitlements.maxGuestsPerWedding'] = maxGuestsPerWedding;
  }
  if (maxAdminSeats !== undefined) $set['entitlements.maxAdminSeats'] = maxAdminSeats;
  if (Array.isArray(input.enabledModules)) {
    $set['entitlements.enabledModules'] = input.enabledModules;
  }
  if (addWhatsappCredits !== undefined && addWhatsappCredits > 0) {
    $inc['entitlements.whatsappCreditBalance'] = addWhatsappCredits;
  }

  const updateOps: Record<string, any> = {
    $set,
    $push: {
      processedEntitlementKeys: {
        $each: [input.idempotencyKey],
        $slice: -500,
      },
    },
  };
  if (Object.keys($inc).length > 0) {
    updateOps.$inc = $inc;
  }

  const updated = await Agency.findOneAndUpdate(
    {
      _id: input.agencyId,
      processedEntitlementKeys: { $ne: input.idempotencyKey },
    },
    updateOps,
    { new: true }
  ).lean();

  if (!updated) {
    const existing = await Agency.findById(input.agencyId).select('entitlements').lean();
    if (!existing) {
      const err: any = new Error('Agency not found.');
      err.status = 404;
      throw err;
    }
    return {
      deduped: true,
      entitlements: existing.entitlements,
    };
  }

  const deltaForLog =
    setEventCredits !== undefined
      ? 0
      : addEventCredits !== undefined
      ? addEventCredits
      : 0;
  if (input.planType || setEventCredits !== undefined || deltaForLog > 0) {
    await Agency.updateOne(
      { _id: input.agencyId },
      {
        $push: {
          creditLedger: {
            $each: [
              {
                entryId: `cl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
                type: 'plan_upgrade',
                deltaCredits: deltaForLog,
                balanceAfter: Number(updated.entitlements?.eventCreditsRemaining || 0),
                note: `Entitlement sync (${input.idempotencyKey})${input.planType ? ` · ${input.planType}` : ''}`,
                createdAt: new Date(),
              },
            ],
            $slice: -200,
          },
        },
      }
    ).catch(() => null);
  }

  return {
    deduped: false,
    entitlements: updated.entitlements,
  };
}
