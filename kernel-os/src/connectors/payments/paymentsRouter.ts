import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../../core/auth/authMiddleware';
import { enforceTenantScope, rejectViewerMutations } from '../../core/auth/enforceTenantScope';
import { paymentLinkLimiter } from '../../core/resilience/rateLimiter';
import Tenant, { invalidateTenantCache } from '../../core/tenant/Tenant';
import { encryptSecret, decryptSecret } from '../../core/security/secretCrypto';
import { enqueueWebhookInbox, processWebhookInboxById } from '../../core/webhook/webhookDurabilityService';
import { onPaymentConfirmed } from '../../core/billing/zeroGlueLoopService';
import DentalInvoice from '../../models/dental/DentalInvoice';
import {
  createRazorpayPaymentLink,
  createRazorpayOrder,
  verifyRazorpayPaymentSignature,
  verifyRazorpaySignature,
  processRazorpayWebhook
} from './razorpayConnector';
import {
  createStripePaymentLink,
  verifyStripeSignature,
  processStripeWebhook
} from './stripeConnector';
import { generateUPIPaymentLink } from './upiConnector';
import {
  getEligiblePaymentMethods,
  createCashfreeOrder,
  createCashfreePaymentLink,
  verifyCashfreeOrderStatus,
  verifyCashfreeWebhookSignature,
  processCashfreeWebhook,
} from './cashfreeConnector';

const router = Router();
const UPI_VPA_REGEX = /^[\w.-]{2,256}@[a-zA-Z]{2,64}$/;

/**
 * GET /api/payments/gateways
 * Returns the status of configured payment gateways for the active tenant
 */
