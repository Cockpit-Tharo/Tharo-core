import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p5d-client-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p5d-client-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p5d-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p5d-connector-key-32chars!!';
process.env.HQ_JWT_SECRET = 'p5d-isolated-hq-only-jwt-secret-64chars-distinct-from-client!';

import { app } from '../server';
import User from '../core/auth/User';
import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import UnmaskAuditLog from '../core/logging/UnmaskAuditLog';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { generateTotpSecret, generateTotpCode } from '../core/hq/totpService';
import { sanitizeSupportImpersonationPayload } from '../core/hq/supportImpersonationMiddleware';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function runTests() {
  console.log('🧪 Starting P5-D Approval-Based Masked Backdoor (JIT Support & WORM) Tests...');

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
    // ── 1. Unit check: Response PII Sanitizer & Permanent Secret Stripping ──
    const sanitized = sanitizeSupportImpersonationPayload({
      phone: '+919876543210',
      email: 'rohit.sharma@example.com',
      clinicalNotes: 'Root canal #14 completed',
      panNumber: 'ABCDE1234F',
      accessToken: 'EAAG_SECRET_TOKEN',
      webhookSecret: 'whsec_secret_123',
      safeCount: 5,
    });
    assert.equal(sanitized.phone, '+91 ******3210');
    assert.equal(sanitized.email, 'r***@example.com');
    assert.equal(sanitized.clinicalNotes, '[MASKED_SENSITIVE_FIELD]');
    assert.equal(sanitized.panNumber, '[MASKED_SENSITIVE_FIELD]');
    assert.equal('accessToken' in sanitized, false, 'accessToken permanently stripped');
    assert.equal('webhookSecret' in sanitized, false, 'webhookSecret permanently stripped');
    assert.equal(sanitized.safeCount, 5);
    console.log('  1. Support response PII sanitizer & permanent secret stripping verified.');

    // ── 2. Seed Founder, Client Tenant & Client Admin + Customer ──
    const owner = await User.create({
      name: 'Founder P5D',
      email: 'founder-p5d@tharo.tech',
      passwordHash: await hashPassword('FounderPass123!'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    const tenant = await Tenant.create({
      name: 'Aura Dental Clinic',
      slug: 'aura-dental-p5d',
      vertical: 'dental',
      planTier: 'standard_pro',
      active: true,
      settings: {
        supportAccessAllowed: false,
        slaThresholdMinutes: 15,
        autoAssignPolicy: 'manual',
        humanTakeoverMuteMinutes: 45,
        businessHours: { start: '09:00', end: '20:00', timezone: 'Asia/Kolkata' },
      },
    });

    const clientAdmin = await User.create({
      name: 'Clinic Owner',
      email: 'admin@aura-dental.test',
      passwordHash: await hashPassword('ClinicPass123!'),
      role: 'TENANT_ADMIN',
      tenantId: tenant._id,
      isActive: true,
    });

    const customer = await Customer.create({
      tenantId: tenant._id,
      name: 'Riya Verma',
      phone: '+919876548912',
      email: 'riya.verma@clinic.test',
    });

    // Authenticate Founder on HQ
    const hqLoginRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: owner.email,
        password: 'FounderPass123!',
        totpCode: generateTotpCode(testTotpSecret),
      }),
    });
    assert.equal(hqLoginRes.status, 200);
    const hqToken = ((await hqLoginRes.json()) as any).accessToken;
    const hqHeaders = { Authorization: `Bearer ${hqToken}`, 'Content-Type': 'application/json' };

    const clientAdminJwt = signAccessToken({
      userId: clientAdmin._id.toString(),
      email: clientAdmin.email,
      role: 'TENANT_ADMIN',
      tenantId: tenant._id.toString(),
    });
    const clientHeaders = { Authorization: `Bearer ${clientAdminJwt}`, 'Content-Type': 'application/json' };

    // ── 3. Step 1: Founder Requests READ_ONLY Access (Mint MUST Fail Before Approval) ──
    const reqRes = await fetch(`${baseUrl}/api/hq/support/requests`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({
        targetTenantId: tenant._id.toString(),
        mode: 'READ_ONLY',
        durationHours: 2,
        reason: 'Debug dental appointment reminder failure ticket #501',
      }),
    });
    assert.equal(reqRes.status, 201);
    const createdReq = ((await reqRes.json()) as any).request;
    assert.equal(createdReq.status, 'pending');

    const prematureMint = await fetch(`${baseUrl}/api/hq/support/requests/${createdReq._id}/mint`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({}),
    });
    assert.equal(prematureMint.status, 403, 'Cannot mint JIT token before client approval');

    // ── 4. Step 2: Client Admin Approves Request -> Founder Mints Masked JIT Token ──
    const approveRes = await fetch(`${baseUrl}/api/admin/support/requests/${createdReq._id}/respond`, {
      method: 'POST',
      headers: clientHeaders,
      body: JSON.stringify({ decision: 'approve', durationHours: 2 }),
    });
    assert.equal(approveRes.status, 200);
    const approvedReq = ((await approveRes.json()) as any).request;
    assert.equal(approvedReq.status, 'approved');

    const mintRes = await fetch(`${baseUrl}/api/hq/support/requests/${createdReq._id}/mint`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({ ttlMinutes: 20 }),
    });
    assert.equal(mintRes.status, 200);
    const mintBody: any = await mintRes.json();
    assert.ok(mintBody.token, 'Scoped JIT token minted');
    assert.equal(mintBody.mode, 'READ_ONLY');
    assert.equal(mintBody.maskPii, true);
    const jitHeaders = { Authorization: `Bearer ${mintBody.token}`, 'Content-Type': 'application/json' };
    console.log('  2. Consent-gated approval & scoped JIT token minting verified.');

    // ── 5. Step 3: Masked GET Response + READ_ONLY Write Block ──
    const custListRes = await fetch(
      `${baseUrl}/api/customers?tenantId=${tenant._id.toString()}`,
      { headers: jitHeaders }
    );
    assert.equal(custListRes.status, 200);
    const custListBody: any = await custListRes.json();
    const listStr = JSON.stringify(custListBody);
    assert.ok(!listStr.includes('+919876548912'), 'Raw phone must be masked in JIT GET response');
    assert.ok(!listStr.includes('riya.verma@clinic.test'), 'Raw email must be masked in JIT GET response');

    const blockedWrite = await fetch(`${baseUrl}/api/customers`, {
      method: 'POST',
      headers: jitHeaders,
      body: JSON.stringify({ name: 'Should Fail', phone: '+919900009999' }),
    });
    assert.equal(blockedWrite.status, 403, 'POST mutation blocked in READ_ONLY JIT session');
    const blockedBody: any = await blockedWrite.json();
    assert.equal(blockedBody.code, 'JIT_READ_ONLY_MODE');
    console.log('  3. Automatic response PII masking & READ_ONLY write block verified.');

    // ── 6. Step 4: Audited Single-Field Unmask + Permanent Secret Block ──
    const secretUnmask = await fetch(`${baseUrl}/api/admin/support/unmask`, {
      method: 'POST',
      headers: jitHeaders,
      body: JSON.stringify({
        targetType: 'customer',
        targetId: customer._id.toString(),
        fieldName: 'accessToken',
        justification: 'Attempting to reveal protected secret field',
      }),
    });
    assert.equal(secretUnmask.status, 403);
    assert.equal(((await secretUnmask.json()) as any).code, 'SECRET_NON_REVEALABLE');

    const allowedUnmask = await fetch(`${baseUrl}/api/admin/support/unmask`, {
      method: 'POST',
      headers: jitHeaders,
      body: JSON.stringify({
        targetType: 'customer',
        targetId: customer._id.toString(),
        fieldName: 'phone',
        justification: 'Verify E.164 formatting for failed Meta webhook delivery',
      }),
    });
    assert.equal(allowedUnmask.status, 200);
    const unmaskBody: any = await allowedUnmask.json();
    assert.equal(unmaskBody.value, '+919876548912');
    const auditCount = await UnmaskAuditLog.countDocuments({
      tenantId: tenant._id,
      supportSessionId: mintBody.supportSessionId,
    });
    assert.equal(auditCount, 1, 'Immutable UnmaskAuditLog written atomically');

    // Client Transparency endpoint shows request & unmask audit trail
    const clientHistoryRes = await fetch(`${baseUrl}/api/admin/support/requests`, { headers: clientHeaders });
    assert.equal(clientHistoryRes.status, 200);
    const clientHistory: any = await clientHistoryRes.json();
    assert.equal(clientHistory.requests.length, 1);
    assert.equal(clientHistory.unmaskHistory.length, 1);
    console.log('  4. Audited single-field unmask, secret rejection & client transparency verified.');

    // ── 7. Step 5: Exit Session Revokes Immediately + WORM NDJSON Export ──
    const exitRes = await fetch(`${baseUrl}/api/admin/support/exit`, {
      method: 'POST',
      headers: jitHeaders,
    });
    assert.equal(exitRes.status, 200);

    const afterExitRes = await fetch(
      `${baseUrl}/api/customers?tenantId=${tenant._id.toString()}`,
      { headers: jitHeaders }
    );
    assert.equal(afterExitRes.status, 401, 'Exited JIT session rejected immediately with 401');
    assert.equal(((await afterExitRes.json()) as any).code, 'JIT_SESSION_REVOKED');

    const wormRes = await fetch(`${baseUrl}/api/hq/support/export-worm`, {
      method: 'POST',
      headers: hqHeaders,
      body: JSON.stringify({ dryRun: true }),
    });
    assert.equal(wormRes.status, 200);
    const wormBody: any = await wormRes.json();
    assert.equal(wormBody.supportRequestsExported, 1);
    assert.equal(wormBody.unmaskLogsExported, 1);
    assert.ok(wormBody.ndjsonPreview.includes('SUPPORT_ACCESS_REQUEST'));
    assert.ok(wormBody.ndjsonPreview.includes('UNMASK_AUDIT_LOG'));
    console.log('  5. Instant session revocation & WORM NDJSON audit export verified.');

    console.log('✅ All P5-D tests passed!');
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
    console.error('❌ P5-D tests failed:', err);
    process.exit(1);
  });
