import { Router, Request, Response } from 'express';
import axios from 'axios';
import crypto from 'node:crypto';
import { z } from 'zod';
import { requireAuth, invalidateAuthStatusCache } from '../auth/authMiddleware';
import User from '../auth/User';
import Tenant from '../tenant/Tenant';
import { upsertMembershipWithSafeUserSync } from '../auth/Membership';
import {
  CANONICAL_VERTICAL_KEYS,
  normalizeVerticalKey,
  resolveVerticalAppUrl,
} from '../tenant/verticalConfig';
import SaasCheckoutOrder, { SaasPlanTier } from './SaasCheckoutOrder';
import {
  PLAN_CATALOG,
  buildEntitlementsForPlanTier,
} from './planCatalog';
import {
  CASHFREE_PG_API_VERSION,
  verifyCashfreeWebhookSignature,
} from '../../connectors/payments/cashfreeConnector';
import { acquireLock, releaseLock } from '../resilience/redisClient';
import { ensureWeddingAgencyForCoreTenant } from '../../wedding/services/coreBridgeService';

const router = Router();

const PLAN_PRICING_INR: Record<SaasPlanTier, number> = {
  basic: PLAN_CATALOG.basic.priceMonthlyInr,
  pro: PLAN_CATALOG.pro.priceMonthlyInr,
  ultra: PLAN_CATALOG.ultra.priceMonthlyInr,
  custom: PLAN_CATALOG.custom.priceMonthlyInr,
  standard_pro: 2999,
  enterprise: 9999,
};

