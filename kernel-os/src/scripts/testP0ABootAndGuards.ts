import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import devRouter from '../core/dev/devRouter';
import { getRefreshCookieOptions } from '../core/auth/authRouter';
import { signAccessToken, verifyAccessToken } from '../core/auth/authService';
import { initBullMqQueues, isBullMqActive, isBullMqEnabled } from '../core/queue/bullmqQueues';
import { startBullMqWorkers } from '../core/queue/bullmqWorkers';
import { handleCronDispatch } from '../core/queue/dispatchEngine';
import { uploadDirectBufferToR2, streamMediaToR2 } from '../core/media/r2StorageService';
import { PrivateR2WeddingAdapter } from '../wedding/adapters/storage/PrivateR2WeddingAdapter';
import {
  initWeddingConnection,
  closeWeddingConnection,
  isWeddingDedicatedPool,
} from '../wedding/db/weddingConnection';
import { requireInternalHmacSignature } from '../wedding/middleware/hmacInternalAuth';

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
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log('🧪 Starting P0-A Boot, Guardrails & Free-Tier Safety Tests...');

  const origNodeEnv = process.env.NODE_ENV;
  const origDemoSecret = process.env.DEMO_SEED_SECRET;
  const origBullMqEnabled = process.env.BULLMQ_ENABLED;
  const origRedisUrl = process.env.REDIS_URL;
  const origCookieDomain = process.env.COOKIE_DOMAIN;
  const origCronSecret = process.env.CRON_SECRET;
  const origJwtAccess = process.env.JWT_ACCESS_SECRET;
  const origR2Acct = process.env.R2_ACCOUNT_ID;
  const origR2Key = process.env.R2_ACCESS_KEY_ID;
  const origR2Secret = process.env.R2_SECRET_ACCESS_KEY;
  const origHmacSecret = process.env.WEDDING_INTERNAL_HMAC_SECRET;

  const app = express();
  app.use(express.json());
  app.use('/api/dev', devRouter);
  app.post('/api/cron/dispatch', handleCronDispatch);
  app.post('/api/internal/hmac-test', requireInternalHmacSignature, (_req, res) => {
    return res.status(200).json({ ok: true });
  });

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  let mongod: MongoMemoryServer | null = null;

  try {
    // 1. devRouter production guardrails (without & with DEMO_SEED_SECRET)
    process.env.NODE_ENV = 'production';
    delete process.env.DEMO_SEED_SECRET;

    const endpointsWithoutSecret: Array<[string, string]> = [
      ['GET', '/api/dev/demo-token'],
      ['POST', '/api/dev/seed-demo'],
      ['GET', '/api/dev/demo-seed-state'],
      ['POST', '/api/dev/simulate-inbound'],
      ['POST', '/api/dev/trigger-cron'],
      ['POST', '/api/dev/seed-all-os'],
      ['POST', '/api/dev/seed-test-suite'],
    ];

    for (const [method, path] of endpointsWithoutSecret) {
      const r = await httpJson(baseUrl, method, path, {}, method === 'POST' ? {} : undefined);
      assert.equal(r.status, 404, `Expected 404 for ${method} ${path} in prod when DEMO_SEED_SECRET unset, got ${r.status}`);
    }

    process.env.DEMO_SEED_SECRET = 'secret_p0a_test';
    const rMissingHeaderToken = await httpJson(baseUrl, 'GET', '/api/dev/demo-token');
    assert.equal(rMissingHeaderToken.status, 401, 'Missing DEMO_SEED_SECRET header on /demo-token must return 401');

    const rWrongHeaderToken = await httpJson(baseUrl, 'GET', '/api/dev/demo-token', {
      'x-demo-seed-secret': 'wrong_secret',
    });
    assert.equal(rWrongHeaderToken.status, 403, 'Wrong DEMO_SEED_SECRET header on /demo-token must return 403');

    const rMissingHeaderSeed = await httpJson(baseUrl, 'POST', '/api/dev/seed-demo', {}, {});
    assert.equal(rMissingHeaderSeed.status, 401, 'Missing DEMO_SEED_SECRET header on /seed-demo must return 401');

    const rWrongHeaderSeed = await httpJson(
      baseUrl,
      'POST',
      '/api/dev/seed-demo',
      { 'x-demo-seed-secret': 'wrong_secret' },
      {}
    );
    assert.equal(rWrongHeaderSeed.status, 403, 'Wrong DEMO_SEED_SECRET header on /seed-demo must return 403');

    for (const [method, path] of [
      ['POST', '/api/dev/simulate-inbound'],
      ['POST', '/api/dev/trigger-cron'],
      ['POST', '/api/dev/seed-all-os'],
      ['POST', '/api/dev/seed-test-suite'],
    ]) {
      const r = await httpJson(baseUrl, method, path, { 'x-demo-seed-secret': 'secret_p0a_test' }, {});
      assert.equal(r.status, 404, `${method} ${path} must STILL return 404 in prod even with DEMO_SEED_SECRET`);
    }
    console.log('  1. devRouter production + DEMO_SEED_SECRET guards passed.');

    // 2. BullMQ Stage 0 flag defaults
    delete process.env.BULLMQ_ENABLED;
    process.env.REDIS_URL = 'redis://127.0.0.1:6379';
    assert.equal(isBullMqEnabled(), false, 'isBullMqEnabled() must default to false');
    assert.equal(initBullMqQueues(), false, 'initBullMqQueues() must return false when BULLMQ_ENABLED != true');
    assert.equal(isBullMqActive(), false, 'isBullMqActive() must return false when BULLMQ_ENABLED != true');
    assert.equal(
      startBullMqWorkers(async () => {}),
      false,
      'startBullMqWorkers() must return false when BULLMQ_ENABLED != true'
    );
    console.log('  2. Stage 0 BULLMQ_ENABLED=false flag guards passed.');

    // 3. R2 storage fail-closed in production without credentials
    delete process.env.R2_ACCOUNT_ID;
    delete process.env.R2_ACCESS_KEY_ID;
    delete process.env.R2_SECRET_ACCESS_KEY;

    await assert.rejects(
      () => uploadDirectBufferToR2('t1', 'receipt.pdf', Buffer.from('pdf'), 'application/pdf'),
      /R2 credentials must be configured/i,
      'uploadDirectBufferToR2 must fail closed in production without R2 creds'
    );
    await assert.rejects(
      () => streamMediaToR2('t1', 'token', 'media_1', 'image/png'),
      /R2 credentials must be configured/i,
      'streamMediaToR2 must fail closed in production without R2 creds'
    );

    const weddingR2 = new PrivateR2WeddingAdapter();
    await assert.rejects(
      () => weddingR2.putBuffer('wedding/a/b/id.jpg', Buffer.from('img'), 'image/jpeg'),
      /R2 storage credentials must be configured/i,
      'PrivateR2WeddingAdapter.putBuffer must fail closed in production without R2 creds'
    );
    console.log('  3. Cloudflare R2 production fail-closed checks passed.');

    // 4. Refresh cookie alignment (SameSite=Lax, Secure, Domain=.tharo.tech + override + clearCookie)
    delete process.env.COOKIE_DOMAIN;
    const defaultCookieOpts = getRefreshCookieOptions(true);
    assert.equal(defaultCookieOpts.httpOnly, true);
    assert.equal(defaultCookieOpts.secure, true);
    assert.equal(defaultCookieOpts.sameSite, 'lax');
    assert.equal(defaultCookieOpts.path, '/');
    assert.equal(defaultCookieOpts.domain, '.tharo.tech');
    assert.equal(typeof defaultCookieOpts.maxAge, 'number');

    process.env.COOKIE_DOMAIN = '.custom.tharo.tech';
    const overrideOpts = getRefreshCookieOptions(false);
    assert.equal(overrideOpts.domain, '.custom.tharo.tech');
    assert.equal('maxAge' in overrideOpts, false, 'clearCookie options must omit maxAge');
    console.log('  4. Refresh cookie SameSite=Lax & COOKIE_DOMAIN checks passed.');

    // 5. Cron & HMAC fail-closed in production + JWT HS256 check
    delete process.env.CRON_SECRET;
    const cronMissing = await httpJson(baseUrl, 'POST', '/api/cron/dispatch', {}, {});
    assert.equal(cronMissing.status, 503, 'handleCronDispatch must return 503 when CRON_SECRET unset in prod');

    process.env.CRON_SECRET = 'cron_secret_p0a_verify';
    const cronWrong = await httpJson(
      baseUrl,
      'POST',
      '/api/cron/dispatch',
      { Authorization: 'Bearer wrong_cron_secret' },
      {}
    );
    assert.equal(cronWrong.status, 401, 'handleCronDispatch must return 401 on wrong Bearer token');

    delete process.env.WEDDING_INTERNAL_HMAC_SECRET;
    const hmacMissing = await httpJson(baseUrl, 'POST', '/api/internal/hmac-test', {}, {});
    assert.equal(hmacMissing.status, 503, 'HMAC middleware must return 503 in prod when secret unset');

    delete process.env.JWT_ACCESS_SECRET;
    assert.throws(
      () => signAccessToken({ userId: 'u1', tenantId: 't1', role: 'AGENT', email: 'a@b.c' }),
      /JWT_ACCESS_SECRET must be configured/i
    );
    process.env.JWT_ACCESS_SECRET = '0123456789abcdef0123456789abcdef';
    const jwt = signAccessToken({ userId: 'u1', tenantId: 't1', role: 'AGENT', email: 'a@b.c' });
    const decoded = verifyAccessToken(jwt);
    assert.equal(decoded.userId, 'u1');
    console.log('  5. Cron, HMAC & JWT lazy secret checks passed.');

    // 6. weddingConnection isWeddingDedicatedPool & clean close without dropping mongoose.connection
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    await initWeddingConnection();
    assert.equal(isWeddingDedicatedPool(), false, 'useDb fallback must keep isWeddingDedicatedPool() === false');
    await closeWeddingConnection();
    assert.equal(isWeddingDedicatedPool(), false);
    assert.equal(mongoose.connection.readyState, 1, 'closeWeddingConnection must leave default mongoose.connection open');
    console.log('  6. weddingConnection pool flag & cleanup passed.');

    console.log('🎉 ALL P0-A BOOT, GUARDRAIL & FREE-TIER SAFETY TESTS PASSED!');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    if (origDemoSecret === undefined) delete process.env.DEMO_SEED_SECRET;
    else process.env.DEMO_SEED_SECRET = origDemoSecret;
    if (origBullMqEnabled === undefined) delete process.env.BULLMQ_ENABLED;
    else process.env.BULLMQ_ENABLED = origBullMqEnabled;
    if (origRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = origRedisUrl;
    if (origCookieDomain === undefined) delete process.env.COOKIE_DOMAIN;
    else process.env.COOKIE_DOMAIN = origCookieDomain;
    if (origCronSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = origCronSecret;
    if (origJwtAccess === undefined) delete process.env.JWT_ACCESS_SECRET;
    else process.env.JWT_ACCESS_SECRET = origJwtAccess;
    if (origR2Acct === undefined) delete process.env.R2_ACCOUNT_ID;
    else process.env.R2_ACCOUNT_ID = origR2Acct;
    if (origR2Key === undefined) delete process.env.R2_ACCESS_KEY_ID;
    else process.env.R2_ACCESS_KEY_ID = origR2Key;
    if (origR2Secret === undefined) delete process.env.R2_SECRET_ACCESS_KEY;
    else process.env.R2_SECRET_ACCESS_KEY = origR2Secret;
    if (origHmacSecret === undefined) delete process.env.WEDDING_INTERNAL_HMAC_SECRET;
    else process.env.WEDDING_INTERNAL_HMAC_SECRET = origHmacSecret;

    await closeWeddingConnection().catch(() => {});
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close().catch(() => {});
    }
    if (mongod) {
      await mongod.stop().catch(() => {});
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

runTests().catch((err) => {
  console.error('❌ P0-A Test Failure:', err);
  process.exit(1);
});
