import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'cf-phase2-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'cf-phase2-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'cf-phase2-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'cf-phase2-connector-key-32chars!!';
process.env.CASHFREE_APP_ID = 'TEST_THARO_PHASE2_APP';
process.env.CASHFREE_SECRET_KEY = 'cf_phase2_secret_key_for_tests_32ch';
process.env.CASHFREE_WEBHOOK_SECRET = 'cf_phase2_webhook_secret_32chars!!';
process.env.CASHFREE_ENV = 'sandbox';
process.env.APP_BASE_URL = 'https://salon.tharo.tech';
process.env.PUBLIC_BACKEND_URL = 'https://api.tharo.tech';

import { app } from '../server';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import Tenant from '../core/tenant/Tenant';
import SaasCheckoutOrder from '../core/billing/SaasCheckoutOrder';
import SalonInvoice from '../models/salon/SalonInvoice';
import SalonClient from '../models/salon/SalonClient';
import { signAccessToken } from '../core/auth/authService';
import { signPublicLinkToken } from '../core/security/publicLinkToken';
import {
  createCashfreeOrder,
  getCashfreeCredentials,
  verifyCashfreeOrderStatus,
  verifyCashfreeWebhookSignature,
} from '../connectors/payments/cashfreeConnector';
import { onPaymentConfirmed } from '../core/billing/zeroGlueLoopService';
import { disconnectRedis } from '../core/resilience/redisClient';

