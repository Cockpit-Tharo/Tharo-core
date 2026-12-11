import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p03-test-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p03-test-jwt-refresh-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p03-test-connector-key-32chars!!';

import { app } from '../server';
import Tenant, { invalidateTenantCache } from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import { signAccessToken } from '../core/auth/authService';
import { invalidateAuthStatusCache } from '../core/auth/authMiddleware';
import MetaTemplate from '../core/templates/MetaTemplate';
import {
  ensureMetaTemplateWabaIndexMigration,
  migrateTemplatesBetweenWabas,
} from '../core/templates/templateSyncService';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import Workflow from '../core/automation/Workflow';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import DentalStaff from '../models/dental/DentalStaff';
import SalonStaff from '../models/salon/SalonStaff';
import { invalidateSalonBranchCache } from '../core/salon/salonRouter';

async function httpJson(
  baseUrl: string,
  method: string,
  reqPath: string,
  headers: Record<string, string> = {},
  body?: any
): Promise<{ status: number; data: any; headers: Headers }> {
  const res = await fetch(`${baseUrl}${reqPath}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { status: res.status, data, headers: res.headers };
}

async function run() {
  console.log('🧪 Starting P0.3 WABA Templates, Auth Cache, Salon RBAC & TenantQueryPlugin Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const tenantA: any = await Tenant.create({
      name: 'P03 Aura Salon',
      slug: 'p03-aura-salon',
      vertical: 'salon',
      active: true,
      billingStatus: 'active',
      entitlements: { hasCustomDomainAdapter: true, hasMultiBranchRouting: true },
      channels: [
        {
          channelId: 'ch_waba_a',
          label: 'Front Desk Coex',
          wabaId: 'WABA_P03_A',
          phoneNumberId: 'PNID_P03_A',
          displayPhoneNumber: '+919800001001',
          accessToken: 'mock_token_a',
          webhookVerifyToken: 'v_a',
          connectionMode: 'coexistence',
        },
        {
          channelId: 'ch_waba_b',
          label: 'Bridal Concierge Coex',
          wabaId: 'WABA_P03_B',
          phoneNumberId: 'PNID_P03_B',
          displayPhoneNumber: '+919800001002',
          accessToken: 'mock_token_b',
          webhookVerifyToken: 'v_b',
          connectionMode: 'coexistence',
        },
      ],
    });

    const tenantB: any = await Tenant.create({
      name: 'P03 Other Tenant',
      slug: 'p03-other-tenant',
      vertical: 'salon',
      active: true,
      billingStatus: 'active',
    });

    const adminUser = await User.create({
      name: 'P03 Salon Owner',
      email: 'owner@p03.test',
      passwordHash: 'hash',
      role: 'TENANT_ADMIN',
      tenantId: tenantA._id,
      isActive: true,
    });
    const agentUser = await User.create({
      name: 'P03 Kochi Stylist Agent',
      email: 'kochi.stylist@p03.test',
      passwordHash: 'hash',
      role: 'AGENT',
      tenantId: tenantA._id,
      isActive: true,
    });

    const adminJwt = signAccessToken({
      userId: adminUser._id.toString(),
      tenantId: tenantA._id.toString(),
      role: 'TENANT_ADMIN',
      email: adminUser.email,
    });
    const agentJwt = signAccessToken({
      userId: agentUser._id.toString(),
      tenantId: tenantA._id.toString(),
      role: 'AGENT',
      email: agentUser.email,
    });

    // ── 1. MetaTemplate WABA Legacy Index Drop + Backfill + Multi-WABA Clone ──
    await MetaTemplate.collection.dropIndexes().catch(() => {});
    await MetaTemplate.collection.createIndex({ tenantId: 1, name: 1, language: 1 }, { unique: true });
    await MetaTemplate.collection.insertOne({
      tenantId: tenantA._id,
      metaTemplateId: 'legacy_meta_1',
      name: 'booking_confirmed',
      language: 'en',
      category: 'UTILITY',
      status: 'APPROVED',
      components: [{ type: 'BODY', text: 'Your appointment is confirmed.' }],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const migRes = await ensureMetaTemplateWabaIndexMigration({ force: true });
    assert.equal(migRes.backfilled, 1, 'Legacy MetaTemplate missing wabaId must be backfilled');
    assert.ok(migRes.droppedLegacyIndexes.length >= 1, 'Legacy {tenantId,name,language} index must be dropped');
    assert.equal(migRes.ensuredWabaIndex, true);

    const indexesAfter = await MetaTemplate.collection.indexes();
    assert.equal(
      indexesAfter.some((i: any) => i.unique && Object.keys(i.key || {}).join(',') === 'tenantId,name,language'),
      false,
      'Legacy unique index without wabaId must no longer exist'
    );
    assert.equal(
      indexesAfter.some((i: any) => i.unique && Object.keys(i.key || {}).join(',') === 'tenantId,wabaId,name,language'),
      true,
      'New WABA-scoped unique index must exist'
    );

    // Same (name, language) created on WABA_P03_B must succeed without overwriting WABA_P03_A
    const createWabaB = await httpJson(
      baseUrl,
      'POST',
      `/api/tenants/${tenantA.slug}/templates`,
      { Authorization: `Bearer ${adminJwt}` },
      {
        wabaId: 'WABA_P03_B',
        name: 'booking_confirmed',
        displayName: 'Booking Confirmed WABA B',
        category: 'UTILITY',
        language: 'en',
        bodyText: 'Bridal line confirmation for your slot.',
        submitToMeta: true,
      }
    );
    assert.equal(createWabaB.status, 201, `Expected 201 creating same name on second WABA, got ${createWabaB.status}: ${JSON.stringify(createWabaB.data)}`);

    const tplA = await MetaTemplate.findOne({ tenantId: tenantA._id, wabaId: 'WABA_P03_A', name: 'booking_confirmed' }).lean();
    const tplB = await MetaTemplate.findOne({ tenantId: tenantA._id, wabaId: 'WABA_P03_B', name: 'booking_confirmed' }).lean();
    assert.ok(tplA && tplB, 'Templates for WABA A and WABA B must coexist independently');
    assert.notEqual(String(tplA!._id), String(tplB!._id));

    // Also test migrateTemplatesBetweenWabas to a third WABA without overwriting source
    const cloneRes = await migrateTemplatesBetweenWabas({
      tenant: tenantA,
      sourceWabaId: 'WABA_P03_A',
      targetWabaId: 'WABA_P03_C',
      templateIds: [String(tplA!._id)],
    });
    assert.equal(cloneRes.migratedCount, 1);
    const tplStillA = await MetaTemplate.findOne({ tenantId: tenantA._id, wabaId: 'WABA_P03_A', name: 'booking_confirmed' }).lean();
    const tplClonedC = await MetaTemplate.findOne({ tenantId: tenantA._id, wabaId: 'WABA_P03_C', name: 'booking_confirmed' }).lean();
    assert.ok(tplStillA && tplClonedC, 'Cloning between WABAs must preserve source WABA template');

    const listWabaB = await httpJson(
      baseUrl,
      'GET',
      `/api/tenants/${tenantA.slug}/templates?wabaId=WABA_P03_B`,
      { Authorization: `Bearer ${adminJwt}` }
    );
    assert.equal(listWabaB.status, 200);
    assert.equal(listWabaB.data.templates.every((t: any) => t.wabaId === 'WABA_P03_B'), true);
    console.log('  1. MetaTemplate WABA index drop, backfill, create & clone passed.');

    // ── 2. Lightweight Cached requireAuth (User.isActive / Tenant.active) + Dental Invite Cookie ──
    const beforeDisable = await httpJson(baseUrl, 'GET', `/api/tenants/${tenantA.slug}/templates`, {
      Authorization: `Bearer ${adminJwt}`,
    });
    assert.equal(beforeDisable.status, 200);

    await User.updateOne({ _id: adminUser._id }, { $set: { isActive: false } });
    invalidateAuthStatusCache({ userId: adminUser._id.toString() });
    const afterUserDisable = await httpJson(baseUrl, 'GET', `/api/tenants/${tenantA.slug}/templates`, {
      Authorization: `Bearer ${adminJwt}`,
    });
    assert.equal(afterUserDisable.status, 401);
    assert.equal(afterUserDisable.data.code, 'USER_INACTIVE');

    await User.updateOne({ _id: adminUser._id }, { $set: { isActive: true } });
    invalidateAuthStatusCache({ userId: adminUser._id.toString() });

    await Tenant.updateOne({ _id: tenantA._id }, { $set: { active: false } });
    await invalidateTenantCache(tenantA);
    const afterTenantDisable = await httpJson(baseUrl, 'GET', `/api/tenants/${tenantA.slug}/templates`, {
      Authorization: `Bearer ${adminJwt}`,
    });
    assert.equal(afterTenantDisable.status, 403);
    assert.equal(afterTenantDisable.data.code, 'TENANT_INACTIVE');

    await Tenant.updateOne({ _id: tenantA._id }, { $set: { active: true } });
    await invalidateTenantCache(tenantA);

    // Dental invite accept sets sid + UserSession + SameSite=Lax cookie
    await DentalStaff.create({
      tenantId: tenantA._id.toString(),
      staffId: 'STF-P03-01',
      name: 'Dr. P03 Dentist',
      email: 'dentist.p03@test.com',
      roleId: 'role_doctor',
      roleName: 'Doctor',
      inviteToken: 'p03_dental_invite_tok',
      inviteExpiresAt: new Date(Date.now() + 3600_000),
      invitationStatus: 'Pending',
      accountStatus: 'Pending Invitation',
    });
    const dentalAccept = await httpJson(
      baseUrl,
      'POST',
      '/api/dental/public/staff-invite/accept',
      {},
      { token: 'p03_dental_invite_tok', password: 'StrongPassword#123' }
    );
    assert.equal(dentalAccept.status, 200);
    assert.ok(dentalAccept.data.sid, 'Dental accept-invite must mint sid');
    const cookieHeader = dentalAccept.headers.get('set-cookie') || '';
    assert.ok(/SameSite=Lax/i.test(cookieHeader), `Expected SameSite=Lax cookie, got: ${cookieHeader}`);
    const createdSess = await UserSession.findOne({ sid: dentalAccept.data.sid }).lean();
    assert.ok(createdSess, 'Dental accept-invite must persist UserSession row');
    console.log('  2. Cached requireAuth invalidation & Dental invite sid/cookie passed.');

    // ── 3. Router Guards & Salon Guardrail 2 (Admin-only vs Routine Staff Ops + Branch Lock) ──
    const crossAgentCamp = await httpJson(
      baseUrl,
      'GET',
      `/api/campaigns?tenantId=${tenantB._id}`,
      { Authorization: `Bearer ${agentJwt}` }
    );
    assert.equal(crossAgentCamp.status, 403);
    assert.equal(crossAgentCamp.data.code, 'TENANT_ACCESS_DENIED');

    const crossPayments = await httpJson(
      baseUrl,
      'GET',
      `/api/payments/gateways?tenantId=${tenantB._id}`,
      { Authorization: `Bearer ${agentJwt}` }
    );
    assert.equal(crossPayments.status, 403);

    const crossAgents = await httpJson(
      baseUrl,
      'GET',
      `/api/agents?tenantId=${tenantB._id}`,
      { Authorization: `Bearer ${agentJwt}` }
    );
    assert.equal(crossAgents.status, 403);

    // Public webhooks inside payments & meta-ads remain reachable without Bearer JWT
    const publicCfHook = await httpJson(baseUrl, 'POST', '/api/payments/cashfree/webhook', {}, { test: true });
    assert.notEqual(
      publicCfHook.data?.error,
      'Authentication required. Provide Bearer token.',
      'Cashfree webhook must not be blocked by requireAuth'
    );
    const publicMetaHook = await httpJson(baseUrl, 'GET', '/api/meta-ads/webhook');
    assert.equal(publicMetaHook.status, 403, 'Meta Ads webhook GET handshake must reach verify handler without Bearer JWT');

    // Guardrail 2: AGENT blocked on staff/settings/destructive deletes, ALLOWED on routine Salon bookings/clients
    const staffDelAttempt = await httpJson(
      baseUrl,
      'DELETE',
      `/api/salon/clients/${new mongoose.Types.ObjectId()}`,
      { Authorization: `Bearer ${agentJwt}` }
    );
    assert.equal(staffDelAttempt.status, 403);

    const staffCreateAttempt = await httpJson(
      baseUrl,
      'POST',
      '/api/salon/staff',
      { Authorization: `Bearer ${agentJwt}` },
      { name: 'Unauthorized Hire', phone: '+919800001234', role: 'Stylist' }
    );
    assert.equal(staffCreateAttempt.status, 403);

    const settingsAttempt = await httpJson(
      baseUrl,
      'PUT',
      '/api/salon/schedule/settings',
      { Authorization: `Bearer ${agentJwt}` },
      { branchName: 'Hijacked Branch' }
    );
    assert.equal(settingsAttempt.status, 403);

    const payrollAttempt = await httpJson(
      baseUrl,
      'POST',
      '/api/salon/payroll/approve-all',
      { Authorization: `Bearer ${agentJwt}` },
      { month: '2026-12' }
    );
    assert.equal(payrollAttempt.status, 403);

    // Branch-locked AGENT cannot forge x-branch-id for another branch, allowed on own branch
    await SalonStaff.create({
      tenantId: tenantA._id.toString(),
      branchId: 'branch_sal_kochi',
      name: 'P03 Kochi Stylist',
      phone: '+919800007777',
      email: agentUser.email,
      role: 'Senior Stylist',
      isActive: true,
    });
    invalidateSalonBranchCache(tenantA._id.toString(), agentUser.email);

    const wrongBranchRes = await httpJson(
      baseUrl,
      'GET',
      '/api/salon/services',
      { Authorization: `Bearer ${agentJwt}`, 'x-branch-id': 'branch_sal_bangalore' }
    );
    assert.equal(wrongBranchRes.status, 403);
    assert.equal(wrongBranchRes.data.code, 'BRANCH_ACCESS_DENIED');

    const ownBranchRes = await httpJson(
      baseUrl,
      'GET',
      '/api/salon/services',
      { Authorization: `Bearer ${agentJwt}`, 'x-branch-id': 'branch_sal_kochi' }
    );
    assert.equal(ownBranchRes.status, 200);

    // Routine client creation MUST succeed for AGENT (Guardrail 2)
    const routineClientRes = await httpJson(
      baseUrl,
      'POST',
      '/api/salon/clients',
      { Authorization: `Bearer ${agentJwt}`, 'x-branch-id': 'branch_sal_kochi' },
      { name: 'Routine Guest', phone: '+919800008888', dateOfBirth: '1994-05-15' }
    );
    assert.equal(routineClientRes.status, 201, `Routine client creation must work for AGENT: ${JSON.stringify(routineClientRes.data)}`);

    // Forged x-tenant-id rejected even on Salon routes
    const forgedSalonRes = await httpJson(
      baseUrl,
      'GET',
      '/api/salon/services',
      { Authorization: `Bearer ${agentJwt}`, 'x-tenant-id': tenantB._id.toString() }
    );
    assert.equal(forgedSalonRes.status, 403);
    console.log('  3. Router scope, Salon Guardrail 2 & branch lock checks passed.');

    // ── 4. tenantQueryPlugin Runtime Enforcement + Explicit Control-Plane Opt-Out ──
    await assert.rejects(
      () => Customer.findOne({ phone: '+919800008888' }),
      /TenantQueryPlugin.*Missing required tenantId filter/
    );
    await assert.rejects(
      () => Message.find({}),
      /TenantQueryPlugin.*Missing required tenantId filter/
    );
    await assert.rejects(
      () => MetaTemplate.findOne({ name: 'booking_confirmed' }),
      /TenantQueryPlugin.*Missing required tenantId filter/
    );
    await assert.rejects(
      () => Workflow.find({}),
      /TenantQueryPlugin.*Missing required tenantId filter/
    );
    await assert.rejects(
      () => BroadcastCampaign.findById(new mongoose.Types.ObjectId()),
      /TenantQueryPlugin.*Missing required tenantId filter/
    );
    await assert.rejects(
      () => ScheduledMessage.countDocuments({}),
      /TenantQueryPlugin.*Missing required tenantId filter/
    );

    const bypassOk = await MetaTemplate.find({ name: 'booking_confirmed' })
      .setOptions({ controlPlaneBypass: true } as any)
      .lean();
    assert.ok(bypassOk.length >= 2);
    console.log('  4. tenantQueryPlugin enforcement & controlPlaneBypass checks passed.');

    console.log('🎉 ALL P0.3 WABA TEMPLATES, AUTH CACHE, RBAC & TENANT QUERY PLUGIN TESTS PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ P0.3 test suite failed:', err);
  process.exit(1);
});
