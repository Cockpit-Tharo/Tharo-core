import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p12-test-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p12-test-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p12-test-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p12-test-connector-key-32chars!!';
process.env.CASHFREE_WEBHOOK_SECRET = 'p12-test-cashfree-webhook-secret!!';
process.env.APP_BASE_URL = 'https://app.tharo.tech';
process.env.THARO_LIVE_VERTICALS = 'salon,broker_os,dental,wedding';
process.env.VERTICAL_SUBDOMAIN_MAP = JSON.stringify({
  broker_os: 'https://squarefeet.tharo.tech',
  salon: 'https://app.tharo.tech',
});

import { app } from '../server';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import Invite from '../core/auth/Invite';
import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpReq(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; data: any; headers: Headers }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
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
  return { status: res.status, data, headers: res.headers };
}

function signCashfreeWebhook(rawBody: string, timestamp: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}${rawBody}`).digest('base64');
}

function extractRefreshCookie(headers: Headers): string | null {
  const getSetCookie = (headers as unknown as { getSetCookie?: () => string[] }).getSetCookie;
  const list = typeof getSetCookie === 'function' ? getSetCookie.call(headers) : [];
  const raw = list.find((c) => c.startsWith('refreshToken=')) || headers.get('set-cookie') || '';
  const match = raw.match(/refreshToken=([^;]+)/);
  return match ? `refreshToken=${match[1]}` : null;
}

async function run() {
  console.log('🧪 Starting P1.2 Multi-Workspace SSO, Cashfree Onboarding, Smart Match & Offboarding Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
    Invite.syncIndexes(),
    Tenant.syncIndexes(),
  ]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  // Track any outbound axios calls to confirm Meta `/deregister` is NEVER called during Coex offboarding
  const origAxiosPost = axios.post.bind(axios);
  const origAxiosRequest = axios.request.bind(axios);
  const deregisterUrlsCalled: string[] = [];
  (axios as any).post = async (url: string, ...rest: any[]) => {
    if (typeof url === 'string' && url.includes('/deregister')) {
      deregisterUrlsCalled.push(url);
    }
    return origAxiosPost(url, ...rest);
  };
  (axios as any).request = async (config: any) => {
    if (typeof config?.url === 'string' && config.url.includes('/deregister')) {
      deregisterUrlsCalled.push(config.url);
    }
    return origAxiosRequest(config);
  };

  try {
    // ── 1. Direct Registration -> Zero-Access Holding State + Normalized Email ──
    const ownerReg = await httpReq(baseUrl, 'POST', '/api/auth/register', {}, {
      name: 'Rohan Sharma',
      email: '  Rohan.Owner@Example.COM  ',
      password: 'Password!234',
    });
    assert.equal(ownerReg.status, 201, `Owner signup failed: ${JSON.stringify(ownerReg.data)}`);
    assert.equal(ownerReg.data.user.email, 'rohan.owner@example.com');
    assert.equal(ownerReg.data.activeWorkspaces.length, 0);
    const ownerToken = ownerReg.data.accessToken;
    let ownerCookie = extractRefreshCookie(ownerReg.headers);
    assert.ok(ownerCookie, 'Expected HttpOnly refreshToken cookie on /api/auth/register');

    const repReg = await httpReq(baseUrl, 'POST', '/api/auth/register', {}, {
      name: 'Priya Sales Rep',
      email: '  PRIYA.REP@Example.COM ',
      password: 'Password!234',
    });
    assert.equal(repReg.status, 201);
    const repToken = repReg.data.accessToken;
    let repCookie = extractRefreshCookie(repReg.headers);
    assert.ok(repCookie, 'Expected refresh cookie for rep');

    // Uninvited user blocked from tenant-scoped team routes
    const uninvitedBlocked = await httpReq(baseUrl, 'GET', '/api/team/members', {
      Authorization: `Bearer ${repToken}`,
    });
    assert.equal(uninvitedBlocked.status, 403, 'Expected 403 when zero-workspace user accesses tenant routes');

    const uninvitedWorkspaces = await httpReq(baseUrl, 'GET', '/api/auth/workspaces', {
      Authorization: `Bearer ${repToken}`,
    });
    assert.equal(uninvitedWorkspaces.status, 200);
    assert.equal(uninvitedWorkspaces.data.activeWorkspaces.length, 0);

    // ── 2. Journey A: Cashfree SaaS Checkout + Verified Idempotent Webhook ──
    const checkoutRes = await httpReq(
      baseUrl,
      'POST',
      '/api/saas/checkout',
      { Authorization: `Bearer ${ownerToken}` },
      {
        workspaceName: 'Apex Realty Partners',
        vertical: 'broker_os',
        planTier: 'pro',
      }
    );
    assert.equal(checkoutRes.status, 201, `SaaS checkout failed: ${JSON.stringify(checkoutRes.data)}`);
    const orderId = checkoutRes.data.orderId;
    assert.ok(orderId);

    const webhookBody = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: orderId, order_amount: 4999 },
        payment: { cf_payment_id: 'cf_pay_saas_001' },
      },
    });
    const ts = String(Math.floor(Date.now() / 1000));
    const validSig = signCashfreeWebhook(webhookBody, ts, process.env.CASHFREE_WEBHOOK_SECRET!);

    // Reject forged Cashfree webhook signature
    const badWh = await httpReq(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': 'forged_bad_signature',
      },
      webhookBody
    );
    assert.equal(badWh.status, 401, 'Forged Cashfree SaaS webhook must be rejected with 401');

    // Valid webhook provisions Tenant + owner Membership
    const goodWh = await httpReq(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': validSig,
      },
      webhookBody
    );
    assert.equal(goodWh.status, 200, `Cashfree webhook failed: ${JSON.stringify(goodWh.data)}`);
    assert.equal(goodWh.data.provisioned, true);
    assert.equal(goodWh.data.redirectUrl, 'https://squarefeet.tharo.tech/');
    const primaryTenantId = goodWh.data.tenantId;

    // Replay webhook -> idempotent, zero duplicate tenant
    const replayWh = await httpReq(
      baseUrl,
      'POST',
      '/api/saas/webhooks/cashfree',
      {
        'x-webhook-timestamp': ts,
        'x-webhook-signature': validSig,
      },
      webhookBody
    );
    assert.equal(replayWh.status, 200);
    assert.equal(replayWh.data.idempotent, true);
    assert.equal(replayWh.data.tenantId, primaryTenantId);

    const provisionedTenant: any = await Tenant.findById(primaryTenantId).lean();
    assert.equal(provisionedTenant.subscriptionStatus, 'active');
    assert.equal(provisionedTenant.billingStatus, 'active');

    // Switch Owner into new workspace & verify SSO workspace list across 2 workspaces
    const secondTenant: any = await Tenant.create({
      name: 'Glow Studio Salon',
      slug: 'glow-studio-p12',
      vertical: 'salon',
      subscriptionStatus: 'active',
      billingStatus: 'active',
      entitlements: { maxAgentSeats: 5, maxWhatsAppNumbers: 2, hasMultiBranchRouting: true, hasCustomDomainAdapter: true, hasVoiceTranscription: true },
    });
    await Membership.create({
      userId: ownerReg.data.user.id,
      tenantId: secondTenant._id,
      role: 'super_admin',
      branchId: 'main',
      status: 'active',
    });

    const ownerSwitch = await httpReq(
      baseUrl,
      'POST',
      '/api/auth/switch-workspace',
      { Authorization: `Bearer ${ownerToken}` },
      { tenantId: primaryTenantId }
    );
    assert.equal(ownerSwitch.status, 200, `switch-workspace failed: ${JSON.stringify(ownerSwitch.data)}`);
    assert.equal(ownerSwitch.data.workspace.tenantId, primaryTenantId);
    const activeOwnerToken = ownerSwitch.data.accessToken;
    ownerCookie = extractRefreshCookie(ownerSwitch.headers) || ownerCookie;

    const ownerWorkspacesList = await httpReq(baseUrl, 'GET', '/api/auth/workspaces', {
      Authorization: `Bearer ${activeOwnerToken}`,
    });
    assert.equal(ownerWorkspacesList.status, 200);
    assert.equal(ownerWorkspacesList.data.activeWorkspaces.length, 2);

    // Refresh keeps active workspace context
    const ownerRefresh = await httpReq(baseUrl, 'POST', '/api/auth/refresh', {
      Cookie: ownerCookie!,
    });
    assert.equal(ownerRefresh.status, 200);
    assert.ok(ownerRefresh.data.accessToken, 'Expected refreshed accessToken');
    const refreshedMe = await httpReq(baseUrl, 'GET', '/api/auth/me', {
      Authorization: `Bearer ${ownerRefresh.data.accessToken}`,
    });
    assert.equal(refreshedMe.status, 200);
    assert.equal(String(refreshedMe.data.tenantId?._id || refreshedMe.data.tenantId), primaryTenantId);
    ownerCookie = extractRefreshCookie(ownerRefresh.headers) || ownerCookie;

    // ── 3. Smart Matching (Existing Uninvited User) + Re-invite Replacement + Seat Quota ──
    const inviteExisting = await httpReq(
      baseUrl,
      'POST',
      '/api/team/invites',
      {
        Authorization: `Bearer ${activeOwnerToken}`,
        'x-tenant-id': primaryTenantId,
      },
      {
        name: 'Priya Sales Rep',
        email: 'priya.rep@example.com',
        role: 'sales_rep',
      }
    );
    assert.equal(inviteExisting.status, 201, `Create invite failed: ${JSON.stringify(inviteExisting.data)}`);
    assert.equal(inviteExisting.data.smartMatchedExistingUser, true);

    const pendingRes = await httpReq(baseUrl, 'GET', '/api/invites/pending', {
      Authorization: `Bearer ${repToken}`,
    });
    assert.equal(pendingRes.status, 200);
    assert.equal(pendingRes.data.invites.length, 1);
    const pendingInviteId = pendingRes.data.invites[0].id;

    // Accept via Smart Match (Journey B: zero paywall, zero duplicate User)
    const userCountBefore = await User.countDocuments({ email: 'priya.rep@example.com' });
    assert.equal(userCountBefore, 1);
    const acceptSmart = await httpReq(
      baseUrl,
      'POST',
      `/api/invites/${pendingInviteId}/accept-authenticated`,
      { Authorization: `Bearer ${repToken}` }
    );
    assert.equal(acceptSmart.status, 200, `Smart accept failed: ${JSON.stringify(acceptSmart.data)}`);
    assert.equal(acceptSmart.data.workspace.tenantId, primaryTenantId);
    const userCountAfter = await User.countDocuments({ email: 'priya.rep@example.com' });
    assert.equal(userCountAfter, 1, 'Smart Matching must not create a duplicate User record');
    const activeRepToken = acceptSmart.data.accessToken;
    const activeRepCookie = extractRefreshCookie(acceptSmart.headers) || repCookie!;

    // ── 4. Journey B: New Team Member Email Invite Token + Existing User Verification Guard ──
    const inviteNew = await httpReq(
      baseUrl,
      'POST',
      '/api/team/invites',
      {
        Authorization: `Bearer ${activeOwnerToken}`,
        'x-tenant-id': primaryTenantId,
      },
      {
        name: 'Karan Host',
        email: 'karan.host@example.com',
        role: 'event_host',
      }
    );
    assert.equal(inviteNew.status, 201);
    const inviteUrl = new URL(inviteNew.data.inviteUrl);
    const rawInviteToken = inviteUrl.searchParams.get('token')!;
    assert.ok(rawInviteToken);

    const tokenCheck = await httpReq(baseUrl, 'GET', `/api/team/invites/token/${rawInviteToken}`);
    assert.equal(tokenCheck.status, 200);
    assert.equal(tokenCheck.data.valid, true);
    assert.equal(tokenCheck.data.bypassPayment, true);
    assert.equal(tokenCheck.data.existingUser, false);

    const tokenAccept = await httpReq(baseUrl, 'POST', '/api/team/invites/accept', {}, {
      token: rawInviteToken,
      name: 'Karan Host',
      password: 'HostPassword!234',
    });
    assert.equal(tokenAccept.status, 200);
    assert.equal(tokenAccept.data.membership.role, 'event_host');

    // Seat quota check: shrink maxAgentSeats to 3 (Owner + Priya + Karan = 3) -> 4th invite must 403 SEAT_QUOTA_EXCEEDED
    await Tenant.updateOne({ _id: primaryTenantId }, { $set: { 'entitlements.maxAgentSeats': 3 } });
    const quotaFail = await httpReq(
      baseUrl,
      'POST',
      '/api/team/invites',
      {
        Authorization: `Bearer ${activeOwnerToken}`,
        'x-tenant-id': primaryTenantId,
      },
      {
        email: 'fourth.user@example.com',
        role: 'sales_rep',
      }
    );
    assert.equal(quotaFail.status, 403);
    assert.equal(quotaFail.data.code, 'SEAT_QUOTA_EXCEEDED');

    // Existing account password/session check on email token invite (using owner's second workspace)
    const switchSecond = await httpReq(
      baseUrl,
      'POST',
      '/api/auth/switch-workspace',
      { Authorization: `Bearer ${activeOwnerToken}` },
      { tenantId: secondTenant._id.toString() }
    );
    assert.equal(switchSecond.status, 200);
    const secondOwnerToken = switchSecond.data.accessToken;

    const inviteExistingAgain = await httpReq(
      baseUrl,
      'POST',
      '/api/team/invites',
      {
        Authorization: `Bearer ${secondOwnerToken}`,
        'x-tenant-id': secondTenant._id.toString(),
      },
      {
        email: 'priya.rep@example.com',
        role: 'agent',
        branchId: 'main',
      }
    );
    assert.equal(inviteExistingAgain.status, 201, `Second workspace invite failed: ${JSON.stringify(inviteExistingAgain.data)}`);
    const existingTok = new URL(inviteExistingAgain.data.inviteUrl).searchParams.get('token')!;
    const missingPassAttempt = await httpReq(baseUrl, 'POST', '/api/team/invites/accept', {}, {
      token: existingTok,
    });
    assert.equal(missingPassAttempt.status, 401);
    assert.equal(missingPassAttempt.data.code, 'EXISTING_ACCOUNT_VERIFICATION_REQUIRED');

    // Switch back to primaryTenantId so revoke call uses active primary workspace session
    const switchBack = await httpReq(
      baseUrl,
      'POST',
      '/api/auth/switch-workspace',
      { Authorization: `Bearer ${secondOwnerToken}` },
      { tenantId: primaryTenantId }
    );
    assert.equal(switchBack.status, 200);
    const revokeOwnerToken = switchBack.data.accessToken;

    // ── 5. Immediate Rep Offboarding: SSE Termination + Session Revoke + History Preserved + ZERO /deregister ──
    // Assign Coex WhatsAppChannel + historical customer/messages to Priya Rep
    await Tenant.updateOne(
      { _id: primaryTenantId },
      {
        $push: {
          channels: {
            channelId: 'ch_rep_coex',
            label: 'Priya Coex Line',
            phoneNumberId: 'PNID_REP_COEX_1',
            wabaId: 'WABA_REP_COEX_1',
            displayPhoneNumber: '+919820001122',
            connectionMode: 'coexistence',
            accessToken: 'encrypted_token_stub',
            assignedAgentId: repReg.data.user.id,
          },
        },
      }
    );

    const repCustomer: any = await Customer.create({
      tenantId: primaryTenantId,
      phone: '+919900112233',
      name: 'Arjun Buyer',
      assignedChannelId: 'ch_rep_coex',
      assignedAgentId: repReg.data.user.id,
    });
    await Message.create({
      tenantId: primaryTenantId,
      customerId: repCustomer._id,
      phoneNumberId: 'PNID_REP_COEX_1',
      direction: 'inbound',
      senderType: 'customer',
      messageType: 'text',
      content: 'Interested in 3BHK booking',
      whatsappMessageId: 'wamid.p12.preserve.001',
    });

    // Open a live SSE stream for Priya Rep using opaque ticket
    const ticketRes = await httpReq(baseUrl, 'POST', '/api/events/ticket', {
      Authorization: `Bearer ${activeRepToken}`,
      'x-tenant-id': primaryTenantId,
    });
    assert.equal(ticketRes.status, 200, `SSE ticket failed: ${JSON.stringify(ticketRes.data)}`);
    const sseTicket = ticketRes.data.ticket;

    const sseAbort = new AbortController();
    const sseRes = await fetch(`${baseUrl}/api/events/stream?ticket=${encodeURIComponent(sseTicket)}`, {
      signal: sseAbort.signal,
    });
    assert.equal(sseRes.status, 200);
    const reader = sseRes.body!.getReader();
    // Wait until initial connected frame arrives
    const firstChunk = await reader.read();
    assert.ok(!firstChunk.done, 'SSE stream should emit initial frame');

    // Now Owner revokes Priya Rep!
    const revokeRes = await httpReq(
      baseUrl,
      'POST',
      `/api/team/members/${repReg.data.user.id}/revoke`,
      {
        Authorization: `Bearer ${revokeOwnerToken}`,
        'x-tenant-id': primaryTenantId,
      },
      {}
    );
    assert.equal(revokeRes.status, 200, `Rep revoke failed: ${JSON.stringify(revokeRes.data)}`);
    assert.ok(revokeRes.data.coexDisconnectInstructions, 'Expected Coex disconnect instructions');
    assert.ok(revokeRes.data.closedStreams >= 1, 'Expected active SSE stream to terminate immediately');

    // Verify SSE reader reaches done after revoke
    const drainPromise = (async () => {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) return true;
      }
    })();
    const sseClosedCleanly = await Promise.race([
      drainPromise,
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
    ]);
    sseAbort.abort();
    assert.equal(sseClosedCleanly, true, 'SSE stream must close promptly when rep membership is revoked');

    // Old JWT is rejected immediately (401 SESSION_REVOKED or 401/403)
    const revokedAuthCheck = await httpReq(baseUrl, 'GET', '/api/auth/me', {
      Authorization: `Bearer ${activeRepToken}`,
    });
    assert.ok(revokedAuthCheck.status === 401 || revokedAuthCheck.status === 403);

    // Refresh cookie for revoked membership returns 403 MEMBERSHIP_REVOKED (or 401/403)
    const revokedRefresh = await httpReq(baseUrl, 'POST', '/api/auth/refresh', {
      Cookie: activeRepCookie,
    });
    assert.ok(revokedRefresh.status === 401 || revokedRefresh.status === 403);

    // Chat logs & customer records preserved
    const preservedMsgCount = await Message.countDocuments({ tenantId: primaryTenantId, customerId: repCustomer._id });
    assert.equal(preservedMsgCount, 1, 'Historical chat logs must remain intact after rep offboarding');

    // Coex channel unbound cleanly and NEVER called Meta /deregister
    const refreshedTenant: any = await Tenant.findById(primaryTenantId).lean();
    const repCh = (refreshedTenant.channels || []).find((c: any) => c.channelId === 'ch_rep_coex');
    assert.equal(repCh.assignedAgentId ?? null, null, 'Coex channel should be unassigned');
    assert.equal(deregisterUrlsCalled.length, 0, 'Must NEVER call Meta /deregister on Coex channel offboarding');

    console.log('✅ All P1.2 Multi-Workspace SSO, Checkout, Smart Match & Offboarding tests passed!');
  } finally {
    (axios as any).post = origAxiosPost;
    (axios as any).request = origAxiosRequest;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('❌ P1.2 test failed:', err);
    process.exit(1);
  });
