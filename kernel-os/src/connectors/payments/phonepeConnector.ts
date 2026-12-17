import crypto from 'node:crypto';
import mongoose from 'mongoose';
import Tenant from '../../core/tenant/Tenant';
import Customer from '../../core/messaging/Customer';
import Message from '../../core/messaging/Message';
import { sendWhatsAppSmartMessage } from '../../core/messaging/smartInterceptor';
import { decryptSecret } from '../../core/security/secretCrypto';
import { safeAxiosRequest } from '../../core/security/safeHttpClient';

const PHONEPE_SANDBOX_BASE = 'https://api-preprod.phonepe.com/apis/pg-sandbox';
const PHONEPE_PROD_BASE = 'https://api.phonepe.com/apis/hermes';

export interface IPhonePeLinkRequest {
  tenantId: string;
  customerId?: string;
  amount: number; // Amount in INR (e.g. 1500)
  description?: string;
  customerName?: string;
  customerPhone?: string;
  invoiceId?: string;
  bookingId?: string;
  redirectUrl?: string;
  notifyViaWhatsApp?: boolean;
}

export interface IPhonePeLinkResponse {
  merchantTransactionId: string;
  paymentUrl: string;
  amount: number;
  currency: string;
  status: string;
}

export async function getPhonePeCredentials(tenantId: string) {
  const tenant = await Tenant.findById(tenantId);
  const pp = tenant?.paymentGateways?.phonepe;
  const environment: 'sandbox' | 'production' =
    pp?.environment === 'production' ||
    (!pp?.environment && process.env.PHONEPE_ENV === 'production')
      ? 'production'
      : 'sandbox';
  const merchantId = pp?.merchantId || process.env.PHONEPE_MERCHANT_ID || '';
  const saltKey = decryptSecret(pp?.saltKey) || process.env.PHONEPE_SALT_KEY || '';
  const saltIndex = String(pp?.saltIndex || process.env.PHONEPE_SALT_INDEX || '1').trim() || '1';
  const baseUrl = environment === 'production' ? PHONEPE_PROD_BASE : PHONEPE_SANDBOX_BASE;
  return { tenant, environment, merchantId, saltKey, saltIndex, baseUrl };
}

export function computePhonePeXVerify(base64Payload: string, apiPath: string, saltKey: string, saltIndex = '1'): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${base64Payload}${apiPath}${saltKey}`)
    .digest('hex');
  return `${hash}###${saltIndex}`;
}

/**
 * Verifies PhonePe server-to-server callback `X-VERIFY` header:
 *   sha256(base64Response + saltKey) + "###" + saltIndex
 */
export function verifyPhonePeWebhookSignature(
  xVerifyHeader: string,
  base64Response: string,
  saltKey: string,
  expectedSaltIndex?: string
): boolean {
  if (!xVerifyHeader || !base64Response || !saltKey) return false;
  const parts = String(xVerifyHeader).trim().split('###');
  if (parts.length !== 2) return false;
  const [providedHash, providedIdx] = parts;
  if (expectedSaltIndex && providedIdx !== expectedSaltIndex) return false;
  const idx = providedIdx || expectedSaltIndex || '1';
  const expectedHash = crypto
    .createHash('sha256')
    .update(`${base64Response}${saltKey}`)
    .digest('hex');
  const expectedFull = `${expectedHash}###${idx}`;
  const providedFull = `${providedHash}###${idx}`;
  try {
    return (
      providedFull.length === expectedFull.length &&
      crypto.timingSafeEqual(Buffer.from(providedFull, 'utf8'), Buffer.from(expectedFull, 'utf8'))
    );
  } catch {
    return false;
  }
}

/**
 * Initiates a PhonePe PG v1 Standard Checkout payment link (`POST /pg/v1/pay`)
 */
