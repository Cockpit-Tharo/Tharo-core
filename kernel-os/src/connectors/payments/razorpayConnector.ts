import axios from 'axios';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { sendMetaCAPIEvent } from '../meta-ads/capiConnector';
import { generateAndStorePdfDocument } from '../documents/pdfConnector';
import DentalInvoice from '../../models/dental/DentalInvoice';
import SalonInvoice from '../../models/salon/SalonInvoice';
import { decryptSecret } from '../../core/security/secretCrypto';
import { settleSalonInvoiceSideEffects } from '../../core/salon/salonInvoiceSettlement';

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
export async function getRazorpayCredentials(tenantId: string) {
  const tenant = await Tenant.findById(tenantId);
  const keyId = tenant?.paymentGateways?.razorpay?.keyId || process.env.RAZORPAY_KEY_ID;
  const keySecret =
    decryptSecret(tenant?.paymentGateways?.razorpay?.keySecret) || process.env.RAZORPAY_KEY_SECRET;
  const webhookSecret =
    decryptSecret(tenant?.paymentGateways?.razorpay?.webhookSecret) || process.env.RAZORPAY_WEBHOOK_SECRET;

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

  if (customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
    const customer = await Customer.findOne({ _id: customerId, tenantId });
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
      description,
      ...(referenceId ? { referenceId } : {})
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
  const resolvedSecret = decryptSecret(secret);
  if (!orderId || !paymentId || !signature || !resolvedSecret) return false;

  const payload = `${orderId}|${paymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', resolvedSecret)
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
  const resolvedSecret = decryptSecret(secret);
  if (!rawBody || !signature || !resolvedSecret) return false;

  const bodyBuffer = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, 'utf8');

  const expectedSignature = crypto
    .createHmac('sha256', resolvedSecret)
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
export async function processRazorpayWebhook(
  eventData: any,
  opts?: { verifiedTenantId?: string }
) {
  const event = eventData.event;
  console.log(`[Razorpay Webhook] Received event: ${event}`);

  if (event !== 'payment_link.paid' && event !== 'payment.captured') {
    return { ignored: true, reason: 'Event not handled' };
  }

  const payload = eventData.payload;
  const paymentLinkEntity = payload?.payment_link?.entity;
  const paymentEntity = payload?.payment?.entity;

  const notes = paymentLinkEntity?.notes || paymentEntity?.notes || {};
  if (opts?.verifiedTenantId && notes.tenantId && String(opts.verifiedTenantId) !== String(notes.tenantId)) {
    console.warn('[Razorpay Webhook] Verified tenant mismatch with payload notes.tenantId.');
    return { ignored: true, reason: 'Tenant context mismatch' };
  }
  let tenantId: string | undefined = opts?.verifiedTenantId || notes.tenantId;
  const customerId = notes.customerId;

  const amountInRupees = (paymentLinkEntity?.amount_paid || paymentEntity?.amount || 0) / 100;
  const paymentId = paymentEntity?.id || paymentLinkEntity?.id || `rzp_${Date.now()}`;
  const method = paymentEntity?.method || 'UPI/Card';

  const refCandidates = [
    paymentLinkEntity?.reference_id,
    paymentEntity?.notes?.referenceId,
    paymentEntity?.notes?.reference_id,
    paymentLinkEntity?.notes?.referenceId,
    paymentLinkEntity?.notes?.reference_id,
    payload?.order?.entity?.receipt,
    eventData?.reference_id,
    paymentEntity?.description
  ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);

  let dentalInvoiceId: string | undefined;
  let dentalInstallmentIndex: number | undefined;
  for (const cand of refCandidates) {
    const instMatch = cand.match(/dental_inst_([a-fA-F0-9]{24})_(\d+)/);
    if (instMatch) {
      dentalInvoiceId = instMatch[1];
      dentalInstallmentIndex = parseInt(instMatch[2], 10);
      break;
    }
    const invMatch = cand.match(/dental_inv_([a-fA-F0-9]{24})/);
    if (invMatch) {
      dentalInvoiceId = invMatch[1];
      break;
    }
  }

  let settledDentalInvoice: any = null;
  let dentalPdfUrl: string | undefined;

  if (dentalInvoiceId) {
    const invQuery: any = { _id: dentalInvoiceId };
    if (tenantId) invQuery.tenantId = tenantId;
    const invoice = await DentalInvoice.findOne(invQuery);

    if (invoice) {
      if (!tenantId) tenantId = invoice.tenantId;

      const alreadyRecorded = (invoice.payments || []).some(
        (p: any) => p.transactionRef && p.transactionRef === paymentId
      );

      if (!alreadyRecorded && invoice.pendingDue > 0) {
        const inst =
          dentalInstallmentIndex !== undefined && invoice.installments
            ? invoice.installments[dentalInstallmentIndex]
            : undefined;
        const targetAmt =
          amountInRupees > 0
            ? amountInRupees
            : inst
            ? inst.amount
            : invoice.pendingDue;
        const appliedAmount = Math.min(Math.max(0, targetAmt), invoice.pendingDue);

        if (appliedAmount > 0) {
          const methodLower = String(method || '').toLowerCase();
          const paymentMode: 'upi' | 'card' | 'emi' = methodLower.includes('card')
            ? 'card'
            : dentalInstallmentIndex !== undefined
            ? 'emi'
            : 'upi';

          invoice.payments.push({
            amount: appliedAmount,
            mode: paymentMode,
            transactionRef: paymentId,
            paidAt: new Date()
          });

          const totalPaid = (invoice.payments || []).reduce((sum: number, p: any) => sum + (p.amount || 0), 0);
          invoice.paidAmount = Math.min(invoice.grandTotal, totalPaid);
          invoice.pendingDue = Math.max(0, invoice.grandTotal - invoice.paidAmount);
          invoice.status =
            invoice.paidAmount >= invoice.grandTotal && invoice.grandTotal > 0
              ? 'paid'
              : invoice.paidAmount > 0
              ? 'partial'
              : 'pending';

          if (inst) {
            inst.status = 'paid';
            inst.paidAt = new Date();
            inst.transactionRef = paymentId;
          }
          if (invoice.pendingDue === 0 && Array.isArray(invoice.installments)) {
            for (const row of invoice.installments) {
              if (row.status !== 'paid') {
                row.status = 'paid';
                row.paidAt = new Date();
                row.transactionRef = paymentId;
              }
            }
          }

          await invoice.save();
        }
      }

      settledDentalInvoice = invoice;

      // Generate PDF receipt for dental invoice
      try {
        const tenantDoc = await Tenant.findById(invoice.tenantId).lean();
        const clinicName = tenantDoc?.name || 'Dental Clinic';
        const pdfRes = await generateAndStorePdfDocument({
          tenantId: invoice.tenantId,
          businessName: clinicName,
          customerName: invoice.patientName,
          customerPhone: invoice.patientPhone,
          documentTitle: 'Dental Payment Receipt',
          referenceNumber: invoice.invoiceNumber,
          date: new Date(),
          items: (invoice.lineItems || []).map((li: any) => ({
            name: li.description || li.procedureCode || 'Dental Treatment',
            quantity: 1,
            total: li.netAmount || li.unitPrice || 0
          })),
          subtotal: invoice.totalAmount || invoice.grandTotal,
          grandTotal: invoice.grandTotal,
          notes: `Paid via Razorpay (${paymentId}) | Status: ${invoice.status.toUpperCase()} | Balance Due: INR ${invoice.pendingDue}`
        });
        dentalPdfUrl = pdfRes.publicUrl;
      } catch (pdfErr: any) {
        console.warn('[Razorpay Webhook] Dental PDF generation warning:', pdfErr.message);
      }
    }
  }

  // Reconcile Salon Invoice if matched via notes.invoiceId or referenceId
  let settledSalonInvoice: any = null;
  if (!settledDentalInvoice) {
    const rzpExplicitSalonId = String(notes.invoiceId || '').trim();
    const salonRefCandidate =
      refCandidates.find((c) => /INV-SLN-/i.test(c)) ||
      (rzpExplicitSalonId && !mongoose.Types.ObjectId.isValid(rzpExplicitSalonId) ? rzpExplicitSalonId : '');
    let salonInv: any = null;
    if (mongoose.Types.ObjectId.isValid(rzpExplicitSalonId)) {
      const q = SalonInvoice.findOne({
        _id: rzpExplicitSalonId,
        ...(tenantId ? { tenantId } : {}),
      });
      if (!tenantId) q.setOptions({ controlPlaneBypass: true } as any);
      salonInv = await q;
    } else if (salonRefCandidate) {
      const q = SalonInvoice.findOne({
        invoiceId: salonRefCandidate.trim(),
        ...(tenantId ? { tenantId } : {}),
      });
      if (!tenantId) q.setOptions({ controlPlaneBypass: true } as any);
      salonInv = await q;
    }
    if (salonInv) {
      if (!tenantId) tenantId = String(salonInv.tenantId);
      if (salonInv.status !== 'paid' && amountInRupees + 0.01 >= Number(salonInv.totalAmount || 0)) {
        salonInv.status = 'paid';
        salonInv.paidAt = salonInv.paidAt || new Date();
        salonInv.paymentMethod = 'online_link';
        salonInv.paymentReference = paymentId;
        await salonInv.save();
        await settleSalonInvoiceSideEffects({
          invoice: salonInv,
          tenantId: String(salonInv.tenantId),
          branchId: String(salonInv.branchId || 'main'),
        });
      } else if (salonInv.status === 'paid' && !salonInv.crmSettled) {
        await settleSalonInvoiceSideEffects({
          invoice: salonInv,
          tenantId: String(salonInv.tenantId),
          branchId: String(salonInv.branchId || 'main'),
        });
      }
      settledSalonInvoice = salonInv;
    }
  }

  if (!tenantId) {
    console.warn('[Razorpay Webhook] No tenantId found in webhook notes.');
    return { ignored: true, reason: 'Missing tenantId' };
  }

  let customer = null;
  if (customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
    customer = await Customer.findOne({ _id: customerId, tenantId });
  } else if (settledDentalInvoice?.customerId && mongoose.Types.ObjectId.isValid(String(settledDentalInvoice.customerId))) {
    customer = await Customer.findOne({ _id: settledDentalInvoice.customerId, tenantId });
  } else if (settledDentalInvoice?.patientPhone) {
    customer = await Customer.findOne({ tenantId, phone: settledDentalInvoice.patientPhone });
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
      content: `✅ [Razorpay Payment Captured]\n• Amount Paid: ₹${amountInRupees.toLocaleString('en-IN')}\n• Payment ID: ${paymentId}\n• Method: ${method.toUpperCase()}${settledDentalInvoice ? `\n• Invoice: ${settledDentalInvoice.invoiceNumber} (${settledDentalInvoice.status.toUpperCase()})` : ''}`
    });

    // 3. Send instant WhatsApp Receipt (with PDF for dental invoices)
    const receiptMsg = settledDentalInvoice
      ? `Hi ${customer.name.split(' ')[0]}! 🎉 We have received your payment of *₹${amountInRupees.toLocaleString('en-IN')}* for Dental Invoice *${settledDentalInvoice.invoiceNumber}*.\n\n` +
        `🧾 *Transaction ID:* ${paymentId}\n` +
        `📊 *Invoice Status:* ${settledDentalInvoice.status.toUpperCase()} (Remaining Due: ₹${settledDentalInvoice.pendingDue.toLocaleString('en-IN')})\n` +
        `Thank you for visiting us!`
      : `Hi ${customer.name.split(' ')[0]}! 🎉 We have successfully received your payment of *₹${amountInRupees.toLocaleString('en-IN')}*.\n\n` +
        `🧾 *Reference ID:* ${paymentId}\n` +
        `Our team has updated your file and is preparing your booking. Thank you!`;

    try {
      await sendWhatsAppSmartMessage({
        tenantId,
        customerId: customer._id.toString(),
        customText: receiptMsg,
        ...(dentalPdfUrl ? { mediaUrl: dentalPdfUrl, mediaType: 'document' as const } : {})
      });
    } catch (err: any) {
      console.warn('[Razorpay Webhook] WhatsApp smart dispatch fallback:', err.message);
      try {
        await Message.create({
          tenantId,
          customerId: customer._id,
          senderName: 'Razorpay Connector',
          senderType: 'system',
          direction: 'outbound',
          messageType: dentalPdfUrl ? 'document' : 'text',
          status: 'sent',
          content: receiptMsg,
          ...(dentalPdfUrl ? { mediaUrl: dentalPdfUrl } : {})
        });
      } catch {}
    }

    // 4. Closed-Loop Meta Conversions API (CAPI) Purchase Event!
    // Dispatches revenue milestone to Meta to train ad delivery AI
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
          value: amountInRupees,
          currency: 'INR',
          testEventCode: metaTestEventCode,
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
        paymentId,
        invoiceId: settledDentalInvoice?._id?.toString(),
        invoiceNumber: settledDentalInvoice?.invoiceNumber
      });
    } catch (wfErr: any) {
      console.error('[Razorpay -> Workflow Engine Error]', wfErr.message);
    }
  }

  return {
    success: true,
    paymentId,
    amount: amountInRupees,
    ...(settledDentalInvoice
      ? {
          dentalInvoiceId: settledDentalInvoice._id.toString(),
          dentalInvoiceStatus: settledDentalInvoice.status,
          pendingDue: settledDentalInvoice.pendingDue,
          pdfUrl: dentalPdfUrl
        }
      : {})
  };
}
