import mongoose from 'mongoose';
import SaasCoupon, { ISaasCoupon, SaasCouponDiscountType } from './SaasCoupon';
import SaasCheckoutOrder, {
  ISaasCheckoutOrder,
  SaasOrderType,
  SaasPlanTier,
} from './SaasCheckoutOrder';
import { PLAN_CATALOG, normalizeCanonicalPlanTier } from './planCatalog';
import { normalizeVerticalKey } from '../tenant/verticalConfig';
import {
  CALLING_CREDIT_COSTS,
  CALLING_TOPUP_PACKS,
  PIPO_TOPUP_PACKS,
} from '../wallet/walletService';
import { acquireLock, releaseLock } from '../resilience/redisClient';

export const SAAS_PLAN_PRICING_INR: Record<SaasPlanTier, number> = {
  basic: PLAN_CATALOG.basic.priceMonthlyInr,
  pro: PLAN_CATALOG.pro.priceMonthlyInr,
  ultra: PLAN_CATALOG.ultra.priceMonthlyInr,
  custom: PLAN_CATALOG.custom.priceMonthlyInr,
  standard_pro: PLAN_CATALOG.pro.priceMonthlyInr,
  enterprise: PLAN_CATALOG.ultra.priceMonthlyInr,
};

export interface ValidatedSaasCouponResult {
  couponId: string;
  code: string;
  title: string;
  discountType: SaasCouponDiscountType;
  discountValue: number;
  maxDiscountInr: number | null;
  originalAmountInr: number;
  discountInr: number;
  finalAmountInr: number;
  isFreeCouponActivation: boolean;
  allowFreeActivation: boolean;
  maxTotalUses: number | null;
  maxUsesPerUser: number;
}

export class SaasCouponError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, code = 'INVALID_COUPON', statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function normalizeCouponCode(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, '')
    .toUpperCase();
}

export function resolveAuthoritativeBaseAmountInr(params: {
  orderType: SaasOrderType;
  planTier?: string;
  packId?: string;
  didCount?: number;
  didSetupPaid?: boolean;
}): {
  baseAmountInr: number;
  normalizedPlanTier: SaasPlanTier;
  credits?: number;
  didCount?: number;
} {
  const { orderType } = params;

  if (orderType === 'meta_wallet_recharge') {
    throw new SaasCouponError(
      'Promo coupons cannot be applied to pass-through WhatsApp wallet recharges.',
      'COUPON_UNSUPPORTED_ORDER_TYPE',
      400
    );
  }

  if (orderType === 'new_workspace' || orderType === 'plan_upgrade') {
    const rawPlan = String(params.planTier || 'pro').trim().toLowerCase();
    const mappedPlan: SaasPlanTier =
      rawPlan === 'standard_pro'
        ? 'pro'
        : rawPlan === 'enterprise'
        ? 'ultra'
        : rawPlan === 'basic' || rawPlan === 'pro' || rawPlan === 'ultra' || rawPlan === 'custom'
        ? rawPlan
        : normalizeCanonicalPlanTier(rawPlan);

    const price = SAAS_PLAN_PRICING_INR[mappedPlan];
    if (!Number.isFinite(price) || price <= 0) {
      throw new SaasCouponError('Unsupported plan tier for coupon pricing.', 'INVALID_PLAN_TIER', 400);
    }
    return {
      baseAmountInr: price,
      normalizedPlanTier: mappedPlan,
    };
  }

  if (orderType === 'pipo_credit_pack') {
    const pack = PIPO_TOPUP_PACKS.find((p) => p.id === String(params.packId || ''));
    if (!pack) {
      throw new SaasCouponError('Valid Pipo credit packId is required.', 'INVALID_PACK_ID', 400);
    }
    return {
      baseAmountInr: pack.priceInr,
      normalizedPlanTier: 'pro',
      credits: pack.credits,
    };
  }

  if (orderType === 'calling_credit_pack') {
    const pack = CALLING_TOPUP_PACKS.find((p) => p.id === String(params.packId || ''));
    if (!pack) {
      throw new SaasCouponError('Valid Calling credit packId is required.', 'INVALID_PACK_ID', 400);
    }
    return {
      baseAmountInr: pack.priceInr,
      normalizedPlanTier: 'pro',
      credits: pack.credits,
    };
  }

  if (orderType === 'india_did_activation') {
    const count = Math.max(1, Math.min(20, Math.round(Number(params.didCount || 1))));
    const unitInr = params.didSetupPaid
      ? CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR
      : CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR + CALLING_CREDIT_COSTS.DID_SETUP_FEE_INR;
    return {
      baseAmountInr: unitInr * count,
      normalizedPlanTier: 'pro',
      didCount: count,
    };
  }

  throw new SaasCouponError('Unsupported order type for coupon calculation.', 'UNSUPPORTED_ORDER_TYPE', 400);
}

