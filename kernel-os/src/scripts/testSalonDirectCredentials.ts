import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'cred-test-jwt-access-secret-32chars!!';
process.env.JWT_REFRESH_SECRET = 'cred-test-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'cred-test-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'cred-test-connector-key-32chars!!!';
process.env.HQ_JWT_SECRET = 'cred-test-hq-jwt-secret-64chars-distinct!!';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import Invite from '../core/auth/Invite';
import SalonStaff from '../models/salon/SalonStaff';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { buildEntitlementsForPlanTier } from '../core/billing/planCatalog';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  url: string,
  method = 'GET',
  body?: unknown,
  token?: string
) {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('Testing Phase 1: Salon Direct Credentials & Tiered Per-Branch Caps...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Tenant.syncIndexes(),
    User.syncIndexes(),
    Membership.syncIndexes(),
    Invite.syncIndexes(),
  ]);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    const proSpec = buildEntitlementsForPlanTier('pro');
    const salonTenant = await Tenant.create({
      name: 'Central Salon Test',
      slug: 'central-salon-cred-test',
      vertical: 'salon',
      active: true,
      planTier: 'pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      entitlements: proSpec.entitlements,
    });

    const ownerUser = await User.create({
      name: 'Salon Owner',
      email: 'owner@centralsalon.test',
      passwordHash: await hashPassword('OwnerPass!2026'),
      tenantId: salonTenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });

    await Membership.create({
      userId: ownerUser._id,
      tenantId: salonTenant._id,
      role: 'owner',
      branchId: 'main',
      status: 'active',
    });

    const ownerToken = signAccessToken({
      userId: String(ownerUser._id),
      tenantId: String(salonTenant._id),
      role: 'TENANT_ADMIN',
      email: ownerUser.email,
    });

    // 1. Verify Pro plan reports 2 logins/branch
    const q1 = await httpJson(`${baseUrl}/api/team/branch-login-quota`, 'GET', undefined, ownerToken);
    assert.equal(q1.status, 200);
    assert.equal(q1.data.maxBranchLoginsPerBranch, 2);

    // 2. Non-owner without specific branch is rejected (400 BRANCH_REQUIRED)
    const noBranch = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Unassigned Manager',
        email: 'unassigned@centralsalon.test',
        password: 'BranchPass!2026',
        role: 'manager',
        branchId: 'all',
      },
      ownerToken
    );
    assert.equal(noBranch.status, 400);
    assert.equal(noBranch.data.code, 'BRANCH_REQUIRED');

    // 3. Create Branch Manager #1 on branch_hansnagar -> 201 + live login works + SalonStaff linked
    const mgr1 = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Hansnagar Manager',
        email: 'mgr1@centralsalon.test',
        phone: '+919820001111',
        password: 'Mgr1Pass!2026',
        role: 'manager',
        roleName: 'Branch Manager',
        branchId: 'branch_hansnagar',
      },
      ownerToken
    );
    assert.equal(mgr1.status, 201);
    assert.equal(mgr1.data.existingAccountLinked, false);
    assert.equal(mgr1.data.user.branchId, 'branch_hansnagar');
    assert.equal(mgr1.data.user.legacyRole, 'MANAGER');

    const linkedStaff: any = await SalonStaff.findOne({
      tenantId: String(salonTenant._id),
      email: 'mgr1@centralsalon.test',
    }).lean();
    assert.ok(linkedStaff, 'SalonStaff record must be created/linked');
    assert.equal(String(linkedStaff.userId), String(mgr1.data.user.id));
    assert.equal(linkedStaff.branchId, 'branch_hansnagar');

    // Verify immediate login works with created credentials
    const mgr1Login = await httpJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: 'mgr1@centralsalon.test',
      password: 'Mgr1Pass!2026',
    });
    assert.equal(mgr1Login.status, 200);
    assert.ok(mgr1Login.data.accessToken);
    assert.equal(mgr1Login.data.user.role, 'MANAGER');

    // 4. Create 2nd optional login on branch_hansnagar -> 201 (2/2 used)
    const desk2 = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Hansnagar Front Desk',
        email: 'desk2@centralsalon.test',
        password: 'Desk2Pass!2026',
        role: 'agent',
        roleName: 'Front Desk',
        branchId: 'branch_hansnagar',
      },
      ownerToken
    );
    assert.equal(desk2.status, 201);

    // 5. 3rd login on branch_hansnagar (Pro plan cap = 2) -> 403 BRANCH_LOGIN_LIMIT_REACHED
    const thirdCred = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Extra Staff 3',
        email: 'extra3@centralsalon.test',
        password: 'Extra3Pass!2026',
        role: 'agent',
        branchId: 'branch_hansnagar',
      },
      ownerToken
    );
    assert.equal(thirdCred.status, 403);
    assert.equal(thirdCred.data.code, 'BRANCH_LOGIN_LIMIT_REACHED');

    // Invite route also enforces the exact same per-branch cap
    const thirdInvite = await httpJson(
      `${baseUrl}/api/team/invites`,
      'POST',
      {
        name: 'Extra Invite 3',
        email: 'extra3inv@centralsalon.test',
        role: 'agent',
        branchId: 'branch_hansnagar',
      },
      ownerToken
    );
    assert.equal(thirdInvite.status, 403);
    assert.equal(thirdInvite.data.code, 'BRANCH_LOGIN_LIMIT_REACHED');

    // 6. Another branch (main) still has its own independent 2-seat allowance
    const mainMgr = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Main Branch Manager',
        email: 'mainmgr@centralsalon.test',
        password: 'MainMgr!2026',
        role: 'manager',
        branchId: 'main',
      },
      ownerToken
    );
    assert.equal(mainMgr.status, 201);

    // 7. Upgrade to Ultra (₹9,999 / 10k tier) -> cap becomes 3/branch!
    const ultraSpec = buildEntitlementsForPlanTier('ultra');
    await Tenant.updateOne(
      { _id: salonTenant._id },
      { $set: { planTier: 'ultra', entitlements: ultraSpec.entitlements } }
    );

    const qUltra = await httpJson(`${baseUrl}/api/team/branch-login-quota`, 'GET', undefined, ownerToken);
    assert.equal(qUltra.status, 200);
    assert.equal(qUltra.data.maxBranchLoginsPerBranch, 3);
    assert.equal(qUltra.data.byBranch.branch_hansnagar.used, 2);

    // 3rd login on branch_hansnagar now succeeds!
    const thirdUltra = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Hansnagar Co-Manager 3',
        email: 'extra3@centralsalon.test',
        password: 'Extra3Pass!2026',
        role: 'manager',
        branchId: 'branch_hansnagar',
      },
      ownerToken
    );
    assert.equal(thirdUltra.status, 201);

    // 4th login on branch_hansnagar is blocked (3/3 used on Ultra)
    const fourthUltra = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Hansnagar Extra 4',
        email: 'extra4@centralsalon.test',
        password: 'Extra4Pass!2026',
        role: 'agent',
        branchId: 'branch_hansnagar',
      },
      ownerToken
    );
    assert.equal(fourthUltra.status, 403);
    assert.equal(fourthUltra.data.code, 'BRANCH_LOGIN_LIMIT_REACHED');

    // 8. Multi-workspace safety: existing user on another tenant NEVER has password overwritten
    const otherTenant = await Tenant.create({
      name: 'Other Salon',
      slug: 'other-salon-cred-test',
      vertical: 'salon',
      active: true,
      planTier: 'basic',
      billingStatus: 'active',
    });
    const existingExternalUser = await User.create({
      name: 'Shared Consultant',
      email: 'shared@external.test',
      passwordHash: await hashPassword('OriginalSecret!99'),
      tenantId: otherTenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await Membership.create({
      userId: existingExternalUser._id,
      tenantId: otherTenant._id,
      role: 'owner',
      branchId: 'main',
      status: 'active',
    });

    const linkRes = await httpJson(
      `${baseUrl}/api/team/credentials`,
      'POST',
      {
        name: 'Shared Consultant',
        email: 'shared@external.test',
        password: 'AttemptedOverwrite!11',
        role: 'manager',
        branchId: 'main',
      },
      ownerToken
    );
    assert.equal(linkRes.status, 201);
    assert.equal(linkRes.data.existingAccountLinked, true);

    // Original password still works, attempted overwrite fails
    const loginOrig = await httpJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: 'shared@external.test',
      password: 'OriginalSecret!99',
    });
    assert.equal(loginOrig.status, 200);
    const loginOverwrite = await httpJson(`${baseUrl}/api/auth/login`, 'POST', {
      email: 'shared@external.test',
      password: 'AttemptedOverwrite!11',
    });
    assert.equal(loginOverwrite.status, 401);

    console.log('✅ All Phase 1 Salon Direct Credentials & Tiered Per-Branch Cap tests PASSED!');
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
