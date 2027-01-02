import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'multi-num-test-jwt-access-32chars!!';
process.env.JWT_REFRESH_SECRET = 'multi-num-test-jwt-refresh-32chars!';
process.env.PUBLIC_LINK_SECRET = 'multi-num-test-public-link-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'multi-num-test-connector-32chars!!';
process.env.WEDDING_JWT_SECRET = 'multi-num-test-wedding-secret-32c!';
process.env.META_APP_ID = 'meta_app_test_123';
process.env.META_APP_SECRET = 'meta_app_secret_test_456';
process.env.META_EMBEDDED_SIGNUP_CONFIG_ID = 'meta_cfg_test_789';
process.env.APP_BASE_URL = 'https://app.tharo.tech';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import UserSession from '../core/auth/UserSession';
import Membership from '../core/auth/Membership';
import Invite from '../core/auth/Invite';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { disconnectRedis } from '../core/resilience/redisClient';
import { initWeddingConnection, closeWeddingConnection } from '../wedding/db/weddingConnection';
import getAgencyModel from '../wedding/models/Agency';
import getWeddingUserModel from '../wedding/models/WeddingUser';
import getWeddingModelDef from '../wedding/models/Wedding';
import {
  PLANNER_COOKIE_NAME,
  HOST_COOKIE_NAME,
  normalizeWeddingUserPayload,
  signWeddingUserJwt,
} from '../wedding/middleware/weddingAuth';
import { resolveEffectiveWabaForWedding } from '../wedding/services/messagingOrchestrator';
import { syncAgencyToCoreTenant } from '../wedding/services/coreBridgeService';

