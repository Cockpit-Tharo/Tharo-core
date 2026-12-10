import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p5a-client-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p5a-client-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p5a-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p5a-connector-key-32chars!!';
process.env.HQ_JWT_SECRET = 'p5a-isolated-hq-only-jwt-secret-64chars-distinct-from-client!';

import { app } from '../server';
import User from '../core/auth/User';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import {
  generateTotpSecret,
  generateTotpCode,
  verifyTotpCode,
  buildOtpAuthUri,
} from '../core/hq/totpService';
import { getHqJwtSecret, HQ_COOKIE_NAME } from '../core/hq/hqAuthMiddleware';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function runTests() {
  console.log('🧪 Starting P5-A Isolated Owner Control Plane Auth (hq.tharo.tech) Tests...');

  const origTotpSecret = process.env.HQ_TOTP_SECRET;
  const origAllowedCidrs = process.env.HQ_ALLOWED_CIDRS;
  const origNodeEnv = process.env.NODE_ENV;
  const origHqSecret = process.env.HQ_JWT_SECRET;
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
    // ── 1. RFC 6238 TOTP Service ──
    const nowMs = Date.now();
    const validCode = generateTotpCode(testTotpSecret, nowMs);
    assert.match(validCode, /^\d{6}$/, 'TOTP generates 6-digit code');
    assert.equal(verifyTotpCode(testTotpSecret, validCode, { timestampMs: nowMs }), true);
    assert.equal(verifyTotpCode(testTotpSecret, '000000', { timestampMs: nowMs + 120_000 }), false);
    const otpUri = buildOtpAuthUri({ secret: testTotpSecret, accountName: 'founder@tharo.tech' });
    assert.ok(otpUri.startsWith('otpauth://totp/'), 'otpauth URI built cleanly');

    // Secret collision guard: HQ_JWT_SECRET must NEVER equal JWT_ACCESS_SECRET
    process.env.HQ_JWT_SECRET = process.env.JWT_ACCESS_SECRET;
    assert.throws(() => getHqJwtSecret(), /strictly distinct/);
    process.env.HQ_JWT_SECRET = origHqSecret;
    console.log('  1. RFC 6238 TOTP generation/verification & HQ secret isolation verified.');

    // Seed SUPER_ADMIN owner account
    const owner = await User.create({
      name: 'Platform Founder',
      email: 'founder@tharo.tech',
      passwordHash: await hashPassword('FounderPass123!'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    // ── 2. Client SUPER_ADMIN JWT MUST BE REJECTED on /api/hq/* ──
    const clientSuperAdminJwt = signAccessToken({
      userId: owner._id.toString(),
      email: owner.email,
      role: 'SUPER_ADMIN',
      tenantId: null,
    });
    const crossTokenRes = await fetch(`${baseUrl}/api/hq/auth/me`, {
      headers: { Authorization: `Bearer ${clientSuperAdminJwt}` },
    });
    assert.equal(crossTokenRes.status, 401, 'Client SUPER_ADMIN JWT rejected on isolated /api/hq/*');

    // ── 3. Mandatory TOTP 2FA on POST /api/hq/auth/login & Host-Only Cookie ──
    const wrongTotpRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: owner.email,
        password: 'FounderPass123!',
        totpCode: '111111',
      }),
    });
    assert.equal(wrongTotpRes.status, 401, 'Invalid TOTP rejected with 401');

    const liveCode = generateTotpCode(testTotpSecret);
    const loginRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: owner.email,
        password: 'FounderPass123!',
        totpCode: liveCode,
      }),
    });
    assert.equal(loginRes.status, 200, 'Valid owner password + TOTP returns 200');
    const setCookie = loginRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes(`${HQ_COOKIE_NAME}=`), 'Sets isolated tharo_hq_token cookie');
    assert.ok(/HttpOnly/i.test(setCookie), 'HQ cookie is HttpOnly');
    assert.ok(/SameSite=Strict/i.test(setCookie), 'HQ cookie is SameSite=Strict');
    assert.ok(!/Domain=/i.test(setCookie), 'HQ cookie is strictly host-only (no wildcard Domain=.tharo.tech)');

    const loginBody: any = await loginRes.json();
    assert.equal(loginBody.owner.role, 'PLATFORM_OWNER');
    assert.equal(loginBody.owner.totpVerified, true);
    const hqToken = loginBody.accessToken;

    // Authenticated GET /api/hq/auth/me & GET /api/hq/overview
    const meRes = await fetch(`${baseUrl}/api/hq/auth/me`, {
      headers: { Authorization: `Bearer ${hqToken}` },
    });
    assert.equal(meRes.status, 200);
    const ovRes = await fetch(`${baseUrl}/api/hq/overview`, {
      headers: { Authorization: `Bearer ${hqToken}` },
    });
    assert.equal(ovRes.status, 200);
    const ovBody: any = await ovRes.json();
    assert.equal(typeof ovBody.totalTenants, 'number');
    assert.equal(ovBody.activeHqSessions >= 1, true);
    console.log('  2. Isolated HQ login (2FA), host-only SameSite=Strict cookie & /overview verified.');

    // ── 4. HQ CIDR IP Allowlist Enforcement (in production mode) ──
    process.env.NODE_ENV = 'production';
    process.env.HQ_ALLOWED_CIDRS = '203.0.113.0/24';
    const ipBlockedRes = await fetch(`${baseUrl}/api/hq/auth/me`, {
      headers: { Authorization: `Bearer ${hqToken}` },
    });
    assert.equal(ipBlockedRes.status, 403, 'Non-allowlisted IP rejected with 403 HQ_IP_NOT_ALLOWED');
    const ipBlockedBody: any = await ipBlockedRes.json();
    assert.equal(ipBlockedBody.code, 'HQ_IP_NOT_ALLOWED');
    delete process.env.HQ_ALLOWED_CIDRS;
    process.env.NODE_ENV = origNodeEnv;

    // ── 5. Logout revokes HqSession immediately ──
    const logoutRes = await fetch(`${baseUrl}/api/hq/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${hqToken}` },
    });
    assert.equal(logoutRes.status, 200);

    const afterLogoutRes = await fetch(`${baseUrl}/api/hq/auth/me`, {
      headers: { Authorization: `Bearer ${hqToken}` },
    });
    assert.equal(afterLogoutRes.status, 401, 'Revoked HQ session rejected with 401');
    const afterLogoutBody: any = await afterLogoutRes.json();
    assert.equal(afterLogoutBody.code, 'HQ_SESSION_REVOKED');
    console.log('  3. HQ CIDR IP allowlist & immediate session revocation verified.');

    // ── 5b. Stage 0 Password-Only Mode (HQ_REQUIRE_TOTP=false) ──
    process.env.HQ_REQUIRE_TOTP = 'false';
    const cfgOffRes = await fetch(`${baseUrl}/api/hq/auth/config`);
    assert.equal(cfgOffRes.status, 200);
    assert.equal(((await cfgOffRes.json()) as any).requireTotp, false);

    const pwOnlyRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: owner.email,
        password: 'FounderPass123!',
      }),
    });
    assert.equal(pwOnlyRes.status, 200, 'HQ_REQUIRE_TOTP=false allows email+password login without TOTP');
    process.env.HQ_REQUIRE_TOTP = 'true';

    console.log('✅ All P5-A tests passed!');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    if (origTotpSecret !== undefined) process.env.HQ_TOTP_SECRET = origTotpSecret;
    else delete process.env.HQ_TOTP_SECRET;
    if (origAllowedCidrs !== undefined) process.env.HQ_ALLOWED_CIDRS = origAllowedCidrs;
    else delete process.env.HQ_ALLOWED_CIDRS;
    if (origHqSecret !== undefined) process.env.HQ_JWT_SECRET = origHqSecret;
    else delete process.env.HQ_JWT_SECRET;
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
    console.error('❌ P5-A test failed:', err);
    process.exit(1);
  });
