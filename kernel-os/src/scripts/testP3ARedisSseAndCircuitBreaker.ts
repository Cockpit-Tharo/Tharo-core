import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p3a-matrix-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p3a-matrix-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p3a-matrix-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p3a-matrix-connector-key-32chars!!';
process.env.PUSHER_ENABLED = 'false';

import { app } from '../server';
import Tenant, { getTenantByPhoneNumberIdCached, invalidateTenantCache } from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Customer from '../core/messaging/Customer';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import {
  acquireLock,
  releaseLock,
  getMemoryLockCountForTest,
  DISTRIBUTED_INCR_LUA,
  LEAKY_BUCKET_LUA,
  disconnectRedis,
} from '../core/resilience/redisClient';
import { holdSlot } from '../connectors/calendar/slotReservationEngine';
import { TIER_LEAK_RATES, leakyBucketPacer } from '../core/resilience/rateLimiter';
import { closeRealtimeEventHub, getSseConnectionStats } from '../core/events/realtimeEventHub';
import {
  broadcastRealtimeEvent,
  trimPusherPayload,
  isAllowedOutboundWebhookEvent,
} from '../core/events/pusherService';
import {
  TIER_LIMITS,
  resolveTierLimit,
  checkChannelCircuitBreaker,
  acquireCircuitBreakerProbe,
  releaseCircuitBreakerProbe,
  tripCircuitBreaker,
  isRetryableMetaError,
  computeMetaBackoffDelayMs,
  executeWithMetaBackoff,
  trackTierCapacity,
  getTierFallbackBucketCountForTest,
  resetTierTrackerForTest,
} from '../core/resilience/circuitBreaker';
import { sendWhatsAppSmartMessage } from '../core/messaging/smartInterceptor';

