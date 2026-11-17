import axios from 'axios';
import crypto from 'crypto';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { sendMetaCAPIEvent } from '../meta-ads/capiConnector';

const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

export interface IRazorpayLinkRequest {
  tenantId: string;
  customerId?: string;
  amount: number;             // Amount in INR (e.g. 1500)
  description: string;        // e.g. "Dental Consultation & Pre-Op Booking"
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  referenceId?: string;
  expireInHours?: number;     // Link expiry time (default 48h)
  notifyViaWhatsApp?: boolean;// Auto-dispatch link to WhatsApp chat
}

export interface IRazorpayLinkResponse {
  paymentLinkId: string;
  shortUrl: string;
  amount: number;
  currency: string;
  status: string;
  referenceId?: string;
}

/**
 * Resolve tenant Razorpay credentials or fallback to environment variables
 */
async function getRazorpayCredentials(tenantId: string) {
  const tenant = await Tenant.findById(tenantId);
  const keyId = tenant?.paymentGateways?.razorpay?.keyId || process.env.RAZORPAY_KEY_ID;
  const keySecret = tenant?.paymentGateways?.razorpay?.keySecret || process.env.RAZORPAY_KEY_SECRET;
  const webhookSecret = tenant?.paymentGateways?.razorpay?.webhookSecret || process.env.RAZORPAY_WEBHOOK_SECRET;

  return { tenant, keyId, keySecret, webhookSecret };
}

/**
 * 1. CREATE PAYMENT LINK (Razorpay Standard REST API)
 * Official endpoint: POST https://api.razorpay.com/v1/payment_links
 */
export async function createRazorpayPaymentLink(params: IRazorpayLinkRequest): Promise<IRazorpayLinkResponse> {
  const {
    tenantId,
    customerId,
    amount,
    description,
    customerName,
    customerPhone,
    customerEmail,
    referenceId,
    expireInHours = 48,
    notifyViaWhatsApp = true
  } = params;

  const { tenant, keyId, keySecret } = await getRazorpayCredentials(tenantId);

  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials not configured for tenant or environment.');
  }

  // Amount must be in smallest currency unit (Paise for INR: ₹1500 = 150000 paise)
  const amountInPaise = Math.round(amount * 100);
  const expireByTimestamp = Math.floor(Date.now() / 1000) + expireInHours * 3600;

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

  // Clean phone number (strip +)
  const cleanPhone = resolvedPhone ? resolvedPhone.replace(/[^0-9]/g, '') : undefined;

  const payload: any = {
    amount: amountInPaise,
    currency: 'INR',
    accept_partial: false,
    description: description.substring(0, 2048),
    customer: {
      name: resolvedName || 'Valued Customer',
      contact: cleanPhone ? (cleanPhone.startsWith('91') ? cleanPhone : `91${cleanPhone.slice(-10)}`) : undefined,
      email: resolvedEmail || undefined
    },
    notify: {
      sms: false,
      email: Boolean(resolvedEmail)
    },
    reminder_enable: true,
    notes: {
      tenantId,
      customerId: customerId || '',
      description
    },
    callback_method: 'get',
    expire_by: expireByTimestamp,
    reference_id: referenceId || `tharo_inv_${Date.now()}_${Math.random().toString(36).substring(7)}`
  };

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');

  const response = await axios.post(`${RAZORPAY_API_BASE}/payment_links`, payload, {
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json'
    }
  });

  const data = response.data;
  const shortUrl = data.short_url;
  const paymentLinkId = data.id;

  // Log internal note on Customer Message timeline
  if (customerId && tenant) {
    await Message.create({
      tenantId: tenant._id,
      customerId,
      senderName: 'Razorpay Connector',
      senderType: 'system',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: `💳 [Razorpay Payment Link Generated]\n• Amount: ₹${amount}\n• Purpose: ${description}\n• Link: ${shortUrl}\n• ID: ${paymentLinkId}`
    });

    // Optionally dispatch payment link directly via WhatsApp
    if (notifyViaWhatsApp && resolvedPhone) {
      const whatsappMsg = `Hi ${resolvedName ? resolvedName.split(' ')[0] : 'there'}! 👋 Here is your secure payment link for *${description}*:\n\n` +
        `💰 *Amount Due:* ₹${amount.toLocaleString('en-IN')}\n` +
        `🔗 *Payment Link:* ${shortUrl}\n\n` +
        `You can pay instantly using Google Pay, PhonePe, Paytm, UPI, Netbanking, or Cards. Thank you!`;

      await sendWhatsAppSmartMessage({
        tenantId: tenant._id.toString(),
        customerId,
        customText: whatsappMsg
      });
    }
  }

  return {
    paymentLinkId,
    shortUrl,
    amount,
    currency: 'INR',
    status: data.status,
    referenceId: data.reference_id
  };
}

