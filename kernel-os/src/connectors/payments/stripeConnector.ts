import axios from 'axios';
import crypto from 'crypto';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { sendMetaCAPIEvent } from '../meta-ads/capiConnector';
import { decryptSecret } from '../../core/security/secretCrypto';

const STRIPE_API_BASE = 'https://api.stripe.com/v1';

export interface IStripeLinkRequest {
  tenantId: string;
  customerId?: string;
  amount: number;             // Amount in major currency units (e.g. 50 for $50 USD or 2500 for ₹2500 INR)
  currency?: string;          // 'usd' | 'inr' | 'eur' | 'gbp' (default: 'usd')
  title: string;              // e.g. "International Consultation"
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  successUrl?: string;
  cancelUrl?: string;
  notifyViaWhatsApp?: boolean;
}

export interface IStripeLinkResponse {
  sessionId: string;
  url: string;
  amount: number;
  currency: string;
  status: string;
}

/**
 * Resolve tenant Stripe credentials or fallback to environment variables
 */
async function getStripeCredentials(tenantId: string) {
  const tenant = await Tenant.findById(tenantId);
  const secretKey =
    decryptSecret(tenant?.paymentGateways?.stripe?.secretKey) || process.env.STRIPE_SECRET_KEY;
  const webhookSecret =
    decryptSecret(tenant?.paymentGateways?.stripe?.webhookSecret) || process.env.STRIPE_WEBHOOK_SECRET;

  return { tenant, secretKey, webhookSecret };
}

/**
 * 1. CREATE STRIPE CHECKOUT SESSION (Stripe Standard REST API)
 * Official endpoint: POST https://api.stripe.com/v1/checkout/sessions
 */
export async function createStripePaymentLink(params: IStripeLinkRequest): Promise<IStripeLinkResponse> {
  const {
    tenantId,
    customerId,
    amount,
    currency = 'usd',
    title,
    customerName,
    customerEmail,
    customerPhone,
    successUrl,
    cancelUrl,
    notifyViaWhatsApp = true
  } = params;

  const { tenant, secretKey } = await getStripeCredentials(tenantId);

  if (!secretKey) {
    throw new Error('Stripe credentials not configured for tenant or environment.');
  }

  // Convert to smallest currency unit (e.g. Cents for USD, Paise for INR)
  const unitAmount = Math.round(amount * 100);

  let resolvedPhone = customerPhone;
  let resolvedName = customerName;
  let resolvedEmail = customerEmail;

  if (customerId) {
    const customer = await Customer.findById(customerId);
    if (customer) {
      if (!resolvedPhone) resolvedPhone = customer.phone;
      if (!resolvedName) resolvedName = customer.name;
      if (!resolvedEmail && customer.email) resolvedEmail = customer.email;
    }
  }

  const defaultBaseUrl = process.env.PUBLIC_APP_URL || 'https://app.tharo.tech';
  const resolvedSuccessUrl = successUrl || `${defaultBaseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`;
  const resolvedCancelUrl = cancelUrl || `${defaultBaseUrl}/payment/cancelled`;

  // Build application/x-www-form-urlencoded params for Stripe API
  const formData = new URLSearchParams();
  formData.append('mode', 'payment');
  formData.append('success_url', resolvedSuccessUrl);
  formData.append('cancel_url', resolvedCancelUrl);
  formData.append('line_items[0][price_data][currency]', currency.toLowerCase());
  formData.append('line_items[0][price_data][product_data][name]', title);
  formData.append('line_items[0][price_data][unit_amount]', unitAmount.toString());
  formData.append('line_items[0][quantity]', '1');

  if (resolvedEmail) {
    formData.append('customer_email', resolvedEmail);
  }

  formData.append('metadata[tenantId]', tenantId);
  formData.append('metadata[customerId]', customerId || '');
  formData.append('metadata[title]', title);

  const response = await axios.post(`${STRIPE_API_BASE}/checkout/sessions`, formData.toString(), {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    }
  });

  const session = response.data;
  const checkoutUrl = session.url;
  const sessionId = session.id;

  // Log internal note on Customer Message timeline
  if (customerId && tenant) {
    await Message.create({
      tenantId: tenant._id,
      customerId,
      senderName: 'Stripe Connector',
      senderType: 'system',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: `💳 [Stripe Payment Link Generated]\n• Amount: ${currency.toUpperCase()} ${amount}\n• Purpose: ${title}\n• Link: ${checkoutUrl}\n• Session: ${sessionId}`
    });

    // Optionally dispatch payment link directly via WhatsApp
    if (notifyViaWhatsApp && resolvedPhone) {
      const whatsappMsg = `Hi ${resolvedName ? resolvedName.split(' ')[0] : 'there'}! 👋 Here is your secure Stripe payment link for *${title}*:\n\n` +
        `💰 *Amount Due:* ${currency.toUpperCase()} ${amount}\n` +
        `🔗 *Payment Link:* ${checkoutUrl}\n\n` +
        `Supports all international Visa, Mastercard, American Express, Apple Pay, and Google Pay. Thank you!`;

      await sendWhatsAppSmartMessage({
        tenantId: tenant._id.toString(),
        customerId,
        customText: whatsappMsg
      });
    }
  }

  return {
    sessionId,
    url: checkoutUrl,
    amount,
    currency: currency.toUpperCase(),
    status: session.status || 'open'
  };
}