async function countUserCouponUsage(userId: string, normalizedCode: string): Promise<number> {
  if (!mongoose.Types.ObjectId.isValid(userId)) return 0;
  return SaasCheckoutOrder.countDocuments({
    userId: new mongoose.Types.ObjectId(userId),
    couponCode: normalizedCode,
    $or: [{ status: 'paid' }, { provider: 'coupon_comp', status: 'pending' }],
  });
}

export async function validateAndCalculateCoupon(params: {
  code: string;
  baseAmountInr: number;
  vertical?: string;
  planTier?: string;
  orderType: SaasOrderType;
  userId: string;
  userEmail?: string | null;
}): Promise<ValidatedSaasCouponResult> {
  const normalizedCode = normalizeCouponCode(params.code);
  if (!normalizedCode || !/^[A-Z0-9_-]{3,32}$/.test(normalizedCode)) {
    throw new SaasCouponError('Enter a valid coupon code (letters, numbers, dash, or underscore).', 'INVALID_COUPON_FORMAT', 400);
  }

  if (params.orderType === 'meta_wallet_recharge') {
    throw new SaasCouponError(
      'Promo coupons cannot be applied to pass-through WhatsApp wallet recharges.',
      'COUPON_UNSUPPORTED_ORDER_TYPE',
      400
    );
  }

  const coupon = (await SaasCoupon.findOne({ code: normalizedCode }).lean()) as ISaasCoupon | null;
  if (!coupon) {
    throw new SaasCouponError('Coupon code not found.', 'COUPON_NOT_FOUND', 400);
  }

  if (!coupon.isActive) {
    throw new SaasCouponError('This coupon code is currently paused or inactive.', 'COUPON_INACTIVE', 400);
  }

  const now = new Date();
  if (coupon.validFrom && new Date(coupon.validFrom) > now) {
    throw new SaasCouponError('This coupon code is not active yet.', 'COUPON_NOT_STARTED', 400);
  }
  if (coupon.validUntil && new Date(coupon.validUntil) < now) {
    throw new SaasCouponError('This coupon code has expired.', 'COUPON_EXPIRED', 400);
  }

  if (coupon.maxTotalUses !== null && coupon.maxTotalUses !== undefined && coupon.usedCount >= coupon.maxTotalUses) {
    throw new SaasCouponError('This coupon has reached its maximum redemption limit.', 'COUPON_EXHAUSTED', 400);
  }

  if (coupon.restrictedEmail) {
    const expectedEmail = String(coupon.restrictedEmail).trim().toLowerCase();
    const actualEmail = String(params.userEmail || '').trim().toLowerCase();
    if (!actualEmail || actualEmail !== expectedEmail) {
      throw new SaasCouponError(
        'This coupon code is locked to a different account email.',
        'COUPON_EMAIL_MISMATCH',
        403
      );
    }
  }

  const verticals = Array.isArray(coupon.applicableVerticals) && coupon.applicableVerticals.length > 0
    ? coupon.applicableVerticals.map((v) => String(v).trim().toLowerCase())
    : ['all'];
  const requestedVertical = params.vertical ? normalizeVerticalKey(params.vertical) : 'salon';
  if (!verticals.includes('all') && !verticals.includes(requestedVertical)) {
    throw new SaasCouponError(
      'This coupon is not valid for the selected business vertical.',
      'COUPON_VERTICAL_MISMATCH',
      400
    );
  }

  const orderTypes = Array.isArray(coupon.applicableOrderTypes) && coupon.applicableOrderTypes.length > 0
    ? coupon.applicableOrderTypes
    : ['new_workspace', 'plan_upgrade'];
  if (!orderTypes.includes(params.orderType)) {
    throw new SaasCouponError(
      'This coupon is not valid for this purchase type.',
      'COUPON_ORDER_TYPE_MISMATCH',
      400
    );
  }

  if (params.orderType === 'new_workspace' || params.orderType === 'plan_upgrade') {
    const plans = Array.isArray(coupon.applicablePlans) && coupon.applicablePlans.length > 0
      ? coupon.applicablePlans.map((p) => String(p).trim().toLowerCase())
      : ['all'];
    const requestedPlan = normalizeCanonicalPlanTier(params.planTier || 'pro');
    if (!plans.includes('all') && !plans.includes(requestedPlan)) {
      throw new SaasCouponError(
        `This coupon is not valid on the ${requestedPlan.toUpperCase()} plan.`,
        'COUPON_PLAN_MISMATCH',
        400
      );
    }
  }

  const baseAmountInr = Math.round(Number(params.baseAmountInr || 0));
  if (!Number.isFinite(baseAmountInr) || baseAmountInr <= 0) {
    throw new SaasCouponError('Invalid base amount for coupon calculation.', 'INVALID_BASE_AMOUNT', 400);
  }

  if (coupon.minOrderInr !== null && coupon.minOrderInr !== undefined && baseAmountInr < coupon.minOrderInr) {
    throw new SaasCouponError(
      `This coupon requires a minimum order of ₹${Number(coupon.minOrderInr).toLocaleString('en-IN')}.`,
      'COUPON_MIN_ORDER_NOT_MET',
      400
    );
  }

  const maxPerUser = Math.max(1, Number(coupon.maxUsesPerUser || 1));
  const userUses = await countUserCouponUsage(params.userId, normalizedCode);
  if (userUses >= maxPerUser) {
    throw new SaasCouponError(
      maxPerUser === 1
        ? 'You have already used this coupon code.'
        : `You have reached the ${maxPerUser}-use limit for this coupon.`,
      'COUPON_USER_LIMIT_REACHED',
      400
    );
  }

  let rawDiscount = 0;
  if (coupon.discountType === 'percent') {
    const pct = Math.min(100, Math.max(0, Number(coupon.discountValue || 0)));
    rawDiscount = Math.round((baseAmountInr * pct) / 100);
    if (coupon.maxDiscountInr !== null && coupon.maxDiscountInr !== undefined) {
      rawDiscount = Math.min(rawDiscount, Math.round(Number(coupon.maxDiscountInr)));
    }
  } else {
    rawDiscount = Math.round(Number(coupon.discountValue || 0));
  }

  rawDiscount = Math.max(0, Math.min(baseAmountInr, rawDiscount));
  const rawNet = Math.max(0, baseAmountInr - rawDiscount);
  const isFreeCouponActivation = Boolean(coupon.allowFreeActivation && rawNet === 0);

  let finalAmountInr = rawNet;
  let effectiveDiscountInr = rawDiscount;
  if (!isFreeCouponActivation) {
    finalAmountInr = Math.max(1, rawNet);
    effectiveDiscountInr = Math.max(0, baseAmountInr - finalAmountInr);
  }

  return {
    couponId: String(coupon._id),
    code: coupon.code,
    title: coupon.title || '',
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    maxDiscountInr: coupon.maxDiscountInr ?? null,
    originalAmountInr: baseAmountInr,
    discountInr: effectiveDiscountInr,
    finalAmountInr,
    isFreeCouponActivation,
    allowFreeActivation: Boolean(coupon.allowFreeActivation),
    maxTotalUses: coupon.maxTotalUses ?? null,
    maxUsesPerUser: maxPerUser,
  };
}