/**
 * 2. CREATE STANDARD RAZORPAY ORDER (For In-App Frontend Checkout Modal)
 * Official endpoint: POST https://api.razorpay.com/v1/orders
 */
export async function createRazorpayOrder(params: {
  tenantId: string;
  amount: number;             // Amount in INR (e.g. 1500)
  currency?: string;          // Default 'INR'
  receipt?: string;
  notes?: Record<string, string>;
}) {
  const { tenantId, amount, currency = 'INR', receipt, notes = {} } = params;
  const { keyId, keySecret } = await getRazorpayCredentials(tenantId);

  if (!keyId || !keySecret) {
    throw new Error('Razorpay credentials not configured for tenant or environment.');
  }

  const amountInPaise = Math.round(amount * 100);
  const payload = {
    amount: amountInPaise,
    currency,
    receipt: receipt || `rcpt_${Date.now()}`,
    notes: {
      tenantId,
      ...notes
    }
  };

  const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
  const response = await axios.post(`${RAZORPAY_API_BASE}/orders`, payload, {
    headers: {
      Authorization: `Basic ${authHeader}`,
      'Content-Type': 'application/json'
    }
  });

  return {
    orderId: response.data.id,
    amount,
    currency,
    receipt: response.data.receipt,
    status: response.data.status,
    keyId // Public key sent to frontend for Razorpay Checkout JS modal
  };
}

/**
 * 3. VERIFY RAZORPAY FRONTEND CHECKOUT PAYMENT SIGNATURE
 * Formula: HMAC_SHA256(order_id + "|" + razorpay_payment_id, secret)
 */
export function verifyRazorpayPaymentSignature(params: {
  orderId: string;
  paymentId: string;
  signature: string;
  secret: string;
}): boolean {
  const { orderId, paymentId, signature, secret } = params;
  if (!orderId || !paymentId || !signature || !secret) return false;

  const payload = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');

  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
  const sigBuffer = Buffer.from(signature, 'utf8');

  if (expectedBuffer.length !== sigBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, sigBuffer);
}

/**
 * 4. CRYPTOGRAPHIC WEBHOOK SIGNATURE VERIFICATION
 * Verifies X-Razorpay-Signature HMAC-SHA256 from webhook header
 */
export function verifyRazorpaySignature(rawBody: string | Buffer, signature: string, secret: string): boolean {
  if (!rawBody || !signature || !secret) return false;

  const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');

  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(bodyBuffer)
    .digest('hex');

  const expectedBuffer = Buffer.from(expectedSignature, 'utf8');
  const sigBuffer = Buffer.from(signature, 'utf8');

  // Prevent timing attack and RangeError on length mismatch
  if (expectedBuffer.length !== sigBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, sigBuffer);
}

/**
 * 3. PROCESS INBOUND RAZORPAY WEBHOOK EVENT
 * Supports 'payment_link.paid' and 'payment.captured'
 */