router.get('/gateways', requireAuth, enforceTenantScope, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const tenant = tenantId ? await Tenant.findById(tenantId).lean() : null;

    const cfConfig = tenant?.paymentGateways?.cashfree;
    const rzpConfig = tenant?.paymentGateways?.razorpay;
    const stripeConfig = tenant?.paymentGateways?.stripe;
    const upiConfig = tenant?.paymentGateways?.upiDirect;

    const cfConfigured = Boolean(cfConfig?.appId || process.env.CASHFREE_APP_ID);
    const cfEnabled = typeof cfConfig?.enabled === 'boolean' ? cfConfig.enabled : cfConfigured;
    const cfAppId = cfConfig?.appId || '';

    const rzpConfigured = Boolean(
      rzpConfig?.keyId || process.env.RAZORPAY_KEY_ID
    );
    const rzpEnabled =
      typeof rzpConfig?.enabled === 'boolean' ? rzpConfig.enabled : rzpConfigured;

    const stripeConfigured = Boolean(
      stripeConfig?.secretKey || process.env.STRIPE_SECRET_KEY
    );
    const stripeEnabled =
      typeof stripeConfig?.enabled === 'boolean' ? stripeConfig.enabled : stripeConfigured;

    const upiConfigured = Boolean(upiConfig?.vpa);
    const upiEnabled =
      typeof upiConfig?.enabled === 'boolean' ? upiConfig.enabled : true;

    return res.json({
      success: true,
      gateways: {
        cashfree: {
          enabled: cfEnabled,
          configured: cfConfigured,
          displayName: 'Cashfree Payments (India Primary · v6 2026-01-01)',
          supportedCurrencies: ['INR'],
          environment: cfConfig?.environment || (process.env.CASHFREE_ENV === 'production' ? 'production' : 'sandbox'),
          appId: cfAppId,
          appIdMasked: cfAppId
            ? `${cfAppId.slice(0, 8)}••••`
            : process.env.CASHFREE_APP_ID
            ? 'Configured (Env)'
            : '',
          hasSecretKey: Boolean(cfConfig?.secretKey || process.env.CASHFREE_SECRET_KEY),
          hasWebhookSecret: Boolean(cfConfig?.webhookSecret || process.env.CASHFREE_WEBHOOK_SECRET || cfConfig?.secretKey || process.env.CASHFREE_SECRET_KEY),
          whatsappPayConfigName: cfConfig?.whatsappPayConfigName || ''
        },
        razorpay: {
          enabled: rzpEnabled,
          configured: rzpConfigured,
          displayName: 'Razorpay (UPI, GPay, PhonePe, Cards)',
          supportedCurrencies: ['INR'],
          keyId: rzpConfig?.keyId || '',
          keyIdMasked: rzpConfig?.keyId
            ? `${rzpConfig.keyId.slice(0, 10)}••••`
            : process.env.RAZORPAY_KEY_ID
            ? 'Configured (Env)'
            : '',
          hasSecretKey: Boolean(rzpConfig?.keySecret || process.env.RAZORPAY_KEY_SECRET),
          hasKeySecret: Boolean(rzpConfig?.keySecret || process.env.RAZORPAY_KEY_SECRET),
          hasWebhookSecret: Boolean(rzpConfig?.webhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET)
        },
        stripe: {
          enabled: stripeEnabled,
          configured: stripeConfigured,
          displayName: 'Stripe (Global Credit/Debit Cards, Apple Pay)',
          supportedCurrencies: ['USD', 'INR', 'EUR', 'GBP', 'AED', 'SGD'],
          publishableKey: stripeConfig?.publishableKey || '',
          publishableKeyMasked: stripeConfig?.publishableKey
            ? `${stripeConfig.publishableKey.slice(0, 8)}••••`
            : process.env.STRIPE_PUBLISHABLE_KEY
            ? 'Configured (Env)'
            : '',
          hasSecretKey: Boolean(stripeConfig?.secretKey || process.env.STRIPE_SECRET_KEY),
          hasWebhookSecret: Boolean(stripeConfig?.webhookSecret || process.env.STRIPE_WEBHOOK_SECRET)
        },
        upiDirect: {
          enabled: upiEnabled,
          configured: upiConfigured,
          displayName: 'Direct NPCI UPI (Zero Transaction Fee)',
          supportedCurrencies: ['INR'],
          vpa: upiConfig?.vpa || '',
          payeeName: upiConfig?.payeeName || tenant?.name || ''
        }
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/payments/gateways/config
 * Saves merchant API credentials for Razorpay, Stripe, or Direct UPI
 */
router.put(
  '/gateways/config',
  requireAuth,
  enforceTenantScope,
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = req.user!.tenantId;
      if (!tenantId) {
        return res.status(400).json({ error: 'Tenant context required.' });
      }

      const { gateway, config } = req.body;
      if (!gateway || !config || typeof config !== 'object') {
        return res.status(400).json({ error: 'gateway and config are required.' });
      }
      if (!['cashfree', 'razorpay', 'stripe', 'upiDirect'].includes(String(gateway))) {
        return res.status(400).json({ error: `Unsupported gateway "${gateway}".` });
      }

      const tenant = await Tenant.findById(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

      if (!tenant.paymentGateways) {
        tenant.paymentGateways = {};
      }

      let syncedUpiVpa: string | undefined;
      let syncedUpiPayeeName: string | undefined;

      if (gateway === 'cashfree') {
        const prev = tenant.paymentGateways.cashfree || { enabled: false };
        const incomingSecret = typeof config.secretKey === 'string' ? config.secretKey.trim() : '';
        const incomingWebhookSecret = typeof config.webhookSecret === 'string' ? config.webhookSecret.trim() : '';
        const nextSecretKey =
          incomingSecret && !incomingSecret.startsWith('••')
            ? encryptSecret(incomingSecret)
            : prev.secretKey;
        const nextWebhookSecret =
          incomingWebhookSecret && !incomingWebhookSecret.startsWith('••')
            ? encryptSecret(incomingWebhookSecret)
            : prev.webhookSecret;

        tenant.paymentGateways.cashfree = {
          enabled: config.enabled !== false,
          environment: config.environment === 'production' ? 'production' : 'sandbox',
          appId: config.appId !== undefined ? String(config.appId).trim() : prev.appId,
          secretKey: nextSecretKey,
          webhookSecret: nextWebhookSecret,
          whatsappPayConfigName:
            config.whatsappPayConfigName !== undefined
              ? String(config.whatsappPayConfigName).trim()
              : prev.whatsappPayConfigName,
        };
      } else if (gateway === 'razorpay') {
        const prev = tenant.paymentGateways.razorpay || { enabled: false };
        const incomingKeySecret = typeof config.keySecret === 'string' ? config.keySecret.trim() : '';
        const incomingWebhookSecret = typeof config.webhookSecret === 'string' ? config.webhookSecret.trim() : '';
        const nextKeySecret =
          incomingKeySecret && !incomingKeySecret.startsWith('••')
            ? encryptSecret(incomingKeySecret)
            : prev.keySecret;
        const nextWebhookSecret =
          incomingWebhookSecret && !incomingWebhookSecret.startsWith('••')
            ? encryptSecret(incomingWebhookSecret)
            : prev.webhookSecret;

        tenant.paymentGateways.razorpay = {
          enabled: config.enabled !== false,
          keyId: config.keyId !== undefined ? String(config.keyId).trim() : prev.keyId,
          keySecret: nextKeySecret,
          webhookSecret: nextWebhookSecret
        };
      } else if (gateway === 'stripe') {
        const prev = tenant.paymentGateways.stripe || { enabled: false };
        const incomingSecretKey = typeof config.secretKey === 'string' ? config.secretKey.trim() : '';
        const incomingWebhookSecret = typeof config.webhookSecret === 'string' ? config.webhookSecret.trim() : '';
        const nextSecretKey =
          incomingSecretKey && !incomingSecretKey.startsWith('••')
            ? encryptSecret(incomingSecretKey)
            : prev.secretKey;
        const nextWebhookSecret =
          incomingWebhookSecret && !incomingWebhookSecret.startsWith('••')
            ? encryptSecret(incomingWebhookSecret)
            : prev.webhookSecret;

        tenant.paymentGateways.stripe = {
          enabled: config.enabled !== false,
          publishableKey:
            config.publishableKey !== undefined ? String(config.publishableKey).trim() : prev.publishableKey,
          secretKey: nextSecretKey,
          webhookSecret: nextWebhookSecret
        };
      } else if (gateway === 'upiDirect') {
        const prev = tenant.paymentGateways.upiDirect || { enabled: true };
        const nextEnabled = config.enabled !== false;
        const nextVpa = config.vpa !== undefined ? String(config.vpa).trim() : prev.vpa || '';
        const nextPayeeName =
          config.payeeName !== undefined ? String(config.payeeName).trim() : prev.payeeName;

        if (nextEnabled && (!nextVpa || !UPI_VPA_REGEX.test(nextVpa))) {
          return res.status(400).json({
            error: 'Invalid UPI VPA format. Expected format like merchant@icici or clinic.name@okaxis.'
          });
        }

        tenant.paymentGateways.upiDirect = {
          enabled: nextEnabled,
          vpa: nextVpa,
          payeeName: nextPayeeName
        };
        syncedUpiVpa = nextVpa;
        syncedUpiPayeeName = nextPayeeName;
      }

      await tenant.save();
      await invalidateTenantCache(tenant).catch(() => {});

      // Non-destructively sync UPI VPA/payee to existing SalonSettings if present for this tenant
      if (gateway === 'upiDirect') {
        try {
          const { default: SalonSettings } = await import('../../models/salon/SalonSettings');
          const tenantIdStr = tenant._id.toString();
          const targetIds = tenant.slug === 'tharo-demo' ? [tenantIdStr, 'tharo-demo'] : [tenantIdStr];
          const salonPatch: Record<string, any> = {};
          if (syncedUpiVpa !== undefined) salonPatch.upiVpa = syncedUpiVpa;
          if (syncedUpiPayeeName !== undefined && syncedUpiPayeeName.trim()) {
            salonPatch.payeeName = syncedUpiPayeeName.trim();
          }
          if (Object.keys(salonPatch).length > 0) {
            const mainRes = await SalonSettings.updateMany(
              { tenantId: { $in: targetIds }, branchId: 'main' },
              { $set: salonPatch }
            );
            if (!mainRes.matchedCount) {
              await SalonSettings.updateMany(
                { tenantId: { $in: targetIds } },
                { $set: salonPatch }
              );
            }
          }
        } catch (syncErr: any) {
          console.warn('[Payments Config] Non-fatal SalonSettings UPI sync warning:', syncErr?.message);
        }
      }

      return res.json({
        success: true,
        message: `${String(gateway).toUpperCase()} configuration saved successfully.`
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);

/**
 * POST /api/payments/razorpay/create-link
 * Generates dynamic payment link via Razorpay
 */
router.post('/razorpay/create-link', requireAuth, enforceTenantScope, rejectViewerMutations, paymentLinkLimiter, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context required.' });
    }

    const {
      amount,
      description,
      customerId,
      customerName,
      customerPhone,
      customerEmail,
      referenceId,
      expireInHours,
      notifyViaWhatsApp
    } = req.body;

    if (!amount || !description) {
      return res.status(400).json({ error: 'amount and description are required.' });
    }

    const result = await createRazorpayPaymentLink({
      tenantId,
      customerId,
      amount: Number(amount),
      description,
      customerName,
      customerPhone,
      customerEmail,
      referenceId,
      expireInHours: expireInHours ? Number(expireInHours) : 48,
      notifyViaWhatsApp: notifyViaWhatsApp !== false
    });

    return res.status(201).json({
      success: true,
      paymentLink: result
    });
  } catch (err: any) {
    console.error('[Razorpay Create Link Error]:', err.response?.data || err.message);
    return res.status(500).json({ error: err.response?.data?.error?.description || err.message });
  }
});

/**
 * POST /api/payments/razorpay/create-order
 * Generates official Razorpay Order for in-app Checkout JS popup
 */
router.post('/razorpay/create-order', requireAuth, enforceTenantScope, rejectViewerMutations, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context required.' });
    }

    const { amount, currency, receipt, notes } = req.body;
    if (!amount) {
      return res.status(400).json({ error: 'amount is required.' });
    }

    const result = await createRazorpayOrder({
      tenantId,
      amount: Number(amount),
      currency: currency || 'INR',
      receipt,
      notes: notes || {}
    });

    return res.status(201).json({
      success: true,
      order: result
    });
  } catch (err: any) {
    console.error('[Razorpay Create Order Error]:', err.response?.data || err.message);
    return res.status(500).json({ error: err.response?.data?.error?.description || err.message });
  }
});

/**
 * POST /api/payments/razorpay/verify-payment
 * Verifies frontend Razorpay Checkout JS modal response
 */
router.post('/razorpay/verify-payment', requireAuth, enforceTenantScope, rejectViewerMutations, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const { orderId, paymentId, signature } = req.body;

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ error: 'orderId, paymentId, and signature are required.' });
    }

    const tenant = tenantId ? await Tenant.findById(tenantId) : null;
    const secret =
      decryptSecret(tenant?.paymentGateways?.razorpay?.keySecret) || process.env.RAZORPAY_KEY_SECRET;

    if (!secret) {
      return res.status(400).json({ error: 'Razorpay secret key not configured.' });
    }

    const isValid = verifyRazorpayPaymentSignature({
      orderId,
      paymentId,
      signature,
      secret
    });

    return res.json({
      success: isValid,
      verified: isValid
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/payments/razorpay/webhook
 * Ingests and verifies Razorpay webhook notifications
 */
router.post('/razorpay/webhook', async (req: Request, res: Response) => {
  try {
    const signature = String(req.headers['x-razorpay-signature'] || '').trim();
    if (!signature) {
      console.warn('[Razorpay Webhook] Missing x-razorpay-signature header.');
      return res.status(401).json({ error: 'Missing webhook signature.' });
    }

    const payload = req.body?.payload;
    const paymentLinkEntity = payload?.payment_link?.entity;
    const paymentEntity = payload?.payment?.entity;
    const notes = paymentLinkEntity?.notes || paymentEntity?.notes || {};

    const queryTenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
    const notesTenantId = typeof notes.tenantId === 'string' ? notes.tenantId.trim() : '';
    if (queryTenantId && notesTenantId && queryTenantId !== notesTenantId) {
      return res.status(401).json({ error: 'Tenant webhook context mismatch.' });
    }
    let tenantId: string | undefined = queryTenantId || notesTenantId || undefined;

    if (!tenantId) {
      const refCandidates = [
        paymentLinkEntity?.reference_id,
        paymentEntity?.notes?.referenceId,
        paymentEntity?.notes?.reference_id,
        paymentLinkEntity?.notes?.referenceId,
        paymentLinkEntity?.notes?.reference_id,
        payload?.order?.entity?.receipt,
        req.body?.reference_id,
        paymentEntity?.description
      ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

      for (const cand of refCandidates) {
        const match = cand.match(/dental_(?:inst|inv)_([a-fA-F0-9]{24})/);
        if (match) {
          const invoice = await DentalInvoice.findById(match[1]).select('tenantId').lean();
          if (invoice?.tenantId) {
            tenantId = String(invoice.tenantId);
            break;
          }
        }
      }
    }

    let tenantWebhookSecret = '';
    if (tenantId) {
      if (!mongoose.Types.ObjectId.isValid(tenantId)) {
        return res.status(401).json({ error: 'Invalid tenant webhook context.' });
      }
      const tenant = await Tenant.findById(tenantId)
        .select('paymentGateways.razorpay.webhookSecret')
        .lean();
      if (!tenant) {
        return res.status(401).json({ error: 'Unknown tenant webhook context.' });
      }
      tenantWebhookSecret = decryptSecret(tenant?.paymentGateways?.razorpay?.webhookSecret);
      if (queryTenantId && !tenantWebhookSecret) {
        return res.status(401).json({ error: 'Razorpay webhook secret not configured for tenant.' });
      }
    }

    const secret = tenantWebhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET || '';
    if (!secret) {
      console.warn('[Razorpay Webhook] Webhook secret is not configured; rejecting request.');
      return res.status(401).json({ error: 'Webhook secret not configured.' });
    }

    const rawBody = (req as any).rawBody;
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      return res.status(400).json({ error: 'Raw webhook payload missing.' });
    }
    const isValid = verifyRazorpaySignature(rawBody, signature, secret);
    if (!isValid) {
      console.warn('[Razorpay Webhook] Invalid signature detected.');
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const result: any = await processRazorpayWebhook(req.body, {
      verifiedTenantId: tenantId
    });
    if (result && !result.ignored) {
      const linkEntity = req.body?.payload?.payment_link?.entity;
      const payEntity = req.body?.payload?.payment?.entity;
      const notes = linkEntity?.notes || payEntity?.notes || {};
      const amountInr = Number(result.amount || (linkEntity?.amount_paid || payEntity?.amount || 0) / 100);
      const tId = String(tenantId || notes.tenantId || result.tenantId || '').trim();
      if (tId && amountInr > 0) {
        void onPaymentConfirmed({
          tenantId: tId,
          customerId: notes.customerId ? String(notes.customerId) : undefined,
          amountInr,
          paymentRef: String(payEntity?.id || linkEntity?.id || `rzp_${Date.now()}`),
          provider: 'razorpay',
          bookingId: notes.bookingId ? String(notes.bookingId) : undefined,
          invoiceId: notes.invoiceId ? String(notes.invoiceId) : undefined,
          skipWhatsAppReceipt: true,
        }).catch(() => {});
      }
    }
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[Razorpay Webhook Error]:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/payments/stripe/create-link
 * Generates dynamic checkout session via Stripe
 */
router.post('/stripe/create-link', requireAuth, enforceTenantScope, rejectViewerMutations, paymentLinkLimiter, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context required.' });
    }

    const {
      amount,
      currency,
      title,
      customerId,
      customerName,
      customerEmail,
      customerPhone,
      notifyViaWhatsApp
    } = req.body;

    if (!amount || !title) {
      return res.status(400).json({ error: 'amount and title are required.' });
    }

    const result = await createStripePaymentLink({
      tenantId,
      customerId,
      amount: Number(amount),
      currency: currency || 'usd',
      title,
      customerName,
      customerEmail,
      customerPhone,
      notifyViaWhatsApp: notifyViaWhatsApp !== false
    });

    return res.status(201).json({
      success: true,
      checkoutSession: result
    });
  } catch (err: any) {
    console.error('[Stripe Create Link Error]:', err.response?.data || err.message);
    return res.status(500).json({ error: err.response?.data?.error?.message || err.message });
  }
});

/**
 * POST /api/payments/stripe/webhook
 * Ingests and verifies Stripe webhook notifications
 */
router.post('/stripe/webhook', async (req: Request, res: Response) => {
  try {
    const signature = String(req.headers['stripe-signature'] || '').trim();
    if (!signature) {
      console.warn('[Stripe Webhook] Missing stripe-signature header.');
      return res.status(401).json({ error: 'Missing webhook signature.' });
    }

    const session = req.body?.data?.object;
    const metadata = session?.metadata || {};
    const queryTenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
    const metaTenantId = typeof metadata.tenantId === 'string' ? metadata.tenantId.trim() : '';
    if (queryTenantId && metaTenantId && queryTenantId !== metaTenantId) {
      return res.status(401).json({ error: 'Tenant webhook context mismatch.' });
    }
    const tenantId: string | undefined = queryTenantId || metaTenantId || undefined;

    let tenantWebhookSecret = '';
    if (tenantId) {
      if (!mongoose.Types.ObjectId.isValid(tenantId)) {
        return res.status(401).json({ error: 'Invalid tenant webhook context.' });
      }
      const tenant = await Tenant.findById(tenantId)
        .select('paymentGateways.stripe.webhookSecret')
        .lean();
      if (!tenant) {
        return res.status(401).json({ error: 'Unknown tenant webhook context.' });
      }
      tenantWebhookSecret = decryptSecret(tenant?.paymentGateways?.stripe?.webhookSecret);
      if (queryTenantId && !tenantWebhookSecret) {
        return res.status(401).json({ error: 'Stripe webhook secret not configured for tenant.' });
      }
    }

    const secret = tenantWebhookSecret || process.env.STRIPE_WEBHOOK_SECRET || '';
    if (!secret) {
      console.warn('[Stripe Webhook] Webhook secret is not configured; rejecting request.');
      return res.status(401).json({ error: 'Webhook secret not configured.' });
    }

    const rawBody = (req as any).rawBody;
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      return res.status(400).json({ error: 'Raw webhook payload missing.' });
    }
    const isValid = verifyStripeSignature(rawBody, signature, secret);
    if (!isValid) {
      console.warn('[Stripe Webhook] Invalid signature detected.');
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    const result: any = await processStripeWebhook(req.body, {
      verifiedTenantId: tenantId
    });
    if (result && !result.ignored) {
      const sessionObj = req.body?.data?.object;
      const md = sessionObj?.metadata || {};
      const amountInr = Number(result.amount || (sessionObj?.amount_total || sessionObj?.amount || 0) / 100);
      const tId = String(tenantId || md.tenantId || result.tenantId || '').trim();
      if (tId && amountInr > 0) {
        void onPaymentConfirmed({
          tenantId: tId,
          customerId: md.customerId ? String(md.customerId) : undefined,
          amountInr,
          paymentRef: String(sessionObj?.id || `str_${Date.now()}`),
          provider: 'stripe',
          bookingId: md.bookingId ? String(md.bookingId) : undefined,
          invoiceId: md.invoiceId ? String(md.invoiceId) : undefined,
          currency: String(sessionObj?.currency || 'INR').toUpperCase(),
          skipWhatsAppReceipt: true,
        }).catch(() => {});
      }
    }
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[Stripe Webhook Error]:', err.message);
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/payments/upi/create-qr
 * Generates dynamic zero-commission NPCI UPI Intent & QR Code
 */
router.post('/upi/create-qr', requireAuth, enforceTenantScope, rejectViewerMutations, async (req: Request, res: Response) => {
  try {
    const { merchantVpa, merchantName, amount, transactionRef, note } = req.body;

    if (!merchantVpa || !merchantName || !amount) {
      return res.status(400).json({ error: 'merchantVpa, merchantName, and amount are required.' });
    }

    const result = generateUPIPaymentLink({
      merchantVpa,
      merchantName,
      amount: Number(amount),
      transactionRef: transactionRef || `upi_${Date.now()}`,
      note: note || 'Service Payment'
    });

    return res.json({
      success: true,
      upi: result
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ═════════════════════════════════════════════════════════════════════════════
// CASHFREE PAYMENTS v6 (2026-01-01) ROUTES & WEBHOOKS
// ═════════════════════════════════════════════════════════════════════════════

/**
 * POST /api/payments/cashfree/eligible-methods
 * Step 0 pre-flight check for activated payment modes on merchant account
 */
router.post('/cashfree/eligible-methods', requireAuth, enforceTenantScope, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const result = await getEligiblePaymentMethods({
      tenantId,
      amount: req.body?.amount ? Number(req.body.amount) : 100,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err.response?.status || 400).json({
      error: err.response?.data?.message || err.message,
    });
  }
});

/**
 * POST /api/payments/cashfree/create-order
 * Creates a Cashfree PG Order and returns payment_session_id for Cashfree.js v3 checkout
 */
router.post('/cashfree/create-order', requireAuth, enforceTenantScope, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), paymentLinkLimiter, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const {
      amount,
      currency,
      description,
      customerId,
      customerName,
      customerPhone,
      customerEmail,
      referenceId,
      invoiceId,
      bookingId,
      bookingType,
      returnUrl,
    } = req.body || {};

    if (!amount && !invoiceId) return res.status(400).json({ error: 'amount or invoiceId is required.' });

    const order = await createCashfreeOrder({
      tenantId,
      customerId,
      amount: amount ? Number(amount) : 0,
      currency: currency || 'INR',
      description,
      customerName,
      customerPhone,
      customerEmail,
      referenceId,
      invoiceId,
      bookingId,
      bookingType,
      returnUrl,
    });

    return res.status(201).json({ success: true, order });
  } catch (err: any) {
    return res.status(err.response?.status || 500).json({
      error: err.response?.data?.message || err.message,
    });
  }
});

/**
 * POST /api/payments/cashfree/create-link
 * Creates a Cashfree Hosted Payment Link (+ optional WhatsApp Pay interactive dispatch)
 */
router.post('/cashfree/create-link', requireAuth, enforceTenantScope, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), paymentLinkLimiter, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const {
      amount,
      description,
      customerId,
      customerName,
      customerPhone,
      customerEmail,
      referenceId,
      invoiceId,
      bookingId,
      bookingType,
      expireInHours,
      notifyViaWhatsApp,
      useWhatsAppPay,
    } = req.body || {};

    if ((!amount && !invoiceId) || !description) {
      return res.status(400).json({ error: 'amount (or invoiceId) and description are required.' });
    }

    const paymentLink = await createCashfreePaymentLink({
      tenantId,
      customerId,
      amount: amount ? Number(amount) : 0,
      description,
      customerName,
      customerPhone,
      customerEmail,
      referenceId,
      invoiceId,
      bookingId,
      bookingType,
      expireInHours: expireInHours ? Number(expireInHours) : 48,
      notifyViaWhatsApp: notifyViaWhatsApp !== false,
      useWhatsAppPay: Boolean(useWhatsAppPay),
    });

    return res.status(201).json({ success: true, paymentLink });
  } catch (err: any) {
    return res.status(err.response?.status || 500).json({
      error: err.response?.data?.message || err.message,
    });
  }
});

/**
 * GET /api/payments/cashfree/verify/:orderId
 * Authoritative server-side order verification + invoice/booking reconciliation
 */
router.get('/cashfree/verify/:orderId', requireAuth, enforceTenantScope, requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'AGENT'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const result = await verifyCashfreeOrderStatus({
      tenantId,
      orderId: req.params.orderId,
      reconcileIfPaid: req.query.reconcile !== 'false',
    });

    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err.response?.status || 500).json({
      error: err.response?.data?.message || err.message,
    });
  }
});

/**
 * POST /api/payments/cashfree/webhook
 * Raw-body HMAC-SHA256 verification (x-webhook-timestamp + rawBody) & async reconciliation
 */
router.post('/cashfree/webhook', async (req: Request, res: Response) => {
  try {
    const signature = String(req.headers['x-webhook-signature'] || '').trim();
    const timestamp = String(req.headers['x-webhook-timestamp'] || '').trim();
    const idempotencyKey = String(req.headers['x-idempotency-key'] || '').trim() || undefined;

    if (!signature || !timestamp) {
      return res.status(401).json({ error: 'Missing x-webhook-signature or x-webhook-timestamp.' });
    }

    const data = req.body?.data || {};
    const queryTenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId.trim() : '';
    const tagTenantRaw = data.order?.order_tags?.tenantId || data.link_notes?.tenantId;
    const tagTenantId = tagTenantRaw ? String(tagTenantRaw).trim() : '';
    if (queryTenantId && tagTenantId && queryTenantId !== tagTenantId) {
      return res.status(401).json({ error: 'Tenant webhook context mismatch.' });
    }
    const candidateTenantId: string | undefined = queryTenantId || tagTenantId || undefined;

    let tenantSecret = '';
    if (candidateTenantId) {
      if (!mongoose.Types.ObjectId.isValid(candidateTenantId)) {
        return res.status(401).json({ error: 'Invalid tenant webhook context.' });
      }
      const tenant = await Tenant.findById(candidateTenantId)
        .select('paymentGateways.cashfree.webhookSecret paymentGateways.cashfree.secretKey')
        .lean();
      if (!tenant) {
        return res.status(401).json({ error: 'Unknown tenant webhook context.' });
      }
      tenantSecret =
        decryptSecret(tenant?.paymentGateways?.cashfree?.webhookSecret) ||
        decryptSecret(tenant?.paymentGateways?.cashfree?.secretKey);
      if (queryTenantId && !tenantSecret) {
        return res.status(401).json({ error: 'Cashfree webhook secret not configured for tenant.' });
      }
      if (!tenantSecret && !(process.env.CASHFREE_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY)) {
        return res.status(401).json({ error: 'Cashfree webhook secret not configured for tenant.' });
      }
    }

    const secret = tenantSecret || process.env.CASHFREE_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY || '';
    if (!secret) {
      return res.status(401).json({ error: 'Cashfree webhook secret not configured.' });
    }

    const rawBody = (req as any).rawBody;
    if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) {
      return res.status(400).json({ error: 'Raw webhook payload missing.' });
    }
    const isValid = verifyCashfreeWebhookSignature({
      rawBody,
      signature,
      timestamp,
      secret,
    });

    if (!isValid) {
      return res.status(401).json({ error: 'Invalid Cashfree webhook signature.' });
    }

    // Write-ahead durability BEFORE acknowledging Cashfree with 200 OK
    let cfInboxDoc: any = null;
    try {
      cfInboxDoc = await enqueueWebhookInbox({
        source: 'cashfree',
        tenantId: candidateTenantId,
        idempotencyKey,
        rawPayload: req.body,
        headers: {
          signature,
          timestamp,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      });
    } catch (inboxErr: any) {
      console.warn('[Cashfree Webhook] Inbox write-ahead warning:', inboxErr?.message || inboxErr);
    }

    // Acknowledge immediately per Cashfree webhook contract, then process asynchronously
    res.status(200).send('OK');
    const runCashfreeProcessing = async (payloadBody: any) => {
      const result: any = await processCashfreeWebhook(payloadBody, {
        verifiedTenantId: candidateTenantId,
        idempotencyKey,
      });
      if (!result || result.ignored || result.success === false) return;
      const bodyData = payloadBody?.data || {};
      const tags = bodyData?.link_notes || bodyData?.order?.order_tags || {};
      const tId = String(candidateTenantId || tags?.tenantId || '').trim();
      const amountInr = Number(
        result.amount || bodyData?.link_amount_paid || bodyData?.payment?.payment_amount || 0
      );
      if (tId && amountInr > 0) {
        void onPaymentConfirmed({
          tenantId: tId,
          customerId: tags?.customerId ? String(tags.customerId) : undefined,
          amountInr,
          paymentRef: String(
            result.paymentId || bodyData?.payment?.cf_payment_id || bodyData?.order?.order_id || `cf_${Date.now()}`
          ),
          provider: 'cashfree',
          bookingId: result.confirmedBookingId
            ? String(result.confirmedBookingId)
            : tags?.bookingId
            ? String(tags.bookingId)
            : undefined,
          skipWhatsAppReceipt: Boolean(result.pdfUrl),
        }).catch(() => {});
      }
    };

    if (cfInboxDoc?._id) {
      void processWebhookInboxById(cfInboxDoc._id.toString(), async (doc) => {
        await runCashfreeProcessing(doc.rawPayload);
      }).catch((err: any) => {
        console.error('[Cashfree Webhook Async Error]:', err.message);
      });
    } else {
      void runCashfreeProcessing(req.body).catch((err: any) => {
        console.error('[Cashfree Webhook Async Error]:', err.message);
      });
    }
  } catch (err: any) {
    console.error('[Cashfree Webhook Error]:', err.message);
    if (!res.headersSent) {
      return res.status(500).json({ error: err.message });
    }
  }
});

export default router;