async function httpReq(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: unknown
): Promise<{ status: number; data: any }> {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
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
  console.log('🧪 Starting Multi-Number Invites, Self-Serve CoEx & Wedding v5 Onboarding Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Tenant.syncIndexes(),
    User.syncIndexes(),
    UserSession.syncIndexes(),
    Membership.syncIndexes(),
    Invite.syncIndexes(),
    ScheduledMessage.syncIndexes(),
  ]);
  await initWeddingConnection(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  // Configurable Meta Graph API mock table
  const origAxiosGet = axios.get.bind(axios);
  const origAxiosPost = axios.post.bind(axios);

  const mockGraphCatalog: Record<
    string,
    { wabaId: string; phoneNumberId: string; displayPhone: string; isCoex: boolean }
  > = {
    code_rep_1: {
      wabaId: 'waba_rep_1',
      phoneNumberId: 'pid_rep_1',
      displayPhone: '+91 98200 10001',
      isCoex: true,
    },
    code_rep_1_reauth: {
      wabaId: 'waba_rep_1',
      phoneNumberId: 'pid_rep_1',
      displayPhone: '+91 98200 10001',
      isCoex: true,
    },
    code_takeover_company_default: {
      wabaId: 'waba_broker_main',
      phoneNumberId: 'pid_broker_main',
      displayPhone: '+91 98200 00001',
      isCoex: false,
    },
    code_rep_1_second_line: {
      wabaId: 'waba_rep_1_extra',
      phoneNumberId: 'pid_rep_1_extra',
      displayPhone: '+91 98200 10002',
      isCoex: true,
    },
    code_rep_2_disabled: {
      wabaId: 'waba_rep_2',
      phoneNumberId: 'pid_rep_2',
      displayPhone: '+91 98200 10003',
      isCoex: true,
    },
    code_salon_branch2: {
      wabaId: 'waba_salon_2',
      phoneNumberId: 'pid_salon_2',
      displayPhone: '+91 98200 20002',
      isCoex: false,
    },
    code_wed_planner: {
      wabaId: 'waba_wed_planner',
      phoneNumberId: 'pid_wed_planner',
      displayPhone: '+91 98200 30001',
      isCoex: true,
    },
    code_wed_host: {
      wabaId: 'waba_wed_host',
      phoneNumberId: 'pid_wed_host',
      displayPhone: '+91 98200 30002',
      isCoex: true,
    },
    code_dryrun_move: {
      wabaId: 'waba_dryrun_shared',
      phoneNumberId: 'pid_dryrun_shared',
      displayPhone: '+91 98200 40001',
      isCoex: false,
    },
  };

  const tokenToCode = new Map<string, string>();
  const registerCalls: string[] = [];
  const smbAppDataCalls: Array<{ phoneNumberId: string; syncType: string }> = [];

  (axios as any).get = async (url: string, config?: any) => {
    if (typeof url === 'string' && url.includes('graph.facebook.com')) {
      if (url.endsWith('/oauth/access_token')) {
        const code = String(config?.params?.code || '');
        const entry = mockGraphCatalog[code];
        if (!entry) throw new Error(`Unknown mock code ${code}`);
        const token = `EAAG_MOCK_${code}`;
        tokenToCode.set(token, code);
        return { data: { access_token: token } };
      }
      if (url.endsWith('/debug_token')) {
        const inputToken = String(config?.params?.input_token || '');
        const code = tokenToCode.get(inputToken) || '';
        const entry = mockGraphCatalog[code];
        return {
          data: {
            data: {
              expires_at: 0,
              granular_scopes: [
                { scope: 'whatsapp_business_management', target_ids: [entry?.wabaId || 'waba_default'] },
                { scope: 'whatsapp_business_messaging', target_ids: [entry?.wabaId || 'waba_default'] },
              ],
            },
          },
        };
      }
      if (url.endsWith('/phone_numbers')) {
        const auth = String(config?.headers?.Authorization || '').replace(/^Bearer\s+/i, '');
        const code = tokenToCode.get(auth) || '';
        const entry = mockGraphCatalog[code];
        return {
          data: {
            data: [
              {
                id: entry?.phoneNumberId || 'pid_unknown',
                display_phone_number: entry?.displayPhone || '+91 90000 00000',
                quality_rating: 'GREEN',
                platform_type: entry?.isCoex ? 'SMB' : 'CLOUD_API',
                is_on_biz_app: Boolean(entry?.isCoex),
                verified_name: 'Mock Verified',
              },
            ],
          },
        };
      }
      if (url.endsWith('/message_templates')) {
        return { data: { data: [] } };
      }
    }
    return origAxiosGet(url, config);
  };

  (axios as any).post = async (url: string, body?: any, config?: any) => {
    if (typeof url === 'string' && url.includes('graph.facebook.com')) {
      if (url.endsWith('/subscribed_apps')) {
        return { data: { success: true } };
      }
      if (url.endsWith('/smb_app_data')) {
        const match = url.match(/\/v\d+\.\d+\/([^/]+)\/smb_app_data$/);
        smbAppDataCalls.push({
          phoneNumberId: decodeURIComponent(match?.[1] || ''),
          syncType: String(body?.sync_type || ''),
        });
        return { data: { success: true } };
      }
      if (url.endsWith('/register')) {
        registerCalls.push(url);
        return { data: { success: true } };
      }
    }
    return origAxiosPost(url, body, config);
  };

  try {
    // ── Scenario A: Broker OS workspace + Admin settings + Invite Accept ────────────
    const brokerTenant = await Tenant.create({
      name: 'Apex Realty',
      slug: 'apex-realty',
      vertical: 'broker_os',
      planTier: 'enterprise',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
      entitlements: {
        maxAgents: 25,
        maxWhatsAppNumbers: 20,
      },
      settings: {
        multiNumberEnabled: true,
        allowMemberSelfConnectWhatsapp: true,
      },
      channels: [
        {
          channelId: 'ch_main_broker',
          label: 'Company Desk',
          wabaId: 'waba_broker_main',
          phoneNumberId: 'pid_broker_main',
          displayPhoneNumber: '+91 98200 00001',
          accessToken: 'mock_main_broker_token',
          connectionMode: 'cloud_api',
          isDefault: true,
          status: 'CONNECTED',
        },
      ],
    });

    const passwordHash = await hashPassword('StrongPass123!');
    const adminUser = await User.create({
      name: 'Vikram Owner',
      email: 'owner@apexrealty.in',
      passwordHash,
      tenantId: brokerTenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await Membership.create({
      userId: adminUser._id,
      tenantId: brokerTenant._id,
      role: 'owner',
      status: 'active',
    });
    await UserSession.create({
      userId: adminUser._id,
      tenantId: brokerTenant._id,
      sid: 'sess_owner_1',
      expiresAt: new Date(Date.now() + 86400000),
    });
    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      tenantId: brokerTenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: adminUser.email,
      sid: 'sess_owner_1',
    });

    // Metadata & settings expose allowMemberSelfConnectWhatsapp
    const metaCheck = await httpReq(baseUrl, 'GET', '/api/tenants/apex-realty/metadata', {
      Authorization: `Bearer ${adminToken}`,
    });
    assert.equal(metaCheck.status, 200);
    assert.equal(metaCheck.data.tenant?.settings?.allowMemberSelfConnectWhatsapp, true);

    // Admin creates Team Invite for sales_rep (Journey B payment bypass)
    const inviteRes = await httpReq(
      baseUrl,
      'POST',
      '/api/team/invites',
      { Authorization: `Bearer ${adminToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      { name: 'Rohan Rep', email: 'rohan@apexrealty.in', role: 'sales_rep' }
    );
    assert.equal(inviteRes.status, 201, `Invite failed: ${JSON.stringify(inviteRes.data)}`);
    assert.ok(inviteRes.data.inviteUrl);
    const rawInviteToken = new URL(inviteRes.data.inviteUrl).searchParams.get('token');
    assert.ok(rawInviteToken);

    // Invited Sales Rep accepts invite and receives active workspace JWT
    const acceptRes = await httpReq(baseUrl, 'POST', '/api/team/invites/accept', {}, {
      token: rawInviteToken,
      password: 'RepPassword123!',
      name: 'Rohan Rep',
    });
    assert.equal(acceptRes.status, 200, `Invite accept failed: ${JSON.stringify(acceptRes.data)}`);
    const repToken = String(acceptRes.data.accessToken);
    const repUserId = String(acceptRes.data.user.id);
    assert.ok(repToken);

    // Verify Membership + GET /api/channels canSelfConnectChannel === true
    const repChannelsBefore = await httpReq(baseUrl, 'GET', '/api/channels', {
      Authorization: `Bearer ${repToken}`,
      'x-tenant-id': brokerTenant._id.toString(),
    });
    assert.equal(repChannelsBefore.status, 200);
    assert.equal(repChannelsBefore.data.canSelfConnectChannel, true);
    assert.equal(repChannelsBefore.data.allowMemberSelfConnectWhatsapp, true);

    // ── Scenario B: Self-Serve Embedded Signup RBAC & Spoof Protection ───────────────
    // Rep tries passing owner's userId in assignedAgentId — backend MUST force rep's own userId
    const repSignup = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      {
        code: 'code_rep_1',
        label: 'Rohan Personal CoEx',
        assignedAgentId: adminUser._id.toString(),
        sessionMeta: { event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', isOnBizApp: true },
      }
    );
    assert.equal(repSignup.status, 201, `Rep self-connect failed: ${JSON.stringify(repSignup.data)}`);
    assert.equal(repSignup.data.detectedMode, 'coex');
    assert.equal(repSignup.data.channel.assignedAgentId, repUserId);
    assert.equal(repSignup.data.channel.throughputMps, 15);
    assert.equal(registerCalls.length, 0, 'Coex channel MUST NEVER call Meta /register');
    const scheduledCoexJob = await ScheduledMessage.findOne({
      tenantId: brokerTenant._id,
      channelPhoneNumberId: 'pid_rep_1',
      jobType: 'coex_history_sync',
      status: 'pending',
    }).lean();
    assert.ok(scheduledCoexJob, 'Coex onboarding must schedule durable coex_history_sync job');

    const repMembershipAfter = await Membership.findOne({
      userId: repUserId,
      tenantId: brokerTenant._id,
    }).lean();
    assert.ok(
      repMembershipAfter?.assignedChannelIds?.includes(repSignup.data.channel.channelId),
      'Membership.assignedChannelIds must track self-connected channel'
    );

    // Rep cannot add a 2nd distinct line (1-line cap per non-admin member)
    const repSecondLine = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      { code: 'code_rep_1_second_line', label: 'Extra Line' }
    );
    assert.equal(repSecondLine.status, 403);
    assert.equal(repSecondLine.data.code, 'MEMBER_CHANNEL_LIMIT_REACHED');

    // Rep CAN re-authenticate their own phoneNumberId in-place
    const repReauth = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      { code: 'code_rep_1_reauth', label: 'Rohan Personal CoEx' }
    );
    assert.equal(repReauth.status, 200);

    // Rep CANNOT re-auth/take over the unbound/company default channel (pid_broker_main)
    const repTakeoverDefault = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      { code: 'code_takeover_company_default', label: 'Hijacked Desk' }
    );
    assert.equal(repTakeoverDefault.status, 403);
    assert.equal(repTakeoverDefault.data.code, 'CHANNEL_REAUTH_FORBIDDEN');

    // Rep can retry history sync for their own channel, but NOT manual add / delete
    const repRetrySync = await httpReq(
      baseUrl,
      'POST',
      `/api/channels/${encodeURIComponent(repSignup.data.channel.channelId)}/retry-history-sync`,
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() }
    );
    assert.equal(repRetrySync.status, 200);
    assert.ok(
      smbAppDataCalls.some((c) => c.phoneNumberId === 'pid_rep_1' && c.syncType === 'smb_app_state_sync') &&
        smbAppDataCalls.some((c) => c.phoneNumberId === 'pid_rep_1' && c.syncType === 'history'),
      'Retry history sync must call both smb_app_state_sync and history on Meta Graph'
    );

    const repManualBlock = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/manual',
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      {
        label: 'Blocked Manual',
        phoneNumberId: 'pid_manual_blocked',
        displayPhoneNumber: '+91 98200 99999',
      }
    );
    assert.equal(repManualBlock.status, 403);

    const repDeleteBlock = await httpReq(
      baseUrl,
      'DELETE',
      `/api/channels/${encodeURIComponent(repSignup.data.channel.channelId)}`,
      { Authorization: `Bearer ${repToken}`, 'x-tenant-id': brokerTenant._id.toString() }
    );
    assert.equal(repDeleteBlock.status, 403);

    // VIEWER cannot connect WhatsApp numbers
    const viewerUser = await User.create({
      name: 'Audit Viewer',
      email: 'viewer@apexrealty.in',
      passwordHash,
      tenantId: brokerTenant._id,
      role: 'VIEWER',
      isActive: true,
    });
    await Membership.create({ userId: viewerUser._id, tenantId: brokerTenant._id, role: 'viewer', status: 'active' });
    await UserSession.create({
      userId: viewerUser._id,
      tenantId: brokerTenant._id,
      sid: 'sess_viewer_1',
      expiresAt: new Date(Date.now() + 86400000),
    });
    const viewerToken = signAccessToken({
      userId: viewerUser._id.toString(),
      tenantId: brokerTenant._id.toString(),
      role: 'VIEWER',
      email: viewerUser.email,
      sid: 'sess_viewer_1',
    });
    const viewerConnect = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${viewerToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      { code: 'code_rep_2_disabled', label: 'Viewer Blocked' }
    );
    assert.equal(viewerConnect.status, 403);

    // Disable allowMemberSelfConnectWhatsapp -> 2nd rep is blocked
    const disableSelfRes = await httpReq(
      baseUrl,
      'PUT',
      '/api/tenants/apex-realty/settings',
      { Authorization: `Bearer ${adminToken}`, 'x-tenant-id': brokerTenant._id.toString() },
      { settings: { allowMemberSelfConnectWhatsapp: false } }
    );
    assert.equal(disableSelfRes.status, 200);
    assert.equal(disableSelfRes.data.settings.allowMemberSelfConnectWhatsapp, false);

    const rep2User = await User.create({
      name: 'Neha Rep',
      email: 'neha@apexrealty.in',
      passwordHash,
      tenantId: brokerTenant._id,
      role: 'AGENT',
      isActive: true,
    });
    await Membership.create({ userId: rep2User._id, tenantId: brokerTenant._id, role: 'sales_rep', status: 'active' });
    await UserSession.create({
      userId: rep2User._id,
      tenantId: brokerTenant._id,
      sid: 'sess_rep2_1',
      expiresAt: new Date(Date.now() + 86400000),
    });
    const rep2Token = signAccessToken({
      userId: rep2User._id.toString(),
      tenantId: brokerTenant._id.toString(),
      role: 'AGENT',
      email: rep2User.email,
      sid: 'sess_rep2_1',
    });

    const rep2Channels = await httpReq(baseUrl, 'GET', '/api/channels', {
      Authorization: `Bearer ${rep2Token}`,
      'x-tenant-id': brokerTenant._id.toString(),
    });
    assert.equal(rep2Channels.status, 200);
    assert.equal(rep2Channels.data.canSelfConnectChannel, false);

    const rep2Blocked = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${rep2Token}`, 'x-tenant-id': brokerTenant._id.toString() },
      { code: 'code_rep_2_disabled', label: 'Neha Line' }
    );
    assert.equal(rep2Blocked.status, 403);
    assert.equal(rep2Blocked.data.code, 'SELF_CONNECT_DISABLED');

    // Admin revokes Rohan Rep -> login/API immediately blocked
    const revokeRes = await httpReq(
      baseUrl,
      'POST',
      `/api/team/members/${repUserId}/revoke`,
      { Authorization: `Bearer ${adminToken}`, 'x-tenant-id': brokerTenant._id.toString() }
    );
    assert.equal(revokeRes.status, 200);

    const repAfterRevoke = await httpReq(baseUrl, 'GET', '/api/channels', {
      Authorization: `Bearer ${repToken}`,
      'x-tenant-id': brokerTenant._id.toString(),
    });
    assert.equal(repAfterRevoke.status, 401);

    // ── Scenario C: Salon Multi-Branch Workspace Multi-Number Flow ─────────────────
    const salonTenant = await Tenant.create({
      name: 'Glow Salon Studio',
      slug: 'glow-salon',
      vertical: 'salon',
      planTier: 'enterprise',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
      entitlements: { maxAgents: 10, maxWhatsAppNumbers: 5 },
      settings: { multiNumberEnabled: true, allowMemberSelfConnectWhatsapp: true },
      channels: [
        {
          channelId: 'ch_salon_main',
          label: 'Bandra Flagship',
          wabaId: 'waba_salon_1',
          phoneNumberId: 'pid_salon_1',
          displayPhoneNumber: '+91 98200 20001',
          accessToken: 'mock_salon_1',
          connectionMode: 'cloud_api',
          isDefault: true,
          status: 'CONNECTED',
        },
      ],
    });
    const salonAdmin = await User.create({
      name: 'Ria Salon Owner',
      email: 'ria@glowsalon.in',
      passwordHash,
      tenantId: salonTenant._id,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    await Membership.create({ userId: salonAdmin._id, tenantId: salonTenant._id, role: 'owner', status: 'active' });
    await UserSession.create({
      userId: salonAdmin._id,
      tenantId: salonTenant._id,
      sid: 'sess_salon_admin',
      expiresAt: new Date(Date.now() + 86400000),
    });
    const salonToken = signAccessToken({
      userId: salonAdmin._id.toString(),
      tenantId: salonTenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: salonAdmin.email,
      sid: 'sess_salon_admin',
    });
    const salonSecondNum = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${salonToken}`, 'x-tenant-id': salonTenant._id.toString() },
      { code: 'code_salon_branch2', label: 'Juhu Branch Line' }
    );
    assert.equal(salonSecondNum.status, 201);
    assert.equal(salonSecondNum.data.detectedMode, 'cloud_api');
    assert.equal(salonSecondNum.data.channels.length, 2);

    // ── Scenario D: Wedding Planner & Host Embedded Signup v5 + Override Sync ───────
    const Agency = getAgencyModel();
    const WeddingUser = getWeddingUserModel();
    const Wedding = getWeddingModelDef();

    const agency = await Agency.create({
      name: 'Royal Vows Events',
      slug: 'royal-vows',
      ownerEmail: 'planner@royalvows.in',
      planTier: 'growth',
      isActive: true,
    });
    const coreWeddingTenant = await syncAgencyToCoreTenant(agency);
    assert.ok(coreWeddingTenant);
    await Tenant.updateOne(
      { _id: coreWeddingTenant._id },
      { $set: { 'entitlements.maxWhatsAppNumbers': 10, 'settings.allowMemberSelfConnectWhatsapp': true } }
    );

    const weddingDoc = await Wedding.create({
      agencyId: agency._id,
      title: 'Ananya Weds Kabir',
      subdomainSlug: 'ananya-kabir-test',
      coupleNames: { partner1: 'Ananya', partner2: 'Kabir' },
      startDate: new Date(Date.now() + 7 * 86400000),
      endDate: new Date(Date.now() + 10 * 86400000),
      venueCity: 'Udaipur',
      community: 'hindu',
      status: 'active',
      hostPermissions: {
        canOverrideCeremonies: false,
        canSendBroadcasts: true,
        canApproveThemes: true,
        canModerateMoments: true,
        canManageGuestRequests: true,
      },
      baseThemeTokens: {
        background: '#FAF6F0',
        surface: '#FFFFFF',
        primary: '#B45309',
        accent: '#D97706',
        ink: '#1F2937',
        mutedInk: '#6B7280',
        motifAsset: 'mandala_gold',
      },
      toneCopy: { default: {} },
    });

    const plannerUser = await WeddingUser.create({
      agencyId: agency._id,
      name: 'Meera Planner',
      email: 'planner@royalvows.in',
      role: 'planner',
      agencyRole: 'super_admin',
      isActive: true,
    });
    const hostUser = await WeddingUser.create({
      agencyId: agency._id,
      name: 'Kabir Host',
      email: 'kabir@family.in',
      role: 'host',
      allowedWeddingIds: [weddingDoc._id],
      weddingPermissions: [{ weddingId: weddingDoc._id, access: 'edit' }],
      isActive: true,
    });

    const plannerJwt = signWeddingUserJwt(normalizeWeddingUserPayload(plannerUser));
    const hostJwt = signWeddingUserJwt(normalizeWeddingUserPayload(hostUser));

    const wabaCfgRes = await httpReq(baseUrl, 'GET', '/api/wedding/planner/waba-config', {
      Cookie: `${PLANNER_COOKIE_NAME}=${plannerJwt}`,
    });
    assert.equal(wabaCfgRes.status, 200);
    assert.equal(wabaCfgRes.data.metaAppId, 'meta_app_test_123');
    assert.equal(wabaCfgRes.data.metaConfigId, 'meta_cfg_test_789');
    assert.equal(wabaCfgRes.data.metaAppIdConfigured, true);

    const plannerSignupRes = await httpReq(
      baseUrl,
      'POST',
      '/api/wedding/planner/embedded-signup',
      { Cookie: `${PLANNER_COOKIE_NAME}=${plannerJwt}` },
      {
        code: 'code_wed_planner',
        label: 'Royal Vows Concierge',
        brandName: 'Royal Vows Studio',
        weddingId: weddingDoc._id.toString(),
        sessionMeta: { event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', isOnBizApp: true },
      }
    );
    assert.equal(plannerSignupRes.status, 201, `Planner embedded signup failed: ${JSON.stringify(plannerSignupRes.data)}`);
    assert.equal(plannerSignupRes.data.detectedMode, 'coex');

    const updatedWeddingAfterPlanner = await Wedding.findById(weddingDoc._id).lean();
    assert.equal(updatedWeddingAfterPlanner?.wabaOverride?.phoneNumberId, 'pid_wed_planner');

    // Host self-connects their own WhatsApp Business App number (Own Name & DP)
    const hostSignupRes = await httpReq(
      baseUrl,
      'POST',
      `/api/wedding/host/weddings/${weddingDoc._id.toString()}/embedded-signup`,
      { Cookie: `${HOST_COOKIE_NAME}=${hostJwt}` },
      {
        code: 'code_wed_host',
        label: 'Kabir Family Invite',
        brandName: 'Ananya & Kabir',
        sessionMeta: { event: 'FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING', isOnBizApp: true },
      }
    );
    assert.equal(hostSignupRes.status, 201, `Host embedded signup failed: ${JSON.stringify(hostSignupRes.data)}`);
    assert.equal(hostSignupRes.data.detectedMode, 'coex');

    const updatedWeddingAfterHost = await Wedding.findById(weddingDoc._id).lean();
    assert.equal(updatedWeddingAfterHost?.wabaOverride?.useAgencyDefault, false);
    assert.equal(updatedWeddingAfterHost?.wabaOverride?.phoneNumberId, 'pid_wed_host');

    const updatedAgency = await Agency.findById(agency._id).lean();
    assert.ok(
      (updatedAgency?.wabaPool || []).some((e) => e.phoneNumberId === 'pid_wed_host'),
      'Host Meta v5 channel must be synced into Agency.wabaPool'
    );

    // Planner authenticated ONLY via wed_planner_sid cookie can invite wedding host
    const plannerHostInviteRes = await httpReq(
      baseUrl,
      'POST',
      '/api/wedding/planner/host-invites',
      { Cookie: `${PLANNER_COOKIE_NAME}=${plannerJwt}` },
      {
        name: 'Ananya Host',
        email: 'ananya@family.in',
        weddingId: weddingDoc._id.toString(),
      }
    );
    assert.equal(
      plannerHostInviteRes.status,
      201,
      `Planner host invite failed: ${JSON.stringify(plannerHostInviteRes.data)}`
    );
    assert.equal(plannerHostInviteRes.data.invite.role, 'event_host');
    assert.ok(plannerHostInviteRes.data.inviteUrl);

    const resolvedWaba = resolveEffectiveWabaForWedding(updatedAgency, updatedWeddingAfterHost);
    assert.equal(resolvedWaba.mode, 'wedding_override');
    assert.equal(resolvedWaba.phoneNumberId, 'pid_wed_host');
    assert.equal(resolvedWaba.coExEnabled, true);

    // ── Scenario E: Single-Channel Disconnect -> Job Cleanup -> Re-bind Without 409 ──
    const dryRunTenant = await Tenant.create({
      name: 'Dry Run Salon',
      slug: 'dry-run-salon-test',
      vertical: 'salon',
      planTier: 'pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
      entitlements: {
        maxWhatsAppNumbers: 2,
        maxAgentSeats: 5,
        maxBranches: 1,
        hasMultiBranchRouting: false,
        hasCustomDomainAdapter: true,
        hasVoiceTranscription: true,
      },
      settings: { multiNumberEnabled: true },
      channels: [],
    });
    const reviewerTenant = await Tenant.create({
      name: 'Reviewer Main Salon',
      slug: 'reviewer-main-salon-test',
      vertical: 'salon',
      planTier: 'pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      active: true,
      entitlements: {
        maxWhatsAppNumbers: 2,
        maxAgentSeats: 5,
        maxBranches: 1,
        hasMultiBranchRouting: false,
        hasCustomDomainAdapter: true,
        hasVoiceTranscription: true,
      },
      settings: { multiNumberEnabled: false },
      channels: [],
    });
    const dryRunAdmin = await User.create({
      name: 'Dry Run Owner',
      email: 'dryrun@test-salon.in',
      passwordHash: await hashPassword('Pass1234!'),
      role: 'TENANT_ADMIN',
      tenantId: dryRunTenant._id,
      isActive: true,
    });
    const reviewerAdmin = await User.create({
      name: 'Reviewer Owner',
      email: 'reviewer@test-salon.in',
      passwordHash: await hashPassword('Pass1234!'),
      role: 'TENANT_ADMIN',
      tenantId: reviewerTenant._id,
      isActive: true,
    });
    await UserSession.create([
      { userId: dryRunAdmin._id, tenantId: dryRunTenant._id, sid: 'sess_dryrun_admin', expiresAt: new Date(Date.now() + 86400000) },
      { userId: reviewerAdmin._id, tenantId: reviewerTenant._id, sid: 'sess_reviewer_admin', expiresAt: new Date(Date.now() + 86400000) },
    ]);
    const dryRunToken = signAccessToken({
      userId: dryRunAdmin._id.toString(),
      tenantId: dryRunTenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: dryRunAdmin.email,
      sid: 'sess_dryrun_admin',
    });
    const reviewerToken = signAccessToken({
      userId: reviewerAdmin._id.toString(),
      tenantId: reviewerTenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: reviewerAdmin.email,
      sid: 'sess_reviewer_admin',
    });

    const dryRunConnect = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${dryRunToken}`, 'x-tenant-id': dryRunTenant._id.toString() },
      { code: 'code_dryrun_move', label: 'Dry Run Line' }
    );
    assert.equal(dryRunConnect.status, 201);
    assert.equal(dryRunConnect.data.channels.length, 1);
    const dryRunChannelId = dryRunConnect.data.channel.channelId;

    // While still attached to Dry Run, connecting to Reviewer MUST fail 409
    const blockedRebind = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${reviewerToken}`, 'x-tenant-id': reviewerTenant._id.toString() },
      { code: 'code_dryrun_move', label: 'Main Salon Line' }
    );
    assert.equal(blockedRebind.status, 409);

    // Seed pending coex_history_sync + pinned one_to_one jobs
    const syncJob = await ScheduledMessage.create({
      tenantId: dryRunTenant._id,
      channelPhoneNumberId: 'pid_dryrun_shared',
      recipientPhone: 'pid_dryrun_shared',
      jobType: 'coex_history_sync',
      priority: 2,
      scheduledAt: new Date(Date.now() + 60000),
      status: 'pending',
      attempts: 0,
      maxAttempts: 10,
      payload: { channelId: dryRunChannelId },
    });
    const queuedMsgJob = await ScheduledMessage.create({
      tenantId: dryRunTenant._id,
      channelPhoneNumberId: 'pid_dryrun_shared',
      recipientPhone: '+919820099999',
      jobType: 'one_to_one',
      priority: 2,
      scheduledAt: new Date(Date.now() + 60000),
      status: 'pending',
      attempts: 0,
      maxAttempts: 3,
      payload: { customText: 'Test queued message' },
    });

    // Disconnect single/only channel from Dry Run
    const disconnectRes = await httpReq(
      baseUrl,
      'DELETE',
      `/api/channels/${encodeURIComponent(dryRunChannelId)}`,
      { Authorization: `Bearer ${dryRunToken}`, 'x-tenant-id': dryRunTenant._id.toString() }
    );
    assert.equal(disconnectRes.status, 200, `Last-channel disconnect failed: ${JSON.stringify(disconnectRes.data)}`);
    assert.equal(disconnectRes.data.wasOnlyChannel, true);
    assert.equal(disconnectRes.data.multiNumberEnabled, false);
    assert.equal(disconnectRes.data.channels.length, 0);

    const [syncAfter, msgAfter] = await Promise.all([
      ScheduledMessage.findOne({ _id: syncJob._id, tenantId: dryRunTenant._id }).lean(),
      ScheduledMessage.findOne({ _id: queuedMsgJob._id, tenantId: dryRunTenant._id }).lean(),
    ]);
    assert.equal(syncAfter?.status, 'cancelled');
    assert.equal(msgAfter?.status, 'paused');
    assert.equal(msgAfter?.pausedReason, 'CHANNEL_DISCONNECTED');

    // Now re-binding same phoneNumberId to Reviewer Workspace #2 MUST succeed with 201 (no 409)
    const reviewerConnect = await httpReq(
      baseUrl,
      'POST',
      '/api/channels/embedded-signup',
      { Authorization: `Bearer ${reviewerToken}`, 'x-tenant-id': reviewerTenant._id.toString() },
      { code: 'code_dryrun_move', label: 'Main Salon Line' }
    );
    assert.equal(reviewerConnect.status, 201, `Re-bind failed: ${JSON.stringify(reviewerConnect.data)}`);
    assert.equal(reviewerConnect.data.channels.length, 1);
    assert.equal(reviewerConnect.data.channel.isDefault, true);
    assert.equal(reviewerConnect.data.multiNumberEnabled, false);

    console.log('✅ All Multi-Number Invites, Self-Serve CoEx, Disconnect/Re-bind & Wedding v5 Onboarding tests passed!');
  } finally {
    (axios as any).get = origAxiosGet;
    (axios as any).post = origAxiosPost;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await closeWeddingConnection().catch(() => {});
    await mongoose.connection.close().catch(() => {});
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Test suite failed:', err);
  process.exit(1);
});
