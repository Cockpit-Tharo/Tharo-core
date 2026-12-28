import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'gauth-jwt-access-secret-32chars!!';
process.env.JWT_REFRESH_SECRET = 'gauth-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'gauth-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'gauth-connector-key-32chars!!!';
process.env.HQ_JWT_SECRET = 'gauth-hq-jwt-secret-64chars-distinct!!';
delete process.env.GOOGLE_CLIENT_ID;

import { app } from '../server';
import { validateGoogleTokenInfoClaims } from '../core/auth/authRouter';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(url: string, method = 'GET', body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('Testing Phase 5: Google Identity Services Sign-In...');

  // 1. Direct claim validation unit tests
  const clientId = '123456-testclient.apps.googleusercontent.com';
  const futureExp = Math.floor(Date.now() / 1000) + 3600;
  const pastExp = Math.floor(Date.now() / 1000) - 60;

  const ok = validateGoogleTokenInfoClaims(
    {
      aud: clientId,
      iss: 'https://accounts.google.com',
      sub: 'google-sub-001',
      email: 'Owner@CentralSalon.in',
      email_verified: 'true',
      name: 'Central Owner',
      picture: 'https://lh3.googleusercontent.com/a/photo',
      exp: String(futureExp),
    },
    clientId
  );
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.email, 'owner@centralsalon.in');
    assert.equal(ok.name, 'Central Owner');
    assert.equal(ok.sub, 'google-sub-001');
  }

  assert.equal(
    validateGoogleTokenInfoClaims(
      { aud: 'wrong-client', iss: 'https://accounts.google.com', sub: '1', email: 'a@b.com', email_verified: true, exp: futureExp },
      clientId
    ).ok,
    false
  );
  assert.equal(
    validateGoogleTokenInfoClaims(
      { aud: clientId, iss: 'https://evil.example', sub: '1', email: 'a@b.com', email_verified: true, exp: futureExp },
      clientId
    ).ok,
    false
  );
  assert.equal(
    validateGoogleTokenInfoClaims(
      { aud: clientId, iss: 'https://accounts.google.com', sub: '1', email: 'a@b.com', email_verified: false, exp: futureExp },
      clientId
    ).ok,
    false
  );
  assert.equal(
    validateGoogleTokenInfoClaims(
      { aud: clientId, iss: 'https://accounts.google.com', sub: '1', email: 'a@b.com', email_verified: true, exp: pastExp },
      clientId
    ).ok,
    false
  );

  // 2. HTTP endpoint checks
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // Unconfigured state
    const cfgOff = await httpJson(`${baseUrl}/api/auth/google/config`);
    assert.equal(cfgOff.status, 200);
    assert.equal(cfgOff.data.enabled, false);
    assert.equal(cfgOff.data.clientId, null);

    const uncfg = await httpJson(`${baseUrl}/api/auth/google`, 'POST', {
      credential: 'dummy.invalid.google.token.1234567890',
    });
    assert.equal(uncfg.status, 503);
    assert.equal(uncfg.data.code, 'GOOGLE_AUTH_UNCONFIGURED');

    // Configured state
    process.env.GOOGLE_CLIENT_ID = clientId;
    const cfgOn = await httpJson(`${baseUrl}/api/auth/google/config`);
    assert.equal(cfgOn.status, 200);
    assert.equal(cfgOn.data.enabled, true);
    assert.equal(cfgOn.data.clientId, clientId);

    const badShort = await httpJson(`${baseUrl}/api/auth/google`, 'POST', { credential: 'short' });
    assert.equal(badShort.status, 400);

    console.log('✅ All Phase 5 Google Sign-In validation & endpoint tests PASSED!');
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
