import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'hq-passkey-client-jwt-access-32chars!';
process.env.JWT_REFRESH_SECRET = 'hq-passkey-client-jwt-refresh-32chars!';
process.env.PUBLIC_LINK_SECRET = 'hq-passkey-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'hq-passkey-connector-key-32chars!';
process.env.HQ_JWT_SECRET = 'hq-passkey-isolated-hq-only-jwt-secret-64chars-distinct!';

import { app } from '../server';
import User from '../core/auth/User';
import { hashPassword } from '../core/auth/authService';
import { generateTotpCode, generateTotpSecret } from '../core/hq/totpService';
import { fromBase64Url, toBase64Url } from '../core/hq/webauthnService';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

// Minimal CBOR encoder for test attestationObject & COSE EC2 key
function cborHeader(majorType: number, len: number): Buffer {
  const prefix = majorType << 5;
  if (len < 24) return Buffer.from([prefix | len]);
  if (len < 256) return Buffer.from([prefix | 24, len]);
  if (len < 65536) {
    const b = Buffer.alloc(3);
    b[0] = prefix | 25;
    b.writeUInt16BE(len, 1);
    return b;
  }
  const b = Buffer.alloc(5);
  b[0] = prefix | 26;
  b.writeUInt32BE(len, 1);
  return b;
}

function cborInt(n: number): Buffer {
  if (n >= 0) return cborHeader(0, n);
  return cborHeader(1, -1 - n);
}

function cborBytes(buf: Buffer): Buffer {
  return Buffer.concat([cborHeader(2, buf.length), buf]);
}

function cborText(str: string): Buffer {
  const buf = Buffer.from(str, 'utf8');
  return Buffer.concat([cborHeader(3, buf.length), buf]);
}

function cborMap(entries: Array<[Buffer, Buffer]>): Buffer {
  const parts: Buffer[] = [cborHeader(5, entries.length)];
  for (const [k, v] of entries) {
    parts.push(k, v);
  }
  return Buffer.concat(parts);
}

function buildSyntheticRegistrationCredential(params: {
  challenge: string;
  origin: string;
  rpId: string;
  credentialIdBuf: Buffer;
  publicKey: crypto.KeyObject;
  flags?: number;
  signCount?: number;
}) {
  const jwk = params.publicKey.export({ format: 'jwk' }) as { x: string; y: string };
  const xBuf = fromBase64Url(jwk.x);
  const yBuf = fromBase64Url(jwk.y);

  const coseKey = cborMap([
    [cborInt(1), cborInt(2)], // kty: EC2
    [cborInt(3), cborInt(-7)], // alg: ES256
    [cborInt(-1), cborInt(1)], // crv: P-256
    [cborInt(-2), cborBytes(xBuf)],
    [cborInt(-3), cborBytes(yBuf)],
  ]);

  const rpIdHash = crypto.createHash('sha256').update(params.rpId).digest();
  const flags = params.flags ?? 0x45; // UP (0x01) | UV (0x04) | AT (0x40)
  const signCountBuf = Buffer.alloc(4);
  signCountBuf.writeUInt32BE(params.signCount ?? 1, 0);
  const aaguid = Buffer.alloc(16, 0x11);
  const credLenBuf = Buffer.alloc(2);
  credLenBuf.writeUInt16BE(params.credentialIdBuf.length, 0);

  const authData = Buffer.concat([
    rpIdHash,
    Buffer.from([flags]),
    signCountBuf,
    aaguid,
    credLenBuf,
    params.credentialIdBuf,
    coseKey,
  ]);

  const attestationObject = cborMap([
    [cborText('fmt'), cborText('none')],
    [cborText('attStmt'), cborMap([])],
    [cborText('authData'), cborBytes(authData)],
  ]);

  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: 'webauthn.create',
      challenge: params.challenge,
      origin: params.origin,
      crossOrigin: false,
    }),
    'utf8'
  );

  const credIdB64Url = toBase64Url(params.credentialIdBuf);
  return {
    id: credIdB64Url,
    rawId: credIdB64Url,
    type: 'public-key',
    response: {
      clientDataJSON: toBase64Url(clientDataJSON),
      attestationObject: toBase64Url(attestationObject),
      transports: ['internal'],
    },
  };
}

function buildSyntheticAssertionCredential(params: {
  challenge: string;
  origin: string;
  rpId: string;
  credentialId: string;
  privateKey: crypto.KeyObject;
  flags?: number;
  signCount?: number;
}) {
  const rpIdHash = crypto.createHash('sha256').update(params.rpId).digest();
  const flags = params.flags ?? 0x05; // UP (0x01) | UV (0x04)
  const signCountBuf = Buffer.alloc(4);
  signCountBuf.writeUInt32BE(params.signCount ?? 2, 0);
  const authenticatorData = Buffer.concat([rpIdHash, Buffer.from([flags]), signCountBuf]);

  const clientDataJSON = Buffer.from(
    JSON.stringify({
      type: 'webauthn.get',
      challenge: params.challenge,
      origin: params.origin,
      crossOrigin: false,
    }),
    'utf8'
  );

  const clientDataHash = crypto.createHash('sha256').update(clientDataJSON).digest();
  const signedData = Buffer.concat([authenticatorData, clientDataHash]);
  const signature = crypto.sign('sha256', signedData, params.privateKey);

  return {
    id: params.credentialId,
    rawId: params.credentialId,
    type: 'public-key',
    response: {
      clientDataJSON: toBase64Url(clientDataJSON),
      authenticatorData: toBase64Url(authenticatorData),
      signature: toBase64Url(signature),
    },
  };
}