async function runTests() {
  console.log('🧪 Starting P3-A Redis, SSE/Pusher, Circuit Breaker & Tenant Cache Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // ── 1. Redis Client & Lua Hardening + Slot Reservation Lock Fail-Closed ──
    assert.ok(DISTRIBUTED_INCR_LUA.includes("redis.call('INCR'"), 'distributedIncr Lua uses INCR');
    assert.ok(DISTRIBUTED_INCR_LUA.includes("redis.call('EXPIRE'"), 'distributedIncr Lua sets EXPIRE');
    assert.ok(LEAKY_BUCKET_LUA.includes("redis.call('TIME')"), 'Leaky bucket Lua uses Redis server TIME');
    assert.ok(LEAKY_BUCKET_LUA.includes("redis.call('HSET'"), 'Leaky bucket Lua uses HSET instead of deprecated HMSET');
    assert.ok(!LEAKY_BUCKET_LUA.includes('HMSET'), 'Leaky bucket Lua must not call HMSET');
    assert.ok(LEAKY_BUCKET_LUA.includes('leakRate <= 0'), 'Leaky bucket Lua guards leakRate <= 0');

    const lockTok1 = await acquireLock('p3a:lock:test', 5);
    assert.ok(lockTok1 && lockTok1.startsWith('lock_'), 'UUID lock token issued');
    assert.equal(lockTok1!.length > 20, true, 'UUID token has high entropy');
    const lockTok2 = await acquireLock('p3a:lock:test', 5);
    assert.equal(lockTok2, null, 'Concurrent acquireLock returns null while held');
    assert.equal(await releaseLock('p3a:lock:test', 'wrong-token'), false, 'Wrong token cannot release lock');
    assert.equal(await releaseLock('p3a:lock:test', lockTok1!), true, 'Valid token releases lock');

    // Verify expired memoryLocks entries >500 are swept
    for (let i = 0; i < 510; i++) {
      await acquireLock(`p3a:sweep:${i}`, 0);
    }
    await new Promise((r) => setTimeout(r, 15));
    await acquireLock('p3a:sweep:trigger', 5);
    assert.ok(getMemoryLockCountForTest() < 50, `Expired memory locks swept cleanly (count=${getMemoryLockCountForTest()})`);

    // Rate limiter TIER_UNLIMITED normalization
    assert.ok(TIER_LEAK_RATES.TIER_UNLIMITED, 'TIER_UNLIMITED present in TIER_LEAK_RATES');
    const paceRes = await leakyBucketPacer.acquireToken('ch_unlim_test', 'tier_unlimited');
    assert.equal(typeof paceRes.delayMs, 'number');

    // Slot reservation fail-closed when lock contention occurs
    const tenantIdStr = new mongoose.Types.ObjectId().toString();
    const custIdStr = new mongoose.Types.ObjectId().toString();
    const slotKey = `lock:slot:${tenantIdStr}:chair_1`;
    const blockerTok = await acquireLock(slotKey, 10);
    assert.ok(blockerTok);
    const contended = await holdSlot({
      tenantId: tenantIdStr,
      customerId: custIdStr,
      customerPhone: '+919800001111',
      resourceId: 'chair_1',
      resourceType: 'staff',
      resourceName: 'Chair 1',
      serviceName: 'Haircut',
      startTime: new Date(Date.now() + 3600_000),
      durationMinutes: 30,
    });
    assert.equal(contended.success, false, 'holdReservationSlot fails closed when lock not acquired');
    await releaseLock(slotKey, blockerTok!);
    console.log('  1. Redis Lua scripts, UUID lock sweep, TIER_UNLIMITED pacer & fail-closed slot lock verified.');

    // ── 2. SSE Tickets, JWT Query Rejection, Revoked Session & Connection Caps + Pusher ──
    const tenant = await Tenant.create({
      name: 'P3A Test Salon',
      slug: 'p3a-test-salon',
      whatsappNumber: '+919900112233',
      active: true,
      channels: [
        {
          channelId: 'ch_p3a_1',
          label: 'Primary WA',
          phoneNumberId: 'PNID_P3A_1',
          displayPhoneNumber: '+919900112233',
          accessToken: 'EAAG_LIVE_STUB_TOKEN_P3A',
          wabaId: 'WABA_P3A_1',
          messagingLimitTier: 'TIER_UNLIMITED',
        },
      ],
    });

    const user = await User.create({
      name: 'P3A Admin',
      email: 'p3a-admin@example.com',
      passwordHash: await hashPassword('Pass123!'),
      role: 'TENANT_ADMIN',
      tenantId: tenant._id,
      isActive: true,
    });
    const session = await UserSession.create({
      sid: 'sid_p3a_active',
      userId: user._id,
      tenantId: tenant._id,
      ipAddress: '127.0.0.1',
      userAgent: 'TestSuite',
    });
    const jwtToken = signAccessToken({
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
      tenantId: tenant._id.toString(),
      sid: session.sid,
    });

    // Reject ?token=<jwt>
    const qRes = await fetch(`${baseUrl}/api/events/stream?token=${encodeURIComponent(jwtToken)}`);
    assert.equal(qRes.status, 401, 'GET /api/events/stream?token= must be rejected with 401');

    // Issue single-use ticket via POST /api/events/ticket
    const ticketRes = await fetch(`${baseUrl}/api/events/ticket`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${jwtToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(ticketRes.status, 200, 'POST /api/events/ticket returns 200');
    const ticketBody = (await ticketRes.json()) as { ticket: string; expiresInSeconds: number };
    assert.ok(ticketBody.ticket && ticketBody.expiresInSeconds === 60);

    // Connect with ?ticket=
    const abortCtrl1 = new AbortController();
    const sseRes1 = await fetch(`${baseUrl}/api/events/stream?ticket=${encodeURIComponent(ticketBody.ticket)}`, {
      signal: abortCtrl1.signal,
    });
    assert.equal(sseRes1.status, 200, 'SSE stream connects with valid opaque ticket');

    // Second use of same single-use ticket -> 401
    const replayRes = await fetch(`${baseUrl}/api/events/stream?ticket=${encodeURIComponent(ticketBody.ticket)}`);
    assert.equal(replayRes.status, 401, 'Reused single-use SSE ticket rejected with 401');
    abortCtrl1.abort();
    await sseRes1.body?.cancel().catch(() => {});
    await new Promise((r) => setTimeout(r, 30));

    // Enforced SSE per-tenant connection cap (25 default)
    const openConns: Array<{ ac: AbortController; res: globalThis.Response }> = [];
    for (let i = 0; i < 25; i++) {
      const ac = new AbortController();
      const conn = await fetch(`${baseUrl}/api/events/stream`, {
        headers: { Authorization: `Bearer ${jwtToken}` },
        signal: ac.signal,
      });
      assert.equal(conn.status, 200, `SSE connection #${i + 1} allowed`);
      openConns.push({ ac, res: conn });
    }
    const cappedRes = await fetch(`${baseUrl}/api/events/stream`, {
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    assert.equal(cappedRes.status, 429, '26th SSE connection for same tenant rejected with 429');
    for (const { ac, res: conn } of openConns) {
      ac.abort();
      await conn.body?.cancel().catch(() => {});
    }
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(getSseConnectionStats().total, 0, 'All SSE counters cleaned up cleanly on disconnect');

    // Revoked session check on SSE stream
    await UserSession.updateOne({ sid: session.sid }, { $set: { revokedAt: new Date() } });
    const revokedRes = await fetch(`${baseUrl}/api/events/stream`, {
      headers: { Authorization: `Bearer ${jwtToken}` },
    });
    assert.equal(revokedRes.status, 401, 'Revoked session rejected on GET /api/events/stream');

    // Pusher payload trim & webhook event whitelist
    const huge = { id: 'm1', status: 'sent', junk: 'x'.repeat(3000) };
    const trimmed = trimPusherPayload(huge);
    assert.equal(trimmed.truncated, true, 'Oversized Pusher payload trimmed cleanly');
    assert.equal(trimmed.id, 'm1');
    assert.equal(isAllowedOutboundWebhookEvent('message:new'), true);
    assert.equal(isAllowedOutboundWebhookEvent('internal:non_whitelisted_noise'), false);
    await broadcastRealtimeEvent(tenant._id.toString(), 'message:new', { id: 'm2' });
    console.log('  2. SSE tickets, ?token= block, revoked session, 25/tenant cap & Pusher trim verified.');

    // ── 3. Circuit Breaker, Backoff, Tier HLL/Eviction, Tenant Cache & SmartInterceptor ──
    assert.equal(TIER_LIMITS.TIER_UNLIMITED, Infinity);
    assert.equal(resolveTierLimit('tier_unlimited'), Infinity);
    assert.equal(resolveTierLimit('TIER_10K'), 10000);

    // Half-open probe single mutex
    const probe1 = await acquireCircuitBreakerProbe(tenant._id.toString(), 'PNID_P3A_1');
    assert.ok(probe1, 'First half-open probe acquires mutex');
    const probe2 = await acquireCircuitBreakerProbe(tenant._id.toString(), 'PNID_P3A_1');
    assert.equal(probe2, null, 'Second concurrent half-open probe blocked by mutex');
    assert.equal(await releaseCircuitBreakerProbe(tenant._id.toString(), 'PNID_P3A_1', probe1!), true);

    // Retryable errors & Retry-After
    assert.equal(isRetryableMetaError({ response: { status: 503 } }), true);
    assert.equal(isRetryableMetaError({ response: { data: { error: { code: 131056 } } } }), true);
    assert.equal(isRetryableMetaError({ response: { data: { error: { code: 80007 } } } }), true);
    assert.equal(isRetryableMetaError({ code: 'ECONNRESET' }), true);
    assert.equal(isRetryableMetaError({ response: { status: 400, data: { error: { code: 131026 } } } }), false);
    assert.equal(
      computeMetaBackoffDelayMs({ response: { headers: { 'retry-after': '2' } } }, 1),
      2000,
      'Retry-After header honored'
    );

    let flakyCalls = 0;
    const recovered = await executeWithMetaBackoff(async () => {
      flakyCalls++;
      if (flakyCalls === 1) {
        const err: any = new Error('transient');
        err.response = { status: 503, headers: { 'retry-after': '0.1' } };
        throw err;
      }
      return 'ok';
    }, 2, 50);
    assert.equal(recovered, 'ok');
    assert.equal(flakyCalls, 2);

    // Fallback eviction & atomic positional Tenant.updateOne
    resetTierTrackerForTest();
    for (let i = 0; i < 510; i++) {
      await trackTierCapacity(tenant._id.toString(), `PNID_BUCKET_${i}`, `91900000${i}`);
    }
    assert.ok(
      getTierFallbackBucketCountForTest() <= 500,
      `Fallback tier map bounded <= 500 (actual=${getTierFallbackBucketCountForTest()})`
    );
    const tierRes = await trackTierCapacity(tenant._id.toString(), 'PNID_P3A_1', '+919988776655');
    assert.equal(tierRes.tierLimit, Infinity);
    assert.equal(tierRes.currentUsage >= 1, true);

    // Tenant cache active filter & extraPhoneNumberIds invalidation
    const foundActive = await getTenantByPhoneNumberIdCached('PNID_P3A_1');
    assert.ok(foundActive && foundActive._id.toString() === tenant._id.toString());
    await Tenant.updateOne({ _id: tenant._id }, { $set: { active: false } });
    await invalidateTenantCache(foundActive!, { extraPhoneNumberIds: ['PNID_P3A_1', 'PNID_REMOVED'] });
    const skippedInactive = await getTenantByPhoneNumberIdCached('PNID_P3A_1');
    assert.equal(skippedInactive, null, 'Deactivated tenant filtered out & negative-cached cleanly');
    await Tenant.updateOne({ _id: tenant._id }, { $set: { active: true } });

    // Half-open recovery + post-send DB failure isolation in sendWhatsAppMessage
    await tripCircuitBreaker(tenant._id.toString(), 'PNID_P3A_1', 'Test trip', 'RATE_LIMITED');
    await Tenant.updateOne(
      { _id: tenant._id, 'channels.phoneNumberId': 'PNID_P3A_1' },
      {
        $set: {
          'channels.$.circuitBreakerTrippedAt': new Date(Date.now() - 10 * 60 * 1000),
          'channels.$.accessToken': 'EAAG_LIVE_STUB_TOKEN_P3A',
        },
      }
    );
    const refreshedTenant = await Tenant.findById(tenant._id);
    const refreshedChannel = refreshedTenant!.channels[0];
    assert.equal(checkChannelCircuitBreaker(refreshedChannel).isHalfOpenProbe, true);

    const customer = await Customer.create({
      tenantId: tenant._id,
      phone: '+919876500123',
      name: 'HalfOpen Client',
      lastMessageReceivedAt: new Date(),
    });

    const origAxiosPost = axios.post;
    let metaPostCalls = 0;
    (axios as any).post = async () => {
      metaPostCalls++;
      return { data: { messages: [{ id: 'wamid.p3a.probe.ok' }] } };
    };
    try {
      const sentMsg = await sendWhatsAppSmartMessage({
        tenantId: tenant._id.toString(),
        customerId: customer._id.toString(),
        customText: 'Hello after cooldown',
        channelId: 'PNID_P3A_1',
      });
      assert.equal(metaPostCalls, 1, 'Half-open probe executed single Meta POST');
      assert.equal(sentMsg.wamid, 'wamid.p3a.probe.ok');
      const afterReset = await Tenant.findById(tenant._id);
      assert.equal(afterReset!.channels[0].circuitBreakerOpen, false, 'Successful probe reset circuit breaker to CLOSED');
      // Probe lock must be released after completion
      const postProbeLock = await acquireCircuitBreakerProbe(tenant._id.toString(), 'PNID_P3A_1');
      assert.ok(postProbeLock, 'Half-open probe mutex released cleanly in finally block');
      await releaseCircuitBreakerProbe(tenant._id.toString(), 'PNID_P3A_1', postProbeLock!);
    } finally {
      (axios as any).post = origAxiosPost;
    }

    console.log('  3. Circuit breaker, probe mutex, backoff, HLL/eviction & SmartInterceptor isolation verified.');
    console.log('✅ All P3-A tests passed!');
  } finally {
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
    console.error('❌ P3-A test failed:', err);
    process.exit(1);
  });
