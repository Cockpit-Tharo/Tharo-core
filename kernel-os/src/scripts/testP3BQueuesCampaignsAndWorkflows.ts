import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'p3b-matrix-jwt-access-secret-32chars!';
process.env.JWT_REFRESH_SECRET = 'p3b-matrix-jwt-refresh-secret-32chars!';
process.env.PUBLIC_LINK_SECRET = 'p3b-matrix-public-link-secret-32chars!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'p3b-matrix-connector-key-32chars!!';
process.env.BULLMQ_ENABLED = 'false';
process.env.CRON_SECRET = 'p3b_test_cron_secret';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import Workflow from '../core/automation/Workflow';
import WorkflowRun from '../core/automation/WorkflowRun';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import {
  PRIORITY_QUEUE_NAME,
  BROADCAST_QUEUE_NAME,
  BULLMQ_DEFAULT_JOB_OPTIONS,
  BULLMQ_STREAM_EVENTS_MAXLEN,
  initBullMqQueues,
  isBullMqActive,
  closeBullMqQueues,
} from '../core/queue/bullmqQueues';
import { startBullMqWorkers, stopBullMqWorkers } from '../core/queue/bullmqWorkers';
import { processSingleScheduledMessageById } from '../core/queue/dispatchEngine';
import { acquireLock, releaseLock, disconnectRedis } from '../core/resilience/redisClient';
import {
  normalizeRateLimitIp,
  checkAudioTranscriptionRate,
  getAudioUsageTrackerSizeForTest,
} from '../core/resilience/rateLimiter';
import {
  createCampaign,
  getCampaignRetargetSegments,
} from '../core/campaign/broadcastService';
import {
  triggerWorkflowsForEvent,
  resumeDelayedWorkflowStep,
} from '../core/automation/workflowEngine';
import { scheduleAIAutoReply } from '../core/ai/aiReplyEngine';
import { closeRealtimeEventHub } from '../core/events/realtimeEventHub';

