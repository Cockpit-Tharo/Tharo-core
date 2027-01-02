import { Router, Request, Response } from 'express';
import axios from 'axios';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, invalidateAuthStatusCache } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import User from '../auth/User';
import Tenant, { invalidateTenantCache } from '../tenant/Tenant';
import Membership, { upsertMembershipWithSafeUserSync } from '../auth/Membership';
import {
  CANONICAL_VERTICAL_KEYS,
  normalizeVerticalKey,
  resolveVerticalAppUrl,
} from '../tenant/verticalConfig';
import SaasCheckoutOrder, {
  ISaasCheckoutOrder,
  SaasOrderType,
  SaasPlanTier,
} from './SaasCheckoutOrder';
import {
  PLAN_CATALOG,
  buildEntitlementsForPlanTier,
  getAllVerticalCatalogs,
  getVerticalCatalog,
  normalizeCanonicalPlanTier,
  recommendPlanFromQuiz,
} from './planCatalog';
import {
  CALLING_CREDIT_COSTS,
  CALLING_TOPUP_PACKS,
  PIPO_TOPUP_PACKS,
  activateOrRenewCallingDid,
  creditCallingCredits,
  creditPipoCredits,
  creditTenantWallet,
} from '../wallet/walletService';
import {
  CASHFREE_PG_API_VERSION,
  resolveSafeReturnUrl,
  verifyCashfreeWebhookSignature,
} from '../../connectors/payments/cashfreeConnector';
import { acquireLock, releaseLock } from '../resilience/redisClient';
import { ensureWeddingAgencyForCoreTenant } from '../../wedding/services/coreBridgeService';
import { invalidateSalonTierCache } from '../salon/salonTierAndRoleGuards';
import { enqueueWebhookInbox, processWebhookInboxById } from '../webhook/webhookDurabilityService';
import {
  SaasCouponError,
  ValidatedSaasCouponResult,
  claimAndCreateFreeCouponOrder,
  normalizeCouponCode,
  recordPaidOrderCouponRedemption,
  resolveAuthoritativeBaseAmountInr,
  rollbackFreeCouponClaim,
  validateAndCalculateCoupon,
} from './saasCouponService';

const router = Router();

const PLAN_PRICING_INR: Record<SaasPlanTier, number> = {
  basic: PLAN_CATALOG.basic.priceMonthlyInr,
  pro: PLAN_CATALOG.pro.priceMonthlyInr,
  ultra: PLAN_CATALOG.ultra.priceMonthlyInr,
  custom: PLAN_CATALOG.custom.priceMonthlyInr,
  standard_pro: PLAN_CATALOG.pro.priceMonthlyInr,
  enterprise: PLAN_CATALOG.ultra.priceMonthlyInr,
};

function getPlatformCashfreeConfig() {
  const cfAppId = (process.env.CASHFREE_APP_ID || '').trim();
  const cfSecret = (process.env.CASHFREE_SECRET_KEY || '').trim();
  const webhookSecret = (process.env.CASHFREE_WEBHOOK_SECRET || cfSecret || '').trim();
  const isProdCf = process.env.CASHFREE_ENV === 'production';
  const pgBase = isProdCf ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
  const backendBase = (
    process.env.PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'https://api.tharo.tech'
  ).replace(/\/+$/, '');
  const appBase = (
    process.env.APP_BASE_URL ||
    process.env.PUBLIC_APP_URL ||
    process.env.FRONTEND_URL ||
    'https://app.tharo.tech'
  ).replace(/\/+$/, '');

  return {
    cfAppId,
    cfSecret,
    webhookSecret,
    isProdCf,
    environment: (isProdCf ? 'production' : 'sandbox') as 'production' | 'sandbox',
    pgBase,
    backendBase,
    appBase,
    configured: Boolean(cfAppId && cfSecret),
  };
}

function generateCompactCashfreeOrderId(prefix = 'tharo_s_'): string {
  // Cashfree order_id max length is 45 chars ([A-Za-z0-9_-])
  return `${prefix}${Date.now()}_${crypto.randomBytes(3).toString('hex')}`.slice(0, 45);
}

async function createPlatformCashfreePgOrder(params: {
  orderId: string;
  amountInr: number;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  returnUrl: string;
  orderTags: Record<string, string>;
  orderNote: string;
}): Promise<{
  paymentSessionId: string;
  cfOrderId?: string;
  environment: 'production' | 'sandbox';
  simulated: boolean;
}> {
  const cfg = getPlatformCashfreeConfig();
  if (!cfg.configured) {
    if (process.env.NODE_ENV === 'production') {
      const err: any = new Error('Platform Cashfree billing credentials are not configured.');
      err.statusCode = 503;
      err.code = 'SAAS_BILLING_UNCONFIGURED';
      throw err;
    }
    return {
      paymentSessionId: `session_sim_${params.orderId}`,
      environment: cfg.environment,
      simulated: true,
    };
  }

  const cleanPhone =
    String(params.customerPhone || '9999999999')
      .replace(/[^0-9]/g, '')
      .slice(-10) || '9999999999';

  const cfRes = await axios.post(
    `${cfg.pgBase}/orders`,
    {
      order_id: params.orderId,
      order_amount: Number(params.amountInr.toFixed(2)),
      order_currency: 'INR',
      customer_details: {
        customer_id: params.customerId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48),
        customer_name: String(params.customerName || 'Tharo Owner').slice(0, 80),
        ...(params.customerEmail ? { customer_email: params.customerEmail } : {}),
        customer_phone: cleanPhone,
      },
      order_meta: {
        return_url: params.returnUrl,
        ...(cfg.backendBase.startsWith('https://')
          ? { notify_url: `${cfg.backendBase}/api/saas/webhooks/cashfree` }
          : {}),
      },
      order_tags: params.orderTags,
      order_note: params.orderNote.slice(0, 200),
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': CASHFREE_PG_API_VERSION,
        'x-client-id': cfg.cfAppId,
        'x-client-secret': cfg.cfSecret,
      },
      timeout: 12000,
    }
  );

  const sessionId = String(cfRes.data?.payment_session_id || '').trim();
  if (!sessionId) {
    throw new Error('Cashfree did not return a valid payment_session_id.');
  }

  return {
    paymentSessionId: sessionId,
    cfOrderId: cfRes.data?.cf_order_id ? String(cfRes.data.cf_order_id) : undefined,
    environment: cfg.environment,
    simulated: false,
  };
}

