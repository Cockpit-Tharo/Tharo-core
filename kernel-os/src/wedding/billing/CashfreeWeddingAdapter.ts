import axios from 'axios';
import crypto from 'node:crypto';
import type { WeddingCashfreeEnvMode } from '../models/WeddingPaymentOrder';

export const WEDDING_CASHFREE_API_VERSION = '2026-01-01';
const SANDBOX_PG_BASE = 'https://sandbox.cashfree.com/pg';
const PRODUCTION_PG_BASE = 'https://api.cashfree.com/pg';

export interface WeddingCashfreeConfig {
  mode: WeddingCashfreeEnvMode;
  clientId: string;
  clientSecret: string;
  webhookSecret: string;
  pgBase: string;
  configured: boolean;
}

export function getWeddingCashfreeConfig(): WeddingCashfreeConfig {
  const rawEnv = String(process.env.CASHFREE_ENV || 'SANDBOX').trim().toUpperCase();
  const mode: WeddingCashfreeEnvMode =
    rawEnv === 'MOCK' ? 'mock' : rawEnv === 'PRODUCTION' ? 'production' : 'sandbox';
  const clientId = (process.env.CASHFREE_CLIENT_ID || process.env.CASHFREE_APP_ID || '').trim();
  const clientSecret = (
    process.env.CASHFREE_CLIENT_SECRET ||
    process.env.CASHFREE_SECRET_KEY ||
    ''
  ).trim();
  const webhookSecret = (process.env.CASHFREE_WEBHOOK_SECRET || clientSecret).trim();
  const pgBase = mode === 'production' ? PRODUCTION_PG_BASE : SANDBOX_PG_BASE;

  return {
    mode,
    clientId,
    clientSecret,
    webhookSecret,
    pgBase,
    configured: mode === 'mock' ? true : Boolean(clientId && clientSecret),
  };
}

/**
 * Generates a Cashfree-compliant order_id (strictly 3–45 chars `[A-Za-z0-9_-]`).
 */
export function generateWeddingCashfreeOrderId(): string {
  const id = `wed_ord_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  return id.slice(0, 45);
}

/**
 * Verifies Cashfree webhook raw-body HMAC-SHA256 signature:
 * `Base64(HMAC-SHA256(x-webhook-timestamp + rawBody, secret))`.
 */
export function verifyWeddingCashfreeWebhookSignature(params: {
  rawBody: Buffer | string;
  timestamp: string;
  signature: string;
  secret?: string;
  nowMs?: number;
}): boolean {
  const resolvedSecret = (params.secret ?? getWeddingCashfreeConfig().webhookSecret).trim();
  const signature = String(params.signature || '').trim();
  const timestamp = String(params.timestamp || '').trim();
  if (!resolvedSecret || !signature || !timestamp || !params.rawBody) {
    return false;
  }

  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return false;
  }
  const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
  const currentMs = params.nowMs ?? Date.now();
  if (Math.abs(currentMs - tsMs) > 45 * 60 * 1000) {
    return false;
  }

  const rawBodyStr = Buffer.isBuffer(params.rawBody)
    ? params.rawBody.toString('utf8')
    : String(params.rawBody);
  if (!rawBodyStr) return false;

  const expectedSig = crypto
    .createHmac('sha256', resolvedSecret)
    .update(`${timestamp}${rawBodyStr}`, 'utf8')
    .digest('base64');

  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  const providedBuf = Buffer.from(signature, 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export interface CreateCashfreeOrderInput {
  orderId: string;
  amountInr: number;
  currency?: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  customerPhone?: string;
  returnUrl: string;
  notifyUrl?: string;
  orderExpiryTimeIso: string;
  orderNote: string;
  orderTags: Record<string, string>;
  idempotencyKey: string;
}

export interface CreateCashfreeOrderResult {
  orderId: string;
  cfOrderId: string;
  paymentSessionId: string;
  orderStatus: string;
  cashfreeEnv: WeddingCashfreeEnvMode;
}

export interface CashfreeOrderLookupResult {
  orderId: string;
  cfOrderId?: string;
  orderStatus: 'ACTIVE' | 'PAID' | 'EXPIRED' | 'TERMINATED' | string;
  orderAmountInr?: number;
  cfPaymentId?: string;
  failureReason?: string;
}

interface MockCashfreeOrderRecord {
  orderId: string;
  cfOrderId: string;
  paymentSessionId: string;
  orderAmountInr: number;
  orderStatus: string;
  cfPaymentId?: string;
  failureReason?: string;
}

const mockOrdersStore = new Map<string, MockCashfreeOrderRecord>();

export function setMockWeddingCashfreeOrderState(
  orderId: string,
  patch: Partial<MockCashfreeOrderRecord>
): void {
  const existing = mockOrdersStore.get(orderId) || {
    orderId,
    cfOrderId: `cf_mock_${orderId}`,
    paymentSessionId: `session_mock_${orderId}`,
    orderAmountInr: 0,
    orderStatus: 'ACTIVE',
  };
  mockOrdersStore.set(orderId, { ...existing, ...patch });
}

export function getMockWeddingCashfreeOrderState(
  orderId: string
): MockCashfreeOrderRecord | undefined {
  return mockOrdersStore.get(orderId);
}

export function clearMockWeddingCashfreeOrders(): void {
  mockOrdersStore.clear();
}

export const MockCashfreeWeddingAdapter = {
  async createOrder(input: CreateCashfreeOrderInput): Promise<CreateCashfreeOrderResult> {
    const cfOrderId = `cf_mock_${crypto.randomBytes(6).toString('hex')}`;
    const paymentSessionId = `session_mock_${input.orderId}`;
    mockOrdersStore.set(input.orderId, {
      orderId: input.orderId,
      cfOrderId,
      paymentSessionId,
      orderAmountInr: Number(input.amountInr.toFixed(2)),
      orderStatus: 'ACTIVE',
    });
    return {
      orderId: input.orderId,
      cfOrderId,
      paymentSessionId,
      orderStatus: 'ACTIVE',
      cashfreeEnv: 'mock',
    };
  },

  async getOrder(orderId: string): Promise<CashfreeOrderLookupResult> {
    const rec = mockOrdersStore.get(orderId);
    if (!rec) {
      return {
        orderId,
        orderStatus: 'ACTIVE',
      };
    }
    return {
      orderId: rec.orderId,
      cfOrderId: rec.cfOrderId,
      orderStatus: rec.orderStatus,
      orderAmountInr: rec.orderAmountInr,
      cfPaymentId: rec.cfPaymentId,
      failureReason: rec.failureReason,
    };
  },
};

export async function createWeddingCashfreeOrder(
  input: CreateCashfreeOrderInput
): Promise<CreateCashfreeOrderResult> {
  const cfg = getWeddingCashfreeConfig();
  if (cfg.mode === 'mock') {
    return MockCashfreeWeddingAdapter.createOrder(input);
  }
  if (!cfg.clientId || !cfg.clientSecret) {
    const err: any = new Error(
      'Cashfree PG credentials (CASHFREE_CLIENT_ID / CASHFREE_CLIENT_SECRET) are not configured.'
    );
    err.status = 503;
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const cleanPhone =
    String(input.customerPhone || '9999999999')
      .replace(/[^0-9]/g, '')
      .slice(-10) || '9999999999';

  const requestId = `wed_req_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const res = await axios.post(
    `${cfg.pgBase}/orders`,
    {
      order_id: input.orderId,
      order_amount: Number(input.amountInr.toFixed(2)),
      order_currency: input.currency || 'INR',
      order_expiry_time: input.orderExpiryTimeIso,
      customer_details: {
        customer_id: input.customerId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 48),
        customer_name: String(input.customerName || 'Wedding Planner').slice(0, 80),
        ...(input.customerEmail ? { customer_email: input.customerEmail } : {}),
        customer_phone: cleanPhone,
      },
      order_meta: {
        return_url: input.returnUrl,
        ...(input.notifyUrl && input.notifyUrl.startsWith('https://')
          ? { notify_url: input.notifyUrl }
          : {}),
      },
      order_tags: input.orderTags,
      order_note: input.orderNote.slice(0, 200),
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'x-api-version': WEDDING_CASHFREE_API_VERSION,
        'x-client-id': cfg.clientId,
        'x-client-secret': cfg.clientSecret,
        'x-idempotency-key': input.idempotencyKey,
        'x-request-id': requestId,
      },
      timeout: 12000,
    }
  );

  const paymentSessionId = String(res.data?.payment_session_id || '').trim();
  if (!paymentSessionId) {
    throw new Error('Cashfree did not return a payment_session_id.');
  }

  return {
    orderId: String(res.data?.order_id || input.orderId),
    cfOrderId: String(res.data?.cf_order_id || ''),
    paymentSessionId,
    orderStatus: String(res.data?.order_status || 'ACTIVE'),
    cashfreeEnv: cfg.mode,
  };
}