/**
 * 2. CRYPTOGRAPHIC STRIPE SIGNATURE VERIFICATION
 * Verifies Stripe-Signature header: t=timestamp,v1=signature
 */
export function verifyStripeSignature(rawBody: string | Buffer, signatureHeader: string, secret: string): boolean {
  const resolvedSecret = decryptSecret(secret);
  if (!rawBody || !signatureHeader || !resolvedSecret) return false;

  const items = signatureHeader.split(',');
  let timestamp = '';
  let signature = '';

  for (const item of items) {
    const [key, val] = item.split('=');
    if (key === 't') timestamp = val;
    if (key === 'v1') signature = val;
  }

  if (!timestamp || !signature) return false;

  // Protect against replay attacks (5 minute threshold)
  const currentTime = Math.floor(Date.now() / 1000);
  if (Math.abs(currentTime - parseInt(timestamp, 10)) > 300) {
    return false;
  }

  const bodyStr = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;
  const signedPayload = `${timestamp}.${bodyStr}`;
  const expectedSignature = crypto
    .createHmac('sha256', resolvedSecret)
    .update(signedPayload)
    .digest('hex');

  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
  const sigBuffer = Buffer.from(signature, 'utf8');

  // Guard against timing attacks and RangeError on length mismatch
  if (expectedBuffer.length !== sigBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, sigBuffer);
}

/**
 * 3. PROCESS INBOUND STRIPE WEBHOOK EVENT
 * Supports 'checkout.session.completed' and 'payment_intent.succeeded'
 */
export async function processStripeWebhook(eventData: any) {
  const eventType = eventData.type;
  console.log(`[Stripe Webhook] Received event: ${eventType}`);

  if (eventType !== 'checkout.session.completed' && eventType !== 'payment_intent.succeeded') {
    return { ignored: true, reason: 'Event not handled' };
  }

  const session = eventData.data?.object;
  const metadata = session?.metadata || {};
  const tenantId = metadata.tenantId;
  const customerId = metadata.customerId;

  const amountTotal = (session.amount_total || session.amount || 0) / 100;
  const currency = (session.currency || 'usd').toUpperCase();
  const paymentId = session.id;

  if (!tenantId) {
    console.warn('[Stripe Webhook] No tenantId found in session metadata.');
    return { ignored: true, reason: 'Missing tenantId' };
  }

  let customer = null;
  if (customerId) {
    customer = await Customer.findById(customerId);
  } else if (session.customer_details?.phone) {
    customer = await Customer.findOne({ tenantId, phone: session.customer_details.phone });
  }

  if (customer) {
    // 1. Advance lead stage to 'won' or 'advance_paid'
    customer.leadStage = 'won';
    if (!customer.tags.includes('Paid via Stripe')) {
      customer.tags.push('Paid via Stripe');
    }
    await customer.save();

    // 2. Add confirmation note to message history
    await Message.create({
      tenantId,
      customerId: customer._id,
      senderName: 'Stripe Connector',
      senderType: 'system',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: `✅ [Stripe Payment Completed]\n• Amount Paid: ${currency} ${amountTotal}\n• Payment ID: ${paymentId}`
    });

    // 3. Send instant WhatsApp Receipt to customer
    try {
      const receiptMsg = `Hi ${customer.name.split(' ')[0]}! 🎉 We have received your payment of *${currency} ${amountTotal}*.\n\n` +
        `🧾 *Transaction ID:* ${paymentId}\n` +
        `Our team has updated your account. Thank you for your business!`;

      await sendWhatsAppSmartMessage({
        tenantId,
        customerId: customer._id.toString(),
        customText: receiptMsg
      });
    } catch (err: any) {
      console.error('[Stripe Webhook] WhatsApp confirmation send failed:', err.message);
    }

    // 4. Closed-Loop Meta Conversions API (CAPI) Purchase Event!
    const tenantForMeta = await Tenant.findById(tenantId).select('integrations.metaAds').lean();
    const tenantMetaAds = tenantForMeta?.integrations?.metaAds;
    const metaPixelId = tenantMetaAds?.pixelId || process.env.META_PIXEL_ID;
    const metaAccessToken =
      decryptSecret(tenantMetaAds?.accessToken) || process.env.META_SYSTEM_USER_TOKEN;
    const metaTestEventCode = tenantMetaAds?.testEventCode || undefined;

    if (metaPixelId && metaAccessToken) {
      try {
        await sendMetaCAPIEvent({
          pixelId: metaPixelId,
          accessToken: metaAccessToken,
          eventName: 'Purchase',
          userPhone: customer.phone,
          userEmail: customer.email,
          leadId: customer.metaLeadId,
          value: amountTotal,
          currency,
          testEventCode: metaTestEventCode,
          customData: {
            paymentGateway: 'Stripe',
            paymentId,
            adId: customer.metaAdId,
            campaignId: customer.metaCampaignId
          }
        });
        console.log(`[Stripe -> Meta CAPI] Fired "Purchase" conversion for ${currency} ${amountTotal}`);
      } catch (err: any) {
        console.error('[Stripe -> Meta CAPI Error] Failed to fire Purchase event:', err.message);
      }
    }
  }

  return { success: true, paymentId, amount: amountTotal };
}