async function fetchAndVerifyPlatformCashfreeOrder(orderId: string, expectedAmountInr: number) {
  const cfg = getPlatformCashfreeConfig();
  if (!cfg.configured) {
    return null;
  }
  const encodedId = encodeURIComponent(orderId.trim());
  const headers = {
    'x-api-version': CASHFREE_PG_API_VERSION,
    'x-client-id': cfg.cfAppId,
    'x-client-secret': cfg.cfSecret,
  };
  const [orderRes, paymentsRes] = await Promise.all([
    axios.get(`${cfg.pgBase}/orders/${encodedId}`, { headers, timeout: 10000 }),
    axios.get(`${cfg.pgBase}/orders/${encodedId}/payments`, { headers, timeout: 10000 }).catch(() => ({ data: [] })),
  ]);

  const orderData = orderRes.data || {};
  const orderStatus = String(orderData.order_status || '').toUpperCase();
  const orderAmount = Number(orderData.order_amount || 0);
  const payments = Array.isArray(paymentsRes.data) ? paymentsRes.data : [];
  const successPayment = payments.find(
    (p: any) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS'
  );
  const amountMatches = Math.abs(orderAmount - Number(expectedAmountInr || 0)) <= 0.01;
  const paid = orderStatus === 'PAID' && amountMatches;

  return {
    paid,
    orderStatus,
    orderAmount,
    amountMatches,
    cfOrderId: orderData.cf_order_id ? String(orderData.cf_order_id) : undefined,
    cfPaymentId: successPayment?.cf_payment_id ? String(successPayment.cf_payment_id) : undefined,
    paymentStatus: successPayment?.payment_status ? String(successPayment.payment_status) : orderStatus,
    orderTags: orderData.order_tags || {},
  };
}

