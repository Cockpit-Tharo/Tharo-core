import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import express from 'express';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Customer from '../core/messaging/Customer';
import Tenant from '../core/tenant/Tenant';
import metaLegalRouter from '../core/meta/metaLegalRouter';
import MetaDataDeletionRequest from '../core/meta/MetaDataDeletionRequest';

function buildSignedRequest(payload: Record<string, unknown>, secret: string): string {
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encodedPayload).digest('base64url');
  return `${sig}.${encodedPayload}`;
}

async function runTests() {
  console.log('🧪 Starting P0.1 Meta Legal & Data Deletion Callback Tests...');

  const origMetaSecret = process.env.META_APP_SECRET;
  const origHubUrl = process.env.PUBLIC_HUB_URL;
  process.env.META_APP_SECRET = 'test_meta_app_secret_p01_32bytes';
  process.env.PUBLIC_HUB_URL = 'https://tharo.tech';

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = express();
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));
  app.use('/api/meta', metaLegalRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const tenant = await Tenant.create({
      name: 'P0.1 Clinic',
      slug: 'p01-clinic',
      ownerEmail: 'owner@p01.tharo.tech',
      vertical: 'dental',
    });

    await Customer.create({
      tenantId: tenant._id,
      name: 'Meta Scoped User',
      phone: '+919800001111',
      instagramScopedId: 'fb_user_998877',
      email: 'meta.user@example.com',
      notes: 'private note',
      sourceChannel: 'instagram',
    });

    await Customer.create({
      tenantId: tenant._id,
      name: 'Other Customer',
      phone: '+919800002222',
      instagramScopedId: 'fb_user_unrelated',
      sourceChannel: 'instagram',
    });

    // 1. Invalid signature must reject with 400
    const badSigned = buildSignedRequest(
      { algorithm: 'HMAC-SHA256', user_id: 'fb_user_998877', issued_at: 1700000000 },
      'wrong_secret'
    );
    const badRes = await fetch(`${baseUrl}/api/meta/data-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signed_request: badSigned }),
    });
    assert.equal(badRes.status, 400);

    // 2. Valid form-urlencoded signed_request (how Meta sends it)
    const validSigned = buildSignedRequest(
      { algorithm: 'HMAC-SHA256', user_id: 'fb_user_998877', issued_at: 1700000000 },
      process.env.META_APP_SECRET!
    );
    const okRes = await fetch(`${baseUrl}/api/meta/data-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ signed_request: validSigned }).toString(),
    });
    assert.equal(okRes.status, 200);
    const okBody: any = await okRes.json();
    assert.ok(okBody.confirmation_code?.startsWith('tharo_del_'));
    assert.equal(
      okBody.url,
      `https://tharo.tech/data-deletion?code=${okBody.confirmation_code}`
    );

    const redacted = await Customer.findOne({ tenantId: tenant._id, phone: '+919800001111' }).lean();
    assert.equal(redacted?.isDeleted, true);
    assert.equal(redacted?.name, 'Deleted Meta User');
    assert.equal(redacted?.instagramScopedId, undefined);
    assert.equal(redacted?.email, undefined);

    const untouched = await Customer.findOne({ tenantId: tenant._id, phone: '+919800002222' }).lean();
    assert.equal(untouched?.isDeleted, false);
    assert.equal(untouched?.instagramScopedId, 'fb_user_unrelated');

    // 3. Status lookup returns non-PII completion proof
    const statusRes = await fetch(
      `${baseUrl}/api/meta/data-deletion/status?code=${encodeURIComponent(okBody.confirmation_code)}`
    );
    assert.equal(statusRes.status, 200);
    const statusBody: any = await statusRes.json();
    assert.equal(statusBody.found, true);
    assert.equal(statusBody.status, 'completed');
    assert.equal(statusBody.customerRecordsRedacted, 1);
    assert.equal((statusBody as any).metaUserIdHash, undefined);

    // 4. Unknown or malformed confirmation codes fail cleanly
    const notFoundRes = await fetch(`${baseUrl}/api/meta/data-deletion/status?code=tharo_del_0000000000000000`);
    assert.equal(notFoundRes.status, 404);

    const badCodeRes = await fetch(`${baseUrl}/api/meta/data-deletion/status?code=bad`);
    assert.equal(badCodeRes.status, 400);

    // 5. Missing META_APP_SECRET fails closed (503)
    process.env.META_APP_SECRET = '';
    const unconfiguredRes = await fetch(`${baseUrl}/api/meta/data-deletion`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ signed_request: validSigned }),
    });
    assert.equal(unconfiguredRes.status, 503);

    const savedReq = await MetaDataDeletionRequest.findOne({ confirmationCode: okBody.confirmation_code }).lean();
    assert.ok(savedReq?.metaUserIdHash && !savedReq.metaUserIdHash.includes('fb_user'));

    console.log('✅ All P0.1 Meta Legal & Data Deletion Callback tests passed!');
  } finally {
    process.env.META_APP_SECRET = origMetaSecret;
    process.env.PUBLIC_HUB_URL = origHubUrl;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error('❌ P0.1 test failed:', err);
  process.exit(1);
});
