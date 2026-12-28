import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'hq-bill-jwt-access-secret-32chars!!';
process.env.JWT_REFRESH_SECRET = 'hq-bill-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'hq-bill-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'hq-bill-connector-key-32chars!!!';
process.env.HQ_JWT_SECRET = 'hq-bill-hq-jwt-secret-64chars-distinct-key-xyz!!';
process.env.HQ_OWNER_EMAILS = 'hq-test@tharo.tech';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import HqSession from '../core/hq/HqSession';
import { signHqToken } from '../core/hq/hqAuthMiddleware';
import SaasCheckoutOrder from '../core/billing/SaasCheckoutOrder';
import WalletTransaction from '../core/wallet/WalletTransaction';
import TenantDailyCogs from '../core/hq/TenantDailyCogs';
import { runDailyCogsRollup } from '../core/hq/cogsRollupService';
import { hashPassword } from '../core/auth/authService';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(url: string, token?: string) {
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('Testing Phase 3: HQ Billing Ledger, Wallet History & COGS Bug Fix...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const hqOwner = await User.create({
      name: 'HQ Founder',
      email: 'hq-test@tharo.tech',
      passwordHash: await hashPassword('FounderPass!2026'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });
    const session = await HqSession.create({
      sid: 'hq-bill-test-sid-001',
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
      sid: session.sid,
      totpVerified: true,
    });

    const tenant = await Tenant.create({
      name: 'Central Salon HQ Test',
      slug: 'central-salon-hq-test',
      vertical: 'salon',
      planTier: 'pro',
      billingStatus: 'active',
      active: true,
      wallet: { balance: 1200, currency: 'INR' },
      pipoCredits: {
        planTierKey: 'growth_4999',
        monthlyQuota: 2500,
        monthlyRemaining: 2100,
        topUpBalance: 2000,
        usedThisCycle: 400,
        lifetimeUsed: 400,
        cycleResetAt: new Date(Date.now() + 30 * 86400_000),
      },
    });

    const todayKey = new Date().toISOString().slice(0, 10);
    const now = new Date(`${todayKey}T08:00:00.000Z`);

    // 1. Create a real paid subscription order (₹4,999) + a Pipo credit pack transaction (2000 Cr priced at ₹499!)
    await SaasCheckoutOrder.create({
      orderId: 'ORD_TEST_SUB_001',
      orderType: 'new_workspace',
      userId: hqOwner._id,
      targetTenantId: tenant._id,
      tenantId: tenant._id,
      workspaceName: tenant.name,
      vertical: 'salon',
      planTier: 'pro',
      amountInr: 4999,
      status: 'paid',
      cfPaymentId: 'CF_PAY_SUB_001',
      paidAt: now,
      createdAt: now,
    });

    await WalletTransaction.create({
      tenantId: tenant._id,
      walletScope: 'pipo_credits',
      type: 'credit',
      amount: 2000, // CREDIT UNITS (must NOT be summed as ₹2,000!)
      creditsDelta: 2000,
      packPriceInr: 499, // ACTUAL RUPEES PAID!
      balanceBefore: 2100,
      balanceAfter: 4100,
      category: 'pipo_credit_pack',
      description: 'Recharged Starter Pack (₹499 -> 2000 Cr)',
      createdAt: now,
    });

    await WalletTransaction.create({
      tenantId: tenant._id,
      walletScope: 'inr',
      type: 'credit',
      amount: 1000,
      balanceBefore: 200,
      balanceAfter: 1200,
      category: 'manual_recharge',
      description: 'INR wallet recharge',
      createdAt: now,
    });

    // 2. Run COGS rollup and assert revenue = ₹4,999 (sub) + ₹499 (packPriceInr) + ₹1,000 (INR recharge) = ₹6,498 (NOT ₹7,999!)
    const rollup = await runDailyCogsRollup(todayKey);
    assert.equal(rollup.tenantsProcessed, 1);
    const cogsRow: any = await TenantDailyCogs.findOne({ tenantId: tenant._id, dateKey: todayKey }).lean();
    assert.ok(cogsRow);
    assert.equal(cogsRow.revenueSubscriptionInr, 4999);
    assert.equal(cogsRow.revenueWalletTopupInr, 1499, 'Expected packPriceInr (499) + manual INR recharge (1000) = 1499');
    assert.equal(cogsRow.totalRevenueInr, 6498);

    // 3. Unauthenticated callers must get 401 on all 4 new HQ routes
    for (const p of [
      '/api/hq/billing/overview',
      '/api/hq/billing/orders',
      '/api/hq/billing/transactions',
      `/api/hq/workspaces/${tenant._id}/wallet-ledger`,
    ]) {
      const unauth = await httpJson(`${baseUrl}${p}`);
      assert.equal(unauth.status, 401, `Expected 401 on ${p}`);
    }

    // 4. Authenticated HQ owner gets exact live data
    const ov = await httpJson(`${baseUrl}/api/hq/billing/overview?days=30`, hqToken);
    assert.equal(ov.status, 200);
    assert.equal(ov.data.revenue.windowSubscriptionsInr, 4999);
    assert.equal(ov.data.revenue.windowWalletCreditsInr, 1499);
    assert.equal(ov.data.liabilities.totalPipoUnallocatedCredits, 4100);
    assert.equal(ov.data.liabilities.totalInrWalletLiability, 1200);

    const ord = await httpJson(`${baseUrl}/api/hq/billing/orders`, hqToken);
    assert.equal(ord.status, 200);
    assert.equal(ord.data.total, 1);
    assert.equal(ord.data.orders[0].cfPaymentId, 'CF_PAY_SUB_001');

    const txs = await httpJson(`${baseUrl}/api/hq/billing/transactions?walletScope=pipo_credits`, hqToken);
    assert.equal(txs.status, 200);
    assert.equal(txs.data.total, 1);
    assert.equal(txs.data.transactions[0].packPriceInr, 499);

    const drill = await httpJson(`${baseUrl}/api/hq/workspaces/${tenant._id}/wallet-ledger`, hqToken);
    assert.equal(drill.status, 200);
    assert.equal(drill.data.orders.length, 1);
    assert.equal(drill.data.transactions.length, 2);

    console.log('✅ All Phase 3 HQ Billing Ledger & COGS Bug Fix tests PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeRealtimeEventHub().catch(() => {});
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
