import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'coupon-test-jwt-access-secret-32ch!';
process.env.JWT_REFRESH_SECRET = 'coupon-test-jwt-refresh-secret-32c!';
process.env.PUBLIC_LINK_SECRET = 'coupon-test-public-link-secret-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'coupon-test-connector-key-32char!';
process.env.HQ_JWT_SECRET = 'coupon-test-hq-jwt-secret-64chars-distinct-key-xyz!!';
process.env.HQ_OWNER_EMAILS = 'hq-coupon-test@tharo.tech';
process.env.CASHFREE_APP_ID = 'TEST_THARO_COUPON_APP';
process.env.CASHFREE_SECRET_KEY = 'cf_coupon_secret_key_for_tests_32ch';
process.env.CASHFREE_WEBHOOK_SECRET = 'cf_coupon_webhook_secret_32chars!!';
process.env.CASHFREE_ENV = 'sandbox';
process.env.APP_BASE_URL = 'https://salon.tharo.tech';
process.env.PUBLIC_BACKEND_URL = 'https://api.tharo.tech';

import { app } from '../server';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import Tenant from '../core/tenant/Tenant';
import SaasCoupon from '../core/billing/SaasCoupon';
import SaasCheckoutOrder from '../core/billing/SaasCheckoutOrder';
import HqSession from '../core/hq/HqSession';
import { signHqToken } from '../core/hq/hqAuthMiddleware';
import { signAccessToken, hashPassword } from '../core/auth/authService';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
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
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function run() {
  console.log('Starting HQ SaaS Coupon System & Checkout Verification...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
    Tenant.syncIndexes(),
    SaasCoupon.syncIndexes(),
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
    { amount: number; status: 'ACTIVE' | 'PAID'; tags: Record<string, string>; paymentId: string }
  > = {};

  (axios as any).post = async (url: string, payload: any, config?: any) => {
    if (typeof url === 'string' && url.includes('cashfree.com/pg/orders')) {
      const oid = String(payload.order_id);
      mockOrders[oid] = {
        amount: Number(payload.order_amount),
        status: 'ACTIVE',
        tags: payload.order_tags || {},
        paymentId: `cf_pay_${oid.slice(-8)}`,
      };
      return {
        status: 200,
        data: {
          cf_order_id: Math.floor(Math.random() * 900000) + 100000,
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
              ? [{ cf_payment_id: rec.paymentId, payment_status: 'SUCCESS', payment_amount: rec.amount }]
              : [],
        };
      }
      return {
        status: 200,
        data: {
          cf_order_id: 991234,
          order_id: oid,
          order_amount: rec.amount,
          order_currency: 'INR',
          order_status: rec.status,
          order_tags: rec.tags,
        },
      };
    }
    return origGet(url, config);
  };

  try {
    // Seed HQ Founder & 2 Customer Users
    const hqOwner = await User.create({
      name: 'HQ Founder',
      email: 'hq-coupon-test@tharo.tech',
      passwordHash: await hashPassword('FounderPass!2026'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });
    const hqSess = await HqSession.create({
      sid: 'hq-coupon-sid-001',
      ownerUserId: hqOwner._id,
      ownerEmail: hqOwner.email,
      ipAddress: '127.0.0.1',
      userAgent: 'test',
      totpVerifiedAt: new Date(),
      expiresAt: new Date(Date.now() + 3600_000),
    });
    const hqToken = signHqToken({
      userId: String(hqOwner._id),
      email: hqOwner.email,
      name: hqOwner.name,
      role: 'PLATFORM_OWNER',
      sid: hqSess.sid,
      totpVerified: true,
    });

    const userA = await User.create({
      name: 'Riya Salon',
      email: 'riya@salon.test',
      passwordHash: 'hash',
      role: 'SUPER_ADMIN',
      primaryMobile: '9820012345',
      isActive: true,
    });
    const userB = await User.create({
      name: 'Karan Spa',
      email: 'karan@spa.test',
      passwordHash: 'hash',
      role: 'SUPER_ADMIN',
      primaryMobile: '9820099999',
      isActive: true,
    });
    await Promise.all([
      UserSession.create({
        userId: userA._id,
        sid: 'sess-coupon-a',
        refreshTokenHash: 'rh-a',
        expiresAt: new Date(Date.now() + 86400_000),
      }),
      UserSession.create({
        userId: userB._id,
        sid: 'sess-coupon-b',
        refreshTokenHash: 'rh-b',
        expiresAt: new Date(Date.now() + 86400_000),
      }),
    ]);

    const tokenA = signAccessToken({
      userId: String(userA._id),
      tenantId: null,
      email: userA.email,
      role: 'SUPER_ADMIN',
      sid: 'sess-coupon-a',
    });
    const tokenB = signAccessToken({
      userId: String(userB._id),
      tenantId: null,
      email: userB.email,
      role: 'SUPER_ADMIN',
      sid: 'sess-coupon-b',
    });

    const hqHeaders = { Authorization: `Bearer ${hqToken}` };
    const authA = { Authorization: `Bearer ${tokenA}` };
    const authB = { Authorization: `Bearer ${tokenB}` };

    // 1. Guardrail 5: Free activation coupon WITHOUT restrictedEmail or maxTotalUses MUST be rejected
    const badFree = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'UNBOUNDEDFREE',
      discountType: 'percent',
      discountValue: 100,
      allowFreeActivation: true,
    });
    assert.equal(badFree.status, 400);

    // 2. Create 20% capped coupon LAUNCH20 (cap ₹1500)
    const c1 = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'launch20',
      title: 'Launch 20% Off',
      discountType: 'percent',
      discountValue: 20,
      maxDiscountInr: 1500,
      applicableVerticals: ['salon'],
      applicablePlans: ['all'],
      applicableOrderTypes: ['new_workspace', 'plan_upgrade'],
      maxTotalUses: 5,
      maxUsesPerUser: 1,
    });
    assert.equal(c1.status, 201);
    assert.equal(c1.data.coupon.code, 'LAUNCH20');

    // Validate LAUNCH20 on Ultra (9999 -> 20% = 2000, capped at 1500 -> 8499)
    const valUltra = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'LAUNCH20',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'ultra',
    });
    assert.equal(valUltra.status, 200);
    assert.equal(valUltra.data.coupon.originalAmountInr, 9999);
    assert.equal(valUltra.data.coupon.discountInr, 1500);
    assert.equal(valUltra.data.coupon.finalAmountInr, 8499);
    assert.equal(valUltra.data.coupon.isFreeCouponActivation, false);

    // 3. Flat INR coupon with minOrderInr & email lock
    const c2 = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'RIYA1000',
      discountType: 'flat_inr',
      discountValue: 1000,
      minOrderInr: 4999,
      restrictedEmail: 'riya@salon.test',
      maxTotalUses: 2,
    });
    assert.equal(c2.status, 201);

    // Rejected for wrong email
    const wrongEmail = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authB, {
      code: 'RIYA1000',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'pro',
    });
    assert.equal(wrongEmail.status, 403);

    // Rejected on Basic due to minOrderInr (2499 < 4999)
    const belowMin = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'RIYA1000',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'basic',
    });
    assert.equal(belowMin.status, 400);

    // Accepted on Pro (4999 - 1000 = 3999)
    const okPro = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'RIYA1000',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'pro',
    });
    assert.equal(okPro.status, 200);
    assert.equal(okPro.data.coupon.finalAmountInr, 3999);

    // 4. Reject coupons on meta_wallet_recharge, paused coupons, and expired coupons
    const walletReject = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'LAUNCH20',
      orderType: 'meta_wallet_recharge',
    });
    assert.equal(walletReject.status, 400);

    const cPaused = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'PAUSED10',
      discountType: 'percent',
      discountValue: 10,
      isActive: false,
    });
    assert.equal(cPaused.status, 201);
    const valPaused = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'PAUSED10',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'pro',
    });
    assert.equal(valPaused.status, 400);
    assert.equal(valPaused.data.code, 'COUPON_INACTIVE');

    const cExpired = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'EXPIRED10',
      discountType: 'percent',
      discountValue: 10,
      validUntil: '2024-01-01T00:00:00.000Z',
    });
    assert.equal(cExpired.status, 201);
    const valExpired = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'EXPIRED10',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'pro',
    });
    assert.equal(valExpired.status, 400);
    assert.equal(valExpired.data.code, 'COUPON_EXPIRED');

    // Paid Cashfree settlement race safety: when maxTotalUses: 1 is already reached at webhook time,
    // fulfillment STILL succeeds cleanly without failing the paying customer
    const cRace = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'RACE500',
      discountType: 'flat_inr',
      discountValue: 500,
      maxTotalUses: 1,
    });
    assert.equal(cRace.status, 201);
    const raceCheckout = await httpJson(baseUrl, 'POST', '/api/saas/checkout', authB, {
      workspaceName: 'Karan Race Test Salon',
      vertical: 'salon',
      planTier: 'pro',
      couponCode: 'RACE500',
    });
    assert.equal(raceCheckout.status, 201);
    // Simulate another user claiming the single slot before Karan's webhook arrives
    await SaasCoupon.updateOne({ code: 'RACE500' }, { $set: { usedCount: 1 } });
    mockOrders[raceCheckout.data.orderId].status = 'PAID';
    const raceRawWh = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: raceCheckout.data.orderId, order_amount: 4499 },
        payment: {
          cf_payment_id: mockOrders[raceCheckout.data.orderId].paymentId,
          payment_status: 'SUCCESS',
        },
      },
    });
    const raceTs = String(Math.floor(Date.now() / 1000));
    const raceWh = await fetch(`${baseUrl}/api/saas/webhooks/cashfree`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': signCfWebhook(raceRawWh, raceTs, process.env.CASHFREE_WEBHOOK_SECRET!),
        'x-webhook-timestamp': raceTs,
      },
      body: raceRawWh,
    });
    assert.equal(raceWh.status, 200);
    const raceOrderAfter = await SaasCheckoutOrder.findOne({ orderId: raceCheckout.data.orderId }).lean();
    assert.equal(raceOrderAfter?.status, 'paid');
    assert.ok(raceOrderAfter?.fulfilledAt);
    assert.ok(raceOrderAfter?.couponCountedAt);
    const raceCouponAfter = await SaasCoupon.findOne({ code: 'RACE500' }).lean();
    assert.equal(raceCouponAfter?.usedCount, 2);

    // 5. Standard 100% coupon WITHOUT allowFreeActivation clamps to ₹1 minimum payable
    const cFloor = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'FLOOR100',
      discountType: 'percent',
      discountValue: 100,
      allowFreeActivation: false,
      maxTotalUses: 5,
    });
    assert.equal(cFloor.status, 201);
    const valFloor = await httpJson(baseUrl, 'POST', '/api/saas/coupons/validate', authA, {
      code: 'FLOOR100',
      orderType: 'new_workspace',
      vertical: 'salon',
      planTier: 'basic',
    });
    assert.equal(valFloor.status, 200);
    assert.equal(valFloor.data.coupon.finalAmountInr, 1);
    assert.equal(valFloor.data.coupon.discountInr, 2498);
    assert.equal(valFloor.data.coupon.isFreeCouponActivation, false);

    // 6. allowFreeActivation: true activates immediately at 0-INR without Cashfree, & blocks concurrent double-click
    const cFree = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'VIPFREE',
      discountType: 'percent',
      discountValue: 100,
      allowFreeActivation: true,
      maxTotalUses: 2,
      maxUsesPerUser: 1,
    });
    assert.equal(cFree.status, 201);

    const [freeRes1, freeRes2] = await Promise.all([
      httpJson(baseUrl, 'POST', '/api/saas/checkout', authA, {
        workspaceName: 'Riya VIP Free Salon',
        vertical: 'salon',
        planTier: 'pro',
        couponCode: 'VIPFREE',
      }),
      httpJson(baseUrl, 'POST', '/api/saas/checkout', authA, {
        workspaceName: 'Riya VIP Duplicate Click',
        vertical: 'salon',
        planTier: 'pro',
        couponCode: 'VIPFREE',
      }),
    ]);

    const statuses = [freeRes1.status, freeRes2.status].sort();
    assert.deepEqual(statuses, [201, 409], 'Concurrent duplicate free activation click must be blocked with 409');
    const okFree = freeRes1.status === 201 ? freeRes1 : freeRes2;
    assert.equal(okFree.data.freeActivation, true);
    assert.equal(okFree.data.amountInr, 0);
    assert.equal(okFree.data.originalAmountInr, 4999);
    assert.equal(okFree.data.discountInr, 4999);
    assert.ok(okFree.data.tenantId);

    // Status polling on coupon_comp must return paid without hitting Cashfree
    const freeStatus = await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(okFree.data.orderId)}/status`,
      authA
    );
    assert.equal(freeStatus.status, 200);
    assert.equal(freeStatus.data.status, 'paid');
    assert.equal(freeStatus.data.provider, 'coupon_comp');
    assert.equal(freeStatus.data.amountInr, 0);
    assert.equal(freeStatus.data.fulfilled, true);

    // Second user can also redeem VIPFREE cleanly (no E11000 cfPaymentId collision)
    const freeUserB = await httpJson(baseUrl, 'POST', '/api/saas/checkout', authB, {
      workspaceName: 'Karan VIP Free Spa',
      vertical: 'salon',
      planTier: 'basic',
      couponCode: 'VIPFREE',
    });
    assert.equal(freeUserB.status, 201);
    assert.equal(freeUserB.data.freeActivation, true);

    const freeCouponDoc = await SaasCoupon.findOne({ code: 'VIPFREE' }).lean();
    assert.equal(freeCouponDoc?.usedCount, 2);

    // 7. Paid Cashfree order fulfillment with coupon + idempotency + upgrade coupon flow
    const paidCheckout = await httpJson(baseUrl, 'POST', '/api/saas/checkout', authA, {
      workspaceName: 'Riya Paid Discount Salon',
      vertical: 'salon',
      planTier: 'pro',
      couponCode: 'RIYA1000',
    });
    assert.equal(paidCheckout.status, 201);
    assert.equal(paidCheckout.data.amountInr, 3999);
    assert.equal(mockOrders[paidCheckout.data.orderId].amount, 3999);

    mockOrders[paidCheckout.data.orderId].status = 'PAID';
    const rawWebhook = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: paidCheckout.data.orderId, order_amount: 3999 },
        payment: {
          cf_payment_id: mockOrders[paidCheckout.data.orderId].paymentId,
          payment_status: 'SUCCESS',
        },
      },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = signCfWebhook(rawWebhook, ts, process.env.CASHFREE_WEBHOOK_SECRET!);

    const wh1 = await fetch(`${baseUrl}/api/saas/webhooks/cashfree`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-webhook-signature': sig,
        'x-webhook-timestamp': ts,
      },
      body: rawWebhook,
    });
    assert.equal(wh1.status, 200);

    // Trigger status re-check too to confirm usedCount is counted strictly ONCE
    await httpJson(
      baseUrl,
      'GET',
      `/api/saas/checkout/${encodeURIComponent(paidCheckout.data.orderId)}/status`,
      authA
    );
    const riyaCouponAfter = await SaasCoupon.findOne({ code: 'RIYA1000' }).lean();
    assert.equal(riyaCouponAfter?.usedCount, 1);

    // 8. Plan upgrade free coupon test inside /api/saas/addons/checkout
    const upgCoupon = await httpJson(baseUrl, 'POST', '/api/hq/coupons', hqHeaders, {
      code: 'UPGFREE',
      discountType: 'percent',
      discountValue: 100,
      applicablePlans: ['ultra'],
      applicableOrderTypes: ['plan_upgrade'],
      allowFreeActivation: true,
      maxTotalUses: 1,
    });
    assert.equal(upgCoupon.status, 201);

    const freeUpgRes = await httpJson(
      baseUrl,
      'POST',
      '/api/saas/addons/checkout',
      { ...authB, 'x-tenant-id': freeUserB.data.tenantId },
      {
        orderType: 'plan_upgrade',
        planTier: 'ultra',
        couponCode: 'UPGFREE',
      }
    );
    assert.equal(freeUpgRes.status, 201);
    assert.equal(freeUpgRes.data.freeActivation, true);
    const upgradedTenant = await Tenant.findById(freeUserB.data.tenantId).lean();
    assert.equal(upgradedTenant?.planTier, 'ultra');

    // 9. HQ DELETE behavior: soft-archive when usedCount > 0, hard-delete when usedCount === 0
    const delUsed = await httpJson(
      baseUrl,
      'DELETE',
      `/api/hq/coupons/${String(cFree.data.coupon._id)}`,
      hqHeaders
    );
    assert.equal(delUsed.status, 200);
    assert.equal(delUsed.data.archived, true);

    const delUnused = await httpJson(
      baseUrl,
      'DELETE',
      `/api/hq/coupons/${String(c1.data.coupon._id)}`,
      hqHeaders
    );
    assert.equal(delUnused.status, 200);
    assert.equal(delUnused.data.archived, false);

    // HQ orders & coupons list include discount fields
    const hqOrders = await httpJson(baseUrl, 'GET', '/api/hq/billing/orders?search=RIYA1000', hqHeaders);
    assert.equal(hqOrders.status, 200);
    assert.equal(hqOrders.data.orders.length, 1);
    assert.equal(hqOrders.data.orders[0].couponCode, 'RIYA1000');
    assert.equal(hqOrders.data.orders[0].discountInr, 1000);

    console.log('ALL HQ SaaS Coupon & Checkout tests passed!');
  } finally {
    (axios as any).post = origPost;
    (axios as any).get = origGet;
    await closeRealtimeEventHub().catch(() => {});
    await disconnectRedis().catch(() => {});
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
