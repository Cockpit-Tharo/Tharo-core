import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'hq-cc-client-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'hq-cc-client-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'hq-cc-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'hq-cc-connector-key-32chars!!';
process.env.HQ_JWT_SECRET = 'hq-cc-isolated-hq-only-jwt-secret-64chars-distinct!';
process.env.META_WEBHOOK_VERIFY_TOKEN = 'hq_cc_verify_token';

import { app } from '../server';
import User from '../core/auth/User';
import Tenant from '../core/tenant/Tenant';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { generateTotpSecret, generateTotpCode } from '../core/hq/totpService';
import { invalidatePlatformRuntimeConfigCache } from '../core/hq/PlatformRuntimeConfig';
import { invalidatePlatformTenantContextCache } from '../core/hq/platformStatusMiddleware';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  url: string,
  method = 'GET',
  headers: Record<string, string> = {},
  body?: unknown
) {
  const res = await fetch(url, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

async function runTests() {
  console.log('🧪 Starting HQ Command Center, Downtime & Page Controls Tests...');

  const origTotpSecret = process.env.HQ_TOTP_SECRET;
  const origRequireTotp = process.env.HQ_REQUIRE_TOTP;
  const origAllowedCidrs = process.env.HQ_ALLOWED_CIDRS;
  const origOwnerEmails = process.env.HQ_OWNER_EMAILS;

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
    invalidatePlatformRuntimeConfigCache();
    invalidatePlatformTenantContextCache();

    // Seed founder + regular tenant admin + super admin
    const founderPass = 'FounderStrong!2026';
    const founder = await User.create({
      name: 'Himank Founder',
      email: 'himank.founder@tharo.tech',
      passwordHash: await hashPassword(founderPass),
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    const loginRes = await httpJson(`${baseUrl}/api/hq/auth/login`, 'POST', {}, {
      email: founder.email,
      password: founderPass,
      totpCode: generateTotpCode(testTotpSecret),
    });
    assert.equal(loginRes.status, 200, `HQ login failed: ${JSON.stringify(loginRes.data)}`);
    const hqToken = String(loginRes.data.accessToken);
    assert.ok(hqToken);

    // 1. RBAC isolation: unauthenticated and non-HQ bearer rejected
    const unauthCfg = await httpJson(`${baseUrl}/api/hq/platform/config`);
    assert.equal(unauthCfg.status, 401);

    // 2. Create Workspace via HQ + Initial Wallet
    const createWs = await httpJson(
      `${baseUrl}/api/hq/workspaces`,
      'POST',
      { Authorization: `Bearer ${hqToken}` },
      {
        name: 'HQ Managed Salon',
        slug: 'hq-managed-salon',
        vertical: 'salon',
        planTier: 'enterprise',
        initialWalletInr: 750,
        ownerEmail: 'owner@hqsalon.in',
        ownerName: 'Salon Owner',
      }
    );
    assert.equal(createWs.status, 201, `HQ workspace create failed: ${JSON.stringify(createWs.data)}`);
    const tenantId = String(createWs.data.workspace.tenantId);
    assert.ok(createWs.data.inviteUrl.includes('/accept-invite?token='));

    const tenantAdmin = await User.create({
      name: 'Salon Admin',
      email: 'admin@hqsalon.in',
      passwordHash: await hashPassword('SalonAdmin!2026'),
      role: 'TENANT_ADMIN',
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isActive: true,
    });

    const tenantToken = signAccessToken({
      userId: tenantAdmin._id.toString(),
      email: tenantAdmin.email,
      role: 'TENANT_ADMIN',
      tenantId,
    });
    const superAdminToken = signAccessToken({
      userId: founder._id.toString(),
      email: founder.email,
      role: 'SUPER_ADMIN',
      tenantId,
    });

    // Cross-boundary check: Tenant Admin JWT rejected on HQ endpoint
    const tenantOnHq = await httpJson(`${baseUrl}/api/hq/workspaces`, 'GET', {
      Authorization: `Bearer ${tenantToken}`,
    });
    assert.equal(tenantOnHq.status, 401);

    // 3. Wallet Adjust & Page Override Patch via HQ
    const walletAdj = await httpJson(
      `${baseUrl}/api/hq/workspaces/${tenantId}/wallet`,
      'POST',
      { Authorization: `Bearer ${hqToken}` },
      { type: 'credit', amountInr: 250, reason: 'Promo Bonus' }
    );
    assert.equal(walletAdj.status, 200);
    assert.equal(walletAdj.data.balanceAfter, 1000);

    const patchWs = await httpJson(
      `${baseUrl}/api/hq/workspaces/${tenantId}`,
      'PATCH',
      { Authorization: `Bearer ${hqToken}` },
      {
        entitlements: {
          maxWhatsAppNumbers: 5,
          maxAgentSeats: 20,
          disabledPages: ['reports'],
        },
        hqNotes: 'Priority launch partner',
      }
    );
    assert.equal(patchWs.status, 200);

    // Disabled page enforced cleanly on tenant endpoint & surfaced in /api/platform/status
    const statusAfterPageDisable = await httpJson(`${baseUrl}/api/platform/status?vertical=salon`, 'GET', {
      Authorization: `Bearer ${tenantToken}`,
    });
    assert.equal(statusAfterPageDisable.status, 200);
    assert.ok(statusAfterPageDisable.data.disabledPages.includes('reports'));

    const blockedReport = await httpJson(
      `${baseUrl}/api/salon/reports/summary?scope=week`,
      'GET',
      { Authorization: `Bearer ${tenantToken}` }
    );
    assert.equal(blockedReport.status, 503);
    assert.equal(blockedReport.data.code, 'FEATURE_DISABLED');

    // 4. Read-Only Freeze Mode: blocks POST, allows GET, Founder bypasses
    const setReadOnly = await httpJson(
      `${baseUrl}/api/hq/platform/downtime`,
      'PUT',
      { Authorization: `Bearer ${hqToken}` },
      {
        mode: 'read_only',
        scope: 'verticals',
        targetVerticals: ['salon'],
        title: 'DB Index Upgrade',
        message: 'Read-only mode for 3 minutes.',
        allowFounderBypass: true,
      }
    );
    assert.equal(setReadOnly.status, 200);

    const postDuringReadOnly = await httpJson(
      `${baseUrl}/api/salon/clients`,
      'POST',
      { Authorization: `Bearer ${tenantToken}` },
      { name: 'Blocked Client', phone: '+919820012345' }
    );
    assert.equal(postDuringReadOnly.status, 503);
    assert.equal(postDuringReadOnly.data.code, 'MAINTENANCE_READ_ONLY');

    const getDuringReadOnly = await httpJson(`${baseUrl}/api/salon/services`, 'GET', {
      Authorization: `Bearer ${tenantToken}`,
    });
    assert.notEqual(getDuringReadOnly.status, 503, 'GET requests must remain allowed during read_only');

    // Founder bypass succeeds
    const superAdminStatus = await httpJson(`${baseUrl}/api/platform/status?vertical=salon`, 'GET', {
      Authorization: `Bearer ${superAdminToken}`,
    });
    assert.equal(superAdminStatus.data.bypassed, true);
    assert.equal(superAdminStatus.data.mode, 'operational');

    // 5. Full Maintenance Mode: blocks tenant GET, keeps /health, /api/webhook & /api/hq alive!
    const setMaint = await httpJson(
      `${baseUrl}/api/hq/platform/downtime`,
      'PUT',
      { Authorization: `Bearer ${hqToken}` },
      {
        mode: 'maintenance',
        scope: 'global',
        title: 'Scheduled Release',
        message: 'System upgrade in progress.',
        allowFounderBypass: true,
      }
    );
    assert.equal(setMaint.status, 200);

    const blockedTenantGet = await httpJson(`${baseUrl}/api/salon/services`, 'GET', {
      Authorization: `Bearer ${tenantToken}`,
    });
    assert.equal(blockedTenantGet.status, 503);
    assert.equal(blockedTenantGet.data.code, 'MAINTENANCE_MODE');

    const webhookChallenge = await fetch(
      `${baseUrl}/api/webhook?hub.mode=subscribe&hub.verify_token=hq_cc_verify_token&hub.challenge=CHALLENGE_OK`
    );
    assert.equal(webhookChallenge.status, 200, 'Meta webhook MUST remain active during maintenance');

    const hqStillUp = await httpJson(`${baseUrl}/api/hq/ops/overview`, 'GET', {
      Authorization: `Bearer ${hqToken}`,
    });
    assert.equal(hqStillUp.status, 200);
    assert.equal(hqStillUp.data.runtime.mongoConnected, true);

    // 6. Ops job + Restore operational
    const restoreRes = await httpJson(
      `${baseUrl}/api/hq/platform/downtime`,
      'PUT',
      { Authorization: `Bearer ${hqToken}` },
      { mode: 'operational', scope: 'global' }
    );
    assert.equal(restoreRes.status, 200);

    const flushRes = await httpJson(
      `${baseUrl}/api/hq/ops/run-job`,
      'POST',
      { Authorization: `Bearer ${hqToken}` },
      { job: 'flush_platform_cache' }
    );
    assert.equal(flushRes.status, 200);

    const afterRestoreStatus = await httpJson(`${baseUrl}/api/platform/status?vertical=salon`);
    assert.equal(afterRestoreStatus.data.mode, 'operational');
    assert.equal(afterRestoreStatus.data.downtime.active, false);

    // Sanity check Tenant saved values
    const dbTenant = await Tenant.findById(tenantId).lean();
    assert.equal(dbTenant?.wallet?.balance, 1000);
    assert.equal(dbTenant?.hqNotes, 'Priority launch partner');

    console.log('✅ All HQ Command Center, Downtime & Page Controls Tests PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    closeRealtimeEventHub();
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});

    if (origTotpSecret === undefined) delete process.env.HQ_TOTP_SECRET;
    else process.env.HQ_TOTP_SECRET = origTotpSecret;
    if (origRequireTotp === undefined) delete process.env.HQ_REQUIRE_TOTP;
    else process.env.HQ_REQUIRE_TOTP = origRequireTotp;
    if (origAllowedCidrs === undefined) delete process.env.HQ_ALLOWED_CIDRS;
    else process.env.HQ_ALLOWED_CIDRS = origAllowedCidrs;
    if (origOwnerEmails === undefined) delete process.env.HQ_OWNER_EMAILS;
    else process.env.HQ_OWNER_EMAILS = origOwnerEmails;
  }
}

runTests().catch((err) => {
  console.error('❌ HQ Command Center test failed:', err);
  process.exit(1);
});
