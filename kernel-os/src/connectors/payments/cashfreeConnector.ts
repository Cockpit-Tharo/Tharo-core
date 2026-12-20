import axios from 'axios';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import { acquireLock, releaseLock } from '../../core/resilience/redisClient';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { sendMetaCAPIEvent } from '../meta-ads/capiConnector';
import { generateAndStorePdfDocument } from '../documents/pdfConnector';
import { broadcastRealtimeEvent } from '../../core/events/pusherService';
import DentalInvoice from '../../models/dental/DentalInvoice';
import DentalAppointment from '../../models/dental/DentalAppointment';
import SalonInvoice from '../../models/salon/SalonInvoice';
import SalonAppointment from '../../models/salon/SalonAppointment';
import { decryptSecret } from '../../core/security/secretCrypto';
import { settleSalonInvoiceSideEffects } from '../../core/salon/salonInvoiceSettlement';

export const CASHFREE_PG_API_VERSION = '2026-01-01';
const SANDBOX_PG_BASE = 'https://sandbox.cashfree.com/pg';
const PRODUCTION_PG_BASE = 'https://api.cashfree.com/pg';

export interface CashfreeCredentials {
  tenant: any;
  environment: 'sandbox' | 'production';
  baseUrl: string;
  appId: string;
  secretKey: string;
  webhookSecret: string;
  usingTenantCredentials: boolean;
  hasTenantWebhookSecret: boolean;
  whatsappPayConfigName?: string;
}

export async function getCashfreeCredentials(tenantId: string): Promise<CashfreeCredentials> {
  const tenant = await Tenant.findById(tenantId);
  const cf = tenant?.paymentGateways?.cashfree;

  const tenantAppId = String(cf?.appId || '').trim();
  const tenantSecret = decryptSecret(cf?.secretKey).trim();
  const tenantWebhookSecret = decryptSecret(cf?.webhookSecret).trim();
  const usingTenantCredentials = Boolean(tenantAppId && tenantSecret);
  const hasTenantWebhookSecret = Boolean(tenantWebhookSecret || tenantSecret);

  const platformAppId = String(process.env.CASHFREE_APP_ID || '').trim();
  const platformSecret = String(process.env.CASHFREE_SECRET_KEY || '').trim();
  const platformWebhookSecret = String(process.env.CASHFREE_WEBHOOK_SECRET || platformSecret).trim();

  const environment: 'sandbox' | 'production' = usingTenantCredentials
    ? cf?.environment === 'production' ||
      (!cf?.environment && process.env.CASHFREE_ENV === 'production')
      ? 'production'
      : 'sandbox'
    : process.env.CASHFREE_ENV === 'production'
    ? 'production'
    : 'sandbox';

  const appId = usingTenantCredentials ? tenantAppId : platformAppId;
  const secretKey = usingTenantCredentials ? tenantSecret : platformSecret;
  const webhookSecret = usingTenantCredentials
    ? tenantWebhookSecret || tenantSecret
    : tenantWebhookSecret || tenantSecret || platformWebhookSecret;

  return {
    tenant,
    environment,
    baseUrl: environment === 'production' ? PRODUCTION_PG_BASE : SANDBOX_PG_BASE,
    appId,
    secretKey,
    webhookSecret,
    usingTenantCredentials,
    hasTenantWebhookSecret,
    whatsappPayConfigName: cf?.whatsappPayConfigName || process.env.CASHFREE_WHATSAPP_PAY_CONFIG || undefined,
  };
}

