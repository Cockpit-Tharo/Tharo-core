import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p13-test-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p13-test-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p13-test-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p13-test-connector-key-32chars!!';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { emitTenantEvent } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpReq(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {}
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data };
}

async function run() {
  console.log('🧪 Starting P1.3 Unified Owner vs. Rep Inbox RBAC, SSE Scoping & WABA Channel Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([Tenant.syncIndexes(), User.syncIndexes(), Membership.syncIndexes(), Customer.syncIndexes()]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const pwHash = await hashPassword('Password!234');
    const ownerUser: any = await User.create({
      name: 'Vikram Owner',
      email: 'owner.p13@example.com',
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    const repA: any = await User.create({
      name: 'Neha Rep A',
      email: 'repa.p13@example.com',
      passwordHash: pwHash,
      role: 'AGENT',
      isActive: true,
    });
    const repB: any = await User.create({
      name: 'Aman Rep B',
      email: 'repb.p13@example.com',
      passwordHash: pwHash,
      role: 'AGENT',
      isActive: true,
    });

    const tenant: any = await Tenant.create({
      name: 'Skyline Realty Team',
      slug: 'skyline-realty-p13',
      vertical: 'broker_os',
      subscriptionStatus: 'active',
      billingStatus: 'active',
      settings: {
        multiNumberEnabled: true,
        leadAssignmentEnabled: true,
        chatVisibilityMode: 'all_team',
      },
      channels: [
        {
          channelId: 'ch_rep_a',
          label: 'Neha Coex Line',
          wabaId: 'WABA_REP_A',
          phoneNumberId: 'PNID_REP_A',
          displayPhoneNumber: '+919800001001',
          connectionMode: 'coexistence',
          accessToken: 'secret_tok_a',
          assignedAgentId: repA._id,
        },
        {
          channelId: 'ch_rep_b',
          label: 'Aman Coex Line',
          wabaId: 'WABA_REP_B',
          phoneNumberId: 'PNID_REP_B',
          displayPhoneNumber: '+919800001002',
          connectionMode: 'coexistence',
          accessToken: 'secret_tok_b',
          assignedAgentId: repB._id,
        },
      ],
    });

    await Promise.all([
      User.updateMany({ _id: { $in: [ownerUser._id, repA._id, repB._id] } }, { $set: { tenantId: tenant._id } }),
      Membership.create({ userId: ownerUser._id, tenantId: tenant._id, role: 'owner', status: 'active' }),
      Membership.create({ userId: repA._id, tenantId: tenant._id, role: 'sales_rep', status: 'active', assignedChannelIds: ['ch_rep_a'] }),
      Membership.create({ userId: repB._id, tenantId: tenant._id, role: 'sales_rep', status: 'active', assignedChannelIds: ['ch_rep_b'] }),
    ]);

    const ownerToken = signAccessToken({
      userId: String(ownerUser._id),
      tenantId: String(tenant._id),
      role: 'TENANT_ADMIN',
      email: ownerUser.email,
      sid: crypto.randomUUID(),
    });
    const repAToken = signAccessToken({
      userId: String(repA._id),
      tenantId: String(tenant._id),
      role: 'AGENT',
      email: repA.email,
      sid: crypto.randomUUID(),
    });

    const [custA, custUnassignedOnA, custB] = await Promise.all([
      Customer.create({
        tenantId: tenant._id,
        name: 'Buyer Alpha',
        phone: '+919111111001',
        lastChannelPhoneNumberId: 'PNID_REP_A',
        assignedTo: repA._id,
      }),
      Customer.create({
        tenantId: tenant._id,
        name: 'Walk-in Alpha Line',
        phone: '+919111111002',
        lastChannelPhoneNumberId: 'PNID_REP_A',
        assignedTo: null,
      }),
      Customer.create({
        tenantId: tenant._id,
        name: 'Buyer Beta',
        phone: '+919111111003',
        lastChannelPhoneNumberId: 'PNID_REP_B',
        assignedTo: repB._id,
      }),
    ]);

    await Message.create({
      tenantId: tenant._id,
      customerId: custB._id,
      phoneNumberId: 'PNID_REP_B',
      direction: 'outbound',
      senderType: 'coex_mobile_app',
      senderName: 'Aman Phone',
      messageType: 'text',
      content: 'Sent from Aman mobile WhatsApp Business App',
      whatsappMessageId: 'wamid.p13.echo.b1',
    });

    // ── 1. Owner sees ALL channels & can filter by Phone Line or Assigned Rep ──
    const ownerAll = await httpReq(baseUrl, 'GET', '/api/customers', { Authorization: `Bearer ${ownerToken}` });
    assert.equal(ownerAll.status, 200);
    assert.equal(ownerAll.data.customers.length, 3, 'Owner must see all 3 threads across workspace');

    const ownerLineB = await httpReq(
      baseUrl,
      'GET',
      '/api/customers?channelPhoneNumberId=PNID_REP_B',
      { Authorization: `Bearer ${ownerToken}` }
    );
    assert.equal(ownerLineB.status, 200);
    assert.equal(ownerLineB.data.customers.length, 1);
    assert.equal(String(ownerLineB.data.customers[0]._id), String(custB._id));

    const ownerRepAFilter = await httpReq(
      baseUrl,
      'GET',
      `/api/customers?assignedTo=${repA._id}`,
      { Authorization: `Bearer ${ownerToken}` }
    );
    assert.equal(ownerRepAFilter.status, 200);
    assert.equal(ownerRepAFilter.data.customers.length, 1);
    assert.equal(String(ownerRepAFilter.data.customers[0]._id), String(custA._id));

    // ── 2. Sales Rep A is strictly scoped to PNID_REP_A & assigned leads ──
    const repAList = await httpReq(baseUrl, 'GET', '/api/customers', { Authorization: `Bearer ${repAToken}` });
    assert.equal(repAList.status, 200);
    const repACustIds = new Set(repAList.data.customers.map((c: any) => String(c._id)));
    assert.equal(repACustIds.size, 2);
    assert.ok(repACustIds.has(String(custA._id)));
    assert.ok(repACustIds.has(String(custUnassignedOnA._id)));
    assert.ok(!repACustIds.has(String(custB._id)), 'Rep A must NEVER see Rep B channel threads');

    // Attempted URL filter tampering onto Rep B's channel returns 0 threads
    const repATamperLine = await httpReq(
      baseUrl,
      'GET',
      '/api/customers?channelPhoneNumberId=PNID_REP_B',
      { Authorization: `Bearer ${repAToken}` }
    );
    assert.equal(repATamperLine.status, 200);
    assert.equal(repATamperLine.data.customers.length, 0);

    // Direct access to Cust B detail or messages returns 403
    const repADetailB = await httpReq(baseUrl, 'GET', `/api/customers/${custB._id}`, {
      Authorization: `Bearer ${repAToken}`,
    });
    assert.equal(repADetailB.status, 403);
    const repAMessagesB = await httpReq(baseUrl, 'GET', `/api/customers/${custB._id}/messages`, {
      Authorization: `Bearer ${repAToken}`,
    });
    assert.equal(repAMessagesB.status, 403);

    // ── 3. Metadata WABA ID & /api/agents/me Membership Role ──
    const meRes = await httpReq(baseUrl, 'GET', '/api/agents/me', { Authorization: `Bearer ${repAToken}` });
    assert.equal(meRes.status, 200);
    assert.equal(meRes.data.user.membershipRole, 'sales_rep');

    const metaRes = await httpReq(baseUrl, 'GET', '/api/tenants/skyline-realty-p13/metadata', {
      Authorization: `Bearer ${ownerToken}`,
    });
    assert.equal(metaRes.status, 200);
    assert.equal(metaRes.data.tenant.channels[0].wabaId, 'WABA_REP_A');
    assert.equal(metaRes.data.tenant.channels[1].wabaId, 'WABA_REP_B');
    assert.equal(metaRes.data.tenant.channels[0].accessToken, undefined);

    // ── 4. Server-Side SSE Stream RBAC Filtering ──
    const [ownerTicketRes, repATicketRes] = await Promise.all([
      httpReq(baseUrl, 'POST', '/api/events/ticket', { Authorization: `Bearer ${ownerToken}` }),
      httpReq(baseUrl, 'POST', '/api/events/ticket', { Authorization: `Bearer ${repAToken}` }),
    ]);
    assert.equal(ownerTicketRes.status, 200);
    assert.equal(repATicketRes.status, 200);

    const sseOwnerAbort = new AbortController();
    const sseRepAbort = new AbortController();
    const [ownerSseRes, repSseRes] = await Promise.all([
      fetch(`${baseUrl}/api/events/stream?ticket=${encodeURIComponent(ownerTicketRes.data.ticket)}`, {
        signal: sseOwnerAbort.signal,
      }),
      fetch(`${baseUrl}/api/events/stream?ticket=${encodeURIComponent(repATicketRes.data.ticket)}`, {
        signal: sseRepAbort.signal,
      }),
    ]);

    const ownerReader = ownerSseRes.body!.getReader();
    const repReader = repSseRes.body!.getReader();
    await Promise.all([ownerReader.read(), repReader.read()]); // consume initial connected frames

    // Emit Rep B event first, then Rep A event
    emitTenantEvent(String(tenant._id), 'message:new', {
      customer: { id: String(custB._id), lastChannelPhoneNumberId: 'PNID_REP_B', assignedTo: String(repB._id) },
      message: { _id: 'msg_b', content: 'Private Rep B Message', phoneNumberId: 'PNID_REP_B' },
    });
    emitTenantEvent(String(tenant._id), 'message:new', {
      customer: { id: String(custA._id), lastChannelPhoneNumberId: 'PNID_REP_A', assignedTo: String(repA._id) },
      message: { _id: 'msg_a', content: 'Rep A Visible Message', phoneNumberId: 'PNID_REP_A' },
    });

    const readForMs = async (reader: ReadableStreamDefaultReader<Uint8Array>, ms: number) => {
      const dec = new TextDecoder();
      let buf = '';
      const timer = setTimeout(() => {}, ms);
      const deadline = Date.now() + ms;
      while (Date.now() < deadline) {
        const res = await Promise.race([
          reader.read(),
          new Promise<{ value?: undefined; done: boolean }>((r) => setTimeout(() => r({ done: true }), Math.max(20, deadline - Date.now()))),
        ]);
        if (res.done || !res.value) break;
        buf += dec.decode(res.value);
        if (buf.includes('msg_a') && buf.includes('msg_b')) break;
      }
      clearTimeout(timer);
      return buf;
    };

    const [ownerPayload, repPayload] = await Promise.all([
      readForMs(ownerReader, 350),
      readForMs(repReader, 350),
    ]);
    sseOwnerAbort.abort();
    sseRepAbort.abort();

    assert.ok(ownerPayload.includes('Private Rep B Message'), 'Owner SSE stream should receive Rep B event');
    assert.ok(ownerPayload.includes('Rep A Visible Message'), 'Owner SSE stream should receive Rep A event');
    assert.ok(!repPayload.includes('Private Rep B Message'), 'Rep A SSE stream must NEVER receive Rep B event');
    assert.ok(repPayload.includes('Rep A Visible Message'), 'Rep A SSE stream must receive Rep A event');

    console.log('✅ All P1.3 Unified Owner vs. Rep Inbox RBAC, SSE Scoping & WABA Channel tests passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ P1.3 test failed:', err);
    process.exit(1);
  });