async function fulfillSaasCheckoutOrder(params: {
  order: ISaasCheckoutOrder;
  paymentId: string;
  paymentStatus?: string;
  cfOrderId?: string;
}) {
  const { order, paymentId, paymentStatus, cfOrderId } = params;
  const lockKey = `lock:saas_cf:${order.orderId}`;
  const lockToken = await acquireLock(lockKey, 45);
  if (!lockToken) {
    return { processing: true, idempotent: false };
  }

  try {
    const claimed = await SaasCheckoutOrder.findOneAndUpdate(
      { _id: order._id, fulfilledAt: { $exists: false } },
      {
        $set: {
          status: 'paid',
          cfPaymentId: paymentId,
          ...(cfOrderId ? { cfOrderId } : {}),
          paymentStatus: paymentStatus || 'SUCCESS',
          paidAt: order.paidAt || new Date(),
        },
      },
      { new: true }
    );

    if (!claimed) {
      const latest = await SaasCheckoutOrder.findById(order._id).lean();
      return {
        idempotent: true,
        tenantId: latest?.tenantId
          ? String(latest.tenantId)
          : latest?.targetTenantId
          ? String(latest.targetTenantId)
          : undefined,
        redirectUrl: latest?.vertical ? resolveVerticalAppUrl(latest.vertical, '/') : undefined,
        orderType: latest?.orderType || 'new_workspace',
      };
    }

    const orderType: SaasOrderType = claimed.orderType || 'new_workspace';

    if (orderType === 'new_workspace') {
      if (claimed.tenantId) {
        claimed.fulfilledAt = new Date();
        await claimed.save();
        return {
          idempotent: true,
          tenantId: String(claimed.tenantId),
          redirectUrl: resolveVerticalAppUrl(claimed.vertical, '/'),
          orderType,
        };
      }

      const { entitlements, pipoTierKey, monthlyPipoCredits } = resolveProvisioningEntitlements(
        claimed.planTier
      );
      const canonicalPlanTier = normalizeCanonicalPlanTier(claimed.planTier);
      const tenant: any = await Tenant.create({
        name: claimed.workspaceName || 'Tharo Workspace',
        slug: slugifyWorkspace(claimed.workspaceName || 'workspace'),
        vertical: claimed.vertical,
        planTier: canonicalPlanTier,
        billingStatus: 'active',
        subscriptionStatus: 'active',
        subscriptionProvider: claimed.provider === 'coupon_comp' ? 'coupon_comp' : 'cashfree',
        subscriptionExternalId: claimed.orderId,
        active: true,
        entitlements,
        pipoCredits: {
          planTierKey: pipoTierKey,
          monthlyQuota: monthlyPipoCredits,
          monthlyRemaining: monthlyPipoCredits,
          topUpBalance: 0,
          usedThisCycle: 0,
          lifetimeUsed: 0,
          cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
      });

      await upsertMembershipWithSafeUserSync({
        userId: claimed.userId,
        tenantId: tenant._id,
        role: 'owner',
        syncUserPointerMode: 'only_if_empty',
      });

      if (tenant.vertical === 'wedding') {
        const ownerUser = await User.findById(claimed.userId);
        await ensureWeddingAgencyForCoreTenant(tenant, ownerUser).catch((err) =>
          console.warn('[Wedding Provision Bridge Warning]', err?.message || err)
        );
      }

      claimed.tenantId = tenant._id;
      claimed.fulfilledAt = new Date();
      claimed.fulfillmentError = undefined;
      await claimed.save();
      await recordPaidOrderCouponRedemption(claimed);
      invalidateAuthStatusCache({ userId: String(claimed.userId), tenantId: String(tenant._id) });

      return {
        provisioned: true,
        orderType,
        tenantId: String(tenant._id),
        vertical: tenant.vertical,
        redirectUrl: resolveVerticalAppUrl(tenant.vertical, '/'),
      };
    }

    const targetId = claimed.targetTenantId || claimed.tenantId;
    if (!targetId) {
      throw new Error(`Order ${claimed.orderId} (${orderType}) missing targetTenantId.`);
    }

    if (orderType === 'plan_upgrade') {
      const tenant = await Tenant.findById(targetId);
      if (!tenant) {
        throw new Error(`Target tenant not found for plan upgrade: ${targetId}`);
      }
      const nextCanonical = normalizeCanonicalPlanTier(claimed.planTier);
      const spec = buildEntitlementsForPlanTier(nextCanonical);
      tenant.planTier = nextCanonical;
      tenant.billingStatus = 'active';
      tenant.subscriptionStatus = 'active';
      tenant.subscriptionProvider = claimed.provider === 'coupon_comp' ? 'coupon_comp' : 'cashfree';
      tenant.subscriptionExternalId = claimed.orderId;
      tenant.entitlements.maxBranches = spec.entitlements.maxBranches;
      tenant.entitlements.maxWhatsAppNumbers = spec.entitlements.maxWhatsAppNumbers;
      tenant.entitlements.maxAgentSeats = spec.entitlements.maxAgentSeats;
      tenant.entitlements.maxRosterStaff = spec.entitlements.maxRosterStaff;
      tenant.entitlements.maxAutomationWorkflows = spec.entitlements.maxAutomationWorkflows;
      tenant.entitlements.hasMultiBranchRouting = spec.entitlements.hasMultiBranchRouting;
      tenant.entitlements.hasCustomDomainAdapter = spec.entitlements.hasCustomDomainAdapter;
      tenant.entitlements.hasVoiceTranscription = spec.entitlements.hasVoiceTranscription;
      tenant.entitlements.featureOverrides = {};
      tenant.markModified('entitlements');

      if (!tenant.pipoCredits) {
        tenant.pipoCredits = {
          planTierKey: spec.pipoTierKey,
          monthlyQuota: spec.monthlyPipoCredits,
          monthlyRemaining: spec.monthlyPipoCredits,
          topUpBalance: 0,
          usedThisCycle: 0,
          lifetimeUsed: 0,
          cycleResetAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        };
      } else {
        const prevQuota = Number(tenant.pipoCredits.monthlyQuota || 0);
        const prevRemaining = Number(tenant.pipoCredits.monthlyRemaining ?? prevQuota);
        const delta = spec.monthlyPipoCredits - prevQuota;
        tenant.pipoCredits.planTierKey = spec.pipoTierKey;
        tenant.pipoCredits.monthlyQuota = spec.monthlyPipoCredits;
        tenant.pipoCredits.monthlyRemaining = Math.max(
          0,
          Math.min(spec.monthlyPipoCredits, prevRemaining + delta)
        );
      }
      tenant.markModified('pipoCredits');
      await tenant.save();
      await invalidateTenantCache(tenant);
      invalidateSalonTierCache(tenant._id.toString(), tenant.slug);
      invalidateAuthStatusCache({ userId: String(claimed.userId), tenantId: tenant._id.toString() });

      claimed.tenantId = tenant._id;
      claimed.fulfilledAt = new Date();
      claimed.fulfillmentError = undefined;
      await claimed.save();
      await recordPaidOrderCouponRedemption(claimed);

      return {
        upgraded: true,
        orderType,
        tenantId: tenant._id.toString(),
        planTier: nextCanonical,
      };
    }

    if (orderType === 'pipo_credit_pack') {
      const pack = PIPO_TOPUP_PACKS.find((p) => p.id === claimed.packId);
      const credits = Number(claimed.credits || pack?.credits || 0);
      if (credits <= 0) {
        throw new Error(`Invalid Pipo credit pack on order ${claimed.orderId}`);
      }
      await creditPipoCredits({
        tenantId: targetId,
        credits,
        packPriceInr: claimed.amountInr,
        category: 'pipo_credit_pack',
        reference: paymentId,
        description: `Cashfree Top-Up (${pack?.label || claimed.packId} · ₹${claimed.amountInr} -> +${credits} Pipo Cr)`,
        performedBy: claimed.userId,
      });
    } else if (orderType === 'calling_credit_pack') {
      const pack = CALLING_TOPUP_PACKS.find((p) => p.id === claimed.packId);
      const credits = Number(claimed.credits || pack?.credits || 0);
      if (credits <= 0) {
        throw new Error(`Invalid Calling credit pack on order ${claimed.orderId}`);
      }
      await creditCallingCredits({
        tenantId: targetId,
        credits,
        packPriceInr: claimed.amountInr,
        category: 'calling_credit_pack',
        reference: paymentId,
        description: `Cashfree Top-Up (${pack?.label || claimed.packId} · ₹${claimed.amountInr} -> +${credits} Calling Cr)`,
        performedBy: claimed.userId,
      });
    } else if (orderType === 'india_did_activation') {
      await activateOrRenewCallingDid({
        tenantId: targetId,
        phoneNumber: claimed.phoneNumber || '+912248901234',
        didCount: claimed.didCount || 1,
        kycStatus: 'verified',
        performedBy: claimed.userId,
      });
    } else if (orderType === 'meta_wallet_recharge') {
      await creditTenantWallet({
        tenantId: targetId,
        amount: claimed.amountInr,
        category: 'manual_recharge',
        reference: paymentId,
        description: `Cashfree Wallet Recharge (+₹${claimed.amountInr.toLocaleString('en-IN')})`,
        performedBy: claimed.userId,
      });
    }

    claimed.tenantId = targetId;
    claimed.fulfilledAt = new Date();
    claimed.fulfillmentError = undefined;
    await claimed.save();
    await recordPaidOrderCouponRedemption(claimed);
    invalidateAuthStatusCache({ userId: String(claimed.userId), tenantId: String(targetId) });

    return {
      fulfilled: true,
      orderType,
      tenantId: String(targetId),
    };
  } catch (err: any) {
    await SaasCheckoutOrder.updateOne(
      { _id: order._id, fulfilledAt: { $exists: false } },
      { $set: { fulfillmentError: String(err?.message || err) } }
    ).catch(() => {});
    throw err;
  } finally {
    await releaseLock(lockKey, lockToken).catch(() => {});
  }
}

function resolveProvisioningEntitlements(planTier: SaasPlanTier) {
  if (planTier === 'standard_pro') {
    return {
      entitlements: {
        maxBranches: 3,
        maxWhatsAppNumbers: 2,
        maxAgentSeats: 5,
        maxRosterStaff: 45,
        maxAutomationWorkflows: 15,
        hasMultiBranchRouting: false,
        hasCustomDomainAdapter: true,
        hasVoiceTranscription: true,
      },
      pipoTierKey: 'starter_2499' as const,
      monthlyPipoCredits: 1000,
    };
  }
  return buildEntitlementsForPlanTier(planTier);
}

/**
 * GET /api/saas/plans
 * Public plan catalog for onboarding, tharo.tech dynamic pricing, and upgrade modals.
 */
router.get('/plans', (req: Request, res: Response) => {
  const cfg = getPlatformCashfreeConfig();
  const verticalParam = typeof req.query.vertical === 'string' ? req.query.vertical : undefined;
  const verticalCatalog = getVerticalCatalog(verticalParam);

  return res.status(200).json({
    plans: [PLAN_CATALOG.basic, PLAN_CATALOG.pro, PLAN_CATALOG.ultra, PLAN_CATALOG.custom],
    verticalCatalog,
    allVerticals: getAllVerticalCatalogs(),
    cashfreeConfigured: cfg.configured,
    cashfreeEnvironment: cfg.environment,
  });
});

const RecommendPlanSchema = z.object({
  vertical: z.string().trim().max(60).optional(),
  branchCount: z.union([z.string().trim().max(60), z.number()]).optional(),
  teamSize: z.union([z.string().trim().max(60), z.number()]).optional(),
  whatsappNumbers: z.union([z.string().trim().max(60), z.number()]).optional(),
  priority: z.string().trim().max(120).optional(),
  automationLevel: z.string().trim().max(120).optional(),
  integrations: z.string().trim().max(120).optional(),
});

/**
 * POST /api/saas/recommend-plan
 * Public 4-question Plan Recommender helper shared across tharo.tech/pricing and /onboarding.
 */
router.post('/recommend-plan', (req: Request, res: Response) => {
  const parse = RecommendPlanSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }
  const recommendation = recommendPlanFromQuiz(parse.data);
  return res.status(200).json({
    success: true,
    ...recommendation,
  });
});

