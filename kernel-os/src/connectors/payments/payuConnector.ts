import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { decryptSecret } from '../../core/security/secretCrypto';

export interface IPayuLinkRequest {
  tenantId: string;
  customerId?: string;
  amount: number;
  description?: string;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  invoiceId?: string;
  bookingId?: string;
  successUrl?: string;
  failureUrl?: string;
  notifyViaWhatsApp?: boolean;
}

export interface IPayuLinkResponse {
  txnid: string;
  checkoutUrl: string;
  hash: string;
  params: Record<string, string>;
  amount: number;
  currency: string;
  status: string;
}

export async function getPayuCredentials(tenantId: string) {
  const tenant = await Tenant.findById(tenantId);
  const payu = tenant?.paymentGateways?.payu;
  const environment: 'sandbox' | 'production' =
    payu?.environment === 'production' ||
    (!payu?.environment && process.env.PAYU_ENV === 'production')
      ? 'production'
      : 'sandbox';
  const merchantKey = payu?.merchantKey || process.env.PAYU_MERCHANT_KEY || '';
  const merchantSalt = decryptSecret(payu?.merchantSalt) || process.env.PAYU_MERCHANT_SALT || '';
  const checkoutEndpoint =
    environment === 'production'
      ? 'https://secure.payu.in/_payment'
      : 'https://test.payu.in/_payment';
  return { tenant, environment, merchantKey, merchantSalt, checkoutEndpoint };
}

/**
 * Computes PayU India SHA-512 request hash:
 *   sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||salt)
 */
export function computePayuRequestHash(fields: {
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  udf5?: string;
  salt: string;
}): string {
  const seq = [
    fields.key,
    fields.txnid,
    fields.amount,
    fields.productinfo,
    fields.firstname,
    fields.email,
    fields.udf1 || '',
    fields.udf2 || '',
    fields.udf3 || '',
    fields.udf4 || '',
    fields.udf5 || '',
    '',
    '',
    '',
    '',
    '',
    fields.salt,
  ].join('|');
  return crypto.createHash('sha512').update(seq).digest('hex');
}

/**
 * Verifies PayU India SHA-512 webhook / response reverse hash:
 *   sha512(salt|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key)
 */
export function verifyPayuWebhookHash(
  payload: Record<string, any>,
  salt: string
): boolean {
  const providedHash = String(payload?.hash || '').trim().toLowerCase();
  const key = String(payload?.key || '').trim();
  const txnid = String(payload?.txnid || '').trim();
  const status = String(payload?.status || '').trim();
  if (!providedHash || !key || !txnid || !status || !salt) return false;

  const additionalCharges = payload?.additionalCharges
    ? `${String(payload.additionalCharges).trim()}|`
    : '';

  const seq = `${additionalCharges}${[
    salt,
    status,
    '',
    '',
    '',
    '',
    '',
    String(payload?.udf5 || ''),
    String(payload?.udf4 || ''),
    String(payload?.udf3 || ''),
    String(payload?.udf2 || ''),
    String(payload?.udf1 || ''),
    String(payload?.email || ''),
    String(payload?.firstname || ''),
    String(payload?.productinfo || ''),
    String(payload?.amount || ''),
    txnid,
    key,
  ].join('|')}`;

  const expected = crypto.createHash('sha512').update(seq).digest('hex').toLowerCase();
  try {
    return (
      providedHash.length === expected.length &&
      crypto.timingSafeEqual(Buffer.from(providedHash, 'utf8'), Buffer.from(expected, 'utf8'))
    );
  } catch {
    return false;
  }
}

/**
 * Builds a signed PayU India Hosted Checkout payload & payment URL (+ optional WhatsApp send).
 */
