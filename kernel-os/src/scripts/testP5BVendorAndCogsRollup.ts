import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p5b-client-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p5b-client-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p5b-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p5b-connector-key-32chars!!';
process.env.HQ_JWT_SECRET = 'p5b-isolated-hq-only-jwt-secret-64chars-distinct-from-client!';

import { app } from '../server';
import User from '../core/auth/User';
import Tenant from '../core/tenant/Tenant';
import { hashPassword } from '../core/auth/authService';
import { generateTotpSecret, generateTotpCode } from '../core/hq/totpService';
import { computeMonthlyEquivalentInr } from '../core/hq/VendorSubscription';
import TenantDailyCogs from '../core/hq/TenantDailyCogs';
import { toUtcDateKey } from '../core/hq/cogsRollupService';
import { logAiUsage } from '../core/ai/geminiService';
import { recordTenantR2Usage } from '../core/media/r2StorageService';
import WalletTransaction from '../core/wallet/WalletTransaction';
import CallRecord from '../models/telephony/CallRecord';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function runTests() {
  console.log('🧪 Starting P5-B Vendor Ledger, Nightly COGS Rollup & Margin Tests...');

  const origTotpSecret = process.env.HQ_TOTP_SECRET;
  const origAllowedCidrs = process.env.HQ_ALLOWED_CIDRS;
  const origOwnerEmails = process.env.HQ_OWNER_EMAILS;
  const origRequireTotp = process.env.HQ_REQUIRE_TOTP;

  const testTotpSecret = generateTotpSecret();
  process.env.HQ_TOTP_SECRET = testTotpSecret;
  process.env.HQ_REQUIRE_TOTP = 'true';
  delete process.env.HQ_ALLOWED_CIDRS;
  delete process.env.HQ_OWNER_EMAILS;

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // ── 1. Unit check: computeMonthlyEquivalentInr ──
    assert.equal(
      computeMonthlyEquivalentInr({ amountOriginal: 10, currency: 'USD', billingCycle: 'monthly', fxRateSnapshot: 85 }),
      850
    );
    assert.equal(
      computeMonthlyEquivalentInr({ amountOriginal: 12000, currency: 'INR', billingCycle: 'yearly', fxRateSnapshot: 85 }),
      1000
    );
    assert.equal(
      computeMonthlyEquivalentInr({ amountOriginal: 120, currency: 'USD', billingCycle: 'one_time', fxRateSnapshot: 85 }),
      0
    );
    console.log('  1. VendorSubscription monthly INR equivalence math verified.');

    // ── 2. Authenticate founder via isolated HQ 2FA login ──
    const owner = await User.create({
      name: 'Founder P5B',
      email: 'founder-p5b@tharo.tech',
      passwordHash: await hashPassword('FounderPass123!'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    const unauthRes = await fetch(`${baseUrl}/api/hq/vendors`);
    assert.equal(unauthRes.status, 401, 'Unauthenticated GET /api/hq/vendors rejected with 401');

    const loginRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: owner.email,
        password: 'FounderPass123!',
        totpCode: generateTotpCode(testTotpSecret),
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody: any = await loginRes.json();
    const hqToken = loginBody.accessToken;
    const hqHeaders = {
      Authorization: `Bearer ${hqToken}`,
      'Content-Type': 'application/json',
    };

    // ── 3. VendorSubscription CRUD & Summary Totals ──
    const createUsdRes = await fetch(`${baseUrl}/api/hq/vendors`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({
        vendorName: 'Render Web Service',
        category: 'hosting',
        planLabel: 'Starter 512MB',
        billingCycle: 'monthly',
        amountOriginal: 10,
        currency: 'USD',
        fxRateSnapshot: 85,
      }),
    });
    assert.equal(createUsdRes.status, 201);
    const createdUsd: any = await createUsdRes.json();
    assert.equal(createdUsd.vendor.monthlyEquivalentInr, 850);

    const createInrRes = await fetch(`${baseUrl}/api/hq/vendors`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({
        vendorName: 'Domain Registrar',
        category: 'domain',
        planLabel: 'tharo.tech Annual',
        billingCycle: 'yearly',
        amountOriginal: 12000,
        currency: 'INR',
      }),
    });
    assert.equal(createInrRes.status, 201);
    const createdInr: any = await createInrRes.json();
    assert.equal(createdInr.vendor.monthlyEquivalentInr, 1000);

    const listRes = await fetch(`${baseUrl}/api/hq/vendors`, { headers: hqHeaders });
    assert.equal(listRes.status, 200);
    const listBody: any = await listRes.json();
    assert.equal(listBody.vendors.length, 2);
    assert.equal(listBody.summary.activeCount, 2);
    assert.equal(listBody.summary.totalMonthlyFixedInr, 1850);

    // Update vendor amount and verify recalculated monthlyEquivalentInr
    const patchRes = await fetch(`${baseUrl}/api/hq/vendors/${createdUsd.vendor._id}`, {
      method: 'PATCH',
      headers: hqHeaders,
      body: JSON.stringify({ amountOriginal: 20 }),
    });
    assert.equal(patchRes.status, 200);
    const patchedBody: any = await patchRes.json();
    assert.equal(patchedBody.vendor.monthlyEquivalentInr, 1700);

    // Delete yearly vendor so remaining active fixed monthly = ₹1,700
    const delRes = await fetch(`${baseUrl}/api/hq/vendors/${createdInr.vendor._id}`, {
      method: 'DELETE',
      headers: hqHeaders,
    });
    assert.equal(delRes.status, 200);
    console.log('  2. VendorSubscription CRUD & active monthly INR summary verified.');

    // ── 4. Seed Tenant Usage + Revenue, Trigger COGS Rollup, Verify Margin API ──
    const tenant = await Tenant.create({
      name: 'Glow Studio Salon',
      slug: 'glow-studio-p5b',
      vertical: 'salon',
      planTier: 'standard_pro',
      active: true,
    });

    // Seed LLM + STT usage logs
    await logAiUsage({
      tenantId: tenant._id.toString(),
      mode: 'pipo_copilot',
      operationType: 'llm',
      keySource: 'default_pipo',
      provider: 'gemini',
      model: 'gemini-3.1-flash-lite',
      promptTokens: 50000,
      completionTokens: 10000,
      succeeded: true,
    });
    await logAiUsage({
      tenantId: tenant._id.toString(),
      mode: 'voice_analysis',
      operationType: 'stt',
      keySource: 'default_pipo',
      provider: 'soniox',
      model: 'stt-async-v3',
      audioDurationSeconds: 120,
      succeeded: true,
    });

    // Seed Telephony CallRecord
    await CallRecord.create({
      tenantId: tenant._id,
      vertical: 'salon',
      phone: '+919900000002',
      mode: 'twilio',
      channel: 'TWILIO_PSTN',
      callSid: 'CA_P5B_TEST_001',
      direction: 'outbound',
      status: 'completed',
      durationSeconds: 180,
      billedMinutes: 3,
      cost: 12.5,
    });

    // Seed Wallet top-up revenue
    await WalletTransaction.create({
      tenantId: tenant._id,
      type: 'credit',
      amount: 500,
      balanceBefore: 0,
      balanceAfter: 500,
      category: 'manual_recharge',
      description: 'P5-B test wallet top-up',
      walletScope: 'inr',
    });

    // Seed R2 storage bytes (~100 MB)
    await recordTenantR2Usage(tenant._id.toString(), { bytesDelta: 100 * 1024 * 1024, classAOps: 1 });

    const todayKey = toUtcDateKey(new Date());
    const rollupRes = await fetch(`${baseUrl}/api/hq/cogs/rollup`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({ dateKey: todayKey }),
    });
    assert.equal(rollupRes.status, 200);
    const rollupBody: any = await rollupRes.json();
    assert.equal(rollupBody.success, true);
    assert.equal(rollupBody.dateKey, todayKey);
    assert.ok(rollupBody.tenantsProcessed >= 1);

    const dailyDoc = await TenantDailyCogs.findOne({ tenantId: tenant._id, dateKey: todayKey }).lean();
    assert.ok(dailyDoc, 'TenantDailyCogs record created for today');
    assert.ok(dailyDoc.aiTotalTokens === 60000, 'LLM tokens rolled up');
    assert.ok(dailyDoc.aiLlmCostInr > 0, 'LLM COGS rolled up');
    assert.ok(dailyDoc.sttCostInr > 0 && dailyDoc.sttMinutes === 2, 'STT COGS & minutes rolled up');
    assert.equal(dailyDoc.telephonyCostInr, 12.5, 'Telephony cost rolled up');
    assert.equal(dailyDoc.revenueWalletTopupInr, 500, 'Wallet top-up revenue rolled up');
    assert.ok(dailyDoc.revenueSubscriptionInr > 0, 'Prorated subscription revenue rolled up');
    assert.ok(dailyDoc.r2StorageBytesSnapshot >= 100 * 1024 * 1024, 'R2 storage bytes snapshotted');

    const marginsRes = await fetch(`${baseUrl}/api/hq/cogs/margins?days=30`, { headers: hqHeaders });
    assert.equal(marginsRes.status, 200);
    const marginsBody: any = await marginsRes.json();
    assert.equal(marginsBody.summary.monthlyFixedVendorInr, 1700);
    assert.equal(marginsBody.summary.periodFixedVendorInr, 1700);
    assert.ok(marginsBody.summary.totalRevenueInr >= 500);
    assert.ok(marginsBody.summary.totalVariableCogsInr >= 12.5);
    assert.equal(marginsBody.byVertical.length, 1);
    assert.equal(marginsBody.byVertical[0].vertical, 'salon');
    assert.equal(marginsBody.byTenant.length, 1);
    assert.equal(marginsBody.byTenant[0].slug, 'glow-studio-p5b');
    assert.equal(marginsBody.byTenant[0].isUnprofitable, false);
    console.log('  3. $group COGS rollup & GET /api/hq/cogs/margins telemetry verified.');

    console.log('✅ All P5-B tests passed!');
  } finally {
    if (origTotpSecret !== undefined) process.env.HQ_TOTP_SECRET = origTotpSecret;
    else delete process.env.HQ_TOTP_SECRET;
    if (origAllowedCidrs !== undefined) process.env.HQ_ALLOWED_CIDRS = origAllowedCidrs;
    else delete process.env.HQ_ALLOWED_CIDRS;
    if (origOwnerEmails !== undefined) process.env.HQ_OWNER_EMAILS = origOwnerEmails;
    else delete process.env.HQ_OWNER_EMAILS;
    if (origRequireTotp !== undefined) process.env.HQ_REQUIRE_TOTP = origRequireTotp;
    else delete process.env.HQ_REQUIRE_TOTP;

    await closeRealtimeEventHub();
    await disconnectRedis();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P5-B tests failed:', err);
    process.exit(1);
  });