export async function createPhonePePaymentLink(
  params: IPhonePeLinkRequest
): Promise<IPhonePeLinkResponse> {
  const {
    tenantId,
    customerId,
    amount,
    description = 'Salon Payment',
    customerName,
    customerPhone,
    invoiceId,
    bookingId,
    redirectUrl,
    notifyViaWhatsApp = true,
  } = params;

  const { tenant, merchantId, saltKey, saltIndex, baseUrl } = await getPhonePeCredentials(tenantId);
  if (!merchantId || !saltKey) {
    throw new Error('PhonePe PG credentials (merchantId and saltKey) are not configured.');
  }

  let resolvedPhone = customerPhone;
  let resolvedName = customerName;
  if (customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
    const customer = await Customer.findOne({ _id: customerId, tenantId }).lean();
    if (customer) {
      if (!resolvedPhone) resolvedPhone = (customer as any).phone;
      if (!resolvedName) resolvedName = (customer as any).name;
    }
  }

  const txSuffix = crypto.randomBytes(4).toString('hex');
  const merchantTransactionId = `PP_${tenantId.slice(-6)}_${Date.now()}_${txSuffix}`.slice(0, 38);
  const amountPaise = Math.max(100, Math.round(Number(amount || 0) * 100));

  const publicAppUrl = (process.env.PUBLIC_APP_URL || 'https://salon.tharo.tech').replace(/\/+$/, '');
  const backendBase = (process.env.BACKEND_PUBLIC_URL || process.env.API_BASE_URL || 'https://api.tharo.tech').replace(/\/+$/, '');

  const payloadObj = {
    merchantId,
    merchantTransactionId,
    merchantUserId: customerId || `CUST_${tenantId.slice(-8)}`,
    amount: amountPaise,
    redirectUrl: redirectUrl || `${publicAppUrl}/pay/salon/${invoiceId || merchantTransactionId}`,
    redirectMode: 'REDIRECT',
    callbackUrl: `${backendBase}/api/payments/phonepe/webhook/${encodeURIComponent(tenantId)}`,
    mobileNumber: resolvedPhone ? resolvedPhone.replace(/[^0-9]/g, '').slice(-10) : undefined,
    paymentInstrument: {
      type: 'PAY_PAGE',
    },
    ...(invoiceId || bookingId
      ? {
          metadata: {
            tenantId,
            customerId: customerId || '',
            invoiceId: invoiceId || '',
            bookingId: bookingId || '',
          },
        }
      : {}),
  };

  const base64Payload = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64');
  const xVerify = computePhonePeXVerify(base64Payload, '/pg/v1/pay', saltKey, saltIndex);

  const response = await safeAxiosRequest<any>(`${baseUrl}/pg/v1/pay`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-VERIFY': xVerify,
      'X-MERCHANT-ID': merchantId,
    },
    data: { request: base64Payload },
    timeout: 10000,
  });

  const paymentUrl =
    response.data?.data?.instrumentResponse?.redirectInfo?.url ||
    response.data?.data?.redirectInfo?.url ||
    '';
  if (!paymentUrl) {
    throw new Error(response.data?.message || 'PhonePe did not return a checkout URL.');
  }

  if (notifyViaWhatsApp && customerId && mongoose.Types.ObjectId.isValid(String(customerId))) {
    try {
      const whatsappMsg = `Hi ${resolvedName || 'there'}, please complete your payment of ₹${Number(amount).toLocaleString('en-IN')} for ${description} via PhonePe: ${paymentUrl}`;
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
        senderName: 'PhonePe Checkout',
        messageType: 'text',
        content: `Sent PhonePe payment link (₹${Number(amount).toLocaleString('en-IN')}): ${paymentUrl}`,
        status: 'sent',
      });
    } catch {
      // Non-fatal notification failure
    }
  }

  return {
    merchantTransactionId,
    paymentUrl,
    amount: Number(amount),
    currency: 'INR',
    status: String(response.data?.code || 'PAYMENT_INITIATED'),
  };
}

export function decodePhonePeWebhookPayload(base64Response: string): {
  success: boolean;
  code: string;
  merchantTransactionId: string;
  transactionId: string;
  amountInr: number;
  state: string;
} {
  const decodedJson = JSON.parse(Buffer.from(base64Response, 'base64').toString('utf8'));
  const data = decodedJson?.data || {};
  return {
    success: Boolean(decodedJson?.success && (decodedJson?.code === 'PAYMENT_SUCCESS' || data?.state === 'COMPLETED')),
    code: String(decodedJson?.code || ''),
    merchantTransactionId: String(data?.merchantTransactionId || ''),
    transactionId: String(data?.transactionId || data?.merchantTransactionId || ''),
    amountInr: Number(data?.amount || 0) / 100,
    state: String(data?.state || ''),
  };
}