export async function getWeddingCashfreeOrder(
  orderId: string
): Promise<CashfreeOrderLookupResult> {
  const cfg = getWeddingCashfreeConfig();
  if (cfg.mode === 'mock') {
    return MockCashfreeWeddingAdapter.getOrder(orderId);
  }
  if (!cfg.clientId || !cfg.clientSecret) {
    const err: any = new Error(
      'Cashfree PG credentials (CASHFREE_CLIENT_ID / CASHFREE_CLIENT_SECRET) are not configured.'
    );
    err.status = 503;
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const requestId = `wed_get_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const headers = {
    'x-api-version': WEDDING_CASHFREE_API_VERSION,
    'x-client-id': cfg.clientId,
    'x-client-secret': cfg.clientSecret,
    'x-request-id': requestId,
  };

  const orderRes = await axios.get(`${cfg.pgBase}/orders/${encodeURIComponent(orderId)}`, {
    headers,
    timeout: 10000,
  });
  const orderStatus = String(orderRes.data?.order_status || 'ACTIVE').toUpperCase();
  const cfOrderId = orderRes.data?.cf_order_id ? String(orderRes.data.cf_order_id) : undefined;
  const orderAmountInr =
    orderRes.data?.order_amount !== undefined ? Number(orderRes.data.order_amount) : undefined;

  let cfPaymentId: string | undefined;
  let failureReason: string | undefined;

  if (orderStatus === 'PAID') {
    const payRes = await axios
      .get(`${cfg.pgBase}/orders/${encodeURIComponent(orderId)}/payments`, {
        headers,
        timeout: 10000,
      })
      .catch(() => null);
    const payments = Array.isArray(payRes?.data) ? payRes.data : [];
    const successPayment = payments.find(
      (p: any) => String(p?.payment_status || '').toUpperCase() === 'SUCCESS'
    );
    if (successPayment?.cf_payment_id) {
      cfPaymentId = String(successPayment.cf_payment_id);
    }
  } else if (orderStatus === 'TERMINATED' || orderStatus === 'EXPIRED') {
    failureReason = `Order status reported by Cashfree: ${orderStatus}`;
  }

  return {
    orderId,
    cfOrderId,
    orderStatus,
    orderAmountInr,
    cfPaymentId,
    failureReason,
  };
}
