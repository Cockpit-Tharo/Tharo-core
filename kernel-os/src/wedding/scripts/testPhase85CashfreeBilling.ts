import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { requestWeddingOtp, verifyPlannerOrHostOtp } from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import {
  applyInternalEntitlementUpdate,
  assertWithinGuestQuota,
} from '../services/entitlementService';
import { signWeddingUserJwt } from '../middleware/weddingAuth';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingPaymentOrderModel from '../models/WeddingPaymentOrder';
import getWeddingBillingLedgerModel from '../models/WeddingBillingLedger';
import {
  clearMockWeddingCashfreeOrders,
  setMockWeddingCashfreeOrderState,
} from '../billing/CashfreeWeddingAdapter';

function signCfWebhook(rawBody: string, timestamp: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}${rawBody}`, 'utf8')
    .digest('base64');
}

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: any
) {
  const raw = body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined;
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(raw !== undefined ? { body: raw } : {}),
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function main() {
  console.log(
    '=== THARO WEDDING OS — PHASE 8.5 SUITE 25v (CASHFREE v2026-01-01 CHECKOUT, INR CREDITS/ADD-ONS & GST INVOICE PDF) ==='
  );
  const prevEnv = process.env.CASHFREE_ENV;
  const prevSecret = process.env.CASHFREE_CLIENT_SECRET;
  const prevWhSecret = process.env.CASHFREE_WEBHOOK_SECRET;
  const prevJwtSecret = process.env.WEDDING_JWT_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.CASHFREE_ENV = 'MOCK';
  process.env.CASHFREE_CLIENT_SECRET = 'test_wedding_cf_secret_2026';
  process.env.CASHFREE_WEBHOOK_SECRET = 'test_wedding_cf_secret_2026';
  process.env.WEDDING_JWT_SECRET =
    prevJwtSecret || 'test_wedding_jwt_secret_phase85_2026';
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';
  clearMockWeddingCashfreeOrders();

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const [seedAgencyA, seedAgencyB] = await Promise.all([
      getWeddingAgencyModel().create({
        name: 'Mumbai Royal Events',
        slug: `mumbai-royal-events-${Date.now()}`,
      }),
      getWeddingAgencyModel().create({
        name: 'Delhi Heritage Weddings',
        slug: `delhi-heritage-weddings-${Date.now()}`,
      }),
    ]);
    await Promise.all([
      getWeddingUserModel().create({
        agencyId: seedAgencyA._id,
        role: 'planner',
        agencyRole: 'super_admin',
        name: 'Asha Mumbai Planner',
        phoneE164: '+919820850001',
        isActive: true,
      }),
      getWeddingUserModel().create({
        agencyId: seedAgencyB._id,
        role: 'planner',
        agencyRole: 'super_admin',
        name: 'Rohan Delhi Planner',
        phoneE164: '+919820850002',
        isActive: true,
      }),
    ]);
    const [otpA, otpB] = await Promise.all([
      requestWeddingOtp({ purpose: 'planner_auth', identifier: '9820850001', identifierType: 'phone' }),
      requestWeddingOtp({ purpose: 'planner_auth', identifier: '9820850002', identifierType: 'phone' }),
    ]);
    const [authA, authB] = await Promise.all([
      verifyPlannerOrHostOtp({
        role: 'planner',
        challengeId: otpA.challengeId,
        code: otpA.devPreviewCode!,
        agencyName: 'Mumbai Royal Events',
        name: 'Asha Mumbai Planner',
      }),
      verifyPlannerOrHostOtp({
        role: 'planner',
        challengeId: otpB.challengeId,
        code: otpB.devPreviewCode!,
        agencyName: 'Delhi Heritage Weddings',
        name: 'Rohan Delhi Planner',
      }),
    ]);

    const agencyAId = authA.user.agencyId;
    const agencyBId = authB.user.agencyId;
    const cookieA = `wed_planner_sid=${authA.token}`;
    const cookieB = `wed_planner_sid=${authB.token}`;

    // Give Agency A 1 credit to create one real wedding workspace for add-on testing (leave credits at 0 afterwards)
    await applyInternalEntitlementUpdate({
      agencyId: agencyAId,
      idempotencyKey: `seed_85_a_${Date.now()}`,
      planType: 'single_event',
      setEventCredits: 1,
      maxGuestsPerWedding: 500,
    });

    const app = express();
    app.use(cookieParser());
    app.use(
      express.json({
        verify: (req: any, _res, buf) => {
          req.rawBody = buf;
        },
      })
    );
    app.use('/api/wedding', weddingRouter);

    const server = await new Promise<import('node:http').Server>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });

    try {
      const addr = server.address() as import('node:net').AddressInfo;
      const rootUrl = `http://127.0.0.1:${addr.port}`;
      const baseUrl = `${rootUrl}/api/wedding`;

      // Configure Agency A as Maharashtra (CGST 9% + SGST 9%) and Agency B as Delhi (IGST 18%)
      const [patchA, patchB] = await Promise.all([
        httpJson(
          baseUrl,
          'PATCH',
          '/planner/agency',
          { Cookie: cookieA },
          {
            legalName: 'Mumbai Royal Events Pvt Ltd',
            gstin: '27AAACM1111A1Z5',
            billingStateCode: '27',
            billingAddress: 'BKC Trade Center, Mumbai 400051',
          }
        ),
        httpJson(
          baseUrl,
          'PATCH',
          '/planner/agency',
          { Cookie: cookieB },
          {
            legalName: 'Delhi Heritage Weddings LLP',
            gstin: '07AAACD2222B1Z8',
            billingStateCode: '07',
            billingAddress: 'Connaught Place, New Delhi 110001',
          }
        ),
      ]);
      assert.equal(patchA.status, 200);
      assert.equal(patchB.status, 200);
      assert.equal(patchA.data.agency.billingStateCode, '27');
      assert.equal(patchB.data.agency.billingStateCode, '07');

      // Create Wedding A1 under Agency A (consumes seeded 1 credit -> creditsRemaining = 0)
      const createWedA1 = await httpJson(
        baseUrl,
        'POST',
        '/planner/weddings',
        { Cookie: cookieA },
        {
          title: 'Kavya & Dev Mumbai',
          partner1: 'Kavya',
          partner2: 'Dev',
          venueCity: 'Mumbai',
          venueName: 'Taj Lands End',
          venueCountry: 'IN',
          venueTimezone: 'Asia/Kolkata',
          startDate: new Date('2027-02-10T10:00:00Z').toISOString(),
          endDate: new Date('2027-02-12T18:00:00Z').toISOString(),
          autoSeedCeremonies: false,
        }
      );
      assert.equal(createWedA1.status, 201);
      const wedA1Id = String(createWedA1.data.wedding._id);

      const Agency = getWeddingAgencyModel();
      const Wedding = getWeddingModelDef();
      const WeddingUser = getWeddingUserModel();
      const PaymentOrder = getWeddingPaymentOrderModel();
      const BillingLedger = getWeddingBillingLedgerModel();

      const agencyABefore = await Agency.findById(agencyAId).lean();
      assert.equal(agencyABefore?.entitlements?.eventCreditsRemaining, 0);

      // ── TEST 1: Catalog & GST Split (CGST/SGST vs IGST) ──────────────────────────
      const [catA, catB] = await Promise.all([
        httpJson(baseUrl, 'GET', '/planner/billing/catalog', { Cookie: cookieA }),
        httpJson(baseUrl, 'GET', '/planner/billing/catalog', { Cookie: cookieB }),
      ]);
      assert.equal(catA.status, 200);
      assert.equal(catB.status, 200);
      assert.equal(catA.data.gstProfile.taxType, 'CGST_SGST');
      assert.equal(catB.data.gstProfile.taxType, 'IGST');
      assert.ok(catA.data.skus.some((s: any) => s.skuCode === 'free_sandbox'));

      // ── TEST 2: Server-Side Price Enforcement & Exact Integer-Paise Math ──────────
      const checkoutTamperedA = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieA },
        {
          skuCode: 'single_wedding',
          quantity: 1,
          // Attempt price tampering from client (MUST be ignored completely)
          price: 1,
          unitPricePaise: 100,
          subtotalPaise: 100,
          totalPaise: 118,
          orderAmount: 1,
        }
      );
      assert.equal(checkoutTamperedA.status, 201);
      const ordSingleId = checkoutTamperedA.data.orderId;
      assert.ok(/^wed_ord_[A-Za-z0-9_-]+$/.test(ordSingleId) && ordSingleId.length <= 45);
      assert.equal(checkoutTamperedA.data.subtotalPaise, 999900);
      assert.equal(checkoutTamperedA.data.cgstPaise, 89991);
      assert.equal(checkoutTamperedA.data.sgstPaise, 89991);
      assert.equal(checkoutTamperedA.data.igstPaise, 0);
      assert.equal(checkoutTamperedA.data.totalPaise, 1179882);
      assert.equal(checkoutTamperedA.data.amountInr, 11798.82);

      // Tiered custom_credits pricing for Delhi Agency B (IGST 18%): 5 credits @ ₹8,000 = ₹40,000 (Phase 1 pricing inversion fix)
      const checkoutTieredB = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieB },
        { skuCode: 'custom_credits', quantity: 5 }
      );
      assert.equal(checkoutTieredB.status, 201);
      assert.equal(checkoutTieredB.data.subtotalPaise, 4000000);
      assert.equal(checkoutTieredB.data.cgstPaise, 0);
      assert.equal(checkoutTieredB.data.sgstPaise, 0);
      assert.equal(checkoutTieredB.data.igstPaise, Math.round((4000000 * 18) / 100));
      assert.equal(
        checkoutTieredB.data.totalPaise,
        4000000 + Math.round((4000000 * 18) / 100)
      );

      // 15+ custom credits @ ₹6,667/credit (Phase 1 pricing inversion fix)
      const checkoutTier15 = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieB },
        { skuCode: 'custom_credits', quantity: 15 }
      );
      assert.equal(checkoutTier15.status, 201);
      assert.equal(checkoutTier15.data.subtotalPaise, 666700 * 15);

      // Non-super-admin blocked from initiating checkout
      const adminUser = await WeddingUser.create({
        agencyId: agencyAId,
        role: 'planner',
        agencyRole: 'admin',
        name: 'Co-Planner Admin',
        phoneE164: '+919820850099',
        allowedWeddingIds: [new mongoose.Types.ObjectId(wedA1Id)],
        weddingPermissions: [{ weddingId: new mongoose.Types.ObjectId(wedA1Id), access: 'edit' }],
        isActive: true,
      });
      const adminCookie = `wed_planner_sid=${signWeddingUserJwt({
        userId: String(adminUser._id),
        agencyId: agencyAId,
        role: 'planner',
        agencyRole: 'admin',
        name: adminUser.name,
        allowedWeddingIds: [wedA1Id],
        weddingPermissions: [{ weddingId: wedA1Id, access: 'edit' }],
      })}`;
      const adminCheckoutRes = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: adminCookie },
        { skuCode: 'single_wedding', quantity: 1 }
      );
      assert.equal(adminCheckoutRes.status, 403);
      assert.equal(adminCheckoutRes.data.code, 'SUPER_ADMIN_REQUIRED');

      // ── TEST 3: Raw-Body HMAC-SHA256 Webhook Security & Atomic Fulfillment ──────────
      const ts = String(Math.floor(Date.now() / 1000));
      const successPayload = {
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: {
            order_id: ordSingleId,
            order_amount: 11798.82,
            cf_order_id: 'cf_ord_live_85_1',
          },
          payment: {
            cf_payment_id: 'cf_pay_live_85_1',
            payment_status: 'SUCCESS',
          },
        },
      };
      const exactRawBody = JSON.stringify(successPayload);
      const validSig = signCfWebhook(exactRawBody, ts, 'test_wedding_cf_secret_2026');

      // Missing signature -> 401
      const noSigRes = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        { 'x-webhook-timestamp': ts },
        exactRawBody
      );
      assert.equal(noSigRes.status, 401);

      // Tampered whitespace (different raw body!) using valid signature of original raw body -> 401
      const prettyTamperedBody = JSON.stringify(successPayload, null, 2);
      const tamperedWsRes = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': validSig,
        },
        prettyTamperedBody
      );
      assert.equal(tamperedWsRes.status, 401);

      // Valid raw body with wrong order_amount -> 400 WEBHOOK_AMOUNT_MISMATCH
      const wrongAmtRaw = JSON.stringify({
        ...successPayload,
        data: { ...successPayload.data, order: { ...successPayload.data.order, order_amount: 1.0 } },
      });
      const wrongAmtSig = signCfWebhook(wrongAmtRaw, ts, 'test_wedding_cf_secret_2026');
      const wrongAmtRes = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        { 'x-webhook-timestamp': ts, 'x-webhook-signature': wrongAmtSig },
        wrongAmtRaw
      );
      assert.equal(wrongAmtRes.status, 400);

      // Valid raw body + signature -> 200 & atomic fulfillment
      const whSuccess1 = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        { 'x-webhook-timestamp': ts, 'x-webhook-signature': validSig },
        exactRawBody
      );
      assert.equal(whSuccess1.status, 200);
      assert.equal(whSuccess1.data.deduped, false);
      assert.equal(whSuccess1.data.status, 'PAID');
      assert.ok(String(whSuccess1.data.invoiceNumber).startsWith('THW-'));

      const agencyAAfter1 = await Agency.findById(agencyAId).lean();
      assert.equal(agencyAAfter1?.entitlements?.eventCreditsRemaining, 1);

      // ── TEST 4: Duplicate Webhook Retries MUST Be 100% Idempotent ──────────────────
      const whSuccessDup = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        { 'x-webhook-timestamp': ts, 'x-webhook-signature': validSig },
        exactRawBody
      );
      assert.equal(whSuccessDup.status, 200);
      assert.equal(whSuccessDup.data.deduped, true);

      const agencyAAfterDup = await Agency.findById(agencyAId).lean();
      assert.equal(
        agencyAAfterDup?.entitlements?.eventCreditsRemaining,
        1,
        'Duplicate webhook replay must NEVER double-credit agency'
      );
      assert.equal(await BillingLedger.countDocuments({ orderId: ordSingleId, entryType: 'PAYMENT_CREDIT' }), 1);

      // ── TEST 5: PAYMENT_FAILED_WEBHOOK Records Failure Without Crediting ────────────
      const checkoutFail = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieA },
        { skuCode: 'single_wedding', quantity: 1 }
      );
      const ordFailId = checkoutFail.data.orderId;
      const failRaw = JSON.stringify({
        type: 'PAYMENT_FAILED_WEBHOOK',
        data: {
          order: { order_id: ordFailId },
          payment: { payment_message: 'Bank declined UPI collect' },
        },
      });
      const failRes = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': signCfWebhook(failRaw, ts, 'test_wedding_cf_secret_2026'),
        },
        failRaw
      );
      assert.equal(failRes.status, 200);
      const ordFailDoc = await PaymentOrder.findOne({ orderId: ordFailId }).lean();
      assert.equal(ordFailDoc?.status, 'FAILED');
      assert.equal((await Agency.findById(agencyAId).lean())?.entitlements?.eventCreditsRemaining, 1);

      // ── TEST 6: Per-Wedding Add-Ons & Guest Quota Boost ──────────────────────────
      const wabaCheckout = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieA },
        { skuCode: 'addon_dedicated_waba', weddingId: wedA1Id }
      );
      assert.equal(wabaCheckout.status, 201);
      assert.equal(wabaCheckout.data.subtotalPaise, 299900);
      const wabaOrdId = wabaCheckout.data.orderId;
      const wabaPayRaw = JSON.stringify({
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: { order_id: wabaOrdId, order_amount: wabaCheckout.data.amountInr },
          payment: { cf_payment_id: 'cf_pay_waba_85', payment_status: 'SUCCESS' },
        },
      });
      const wabaWh = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': signCfWebhook(wabaPayRaw, ts, 'test_wedding_cf_secret_2026'),
        },
        wabaPayRaw
      );
      assert.equal(wabaWh.status, 200);
      assert.equal((await Wedding.findById(wedA1Id).lean())?.wabaAddonUnlocked, true);

      // Duplicate WABA checkout on same wedding must be rejected 409
      const dupWabaCheckout = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieA },
        { skuCode: 'addon_dedicated_waba', weddingId: wedA1Id }
      );
      assert.equal(dupWabaCheckout.status, 409);
      assert.equal(dupWabaCheckout.data.code, 'WABA_ADDON_ALREADY_UNLOCKED');

      // Guest Boost +500 add-on raises ceiling from 500 -> 1000
      const boostCheckout = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieA },
        { skuCode: 'addon_guest_boost_500', weddingId: wedA1Id }
      );
      assert.equal(boostCheckout.status, 201);
      assert.equal(boostCheckout.data.subtotalPaise, 249900);
      const boostOrdId = boostCheckout.data.orderId;
      const boostPayRaw = JSON.stringify({
        type: 'PAYMENT_SUCCESS_WEBHOOK',
        data: {
          order: { order_id: boostOrdId, order_amount: boostCheckout.data.amountInr },
          payment: { cf_payment_id: 'cf_pay_boost_85', payment_status: 'SUCCESS' },
        },
      });
      const boostWh = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': signCfWebhook(boostPayRaw, ts, 'test_wedding_cf_secret_2026'),
        },
        boostPayRaw
      );
      assert.equal(boostWh.status, 200);
      assert.equal((await Wedding.findById(wedA1Id).lean())?.guestCapBoost, 500);

      // Verify effective guest quota check passes at 800 guests and blocks at 1001
      await assertWithinGuestQuota(agencyAId, wedA1Id, 800);
      await assert.rejects(() => assertWithinGuestQuota(agencyAId, wedA1Id, 1001));

      // ── TEST 7: Return-URL /verify Reconciliation & Cross-Agency 403 Isolation ──────
      const seasonB = await httpJson(
        baseUrl,
        'POST',
        '/planner/billing/checkout',
        { Cookie: cookieB },
        { skuCode: 'season_5_pack' }
      );
      assert.equal(seasonB.status, 201);
      const ordSeasonBId = seasonB.data.orderId;

      // Cross-agency verify must return 403
      const crossVerify = await httpJson(
        baseUrl,
        'GET',
        `/planner/billing/orders/${ordSeasonBId}/verify`,
        { Cookie: cookieA }
      );
      assert.equal(crossVerify.status, 403);

      // Mark mock Cashfree order PAID and reconcile via Agency B return-URL /verify
      setMockWeddingCashfreeOrderState(ordSeasonBId, {
        orderStatus: 'PAID',
        cfPaymentId: 'cf_pay_season_b_85',
        orderAmountInr: seasonB.data.amountInr,
      });
      const verifyB = await httpJson(
        baseUrl,
        'GET',
        `/planner/billing/orders/${ordSeasonBId}/verify`,
        { Cookie: cookieB }
      );
      assert.equal(verifyB.status, 200);
      assert.equal(verifyB.data.order.status, 'PAID');
      assert.ok(String(verifyB.data.order.invoiceNumber || '').startsWith('THW-'));
      assert.equal((await Agency.findById(agencyBId).lean())?.entitlements?.eventCreditsRemaining, 5);

      // ── TEST 8: Cross-Agency Invoice 403 & Valid %PDF- Download ──────────────────
      const crossInv = await httpJson(
        baseUrl,
        'GET',
        `/planner/billing/invoices/${ordSeasonBId}/pdf`,
        { Cookie: cookieA }
      );
      assert.equal(crossInv.status, 403);

      const invB = await httpJson(
        baseUrl,
        'GET',
        `/planner/billing/invoices/${ordSeasonBId}/pdf`,
        { Cookie: cookieB }
      );
      assert.equal(invB.status, 200);
      assert.ok(invB.data.downloadUrl);
      assert.ok(invB.data.fileName.endsWith('.pdf'));

      const pdfUrl = String(invB.data.downloadUrl).startsWith('http')
        ? String(invB.data.downloadUrl)
        : `${rootUrl}${invB.data.downloadUrl}`;
      const pdfBytesRes = await fetch(pdfUrl);
      assert.equal(pdfBytesRes.status, 200);
      const pdfBuf = Buffer.from(await pdfBytesRes.arrayBuffer());
      assert.equal(pdfBuf.subarray(0, 5).toString('ascii'), '%PDF-');
      assert.ok(pdfBuf.length > 1200, 'Generated GST Tax Invoice PDF must be non-trivial');

      // ── TEST 9: Stale PENDING -> EXPIRED Cron Sweep ──────────────────────────────
      const staleOrderId = checkoutTier15.data.orderId;
      await PaymentOrder.updateOne(
        { orderId: staleOrderId },
        { $set: { orderExpiryTime: new Date(Date.now() - 5 * 60 * 1000) } }
      );
      const cronRes = await httpJson(
        baseUrl,
        'POST',
        '/cron/tick',
        { Authorization: 'Bearer kernel_cron_secret_123' },
        {}
      );
      assert.equal(cronRes.status, 200);
      assert.ok(cronRes.data.billingExpiryStats?.expiredCount >= 1);
      const staleDocAfter = await PaymentOrder.findOne({ orderId: staleOrderId }).lean();
      assert.equal(staleDocAfter?.status, 'EXPIRED');

      // ── TEST 10: REFUND_STATUS_WEBHOOK Credit & Add-On Reversal ──────────────────
      const refundSingleRaw = JSON.stringify({
        type: 'REFUND_STATUS_WEBHOOK',
        data: {
          refund: {
            order_id: ordSingleId,
            cf_refund_id: 'cf_ref_85_single',
            refund_status: 'SUCCESS',
            refund_note: 'Customer requested cancellation',
          },
        },
      });
      const refundSingleRes = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': signCfWebhook(refundSingleRaw, ts, 'test_wedding_cf_secret_2026'),
        },
        refundSingleRaw
      );
      assert.equal(refundSingleRes.status, 200);
      assert.equal(refundSingleRes.data.status, 'REFUNDED');
      assert.equal(
        (await Agency.findById(agencyAId).lean())?.entitlements?.eventCreditsRemaining,
        0,
        'Unused credit from single_wedding order must be reversed cleanly'
      );
      const reversalEntry = await BillingLedger.findOne({
        orderId: ordSingleId,
        entryType: 'REFUND_REVERSAL',
      }).lean();
      assert.ok(reversalEntry);
      assert.equal(reversalEntry.creditsDelta, -1);
      assert.ok(reversalEntry.totalPaise < 0);

      // Duplicate refund retry is idempotent
      const refundDupRes = await httpJson(
        baseUrl,
        'POST',
        '/webhooks/cashfree',
        {
          'x-webhook-timestamp': ts,
          'x-webhook-signature': signCfWebhook(refundSingleRaw, ts, 'test_wedding_cf_secret_2026'),
        },
        refundSingleRaw
      );
      assert.equal(refundDupRes.status, 200);
      assert.equal(refundDupRes.data.deduped, true);

      // Refund WABA + Guest Boost add-ons cleanly
      for (const [oId, refId] of [
        [wabaOrdId, 'cf_ref_waba'],
        [boostOrdId, 'cf_ref_boost'],
      ] as const) {
        const rawRef = JSON.stringify({
          type: 'REFUND_STATUS_WEBHOOK',
          data: { refund: { order_id: oId, cf_refund_id: refId, refund_status: 'PROCESSED' } },
        });
        const rRes = await httpJson(
          baseUrl,
          'POST',
          '/webhooks/cashfree',
          {
            'x-webhook-timestamp': ts,
            'x-webhook-signature': signCfWebhook(rawRef, ts, 'test_wedding_cf_secret_2026'),
          },
          rawRef
        );
        assert.equal(rRes.status, 200);
      }
      const wedAfterRefunds = await Wedding.findById(wedA1Id).lean();
      assert.equal(wedAfterRefunds?.wabaAddonUnlocked, false);
      assert.equal(wedAfterRefunds?.guestCapBoost, 0);

      // ── TEST 11: Legacy POST /planner/agency/plan Blocked in Production ──────────
      process.env.NODE_ENV = 'production';
      const prodBypassAttempt = await httpJson(
        baseUrl,
        'POST',
        '/planner/agency/plan',
        { Cookie: cookieA },
        { action: 'dev_topup' }
      );
      process.env.NODE_ENV = prevNodeEnv;
      assert.equal(prodBypassAttempt.status, 403);
      assert.equal(prodBypassAttempt.data.code, 'PROD_PAYMENT_VERIFICATION_REQUIRED');

      console.log('ALL SUITE 25v CASHFREE CHECKOUT, GST ENGINE & INVOICE PDF TESTS PASSED!');
    } finally {
      server.close();
    }
  } finally {
    process.env.CASHFREE_ENV = prevEnv;
    process.env.CASHFREE_CLIENT_SECRET = prevSecret;
    process.env.CASHFREE_WEBHOOK_SECRET = prevWhSecret;
    if (prevJwtSecret === undefined) delete process.env.WEDDING_JWT_SECRET;
    else process.env.WEDDING_JWT_SECRET = prevJwtSecret;
    process.env.NODE_ENV = prevNodeEnv;
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('SUITE 25v FAILED:', err);
  process.exit(1);
});