/**
 * Atomically claims 1 coupon usage AND runs order creation while holding the per-user lock
 * BEFORE provisioning a 0-INR free activation (`coupon_comp`), preventing concurrent double-clicks
 * from exceeding limits or creating duplicate free workspaces.
 */
export async function claimAndCreateFreeCouponOrder<T>(
  params: {
    couponId: string;
    code: string;
    userId: string;
    maxUsesPerUser: number;
  },
  createOrderFn: () => Promise<T>
): Promise<T> {
  const lockKey = `lock:saas_coupon_free:${params.couponId}:${params.userId}`;
  const lockToken = await acquireLock(lockKey, 20);
  if (!lockToken) {
    throw new SaasCouponError(
      'Coupon activation is already in progress. Please wait a moment.',
      'COUPON_CLAIM_IN_PROGRESS',
      409
    );
  }

  let incremented = false;
  try {
    const existingUses = await countUserCouponUsage(params.userId, params.code);
    if (existingUses >= Math.max(1, params.maxUsesPerUser)) {
      throw new SaasCouponError(
        'You have already redeemed this coupon code.',
        'COUPON_USER_LIMIT_REACHED',
        409
      );
    }

    const updated = await SaasCoupon.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(params.couponId),
        isActive: true,
        allowFreeActivation: true,
        $or: [
          { maxTotalUses: null },
          { maxTotalUses: { $exists: false } },
          { $expr: { $lt: ['$usedCount', '$maxTotalUses'] } },
        ],
      },
      {
        $inc: { usedCount: 1 },
        $set: { lastUsedAt: new Date() },
      },
      { new: true }
    );

    if (!updated) {
      throw new SaasCouponError(
        'This free activation coupon is no longer available or has reached its redemption cap.',
        'COUPON_EXHAUSTED',
        409
      );
    }
    incremented = true;

    return await createOrderFn();
  } catch (err) {
    if (incremented) {
      await rollbackFreeCouponClaim(params.couponId);
    }
    throw err;
  } finally {
    await releaseLock(lockKey, lockToken).catch(() => {});
  }
}

