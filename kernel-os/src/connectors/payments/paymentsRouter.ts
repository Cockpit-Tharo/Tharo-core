import { Router, Request, Response } from 'express';
import { requireAuth } from '../../core/auth/authMiddleware';
import Tenant from '../../core/tenant/Tenant';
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

const router = Router();

/**
 * GET /api/payments/gateways
 * Returns the status of configured payment gateways for the active tenant
 */
router.get('/gateways', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const tenant = tenantId ? await Tenant.findById(tenantId) : null;

    const hasRazorpay = Boolean(
      tenant?.paymentGateways?.razorpay?.keyId || process.env.RAZORPAY_KEY_ID
    );
    const hasStripe = Boolean(
      tenant?.paymentGateways?.stripe?.secretKey || process.env.STRIPE_SECRET_KEY
    );

    return res.json({
      success: true,
      gateways: {
        razorpay: {
          enabled: hasRazorpay,
          displayName: 'Razorpay (UPI, GPay, PhonePe, Cards)',
          supportedCurrencies: ['INR']
        },
        stripe: {
          enabled: hasStripe,
          displayName: 'Stripe (Global Credit/Debit Cards, Apple Pay)',
          supportedCurrencies: ['USD', 'INR', 'EUR', 'GBP', 'AED', 'SGD']
        },
        upiDirect: {
          enabled: true,
          displayName: 'Direct NPCI UPI (Zero Transaction Fee)',
          supportedCurrencies: ['INR']
        }
      }
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/payments/razorpay/create-link
 * Generates dynamic payment link via Razorpay
 */
router.post('/razorpay/create-link', requireAuth, async (req: Request, res: Response) => {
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
router.post('/razorpay/create-order', requireAuth, async (req: Request, res: Response) => {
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
router.post('/razorpay/verify-payment', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    const { orderId, paymentId, signature } = req.body;

    if (!orderId || !paymentId || !signature) {
      return res.status(400).json({ error: 'orderId, paymentId, and signature are required.' });
    }

    const tenant = tenantId ? await Tenant.findById(tenantId) : null;
    const secret = tenant?.paymentGateways?.razorpay?.keySecret || process.env.RAZORPAY_KEY_SECRET;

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
    const signature = req.headers['x-razorpay-signature'] as string;
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;

    // Optional signature check if webhook secret configured
    if (secret && signature) {
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      const isValid = verifyRazorpaySignature(rawBody, signature, secret);
      if (!isValid) {
        console.warn('[Razorpay Webhook] Invalid signature detected.');
        return res.status(400).json({ error: 'Invalid webhook signature.' });
      }
    }

    const result = await processRazorpayWebhook(req.body);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[Razorpay Webhook Error]:', err.message);
    return res.status(200).json({ error: err.message });
  }
});

/**
 * POST /api/payments/stripe/create-link
 * Generates dynamic checkout session via Stripe
 */
router.post('/stripe/create-link', requireAuth, async (req: Request, res: Response) => {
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
    const signature = req.headers['stripe-signature'] as string;
    const secret = process.env.STRIPE_WEBHOOK_SECRET;

    if (secret && signature) {
      const rawBody = (req as any).rawBody || JSON.stringify(req.body);
      const isValid = verifyStripeSignature(rawBody, signature, secret);
      if (!isValid) {
        console.warn('[Stripe Webhook] Invalid signature detected.');
        return res.status(400).json({ error: 'Invalid webhook signature.' });
      }
    }

    const result = await processStripeWebhook(req.body);
    return res.status(200).json(result);
  } catch (err: any) {
    console.error('[Stripe Webhook Error]:', err.message);
    return res.status(200).json({ error: err.message });
  }
});

/**
 * POST /api/payments/upi/create-qr
 * Generates dynamic zero-commission NPCI UPI Intent & QR Code
 */
router.post('/upi/create-qr', requireAuth, async (req: Request, res: Response) => {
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

export default router;