function slugifyWorkspace(name: string): string {
  const base = String(name || 'workspace')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  return `${base || 'workspace'}-${crypto.randomBytes(3).toString('hex')}`;
}

function resolveSaasCheckoutReturnUrl(rawUrl: string | undefined, appBase: string, orderId: string): string {
  const fallback = `${appBase}/onboarding?orderId=${encodeURIComponent(orderId)}`;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    const candidates = [
      appBase,
      'https://tharo.tech',
      'https://www.tharo.tech',
      'https://salon.tharo.tech',
      process.env.PUBLIC_APP_URL,
      process.env.FRONTEND_URL,
      ...(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()),
    ].filter((v): v is string => Boolean(v && v.trim()));

    const allowedOrigins = new Set<string>();
    for (const candidate of candidates) {
      try {
        const origin = new URL(candidate.trim()).origin;
        if (origin && origin !== 'null') allowedOrigins.add(origin);
      } catch {
        // Ignore malformed candidate origin
      }
    }
    if (!allowedOrigins.has(parsed.origin)) return fallback;
    parsed.searchParams.set('orderId', orderId);
    return parsed.toString();
  } catch {
    return fallback;
  }
}

const ValidateCouponSchema = z.object({
  code: z.string().trim().min(2).max(40),
  orderType: z
    .enum([
      'new_workspace',
      'plan_upgrade',
      'pipo_credit_pack',
      'calling_credit_pack',
      'india_did_activation',
      'meta_wallet_recharge',
    ])
    .default('new_workspace'),
  vertical: z.string().trim().max(60).optional(),
  planTier: z
    .enum(['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise'])
    .optional(),
  packId: z.string().trim().max(60).optional(),
  didCount: z.number().int().min(1).max(20).optional(),
});

/**
 * POST /api/saas/coupons/validate
 * Server-authoritative promo code preview (derives base price strictly from server catalogs).
 */
router.post('/coupons/validate', requireAuth, async (req: Request, res: Response) => {
  const parse = ValidateCouponSchema.safeParse(req.body || {});
  if (!parse.success) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a valid coupon code.',
      details: parse.error.flatten().fieldErrors,
    });
  }

  try {
    const user = await User.findById(req.user!.userId).select('email isActive').lean();
    if (!user || user.isActive === false) {
      return res.status(401).json({ success: false, error: 'User account not active.' });
    }

    let didSetupPaid = false;
    if (parse.data.orderType === 'india_did_activation') {
      const tenantRef = String(
        (req as any).scopedTenantId || (req as any).user?.tenantId || req.headers['x-tenant-id'] || ''
      ).trim();
      if (tenantRef) {
        const tenant = mongoose.Types.ObjectId.isValid(tenantRef)
          ? await Tenant.findById(tenantRef).select('integrations').lean()
          : await Tenant.findOne({ slug: tenantRef.toLowerCase() }).select('integrations').lean();
        didSetupPaid = Boolean((tenant as any)?.integrations?.telephony?.didSetupPaid);
      }
    }

    const resolvedBase = resolveAuthoritativeBaseAmountInr({
      orderType: parse.data.orderType,
      planTier: parse.data.planTier,
      packId: parse.data.packId,
      didCount: parse.data.didCount,
      didSetupPaid,
    });

    const result = await validateAndCalculateCoupon({
      code: parse.data.code,
      baseAmountInr: resolvedBase.baseAmountInr,
      vertical: parse.data.vertical || 'salon',
      planTier: resolvedBase.normalizedPlanTier,
      orderType: parse.data.orderType,
      userId: String(req.user!.userId),
      userEmail: user.email,
    });

    return res.status(200).json({
      success: true,
      valid: true,
      coupon: result,
    });
  } catch (err: any) {
    if (err instanceof SaasCouponError) {
      return res.status(err.statusCode).json({
        success: false,
        valid: false,
        error: err.message,
        code: err.code,
      });
    }
    return res.status(500).json({
      success: false,
      valid: false,
      error: err?.message || 'Unable to validate coupon right now.',
    });
  }
});

const CheckoutSchema = z.object({
  workspaceName: z.string().trim().min(2).max(100),
  vertical: z.string().trim().min(2),
  planTier: z
    .enum(['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise'])
    .default('pro'),
  couponCode: z.string().trim().max(40).optional(),
  termsAccepted: z.boolean().optional(),
  termsVersion: z.string().trim().max(32).optional(),
  returnUrl: z.string().trim().max(500).optional(),
});

/**
 * POST /api/saas/checkout
 * Journey A: Authenticated user picks brand-agnostic vertical + plan tier on tharo.tech
 * and receives a Cashfree PG checkout order (or server-verified 0-INR free activation) to provision a Workspace.
 */
