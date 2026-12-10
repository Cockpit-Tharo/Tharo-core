import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p5c-client-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p5c-client-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p5c-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p5c-connector-key-32chars!!';
process.env.HQ_JWT_SECRET = 'p5c-isolated-hq-only-jwt-secret-64chars-distinct-from-client!';

import { app } from '../server';
import User from '../core/auth/User';
import Tenant from '../core/tenant/Tenant';
import SystemEventLog from '../core/logging/SystemEventLog';
import WebhookDeadLetter from '../core/webhook/WebhookDeadLetter';
import { hashPassword } from '../core/auth/authService';
import { generateTotpSecret, generateTotpCode } from '../core/hq/totpService';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function runTests() {
  console.log('🧪 Starting P5-C Client Health Telemetry & Multi-Tenant System Audit Logs Tests...');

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
    // ── 1. Unauthenticated /api/hq/health & /api/hq/logs rejected ──
    const unauthHealth = await fetch(`${baseUrl}/api/hq/health`);
    assert.equal(unauthHealth.status, 401);
    const unauthLogs = await fetch(`${baseUrl}/api/hq/logs`);
    assert.equal(unauthLogs.status, 401);

    const owner = await User.create({
      name: 'Founder P5C',
      email: 'founder-p5c@tharo.tech',
      passwordHash: await hashPassword('FounderPass123!'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });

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
    const hqToken = ((await loginRes.json()) as any).accessToken;
    const hqHeaders = {
      Authorization: `Bearer ${hqToken}`,
      'Content-Type': 'application/json',
    };

    // ── 2. Seed Healthy Tenant & Critical Tenant ──
    const healthyTenant = await Tenant.create({
      name: 'Healthy Dental',
      slug: 'healthy-dental-p5c',
      vertical: 'dental',
      planTier: 'standard_pro',
      active: true,
      wallet: { balance: 1500, currency: 'INR', autoRechargeEnabled: false, thresholdAlertPaise: 10000 },
      channels: [
        {
          channelId: 'ch_healthy',
          label: 'Main',
          wabaId: 'waba_h1',
          phoneNumberId: 'pn_h1',
          displayPhoneNumber: '+919900000101',
          accessToken: 'enc:secret',
          webhookVerifyToken: 'verify_1',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_1K',
          isDefault: true,
          assignedQueues: [],
          circuitBreakerOpen: false,
          dailyUniqueContacts24h: 100,
        },
      ],
    });

    const criticalTenant = await Tenant.create({
      name: 'Critical Salon',
      slug: 'critical-salon-p5c',
      vertical: 'salon',
      planTier: 'enterprise',
      active: true,
      wallet: { balance: 50, currency: 'INR', autoRechargeEnabled: false, thresholdAlertPaise: 10000 },
      metaBilling: {
        mode: 'direct_to_meta',
        paymentStatus: 'payment_issue',
        cycleStartAt: new Date(),
        cycleBillableCount: 0,
        cycleFreeTierCount: 0,
        cycleCategoryCounts: { marketing: 0, utility: 0, authentication: 0, service: 0 },
      },
      channels: [
        {
          channelId: 'ch_crit',
          label: 'Main',
          wabaId: 'waba_c1',
          phoneNumberId: 'pn_c1',
          displayPhoneNumber: '+919900000202',
          accessToken: 'enc:secret',
          webhookVerifyToken: 'verify_2',
          qualityRating: 'RED',
          messagingLimitTier: 'TIER_1K',
          isDefault: true,
          assignedQueues: [],
          circuitBreakerOpen: true,
          dailyUniqueContacts24h: 920,
        },
      ],
    });

    await User.create({
      name: 'Active Seat',
      email: 'seat@healthy-dental.test',
      passwordHash: await hashPassword('SeatPass123!'),
      role: 'TENANT_ADMIN',
      tenantId: healthyTenant._id,
      isActive: true,
      lastLogin: new Date(),
    });

    await WebhookDeadLetter.create({
      tenantId: criticalTenant._id,
      source: 'meta_whatsapp',
      rawPayload: { entry: [] },
      headers: {},
      status: 'pending_replay',
      errorMessage: 'Simulated transient timeout',
    });

    const seededLog = await SystemEventLog.create({
      timestamp: new Date(),
      level: 'ERROR',
      category: 'WEBHOOK',
      vertical: 'salon',
      action: 'META_WEBHOOK_FAILURE',
      summary: 'Webhook failed for salon checkout',
      tenantId: criticalTenant._id,
      tenantSlug: criticalTenant.slug,
      shardTag: criticalTenant._id.toString(),
      details: {
        customerPhone: '+919876543210',
        apiKey: 'sk-live-secret-99999',
        authorization: 'Bearer eyJhbGciOiJIUzI1NiJ9.supersecretpayload.sig',
        safeMetric: 42,
      },
      errorDetails: {
        message: 'Upstream 502 with Bearer superSecretToken123456',
        httpStatus: 502,
      },
      source: 'webhookRouter',
    });

    // ── 3. Verify GET /api/hq/health ──
    const healthRes = await fetch(`${baseUrl}/api/hq/health`, { headers: hqHeaders });
    assert.equal(healthRes.status, 200);
    const healthBody: any = await healthRes.json();
    assert.equal(healthBody.summary.totalTenants, 2);
    assert.equal(healthBody.summary.healthyCount, 1);
    assert.equal(healthBody.summary.criticalCount, 1);
    assert.equal(healthBody.summary.totalErrors24h, 1);
    assert.equal(healthBody.summary.totalPendingDlq, 1);
    assert.equal(healthBody.summary.totalCircuitBreakerTrips, 1);

    // Critical tenant sorted first
    assert.equal(healthBody.tenants[0].slug, 'critical-salon-p5c');
    assert.equal(healthBody.tenants[0].healthStatus, 'critical');
    assert.equal(healthBody.tenants[0].worstQualityRating, 'RED');
    assert.equal(healthBody.tenants[0].maxTierUtilizationPct, 92);
    assert.equal(healthBody.tenants[1].slug, 'healthy-dental-p5c');
    assert.equal(healthBody.tenants[1].healthStatus, 'healthy');
    assert.equal(healthBody.tenants[1].wauCount, 1);
    console.log('  1. GET /api/hq/health reliability, Meta quality, DLQ & WAU telemetry verified.');

    // ── 4. Verify GET /api/hq/logs cross-tenant filtering & mandatory PII/secret redaction ──
    const logsRes = await fetch(
      `${baseUrl}/api/hq/logs?level=ERROR&category=WEBHOOK&search=META_WEBHOOK_FAILURE`,
      { headers: hqHeaders }
    );
    assert.equal(logsRes.status, 200);
    const logsBody: any = await logsRes.json();
    assert.equal(logsBody.logs.length, 1);
    const returnedLog = logsBody.logs[0];
    assert.equal(returnedLog.redacted, true);
    assert.equal(returnedLog.details.safeMetric, 42);
    assert.notEqual(returnedLog.details.customerPhone, '+919876543210', 'Phone must be masked');
    assert.equal(returnedLog.details.apiKey, '***', 'API key must be redacted');
    assert.equal(returnedLog.details.authorization, '***', 'Authorization header must be redacted');
    assert.ok(
      !String(returnedLog.errorDetails?.message || '').includes('superSecretToken123456'),
      'Bearer token inside error message must be redacted'
    );
    console.log('  2. GET /api/hq/logs cross-tenant search & mandatory PII/secret redaction verified.');

    // ── 5. Verify PATCH /api/hq/logs/:id resolution workflow ──
    const patchRes = await fetch(`${baseUrl}/api/hq/logs/${seededLog._id}`, {
      method: 'PATCH',
      headers: hqHeaders,
      body: JSON.stringify({
        resolutionStatus: 'resolved',
        resolutionNote: 'Replayed DLQ entry after Meta recovery',
      }),
    });
    assert.equal(patchRes.status, 200);
    const patchBody: any = await patchRes.json();
    assert.equal(patchBody.log.resolutionStatus, 'resolved');
    assert.equal(patchBody.log.resolutionNote, 'Replayed DLQ entry after Meta recovery');
    assert.equal(patchBody.log.resolvedBy.email, owner.email);
    assert.equal(patchBody.log.editHistory.length, 1);
    console.log('  3. PATCH /api/hq/logs/:id founder resolution workflow & editHistory verified.');

    console.log('✅ All P5-C tests passed!');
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
    console.error('❌ P5-C tests failed:', err);
    process.exit(1);
  });