function cashfreeHeaders(creds: CashfreeCredentials, reqId?: string) {
  return {
    'Content-Type': 'application/json',
    'x-api-version': CASHFREE_PG_API_VERSION,
    'x-client-id': creds.appId,
    'x-client-secret': creds.secretKey,
    'x-request-id': reqId || `tharo_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    Connection: 'keep-alive',
  };
}

function cleanIndiaPhone(raw?: string): string {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (digits.length >= 10) return digits.slice(-10);
  return '9999999999';
}

function buildPublicBackendBase(): string {
  const raw =
    process.env.PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:5000';
  return raw.replace(/\/+$/, '');
}

function buildPublicAppBase(): string {
  const raw =
    process.env.PUBLIC_APP_URL ||
    process.env.FRONTEND_URL ||
    'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const CashfreePaymentMarkerSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true },
    paymentId: { type: String, required: true },
    orderId: { type: String },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
  },
  { versionKey: false }
);
CashfreePaymentMarkerSchema.index({ tenantId: 1, paymentId: 1 }, { unique: true });

const CashfreePaymentMarker =
  mongoose.models.CashfreePaymentMarker ||
  mongoose.model('CashfreePaymentMarker', CashfreePaymentMarkerSchema);

export function resolveSafeReturnUrl(rawUrl: string | undefined, appBase: string): string {
  const fallback = `${appBase}/pay/status`;
  if (!rawUrl || typeof rawUrl !== 'string') return fallback;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return fallback;
    }
    const candidates = [
      appBase,
      process.env.PUBLIC_APP_URL,
      process.env.FRONTEND_URL,
      ...(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()),
    ].filter((v): v is string => Boolean(v && v.trim()));

    const allowed = new Set<string>();
    for (const candidate of candidates) {
      try {
        const origin = new URL(candidate.trim()).origin;
        if (origin && origin !== 'null') {
          allowed.add(origin);
        }
      } catch {
        // Ignore malformed env origin entries
      }
    }
    return allowed.has(parsed.origin) ? parsed.toString() : fallback;
  } catch {
    return fallback;
  }
}

export async function resolveAuthoritativeInvoiceAmount(
  tenantId: string,
  invoiceId: string | undefined,
  fallbackAmount: number
): Promise<number> {
  const cleanId = typeof invoiceId === 'string' ? invoiceId.trim() : '';
  if (!cleanId) return fallbackAmount;

  if (mongoose.Types.ObjectId.isValid(cleanId)) {
    const dentalInv = await DentalInvoice.findOne({ _id: cleanId, tenantId }).lean();
    if (dentalInv) {
      return Number(dentalInv.pendingDue || dentalInv.grandTotal || 0);
    }
    const salonInv = await SalonInvoice.findOne({ _id: cleanId, tenantId }).lean<any>();
    if (salonInv) {
      return Number(salonInv.totalAmount || 0);
    }
  } else {
    const dentalInv = await DentalInvoice.findOne({ invoiceNumber: cleanId, tenantId }).lean();
    if (dentalInv) {
      return Number(dentalInv.pendingDue || dentalInv.grandTotal || 0);
    }
    const salonInv = await SalonInvoice.findOne({ invoiceId: cleanId, tenantId }).lean<any>();
    if (salonInv) {
      return Number(salonInv.totalAmount || 0);
    }
  }

  throw new Error('Invoice not found for this tenant.');
}

/**
 * Step 0 Pre-Flight: Check eligible payment methods enabled on Cashfree account
 */
export async function getEligiblePaymentMethods(params: {
  tenantId: string;
  amount?: number;
}): Promise<{ eligibleMethods: any[]; environment: 'sandbox' | 'production' }> {
  const creds = await getCashfreeCredentials(params.tenantId);
  if (!creds.appId || !creds.secretKey) {
    throw new Error('Cashfree App ID and Secret Key are required to check eligible payment methods.');
  }

  const res = await axios.post(
    `${creds.baseUrl}/eligibility/payment_methods`,
    {
      queries: {
        amount: Math.max(1, Number(params.amount || 100)),
      },
    },
    {
      headers: cashfreeHeaders(creds),
      timeout: 8000,
    }
  );

  // Per Cashfree API: top-level JSON array
  const rows = Array.isArray(res.data) ? res.data : [];
  return {
    environment: creds.environment,
    eligibleMethods: rows.filter((item: any) => item && item.eligibility === true),
  };
}

export interface CreateCashfreeOrderInput {
  tenantId: string;
  customerId?: string;
  amount: number;
  currency?: string;
  description?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  referenceId?: string;
  invoiceId?: string;
  bookingId?: string;
  bookingType?: 'salon' | 'dental';
  returnUrl?: string;
  notifyUrl?: string;
}

/**
 * 1. Create PG Order (returns payment_session_id for Cashfree.js v3 Drop-in / Elements)
 */
export async function createCashfreeOrder(params: CreateCashfreeOrderInput) {
  const creds = await getCashfreeCredentials(params.tenantId);
  if (!creds.appId || !creds.secretKey) {
    throw new Error('Cashfree credentials not configured for this tenant or environment.');
  }

  const authoritativeAmount = await resolveAuthoritativeInvoiceAmount(
    params.tenantId,
    params.invoiceId,
    Number(params.amount)
  );
  const amountNum = Number(Number(authoritativeAmount).toFixed(2));
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throw new Error('Order amount must be greater than 0.');
  }

  let resolvedName = params.customerName || 'Valued Customer';
  let resolvedPhone = params.customerPhone;
  let resolvedEmail = params.customerEmail;

  if (params.customerId && mongoose.Types.ObjectId.isValid(String(params.customerId))) {
    const cust = await Customer.findOne({ _id: params.customerId, tenantId: params.tenantId }).lean();
    if (cust) {
      if (!params.customerName && cust.name) resolvedName = cust.name;
      if (!resolvedPhone && cust.phone) resolvedPhone = cust.phone;
      if (!resolvedEmail && cust.email) resolvedEmail = cust.email;
    }
  }

  const orderId =
    params.referenceId?.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 45) ||
    `cf_ord_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`.slice(0, 45);

  const backendBase = buildPublicBackendBase();
  const appBase = buildPublicAppBase();
  const staticReturnUrl = resolveSafeReturnUrl(params.returnUrl, appBase);
  const defaultNotifyBase = `${backendBase}/api/payments/cashfree/webhook`;
  const notifyUrl =
    params.notifyUrl ||
    (creds.hasTenantWebhookSecret
      ? `${defaultNotifyBase}?tenantId=${encodeURIComponent(params.tenantId)}`
      : defaultNotifyBase);

  const payload = {
    order_id: orderId,
    order_amount: amountNum,
    order_currency: (params.currency || 'INR').toUpperCase(),
    customer_details: {
      customer_id: (params.customerId || `cust_${cleanIndiaPhone(resolvedPhone)}`).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48),
      customer_name: resolvedName.slice(0, 80),
      customer_phone: cleanIndiaPhone(resolvedPhone),
      ...(resolvedEmail ? { customer_email: resolvedEmail } : {}),
    },
    order_meta: {
      return_url: staticReturnUrl,
      ...(notifyUrl.startsWith('https://') ? { notify_url: notifyUrl } : {}),
    },
    order_tags: {
      tenantId: String(params.tenantId),
      ...(params.customerId ? { customerId: String(params.customerId) } : {}),
      ...(params.invoiceId ? { invoiceId: String(params.invoiceId) } : {}),
      ...(params.bookingId ? { bookingId: String(params.bookingId) } : {}),
      ...(params.bookingType ? { bookingType: String(params.bookingType) } : {}),
    },
    order_note: String(params.description || 'Tharo OS Order Payment').slice(0, 200),
  };

  const res = await axios.post(`${creds.baseUrl}/orders`, payload, {
    headers: cashfreeHeaders(creds),
    timeout: 12000,
  });

  return {
    cfOrderId: res.data?.cf_order_id,
    orderId: res.data?.order_id || orderId,
    orderStatus: res.data?.order_status || 'ACTIVE',
    paymentSessionId: res.data?.payment_session_id,
    amount: amountNum,
    currency: payload.order_currency,
    environment: creds.environment,
  };
}

export interface CreateCashfreeLinkInput {
  tenantId: string;
  customerId?: string;
  amount: number;
  description: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  referenceId?: string;
  invoiceId?: string;
  bookingId?: string;
  bookingType?: 'salon' | 'dental';
  expireInHours?: number;
  notifyViaWhatsApp?: boolean;
  useWhatsAppPay?: boolean;
}

/**
 * 2. Create Cashfree Hosted Payment Link (+ optional WhatsApp Pay / Link Dispatch)
 */
export async function createCashfreePaymentLink(params: CreateCashfreeLinkInput) {
  const creds = await getCashfreeCredentials(params.tenantId);
  if (!creds.appId || !creds.secretKey) {
    throw new Error('Cashfree credentials not configured for this tenant or environment.');
  }

  const authoritativeAmount = await resolveAuthoritativeInvoiceAmount(
    params.tenantId,
    params.invoiceId,
    Number(params.amount)
  );
  const amountNum = Number(Number(authoritativeAmount).toFixed(2));
  if (!Number.isFinite(amountNum) || amountNum <= 0) {
    throw new Error('Payment link amount must be greater than 0.');
  }

  let resolvedName = params.customerName || 'Valued Customer';
  let resolvedPhone = params.customerPhone;
  let resolvedEmail = params.customerEmail;

  if (params.customerId && mongoose.Types.ObjectId.isValid(String(params.customerId))) {
    const cust = await Customer.findOne({ _id: params.customerId, tenantId: params.tenantId }).lean();
    if (cust) {
      if (!params.customerName && cust.name) resolvedName = cust.name;
      if (!resolvedPhone && cust.phone) resolvedPhone = cust.phone;
      if (!resolvedEmail && cust.email) resolvedEmail = cust.email;
    }
  }

  const linkId =
    params.referenceId?.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 45) ||
    `cf_lnk_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`.slice(0, 45);

  const expireHours = Math.max(1, Math.min(720, Number(params.expireInHours || 48)));
  const expiryDate = new Date(Date.now() + expireHours * 3600 * 1000);
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istIso = `${new Date(expiryDate.getTime() + istOffsetMs).toISOString().slice(0, 19)}+05:30`;

  const backendBase = buildPublicBackendBase();
  const appBase = buildPublicAppBase();
  const defaultLinkNotifyBase = `${backendBase}/api/payments/cashfree/webhook`;
  const notifyUrl = creds.hasTenantWebhookSecret
    ? `${defaultLinkNotifyBase}?tenantId=${encodeURIComponent(params.tenantId)}`
    : defaultLinkNotifyBase;

  const payload = {
    link_id: linkId,
    link_amount: amountNum,
    link_currency: 'INR',
    link_purpose: String(params.description || 'Payment Request').slice(0, 500),
    customer_details: {
      customer_phone: cleanIndiaPhone(resolvedPhone),
      ...(resolvedEmail ? { customer_email: resolvedEmail } : {}),
      customer_name: resolvedName.slice(0, 80),
    },
    link_expiry_time: istIso,
    link_auto_reminders: true,
    link_notify: {
      send_sms: creds.environment === 'production',
      send_email: Boolean(resolvedEmail),
    },
    link_meta: {
      return_url: `${appBase}/pay/status`,
      ...(notifyUrl.startsWith('https://') ? { notify_url: notifyUrl } : {}),
      upi_intent: true,
    },
    link_notes: {
      tenantId: String(params.tenantId),
      ...(params.customerId ? { customerId: String(params.customerId) } : {}),
      ...(params.referenceId ? { referenceId: String(params.referenceId) } : {}),
      ...(params.invoiceId ? { invoiceId: String(params.invoiceId) } : {}),
      ...(params.bookingId ? { bookingId: String(params.bookingId) } : {}),
      ...(params.bookingType ? { bookingType: String(params.bookingType) } : {}),
    },
  };

  const res = await axios.post(`${creds.baseUrl}/links`, payload, {
    headers: cashfreeHeaders(creds),
    timeout: 12000,
  });

  const result = {
    cfLinkId: res.data?.cf_link_id,
    linkId: res.data?.link_id || linkId,
    linkUrl: res.data?.link_url,
    shortUrl: res.data?.link_url,
    linkQrcode: res.data?.link_qrcode,
    status: res.data?.link_status || 'ACTIVE',
    amount: amountNum,
    currency: 'INR',
    environment: creds.environment,
  };

  // Optional WhatsApp notification / Native Meta WhatsApp Pay dispatch
  if (params.notifyViaWhatsApp !== false && params.customerId && result.linkUrl) {
    const firstName = resolvedName.split(' ')[0] || 'there';
    const waPayConfig = creds.whatsappPayConfigName;
    if (params.useWhatsAppPay && waPayConfig) {
      await sendWhatsAppSmartMessage({
        tenantId: params.tenantId,
        customerId: params.customerId,
        customText: `Hi ${firstName}, tap Pay Now below to complete your ₹${amountNum.toLocaleString('en-IN')} payment for ${params.description}.`,
        interactive: {
          type: 'order_details',
          bodyText: `Hi ${firstName}, complete your ₹${amountNum.toLocaleString('en-IN')} payment for ${params.description}.`,
          footerText: 'Secured by Cashfree Payments',
          action: {
            name: 'review_and_pay',
            parameters: {
              reference_id: result.linkId,
              type: 'digital-goods',
              payment_settings: [
                {
                  type: 'payment_gateway',
                  payment_gateway: {
                    type: 'cashfree',
                    configuration_name: waPayConfig,
                  },
                },
              ],
              currency: 'INR',
              total_amount: { value: Math.round(amountNum * 100), offset: 100 },
              order: {
                status: 'pending',
                items: [
                  {
                    retailer_id: result.linkId,
                    name: params.description.slice(0, 60),
                    amount: { value: Math.round(amountNum * 100), offset: 100 },
                    quantity: 1,
                  },
                ],
                subtotal: { value: Math.round(amountNum * 100), offset: 100 },
              },
            },
          },
        },
      }).catch(async () => {
        await sendWhatsAppSmartMessage({
          tenantId: params.tenantId,
          customerId: params.customerId!,
          customText: `Hi ${firstName}, please complete your payment of *₹${amountNum.toLocaleString('en-IN')}* for *${params.description}* using this Cashfree link:\n${result.linkUrl}`,
        }).catch(() => {});
      });
    } else {
      await sendWhatsAppSmartMessage({
        tenantId: params.tenantId,
        customerId: params.customerId,
        customText: `Hi ${firstName}, please complete your payment of *₹${amountNum.toLocaleString('en-IN')}* for *${params.description}* using this Cashfree link:\n${result.linkUrl}`,
      }).catch(() => {});
    }
  }

  return result;
}

/**
 * 3. Mandatory Backend Order Status Verification (GET /pg/orders/{order_id})
 */
export async function verifyCashfreeOrderStatus(params: {
  tenantId: string;
  orderId: string;
  reconcileIfPaid?: boolean;
}) {
  const creds = await getCashfreeCredentials(params.tenantId);
  if (!creds.appId || !creds.secretKey) {
    throw new Error('Cashfree credentials not configured.');
  }

  const cleanOrderId = encodeURIComponent(params.orderId.trim());
  const [orderRes, paymentsRes] = await Promise.all([
    axios.get(`${creds.baseUrl}/orders/${cleanOrderId}`, {
      headers: cashfreeHeaders(creds),
      timeout: 8000,
    }),
    axios
      .get(`${creds.baseUrl}/orders/${cleanOrderId}/payments`, {
        headers: cashfreeHeaders(creds),
        timeout: 8000,
      })
      .catch(() => ({ data: [] })),
  ]);

  const order = orderRes.data;
  const orderTenantId = order?.order_tags?.tenantId ? String(order.order_tags.tenantId) : '';
  if (
    (orderTenantId && orderTenantId !== String(params.tenantId)) ||
    (!creds.usingTenantCredentials && orderTenantId !== String(params.tenantId))
  ) {
    throw new Error('Order does not belong to the active tenant.');
  }
  const payments = Array.isArray(paymentsRes.data) ? paymentsRes.data : [];
  const successPayment = payments.find((p: any) => p.payment_status === 'SUCCESS') || payments[0];

  let reconciliation: any = null;
  if (params.reconcileIfPaid && order?.order_status === 'PAID') {
    reconciliation = await reconcilePaidCashfreeTransaction({
      tenantId: params.tenantId,
      amountInRupees: Number(successPayment?.payment_amount || order.order_amount || 0),
      paymentId: String(successPayment?.cf_payment_id || order.order_id),
      orderId: order.order_id,
      method: successPayment?.payment_group || 'Cashfree',
      notes: order.order_tags || {},
      customerPhone: order.customer_details?.customer_phone,
    });
  }

  return {
    verified: order?.order_status === 'PAID',
    orderStatus: order?.order_status,
    orderAmount: order?.order_amount,
    orderCurrency: order?.order_currency || 'INR',
    order,
    payments,
    reconciliation,
  };
}

/**
 * 4. Cryptographic Webhook Signature Verification
 * Algorithm per Cashfree PG Webhooks v2025-01-01:
 *   signedPayload = x-webhook-timestamp + rawBodyString
 *   expected = Base64(HMAC_SHA256(signedPayload, secret))
 */
export function verifyCashfreeWebhookSignature(params: {
  rawBody: string | Buffer;
  signature: string;
  timestamp: string;
  secret: string;
}): boolean {
  const resolvedSecret = decryptSecret(params.secret);
  if (!params.rawBody || !params.signature || !params.timestamp || !resolvedSecret) {
    return false;
  }

  const tsRaw = Number(params.timestamp);
  if (!Number.isFinite(tsRaw) || tsRaw <= 0) {
    return false;
  }
  const tsMs = tsRaw > 1e12 ? tsRaw : tsRaw * 1000;
  // Cashfree retries slow/failed webhooks up to 30m+ after the first attempt
  if (Math.abs(Date.now() - tsMs) > 45 * 60 * 1000) {
    return false;
  }

  const rawBodyStr = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : String(params.rawBody);

  const signedPayload = `${params.timestamp}${rawBodyStr}`;
  const expectedSig = crypto
    .createHmac('sha256', resolvedSecret)
    .update(signedPayload)
    .digest('base64');

  const a = Buffer.from(expectedSig, 'utf8');
  const b = Buffer.from(String(params.signature).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function reconcilePaidCashfreeTransaction(params: {
  tenantId?: string;
  amountInRupees: number;
  paymentId: string;
  orderId?: string;
  method: string;
  notes: Record<string, any>;
  customerPhone?: string;
}) {
  let { tenantId } = params;
  const { amountInRupees, paymentId, orderId, method, notes, customerPhone } = params;
  const customerId = notes.customerId;
  const referenceId = String(notes.referenceId || orderId || '').trim();
  const explicitInvoiceId = String(notes.invoiceId || '').trim();
  const explicitBookingId = String(notes.bookingId || '').trim();
  const bookingType = String(notes.bookingType || '').trim();

  // 1. Reconcile Dental Invoice if matched
  let settledDentalInvoice: any = null;
  const dentalMatch =
    explicitInvoiceId.match(/^[a-fA-F0-9]{24}$/)?.[0] ||
    referenceId.match(/dental_(?:inst|inv)_([a-fA-F0-9]{24})/)?.[1];

  if (dentalMatch) {
    const invQuery: any = { _id: dentalMatch };
    if (tenantId) invQuery.tenantId = tenantId;
    const invoice = await DentalInvoice.findOne(invQuery);
    if (invoice) {
      if (!tenantId) tenantId = invoice.tenantId;
      const alreadyRecorded = (invoice.payments || []).some(
        (p: any) => p.transactionRef && p.transactionRef === paymentId
      );
      if (!alreadyRecorded && invoice.pendingDue > 0) {
        const applied = Math.min(Math.max(0, amountInRupees || invoice.pendingDue), invoice.pendingDue);
        if (applied > 0) {
          const mLow = method.toLowerCase();
          invoice.payments.push({
            amount: applied,
            mode: mLow.includes('card') ? 'card' : 'upi',
            transactionRef: paymentId,
            paidAt: new Date(),
          });
          const totalPaid = (invoice.payments || []).reduce((s: number, p: any) => s + (p.amount || 0), 0);
          invoice.paidAmount = Math.min(invoice.grandTotal, totalPaid);
          invoice.pendingDue = Math.max(0, invoice.grandTotal - invoice.paidAmount);
          invoice.status =
            invoice.paidAmount >= invoice.grandTotal && invoice.grandTotal > 0
              ? 'paid'
              : invoice.paidAmount > 0
              ? 'partial'
              : 'pending';
          await invoice.save();
        }
      }
      settledDentalInvoice = invoice;
    }
  }

  // 2. Reconcile Salon Invoice if matched
  let settledSalonInvoice: any = null;
  if (!settledDentalInvoice && (explicitInvoiceId || referenceId)) {
    const salonInvQuery: any = explicitInvoiceId.match(/^[a-fA-F0-9]{24}$/)
      ? { _id: explicitInvoiceId }
      : { invoiceId: referenceId };
    if (tenantId) salonInvQuery.tenantId = tenantId;
    const salonInvQueryObj = SalonInvoice.findOne(salonInvQuery);
    if (!tenantId) {
      salonInvQueryObj.setOptions({ controlPlaneBypass: true } as any);
    }
    const salonInv = await salonInvQueryObj;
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
    return { ignored: true, reason: 'Missing tenantId' };
  }

  // 3. Auto-confirm associated Appointment/Booking
  let confirmedBookingId: string | undefined;
  if (explicitBookingId && (bookingType === 'salon' || !bookingType)) {
    const salonAppt = await SalonAppointment.findOne({ _id: explicitBookingId, tenantId });
    if (salonAppt && ['pending', 'booked'].includes(salonAppt.status)) {
      salonAppt.status = 'confirmed';
      salonAppt.clientConfirmedAt = new Date();
      salonAppt.clientConfirmedVia = 'online';
      await salonAppt.save();
      confirmedBookingId = salonAppt._id.toString();
    }
  }
  if (!confirmedBookingId && explicitBookingId && (bookingType === 'dental' || !bookingType)) {
    const dentalAppt = await DentalAppointment.findOne({ _id: explicitBookingId, tenantId });
    if (dentalAppt && ['requested', 'pending', 'booked'].includes(dentalAppt.status)) {
      dentalAppt.status = 'confirmed';
      await dentalAppt.save();
      confirmedBookingId = dentalAppt._id.toString();
    }
  }

  // 3.5 Atomic (tenantId, paymentId) idempotency guard before customer notes, receipts, CAPI, workflows & SSE
  const normalizedPaymentId = String(paymentId || orderId || '').trim();
  const reconcileLockKey = normalizedPaymentId
    ? `cf:reconcile:${String(tenantId)}:${normalizedPaymentId}`
    : '';
  let reconcileLockToken: string | null = null;
  if (normalizedPaymentId) {
    const existingNote = await Message.findOne({
      tenantId,
      senderName: 'Cashfree Connector',
      $or: [
        { 'customData.cashfreePaymentId': normalizedPaymentId },
        { content: { $regex: `Reference:\\s*${escapeRegex(normalizedPaymentId)}(?:\\s|$)` } },
      ],
    })
      .select('_id')
      .lean();
    if (existingNote) {
      return {
        success: true,
        deduplicated: true,
        paymentId: normalizedPaymentId,
        amount: amountInRupees,
        confirmedBookingId,
      };
    }

    reconcileLockToken = await acquireLock(reconcileLockKey, 300);
    if (!reconcileLockToken) {
      return {
        success: true,
        deduplicated: true,
        paymentId: normalizedPaymentId,
        amount: amountInRupees,
        confirmedBookingId,
      };
    }
  }

  try {
    if (normalizedPaymentId && mongoose.connection.readyState === 1) {
      try {
        await CashfreePaymentMarker.create({
          tenantId: String(tenantId),
          paymentId: normalizedPaymentId,
          orderId: orderId ? String(orderId) : undefined,
        });
      } catch (dupErr: any) {
        if (dupErr?.code === 11000) {
          return {
            success: true,
            deduplicated: true,
            paymentId: normalizedPaymentId,
            amount: amountInRupees,
            confirmedBookingId,
          };
        }
        throw dupErr;
      }
    }

  // 4. Resolve Customer, generate PDF receipt, send WhatsApp confirmation & fire CAPI
  let customer =
    customerId && mongoose.Types.ObjectId.isValid(String(customerId))
      ? await Customer.findOne({ _id: customerId, tenantId })
      : settledDentalInvoice?.customerId &&
        mongoose.Types.ObjectId.isValid(String(settledDentalInvoice.customerId))
      ? await Customer.findOne({ _id: settledDentalInvoice.customerId, tenantId })
      : null;

  if (!customer && customerPhone) {
    const digits = String(customerPhone).replace(/[^0-9]/g, '');
    const normalizedPhone = digits.length === 10 ? `+91${digits}` : `+${digits}`;
    customer = await Customer.findOne({ tenantId, phone: normalizedPhone, isDeleted: { $ne: true } });
  }

  let pdfUrl: string | undefined;
  const invDoc = settledSalonInvoice || settledDentalInvoice;
  if (invDoc) {
    try {
      const tenantDoc = await Tenant.findById(tenantId).lean();
      const invRef = settledSalonInvoice ? settledSalonInvoice.invoiceId : settledDentalInvoice.invoiceNumber;
      const pdfRes = await generateAndStorePdfDocument({
        tenantId,
        businessName: tenantDoc?.name || 'Tharo Business',
        customerName: settledSalonInvoice ? settledSalonInvoice.clientName : settledDentalInvoice.patientName,
        customerPhone: settledSalonInvoice ? settledSalonInvoice.clientPhone : settledDentalInvoice.patientPhone,
        documentTitle: 'Payment Receipt',
        referenceNumber: invRef,
        date: new Date(),
        items: (invDoc.lineItems || []).map((li: any) => ({
          name: li.name || li.description || 'Service',
          quantity: li.quantity || 1,
          total: li.totalPrice || li.netAmount || li.unitPrice || amountInRupees,
        })),
        subtotal: invDoc.subtotal || invDoc.totalAmount || amountInRupees,
        grandTotal: invDoc.totalAmount || invDoc.grandTotal || amountInRupees,
        notes: `Paid via Cashfree (${paymentId})`,
      });
      pdfUrl = pdfRes.publicUrl;
    } catch (pdfErr: any) {
      console.warn('[Cashfree Webhook] PDF generation warning:', pdfErr.message);
    }
  }

  if (customer) {
    customer.leadStage = 'won';
    if (!Array.isArray(customer.tags)) {
      customer.tags = [];
    }
    if (!customer.tags.includes('Paid via Cashfree')) {
      customer.tags.push('Paid via Cashfree');
    }
    await customer.save();

    await Message.create({
      tenantId,
      customerId: customer._id,
      senderName: 'Cashfree Connector',
      senderType: 'system',
      direction: 'outbound',
      isInternalNote: true,
      messageType: 'text',
      status: 'sent',
      customData: {
        cashfreePaymentId: normalizedPaymentId || paymentId,
        ...(orderId ? { cashfreeOrderId: String(orderId) } : {}),
      },
      content: `✅ [Cashfree Payment Verified]\n• Amount: ₹${amountInRupees.toLocaleString('en-IN')}\n• Reference: ${paymentId}\n• Method: ${method}${
        settledSalonInvoice ? `\n• Invoice: ${settledSalonInvoice.invoiceId} (PAID)` : ''
      }${settledDentalInvoice ? `\n• Invoice: ${settledDentalInvoice.invoiceNumber} (${settledDentalInvoice.status.toUpperCase()})` : ''}${
        confirmedBookingId ? `\n• Booking Auto-Confirmed (${confirmedBookingId})` : ''
      }`,
    });

    const firstName = customer.name?.split(' ')[0] || 'there';
    const receiptMsg = `Hi ${firstName}! 🎉 We have received your payment of *₹${amountInRupees.toLocaleString(
      'en-IN'
    )}*.\n\n🧾 *Cashfree Ref:* ${paymentId}${
      confirmedBookingId ? `\n📅 *Booking Status:* Confirmed` : ''
    }\nThank you for choosing us!`;

    await sendWhatsAppSmartMessage({
      tenantId,
      customerId: customer._id.toString(),
      customText: receiptMsg,
      ...(pdfUrl ? { mediaUrl: pdfUrl, mediaType: 'document' as const } : {}),
    }).catch(() => {});

    // Meta CAPI Purchase Conversion
    const tenantForMeta = await Tenant.findById(tenantId).select('integrations.metaAds').lean();
    const metaPixelId = tenantForMeta?.integrations?.metaAds?.pixelId || process.env.META_PIXEL_ID;
    const metaAccessToken =
      decryptSecret(tenantForMeta?.integrations?.metaAds?.accessToken) || process.env.META_SYSTEM_USER_TOKEN;

    if (metaPixelId && metaAccessToken) {
      await sendMetaCAPIEvent({
        pixelId: metaPixelId,
        accessToken: metaAccessToken,
        eventName: 'Purchase',
        userPhone: customer.phone,
        userEmail: customer.email,
        leadId: customer.metaLeadId,
        value: amountInRupees,
        currency: 'INR',
        testEventCode: tenantForMeta?.integrations?.metaAds?.testEventCode || undefined,
        customData: {
          paymentGateway: 'Cashfree',
          paymentId,
          orderId,
        },
      }).catch(() => {});
    }

    const { triggerWorkflowsForEvent } = await import('../../core/automation/workflowEngine');
    await triggerWorkflowsForEvent(tenantId, 'payment_received', customer, {
      paymentAmount: amountInRupees,
      paymentId,
      gateway: 'cashfree',
    }).catch(() => {});
  }

  await broadcastRealtimeEvent(tenantId, 'payment:reconciled', {
    gateway: 'cashfree',
    paymentId,
    orderId,
    amount: amountInRupees,
    customerId: customer?._id?.toString(),
    confirmedBookingId,
    pdfUrl,
  });

    return {
      success: true,
      paymentId,
      amount: amountInRupees,
      confirmedBookingId,
      pdfUrl,
    };
  } finally {
    if (reconcileLockToken && reconcileLockKey) {
      await releaseLock(reconcileLockKey, reconcileLockToken).catch(() => {});
    }
  }
}

/**
 * 5. Process Verified Inbound Cashfree Webhook Event
 */
export async function processCashfreeWebhook(
  eventData: any,
  opts?: { verifiedTenantId?: string; idempotencyKey?: string }
) {
  const type = String(eventData?.type || '').toUpperCase();
  const data = eventData?.data || {};

  if (type === 'PAYMENT_LINK_EVENT') {
    const linkStatus = String(data.link_status || '').toUpperCase();
    if (linkStatus !== 'PAID' && linkStatus !== 'PARTIALLY_PAID') {
      return { ignored: true, reason: `PAYMENT_LINK_EVENT status ${linkStatus}` };
    }
    const notes = data.link_notes || {};
    return reconcilePaidCashfreeTransaction({
      tenantId: opts?.verifiedTenantId || notes.tenantId,
      amountInRupees: Number(data.link_amount_paid || data.order?.order_amount || data.link_amount || 0),
      paymentId: String(data.order?.transaction_id || data.cf_link_id || data.link_id || `cf_${Date.now()}`),
      orderId: data.order?.order_id || data.link_id,
      method: 'Payment Link',
      notes,
      customerPhone: data.customer_details?.customer_phone,
    });
  }

  if (type === 'PAYMENT_SUCCESS_WEBHOOK') {
    const payment = data.payment || {};
    const order = data.order || {};
    const cust = data.customer_details || {};
    const notes = order.order_tags || {};
    const tenantId = opts?.verifiedTenantId || notes.tenantId;
    const orderId = order.order_id;
    const paymentStatus = String(payment.payment_status || '').toUpperCase();

    if (paymentStatus && paymentStatus !== 'SUCCESS') {
      return { ignored: true, reason: `Ignoring non-success payment_status: ${paymentStatus}` };
    }

    // Authoritative backend verification via GET /orders/{order_id}
    if (tenantId && orderId) {
      const creds = await getCashfreeCredentials(tenantId);
      if (creds.appId && creds.secretKey) {
        const check = await verifyCashfreeOrderStatus({
          tenantId,
          orderId,
          reconcileIfPaid: true,
        });
        return check.reconciliation || { success: true, verified: check.verified, orderStatus: check.orderStatus };
      }
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Cashfree credentials missing in production for server-to-server order verification.');
      }
    }

    return reconcilePaidCashfreeTransaction({
      tenantId,
      amountInRupees: Number(payment.payment_amount || order.order_amount || 0),
      paymentId: String(payment.cf_payment_id || orderId || `cf_${Date.now()}`),
      orderId,
      method: String(payment.payment_group || payment.payment_method ? 'Cashfree' : 'UPI/Card'),
      notes,
      customerPhone: cust.customer_phone,
    });
  }

  if (
    (type === 'PAYMENT_FAILED_WEBHOOK' || type === 'PAYMENT_USER_DROPPED_WEBHOOK') &&
    (opts?.verifiedTenantId || data.order?.order_tags?.tenantId)
  ) {
    const tid = opts?.verifiedTenantId || data.order?.order_tags?.tenantId;
    await broadcastRealtimeEvent(tid, type === 'PAYMENT_USER_DROPPED_WEBHOOK' ? 'payment:dropped' : 'payment:failed', {
      gateway: 'cashfree',
      orderId: data.order?.order_id,
      reason:
        data.error_details?.error_description ||
        (type === 'PAYMENT_USER_DROPPED_WEBHOOK' ? 'Customer closed checkout before completing payment' : 'Payment failed'),
    });
    return { success: true, recordedFailure: true, eventType: type };
  }

  if (type === 'REFUND_STATUS_WEBHOOK') {
    const refund = data.refund || {};
    const tid = opts?.verifiedTenantId || data.order?.order_tags?.tenantId;
    const refundStatus = String(refund.refund_status || '').toUpperCase();
    if (tid) {
      await broadcastRealtimeEvent(tid, 'payment:refund_status', {
        gateway: 'cashfree',
        orderId: refund.order_id || data.order?.order_id,
        refundId: refund.refund_id || refund.cf_refund_id,
        refundAmount: Number(refund.refund_amount || 0),
        refundStatus,
      }).catch(() => {});
    }
    return { success: true, refundStatus, orderId: refund.order_id };
  }

  return { ignored: true, reason: `Unhandled Cashfree event type: ${type}` };
}