router.post('/checkout', requireAuth, async (req: Request, res: Response) => {
  const parse = CheckoutSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    if (parse.data.termsAccepted === false) {
      return res.status(400).json({
        error: 'Please accept the Terms of Service, Privacy Policy, and Refunds Policy to continue.',
        code: 'TERMS_NOT_ACCEPTED',
      });
    }
    const termsAudit =
      parse.data.termsAccepted === true
        ? { termsAcceptedAt: new Date(), termsVersion: parse.data.termsVersion || '2027-01-02' }
        : {};

    const user = await User.findById(req.user!.userId).select('name email primaryMobile isActive').lean();
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: 'User account not active.' });
    }

    const vertical = normalizeVerticalKey(parse.data.vertical);
    if (!(CANONICAL_VERTICAL_KEYS as readonly string[]).includes(vertical)) {
      return res.status(400).json({ error: `Unsupported vertical "${parse.data.vertical}".` });
    }

    const verticalCatalog = getVerticalCatalog(vertical);
    if (verticalCatalog.launchStatus === 'coming_soon') {
      return res.status(400).json({
        error: `${verticalCatalog.displayName} is onboarding via sales right now. Please talk to sales.`,
        code: 'VERTICAL_COMING_SOON',
      });
    }

    const planTier: SaasPlanTier =
      parse.data.planTier === 'standard_pro'
        ? 'pro'
        : parse.data.planTier === 'enterprise'
        ? 'ultra'
        : parse.data.planTier;
    const baseAmountInr = PLAN_PRICING_INR[planTier];

    let appliedCoupon: ValidatedSaasCouponResult | null = null;
    const rawCoupon = normalizeCouponCode(parse.data.couponCode);
    if (rawCoupon) {
      appliedCoupon = await validateAndCalculateCoupon({
        code: rawCoupon,
        baseAmountInr,
        vertical,
        planTier,
        orderType: 'new_workspace',
        userId: String(user._id),
        userEmail: user.email,
      });
    }

    const amountInr = appliedCoupon ? appliedCoupon.finalAmountInr : baseAmountInr;
    const discountInr = appliedCoupon ? appliedCoupon.discountInr : 0;
    const orderId = generateCompactCashfreeOrderId(appliedCoupon?.isFreeCouponActivation ? 'tharo_f_' : 'tharo_s_');
    const cfg = getPlatformCashfreeConfig();
    const checkoutUrl = resolveSaasCheckoutReturnUrl(parse.data.returnUrl, cfg.appBase, orderId);

    if (appliedCoupon?.isFreeCouponActivation) {
      const compPaymentId = `COMP_PAY_${orderId}`;
      const compCfOrderId = `COMP_${orderId}`;
      const order = await claimAndCreateFreeCouponOrder(
        {
          couponId: appliedCoupon.couponId,
          code: appliedCoupon.code,
          userId: String(user._id),
          maxUsesPerUser: appliedCoupon.maxUsesPerUser,
        },
        () =>
          SaasCheckoutOrder.create({
            orderId,
            orderType: 'new_workspace',
            userId: user._id,
            workspaceName: parse.data.workspaceName,
            vertical,
            planTier,
            amountInr: 0,
            originalAmountInr: baseAmountInr,
            discountInr,
            couponId: new mongoose.Types.ObjectId(appliedCoupon!.couponId),
            couponCode: appliedCoupon!.code,
            couponCountedAt: new Date(),
            ...termsAudit,
            currency: 'INR',
            provider: 'coupon_comp',
            status: 'pending',
            cfOrderId: compCfOrderId,
            cfPaymentId: compPaymentId,
            checkoutUrl,
          })
      );

      try {
        const fulfilled = await fulfillSaasCheckoutOrder({
          order,
          paymentId: compPaymentId,
          paymentStatus: 'COUPON_COMP',
          cfOrderId: compCfOrderId,
        });
        return res.status(201).json({
          success: true,
          freeActivation: true,
          orderId: order.orderId,
          orderType: order.orderType,
          checkoutUrl: order.checkoutUrl,
          amountInr: 0,
          originalAmountInr: baseAmountInr,
          discountInr,
          couponCode: appliedCoupon.code,
          currency: 'INR',
          planTier,
          vertical,
          tenantId: (fulfilled as any)?.tenantId,
          redirectUrl: (fulfilled as any)?.redirectUrl || resolveVerticalAppUrl(vertical, '/'),
        });
      } catch (fulfillErr) {
        await SaasCheckoutOrder.updateOne({ _id: order._id }, { $set: { status: 'failed' } }).catch(() => {});
        await rollbackFreeCouponClaim(order.couponId);
        throw fulfillErr;
      }
    }

    const cfOrder = await createPlatformCashfreePgOrder({
      orderId,
      amountInr,
      customerId: `usr_${String(user._id).slice(-12)}`,
      customerName: user.name,
      customerEmail: user.email,
      customerPhone: (user as any).primaryMobile,
      returnUrl: checkoutUrl,
      orderTags: {
        saasOrderId: orderId,
        orderType: 'new_workspace',
        userId: String(user._id),
        vertical,
        planTier,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      },
      orderNote: appliedCoupon
        ? `Tharo OS ${planTier.toUpperCase()} Workspace (${appliedCoupon.code})`
        : `Tharo OS ${planTier.toUpperCase()} Workspace Provisioning`,
    });

    const order = await SaasCheckoutOrder.create({
      orderId,
      orderType: 'new_workspace',
      userId: user._id,
      workspaceName: parse.data.workspaceName,
      vertical,
      planTier,
      amountInr,
      originalAmountInr: baseAmountInr,
      discountInr,
      ...(appliedCoupon
        ? {
            couponId: new mongoose.Types.ObjectId(appliedCoupon.couponId),
            couponCode: appliedCoupon.code,
          }
        : {}),
      ...termsAudit,
      currency: 'INR',
      provider: 'cashfree',
      status: 'pending',
      paymentSessionId: cfOrder.paymentSessionId,
      cfOrderId: cfOrder.cfOrderId,
      checkoutUrl,
    });

    return res.status(201).json({
      success: true,
      freeActivation: false,
      orderId: order.orderId,
      orderType: order.orderType,
      paymentSessionId: order.paymentSessionId,
      environment: cfOrder.environment,
      simulated: cfOrder.simulated,
      checkoutUrl: order.checkoutUrl,
      amountInr,
      originalAmountInr: baseAmountInr,
      discountInr,
      couponCode: appliedCoupon?.code || null,
      currency: 'INR',
      planTier,
      vertical,
      redirectUrl: resolveVerticalAppUrl(vertical, '/'),
    });
  } catch (err: any) {
    return res
      .status(err?.statusCode || 500)
      .json({ error: err?.response?.data?.message || err.message || 'Checkout failed.', code: err?.code });
  }
});

const AddonCheckoutSchema = z.object({
  orderType: z.enum([
    'plan_upgrade',
    'pipo_credit_pack',
    'calling_credit_pack',
    'india_did_activation',
    'meta_wallet_recharge',
  ]),
  planTier: z.enum(['basic', 'pro', 'ultra', 'custom', 'enterprise']).optional(),
  packId: z.string().trim().optional(),
  didCount: z.number().int().min(1).max(20).optional(),
  phoneNumber: z.string().trim().max(32).optional(),
  amountInr: z.number().min(100).max(500000).optional(),
  couponCode: z.string().trim().max(40).optional(),
  returnUrl: z.string().trim().optional(),
});