function resolveProvisioningEntitlements(planTier: SaasPlanTier) {
  if (planTier === 'standard_pro') {
    return {
      entitlements: {
        maxBranches: 3,
        maxWhatsAppNumbers: 2,
        maxAgentSeats: 5,
        maxRosterStaff: 45,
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
 * Public plan catalog for onboarding and upgrade modals.
 */
router.get('/plans', (_req: Request, res: Response) => {
  return res.status(200).json({
    plans: [PLAN_CATALOG.basic, PLAN_CATALOG.pro, PLAN_CATALOG.ultra, PLAN_CATALOG.custom],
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

const CheckoutSchema = z.object({
  workspaceName: z.string().trim().min(2).max(100),
  vertical: z.string().trim().min(2),
  planTier: z.enum(['basic', 'pro', 'ultra', 'custom', 'standard_pro', 'enterprise']).default('pro'),
});

/**
 * POST /api/saas/checkout
 * Journey A: Authenticated user picks brand-agnostic vertical + plan tier on tharo.tech
 * and receives a Cashfree PG checkout order to provision a paid Workspace.
 */
router.post('/checkout', requireAuth, async (req: Request, res: Response) => {
  const parse = CheckoutSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const user = await User.findById(req.user!.userId).select('name email primaryMobile isActive').lean();
    if (!user || user.isActive === false) {
      return res.status(401).json({ error: 'User account not active.' });
    }

    const vertical = normalizeVerticalKey(parse.data.vertical);
    if (!(CANONICAL_VERTICAL_KEYS as readonly string[]).includes(vertical)) {
      return res.status(400).json({ error: `Unsupported vertical "${parse.data.vertical}".` });
    }

    const planTier = parse.data.planTier;
    const amountInr = PLAN_PRICING_INR[planTier];
    const orderId = `tharo_saas_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

    const cfAppId = (process.env.CASHFREE_APP_ID || '').trim();
    const cfSecret = (process.env.CASHFREE_SECRET_KEY || '').trim();
    const isProdCf = process.env.CASHFREE_ENV === 'production';
    const pgBase = isProdCf ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
    const backendBase = (process.env.PUBLIC_BACKEND_URL || process.env.NEXT_PUBLIC_API_URL || 'https://api.tharo.tech').replace(/\/+$/, '');
    const appBase = (process.env.APP_BASE_URL || process.env.PUBLIC_APP_URL || 'https://app.tharo.tech').replace(/\/+$/, '');

    let paymentSessionId = `session_sim_${orderId}`;
    let checkoutUrl = `${appBase}/onboarding?orderId=${encodeURIComponent(orderId)}`;

    if (cfAppId && cfSecret) {
      const cleanPhone = String((user as any).primaryMobile || '9999999999').replace(/[^0-9]/g, '').slice(-10) || '9999999999';
      const cfRes = await axios.post(
        `${pgBase}/orders`,
        {
          order_id: orderId,
          order_amount: amountInr,
          order_currency: 'INR',
          customer_details: {
            customer_id: `usr_${String(user._id).slice(-12)}`,
            customer_name: user.name,
            customer_email: user.email,
            customer_phone: cleanPhone,
          },
          order_meta: {
            return_url: `${appBase}/onboarding?orderId=${encodeURIComponent(orderId)}`,
            notify_url: `${backendBase}/api/saas/webhooks/cashfree`,
          },
          order_tags: {
            saasOrderId: orderId,
            userId: String(user._id),
            vertical,
            planTier,
          },
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'x-api-version': CASHFREE_PG_API_VERSION,
            'x-client-id': cfAppId,
            'x-client-secret': cfSecret,
          },
          timeout: 12000,
        }
      );
      if (cfRes.data?.payment_session_id) {
        paymentSessionId = String(cfRes.data.payment_session_id);
      }
      if (cfRes.data?.payment_link) {
        checkoutUrl = String(cfRes.data.payment_link);
      }
    } else if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        error: 'Platform Cashfree billing credentials are not configured.',
        code: 'SAAS_BILLING_UNCONFIGURED',
      });
    }

    const order = await SaasCheckoutOrder.create({
      orderId,
      userId: user._id,
      workspaceName: parse.data.workspaceName,
      vertical,
      planTier,
      amountInr,
      currency: 'INR',
      provider: 'cashfree',
      status: 'pending',
      paymentSessionId,
      checkoutUrl,
    });

    return res.status(201).json({
      success: true,
      orderId: order.orderId,
      paymentSessionId: order.paymentSessionId,
      checkoutUrl: order.checkoutUrl,
      amountInr,
      currency: 'INR',
      planTier,
      vertical,
      redirectUrl: resolveVerticalAppUrl(vertical, '/'),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.response?.data?.message || err.message || 'Checkout failed.' });
  }
});

/**
 * GET /api/saas/checkout/:orderId/status
 * Lets frontend check whether the Cashfree webhook has finished provisioning the Workspace.
 */
router.get('/checkout/:orderId/status', requireAuth, async (req: Request, res: Response) => {
  try {
    const order = await SaasCheckoutOrder.findOne({
      orderId: String(req.params.orderId || '').trim(),
      userId: req.user!.userId,
    })
      .populate('tenantId', 'name slug vertical subscriptionStatus billingStatus planTier')
      .lean();

    if (!order) return res.status(404).json({ error: 'Checkout order not found.' });

    const tenant: any = order.tenantId;
    return res.status(200).json({
      orderId: order.orderId,
      status: order.status,
      vertical: order.vertical,
      planTier: order.planTier,
      amountInr: order.amountInr,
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
 * Verified Cashfree SaaS Webhook -> atomically creates active Tenant + `owner` Membership.
 */
router.post('/webhooks/cashfree', async (req: Request, res: Response) => {
  const signature = String(req.headers['x-webhook-signature'] || '').trim();
  const timestamp = String(req.headers['x-webhook-timestamp'] || '').trim();
  const rawBody = (req as any).rawBody;
  const platformSecret = (process.env.CASHFREE_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY || '').trim();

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
  const paymentId = String(req.body?.data?.payment?.cf_payment_id || `cf_${Date.now()}`).trim();
  if (!orderId) {
    return res.status(200).json({ received: true, ignored: 'missing_order_id' });
  }

  if (eventType && eventType !== 'PAYMENT_SUCCESS_WEBHOOK') {
    if (eventType === 'PAYMENT_FAILED_WEBHOOK') {
      await SaasCheckoutOrder.updateOne(
        { orderId, status: 'pending' },
        { $set: { status: 'failed' } }
      ).catch(() => {});
    }
    return res.status(200).json({ received: true, eventType });
  }

  const lockKey = `lock:saas_cf:${orderId}`;
  const lockToken = await acquireLock(lockKey, 30);
  if (!lockToken) {
    return res.status(200).json({ received: true, status: 'processing' });
  }

  try {
    const order = await SaasCheckoutOrder.findOne({ orderId });
    if (!order) {
      return res.status(200).json({ received: true, ignored: 'order_not_found' });
    }

    if (order.status === 'paid' && order.tenantId) {
      return res.status(200).json({
        received: true,
        idempotent: true,
        tenantId: String(order.tenantId),
        redirectUrl: resolveVerticalAppUrl(order.vertical, '/'),
      });
    }

    const claimed = await SaasCheckoutOrder.findOneAndUpdate(
      { _id: order._id, status: { $ne: 'paid' } },
      {
        $set: {
          status: 'paid',
          cfPaymentId: paymentId,
          paidAt: new Date(),
        },
      },
      { new: true }
    );
    if (!claimed) {
      const latest = await SaasCheckoutOrder.findById(order._id).lean();
      return res.status(200).json({
        received: true,
        idempotent: true,
        tenantId: latest?.tenantId ? String(latest.tenantId) : undefined,
      });
    }

    const { entitlements, pipoTierKey, monthlyPipoCredits } = resolveProvisioningEntitlements(
      claimed.planTier
    );
    const tenant: any = await Tenant.create({
      name: claimed.workspaceName,
      slug: slugifyWorkspace(claimed.workspaceName),
      vertical: claimed.vertical,
      planTier: claimed.planTier,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      subscriptionProvider: 'cashfree',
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
    await claimed.save();
    invalidateAuthStatusCache({ userId: String(claimed.userId), tenantId: String(tenant._id) });

    return res.status(200).json({
      received: true,
      provisioned: true,
      tenantId: String(tenant._id),
      vertical: tenant.vertical,
      redirectUrl: resolveVerticalAppUrl(tenant.vertical, '/'),
    });
  } catch (err: any) {
    console.error('[SaaS Checkout Webhook Error]:', err?.message || err);
    return res.status(500).json({ error: err.message });
  } finally {
    await releaseLock(lockKey, lockToken);
  }
});

export default router;