async function runTests() {
  console.log('Starting HQ Passkey (WebAuthn Fingerprint/Face ID) + TOTP Backup Tests...');

  const origTotpSecret = process.env.HQ_TOTP_SECRET;
  const origRequireTotp = process.env.HQ_REQUIRE_TOTP;
  const origOwnerEmails = process.env.HQ_OWNER_EMAILS;
  const origRpId = process.env.HQ_RP_ID;
  const origSessionHours = process.env.HQ_SESSION_HOURS;

  const testTotpSecret = generateTotpSecret();
  process.env.HQ_TOTP_SECRET = testTotpSecret;
  process.env.HQ_REQUIRE_TOTP = 'true';
  process.env.HQ_OWNER_EMAILS = 'himank@tharo.tech';
  process.env.HQ_RP_ID = 'hq.tharo.tech';
  process.env.HQ_SESSION_HOURS = '12';

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const origin = 'https://hq.tharo.tech';

  try {
    await User.create({
      name: 'Himank Lalani',
      email: 'himank@tharo.tech',
      passwordHash: await hashPassword('StrongFounderPass#2026'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    // 1. Initial config check (12h session, passkeySupported true)
    const cfgRes = await fetch(`${baseUrl}/api/hq/auth/config`);
    assert.equal(cfgRes.status, 200);
    const cfgBody: any = await cfgRes.json();
    assert.equal(cfgBody.requireTotp, true);
    assert.equal(cfgBody.passkeySupported, true);
    assert.equal(cfgBody.sessionHours, 12);

    // 2. First login (0 passkeys) without TOTP returns requiresTotp=true (400)
    const noTotpRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: 'himank@tharo.tech',
        password: 'StrongFounderPass#2026',
      }),
    });
    assert.equal(noTotpRes.status, 400);
    const noTotpBody: any = await noTotpRes.json();
    assert.equal(noTotpBody.requiresTotp, true);

    // 3. First login with TOTP succeeds and yields 12h session
    const firstLoginRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: 'himank@tharo.tech',
        password: 'StrongFounderPass#2026',
        totpCode: generateTotpCode(testTotpSecret),
      }),
    });
    assert.equal(firstLoginRes.status, 200);
    const firstLoginBody: any = await firstLoginRes.json();
    assert.equal(firstLoginBody.session.sessionHours, 12);
    const hqToken = firstLoginBody.accessToken as string;
    console.log('  1. Initial TOTP login and 12h session policy verified.');

    // 4. Register a real ECDSA P-256 hardware passkey
    const regOptRes = await fetch(`${baseUrl}/api/hq/auth/passkeys/register/options`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hqToken}`,
        Origin: origin,
      },
      body: JSON.stringify({}),
    });
    assert.equal(regOptRes.status, 200);
    const regOptBody: any = await regOptRes.json();
    assert.equal(regOptBody.options.rp.id, 'hq.tharo.tech');
    assert.equal(regOptBody.options.authenticatorSelection.userVerification, 'required');

    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const credentialIdBuf = crypto.randomBytes(32);
    const regCred = buildSyntheticRegistrationCredential({
      challenge: regOptBody.options.challenge,
      origin,
      rpId: 'hq.tharo.tech',
      credentialIdBuf,
      publicKey,
      signCount: 1,
    });

    const regVerifyRes = await fetch(`${baseUrl}/api/hq/auth/passkeys/register/verify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hqToken}`,
        Origin: origin,
      },
      body: JSON.stringify({
        registrationChallengeToken: regOptBody.registrationChallengeToken,
        deviceLabel: 'Himank MacBook Touch ID',
        credential: regCred,
      }),
    });
    assert.equal(regVerifyRes.status, 201, 'Passkey registration succeeds with 201');
    const regVerifyBody: any = await regVerifyRes.json();
    assert.equal(regVerifyBody.passkey.deviceLabel, 'Himank MacBook Touch ID');
    const registeredPasskeyId = regVerifyBody.passkey._id as string;

    // List passkeys confirms 1 active device
    const listRes = await fetch(`${baseUrl}/api/hq/auth/passkeys`, {
      headers: { Authorization: `Bearer ${hqToken}` },
    });
    assert.equal(listRes.status, 200);
    const listBody: any = await listRes.json();
    assert.equal(listBody.passkeys.length, 1);
    console.log('  2. Hardware passkey registration (ECDSA P-256 + UV) verified.');

    // 5. Subsequent login with email + password prompts for Passkey (no TOTP needed!)
    const pwStepRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: 'himank@tharo.tech',
        password: 'StrongFounderPass#2026',
      }),
    });
    assert.equal(pwStepRes.status, 200);
    const pwStepBody: any = await pwStepRes.json();
    assert.equal(pwStepBody.requiresPasskey, true);
    assert.equal(pwStepBody.hasTotpFallback, true);
    assert.equal(pwStepBody.accessToken, undefined, 'No JWT issued before Passkey verification');

    // 6. Forged signature MUST be rejected
    const { privateKey: attackerKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const badAssertion = buildSyntheticAssertionCredential({
      challenge: pwStepBody.options.challenge,
      origin,
      rpId: 'hq.tharo.tech',
      credentialId: regCred.id,
      privateKey: attackerKey,
      signCount: 2,
    });
    const forgedRes = await fetch(`${baseUrl}/api/hq/auth/passkey/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        passkeyChallengeToken: pwStepBody.passkeyChallengeToken,
        credential: badAssertion,
      }),
    });
    assert.equal(forgedRes.status, 401, 'Forged passkey signature rejected with 401');

    // 7. Request fresh challenge and complete genuine Passkey assertion
    const pwStep2Res = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: 'himank@tharo.tech',
        password: 'StrongFounderPass#2026',
      }),
    });
    const pwStep2Body: any = await pwStep2Res.json();
    const validAssertion = buildSyntheticAssertionCredential({
      challenge: pwStep2Body.options.challenge,
      origin,
      rpId: 'hq.tharo.tech',
      credentialId: regCred.id,
      privateKey,
      signCount: 2,
    });

    const passkeyVerifyRes = await fetch(`${baseUrl}/api/hq/auth/passkey/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        passkeyChallengeToken: pwStep2Body.passkeyChallengeToken,
        credential: validAssertion,
      }),
    });
    assert.equal(passkeyVerifyRes.status, 200, 'Valid Passkey assertion issues HQ session');
    const passkeyVerifyBody: any = await passkeyVerifyRes.json();
    assert.equal(passkeyVerifyBody.authMethod, 'password_passkey');
    assert.ok(passkeyVerifyBody.accessToken);

    // 8. Replaying the same challenge token MUST fail
    const replayRes = await fetch(`${baseUrl}/api/hq/auth/passkey/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        passkeyChallengeToken: pwStep2Body.passkeyChallengeToken,
        credential: validAssertion,
      }),
    });
    assert.equal(replayRes.status, 401, 'Replayed challenge rejected with 401');
    console.log('  3. Passkey assertion verification, forged signature block, and replay protection verified.');

    // 9. TOTP backup recovery login still works while Passkey is active
    const recoveryRes = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: 'himank@tharo.tech',
        password: 'StrongFounderPass#2026',
        totpCode: generateTotpCode(testTotpSecret),
      }),
    });
    assert.equal(recoveryRes.status, 200, 'TOTP recovery login succeeds while Passkey is registered');
    const recoveryBody: any = await recoveryRes.json();
    assert.equal(recoveryBody.authMethod, 'password_totp');

    // 10. Revoking the passkey returns account to TOTP mode
    const revokeRes = await fetch(`${baseUrl}/api/hq/auth/passkeys/${registeredPasskeyId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${passkeyVerifyBody.accessToken}` },
    });
    assert.equal(revokeRes.status, 200);

    const postRevokeLogin = await fetch(`${baseUrl}/api/hq/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify({
        email: 'himank@tharo.tech',
        password: 'StrongFounderPass#2026',
      }),
    });
    assert.equal(postRevokeLogin.status, 400, 'After revoking last passkey, TOTP is required again');
    console.log('  4. TOTP recovery fallback and passkey revocation verified.');
    console.log('All HQ Passkey tests passed.');
  } finally {
    if (origTotpSecret !== undefined) process.env.HQ_TOTP_SECRET = origTotpSecret;
    else delete process.env.HQ_TOTP_SECRET;
    if (origRequireTotp !== undefined) process.env.HQ_REQUIRE_TOTP = origRequireTotp;
    else delete process.env.HQ_REQUIRE_TOTP;
    if (origOwnerEmails !== undefined) process.env.HQ_OWNER_EMAILS = origOwnerEmails;
    else delete process.env.HQ_OWNER_EMAILS;
    if (origRpId !== undefined) process.env.HQ_RP_ID = origRpId;
    else delete process.env.HQ_RP_ID;
    if (origSessionHours !== undefined) process.env.HQ_SESSION_HOURS = origSessionHours;
    else delete process.env.HQ_SESSION_HOURS;

    await closeRealtimeEventHub();
    await disconnectRedis();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('HQ Passkey test failed:', err);
    process.exit(1);
  });
