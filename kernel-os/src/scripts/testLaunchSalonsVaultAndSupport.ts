import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'launch-salon-test-access-32bytes!';
process.env.JWT_REFRESH_SECRET = 'launch-salon-test-refresh-32byte!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'launch-salon-test-connector-32b!';
process.env.HQ_JWT_SECRET = 'launch-salon-test-hq-jwt-32bytes!';
process.env.HQ_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';
process.env.HQ_REQUIRE_TOTP = 'true';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import { seedLaunchSalonWorkspaces } from './seedLaunchSalons';
import { signHqToken } from '../core/hq/hqAuthMiddleware';
import HqSession from '../core/hq/HqSession';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import { verifyPhonePeWebhookSignature } from '../connectors/payments/phonepeConnector';
import { computePayuRequestHash, verifyPayuWebhookHash } from '../connectors/payments/payuConnector';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  opts: { headers?: Record<string, string>; body?: any } = {}
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.headers || {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function run() {
  console.log('🧪 Starting Launch Salons, Payment Vault Lock & Support Ticket Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as any;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Seed Launch Salons idempotently (run twice to verify zero duplicates)
    console.log('  1. Testing Launch Salons seeder (Central Salon Thane 3 branches + Santosh Salon 1 branch)...');
    process.env.SEED_LAUNCH_PASSWORD = 'LaunchTestPassword@2026!';
    await seedLaunchSalonWorkspaces({ silent: true });
    const seededSecond = await seedLaunchSalonWorkspaces({ silent: true });
    assert.equal(seededSecond.length, 2);

    // Login as Himank L (Central Salon Thane - Enterprise, 3 branches, Large dataset)
    const himankLogin = await httpJson(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'himanklalani@gmail.com', password: 'LaunchTestPassword@2026!' },
    });
    assert.equal(himankLogin.status, 200);
    assert.equal(himankLogin.data.user.role, 'TENANT_ADMIN');
    assert.equal(himankLogin.data.user.name, 'Himank L');
    const himankHeaders = {
      Authorization: `Bearer ${himankLogin.data.accessToken}`,
      'x-tenant-id': himankLogin.data.user.tenantId,
    };

    const centralBranches = await httpJson(baseUrl, 'GET', '/api/salon/branches', {
      headers: himankHeaders,
    });
    assert.equal(centralBranches.status, 200);
    assert.equal(centralBranches.data.branches.length, 3);
    assert.deepEqual(
      centralBranches.data.branches.map((b: any) => b.branchName),
      ['Maitri Garden (Flagship)', 'Hansnagar Branch', 'Charai Branch']
    );

    // Login as Ronak R (Santosh Salon - 1 branch Naupada, small-to-medium dataset)
    const ronakLogin = await httpJson(baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'rathodronak006@gmail.com', password: 'LaunchTestPassword@2026!' },
    });
    assert.equal(ronakLogin.status, 200);
    assert.equal(ronakLogin.data.user.role, 'TENANT_ADMIN');
    assert.equal(ronakLogin.data.user.name, 'Ronak R');
    const ronakHeaders = {
      Authorization: `Bearer ${ronakLogin.data.accessToken}`,
      'x-tenant-id': ronakLogin.data.user.tenantId,
    };

    const santoshBranches = await httpJson(baseUrl, 'GET', '/api/salon/branches', {
      headers: ronakHeaders,
    });
    assert.equal(santoshBranches.status, 200);
    assert.equal(santoshBranches.data.branches.length, 1);
    assert.equal(santoshBranches.data.branches[0].branchName, 'Naupada Branch');

    // Verify Central Salon Thane starts with large dataset across sections & secondary branches
    const [svcListRes, hansnagarSvcRes, ronakSvcRes, giftCardRes] = await Promise.all([
      httpJson(baseUrl, 'GET', '/api/salon/services', { headers: himankHeaders }),
      httpJson(baseUrl, 'GET', '/api/salon/services', {
        headers: { ...himankHeaders, 'x-branch-id': 'branch_hansnagar' },
      }),
      httpJson(baseUrl, 'GET', '/api/salon/services', { headers: ronakHeaders }),
      httpJson(baseUrl, 'GET', '/api/salon/gift-cards', { headers: himankHeaders }),
    ]);
    assert.equal(svcListRes.status, 200);
    assert.ok(
      Array.isArray(svcListRes.data.services) && svcListRes.data.services.length >= 100,
      'Central Salon Thane flagship must have large (100+) dataset'
    );
    assert.equal(hansnagarSvcRes.status, 200);
    assert.ok(
      Array.isArray(hansnagarSvcRes.data.services) && hansnagarSvcRes.data.services.length >= 10,
      'Hansnagar Branch must also be populated'
    );
    assert.equal(ronakSvcRes.status, 200);
    assert.ok(
      Array.isArray(ronakSvcRes.data.services) &&
        ronakSvcRes.data.services.length > 0 &&
        ronakSvcRes.data.services.length <= 15,
      'Santosh Salon must start with small-to-medium dataset'
    );
    assert.equal(giftCardRes.status, 200);
    assert.ok(
      Array.isArray(giftCardRes.data.giftCards) && giftCardRes.data.giftCards.length > 0,
      'Salon Gift Cards must be seeded for every workspace'
    );

    // 1B. Multi-branch WhatsApp channels + strict per-branch inbox segmentation for Super Admin
    const [channelsRes, maitriChatsRes, hansChatsRes, charaiChatsRes] = await Promise.all([
      httpJson(baseUrl, 'GET', '/api/channels', { headers: himankHeaders }),
      httpJson(
        baseUrl,
        'GET',
        `/api/customers?tenantId=${himankLogin.data.user.tenantId}&channelPhoneNumberId=cst_phone_maitri_01`,
        { headers: himankHeaders }
      ),
      httpJson(
        baseUrl,
        'GET',
        `/api/customers?tenantId=${himankLogin.data.user.tenantId}&channelPhoneNumberId=cst_phone_hansnagar_02`,
        { headers: himankHeaders }
      ),
      httpJson(
        baseUrl,
        'GET',
        `/api/customers?tenantId=${himankLogin.data.user.tenantId}&channelPhoneNumberId=cst_phone_charai_03`,
        { headers: himankHeaders }
      ),
    ]);
    assert.equal(channelsRes.status, 200);
    assert.equal(channelsRes.data.multiNumberEnabled, true);
    assert.deepEqual(
      channelsRes.data.channels.map((c: any) => c.label),
      ['Maitri Garden', 'Hansnagar', 'Charai']
    );
    assert.equal(maitriChatsRes.status, 200);
    assert.equal(hansChatsRes.status, 200);
    assert.equal(charaiChatsRes.status, 200);
    assert.ok(maitriChatsRes.data.customers.length > 0, 'Maitri Garden branch chats must exist');
    assert.ok(hansChatsRes.data.customers.length >= 8, 'Hansnagar branch chats must exist');
    assert.ok(charaiChatsRes.data.customers.length >= 8, 'Charai branch chats must exist');
    assert.ok(
      hansChatsRes.data.customers.every((c: any) => c.lastChannelPhoneNumberId === 'cst_phone_hansnagar_02'),
      'Hansnagar WhatsApp feed must not mix chats from other branches'
    );
    assert.ok(
      charaiChatsRes.data.customers.every((c: any) => c.lastChannelPhoneNumberId === 'cst_phone_charai_03'),
      'Charai WhatsApp feed must not mix chats from other branches'
    );

    const reseedLargeRes = await httpJson(baseUrl, 'POST', '/api/salon/seed-mock?reset=true&size=large', {
      headers: himankHeaders,
      body: { confirmSeed: true, size: 'large' },
    });
    assert.equal(reseedLargeRes.status, 201);
    const branchesAfterReseed = await httpJson(baseUrl, 'GET', '/api/salon/branches', { headers: himankHeaders });
    assert.equal(branchesAfterReseed.data.branches.length, 3, 'Custom Thane branches must be preserved');
    assert.deepEqual(
      branchesAfterReseed.data.branches.map((b: any) => b.branchName),
      ['Maitri Garden (Flagship)', 'Hansnagar Branch', 'Charai Branch']
    );

    // 2. Bank Details + Credential Vault Lock / Unlock
    console.log('  2. Testing Banking Details encryption & Credential Vault Lock/Unlock...');
    const saveBank = await httpJson(baseUrl, 'PUT', '/api/payments/gateways/config', {
      headers: himankHeaders,
      body: {
        gateway: 'bankDetails',
        config: {
          enabled: true,
          accountHolderName: 'Central Salon Thane Pvt Ltd',
          bankName: 'HDFC Bank',
          accountNumber: '50200012349876',
          ifscCode: 'HDFC0000123',
          accountType: 'current',
          branchName: 'Pokhran Road 2 Thane',
        },
      },
    });
    assert.equal(saveBank.status, 200);

    const getCfg1 = await httpJson(baseUrl, 'GET', '/api/payments/gateways/config', {
      headers: himankHeaders,
    });
    assert.equal(getCfg1.status, 200);
    assert.equal(getCfg1.data.bankDetails.accountNumberLast4, '9876');
    assert.equal(getCfg1.data.bankDetails.accountNumberMasked, '•••• 9876');
    assert.equal(getCfg1.data.bankDetails.ifscCode, 'HDFC0000123');
    assert.equal(getCfg1.data.vaultLock.isEffectivelyLocked, false);

    // Raw DB check: accountNumberEnc must be encrypted, not plaintext
    const rawTenant: any = await Tenant.findById(himankLogin.data.user.tenantId).lean();
    assert.ok(rawTenant.paymentGateways.bankDetails.accountNumberEnc);
    assert.ok(!rawTenant.paymentGateways.bankDetails.accountNumberEnc.includes('50200012349876'));

    // Lock vault
    const lockRes = await httpJson(baseUrl, 'POST', '/api/payments/gateways/vault/lock', {
      headers: himankHeaders,
    });
    assert.equal(lockRes.status, 200);
    assert.equal(lockRes.data.vaultLock.isEffectivelyLocked, true);

    // Modifying Razorpay or Bank Details while locked must return 423 VAULT_LOCKED
    const blockedPut = await httpJson(baseUrl, 'PUT', '/api/payments/gateways/config', {
      headers: himankHeaders,
      body: {
        gateway: 'razorpay',
        config: { enabled: true, keyId: 'rzp_live_blocked', keySecret: 'sec_123' },
      },
    });
    assert.equal(blockedPut.status, 423);
    assert.equal(blockedPut.data.code, 'VAULT_LOCKED');

    // Unlock without password must fail with 403 VAULT_REAUTH_REQUIRED
    const badUnlock = await httpJson(baseUrl, 'POST', '/api/payments/gateways/vault/unlock', {
      headers: himankHeaders,
      body: { currentPassword: 'WrongPassword!' },
    });
    assert.equal(badUnlock.status, 403);
    assert.equal(badUnlock.data.code, 'VAULT_REAUTH_REQUIRED');

    // Unlock with valid password succeeds
    const goodUnlock = await httpJson(baseUrl, 'POST', '/api/payments/gateways/vault/unlock', {
      headers: himankHeaders,
      body: { currentPassword: 'LaunchTestPassword@2026!' },
    });
    assert.equal(goodUnlock.status, 200);
    assert.equal(goodUnlock.data.vaultLock.isEffectivelyLocked, false);

    // Now Razorpay, PhonePe PG & PayU India save cleanly while unlocked
    const allowedRzpPut = await httpJson(baseUrl, 'PUT', '/api/payments/gateways/config', {
      headers: himankHeaders,
      body: {
        gateway: 'razorpay',
        config: { enabled: true, keyId: 'rzp_live_central123', keySecret: 'rzp_sec_123' },
      },
    });
    assert.equal(allowedRzpPut.status, 200);

    const ppPut = await httpJson(baseUrl, 'PUT', '/api/payments/gateways/config', {
      headers: himankHeaders,
      body: {
        gateway: 'phonepe',
        config: { enabled: true, environment: 'sandbox', merchantId: 'PGTESTPAYUAT', saltKey: 'pp-secret-salt-key', saltIndex: '1' },
      },
    });
    assert.equal(ppPut.status, 200);

    const payuPut = await httpJson(baseUrl, 'PUT', '/api/payments/gateways/config', {
      headers: himankHeaders,
      body: {
        gateway: 'payu',
        config: { enabled: true, environment: 'sandbox', merchantKey: 'gtKFFx', merchantSalt: 'eCwWELxi' },
      },
    });
    assert.equal(payuPut.status, 200);

    const getCfg2 = await httpJson(baseUrl, 'GET', '/api/payments/gateways/config', { headers: himankHeaders });
    assert.equal(getCfg2.status, 200);
    assert.equal(getCfg2.data.gateways.phonepe.configured, true);
    assert.equal(getCfg2.data.gateways.phonepe.hasSaltKey, true);
    assert.equal(getCfg2.data.gateways.payu.configured, true);
    assert.equal(getCfg2.data.gateways.payu.hasMerchantSalt, true);

    // PhonePe X-VERIFY & PayU SHA-512 signature checks
    const ppSampleB64 = Buffer.from(JSON.stringify({ success: true, code: 'PAYMENT_SUCCESS' })).toString('base64');
    const crypto = await import('node:crypto');
    const expectedXVerify = `${crypto.createHash('sha256').update(`${ppSampleB64}pp-secret-salt-key`).digest('hex')}###1`;
    assert.equal(verifyPhonePeWebhookSignature(expectedXVerify, ppSampleB64, 'pp-secret-salt-key', '1'), true);
    assert.equal(verifyPhonePeWebhookSignature('badhash###1', ppSampleB64, 'pp-secret-salt-key', '1'), false);

    const payuReqHash = computePayuRequestHash({
      key: 'gtKFFx',
      txnid: 'TXN1001',
      amount: '1500.00',
      productinfo: 'Hair Spa',
      firstname: 'Tara',
      email: 'tara@example.in',
      salt: 'eCwWELxi',
    });
    assert.equal(payuReqHash.length, 128);
    const revSeq = ['eCwWELxi', 'success', '', '', '', '', '', '', '', '', '', '', 'tara@example.in', 'Tara', 'Hair Spa', '1500.00', 'TXN1001', 'gtKFFx'].join('|');
    const validRevHash = crypto.createHash('sha512').update(revSeq).digest('hex');
    assert.equal(verifyPayuWebhookHash({ key: 'gtKFFx', txnid: 'TXN1001', amount: '1500.00', productinfo: 'Hair Spa', firstname: 'Tara', email: 'tara@example.in', status: 'success', hash: validRevHash }, 'eCwWELxi'), true);
    assert.equal(verifyPayuWebhookHash({ key: 'gtKFFx', txnid: 'TXN1001', amount: '1500.00', productinfo: 'Hair Spa', firstname: 'Tara', email: 'tara@example.in', status: 'success', hash: 'tampered' }, 'eCwWELxi'), false);

    // 3. Contact Support & HQ Ticket Inbox Two-Way Messaging
    console.log('  3. Testing Workspace Contact Support <-> HQ Main System Tickets...');
    const createTicketRes = await httpJson(baseUrl, 'POST', '/api/support/tickets', {
      headers: ronakHeaders,
      body: {
        category: 'payments_banking',
        priority: 'high',
        affectedPage: 'settings_payments',
        affectedPageLabel: 'Settings: Cashfree, Razorpay & Banking',
        subject: 'Help enabling Cashfree live webhook for Naupada',
        message: 'We have created our Razorpay account and want guidance verifying webhook secret.',
        branchId: 'main',
        branchName: 'Naupada Branch',
      },
    });
    assert.equal(createTicketRes.status, 201);
    const ticketId = createTicketRes.data.ticket._id;
    assert.ok(createTicketRes.data.ticket.ticketNumber.startsWith('TKT-'));
    assert.equal(createTicketRes.data.ticket.affectedPageLabel, 'Settings: Cashfree, Razorpay & Banking');

    // Authenticate HQ Owner Session
    const himankUser: any = await User.findOne({ email: 'himanklalani@gmail.com' }).lean();
    const hqSid = 'hq-test-sid-launch-1';
    await HqSession.create({
      sid: hqSid,
      ownerUserId: himankUser._id,
      ownerEmail: himankUser.email,
      ipAddress: '127.0.0.1',
      userAgent: 'TestRunner/1.0',
      expiresAt: new Date(Date.now() + 2 * 3600 * 1000),
    });
    const hqJwt = signHqToken({
      sid: hqSid,
      userId: himankUser._id.toString(),
      email: himankUser.email,
      name: himankUser.name,
      role: 'PLATFORM_OWNER',
      totpVerified: true,
    });
    const hqHeaders = { Authorization: `Bearer ${hqJwt}` };

    const hqList = await httpJson(baseUrl, 'GET', '/api/hq/tickets', { headers: hqHeaders });
    assert.equal(hqList.status, 200);
    assert.equal(hqList.data.tickets.length, 1);
    assert.equal(hqList.data.unreadCount, 1);

    // HQ replies back
    const hqReply = await httpJson(baseUrl, 'POST', `/api/hq/tickets/${ticketId}/reply`, {
      headers: hqHeaders,
      body: {
        message: 'Hi Ronak, paste your Key ID & Secret in Settings -> POS Rules, Payments & GST and lock the vault once saved.',
        status: 'waiting_for_customer',
      },
    });
    assert.equal(hqReply.status, 200);
    assert.equal(hqReply.data.ticket.messages.length, 2);
    assert.equal(hqReply.data.ticket.unreadByCustomer, true);

    // Customer workspace fetches tickets and sees HQ reply
    const custTickets = await httpJson(baseUrl, 'GET', '/api/support/tickets', {
      headers: ronakHeaders,
    });
    assert.equal(custTickets.status, 200);
    assert.equal(custTickets.data.unreadCount, 1);
    assert.equal(custTickets.data.tickets[0].messages[1].senderType, 'hq_team');

    console.log('✅ All Launch Salons, Payment Vault Lock & Support Ticket Tests PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Launch Salons & Support Suite Failed:', err);
  process.exit(1);
});