function signCfWebhook(rawBody: string, timestamp: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}${rawBody}`).digest('base64');
}

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined
      ? { body: typeof body === 'string' ? body : JSON.stringify(body) }
      : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function run() {
  console.log('🧪 Starting Cashfree PG Billing, Add-Ons, Webhooks & Security Tests (Phase 2)...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
    Tenant.syncIndexes(),
    SaasCheckoutOrder.syncIndexes(),
  ]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const origPost = axios.post.bind(axios);
  const origGet = axios.get.bind(axios);
  const mockOrders: Record<
    string,
    { amount: number; status: 'ACTIVE' | 'PAID'; tags: Record<string, string>; paymentId: string; payload?: any }
  > = {};

  (axios as any).post = async (url: string, payload: any, config?: any) => {
    if (typeof url === 'string' && url.includes('cashfree.com/pg/orders')) {
      const oid = String(payload.order_id);
      mockOrders[oid] = {
        amount: Number(payload.order_amount),
        status: 'ACTIVE',
        tags: payload.order_tags || {},
        paymentId: `cf_pay_${oid.slice(-8)}`,
        payload,
      };
      return {
        status: 200,
        data: {
          cf_order_id: 990001,
          order_id: oid,
          order_status: 'ACTIVE',
          payment_session_id: `session_${oid}`,
        },
      };
    }
    return origPost(url, payload, config);
  };

  (axios as any).get = async (url: string, config?: any) => {
    if (typeof url === 'string' && url.includes('cashfree.com/pg/orders/')) {
      const cleanUrl = url.split('?')[0];
      const parts = cleanUrl.split('/pg/orders/')[1]?.split('/') || [];
      const oid = decodeURIComponent(parts[0] || '');
      const rec = mockOrders[oid];
      if (!rec) {
        const e: any = new Error('Order not found');
        e.response = { status: 404, data: { message: 'Order not found' } };
        throw e;
      }
      if (parts[1] === 'payments') {
        return {
          status: 200,
          data:
            rec.status === 'PAID'
              ? [{ cf_payment_id: rec.paymentId, payment_status: 'SUCCESS', payment_amount: rec.amount, payment_group: 'upi' }]
              : [],
        };
      }
      return {
        status: 200,
        data: {
          cf_order_id: 990001,
          order_id: oid,
          order_amount: rec.amount,
          order_currency: 'INR',
          order_status: rec.status,
          order_tags: rec.tags,
          customer_details: { customer_phone: '9999999999' },
        },
      };
    }
    return origGet(url, config);
  };

  try {
    // 1. Seed Owner + Staff + Basic Salon Tenant
    const ownerUser: any = await User.create({
      name: 'Priya Salon Owner',
      email: 'priya-cf@tharo.test',
      passwordHash: 'hashed_placeholder',
      role: 'SUPER_ADMIN',
      primaryMobile: '9167672850',
      isActive: true,
    });
    const staffUser: any = await User.create({
      name: 'Ravi Receptionist',
      email: 'ravi-cf@tharo.test',
      passwordHash: 'hashed_placeholder',
      role: 'AGENT',
      isActive: true,
    });

    const tenant: any = await Tenant.create({
      name: 'Aura Salon CF Test',
      slug: 'aura-salon-cf-test',
      vertical: 'salon',
      planTier: 'basic',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
    });
    const tenantB: any = await Tenant.create({
      name: 'Victim Salon B',
      slug: 'victim-salon-b-cf',
      vertical: 'salon',
      planTier: 'basic',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
    });

    await Membership.create({ userId: ownerUser._id, tenantId: tenant._id, role: 'owner', status: 'active' });
    await Membership.create({ userId: staffUser._id, tenantId: tenant._id, role: 'agent', status: 'active' });

    await UserSession.create({
      sid: 'sid_cf_owner',
      userId: ownerUser._id,
      tenantId: tenant._id,
      refreshTokenHash: 'hash_owner',
      expiresAt: new Date(Date.now() + 86400000),
    });
    await UserSession.create({
      sid: 'sid_cf_staff',
      userId: staffUser._id,
      tenantId: tenant._id,
      refreshTokenHash: 'hash_staff',
      expiresAt: new Date(Date.now() + 86400000),
    });

    const ownerToken = signAccessToken({
      userId: ownerUser._id.toString(),
      tenantId: tenant._id.toString(),
      email: ownerUser.email,
      role: 'SUPER_ADMIN',
      sid: 'sid_cf_owner',
    });
    const staffToken = signAccessToken({
      userId: staffUser._id.toString(),
      tenantId: tenant._id.toString(),
      email: staffUser.email,
      role: 'AGENT',
      sid: 'sid_cf_staff',
    });

    // 2. Non-admin addon checkout blocked (403); PROD self-upgrade & Pipo SUPER_ADMIN bypass blocked
    const nonAdminRes = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${staffToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'plan_upgrade', planTier: 'pro' }
    );
    assert.equal(nonAdminRes.status, 403, 'Non-admin cannot initiate add-on checkout');

    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const prodPlanBypass = await httpJson(
      baseUrl,
      'PUT',
      '/api/salon/plan',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { planTier: 'ultra' }
    );
    assert.equal(prodPlanBypass.status, 403);
    assert.equal(prodPlanBypass.data?.code, 'SELF_UPGRADE_REQUIRES_CHECKOUT');

    const prodPipoBypass = await httpJson(
      baseUrl,
      'POST',
      '/api/pipo/topup',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { packId: 'pipo_499', paymentRef: 'forged_bypass_ref' }
    );
    assert.equal(prodPipoBypass.status, 402);
    assert.equal(prodPipoBypass.data?.code, 'SAAS_CASHFREE_CHECKOUT_REQUIRED');
    process.env.NODE_ENV = prevNodeEnv || 'test';

    // 3. Plan upgrade checkout (basic -> pro = 4999) + webhook S2S verification & idempotency
    const upCheckout = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'plan_upgrade', planTier: 'pro' }
    );
    assert.equal(upCheckout.status, 201, `Addon plan checkout failed: ${JSON.stringify(upCheckout.data)}`);
    assert.ok(upCheckout.data.orderId.length <= 45, 'Cashfree orderId must be <= 45 chars');
    assert.equal(upCheckout.data.amountInr, 4999);
    assert.equal(upCheckout.data.paymentSessionId, `session_${upCheckout.data.orderId}`);

    const upOrderId = upCheckout.data.orderId;
    mockOrders[upOrderId].status = 'PAID';

    const tsNow = String(Math.floor(Date.now() / 1000));
    const mismatchWh = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: upOrderId, order_amount: 10 },
        payment: { cf_payment_id: 'cf_pay_mismatch', payment_status: 'SUCCESS' },
      },
    });
    const mismatchRes = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      {
        'x-webhook-timestamp': tsNow,
        'x-webhook-signature': signCfWebhook(mismatchWh, tsNow, process.env.CASHFREE_WEBHOOK_SECRET!),
      },
      mismatchWh
    );
    assert.equal(mismatchRes.status, 400, 'Amount-mismatched webhook must be rejected');

    const validUpWh = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: upOrderId, order_amount: 4999 },
        payment: { cf_payment_id: `cf_pay_${upOrderId.slice(-8)}`, payment_status: 'SUCCESS' },
      },
    });
    const upWhSig = signCfWebhook(validUpWh, tsNow, process.env.CASHFREE_WEBHOOK_SECRET!);
    const upWhRes = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      { 'x-webhook-timestamp': tsNow, 'x-webhook-signature': upWhSig },
      validUpWh
    );
    assert.equal(upWhRes.status, 200);
    assert.equal(upWhRes.data.upgraded, true);

    const replayUpRes = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      { 'x-webhook-timestamp': tsNow, 'x-webhook-signature': upWhSig },
      validUpWh
    );
    assert.equal(replayUpRes.status, 200);
    assert.equal(replayUpRes.data.idempotent, true);

    const tenantAfterUpgrade: any = await Tenant.findById(tenant._id).lean();
    assert.equal(tenantAfterUpgrade.planTier, 'pro');
    assert.equal(tenantAfterUpgrade.entitlements.maxBranches, 3);
    assert.equal(tenantAfterUpgrade.pipoCredits.monthlyQuota, 2500);

    // 4. Pipo Pack + Calling Pack + +91 DID + Meta Wallet Recharge fulfilled via active /status re-verify (no webhook needed)
    const pipoOrder = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'pipo_credit_pack', packId: 'pipo_499' }
    );
    assert.equal(pipoOrder.status, 201);
    assert.equal(pipoOrder.data.amountInr, 499);
    mockOrders[pipoOrder.data.orderId].status = 'PAID';

    const pipoStatus1 = await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(pipoOrder.data.orderId)}/status`,
      { Authorization: `Bearer ${ownerToken}` }
    );
    assert.equal(pipoStatus1.status, 200);
    assert.equal(pipoStatus1.data.status, 'paid');
    assert.equal(pipoStatus1.data.fulfilled, true);

    // Calling /status a second time must be idempotent (zero double credit)
    const pipoStatus2 = await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(pipoOrder.data.orderId)}/status`,
      { Authorization: `Bearer ${ownerToken}` }
    );
    assert.equal(pipoStatus2.status, 200);

    const callingOrder = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'calling_credit_pack', packId: 'call_499' }
    );
    assert.equal(callingOrder.status, 201);
    mockOrders[callingOrder.data.orderId].status = 'PAID';
    await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(callingOrder.data.orderId)}/status`,
      { Authorization: `Bearer ${ownerToken}` }
    );

    const didOrder = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'india_did_activation', didCount: 1 }
    );
    assert.equal(didOrder.status, 201);
    assert.equal(didOrder.data.amountInr, 679); // 279 + 400 setup
    mockOrders[didOrder.data.orderId].status = 'PAID';
    await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(didOrder.data.orderId)}/status`,
      { Authorization: `Bearer ${ownerToken}` }
    );

    const walletOrder = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'meta_wallet_recharge', amountInr: 1500 }
    );
    assert.equal(walletOrder.status, 201);
    mockOrders[walletOrder.data.orderId].status = 'PAID';
    await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(walletOrder.data.orderId)}/status`,
      { Authorization: `Bearer ${ownerToken}` }
    );

    const tenantAddonsUpdated: any = await Tenant.findById(tenant._id).lean();
    assert.equal(tenantAddonsUpdated.pipoCredits.topUpBalance, 2000, 'Pipo credits should be credited exactly once');
    assert.equal(tenantAddonsUpdated.callingCredits.topUpBalance, 2400, 'Calling pack should be credited exactly once');
    assert.equal(tenantAddonsUpdated.callingCredits.didActive, true);
    assert.equal(tenantAddonsUpdated.callingCredits.didCount, 1);
    assert.equal(tenantAddonsUpdated.wallet.balance, 1500, 'Meta INR wallet balance should be 1500');

    // User dropped webhook transitions pending -> failed safely
    const droppedOrder = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { Authorization: `Bearer ${ownerToken}`, 'x-tenant-id': tenant._id.toString() },
      { orderType: 'pipo_credit_pack', packId: 'pipo_999' }
    );
    const droppedBody = JSON.stringify({
      type: 'PAYMENT_USER_DROPPED_WEBHOOK',
      data: { order: { order_id: droppedOrder.data.orderId } },
    });
    const droppedRes = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      {
        'x-webhook-timestamp': tsNow,
        'x-webhook-signature': signCfWebhook(droppedBody, tsNow, process.env.CASHFREE_WEBHOOK_SECRET!),
      },
      droppedBody
    );
    assert.equal(droppedRes.status, 200);
    const droppedDb: any = await SaasCheckoutOrder.findOne({ orderId: droppedOrder.data.orderId }).lean();
    assert.equal(droppedDb.status, 'failed');

    // 5. Connector & POS Fixes
    // 5a: Tenant partial appId without secretKey must NOT mix tenant appId with platform secretKey; env unset falls back to CASHFREE_ENV
    const partialTenant: any = await Tenant.create({
      name: 'Partial CF Tenant',
      slug: 'partial-cf-tenant',
      vertical: 'salon',
      paymentGateways: { cashfree: { enabled: true, appId: 'PARTIAL_APP_ID_ONLY' } },
    });
    process.env.CASHFREE_ENV = 'production';
    const partialCreds = await getCashfreeCredentials(partialTenant._id.toString());
    assert.equal(partialCreds.appId, process.env.CASHFREE_APP_ID, 'Must not mix partial tenant appId with platform secretKey');
    assert.equal(partialCreds.environment, 'production', 'Must honor CASHFREE_ENV=production when tenant did not configure own Cashfree creds');
    process.env.CASHFREE_ENV = 'sandbox';

    // 5b: createCashfreeOrder omits ?tenantId= when using platform credentials (no 401 trap) and sets <= 45 orderId
    const clientA: any = await SalonClient.create({
      tenantId: tenant._id.toString(),
      branchId: 'main',
      name: 'Meera Kapoor',
      phone: '+919820012345',
    });
    const invA: any = await SalonInvoice.create({
      tenantId: tenant._id.toString(),
      branchId: 'main',
      invoiceId: 'INV-CF-001',
      clientId: clientA._id,
      clientName: 'Meera Kapoor',
      clientPhone: '+919820012345',
      lineItems: [
        {
          itemId: new mongoose.Types.ObjectId().toString(),
          itemType: 'service',
          name: 'Hair Spa',
          category: 'Hair',
          quantity: 1,
          unitPrice: 2000,
          totalPrice: 2000,
        },
      ],
      subtotal: 2000,
      gstAmount: 0,
      totalAmount: 2000,
      paymentMethod: 'online_link',
      status: 'pending',
    });
    const posOrder = await createCashfreeOrder({
      tenantId: tenant._id.toString(),
      amount: 2000,
      description: 'Hair Spa Bill',
      customerPhone: '+919820012345',
      invoiceId: invA._id.toString(),
      referenceId: 'inv_long_reference_id_exceeding_45_characters_1234567890',
    });
    assert.ok(posOrder.orderId.length <= 45, 'POS Cashfree orderId must be <= 45 chars');
    const createdMeta = mockOrders[posOrder.orderId]?.payload?.order_meta || {};
    assert.equal(createdMeta.payment_methods, undefined, 'Must not hardcode payment_methods string');
    assert.equal(String(createdMeta.notify_url || '').includes('?tenantId='), false, 'Platform-key orders must omit ?tenantId= query param');

    // 5c: Webhook 20m old passes 45m replay window
    const ts20mAgo = String(Math.floor((Date.now() - 20 * 60 * 1000) / 1000));
    const sampleRaw = '{"type":"PAYMENT_SUCCESS_WEBHOOK"}';
    const sig20m = signCfWebhook(sampleRaw, ts20mAgo, process.env.CASHFREE_WEBHOOK_SECRET!);
    assert.equal(
      verifyCashfreeWebhookSignature({
        rawBody: sampleRaw,
        signature: sig20m,
        timestamp: ts20mAgo,
        secret: process.env.CASHFREE_WEBHOOK_SECRET!,
      }),
      true,
      'Cashfree retry webhook 20 minutes old must verify cleanly'
    );

    // 5d: verifyCashfreeOrderStatus rejects untagged / foreign order under shared platform credentials
    mockOrders['untagged_foreign_ord'] = {
      amount: 500,
      status: 'PAID',
      tags: {},
      paymentId: 'cf_pay_untagged',
    };
    await assert.rejects(
      () => verifyCashfreeOrderStatus({ tenantId: tenantB._id.toString(), orderId: 'untagged_foreign_ord' }),
      /does not belong to the active tenant/i
    );

    // 5e: zeroGlueLoopService must NOT mark SalonInvoice paid on partial/underpaid amount
    await onPaymentConfirmed({
      tenantId: tenant._id.toString(),
      invoiceId: invA._id.toString(),
      amountInr: 100,
      paymentRef: 'underpaid_ref_1',
      provider: 'cashfree',
      skipWhatsAppReceipt: true,
    });
    const invAfterUnderpay: any = await SalonInvoice.findOne({ _id: invA._id, tenantId: tenant._id.toString() }).lean();
    assert.equal(invAfterUnderpay.status, 'pending', 'Underpaid amount must not mark SalonInvoice paid');

    // 5f: Public /invoices/:id/verify rejects order belonging to another invoice
    const foreignOrderId = 'foreign_inv_ord_1';
    mockOrders[foreignOrderId] = {
      amount: 2000,
      status: 'PAID',
      tags: { tenantId: tenant._id.toString(), invoiceId: new mongoose.Types.ObjectId().toString() },
      paymentId: 'cf_pay_foreign_inv',
    };
    const pubToken = signPublicLinkToken({
      scope: 'salon_invoice',
      tenantId: tenant._id.toString(),
      resourceId: invA._id.toString(),
      expiresInSec: 3600,
    });
    const mismatchVerify = await httpJson(
      baseUrl,
      'POST',
      `/api/salon/public/invoices/${invA._id}/verify?token=${encodeURIComponent(pubToken)}`,
      {},
      { provider: 'cashfree', orderId: foreignOrderId }
    );
    assert.equal(mismatchVerify.status, 403, 'Foreign invoiceId order must be rejected on public /verify');

    // Duplicate Cashfree webhook on /api/payments/cashfree/webhook does not double-count metaBillingStats
    const countBeforeWh = Number((await Tenant.findById(tenant._id).lean())?.metaBillingStats?.paymentsCollectedCount || 0);
    const paidPosOrderId = posOrder.orderId;
    mockOrders[paidPosOrderId].status = 'PAID';
    const posWhRaw = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: {
          order_id: paidPosOrderId,
          order_amount: 2000,
          order_tags: { tenantId: tenant._id.toString(), invoiceId: invA._id.toString() },
        },
        payment: { cf_payment_id: mockOrders[paidPosOrderId].paymentId, payment_status: 'SUCCESS', payment_amount: 2000 },
        customer_details: { customer_phone: '9820012345' },
      },
    });
    const posWhSig = signCfWebhook(posWhRaw, tsNow, process.env.CASHFREE_WEBHOOK_SECRET!);
    const wh1 = await httpJson(
      baseUrl,
      'POST',
      '/api/payments/cashfree/webhook',
      { 'x-webhook-timestamp': tsNow, 'x-webhook-signature': posWhSig, 'x-idempotency-key': 'idem_cf_1' },
      posWhRaw
    );
    assert.equal(wh1.status, 200);
    await new Promise((r) => setTimeout(r, 350));

    const wh2 = await httpJson(
      baseUrl,
      'POST',
      '/api/payments/cashfree/webhook',
      { 'x-webhook-timestamp': tsNow, 'x-webhook-signature': posWhSig, 'x-idempotency-key': 'idem_cf_2' },
      posWhRaw
    );
    assert.equal(wh2.status, 200);
    await new Promise((r) => setTimeout(r, 350));

    const invSettled: any = await SalonInvoice.findOne({ _id: invA._id, tenantId: tenant._id.toString() }).lean();
    assert.equal(invSettled.status, 'paid');
    const tenantStats: any = await Tenant.findById(tenant._id).lean();
    assert.equal(
      tenantStats.metaBillingStats?.paymentsCollectedCount,
      countBeforeWh + 1,
      'Duplicate Cashfree webhook must not double-increment paymentsCollectedCount'
    );

    console.log('✅ All Cashfree PG Billing, Add-Ons, Webhooks & Security assertions passed!');
  } finally {
    (axios as any).post = origPost;
    (axios as any).get = origGet;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ Cashfree billing test failed:', err);
    process.exit(1);
  });
