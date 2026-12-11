import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p2-test-jwt-access-secret-32chars!!';
process.env.JWT_REFRESH_SECRET = 'p2-test-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p2-test-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p2-test-connector-key-32chars!!!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Membership from '../core/auth/Membership';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import MetaTemplate from '../core/templates/MetaTemplate';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import WebhookInbox from '../core/webhook/WebhookInbox';
import { DeveloperApiKey } from '../core/dev/DeveloperCredential';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { isWorkspaceBillingActive } from '../core/billing/subscriptionGuard';
import { sendWhatsAppSmartMessage } from '../core/messaging/smartInterceptor';
import { executeClaimedScheduledJob } from '../core/queue/dispatchEngine';
import { approveCampaign, resumeCampaign } from '../core/campaign/broadcastService';
import {
  enrollContactsInWorkflow,
  resumeWaitingWorkflows,
  triggerWorkflowsForEvent,
} from '../core/automation/workflowEngine';
import { handleAIAutoReply } from '../core/ai/aiReplyEngine';
import { processInboundWebhookInboxById, processWebhookPayload } from '../core/webhook/webhookRouter';
import { sweepCoexChannelHealthAndActivity } from '../core/messaging/coexOnboardingHelper';
import { INBOUND_WEBHOOK_QUEUE_NAME, enqueueInboundWebhookJob } from '../core/queue/bullmqQueues';
import { getVerticalManifest } from '../adapters/verticalRegistry';
import { initWeddingConnection, closeWeddingConnection } from '../wedding/db/weddingConnection';
import getWeddingAgencyModel from '../wedding/models/Agency';
import getWeddingUserModel from '../wedding/models/WeddingUser';
import getWeddingModelDef from '../wedding/models/Wedding';
import getHouseholdModel from '../wedding/models/Household';
import getInboundReplyModel from '../wedding/models/InboundReply';
import {
  backfillExistingWeddingAgenciesToCore,
  ensureWeddingAgencyForCoreTenant,
  findCoreWeddingTenantByPhoneNumberId,
  revokeWeddingUserFromCoreMembership,
  syncAgencyToCoreTenant,
  syncCoreTenantChannelsToWeddingAgency,
  syncWeddingUserToCoreMembership,
} from '../wedding/services/coreBridgeService';
import { resolveEffectiveWabaForWedding } from '../wedding/services/messagingOrchestrator';
import {
  invalidateWeddingPhoneCache,
  isWeddingPhoneNumberId,
  processWeddingInboundWebhook,
} from '../wedding/services/inboundReplyService';
import { disconnectRedis } from '../core/resilience/redisClient';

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
  console.log('🧪 Starting P2.1–P2.3 Scale, Coex Health, Multi-WABA & Wedding Consolidation Tests...');

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Promise.all([
    Tenant.syncIndexes(),
    User.syncIndexes(),
    Membership.syncIndexes(),
    Customer.syncIndexes(),
    Message.syncIndexes(),
    ScheduledMessage.syncIndexes(),
    MetaTemplate.syncIndexes(),
    DeveloperApiKey.syncIndexes(),
  ]);
  await initWeddingConnection();

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // ── P2.1: Subscription Lapse Gate ─────────────────────────────────────────
    assert.equal(
      isWorkspaceBillingActive({ slug: 'acme', active: true, subscriptionStatus: 'active', billingStatus: 'active' }),
      true
    );
    assert.equal(
      isWorkspaceBillingActive({ slug: 'trial', active: true, subscriptionStatus: 'trialing', billingStatus: 'active' }),
      true
    );
    assert.equal(
      isWorkspaceBillingActive({ slug: 'tharo-demo', active: true, subscriptionStatus: 'active', billingStatus: 'active' }),
      true
    );
    assert.equal(
      isWorkspaceBillingActive({ slug: 'lapsed', active: true, subscriptionStatus: 'past_due', billingStatus: 'past_due' }),
      false
    );
    assert.equal(
      isWorkspaceBillingActive({ slug: 'paused', active: true, subscriptionStatus: 'paused', billingStatus: 'past_due' }),
      false
    );

    const lapsedTenant: any = await Tenant.create({
      name: 'Lapsed Realty',
      slug: 'lapsed-realty-p2',
      vertical: 'broker_os',
      planTier: 'standard_pro',
      billingStatus: 'past_due',
      subscriptionStatus: 'past_due',
      channels: [
        {
          channelId: 'primary_coex',
          label: 'Primary Line',
          wabaId: 'WABA_LAPSED_1',
          phoneNumberId: 'PID_LAPSED_1',
          displayPhoneNumber: '+919820000111',
          accessToken: 'dummy-token',
          webhookVerifyToken: 'verify',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_1K',
          isDefault: true,
          assignedQueues: [],
          connectionMode: 'coexistence',
          status: 'PAYMENT_ISSUE',
          circuitBreakerReason: 'Meta 131042: Business payment method needed',
          healthStatus: 'needs_reauth',
          lastAppActivityAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
          connectedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        },
      ],
    });

    const lapsedCust: any = await Customer.create({
      tenantId: lapsedTenant._id,
      phone: '919811112222',
      name: 'Rohan Buyer',
      lastInboundAt: new Date(),
    });

    // 1. SmartInterceptor rejects lapsed sends cleanly
    await assert.rejects(
      () =>
        sendWhatsAppSmartMessage({
          tenantId: lapsedTenant._id.toString(),
          customerId: lapsedCust._id.toString(),
          customText: 'Hello!',
        }),
      (err: any) => err?.code === 'SUBSCRIPTION_LAPSED' || err?.status === 402
    );

    // 2. DispatchEngine pauses ScheduledMessage (+60m defer, never deletes/fails)
    const scheduledJob: any = await ScheduledMessage.create({
      tenantId: lapsedTenant._id,
      customerId: lapsedCust._id,
      recipientPhone: lapsedCust.phone,
      jobType: 'one_to_one',
      priority: 5,
      scheduledAt: new Date(Date.now() - 1000),
      status: 'processing',
      payload: { customText: 'Scheduled hello' },
      attempts: 0,
      maxAttempts: 3,
    });
    const prevScheduledMs = scheduledJob.scheduledAt.getTime();
    const jobRes = await executeClaimedScheduledJob(scheduledJob);
    assert.equal(jobRes.outcome, 'deferred');
    const reloadedJob: any = await ScheduledMessage.findOne({
      _id: scheduledJob._id,
      tenantId: lapsedTenant._id,
    }).lean();
    assert.equal(reloadedJob.status, 'pending');
    assert.ok(new Date(reloadedJob.scheduledAt).getTime() > prevScheduledMs + 30 * 60 * 1000);

    // 3. Workflow & AI auto-reply suppress gracefully on lapsed tenant
    const wfTriggered = await triggerWorkflowsForEvent(lapsedTenant._id.toString(), 'keyword_match', lapsedCust, {});
    assert.equal(wfTriggered, 0);
    await handleAIAutoReply({
      tenant: lapsedTenant,
      customer: lapsedCust,
      incomingText: 'Price?',
    });

    // 4. Developer API v1 write blocks with 402 SUBSCRIPTION_LAPSED
    const rawApiKey = 'tharo_live_p2_lapsed_test_key';
    const keyHash = crypto.createHash('sha256').update(rawApiKey).digest('hex');
    await DeveloperApiKey.create({
      tenantId: lapsedTenant._id,
      name: 'P2 Test Key',
      keyPrefix: rawApiKey.slice(0, 14),
      keyHash,
      scopes: ['messages:send', 'customers:read'],
      isRevoked: false,
    });
    const v1Blocked = await httpReq(
      baseUrl,
      'POST',
      '/api/v1/messages/send',
      { 'X-API-Key': rawApiKey },
      { phone: lapsedCust.phone, message: 'Ping' }
    );
    assert.equal(v1Blocked.status, 402);
    assert.equal(v1Blocked.data?.code, 'SUBSCRIPTION_LAPSED');

    // 5. Inbound webhooks STILL persist Customer Message even when subscription is past_due!
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_LAPSED_1',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'PID_LAPSED_1', display_phone_number: '+919820000111' },
                contacts: [{ wa_id: '919811112222', profile: { name: 'Rohan Buyer' } }],
                messages: [
                  {
                    id: 'wamid_lapsed_inbound_1',
                    from: '919811112222',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'Please call me' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const inboundSaved = await Message.findOne({
      tenantId: lapsedTenant._id,
      whatsappMessageId: 'wamid_lapsed_inbound_1',
    }).lean();
    assert.ok(inboundSaved, 'Inbound Meta webhook messages must still persist while lapsed');

    // ── P2.2: 14-Day Coex Health Sweep & Metadata Error 131042 ────────────────
    const activeTenant: any = await Tenant.create({
      name: 'Active Realty',
      slug: 'active-realty-p2',
      vertical: 'broker_os',
      planTier: 'standard_pro',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      channels: [
        {
          channelId: 'ch_waba_1',
          label: 'Desk 1',
          wabaId: 'WABA_SRC_1',
          phoneNumberId: 'PID_SRC_1',
          displayPhoneNumber: '+919820000201',
          accessToken: 'mock_tok_1',
          webhookVerifyToken: 'v1',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_1K',
          isDefault: true,
          assignedQueues: [],
          connectionMode: 'coexistence',
          lastAppActivityAt: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000),
          connectedAt: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000),
        },
        {
          channelId: 'ch_waba_2',
          label: 'Desk 2',
          wabaId: 'WABA_DST_2',
          phoneNumberId: 'PID_DST_2',
          displayPhoneNumber: '+919820000202',
          accessToken: 'mock_tok_2',
          webhookVerifyToken: 'v2',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_1K',
          isDefault: false,
          assignedQueues: [],
          connectionMode: 'coexistence',
        },
        {
          channelId: 'ch_waba_3',
          label: 'Desk 3',
          wabaId: 'WABA_DST_3',
          phoneNumberId: 'PID_DST_3',
          displayPhoneNumber: '+919820000203',
          accessToken: 'mock_tok_3',
          webhookVerifyToken: 'v3',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_1K',
          isDefault: false,
          assignedQueues: [],
          connectionMode: 'coexistence',
        },
      ],
    });

    const sweepRes = await sweepCoexChannelHealthAndActivity(new Date(), { force: true });
    assert.ok(sweepRes.warningCount >= 1, 'Expected Day 11 warning on 12d inactive Coex channel');
    assert.ok(sweepRes.criticalCount >= 1, 'Expected Day 14 critical on 15d inactive Coex channel');
    assert.ok(sweepRes.needsReauthCount >= 1, 'Expected needs_reauth count for channel flagged needs_reauth');

    const pwHash = await hashPassword('Password!234');
    const adminUser: any = await User.create({
      name: 'Realty Admin',
      email: 'admin.p2@example.com',
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      tenantId: lapsedTenant._id,
      isActive: true,
    });
    const adminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: 'TENANT_ADMIN',
      tenantId: lapsedTenant._id.toString(),
    });
    const metaRes = await httpReq(baseUrl, 'GET', `/api/tenants/${lapsedTenant.slug}/metadata`, {
      Authorization: `Bearer ${adminToken}`,
    });
    assert.equal(metaRes.status, 200);
    assert.equal(metaRes.data?.tenant?.subscriptionStatus, 'past_due');
    assert.equal(metaRes.data?.tenant?.billingStatus, 'past_due');
    assert.equal(metaRes.data?.tenant?.channels?.[0]?.status, 'PAYMENT_ISSUE');
    assert.equal(metaRes.data?.tenant?.channels?.[0]?.healthStatus, 'needs_reauth');
    assert.ok(metaRes.data?.tenant?.channels?.[0]?.lastAppActivityAt);

    // 6. Campaign approve/resume & workflow resume/enroll also enforce P2.1 lapse gate
    const pendingCamp: any = await BroadcastCampaign.create({
      tenantId: lapsedTenant._id,
      createdBy: adminUser._id,
      name: 'Lapsed Campaign Check',
      templateName: 'hello_world',
      status: 'pending_approval',
      scheduledAt: new Date(),
    });
    await assert.rejects(
      () => approveCampaign(String(pendingCamp._id), String(lapsedTenant._id)),
      (err: any) => err?.code === 'SUBSCRIPTION_LAPSED' || err?.status === 402
    );
    const pausedCamp: any = await BroadcastCampaign.create({
      tenantId: lapsedTenant._id,
      createdBy: adminUser._id,
      name: 'Paused Campaign Check',
      templateName: 'hello_world',
      status: 'paused',
      scheduledAt: new Date(),
    });
    await assert.rejects(
      () => resumeCampaign(String(pausedCamp._id), String(lapsedTenant._id)),
      (err: any) => err?.code === 'SUBSCRIPTION_LAPSED' || err?.status === 402
    );

    const lapsedWf: any = await Workflow.create({
      tenantId: lapsedTenant._id,
      name: 'Lapsed Workflow Check',
      enabled: true,
      nodes: [{ id: 'n1', type: 'trigger', label: 'Start', category: 'trigger', x: 0, y: 0 }],
      edges: [],
    });
    await WorkflowRun.create({
      tenantId: lapsedTenant._id,
      workflowId: lapsedWf._id,
      workflowName: lapsedWf.name,
      customerId: lapsedCust._id,
      status: 'waiting_reply',
      currentNodeId: 'n1',
    });
    const waitingResumed = await resumeWaitingWorkflows(String(lapsedTenant._id), lapsedCust, 'hi');
    assert.equal(waitingResumed, false, 'resumeWaitingWorkflows must not advance while workspace is past_due');
    await assert.rejects(
      () => enrollContactsInWorkflow(String(lapsedTenant._id), String(lapsedWf._id), [String(lapsedCust._id)]),
      (err: any) => err?.code === 'SUBSCRIPTION_LAPSED' || err?.status === 402
    );

    // ── P2.3: tharo_inbound_webhooks, Multi-WABA Cloning & Vertical Registry ──
    assert.equal(INBOUND_WEBHOOK_QUEUE_NAME, 'tharo_inbound_webhooks');
    const enqueuedWhenDisabled = await enqueueInboundWebhookJob('65f000000000000000000001');
    assert.equal(enqueuedWhenDisabled, false, 'BULLMQ_ENABLED=false must never enqueue to BullMQ');

    // Verify processInboundWebhookInboxById (BullMQ worker handler) claims and processes a WebhookInbox row
    const inboxDoc: any = await WebhookInbox.create({
      source: 'meta_whatsapp',
      tenantId: activeTenant._id,
      incomingPhoneNumberId: 'PID_SRC_1',
      rawPayload: {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WABA_SRC_1',
            changes: [
              {
                field: 'messages',
                value: {
                  metadata: { phone_number_id: 'PID_SRC_1', display_phone_number: '+919820000201' },
                  contacts: [{ wa_id: '919820000299', profile: { name: 'Aarav Lead' } }],
                  messages: [
                    {
                      id: 'wamid_inbox_worker_p2_1',
                      from: '919820000299',
                      timestamp: String(Math.floor(Date.now() / 1000)),
                      type: 'text',
                      text: { body: 'Send brochure please' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      },
    });
    await processInboundWebhookInboxById(String(inboxDoc._id));
    const processedInbox: any = await WebhookInbox.findById(inboxDoc._id).lean();
    assert.equal(processedInbox?.status, 'processed');
    const inboxSavedMsg = await Message.findOne({
      tenantId: activeTenant._id,
      whatsappMessageId: 'wamid_inbox_worker_p2_1',
    }).lean();
    assert.ok(inboxSavedMsg, 'WebhookInbox worker must persist message via processWebhookPayload');

    const srcTpl = await MetaTemplate.create({
      tenantId: activeTenant._id,
      vertical: 'broker_os',
      wabaId: 'WABA_SRC_1',
      metaTemplateId: 'meta_tpl_src_p2',
      name: 'site_visit_confirm_p2',
      displayName: 'Site Visit Confirm',
      language: 'en',
      category: 'UTILITY',
      status: 'APPROVED',
      components: [{ type: 'BODY', text: 'Your site visit is confirmed for {{1}}.' }],
    });

    const activeAdminToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: 'TENANT_ADMIN',
      tenantId: activeTenant._id.toString(),
    });
    const cloneRes = await httpReq(
      baseUrl,
      'POST',
      `/api/tenants/${activeTenant.slug}/templates/clone-wabas`,
      { Authorization: `Bearer ${activeAdminToken}` },
      {
        sourceWabaId: 'WABA_SRC_1',
        cloneToAllOtherWabas: true,
        templateIds: [srcTpl._id.toString()],
      }
    );
    assert.equal(cloneRes.status, 200);
    assert.equal(cloneRes.data?.migratedCount, 2);
    assert.deepEqual(cloneRes.data?.clonedTargetWabas?.sort(), ['WABA_DST_2', 'WABA_DST_3']);
    const clonedWaba2 = await MetaTemplate.findOne({ tenantId: activeTenant._id, wabaId: 'WABA_DST_2', name: 'site_visit_confirm_p2' }).lean();
    const clonedWaba3 = await MetaTemplate.findOne({ tenantId: activeTenant._id, wabaId: 'WABA_DST_3', name: 'site_visit_confirm_p2' }).lean();
    assert.ok(clonedWaba2 && clonedWaba3, 'Templates must exist in both target WABAs');

    // Also verify selective multi-target array (`targetWabaIds`)
    const selectiveCloneRes = await httpReq(
      baseUrl,
      'POST',
      `/api/tenants/${activeTenant.slug}/templates/clone-wabas`,
      { Authorization: `Bearer ${activeAdminToken}` },
      {
        sourceWabaId: 'WABA_SRC_1',
        targetWabaIds: ['WABA_DST_2'],
        templateIds: [srcTpl._id.toString()],
      }
    );
    assert.equal(selectiveCloneRes.status, 200);
    assert.deepEqual(selectiveCloneRes.data?.clonedTargetWabas, ['WABA_DST_2']);

    const fallbackManifest = getVerticalManifest('brand_new_future_os');
    assert.equal(fallbackManifest.id, 'general');
    assert.equal(fallbackManifest.adapter.verticalId, 'general');
    const weddingManifest = getVerticalManifest('wedding');
    assert.equal(weddingManifest.id, 'wedding');
    assert.ok(weddingManifest.resolveAppUrl('/').startsWith('https://'));

    // ── P2.3 Wedding OS Consolidation Bridge ──────────────────────────────────
    const Agency = getWeddingAgencyModel();
    const WeddingUser = getWeddingUserModel();
    const Wedding = getWeddingModelDef();
    const Household = getHouseholdModel();
    const InboundReply = getInboundReplyModel();

    const wedAgency = await Agency.create({
      name: 'Royal Celebrations Bridge',
      slug: 'royal-celebrations-p2',
      wabaConfig: {
        mode: 'agency_waba',
        brandName: 'Royal Celebrations',
        wabaId: 'WED_WABA_1',
        phoneNumberId: 'WED_PID_1',
        displayPhoneNumber: '+919820009999',
        accessToken: 'wed-raw-token',
        coExEnabled: true,
      },
      entitlements: {
        planType: 'pro_agency',
        eventCreditsRemaining: 10,
        maxActiveWeddings: 20,
        maxGuestsPerWedding: 500,
        enabledModules: ['bts', 'games', 'crew_pwa'],
        whatsappCreditBalance: 1000,
        updatedAt: new Date(),
      },
    });

    const syncedTenant = await syncAgencyToCoreTenant(wedAgency);
    assert.ok(syncedTenant, 'Core Tenant should be materialized from Wedding Agency');
    assert.equal(syncedTenant!.vertical, 'wedding');
    assert.equal(syncedTenant!.channels[0]?.phoneNumberId, 'WED_PID_1');

    const plannerUser = await WeddingUser.create({
      agencyId: wedAgency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Ananya Wedding Lead',
      email: 'ananya.wed.p2@example.com',
      phoneE164: '+919820008881',
      allowedWeddingIds: [],
    });
    await syncWeddingUserToCoreMembership(plannerUser, wedAgency);
    const corePlannerUser = await User.findOne({ email: 'ananya.wed.p2@example.com' }).lean();
    assert.ok(corePlannerUser);
    const corePlannerMembership = await Membership.findOne({
      userId: corePlannerUser!._id,
      tenantId: syncedTenant!._id,
    }).lean();
    assert.equal(corePlannerMembership?.role, 'owner');
    assert.equal(corePlannerMembership?.status, 'active');

    // Add a Core-only Wedding channel on syncedTenant and confirm inboundReplyService resolves it!
    syncedTenant!.channels.push({
      channelId: 'wed_core_coex',
      label: 'Host Coex Line',
      wabaId: 'WED_WABA_CORE_2',
      phoneNumberId: 'WED_PID_CORE_2',
      displayPhoneNumber: '+919820009998',
      accessToken: 'core-tok',
      webhookVerifyToken: 'verify',
      qualityRating: 'GREEN',
      messagingLimitTier: 'TIER_1K',
      isDefault: false,
      assignedQueues: [],
      connectionMode: 'coexistence',
    } as any);
    await syncedTenant!.save();
    await invalidateWeddingPhoneCache('WED_PID_CORE_2');

    const coreMatch = await findCoreWeddingTenantByPhoneNumberId('WED_PID_CORE_2');
    assert.ok(coreMatch && String(coreMatch.agency._id) === String(wedAgency._id));
    const isWedPid = await isWeddingPhoneNumberId('WED_PID_CORE_2');
    assert.equal(isWedPid, true);

    const wedDoc = await Wedding.create({
      agencyId: wedAgency._id,
      title: 'Arjun & Tara',
      coupleNames: { partner1: 'Arjun', partner2: 'Tara' },
      subdomainSlug: 'arjun-tara-p2',
      venueCity: 'Udaipur',
      community: 'hindu',
      isDemo: false,
      status: 'active',
      startDate: new Date(),
      endDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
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
    await Household.create({
      agencyId: wedAgency._id,
      weddingId: wedDoc._id,
      householdName: 'Sharma Family',
      primaryPhoneE164: '+919820007777',
      accessToken: 'shrm01_p2',
      members: [{ fullName: 'Vikram Sharma', isPrimaryContact: true }],
    });

    const wedWebhookRes = await processWeddingInboundWebhook({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WED_WABA_CORE_2',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'WED_PID_CORE_2', display_phone_number: '+919820009998' },
                contacts: [{ wa_id: '919820007777', profile: { name: 'Vikram Sharma' } }],
                messages: [
                  {
                    id: 'wamid_wed_bridge_inbound_1',
                    from: '919820007777',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'Yes attending with 3 guests!' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    assert.equal(wedWebhookRes.processedCount, 1);
    const savedReply = await InboundReply.findOne({ wamid: 'wamid_wed_bridge_inbound_1' }).lean();
    assert.ok(savedReply, 'Inbound reply routed via Core Tenant Wedding channel should persist in InboundReply');
    assert.equal(String(savedReply!.agencyId), String(wedAgency._id));

    // Bidirectional channel sync to Agency + outbound resolveEffectiveWabaForWedding + Core SSO Bearer auth
    await syncCoreTenantChannelsToWeddingAgency(syncedTenant!);
    const reloadedAgency = await Agency.findById(wedAgency._id).lean();
    assert.ok(
      reloadedAgency?.wabaPool?.some((p) => p.phoneNumberId === 'WED_PID_CORE_2'),
      'Core Tenant channels must sync into Agency.wabaPool for outbound Wedding schedulers'
    );
    const effectiveOutbound = resolveEffectiveWabaForWedding(reloadedAgency);
    assert.ok(
      effectiveOutbound.phoneNumberId === 'WED_PID_1' || effectiveOutbound.phoneNumberId === 'WED_PID_CORE_2'
    );

    const corePlannerToken = signAccessToken({
      userId: String(corePlannerUser!._id),
      email: corePlannerUser!.email,
      role: 'TENANT_ADMIN',
      tenantId: String(syncedTenant!._id),
    });
    const ssoPlannerRes = await httpReq(baseUrl, 'GET', '/api/wedding/planner/weddings', {
      Authorization: `Bearer ${corePlannerToken}`,
    });
    assert.equal(ssoPlannerRes.status, 200, 'Unified Core SSO JWT must authenticate Wedding planner APIs');
    assert.ok(Array.isArray(ssoPlannerRes.data?.weddings));

    // Journey A SaaS-provisioned Wedding Tenant -> ensureWeddingAgencyForCoreTenant + startup backfill
    const saasWedUser: any = await User.create({
      name: 'Karan Wedding Owner',
      email: 'karan.wed.owner@example.com',
      passwordHash: pwHash,
      role: 'TENANT_ADMIN',
      isActive: true,
    });
    const saasWedTenant: any = await Tenant.create({
      name: 'Karan Luxe Weddings',
      slug: 'karan-luxe-weddings-p2',
      vertical: 'wedding',
      planTier: 'enterprise',
      billingStatus: 'active',
      subscriptionStatus: 'active',
    });
    await Membership.create({ userId: saasWedUser._id, tenantId: saasWedTenant._id, role: 'owner', status: 'active' });
    const provisionedWed = await ensureWeddingAgencyForCoreTenant(saasWedTenant, saasWedUser);
    assert.ok(provisionedWed?.agency && provisionedWed?.weddingUser);
    assert.equal(String(provisionedWed!.agency.coreTenantId), String(saasWedTenant._id));

    const backfillStats = await backfillExistingWeddingAgenciesToCore();
    assert.ok(backfillStats.agenciesSynced >= 2);

    // Revoke wedding admin -> revokes Core Membership
    await revokeWeddingUserFromCoreMembership(wedAgency._id, plannerUser);
    const revokedMem = await Membership.findOne({
      userId: corePlannerUser!._id,
      tenantId: syncedTenant!._id,
    }).lean();
    assert.equal(revokedMem?.status, 'revoked');

    console.log('✅ All P2.1–P2.3 Scale, Coex Health, Multi-WABA & Wedding Consolidation Tests passed!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await closeWeddingConnection().catch(() => {});
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ P2 test failure:', err);
  process.exit(1);
});