export async function processRazorpayWebhook(eventData: any) {
  const event = eventData.event;
  console.log(`[Razorpay Webhook] Received event: ${event}`);

  if (event !== 'payment_link.paid' && event !== 'payment.captured') {
    return { ignored: true, reason: 'Event not handled' };
  }

  const payload = eventData.payload;
  const paymentLinkEntity = payload?.payment_link?.entity;
  const paymentEntity = payload?.payment?.entity;

  const notes = paymentLinkEntity?.notes || paymentEntity?.notes || {};
  const tenantId = notes.tenantId;
  const customerId = notes.customerId;

  const amountInRupees = (paymentLinkEntity?.amount_paid || paymentEntity?.amount || 0) / 100;
  const paymentId = paymentEntity?.id || 'razorpay_pay_id';
  const method = paymentEntity?.method || 'UPI/Card';

  if (!tenantId) {
    console.warn('[Razorpay Webhook] No tenantId found in webhook notes.');
    return { ignored: true, reason: 'Missing tenantId' };
  }

  let customer = null;
  if (customerId) {
    customer = await Customer.findById(customerId);
  } else if (paymentEntity?.contact) {
    const rawContact = paymentEntity.contact.replace(/[^0-9]/g, '');
    const phone = rawContact.length === 10 ? `+91${rawContact}` : `+${rawContact}`;
    customer = await Customer.findOne({ tenantId, phone });
  }

  if (customer) {
    // 1. Advance lead stage to 'won' or 'advance_paid'
    customer.leadStage = 'won';
    if (!customer.tags.includes('Paid via Razorpay')) {
      customer.tags.push('Paid via Razorpay');
    }
    await customer.save();

    // 2. Add confirmation note to message history
    await Message.create({
      tenantId,
      customerId: customer._id,
      senderName: 'Razorpay Connector',
      senderType: 'system',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      content: `✅ [Razorpay Payment Captured]\n• Amount Paid: ₹${amountInRupees.toLocaleString('en-IN')}\n• Payment ID: ${paymentId}\n• Method: ${method.toUpperCase()}`
    });

    // 3. Send instant WhatsApp Receipt to customer
    try {
      const receiptMsg = `Hi ${customer.name.split(' ')[0]}! 🎉 We have successfully received your payment of *₹${amountInRupees.toLocaleString('en-IN')}*.\n\n` +
        `🧾 *Reference ID:* ${paymentId}\n` +
        `Our team has updated your file and is preparing your booking. Thank you!`;

      await sendWhatsAppSmartMessage({
        tenantId,
        customerId: customer._id.toString(),
        customText: receiptMsg
      });
    } catch (err: any) {
      console.error('[Razorpay Webhook] WhatsApp confirmation send failed:', err.message);
    }

    // 4. Closed-Loop Meta Conversions API (CAPI) Purchase Event!
    // Dispatches revenue milestone to Meta to train ad delivery AI
    const metaPixelId = process.env.META_PIXEL_ID;
    const metaAccessToken = process.env.META_SYSTEM_USER_TOKEN;

    if (metaPixelId && metaAccessToken) {
      try {
        await sendMetaCAPIEvent({
          pixelId: metaPixelId,
          accessToken: metaAccessToken,
          eventName: 'Purchase',
          userPhone: customer.phone,
          userEmail: customer.email,
          leadId: customer.metaLeadId,
          value: amountInRupees,
          currency: 'INR',
          customData: {
            paymentGateway: 'Razorpay',
            paymentId,
            adId: customer.metaAdId,
            campaignId: customer.metaCampaignId
          }
        });
        console.log(`[Razorpay -> Meta CAPI] Fired "Purchase" conversion for ₹${amountInRupees} (Lead: ${customer.metaLeadId || 'None'})`);
      } catch (err: any) {
        console.error('[Razorpay -> Meta CAPI Error] Failed to fire Purchase event:', err.message);
      }
    }

    // 5. Trigger 'payment_received' workflows for this customer
    try {
      const { triggerWorkflowsForEvent } = await import('../../core/automation/workflowEngine');
      await triggerWorkflowsForEvent(tenantId, 'payment_received', customer, {
        paymentAmount: amountInRupees,
        paymentId
      });
    } catch (wfErr: any) {
      console.error('[Razorpay -> Workflow Engine Error]', wfErr.message);
    }
  }

  return { success: true, paymentId, amount: amountInRupees };
}
