import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p11-test-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p11-test-jwt-refresh-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p11-test-connector-key-32chars!!';

import Tenant, {
  isCoexConnectionMode,
  normalizeConnectionMode,
  toLegacyConnectionMode,
} from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership, {
  backfillExistingUsersMemberships,
  upsertMembershipWithSafeUserSync,
} from '../core/auth/Membership';
import Invite, { createOrReplacePendingInvite, hashInviteToken } from '../core/auth/Invite';
import { resolveVerticalAppUrl, normalizeVerticalKey } from '../core/tenant/verticalConfig';
import { getAdapterForVertical } from '../adapters';
import { signAccessToken } from '../core/auth/authService';
import { requireAuth } from '../core/auth/authMiddleware';

async function run() {
  console.log('🧪 Starting P1.1 Normalized Membership, Invite, Tenant & Safeguards Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([Tenant.syncIndexes(), Membership.syncIndexes(), Invite.syncIndexes()]);

  try {
    // ── 1. Brand-Agnostic Verticals + connectionMode Compatibility + billingStatus/subscriptionStatus Sync ──
    const salonTenant: any = await Tenant.create({
      name: 'Aura Salon',
      slug: 'aura-salon-p11',
      vertical: 'salon',
      subscriptionStatus: 'trialing',
      subscriptionProvider: 'cashfree',
      metaBusinessPortfolioId: 'BM_PORTFOLIO_1',
      channels: [
        {
          channelId: 'c_cloud_legacy',
          label: 'Legacy Cloud',
          wabaId: 'W1',
          phoneNumberId: 'P1',
          displayPhoneNumber: '+919800000001',
          accessToken: 'tok1',
          connectionMode: 'cloud_api',
        },
        {
          channelId: 'c_coex_legacy',
          label: 'Legacy Coex',
          wabaId: 'W2',
          phoneNumberId: 'P2',
          displayPhoneNumber: '+919800000002',
          accessToken: 'tok2',
          connectionMode: 'coex',
        },
        {
          channelId: 'c_cloud_norm',
          label: 'Norm Cloud',
          wabaId: 'W3',
          phoneNumberId: 'P3',
          displayPhoneNumber: '+919800000003',
          accessToken: 'tok3',
          connectionMode: 'cloud_api_only',
        },
        {
          channelId: 'c_coex_norm',
          label: 'Norm Coex',
          wabaId: 'W4',
          phoneNumberId: 'P4',
          displayPhoneNumber: '+919800000004',
          accessToken: 'tok4',
          connectionMode: 'coexistence',
        },
      ],
    });
    assert.equal(salonTenant.billingStatus, 'active', 'trialing subscription must sync billingStatus=active');
    assert.equal(isCoexConnectionMode('coex'), true);
    assert.equal(isCoexConnectionMode('coexistence'), true);
    assert.equal(normalizeConnectionMode('coex'), 'coexistence');
    assert.equal(normalizeConnectionMode('cloud_api'), 'cloud_api_only');
    assert.equal(toLegacyConnectionMode('coexistence'), 'coex');
    assert.equal(toLegacyConnectionMode('cloud_api_only'), 'cloud_api');

    const wedTenant: any = await Tenant.create({
      name: 'Royal Weddings',
      slug: 'royal-weddings-p11',
      vertical: 'wedding',
    });
    assert.equal(wedTenant.vertical, 'wedding');
    assert.equal(getAdapterForVertical('wedding').verticalId, 'general');

    const pausedDoc: any = await Tenant.findOneAndUpdate(
      { _id: salonTenant._id },
      { $set: { subscriptionStatus: 'paused' } },
      { new: true }
    ).lean();
    assert.equal(pausedDoc.billingStatus, 'past_due', 'paused subscription must sync billingStatus=past_due');

    await Tenant.updateOne({ _id: salonTenant._id }, { $set: { billingStatus: 'cancelled' } });
    const cancelledDoc: any = await Tenant.findById(salonTenant._id).lean();
    assert.equal(cancelledDoc.subscriptionStatus, 'cancelled', 'billingStatus=cancelled must sync subscriptionStatus');

    await Tenant.updateOne({ _id: salonTenant._id }, { $set: { subscriptionStatus: 'active' } });
    const reactivatedDoc: any = await Tenant.findById(salonTenant._id).lean();
    assert.equal(reactivatedDoc.billingStatus, 'active', 'subscriptionStatus=active must restore billingStatus=active');
    console.log('  1. Enum compatibility, billingStatus<->subscriptionStatus sync & vertical keys passed.');

    // ── 2. Existing User Startup Backfill (tharo-demo & Salon safety) ─────────
    const demoUser = await User.create({
      name: 'Demo Owner',
      email: 'demo.owner@p11.test',
      passwordHash: 'hash',
      tenantId: salonTenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    const inactiveStaff = await User.create({
      name: 'Inactive Staff',
      email: 'inactive.staff@p11.test',
      passwordHash: 'hash',
      tenantId: salonTenant._id,
      role: 'AGENT',
      isActive: false,
    });
    const orphanUser = await User.create({
      name: 'Uninvited User',
      email: 'uninvited@p11.test',
      passwordHash: 'hash',
      tenantId: null,
      role: 'AGENT',
      isActive: true,
    });

    const bf1 = await backfillExistingUsersMemberships({ force: true });
    assert.equal(bf1.scanned, 2);
    assert.equal(bf1.upserted, 2);
    const bf2 = await backfillExistingUsersMemberships({ force: true });
    assert.equal(bf2.upserted, 0, 'Membership backfill must be idempotent on repeat runs');

    const demoMem = await Membership.findOne({ userId: demoUser._id, tenantId: salonTenant._id }).lean();
    const inactiveMem = await Membership.findOne({ userId: inactiveStaff._id, tenantId: salonTenant._id }).lean();
    assert.equal(demoMem?.status, 'active');
    assert.equal(demoMem?.role, 'super_admin');
    assert.equal(inactiveMem?.status, 'revoked');
    assert.equal(await Membership.countDocuments({ userId: orphanUser._id }), 0);
    console.log('  2. Idempotent existing-user Membership backfill passed.');

    // ── 3. Multi-Workspace Safe Dual-Sync, Cross-Tenant Query Exemption & requireAuth JWT Trust ──
    await upsertMembershipWithSafeUserSync({
      userId: demoUser._id,
      tenantId: wedTenant._id,
      role: 'event_host',
    });

    const refreshedDemoUser = await User.findById(demoUser._id).lean();
    assert.equal(
      String(refreshedDemoUser?.tenantId),
      String(salonTenant._id),
      'Adding 2nd Membership must NOT clobber non-null User.tenantId'
    );

    const userMemberships = await Membership.find({ userId: demoUser._id, status: 'active' }).lean();
    assert.equal(userMemberships.length, 2, 'Cross-tenant Membership query by userId must succeed without tenantQueryPlugin block');

    // Duplicate (userId, tenantId) direct insert blocked by unique index
    await assert.rejects(
      () =>
        Membership.create({
          userId: demoUser._id,
          tenantId: wedTenant._id,
          role: 'agent',
        }),
      /E11000|duplicate key/i
    );

    // Explicit force_switch updates primary User.tenantId pointer
    await upsertMembershipWithSafeUserSync({
      userId: demoUser._id,
      tenantId: wedTenant._id,
      role: 'event_host',
      syncUserPointerMode: 'force_switch',
    });
    const switchedUser = await User.findById(demoUser._id).lean();
    assert.equal(String(switchedUser?.tenantId), String(wedTenant._id));

    // requireAuth trusts active tenantId inside JWT even if User.tenantId points elsewhere
    const jwtForSalon = signAccessToken({
      userId: demoUser._id.toString(),
      tenantId: salonTenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: demoUser.email,
    });
    let attachedTenantId = '';
    const mockReq: any = {
      headers: { authorization: `Bearer ${jwtForSalon}` },
      ip: '127.0.0.1',
    };
    const mockRes: any = {
      statusCode: 200,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(body: any) {
        throw new Error(`Unexpected requireAuth failure ${this.statusCode}: ${JSON.stringify(body)}`);
      },
    };
    await requireAuth(mockReq, mockRes, () => {
      attachedTenantId = String(mockReq.user?.tenantId || '');
    });
    assert.equal(attachedTenantId, String(salonTenant._id));
    console.log('  3. Multi-workspace safe dual-sync, exemption from tenantQueryPlugin & requireAuth JWT trust passed.');

    // ── 4. Single Pending Invite Guard, Email Normalization, Smart Match Exemption & TTL Index ──
    const firstInv = await createOrReplacePendingInvite({
      tenantId: salonTenant._id,
      email: '  New.Agent@Tharo.Tech ',
      role: 'sales_rep',
      name: 'New Sales Rep',
      invitedBy: demoUser._id,
    });
    assert.equal(firstInv.invite.email, 'new.agent@tharo.tech');
    assert.equal(firstInv.invite.tokenHash, hashInviteToken(firstInv.rawToken));
    assert.equal(firstInv.replacedCount, 0);

    const secondInv = await createOrReplacePendingInvite({
      tenantId: salonTenant._id,
      email: 'new.agent@tharo.tech',
      role: 'manager',
      invitedBy: demoUser._id,
    });
    assert.equal(secondInv.replacedCount, 1, 'Re-inviting same email must revoke prior pending invite');
    const prevReloaded = await Invite.findById(firstInv.invite._id).lean();
    assert.equal(prevReloaded?.status, 'revoked');

    // Duplicate pending insert for same (tenantId, email) rejected by partial unique index
    await assert.rejects(
      () =>
        Invite.create({
          tenantId: salonTenant._id,
          email: 'new.agent@tharo.tech',
          role: 'agent',
          tokenHash: 'dup_tok_hash',
          status: 'pending',
          expiresAt: new Date(Date.now() + 3600_000),
        }),
      /E11000|duplicate key/i
    );

    // Smart-match cross-tenant lookup by email succeeds without tenantQueryPlugin error
    await createOrReplacePendingInvite({
      tenantId: wedTenant._id,
      email: 'new.agent@tharo.tech',
      role: 'event_host',
    });
    const pendingCrossTenant = await Invite.find({ email: 'new.agent@tharo.tech', status: 'pending' }).lean();
    assert.equal(pendingCrossTenant.length, 2);

    const invIndexes = await Invite.collection.indexes();
    assert.equal(
      invIndexes.some((idx: any) => idx.key?.expiresAt === 1 && typeof idx.expireAfterSeconds === 'number'),
      true,
      'Invite TTL index on expiresAt must exist'
    );
    console.log('  4. Single pending invite partial-unique guard, replace helper, Smart-Match query & TTL verified.');

    // ── 5. Brand-Agnostic Env Subdomain Resolution ─────────────────────────────
    delete process.env.VERTICAL_SUBDOMAIN_MAP;
    delete process.env.APP_BASE_URL;
    assert.equal(normalizeVerticalKey('weds'), 'wedding');
    assert.equal(resolveVerticalAppUrl('broker_os', '/accept-invite?token=abc'), 'https://app.tharo.tech/accept-invite?token=abc');
    process.env.VERTICAL_SUBDOMAIN_MAP = JSON.stringify({ wedding: 'weds.tharo.tech', salon: 'https://salon.tharo.tech' });
    assert.equal(resolveVerticalAppUrl('wedding', '/login'), 'https://weds.tharo.tech/login');
    assert.equal(resolveVerticalAppUrl('salon', '/'), 'https://salon.tharo.tech/');
    assert.equal(resolveVerticalAppUrl('developer_os', '/'), 'https://app.tharo.tech/');
    delete process.env.VERTICAL_SUBDOMAIN_MAP;
    console.log('  5. Env-configurable brand-agnostic vertical subdomain resolution passed.');

    console.log('🎉 ALL P1.1 NORMALIZED SCHEMA & SAFEGUARD TESTS PASSED!');
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ P1.1 test suite failed:', err);
  process.exit(1);
});