/**
 * POST /api/saas/addons/checkout
 * Authoritative Cashfree PG order creation for Plan Upgrades, Pipo Credits, Calling Credits, +91 DID & Meta INR Wallet Recharge.
 */
router.post('/addons/checkout', requireAuth, enforceTenantScope, async (req: Request, res: Response) => {
  const parse = AddonCheckoutSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const userId = String((req as any).user?.userId || '').trim();
    const jwtRole = String((req as any).user?.role || '').trim().toUpperCase();
    const tenantRef = String(
      (req as any).scopedTenantId || (req as any).user?.tenantId || req.headers['x-tenant-id'] || ''
    ).trim();

    const tenant = mongoose.Types.ObjectId.isValid(tenantRef)
      ? await Tenant.findById(tenantRef)
      : tenantRef
      ? await Tenant.findOne({ slug: tenantRef.toLowerCase() })
      : null;

    if (!tenant) {
      return res.status(404).json({ error: 'Workspace tenant not found.' });
    }

    let isAdmin = jwtRole === 'SUPER_ADMIN' || jwtRole === 'TENANT_ADMIN';
    if (!isAdmin && userId && mongoose.Types.ObjectId.isValid(userId)) {
      const mem = await Membership.findOne({
        userId,
        tenantId: tenant._id,
        status: 'active',
        role: { $in: ['owner', 'super_admin', 'admin'] },
      })
        .select('role')
        .lean();
      if (mem) isAdmin = true;
    }
    if (!isAdmin) {
      return res.status(403).json({
        success: false,
        error: 'Only Workspace Owner or Admin can initiate plan upgrades or credit top-ups.',
      });
    }

    const user = await User.findById(userId).select('name email primaryMobile isActive').lean();
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: 'User account not active.' });
    }

    const { orderType, packId } = parse.data;
    let amountInr = 0;
    let resolvedPlanTier: SaasPlanTier = normalizeCanonicalPlanTier(tenant.planTier);
    let credits: number | undefined;
    let didCount: number | undefined;
    let orderNote = 'Tharo OS Platform Add-On';

    if (orderType === 'plan_upgrade') {
      if (!parse.data.planTier) {
        return res.status(400).json({ error: 'Target planTier is required for plan_upgrade.' });
      }
      resolvedPlanTier = normalizeCanonicalPlanTier(parse.data.planTier);
      const currentCanonical = normalizeCanonicalPlanTier(tenant.planTier);
      if (resolvedPlanTier === currentCanonical) {
        return res.status(400).json({
          error: `Workspace is already on the ${resolvedPlanTier.toUpperCase()} plan.`,
          code: 'ALREADY_ON_PLAN',
        });
      }
      amountInr = PLAN_PRICING_INR[resolvedPlanTier];
      orderNote = `Upgrade ${tenant.name} to ${resolvedPlanTier.toUpperCase()} Plan`;
    } else if (orderType === 'pipo_credit_pack') {
      const pack = PIPO_TOPUP_PACKS.find((p) => p.id === String(packId || ''));
      if (!pack) {
        return res.status(400).json({ error: 'Valid Pipo credit packId is required.' });
      }
      amountInr = pack.priceInr;
      credits = pack.credits;
      orderNote = `${pack.label} (+${pack.credits} Pipo AI Credits)`;
    } else if (orderType === 'calling_credit_pack') {
      const pack = CALLING_TOPUP_PACKS.find((p) => p.id === String(packId || ''));
      if (!pack) {
        return res.status(400).json({ error: 'Valid Calling credit packId is required.' });
      }
      amountInr = pack.priceInr;
      credits = pack.credits;
      orderNote = `${pack.label} (+${pack.credits} Calling Credits)`;
    } else if (orderType === 'india_did_activation') {
      didCount = Math.max(1, Math.min(20, Number(parse.data.didCount || 1)));
      const setupAlreadyPaid = Boolean((tenant as any).integrations?.telephony?.didSetupPaid);
      const unitInr = setupAlreadyPaid
        ? CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR
        : CALLING_CREDIT_COSTS.DID_MONTHLY_FEE_INR + CALLING_CREDIT_COSTS.DID_SETUP_FEE_INR;
      amountInr = unitInr * didCount;
      orderNote = `Activate ${didCount} India +91 Calling DID`;
    } else if (orderType === 'meta_wallet_recharge') {
      const amt = Math.round(Number(parse.data.amountInr || 0));
      if (!Number.isFinite(amt) || amt < 100 || amt > 500000) {
        return res.status(400).json({ error: 'Wallet recharge amount must be between ₹100 and ₹5,00,000.' });
      }
      amountInr = amt;
      orderNote = `WhatsApp & Messaging INR Wallet Recharge (₹${amt})`;
    }

    const baseAmountInr = amountInr;
    let appliedCoupon: ValidatedSaasCouponResult | null = null;
    const rawCoupon = normalizeCouponCode(parse.data.couponCode);
    if (rawCoupon) {
      appliedCoupon = await validateAndCalculateCoupon({
        code: rawCoupon,
        baseAmountInr,
        vertical: tenant.vertical,
        planTier: resolvedPlanTier,
        orderType,
        userId: String(user._id),
        userEmail: user.email,
      });
    }

    const netAmountInr = appliedCoupon ? appliedCoupon.finalAmountInr : baseAmountInr;
    const discountInr = appliedCoupon ? appliedCoupon.discountInr : 0;
    const orderId = generateCompactCashfreeOrderId(appliedCoupon?.isFreeCouponActivation ? 'tharo_f_' : 'tharo_a_');
    const cfg = getPlatformCashfreeConfig();
    const rawSafeReturn = resolveSafeReturnUrl(parse.data.returnUrl, cfg.appBase);
    const parsedRet = new URL(rawSafeReturn.endsWith('/pay/status') ? cfg.appBase : rawSafeReturn);
    parsedRet.searchParams.set('saasOrderId', orderId);
    const returnUrl = parsedRet.toString();

    if (appliedCoupon?.isFreeCouponActivation) {
      const compPaymentId = `COMP_PAY_${orderId}`;
      const compCfOrderId = `COMP_${orderId}`;
      const order = await claimAndCreateFreeCouponOrder(
        {
          couponId: appliedCoupon.couponId,
          code: appliedCoupon.code,
          userId: String(user._id),
          maxUsesPerUser: appliedCoupon.maxUsesPerUser,
        },
        () =>
          SaasCheckoutOrder.create({
            orderId,
            orderType,
            userId: user._id,
            targetTenantId: tenant._id,
            tenantId: tenant._id,
            workspaceName: tenant.name,
            vertical: tenant.vertical,
            planTier: resolvedPlanTier,
            packId,
            credits,
            didCount,
            phoneNumber: parse.data.phoneNumber,
            amountInr: 0,
            originalAmountInr: baseAmountInr,
            discountInr,
            couponId: new mongoose.Types.ObjectId(appliedCoupon!.couponId),
            couponCode: appliedCoupon!.code,
            couponCountedAt: new Date(),
            currency: 'INR',
            provider: 'coupon_comp',
            status: 'pending',
            cfOrderId: compCfOrderId,
            cfPaymentId: compPaymentId,
            checkoutUrl: returnUrl,
          })
      );

      try {
        await fulfillSaasCheckoutOrder({
          order,
          paymentId: compPaymentId,
          paymentStatus: 'COUPON_COMP',
          cfOrderId: compCfOrderId,
        });
        return res.status(201).json({
          success: true,
          freeActivation: true,
          orderId: order.orderId,
          orderType: order.orderType,
          amountInr: 0,
          originalAmountInr: baseAmountInr,
          discountInr,
          couponCode: appliedCoupon.code,
          currency: 'INR',
          planTier: resolvedPlanTier,
          packId,
          credits,
        });
      } catch (fulfillErr) {
        await SaasCheckoutOrder.updateOne({ _id: order._id }, { $set: { status: 'failed' } }).catch(() => {});
        await rollbackFreeCouponClaim(order.couponId);
        throw fulfillErr;
      }
    }

    const cfOrder = await createPlatformCashfreePgOrder({
      orderId,
      amountInr: netAmountInr,
      customerId: `usr_${String(user._id).slice(-12)}`,
      customerName: user.name,
      customerEmail: user.email,
      customerPhone: (user as any).primaryMobile,
      returnUrl,
      orderTags: {
        saasOrderId: orderId,
        orderType,
        targetTenantId: tenant._id.toString(),
        userId: String(user._id),
        ...(packId ? { packId } : {}),
        ...(orderType === 'plan_upgrade' ? { planTier: resolvedPlanTier } : {}),
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
      },
      orderNote: appliedCoupon ? `${orderNote} (${appliedCoupon.code})` : orderNote,
    });

    const order = await SaasCheckoutOrder.create({
      orderId,
      orderType,
      userId: user._id,
      targetTenantId: tenant._id,
      tenantId: tenant._id,
      workspaceName: tenant.name,
      vertical: tenant.vertical,
      planTier: resolvedPlanTier,
      packId,
      credits,
      didCount,
      phoneNumber: parse.data.phoneNumber,
      amountInr: netAmountInr,
      originalAmountInr: baseAmountInr,
      discountInr,
      ...(appliedCoupon
        ? {
            couponId: new mongoose.Types.ObjectId(appliedCoupon.couponId),
            couponCode: appliedCoupon.code,
          }
        : {}),
      currency: 'INR',
      provider: 'cashfree',
      status: 'pending',
      paymentSessionId: cfOrder.paymentSessionId,
      cfOrderId: cfOrder.cfOrderId,
      checkoutUrl: returnUrl,
    });

    return res.status(201).json({
      success: true,
      freeActivation: false,
      orderId: order.orderId,
      orderType: order.orderType,
      paymentSessionId: order.paymentSessionId,
      environment: cfOrder.environment,
      simulated: cfOrder.simulated,
      amountInr: netAmountInr,
      originalAmountInr: baseAmountInr,
      discountInr,
      couponCode: appliedCoupon?.code || null,
      currency: 'INR',
      planTier: resolvedPlanTier,
      packId,
      credits,
    });
  } catch (err: any) {
    return res
      .status(err?.statusCode || 500)
      .json({ error: err?.response?.data?.message || err.message || 'Add-on checkout failed.', code: err?.code });
  }
});

