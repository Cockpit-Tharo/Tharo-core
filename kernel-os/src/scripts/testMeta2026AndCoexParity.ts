import assert from 'node:assert/strict';
import http from 'node:http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'meta2026-parity-jwt-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'meta2026-parity-refresh-secret-32!';
process.env.PUBLIC_LINK_SECRET = 'meta2026-parity-public-link-32!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'meta2026-parity-connector-key-32!';
process.env.BULLMQ_ENABLED = 'false';
process.env.META_GRAPH_API_VERSION = 'v27.0';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import MetaTemplate from '../core/templates/MetaTemplate';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { signAccessToken } from '../core/auth/authService';
import { encryptSecret } from '../core/security/secretCrypto';
import { processWebhookPayload } from '../core/webhook/webhookRouter';
import { checkChannelCircuitBreaker, isRetryableMetaError } from '../core/resilience/circuitBreaker';
import { executeClaimedScheduledJob } from '../core/queue/dispatchEngine';
import { sendWhatsAppSmartMessage } from '../core/messaging/smartInterceptor';
import { handleAIAutoReply } from '../core/ai/aiReplyEngine';
import { disconnectRedis } from '../core/resilience/redisClient';

async function httpJson(
  baseUrl: string,
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (opts.token) {
    headers.Authorization = `Bearer ${opts.token}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function runTests() {
  console.log('🧪 Starting Meta 2026 Graph, CoEx Privacy, Offboarding, Cross-Vertical Guard & Pipo Toggle Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Message.syncIndexes();

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const origAxiosGet = axios.get;
  const origAxiosPost = axios.post;

  try {
    // ── Seed Wedding OS DB records (read-only fixture check for Fix 2) ────────
    const wedDbName = process.env.WEDDING_DB_NAME || 'tharo_wedding_os';
    const wedDb = mongoose.connection.useDb(wedDbName, { useCache: true }).db!;
    const wedOwnerTenantId = new mongoose.Types.ObjectId();
    const wedAgencyId = new mongoose.Types.ObjectId();
    await wedDb.collection('agencies').insertOne({
      _id: wedAgencyId,
      coreTenantId: wedOwnerTenantId,
      name: 'Royal Wedding Planners',
      wabaConfig: {
        mode: 'agency_waba',
        wabaId: 'WED_WABA_1',
        phoneNumberId: 'WED_PNID_AGENCY_DEFAULT',
      },
      wabaPool: [
        {
          entryId: 'pool_1',
          wabaId: 'WED_WABA_1',
          phoneNumberId: 'WED_PNID_AGENCY_POOL',
        },
      ],
    });
    await wedDb.collection('weddings').insertOne({
      _id: new mongoose.Types.ObjectId(),
      agencyId: wedAgencyId,
      title: 'Aarav & Diya',
      wabaOverride: {
        mode: 'agency_waba',
        wabaId: 'WED_WABA_1',
        phoneNumberId: 'WED_PNID_WEDDING_OVERRIDE',
      },
    });

    // ── Seed Salon Tenant & Admin User ────────────────────────────────────────
    const tenant = await Tenant.create({
      name: 'Meta 2026 Test Salon',
      slug: 'meta2026-test-salon',
      ownerEmail: 'owner@meta2026.tharo.tech',
      vertical: 'salon',
      walletBalance: 500,
      billingStatus: 'active',
      subscriptionStatus: 'active',
      entitlements: {
        maxWhatsAppNumbers: 10,
      },
      aiConfig: {
        enabled: true,
        humanProxyEnabled: true,
      },
      settings: {
        multiNumberEnabled: true,
        humanTakeoverMuteMinutes: 45,
      },
      channels: [
        {
          channelId: 'salon_cloud_main',
          label: 'Front Desk Cloud',
          wabaId: 'WABA_SALON_1',
          phoneNumberId: 'PNID_SALON_CLOUD_1',
          displayPhoneNumber: '+919820010101',
          accessToken: encryptSecret('EAAG_LIVE_CLOUD_TOKEN_TEST_123456'),
          isDefault: true,
          connectionMode: 'cloud_api',
          messagingLimitTier: 'TIER_250',
          marketingMessagesApiEnabled: false,
          status: 'CONNECTED',
          healthStatus: 'active',
        },
        {
          channelId: 'salon_coex_rep',
          label: 'Stylist CoEx',
          wabaId: 'WABA_SALON_COEX',
          phoneNumberId: 'PNID_SALON_COEX_1',
          displayPhoneNumber: '+919820010202',
          accessToken: encryptSecret('mock_coex_token_123456'),
          isDefault: false,
          connectionMode: 'coex',
          coexStatus: 'active',
          coexSyncMode: 'all',
          coexExcludedPhones: [],
          status: 'CONNECTED',
          healthStatus: 'active',
        },
      ],
    });

    const adminUser = await User.create({
      name: 'Salon Owner',
      email: 'owner@meta2026.tharo.tech',
      passwordHash: 'hash',
      role: 'TENANT_ADMIN',
      tenantId: tenant._id,
      isActive: true,
    });
    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: adminUser.role,
      tenantId: tenant._id.toString(),
    });

    // ── FIX 2: Cross-Vertical phoneNumberId Collision Guard ───────────────────
    for (const conflictId of [
      'WED_PNID_AGENCY_DEFAULT',
      'WED_PNID_AGENCY_POOL',
      'WED_PNID_WEDDING_OVERRIDE',
    ]) {
      const colRes = await httpJson(baseUrl, '/api/channels/manual', {
        method: 'POST',
        token: adminToken,
        body: {
          label: 'Blocked Wedding Number',
          phoneNumberId: conflictId,
          wabaId: 'WABA_SALON_1',
          displayPhoneNumber: '+919820077777',
          accessToken: 'mock_token_123456',
          connectionMode: 'cloud_api',
        },
      });
      assert.equal(colRes.status, 409, `Expected 409 conflict for ${conflictId}`);
      assert.equal(colRes.data?.code, 'PHONE_NUMBER_IN_USE_BY_ANOTHER_VERTICAL');
    }

    const freeAddRes = await httpJson(baseUrl, '/api/channels/manual', {
      method: 'POST',
      token: adminToken,
      body: {
        label: 'Free Salon Line',
        phoneNumberId: 'PNID_SALON_FREE_99',
        wabaId: 'WABA_SALON_1',
        displayPhoneNumber: '+919820088888',
        accessToken: 'mock_token_free_123',
        connectionMode: 'cloud_api',
      },
    });
    assert.equal(freeAddRes.status, 201, 'Unclaimed phoneNumberId must succeed with 201');
    console.log('   ✅ Fix 2: Symmetric cross-vertical phoneNumberId collision guard verified');

    // ── FIX 3: ACCOUNT_OFFBOARDED & ACCOUNT_RECONNECTED + Queue Pause/Resume ──
    const qCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Queued Guest',
      phone: '+919820012301',
      lastChannelPhoneNumberId: 'PNID_SALON_CLOUD_1',
      lastMessageReceivedAt: new Date(),
    });
    const queuedJob = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: qCust._id,
      channelPhoneNumberId: 'PNID_SALON_CLOUD_1',
      recipientPhone: qCust.phone,
      jobType: 'one_to_one',
      scheduledAt: new Date(Date.now() - 1000),
      status: 'pending',
      attempts: 0,
      maxAttempts: 3,
      payload: { customText: 'Followup reminder' },
    });

    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_1',
          changes: [
            {
              field: 'account_update',
              value: {
                event: 'ACCOUNT_OFFBOARDED',
                display_phone_number: '+919820010101',
              },
            },
          ],
        },
      ],
    });

    const tenantOff = await Tenant.findById(tenant._id).lean();
    const offCh = tenantOff!.channels.find((c) => c.phoneNumberId === 'PNID_SALON_CLOUD_1')!;
    assert.equal(offCh.status, 'offboarded_reconnecting');
    assert.ok(offCh.offboardedAt, 'offboardedAt timestamp must be stored');
    assert.equal(checkChannelCircuitBreaker(offCh).canProceed, false, 'Circuit breaker must block offboarded channel');

    const pausedJob = await ScheduledMessage.findOne({ _id: queuedJob._id, tenantId: tenant._id }).lean();
    assert.equal(pausedJob?.status, 'paused', 'Queued job must pause cleanly on ACCOUNT_OFFBOARDED');
    assert.equal(pausedJob?.pausedReason, 'ACCOUNT_OFFBOARDED');

    // A pending job created right during offboarding must pause rather than fail inside dispatcher
    const offJobDuringDowntime = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: qCust._id,
      channelPhoneNumberId: 'PNID_SALON_CLOUD_1',
      recipientPhone: qCust.phone,
      jobType: 'one_to_one',
      scheduledAt: new Date(Date.now() - 1000),
      status: 'processing',
      attempts: 0,
      maxAttempts: 3,
      payload: { customText: 'Mid-downtime dispatch' },
    });
    const execOffRes = await executeClaimedScheduledJob(offJobDuringDowntime as any);
    assert.equal(execOffRes.error, 'CHANNEL_OFFBOARDED');
    const pausedDowntimeJob = await ScheduledMessage.findOne({ _id: offJobDuringDowntime._id, tenantId: tenant._id }).lean();
    assert.equal(pausedDowntimeJob?.status, 'paused');

    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_1',
          changes: [
            {
              field: 'account_update',
              value: {
                event: 'ACCOUNT_RECONNECTED',
                display_phone_number: '+919820010101',
              },
            },
          ],
        },
      ],
    });

    const tenantRecon = await Tenant.findById(tenant._id).lean();
    const reconCh = tenantRecon!.channels.find((c) => c.phoneNumberId === 'PNID_SALON_CLOUD_1')!;
    assert.equal(reconCh.status, 'CONNECTED');
    assert.equal(reconCh.offboardedAt, undefined);
    assert.equal(checkChannelCircuitBreaker(reconCh).canProceed, true);

    const resumedJob = await ScheduledMessage.findOne({ _id: queuedJob._id, tenantId: tenant._id }).lean();
    assert.equal(resumedJob?.status, 'pending', 'Paused job must auto-resume back to pending on ACCOUNT_RECONNECTED');
    assert.equal(resumedJob?.pausedReason, undefined);
    console.log('   ✅ Fix 3: ACCOUNT_OFFBOARDED & ACCOUNT_RECONNECTED job pause/resume verified');

    // ── FIX 4: Portfolio Tier, Display Name + /register & Marketing Messages API ──
    const capturedRequests: Array<{ method: string; url: string; body?: any }> = [];
    (axios as any).get = async (url: string, config?: any) => {
      capturedRequests.push({ method: 'GET', url: `${url}${config?.params ? `?${new URLSearchParams(config.params).toString()}` : ''}` });
      if (url.includes('graph.facebook.com/v27.0/PNID_SALON_CLOUD_1')) {
        return {
          data: {
            whatsapp_business_manager_messaging_limit: 'TIER_2K',
            verified_name: 'Meta 2026 Luxe Studio',
            name_status: 'APPROVED',
            new_name_status: 'NONE',
          },
        };
      }
      return origAxiosGet.apply(axios, [url, config] as any);
    };

    const portfolioRes = await httpJson(
      baseUrl,
      '/api/channels/PNID_SALON_CLOUD_1/portfolio-limit?force=1',
      { token: adminToken }
    );
    assert.equal(portfolioRes.status, 200);
    assert.equal(portfolioRes.data?.portfolioMessagingLimit, 'TIER_2K');
    assert.ok(
      capturedRequests.some(
        (r) =>
          r.method === 'GET' &&
          r.url.includes('graph.facebook.com/v27.0/PNID_SALON_CLOUD_1') &&
          r.url.includes('whatsapp_business_manager_messaging_limit')
      ),
      'Portfolio limit check must query Graph v27.0 whatsapp_business_manager_messaging_limit'
    );

    // capability webhook updates portfolio tier -> TIER_100K
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_1',
          changes: [
            {
              field: 'business_capability_update',
              value: {
                metadata: { phone_number_id: 'PNID_SALON_CLOUD_1' },
                max_daily_conversations_per_business: 100000,
              },
            },
          ],
        },
      ],
    });
    const afterCap = await Tenant.findById(tenant._id).lean();
    assert.equal(
      afterCap!.channels.find((c) => c.phoneNumberId === 'PNID_SALON_CLOUD_1')?.portfolioMessagingLimit,
      'TIER_100K'
    );

    // CoEx channel display name edit MUST be rejected 403
    const coexNameRes = await httpJson(baseUrl, '/api/channels/PNID_SALON_COEX_1/display-name', {
      method: 'PATCH',
      token: adminToken,
      body: { displayName: 'Should Fail CoEx' },
    });
    assert.equal(coexNameRes.status, 403);

    // Cloud API display name edit + phone_number_name_update webhook + POST /activate-display-name (/register)
    (axios as any).post = async (url: string, body?: any) => {
      capturedRequests.push({ method: 'POST', url, body });
      if (url.includes('/PNID_SALON_CLOUD_1/marketing_messages') && body?.template?.name === 'mm_err_131063') {
        throw Object.assign(new Error('MM API not enabled'), {
          response: { data: { error: { code: 131063, message: 'Marketing Messages API not eligible' } } },
        });
      }
      return { data: { success: true, messages: [{ id: `wamid.test.${Date.now()}` }] } };
    };

    const nameSubmitRes = await httpJson(baseUrl, '/api/channels/PNID_SALON_CLOUD_1/display-name', {
      method: 'PATCH',
      token: adminToken,
      body: { displayName: 'Tharo Bridal Studio' },
    });
    assert.equal(nameSubmitRes.status, 200);
    assert.equal(nameSubmitRes.data?.channel?.pendingDisplayName, 'Tharo Bridal Studio');
    assert.equal(nameSubmitRes.data?.channel?.newNameStatus, 'PENDING_REVIEW');

    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_1',
          changes: [
            {
              field: 'phone_number_name_update',
              value: {
                display_phone_number: '+919820010101',
                decision: 'APPROVED',
                requested_verified_name: 'Tharo Bridal Studio',
              },
            },
          ],
        },
      ],
    });
    const afterNameWebhook = await Tenant.findById(tenant._id).lean();
    assert.equal(
      afterNameWebhook!.channels.find((c) => c.phoneNumberId === 'PNID_SALON_CLOUD_1')?.newNameStatus,
      'APPROVED'
    );

    const activateRes = await httpJson(
      baseUrl,
      '/api/channels/PNID_SALON_CLOUD_1/activate-display-name',
      {
        method: 'POST',
        token: adminToken,
        body: { pin: '123456' },
      }
    );
    assert.equal(activateRes.status, 200);
    assert.equal(activateRes.data?.channel?.verifiedName, 'Tharo Bridal Studio');
    assert.ok(
      capturedRequests.some(
        (r) => r.method === 'POST' && r.url.includes('/PNID_SALON_CLOUD_1/register') && r.body?.pin === '123456'
      ),
      'Activating approved display name must call Graph POST /{phoneNumberId}/register with PIN'
    );

    // Marketing Messages API routing: default OFF uses /messages; opt-in ON uses /marketing_messages
    await MetaTemplate.create([
      {
        tenantId: tenant._id,
        wabaId: 'WABA_SALON_1',
        metaTemplateId: 'tmpl_festive_offer_1',
        name: 'festive_offer',
        language: 'en',
        category: 'MARKETING',
        status: 'APPROVED',
        bodyVariableCount: 0,
        components: [{ type: 'BODY', text: 'Festive offer available!' }],
      },
      {
        tenantId: tenant._id,
        wabaId: 'WABA_SALON_1',
        metaTemplateId: 'tmpl_mm_err_131063',
        name: 'mm_err_131063',
        language: 'en',
        category: 'MARKETING',
        status: 'APPROVED',
        bodyVariableCount: 0,
        components: [{ type: 'BODY', text: 'Error 131063 test' }],
      },
    ]);

    const oldCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Template Customer',
      phone: '+919820055501',
      lastChannelPhoneNumberId: 'PNID_SALON_CLOUD_1',
      lastMessageReceivedAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
    });

    capturedRequests.length = 0;
    await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: oldCust._id.toString(),
      channelId: 'salon_cloud_main',
      templateName: 'festive_offer',
      forceTemplate: true,
    });
    assert.ok(
      capturedRequests.some((r) => r.method === 'POST' && r.url.endsWith('/PNID_SALON_CLOUD_1/messages')),
      'Default marketingMessagesApiEnabled=false must send via /messages'
    );

    const enableMmRes = await httpJson(
      baseUrl,
      '/api/channels/PNID_SALON_CLOUD_1/marketing-messages',
      {
        method: 'PATCH',
        token: adminToken,
        body: { marketingMessagesApiEnabled: true },
      }
    );
    assert.equal(enableMmRes.status, 200);
    assert.equal(enableMmRes.data?.channel?.marketingMessagesApiEnabled, true);

    capturedRequests.length = 0;
    await sendWhatsAppSmartMessage({
      tenantId: tenant._id.toString(),
      customerId: oldCust._id.toString(),
      channelId: 'salon_cloud_main',
      templateName: 'festive_offer',
      forceTemplate: true,
    });
    assert.ok(
      capturedRequests.some(
        (r) =>
          r.method === 'POST' &&
          r.url.includes('graph.facebook.com/v27.0/PNID_SALON_CLOUD_1/marketing_messages')
      ),
      'Opted-in channel must send MARKETING templates via /marketing_messages'
    );

    await assert.rejects(
      () =>
        sendWhatsAppSmartMessage({
          tenantId: tenant._id.toString(),
          customerId: oldCust._id.toString(),
          channelId: 'salon_cloud_main',
          templateName: 'mm_err_131063',
          forceTemplate: true,
        }),
      /131063/
    );
    console.log('   ✅ Fix 4: Portfolio limit, Display Name + /register & Marketing Messages API verified');

    // ── FIX 5: Opt-In CoEx Personal Chat Privacy Filter ──────────────────────
    const existingCoexCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Existing Salon Client',
      phone: '+919820033301',
      lastChannelPhoneNumberId: 'PNID_SALON_COEX_1',
    });

    const privacyRes = await httpJson(baseUrl, '/api/channels/PNID_SALON_COEX_1/coex-privacy', {
      method: 'PATCH',
      token: adminToken,
      body: {
        coexSyncMode: 'existing_customers_only',
        coexExcludedPhones: ['+91 98200 33301', '919820033399'],
      },
    });
    assert.equal(privacyRes.status, 200);
    assert.equal(privacyRes.data?.channel?.coexSyncMode, 'existing_customers_only');
    assert.deepEqual(privacyRes.data?.channel?.coexExcludedPhones, ['+919820033301', '+919820033399']);

    // Unknown phone + excluded phone must NOT sync in smb_app_state_sync, history, or smb_message_echoes
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_COEX',
          changes: [
            {
              field: 'smb_app_state_sync',
              value: {
                metadata: { phone_number_id: 'PNID_SALON_COEX_1' },
                state_sync: [
                  {
                    type: 'contact',
                    action: 'add',
                    contact: { phone_number: '+919820044401', full_name: 'Personal Mom Contact' },
                  },
                ],
              },
            },
            {
              field: 'history',
              value: {
                metadata: { phone_number_id: 'PNID_SALON_COEX_1', phase: 2, progress: 100 },
                threads: [
                  {
                    id: '919820044401',
                    messages: [
                      {
                        id: 'wamid.personal.hist.1',
                        from: '919820044401',
                        type: 'text',
                        text: { body: 'Family groceries list' },
                        timestamp: String(Math.floor(Date.now() / 1000)),
                      },
                    ],
                  },
                ],
              },
            },
            {
              field: 'smb_message_echoes',
              value: {
                metadata: { phone_number_id: 'PNID_SALON_COEX_1' },
                message_echoes: [
                  {
                    id: 'wamid.personal.echo.excluded',
                    from: '919820010202',
                    to: '919820033301',
                    type: 'text',
                    text: { body: 'Personal chat on excluded phone' },
                  },
                  {
                    id: 'wamid.personal.echo.unknown',
                    from: '919820010202',
                    to: '919820044402',
                    type: 'text',
                    text: { body: 'Unknown personal peer' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    assert.equal(
      await Customer.findOne({ tenantId: tenant._id, phone: '+919820044401' }),
      null,
      'Unknown personal contact must not be created under existing_customers_only'
    );
    assert.equal(
      await Customer.findOne({ tenantId: tenant._id, phone: '+919820044402' }),
      null,
      'Unknown personal echo must not be created under existing_customers_only'
    );
    assert.equal(
      await Message.findOne({ tenantId: tenant._id, whatsappMessageId: 'wamid.personal.hist.1' }),
      null,
      'History for personal number must be filtered'
    );
    assert.equal(
      await Message.findOne({ tenantId: tenant._id, whatsappMessageId: 'wamid.personal.echo.excluded' }),
      null,
      'Echo for excluded phone must be filtered even if customer exists'
    );

    // Existing non-excluded customer MUST still receive echoes under existing_customers_only
    const nonExcludedExisting = await Customer.create({
      tenantId: tenant._id,
      name: 'Valid CoEx Client',
      phone: '+919820033355',
      lastChannelPhoneNumberId: 'PNID_SALON_COEX_1',
    });
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_COEX',
          changes: [
            {
              field: 'smb_message_echoes',
              value: {
                metadata: { phone_number_id: 'PNID_SALON_COEX_1' },
                message_echoes: [
                  {
                    id: 'wamid.coex.allowed.echo',
                    from: '919820010202',
                    to: '919820033355',
                    type: 'text',
                    text: { body: 'Allowed client follow-up' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    assert.ok(
      await Message.findOne({ tenantId: tenant._id, whatsappMessageId: 'wamid.coex.allowed.echo' }),
      'Existing non-excluded CRM customer echo must still sync'
    );
    assert.ok(existingCoexCust._id);
    assert.ok(nonExcludedExisting._id);
    console.log('   ✅ Fix 5: Opt-in CoEx Personal Chat Privacy filter verified');

    // ── FIX 6: Inline Pipo 24x7 <-> Human Mode + humanTakeoverMuteMinutes = 0 ──
    const pipoCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Pipo Mode Client',
      phone: '+919820066601',
      botMode: 'pipo',
      lastChannelPhoneNumberId: 'PNID_SALON_CLOUD_1',
      lastMessageReceivedAt: new Date(),
    });

    const toHumanRes = await httpJson(baseUrl, `/api/customers/${pipoCust._id}/bot-mode`, {
      method: 'PATCH',
      token: adminToken,
      body: { botMode: 'human' },
    });
    assert.equal(toHumanRes.status, 200);
    assert.equal(toHumanRes.data?.botMode, 'human');
    assert.equal(toHumanRes.data?.customer?.botMutedUntil, undefined);

    const lockedCustDoc = await Customer.findOne({ _id: pipoCust._id, tenantId: tenant._id }).lean();
    assert.equal(lockedCustDoc?.botMode, 'human');

    const freshTenant = await Tenant.findById(tenant._id);
    const aiBlockedRes = await handleAIAutoReply({
      tenant: freshTenant!,
      customer: lockedCustDoc as any,
      incomingText: 'What is the price of haircut?',
    });
    assert.equal(aiBlockedRes.replied, false);
    assert.match(aiBlockedRes.reason || '', /human/i);

    const toPipoRes = await httpJson(baseUrl, `/api/customers/${pipoCust._id}/bot-mode`, {
      method: 'PATCH',
      token: adminToken,
      body: { botMode: 'pipo' },
    });
    assert.equal(toPipoRes.status, 200);
    assert.equal(toPipoRes.data?.botMode, 'pipo');

    // Save humanTakeoverMuteMinutes = 0 via PUT /api/tenants/:slug/settings (no clamping to 5!)
    const muteZeroSaveRes = await httpJson(
      baseUrl,
      `/api/tenants/${tenant.slug}/settings`,
      {
        method: 'PUT',
        token: adminToken,
        body: {
          settings: {
            humanTakeoverMuteMinutes: 0,
          },
        },
      }
    );
    assert.equal(muteZeroSaveRes.status, 200);
    const tenantZeroCheck = await Tenant.findById(tenant._id).lean();
    assert.equal(tenantZeroCheck?.settings?.humanTakeoverMuteMinutes, 0, 'humanTakeoverMuteMinutes=0 must persist without clamping');

    // Restore coexSyncMode='all' temporarily for echo test, trigger echo -> sets botMode='human' indefinitely!
    await Tenant.updateOne(
      { _id: tenant._id, 'channels.phoneNumberId': 'PNID_SALON_COEX_1' },
      { $set: { 'channels.$.coexSyncMode': 'all', 'channels.$.coexExcludedPhones': [] } }
    );
    const coexZeroCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Zero Mute Client',
      phone: '+919820066602',
      botMode: 'pipo',
      lastChannelPhoneNumberId: 'PNID_SALON_COEX_1',
    });
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_COEX',
          changes: [
            {
              field: 'smb_message_echoes',
              value: {
                metadata: { phone_number_id: 'PNID_SALON_COEX_1' },
                message_echoes: [
                  {
                    id: 'wamid.zero.mute.echo',
                    from: '919820010202',
                    to: '919820066602',
                    type: 'text',
                    text: { body: 'Human takeover reply from phone' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const afterZeroEchoCust = await Customer.findOne({ _id: coexZeroCust._id, tenantId: tenant._id }).lean();
    assert.equal(afterZeroEchoCust?.botMode, 'human', 'Mute=0 CoEx echo must lock thread to botMode=human');
    assert.equal(afterZeroEchoCust?.botMutedUntil, undefined);

    // Backward-compatible POST /resume-bot must reset botMode back to 'pipo'
    const resumeRes = await httpJson(baseUrl, `/api/customers/${coexZeroCust._id}/resume-bot`, {
      method: 'POST',
      token: adminToken,
    });
    assert.equal(resumeRes.status, 200);
    assert.equal(resumeRes.data?.customer?.botMode, 'pipo');
    console.log('   ✅ Fix 6: Inline Pipo 24x7 <-> Human toggle & mute=0 indefinite pause verified');

    // ── FIX 7: Meta v27.0 Webhook Settings, Auto Voicemail & 131049/131066 Non-Opt-Out Guard ──
    assert.equal(
      isRetryableMetaError({ response: { status: 400, data: { error: { code: 131049 } } } }),
      false,
      '131049 must be non-retryable'
    );
    assert.equal(
      isRetryableMetaError({ response: { status: 400, data: { error: { code: 131066 } } } }),
      false,
      '131066 must be non-retryable'
    );

    const prevPostFn = (axios as any).post;
    (axios as any).post = async function (url: string, ...args: any[]) {
      if (String(url).includes('/PNID_SALON_CLOUD_1/marketing_messages')) {
        throw {
          response: {
            status: 400,
            data: { error: { code: 131066, message: 'Message suppressed by Meta quality/frequency cap' } },
          },
        };
      }
      return prevPostFn.call(axios, url, ...args);
    };

    try {
      await assert.rejects(
        () =>
          sendWhatsAppSmartMessage({
            tenantId: tenant._id.toString(),
            customerId: oldCust._id.toString(),
            channelId: 'salon_cloud_main',
            templateName: 'festive_offer',
            forceTemplate: true,
          }),
        /131066/
      );
    } finally {
      (axios as any).post = prevPostFn;
    }

    const after131066Tenant = await Tenant.findById(tenant._id).lean();
    const after131066Channel = after131066Tenant?.channels.find((c) => c.phoneNumberId === 'PNID_SALON_CLOUD_1');
    const after131066Cust = await Customer.findOne({ _id: oldCust._id, tenantId: tenant._id }).lean();
    assert.equal(after131066Channel?.circuitBreakerOpen, false, '131066 must NEVER trip channel circuit breaker');
    assert.equal(Boolean(after131066Cust?.optOut), false, '131066 must NEVER set customer optOut');

    // account_settings_update (WABA fallback via entry.id) & CALLING_VOICEMAIL_AUTO_ENABLED
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_SALON_CLOUD',
          changes: [
            {
              field: 'account_settings_update',
              value: {
                calling: { status: 'ENABLED', call_icon_visibility: 'DEFAULT' },
              },
            },
            {
              field: 'account_update',
              value: {
                phone_number: '919820010101',
                event: 'CALLING_VOICEMAIL_AUTO_ENABLED',
              },
            },
          ],
        },
        {
          id: 'WABA_UNKNOWN_999',
          changes: [
            {
              field: 'account_settings_update',
              value: { encryption_enabled: true },
            },
          ],
        },
      ],
    });
    const afterSettingsTenant = await Tenant.findById(tenant._id).lean();
    const afterSettingsChannel = afterSettingsTenant?.channels.find((c) => c.phoneNumberId === 'PNID_SALON_CLOUD_1');
    assert.equal(afterSettingsChannel?.circuitBreakerOpen, false, 'v27 settings/voicemail webhooks must not trip breaker');
    assert.equal(afterSettingsChannel?.healthStatus, 'active', 'CALLING_VOICEMAIL_AUTO_ENABLED keeps channel active');
    console.log('   ✅ Fix 7: Meta v27.0 account_settings_update, voicemail webhook & 131066 guard verified');

    console.log('\n🎉 ALL Meta 2026 & CoEx Parity tests PASSED cleanly!');
  } finally {
    (axios as any).get = origAxiosGet;
    (axios as any).post = origAxiosPost;
    await new Promise((r) => setTimeout(r, 150));
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

runTests().catch((err) => {
  console.error('❌ Test failure:', err);
  process.exit(1);
});