export async function rollbackFreeCouponClaim(couponId?: string | mongoose.Types.ObjectId | null): Promise<void> {
  if (!couponId) return;
  try {
    await SaasCoupon.updateOne(
      { _id: couponId, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } }
    );
  } catch (err: any) {
    console.warn('[SaaS Coupon Rollback Warning]', err?.message || err);
  }
}

/**
 * Idempotently increments `usedCount` when a paid Cashfree checkout order fulfills.
 * Never throws or blocks paid workspace provisioning even if a race caused `maxTotalUses` to be slightly exceeded.
 */
export async function recordPaidOrderCouponRedemption(order: ISaasCheckoutOrder): Promise<void> {
  if (!order?.couponId) return;
  try {
    const stamped = await SaasCheckoutOrder.findOneAndUpdate(
      { _id: order._id, couponCountedAt: { $exists: false } },
      { $set: { couponCountedAt: new Date() } },
      { new: true }
    );
    if (!stamped) {
      return;
    }

    const updatedCoupon = await SaasCoupon.findByIdAndUpdate(
      order.couponId,
      { $inc: { usedCount: 1 }, $set: { lastUsedAt: new Date() } },
      { new: true }
    ).lean();

    if (
      updatedCoupon &&
      updatedCoupon.maxTotalUses !== null &&
      updatedCoupon.maxTotalUses !== undefined &&
      updatedCoupon.usedCount > updatedCoupon.maxTotalUses
    ) {
      console.warn(
        `[SaaS Coupon Limit Exceeded On Paid Settlement] code=${updatedCoupon.code} used=${updatedCoupon.usedCount} max=${updatedCoupon.maxTotalUses} orderId=${order.orderId}`
      );
    }
  } catch (err: any) {
    console.warn('[SaaS Coupon Redemption Accounting Warning]', err?.message || err);
  }
}