/**
 * POST /api/saas/checkout/:orderId/dev-complete
 * Strictly non-production helper ONLY when Cashfree keys are absent (local offline dev testing).
 */
router.post('/checkout/:orderId/dev-complete', requireAuth, async (req: Request, res: Response) => {
  const cfg = getPlatformCashfreeConfig();
  if (process.env.NODE_ENV === 'production' || cfg.configured) {
    return res.status(403).json({
      error: 'Simulated checkout completion is disabled when production or Cashfree credentials are active.',
      code: 'SIMULATION_DISABLED',
    });
  }

  try {
    const order = await SaasCheckoutOrder.findOne({
      orderId: String(req.params.orderId || '').trim(),
      userId: req.user!.userId,
    });
    if (!order) {
      return res.status(404).json({ error: 'Checkout order not found.' });
    }

    const result = await fulfillSaasCheckoutOrder({
      order,
      paymentId: `cf_dev_${order.orderId}`,
      paymentStatus: 'SUCCESS',
    });
    return res.status(200).json({ success: true, status: 'paid', fulfilled: true, ...result });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Dev checkout completion failed.' });
  }
});

/**
 * GET /api/saas/checkout/:orderId/status
 * Checks order status AND actively re-verifies with Cashfree GET /orders/{orderId} if still pending.
 */