export async function createPayuPaymentLink(
  params: IPayuLinkRequest
): Promise<IPayuLinkResponse> {
  const {
    tenantId,
    customerId,
    amount,
    description = 'Salon Service Payment',
    customerName,
    customerPhone,
    customerEmail,
    invoiceId,
    bookingId,
    successUrl,
    failureUrl,
    notifyViaWhatsApp = true,
  } = params;

  const { tenant, merchantKey, merchantSalt, checkoutEndpoint } = await getPayuCredentials(tenantId);
  if (!merchantKey || !merchantSalt) {
    throw new Error('PayU India credentials (merchantKey and merchantSalt) are not configured.');
  }

  let resolvedPhone = customerPhone;
  let resolvedName = customerName;
  let resolvedEmail = customerEmail;
  if (customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
    const customer = await Customer.findOne({ _id: customerId, tenantId }).lean();
    if (customer) {
      if (!resolvedPhone) resolvedPhone = (customer as any).phone;
      if (!resolvedName) resolvedName = (customer as any).name;
      if (!resolvedEmail) resolvedEmail = (customer as any).email;
    }
  }

  const txnid = `PAYU_${tenantId.slice(-6)}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const formattedAmount = Number(amount || 0).toFixed(2);
  const firstname = (resolvedName || 'Guest').trim().slice(0, 60);
  const email = (resolvedEmail || 'guest@tharo.tech').trim();
  const productinfo = description.trim().slice(0, 100);
  const udf1 = String(tenantId);
  const udf2 = String(invoiceId || '');
  const udf3 = String(bookingId || '');
  const udf4 = String(customerId || '');

  const hash = computePayuRequestHash({
    key: merchantKey,
    txnid,
    amount: formattedAmount,
    productinfo,
    firstname,
    email,
    udf1,
    udf2,
    udf3,
    udf4,
    salt: merchantSalt,
  });

  const publicAppUrl = (process.env.PUBLIC_APP_URL || 'https://salon.tharo.tech').replace(/\/+$/, '');
  const backendBase = (process.env.BACKEND_PUBLIC_URL || process.env.API_BASE_URL || 'https://api.tharo.tech').replace(/\/+$/, '');
  const surl = successUrl || `${backendBase}/api/payments/payu/webhook/${encodeURIComponent(tenantId)}`;
  const furl = failureUrl || `${publicAppUrl}/pay/salon/${invoiceId || txnid}?status=failed`;

  const formParams: Record<string, string> = {
    key: merchantKey,
    txnid,
    amount: formattedAmount,
    productinfo,
    firstname,
    email,
    phone: resolvedPhone ? resolvedPhone.replace(/[^0-9]/g, '').slice(-10) : '',
    surl,
    furl,
    udf1,
    udf2,
    udf3,
    udf4,
    hash,
  };

  const checkoutUrl = `${checkoutEndpoint}?${new URLSearchParams(formParams).toString()}`;

  if (notifyViaWhatsApp && customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
    try {
      const shareUrl = invoiceId
        ? `${publicAppUrl}/pay/salon/${invoiceId}`
        : checkoutUrl;
      const whatsappMsg = `Hi ${firstname}, please complete your payment of ₹${Number(amount).toLocaleString('en-IN')} for ${productinfo} via PayU: ${shareUrl}`;
      await sendWhatsAppSmartMessage({
        tenantId,
        customerId,
        customText: whatsappMsg,
      });
      await Message.create({
        tenantId,
        customerId,
        phoneNumberId: (tenant as any)?.channels?.find((c: any) => c.isDefault)?.phoneNumberId || 'default',
        direction: 'outbound',
        senderType: 'system',
        senderName: 'PayU Checkout',
        messageType: 'text',
        content: `Sent PayU payment link (₹${Number(amount).toLocaleString('en-IN')}): ${shareUrl}`,
        status: 'sent',
      });
    } catch {
      // Non-fatal notification failure
    }
  }

  return {
    txnid,
    checkoutUrl,
    hash,
    params: formParams,
    amount: Number(amount),
    currency: 'INR',
    status: 'created',
  };
}
