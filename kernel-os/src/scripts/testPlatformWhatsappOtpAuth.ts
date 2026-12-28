import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'otp-test-jwt-access-secret-32chars!!';
process.env.JWT_REFRESH_SECRET = 'otp-test-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'otp-test-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'otp-test-connector-key-32chars!!!';
process.env.HQ_JWT_SECRET = 'otp-test-hq-jwt-secret-64chars-distinct!!';
delete process.env.THARO_PLATFORM_WA_PHONE_NUMBER_ID;
delete process.env.THARO_PLATFORM_WA_ACCESS_TOKEN;
delete process.env.WEDDING_PLATFORM_WA_PHONE_NUMBER_ID;
delete process.env.WEDDING_PLATFORM_WA_ACCESS_TOKEN;
delete process.env.WHATSAPP_PHONE_NUMBER_ID;
delete process.env.WHATSAPP_ACCESS_TOKEN;
delete process.env.META_SYSTEM_USER_TOKEN;

import { app } from '../server';
import User from '../core/auth/User';
import OtpChallenge from '../core/auth/OtpChallenge';
import UserSession from '../core/auth/UserSession';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(url: string, method = 'GET', body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie: res.headers.get('set-cookie') || '' };
}

async function run() {
  console.log('Testing Shared Platform WhatsApp OTP Authentication...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([User.syncIndexes(), OtpChallenge.syncIndexes(), UserSession.syncIndexes()]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // 1. Config check
    const cfg = await httpJson(`${baseUrl}/api/auth/otp/config`);
    assert.equal(cfg.status, 200);
    assert.equal(cfg.data.whatsappOtpEnabled, true);
    assert.equal(cfg.data.configured, true);

    // 2. Request signup OTP (user should NOT exist yet)
    const reqSignup = await httpJson(`${baseUrl}/api/auth/otp/request-signup`, 'POST', {
      name: 'Riya Patel',
      email: 'riya.otp@tharo.tech',
      phone: '9820012345',
      password: 'StrongPassword!2026',
    });
    assert.equal(reqSignup.status, 200);
    assert.ok(reqSignup.data.challengeId);
    assert.match(String(reqSignup.data.devPreviewCode), /^\d{6}$/);
    const userBefore = await User.findOne({ email: 'riya.otp@tharo.tech' }).lean();
    assert.equal(userBefore, null, 'User must not be created until OTP is verified');

    // 3. Cooldown enforcement
    const cooldownRes = await httpJson(`${baseUrl}/api/auth/otp/request-signup`, 'POST', {
      name: 'Riya Patel',
      email: 'riya.otp@tharo.tech',
      phone: '9820012345',
      password: 'StrongPassword!2026',
    });
    assert.equal(cooldownRes.status, 429);
    assert.equal(cooldownRes.data.code, 'OTP_COOLDOWN');

    // 4. Wrong OTP rejected
    const badVerify = await httpJson(`${baseUrl}/api/auth/otp/verify`, 'POST', {
      challengeId: reqSignup.data.challengeId,
      code: reqSignup.data.devPreviewCode === '000000' ? '111111' : '000000',
    });
    assert.equal(badVerify.status, 401);
    assert.equal(badVerify.data.code, 'OTP_INVALID');

    // 5. Correct OTP creates verified User + issues cookies & token
    const goodVerify = await httpJson(`${baseUrl}/api/auth/otp/verify`, 'POST', {
      challengeId: reqSignup.data.challengeId,
      code: reqSignup.data.devPreviewCode,
    });
    assert.equal(goodVerify.status, 201);
    assert.ok(goodVerify.data.accessToken);
    assert.ok(goodVerify.setCookie.includes('refreshToken='));
    assert.equal(goodVerify.data.user.phoneVerified, true);
    assert.equal(goodVerify.data.user.primaryMobile, '+919820012345');

    // 6. Replay prevented
    const replayVerify = await httpJson(`${baseUrl}/api/auth/otp/verify`, 'POST', {
      challengeId: reqSignup.data.challengeId,
      code: reqSignup.data.devPreviewCode,
    });
    assert.equal(replayVerify.status, 400);
    assert.equal(replayVerify.data.code, 'OTP_EXPIRED');

    // 7. Login OTP works for existing user
    const reqLogin = await httpJson(`${baseUrl}/api/auth/otp/request-login`, 'POST', {
      phone: '+91 98200 12345',
    });
    assert.equal(reqLogin.status, 200);
    assert.match(String(reqLogin.data.devPreviewCode), /^\d{6}$/);

    const verifyLogin = await httpJson(`${baseUrl}/api/auth/otp/verify`, 'POST', {
      challengeId: reqLogin.data.challengeId,
      code: reqLogin.data.devPreviewCode,
    });
    assert.equal(verifyLogin.status, 200);
    assert.ok(verifyLogin.data.accessToken);

    // 8. Unregistered phone login returns 404
    const missingLogin = await httpJson(`${baseUrl}/api/auth/otp/request-login`, 'POST', {
      phone: '9820099999',
    });
    assert.equal(missingLogin.status, 404);
    assert.equal(missingLogin.data.code, 'PHONE_NOT_REGISTERED');

    console.log('PASSED: Shared Platform WhatsApp OTP Authentication.');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
    await closeRealtimeEventHub();
    await disconnectRedis();
  }
}

run().catch((err) => {
  console.error('OTP Test failed:', err);
  process.exit(1);
});