router.get('/checkout/:orderId/status', requireAuth, async (req: Request, res: Response) => {
  try {
    const order = await SaasCheckoutOrder.findOne({
      orderId: String(req.params.orderId || '').trim(),
      userId: req.user!.userId,
    });

    if (!order) return res.status(404).json({ error: 'Checkout order not found.' });

    const cfg = getPlatformCashfreeConfig();
    if (order.provider !== 'coupon_comp' && cfg.configured && (!order.fulfilledAt || order.status === 'pending')) {
      try {
        const verification = await fetchAndVerifyPlatformCashfreeOrder(order.orderId, order.amountInr);
        if (verification?.paid) {
          await fulfillSaasCheckoutOrder({
            order,
            paymentId: verification.cfPaymentId || `cf_${order.orderId}`,
            paymentStatus: verification.paymentStatus,
            cfOrderId: verification.cfOrderId,
          });
        } else if (
          verification &&
          ['EXPIRED', 'TERMINATED', 'CANCELLED'].includes(verification.orderStatus)
        ) {
          await SaasCheckoutOrder.updateOne(
            { _id: order._id, status: 'pending' },
            { $set: { status: 'failed', paymentStatus: verification.orderStatus } }
          );
        }
      } catch (verifyErr: any) {
        console.warn('[SaaS Status Re-verify Warning]', verifyErr?.message || verifyErr);
      }
    }

    const refreshed = await SaasCheckoutOrder.findById(order._id)
      .populate('tenantId', 'name slug vertical subscriptionStatus billingStatus planTier wallet pipoCredits callingCredits')
      .lean();

    const tenant: any = refreshed?.tenantId;
    return res.status(200).json({
      orderId: refreshed?.orderId || order.orderId,
      orderType: refreshed?.orderType || 'new_workspace',
      provider: refreshed?.provider || order.provider || 'cashfree',
      status: refreshed?.status || order.status,
      fulfilled: Boolean(refreshed?.fulfilledAt),
      vertical: refreshed?.vertical || order.vertical,
      planTier: refreshed?.planTier || order.planTier,
      amountInr: refreshed?.amountInr ?? order.amountInr,
      originalAmountInr: refreshed?.originalAmountInr ?? order.originalAmountInr ?? (refreshed?.amountInr ?? order.amountInr),
      discountInr: Number(refreshed?.discountInr ?? order.discountInr ?? 0),
      couponCode: refreshed?.couponCode || order.couponCode || null,
      workspace: tenant
        ? {
            tenantId: String(tenant._id),
            name: tenant.name,
            slug: tenant.slug,
            vertical: tenant.vertical,
            planTier: tenant.planTier,
            subscriptionStatus: tenant.subscriptionStatus,
            hostUrl: resolveVerticalAppUrl(tenant.vertical, '/'),
          }
        : null,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/saas/webhooks/cashfree
 * Verified Cashfree SaaS Webhook -> atomically provisions new Tenant OR fulfills Plan Upgrade / Credits / Wallet Top-up.
 */
router.post('/webhooks/cashfree', async (req: Request, res: Response) => {
  const signature = String(req.headers['x-webhook-signature'] || '').trim();
  const timestamp = String(req.headers['x-webhook-timestamp'] || '').trim();
  const idempotencyKey = String(req.headers['x-idempotency-key'] || '').trim() || undefined;
  const rawBody = (req as any).rawBody;
  const cfg = getPlatformCashfreeConfig();
  const platformSecret = cfg.webhookSecret;

  if (!platformSecret || !Buffer.isBuffer(rawBody) || rawBody.length === 0) {
    return res.status(401).json({ error: 'Cashfree webhook verification unavailable.' });
  }

  const sigValid = verifyCashfreeWebhookSignature({
    rawBody,
    signature,
    timestamp,
    secret: platformSecret,
  });
  if (!sigValid) {
    return res.status(401).json({ error: 'Invalid Cashfree SaaS webhook signature.' });
  }

  const eventType = String(req.body?.type || '').toUpperCase();
  const orderId = String(req.body?.data?.order?.order_id || '').trim();
  const paymentObj = req.body?.data?.payment || {};
  const paymentStatus = String(paymentObj.payment_status || '').toUpperCase();
  const paymentId = String(paymentObj.cf_payment_id || `cf_${Date.now()}`).trim();

  if (!orderId) {
    return res.status(200).json({ received: true, ignored: 'missing_order_id' });
  }

  if (
    eventType === 'PAYMENT_FAILED_WEBHOOK' ||
    eventType === 'PAYMENT_USER_DROPPED_WEBHOOK'
  ) {
    await SaasCheckoutOrder.updateOne(
      { orderId, status: 'pending' },
      { $set: { status: 'failed', paymentStatus: eventType } }
    ).catch(() => {});
    return res.status(200).json({ received: true, eventType, recordedFailure: true });
  }

  if (eventType && eventType !== 'PAYMENT_SUCCESS_WEBHOOK') {
    return res.status(200).json({ received: true, ignored: eventType });
  }

  if (paymentStatus && paymentStatus !== 'SUCCESS') {
    return res.status(200).json({ received: true, ignored: `payment_status_${paymentStatus}` });
  }

  try {
    const order = await SaasCheckoutOrder.findOne({ orderId });
    if (!order) {
      return res.status(200).json({ received: true, ignored: 'order_not_found' });
    }

    // Amount check against authoritative server-stored order amount
    const payloadOrderAmount = req.body?.data?.order?.order_amount;
    if (
      payloadOrderAmount !== undefined &&
      Math.abs(Number(payloadOrderAmount) - Number(order.amountInr)) > 0.01
    ) {
      return res.status(400).json({ error: 'Webhook order_amount mismatch.' });
    }

    // Durable inbox audit (best-effort)
    const inboxDoc = await enqueueWebhookInbox({
      source: 'cashfree',
      tenantId: order.targetTenantId ? String(order.targetTenantId) : undefined,
      idempotencyKey: idempotencyKey || `saas:${orderId}:${paymentId}`,
      rawPayload: req.body,
      headers: { signature, timestamp, ...(idempotencyKey ? { idempotencyKey } : {}) },
    }).catch(() => null);

    // Authoritative Cashfree PG API GET /orders/{orderId} verification whenever credentials exist
    let authoritativePaymentId = paymentId;
    let authoritativeCfOrderId: string | undefined;
    if (cfg.configured) {
      const verification = await fetchAndVerifyPlatformCashfreeOrder(order.orderId, order.amountInr);
      if (!verification || !verification.paid) {
        return res.status(400).json({
          error: 'Cashfree order could not be confirmed PAID via server-to-server lookup.',
          orderStatus: verification?.orderStatus,
        });
      }
      authoritativePaymentId = verification.cfPaymentId || authoritativePaymentId;
      authoritativeCfOrderId = verification.cfOrderId;
    } else if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        error: 'Cashfree PG credentials missing in production for webhook verification.',
        code: 'SAAS_BILLING_UNCONFIGURED',
      });
    }

    const result = await fulfillSaasCheckoutOrder({
      order,
      paymentId: authoritativePaymentId,
      paymentStatus: 'SUCCESS',
      cfOrderId: authoritativeCfOrderId,
    });

    if (inboxDoc?._id) {
      await processWebhookInboxById(inboxDoc._id.toString(), async () => Promise.resolve()).catch(() => {});
    }

    return res.status(200).json({
      received: true,
      ...result,
    });
  } catch (err: any) {
    console.error('[SaaS Checkout Webhook Error]:', err?.message || err);
    return res.status(500).json({ error: err.message });
  }
});

export default router;