async function runTests() {
  console.log('🧪 Starting P3-B Queues, Dispatch, Campaigns, Workflows & Durable AI Reply Tests...');

  const origNodeEnv = process.env.NODE_ENV;
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // ── 1. BullMQ Stage 0 Toggle & Memory-Trimmed Queue Defaults ──
    assert.equal(PRIORITY_QUEUE_NAME, 'tharo_priority_transactional');
    assert.equal(BROADCAST_QUEUE_NAME, 'tharo_bulk_broadcast');
    assert.deepEqual(BULLMQ_DEFAULT_JOB_OPTIONS.removeOnComplete, { count: 50, age: 3600 });
    assert.deepEqual(BULLMQ_DEFAULT_JOB_OPTIONS.removeOnFail, { count: 100, age: 86400 });
    assert.equal(BULLMQ_STREAM_EVENTS_MAXLEN, 200);
    assert.equal(initBullMqQueues(), false, 'BullMQ disabled when BULLMQ_ENABLED=false');
    assert.equal(isBullMqActive(), false);
    assert.equal(startBullMqWorkers(processSingleScheduledMessageById), false);
    console.log('  1. BullMQ Stage 0 toggle, split queue names & memory trims verified.');

    // Seed tenant, admin user & customers
    const tenant = await Tenant.create({
      name: 'P3B Test Clinic',
      slug: 'p3b-test-clinic',
      whatsappNumber: '+919811122233',
      active: true,
      billingStatus: 'active',
      aiConfig: { enabled: true, replyDelaySeconds: 10 },
      channels: [
        {
          channelId: 'ch_p3b_1',
          label: 'Primary WA',
          phoneNumberId: 'PNID_P3B_1',
          displayPhoneNumber: '+919811122233',
          accessToken: 'mock_demo_token_p3b',
          wabaId: 'WABA_P3B_1',
          messagingLimitTier: 'TIER_250',
          dailyUniqueContacts24h: 248,
          dailyUniqueContactsResetAt: new Date(),
        },
      ],
    });

    const adminUser = await User.create({
      name: 'P3B Admin',
      email: 'p3b-admin@example.com',
      passwordHash: await hashPassword('Pass123!'),
      role: 'TENANT_ADMIN',
      tenantId: tenant._id,
      isActive: true,
    });
    const adminJwt = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: adminUser.role,
      tenantId: tenant._id.toString(),
    });

    const cust1 = await Customer.create({
      tenantId: tenant._id,
      phone: '+919811100001',
      name: 'Random Patient',
      tags: ['vip'],
      chatStatus: 'open',
      lastMessageReceivedAt: new Date(),
    });
    const cust2 = await Customer.create({
      tenantId: tenant._id,
      phone: '+919811100002',
      name: 'Second Patient',
      tags: ['vip'],
      chatStatus: 'open',
      lastMessageReceivedAt: new Date(),
    });

    // ── 2. Unified Dispatch Executor, Cron Lock & Rate Limiter ──
    const pausedCamp = await BroadcastCampaign.create({
      tenantId: tenant._id,
      createdBy: adminUser._id,
      name: 'Paused Campaign',
      templateName: 'promo_offer',
      status: 'paused',
      totalRecipients: 1,
      scheduledAt: new Date(),
    });
    const pausedJob = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: cust1._id,
      campaignId: pausedCamp._id,
      recipientPhone: cust1.phone,
      jobType: 'broadcast',
      priority: 5,
      scheduledAt: new Date(Date.now() - 1000),
      status: 'pending',
      payload: { templateName: 'promo_offer' },
    });
    await processSingleScheduledMessageById(pausedJob._id.toString());
    const afterPaused = await ScheduledMessage.findOne({ _id: pausedJob._id, tenantId: tenant._id }).lean();
    assert.equal(afterPaused?.status, 'pending', 'Paused campaign job deferred via shared executor');
    assert.equal(afterPaused?.lockedAt, undefined, 'lockedAt cleared on deferred job');

    const cancelledCamp = await BroadcastCampaign.create({
      tenantId: tenant._id,
      createdBy: adminUser._id,
      name: 'Cancelled Campaign',
      templateName: 'promo_offer',
      status: 'cancelled',
      totalRecipients: 1,
      scheduledAt: new Date(),
    });
    const cancelledJob = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: cust1._id,
      campaignId: cancelledCamp._id,
      recipientPhone: cust1.phone,
      jobType: 'broadcast',
      priority: 5,
      scheduledAt: new Date(Date.now() - 1000),
      status: 'pending',
      payload: { templateName: 'promo_offer' },
    });
    await processSingleScheduledMessageById(cancelledJob._id.toString());
    const afterCancelled = await ScheduledMessage.findOne({ _id: cancelledJob._id, tenantId: tenant._id }).lean();
    assert.equal(afterCancelled?.status, 'cancelled', 'Cancelled campaign job marked cancelled via shared executor');

    // Reminder job via unified executor
    const remJob = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: cust1._id,
      recipientPhone: cust1.phone,
      jobType: 'reminder',
      priority: 1,
      scheduledAt: new Date(Date.now() - 1000),
      status: 'pending',
      payload: { reminderText: 'Call patient back' },
    });
    await processSingleScheduledMessageById(remJob._id.toString());
    const afterRem = await ScheduledMessage.findOne({ _id: remJob._id, tenantId: tenant._id }).lean();
    assert.equal(afterRem?.status, 'sent', 'Reminder job executed via shared executor');

    // Cron dispatch lock prevents overlapping runs
    const heldCronLock = await acquireLock('cron:dispatch', 30);
    assert.ok(heldCronLock);
    const lockedCronRes = await fetch(`${baseUrl}/api/cron/dispatch`, {
      method: 'POST',
      headers: { Authorization: 'Bearer p3b_test_cron_secret' },
    });
    assert.equal(lockedCronRes.status, 200);
    const lockedCronBody: any = await lockedCronRes.json();
    assert.equal(lockedCronBody.status, 'skipped_locked', 'Overlapping cron dispatch skipped via distributed lock');
    await releaseLock('cron:dispatch', heldCronLock!);

    // Null-locked stale processing job recovery via cron
    const nullLockedJob = await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: cust1._id,
      recipientPhone: cust1.phone,
      jobType: 'reminder',
      priority: 1,
      scheduledAt: new Date(Date.now() + 60_000),
      status: 'processing',
      payload: { reminderText: 'Recovered null lock' },
    });
    const cronRes = await fetch(`${baseUrl}/api/cron/dispatch`, {
      method: 'POST',
      headers: { Authorization: 'Bearer p3b_test_cron_secret' },
    });
    assert.equal(cronRes.status, 200);
    const recoveredDoc = await ScheduledMessage.findOne({ _id: nullLockedJob._id, tenantId: tenant._id }).lean();
    assert.equal(recoveredDoc?.status, 'pending', 'Stale processing job with null lockedAt recovered to pending');

    // Rate limiter IPv6 normalization & audioUsageTracker bounded cap
    assert.equal(normalizeRateLimitIp('::ffff:192.168.1.10'), '192.168.1.10');
    assert.equal(normalizeRateLimitIp('2001:db8:85a3:0:0:8a2e:370:7334'), '2001:db8:85a3:0::/64');
    for (let i = 0; i < 2050; i++) {
      await checkAudioTranscriptionRate(`91999900${i}`);
    }
    assert.ok(
      getAudioUsageTrackerSizeForTest() <= 2000,
      `audioUsageTracker bounded <= 2000 (actual=${getAudioUsageTrackerSizeForTest()})`
    );
    console.log('  2. Unified dispatch executor, cron lock, null-lock recovery & rateLimiter verified.');

    // ── 3. Broadcast Tier Remaining Capacity, Retarget clickedAt & Campaign Router Guards ──
    // Tenant has TIER_250 with 248 used -> remaining = 2; 3 recipients must fail
    await assert.rejects(
      () =>
        createCampaign({
          tenantId: tenant._id.toString(),
          createdBy: adminUser._id.toString(),
          name: 'Over Remaining Quota',
          templateName: 'promo_offer',
          segmentFilters: { excludeOptedOut: true },
          csvRecipients: [
            { phone: '+919811100011', name: 'A' },
            { phone: '+919811100012', name: 'B' },
            { phone: '+919811100013', name: 'C' },
          ],
          scheduledAt: new Date(Date.now() + 60_000),
        }),
      /remaining daily WhatsApp tier capacity/
    );

    // 2 recipients succeeds via chunked Customer.bulkWrite
    const validCamp = await createCampaign({
      tenantId: tenant._id.toString(),
      createdBy: adminUser._id.toString(),
      name: 'Within Remaining Quota',
      templateName: 'promo_offer',
      segmentFilters: { excludeOptedOut: true },
      csvRecipients: [
        { phone: '+919811100021', name: 'Bulk One' },
        { phone: '+919811100022', name: 'Bulk Two' },
      ],
      scheduledAt: new Date(Date.now() + 60_000),
    });
    assert.equal(validCamp.totalRecipients, 2);

    // Retarget clickedAt field fix
    const clickedCamp = await BroadcastCampaign.create({
      tenantId: tenant._id,
      createdBy: adminUser._id,
      name: 'Click Test Camp',
      templateName: 'promo_offer',
      status: 'completed',
      totalRecipients: 1,
      scheduledAt: new Date(),
    });
    await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: cust2._id,
      campaignId: clickedCamp._id,
      recipientPhone: cust2.phone,
      jobType: 'broadcast',
      scheduledAt: new Date(),
      status: 'sent',
      deliveryStatus: 'read',
      clickedAt: new Date(),
      payload: { templateName: 'promo_offer' },
    });
    const segs = await getCampaignRetargetSegments(clickedCamp._id.toString(), tenant._id.toString());
    const btnSeg = segs.segments.find((s) => s.key === 'button_clicked');
    assert.ok(btnSeg && btnSeg.customerIds.includes(cust2._id.toString()), 'button_clicked retarget reads clickedAt');

    // Campaign router ObjectId guard + dynamicRules preview
    const badHistRes = await fetch(`${baseUrl}/api/campaigns/customer/not-an-objectid/history`, {
      headers: { Authorization: `Bearer ${adminJwt}` },
    });
    assert.equal(badHistRes.status, 400, 'Invalid customerId rejected with 400');

    const dynPrevRes = await fetch(`${baseUrl}/api/campaigns/preview-audience`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminJwt}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tenantId: tenant._id.toString(),
        segmentFilters: {
          excludeOptedOut: true,
          dynamicRules: {
            logic: 'AND',
            conditions: [{ field: 'tags', operator: 'equals', value: 'vip' }],
          },
        },
      }),
    });
    assert.equal(dynPrevRes.status, 200);
    const dynPrevBody: any = await dynPrevRes.json();
    assert.equal(dynPrevBody.audienceSize, 2, 'dynamicRules honored in /preview-audience');
    console.log('  3. Bulk CSV upsert, remaining tier quota, retarget clickedAt & router guards verified.');

    // ── 4. Workflow Engine (low_stock safety, lifetime step cap, prod sim_pay block) & Durable AI Reply ──
    const lowStockWf = await Workflow.create({
      tenantId: tenant._id,
      name: 'Low Stock Alert',
      enabled: true,
      triggerType: 'low_stock',
      nodes: [
        { id: 'n_trig', type: 'trigger_low_stock', category: 'trigger', label: 'Low Stock', config: {} },
      ],
      edges: [],
    });
    const triggeredLowStock = await triggerWorkflowsForEvent(tenant._id.toString(), 'low_stock', null, {
      itemName: 'Gloves',
    });
    assert.equal(triggeredLowStock, 1);
    const lowStockRun = await WorkflowRun.findOne({ workflowId: lowStockWf._id }).lean<any>();
    assert.ok(lowStockRun);
    assert.notEqual(
      String(lowStockRun!.customerId),
      cust1._id.toString(),
      'low_stock must NEVER hijack a random Customer record'
    );
    assert.equal(
      (lowStockRun!.steps[0] as any)?.variablesSnapshot,
      undefined,
      'variablesSnapshot omitted from executed workflow steps'
    );

    // Lifetime step cap across resumptions
    const loopWf = await Workflow.create({
      tenantId: tenant._id,
      name: 'Lifetime Cap Workflow',
      enabled: true,
      triggerType: 'manual',
      nodes: [
        { id: 'n1', type: 'trigger_manual', category: 'trigger', label: 'Start', config: {} },
        { id: 'n2', type: 'add_tag', category: 'crm', label: 'Tag', config: { tagName: 'looped' } },
      ],
      edges: [{ id: 'e1', source: 'n1', target: 'n2' }],
    });
    const cappedRun = await WorkflowRun.create({
      tenantId: tenant._id,
      workflowId: loopWf._id,
      workflowName: loopWf.name,
      customerId: cust1._id,
      customerName: cust1.name,
      customerPhone: cust1.phone,
      triggerEvent: 'manual',
      status: 'scheduled_delay',
      currentNodeId: 'n2',
      totalStepsCount: 100,
      variables: {},
      steps: [],
    });
    await resumeDelayedWorkflowStep(cappedRun._id.toString(), 'n2');
    const afterCap = await WorkflowRun.findById(cappedRun._id).lean<any>();
    assert.equal(afterCap?.status, 'failed', 'Lifetime step cap >= 100 halts resumed workflow run');
    assert.match(String(afterCap?.errorMessage || ''), /Infinite loop guard/);

    // Production collect_payment must NOT send fake https://tharo.in/pay/sim_* links
    process.env.NODE_ENV = 'production';
    const payWf = await Workflow.create({
      tenantId: tenant._id,
      name: 'Prod Payment Guard',
      enabled: true,
      triggerType: 'custom_event',
      nodes: [
        { id: 'p_trig', type: 'trigger_custom_event', category: 'trigger', label: 'Event', config: { customEventKey: 'need_pay' } },
        { id: 'p_pay', type: 'collect_payment', category: 'connectors', label: 'Pay', config: { provider: 'cashfree', amount: '500' } },
      ],
      edges: [{ id: 'pe1', source: 'p_trig', target: 'p_pay' }],
    });
    await triggerWorkflowsForEvent(tenant._id.toString(), 'custom_event', cust1, { customEventKey: 'need_pay' });
    const payRun = await WorkflowRun.findOne({ workflowId: payWf._id }).lean<any>();
    assert.equal(payRun?.status, 'failed', 'collect_payment fails closed in production instead of sending fake sim_ link');
    process.env.NODE_ENV = origNodeEnv;

    // Durable debounced AI auto-reply persists & coalesces in ScheduledMessage
    scheduleAIAutoReply({ tenant, customer: cust2, incomingText: 'Hi there' });
    await new Promise((r) => setTimeout(r, 120));
    scheduleAIAutoReply({ tenant, customer: cust2, incomingText: 'What are your timings?' });
    await new Promise((r) => setTimeout(r, 120));
    const aiJobs = await ScheduledMessage.find({
      tenantId: tenant._id,
      customerId: cust2._id,
      jobType: 'ai_auto_reply',
      status: 'pending',
    }).lean();
    assert.equal(aiJobs.length, 1, 'Consecutive inbound texts coalesce into ONE durable ai_auto_reply job');
    assert.deepEqual(aiJobs[0].payload?.aiReplyContext?.texts, ['Hi there', 'What are your timings?']);
    console.log('  4. Workflow low_stock safety, lifetime step cap, prod sim_pay block & durable AI reply verified.');

    console.log('✅ All P3-B tests passed!');
  } finally {
    process.env.NODE_ENV = origNodeEnv;
    await stopBullMqWorkers();
    await closeBullMqQueues();
    await closeRealtimeEventHub();
    await disconnectRedis();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ P3-B test failed:', err);
    process.exit(1);
  });
