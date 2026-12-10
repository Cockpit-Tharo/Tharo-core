import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

// Prevent server.ts from auto-connecting/listening on import
process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p1c-matrix-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p1c-matrix-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p1c-matrix-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p1c-matrix-connector-key-32chars!!';

import { app } from '../server';
import Tenant, { getTenantByPhoneNumberIdCached, sanitizeTenantForCache } from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Customer from '../core/messaging/Customer';
import SalonStaff from '../models/salon/SalonStaff';
import SalonInvoice from '../models/salon/SalonInvoice';
import DentalInvoice from '../models/dental/DentalInvoice';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { cacheGet, disconnectRedis } from '../core/resilience/redisClient';
import { encryptSecret } from '../core/security/secretCrypto';
import {
  assertSafeOutboundUrl,
  isTwilioApiUrl,
  safeAxiosRequest,
  SsrfBlockedError,
} from '../core/security/safeHttpClient';
import { downloadTwilioRecording } from '../connectors/telephony/callProcessor';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: any
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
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

async function runMatrix() {
  console.log('🧪 Starting Real server.ts Security Matrix (P1-C)...');

  const origNodeEnv = process.env.NODE_ENV;
  const origDemoSecret = process.env.DEMO_SEED_SECRET;
  const origMetaSecret = process.env.META_APP_SECRET;
  const origRzpSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
  const origTwilioToken = process.env.TWILIO_AUTH_TOKEN;
  const origConnKey = process.env.CONNECTOR_ENCRYPTION_KEY;
  const origPortalKey = process.env.PORTAL_CREDENTIALS_KEY;

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  // Redirect test server (returns 302 to AWS IMDS)
  const redirectServer = await new Promise<http.Server>((resolve) => {
    const s = http.createServer((_req, res) => {
      res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
    });
    s.listen(0, '127.0.0.1', () => resolve(s));
  });
  const redirectPort = (redirectServer.address() as { port: number }).port;

  try {
    // Seed Tenant A and Tenant B
    const tenantA = await Tenant.create({
      name: 'Matrix Clinic A',
      slug: 'matrix-a',
      whatsappNumber: '+919911001100',
      aiConfig: { enabled: true, customApiKey: encryptSecret('sk-secret-alpha-12345') },
      paymentGateways: {
        razorpay: { enabled: true, keyId: 'rzp_live_a', keySecret: encryptSecret('rzp_sec_a'), webhookSecret: encryptSecret('rzp_wh_a') },
        cashfree: { enabled: true, appId: 'cf_a', secretKey: encryptSecret('cf_sec_a'), webhookSecret: encryptSecret('cf_wh_a') },
        stripe: { enabled: true, publishableKey: 'pk_a', secretKey: encryptSecret('sk_stripe_a'), webhookSecret: encryptSecret('whsec_stripe_a') },
      },
      integrations: {
        telephony: { twilioAuthToken: encryptSecret('tw_tok_a'), plivoAuthToken: encryptSecret('plivo_tok_a') },
        metaAds: { accessToken: encryptSecret('meta_ads_tok_a') },
      },
      webhookEndpoints: [
        { id: 'wh_1', name: 'Hook', url: 'https://example.com/hook', secret: encryptSecret('whsec_endpoint_a'), events: ['message.received'], enabled: true },
      ],
      channels: [
        {
          channelId: 'ch_a',
          label: 'Alpha WA',
          phoneNumberId: 'PNID_MATRIX_A',
          displayPhoneNumber: '+919911001100',
          accessToken: encryptSecret('EAAG_LIVE_SECRET_TOKEN_ALPHA'),
          wabaId: 'WABA_A',
          isDefault: true,
        },
      ],
    });

    const tenantB = await Tenant.create({
      name: 'Matrix Clinic B',
      slug: 'matrix-b',
      whatsappNumber: '+919922002200',
      channels: [
        {
          channelId: 'ch_b',
          label: 'Beta WA',
          phoneNumberId: 'PNID_MATRIX_B',
          displayPhoneNumber: '+919922002200',
          accessToken: encryptSecret('EAAG_LIVE_SECRET_TOKEN_BETA'),
          wabaId: 'WABA_B',
          isDefault: true,
        },
      ],
    });

    const pwHash = await hashPassword('OldPassword123!');
    const userA = await User.create({
      tenantId: tenantA._id,
      email: 'admin-a@matrix.test',
      name: 'Admin A',
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      active: true,
    });
    const agentA = await User.create({
      tenantId: tenantA._id,
      email: 'agent-a@matrix.test',
      name: 'Agent A',
      passwordHash: pwHash,
      role: 'AGENT',
      active: true,
    });

    const sidA = `sid_${crypto.randomBytes(12).toString('hex')}`;
    await UserSession.create({
      userId: userA._id,
      tenantId: tenantA._id,
      sid: sidA,
      deviceLabel: 'Test Runner',
      ipAddress: '127.0.0.1',
      userAgent: 'node-test',
      lastActiveAt: new Date(),
      expiresAt: new Date(Date.now() + 3600_000),
    });

    const adminAToken = signAccessToken({
      userId: userA._id.toString(),
      tenantId: tenantA._id.toString(),
      role: 'TENANT_ADMIN',
      email: userA.email,
      sid: sidA,
    });
    const agentAToken = signAccessToken({
      userId: agentA._id.toString(),
      tenantId: tenantA._id.toString(),
      role: 'AGENT',
      email: agentA.email,
    });

    const customerB = await Customer.create({
      tenantId: tenantB._id,
      name: 'Victim Customer B',
      phone: '+919822223333',
      lastMessageReceivedAt: new Date(),
    });
    const staffB = await SalonStaff.create({
      tenantId: tenantB._id.toString(),
      branchId: 'main',
      name: 'Victim Stylist B',
      phone: '+919822224444',
      role: 'Senior Stylist',
    });
    const salonInvB = await SalonInvoice.create({
      tenantId: tenantB._id.toString(),
      branchId: 'main',
      invoiceId: 'SLN-MAT-B1',
      clientName: 'Victim',
      clientPhone: '+919822223333',
      totalAmount: 1000,
      status: 'pending',
    });
    const dentalInvB = await DentalInvoice.create({
      tenantId: tenantB._id.toString(),
      branchId: 'main',
      invoiceNumber: 'DEN-MAT-B1',
      customerId: customerB._id.toString(),
      patientName: 'Victim',
      patientPhone: '+919822223333',
      doctorId: 'doc_b',
      doctorName: 'Dr. B',
      totalAmount: 2000,
      grandTotal: 2000,
      paidAmount: 0,
      pendingDue: 2000,
      status: 'pending',
    });

    // ── 1. devRouter production & DEMO_SEED_SECRET matrix ────────────────────
    process.env.NODE_ENV = 'production';
    delete process.env.DEMO_SEED_SECRET;
    assert.equal((await httpJson(baseUrl, 'POST', '/api/dev/simulate-inbound', {}, {})).status, 404);
    assert.equal((await httpJson(baseUrl, 'POST', '/api/dev/seed-all-os', {}, {})).status, 404);
    assert.equal((await httpJson(baseUrl, 'POST', '/api/dev/seed-test-suite', {}, {})).status, 404);
    assert.equal((await httpJson(baseUrl, 'POST', '/api/dev/seed-demo', {}, {})).status, 404);
    assert.equal((await httpJson(baseUrl, 'GET', '/api/dev/demo-token')).status, 404);

    process.env.DEMO_SEED_SECRET = 'valid_demo_secret_matrix';
    const badSeed = await httpJson(baseUrl, 'POST', '/api/dev/seed-demo', { 'x-demo-seed-secret': 'wrong' }, {});
    assert.ok(badSeed.status === 401 || badSeed.status === 403, `Expected 401/403, got ${badSeed.status}`);
    const badTok = await httpJson(baseUrl, 'GET', '/api/dev/demo-token', { 'x-demo-seed-secret': 'wrong' });
    assert.ok(badTok.status === 401 || badTok.status === 403, `Expected 401/403, got ${badTok.status}`);
    console.log('  1. devRouter production & DEMO_SEED_SECRET matrix passed.');

    // ── 2. Auth IP spoof rejection & session revocation on /change-password ──
    await Tenant.updateOne(
      { _id: tenantA._id },
      {
        $set: {
          securityPolicy: {
            enforceIpAllowlist: true,
            allowedCidrs: ['203.0.113.50/32'],
          },
        },
      }
    );
    // 1) Spoofed X-Forwarded-For: 127.0.0.1 must NOT trigger loopback bypass in production
    const spoofLoopbackRes = await httpJson(baseUrl, 'GET', '/api/auth/me', {
      Authorization: `Bearer ${adminAToken}`,
      'X-Forwarded-For': '127.0.0.1',
    });
    assert.equal(spoofLoopbackRes.status, 403);

    // 2) Attacker prepending allowed IP before real edge IP must be rejected (trust proxy: 1 uses rightmost hop)
    const spoofPrependRes = await httpJson(baseUrl, 'GET', '/api/auth/me', {
      Authorization: `Bearer ${adminAToken}`,
      'X-Forwarded-For': '203.0.113.50, 198.51.100.99',
    });
    assert.equal(spoofPrependRes.status, 403);

    // Disable IP allowlist so we can verify /change-password revokes sidA
    await Tenant.updateOne(
      { _id: tenantA._id },
      { $set: { 'securityPolicy.enforceIpAllowlist': false } }
    );
    assert.equal(
      (await httpJson(baseUrl, 'GET', '/api/auth/me', { Authorization: `Bearer ${adminAToken}` })).status,
      200
    );
    const chgRes = await httpJson(
      baseUrl,
      'POST',
      '/api/auth/change-password',
      { Authorization: `Bearer ${adminAToken}` },
      { currentPassword: 'OldPassword123!', newPassword: 'NewPassword456!' }
    );
    assert.equal(chgRes.status, 200);
    // Old token carrying revoked sidA must now be rejected 401
    const afterRevoke = await httpJson(baseUrl, 'GET', '/api/auth/me', {
      Authorization: `Bearer ${adminAToken}`,
    });
    assert.equal(afterRevoke.status, 401);
    console.log('  2. Auth IP-spoof rejection & session revocation on /change-password passed.');

    // Mint fresh Admin A token for IDOR matrix
    const adminAFreshToken = signAccessToken({
      userId: userA._id.toString(),
      tenantId: tenantA._id.toString(),
      role: 'TENANT_ADMIN',
      email: userA.email,
    });

    // ── 3. Cross-tenant IDOR & RBAC matrix on real server.ts ─────────────────
    // Tenant A attacking Tenant B customer via /api/messages/send
    const msgCross = await httpJson(
      baseUrl,
      'POST',
      '/api/messages/send',
      { Authorization: `Bearer ${adminAFreshToken}` },
      { tenantId: tenantA._id.toString(), customerId: customerB._id.toString(), customText: 'hi' }
    );
    assert.ok(msgCross.status >= 400 && msgCross.status < 600, `Expected rejection, got ${msgCross.status}`);

    // Tenant A attacking Tenant B staff via /api/salon/attendance/clock-in
    const salonCross = await httpJson(
      baseUrl,
      'POST',
      '/api/salon/attendance/clock-in',
      { Authorization: `Bearer ${adminAFreshToken}`, 'x-tenant-id': tenantA._id.toString() },
      { staffId: staffB._id.toString() }
    );
    assert.equal(salonCross.status, 404);

    // Tenant A attacking Tenant B alerts via /api/admin/tenant-alerts/:tenantBId
    const alertCross = await httpJson(
      baseUrl,
      'GET',
      `/api/admin/tenant-alerts/${tenantB._id.toString()}`,
      { Authorization: `Bearer ${adminAFreshToken}` }
    );
    assert.equal(alertCross.status, 403);

    // Agent A blocked from PUT /api/tenants/:slug/settings & /ai-config
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'PUT',
          `/api/tenants/${tenantA.slug}/settings`,
          { Authorization: `Bearer ${agentAToken}` },
          { settings: { slaThresholdMinutes: 99 } }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'PUT',
          `/api/tenants/${tenantA.slug}/ai-config`,
          { Authorization: `Bearer ${agentAToken}` },
          { aiConfig: { enabled: false } }
        )
      ).status,
      403
    );
    console.log('  3. Cross-tenant IDOR & RBAC matrix on real server.ts passed.');

    // ── 4. Public capture & webhooks on real server.ts ───────────────────────
    assert.equal(
      (await httpJson(baseUrl, 'POST', `/api/salon/public/invoices/${salonInvB._id}/capture`, {}, { mode: 'upi' })).status,
      403
    );
    assert.equal(
      (await httpJson(baseUrl, 'POST', `/api/dental/public/invoices/${dentalInvB._id}/capture`, {}, { mode: 'upi' })).status,
      403
    );

    process.env.META_APP_SECRET = 'matrix_meta_secret';
    process.env.NODE_ENV = 'development';
    assert.equal(
      (await httpJson(baseUrl, 'POST', '/api/omnichannel/instagram', {}, { entry: [] })).status,
      401
    );

    process.env.NODE_ENV = 'production';
    delete process.env.TWILIO_AUTH_TOKEN;
    assert.equal(
      (await httpJson(baseUrl, 'POST', '/api/telephony/twiml', {}, { CallSid: 'CA1' })).status,
      401
    );

    process.env.RAZORPAY_WEBHOOK_SECRET = 'matrix_platform_rzp';
    const rzpBody = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_x', amount: 100 } } } });
    const rzpSig = crypto.createHmac('sha256', 'matrix_platform_rzp').update(rzpBody).digest('hex');
    assert.equal(
      (
        await httpJson(
          baseUrl,
          'POST',
          `/api/payments/razorpay/webhook?tenantId=${tenantB._id}`,
          { 'x-razorpay-signature': rzpSig },
          rzpBody
        )
      ).status,
      401
    );
    console.log('  4. Public capture & webhook fail-closed matrix passed.');

    // ── 5. safeHttpClient SSRF, DNS rebinding, 302 redirect & Twilio Basic Auth ──
    await assert.rejects(() => assertSafeOutboundUrl('http://127.0.0.1:8080/secret'), SsrfBlockedError);
    await assert.rejects(() => assertSafeOutboundUrl('http://169.254.169.254/latest/meta-data/'), SsrfBlockedError);
    await assert.rejects(() => assertSafeOutboundUrl('https://100.64.0.1/internal'), SsrfBlockedError);
    await assert.rejects(() => assertSafeOutboundUrl('https://[::ffff:127.0.0.1]/admin'), SsrfBlockedError);
    // DNS rebinding: hostname resolves to mixed public + private IP
    await assert.rejects(
      () =>
        assertSafeOutboundUrl('https://rebind.example.com/hook', {
          dnsLookup: async () => [
            { address: '93.184.216.34', family: 4 },
            { address: '10.0.0.5', family: 4 },
          ],
        }),
      SsrfBlockedError
    );
    // 302 redirect to metadata blocked (maxRedirects: 0)
    process.env.NODE_ENV = 'development';
    await assert.rejects(
      () =>
        safeAxiosRequest(`http://redirect.example.test:${redirectPort}/hop`, {
          allowHttp: true,
          dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
          timeout: 1500,
        })
    );
    // Verify Twilio Basic Auth is NEVER sent to non-Twilio hosts
    assert.equal(isTwilioApiUrl('https://evil.example/api.twilio.com/rec.mp3'), false);
    assert.equal(isTwilioApiUrl('http://api.twilio.com/2010-04-01/rec.mp3'), false);
    assert.equal(isTwilioApiUrl('https://api.twilio.com/2010-04-01/rec.mp3'), true);

    let capturedHeaders: Record<string, any> | undefined;
    await downloadTwilioRecording(
      'https://evil.example/api.twilio.com/rec.mp3',
      { accountSid: 'AC123', authToken: 'SUPER_SECRET_TWILIO_TOKEN' },
      {
        retryDelaysMs: [],
        httpGet: async (_url, cfg) => {
          capturedHeaders = cfg?.headers;
          return { data: Buffer.from('ok') };
        },
      }
    );
    assert.equal(capturedHeaders?.Authorization, undefined);
    console.log('  5. safeHttpClient SSRF, DNS rebinding, redirect & Twilio Basic Auth checks passed.');

    // ── 6. Redis Tenant cache zero-secrets & secretCrypto prod fail-closed ───
    const cachedTenant = await getTenantByPhoneNumberIdCached('PNID_MATRIX_A');
    assert.ok(cachedTenant, 'Tenant loaded by phoneNumberId');
    const rawCacheObj = (await cacheGet<any>('cache:tenant:phone:PNID_MATRIX_A')) || sanitizeTenantForCache(tenantA.toObject());
    assert.ok(rawCacheObj, 'Sanitized cache payload verified');
    assert.equal(rawCacheObj.channels[0].accessToken, '');
    assert.equal(rawCacheObj.aiConfig.customApiKey, '');
    assert.equal(rawCacheObj.paymentGateways.razorpay.keySecret, '');
    assert.equal(rawCacheObj.paymentGateways.razorpay.webhookSecret, '');
    assert.equal(rawCacheObj.paymentGateways.cashfree.secretKey, '');
    assert.equal(rawCacheObj.paymentGateways.stripe.secretKey, '');
    assert.equal(rawCacheObj.integrations.telephony.twilioAuthToken, '');
    assert.equal(rawCacheObj.integrations.telephony.plivoAuthToken, '');
    assert.equal(rawCacheObj.integrations.metaAds.accessToken, '');
    assert.equal(rawCacheObj.webhookEndpoints[0].secret, '');

    process.env.NODE_ENV = 'production';
    delete process.env.CONNECTOR_ENCRYPTION_KEY;
    delete process.env.PORTAL_CREDENTIALS_KEY;
    assert.throws(() => encryptSecret('should-fail-without-key'), /must be configured in production/);
    console.log('  6. Redis Tenant cache zero-secrets & secretCrypto prod fail-closed passed.');

    console.log('🎉 ALL REAL SERVER.TS SECURITY MATRIX TESTS (P1-C) PASSED!');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    if (origDemoSecret !== undefined) process.env.DEMO_SEED_SECRET = origDemoSecret;
    else delete process.env.DEMO_SEED_SECRET;
    if (origMetaSecret !== undefined) process.env.META_APP_SECRET = origMetaSecret;
    else delete process.env.META_APP_SECRET;
    if (origRzpSecret !== undefined) process.env.RAZORPAY_WEBHOOK_SECRET = origRzpSecret;
    else delete process.env.RAZORPAY_WEBHOOK_SECRET;
    if (origTwilioToken !== undefined) process.env.TWILIO_AUTH_TOKEN = origTwilioToken;
    else delete process.env.TWILIO_AUTH_TOKEN;
    if (origConnKey !== undefined) process.env.CONNECTOR_ENCRYPTION_KEY = origConnKey;
    else delete process.env.CONNECTOR_ENCRYPTION_KEY;
    if (origPortalKey !== undefined) process.env.PORTAL_CREDENTIALS_KEY = origPortalKey;
    else delete process.env.PORTAL_CREDENTIALS_KEY;

    await new Promise<void>((resolve) => server.close(() => resolve()));
    await new Promise<void>((resolve) => redirectServer.close(() => resolve()));
    await disconnectRedis();
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runMatrix()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ Real server.ts Security Matrix failed:', err);
    process.exit(1);
  });
