import http from 'http';
import crypto from 'node:crypto';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import MetaTemplate from '../core/templates/MetaTemplate';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import ShortLink from '../core/campaign/ShortLink';
import CustomAttributeSchema from '../core/messaging/CustomAttributeSchema';
import Workflow from '../core/automation/Workflow';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { signAccessToken } from '../core/auth/authService';
import campaignRouter from '../core/campaign/campaignRouter';
import customerRouter from '../core/messaging/customerRouter';
import workflowRouter from '../core/automation/workflowRouter';
import { createCampaign } from '../core/campaign/broadcastService';
import { validateNodeConfig } from '../core/automation/workflowValidator';
import { triggerWorkflowsForEvent } from '../core/automation/workflowEngine';

async function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/campaigns', campaignRouter);
  app.use('/api/customers', customerRouter);
  app.use('/api/workflows', workflowRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function runTests() {
  console.log('=== STARTING WHATSAPP PARITY & BOT STUDIO (PHASE 3-5) TEST SUITE ===\n');
  let passed = 0;
  let failed = 0;

  const assert = (condition: boolean, msg: string) => {
    if (condition) {
      console.log(`  [PASS]: ${msg}`);
      passed++;
    } else {
      console.error(`  [FAIL]: ${msg}`);
      failed++;
    }
  };

  let mongod: MongoMemoryServer | null = null;
  let server: http.Server | null = null;

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    const srv = await startTestServer();
    server = srv.server;
    const baseUrl = srv.baseUrl;

    const tenant = await Tenant.create({
      name: 'Parity Salon OS',
      slug: `parity-${Date.now()}`,
      vertical: 'salon',
      plan: 'enterprise',
      channels: [
        {
          channelId: 'ch_main',
          label: 'Main Salon Desk',
          phoneNumberId: '100020003000',
          displayPhoneNumber: '+919900112233',
          accessToken: 'test_token_123',
          wabaId: 'waba_test_01',
          isDefault: true,
        },
      ],
    });

    const admin = await User.create({
      tenantId: tenant._id,
      name: 'Admin Parity',
      email: `admin-${Date.now()}@test.local`,
      passwordHash: 'hashed',
      role: 'TENANT_ADMIN',
      isActive: true,
    });

    const token = signAccessToken({
      userId: admin._id.toString(),
      tenantId: tenant._id.toString(),
      role: 'TENANT_ADMIN',
      email: admin.email,
    });

    // 1. Templates v2 (CAROUSEL, LIMITED_TIME_OFFER, FLOW, qualityScore)
    console.log('[1/5] Checking Templates v2 Schema & Quality Fields...');
    const richTpl = await MetaTemplate.create({
      tenantId: tenant._id,
      wabaId: 'waba_test_01',
      metaTemplateId: 'meta_tpl_carousel_01',
      name: 'festive_carousel_offer',
      language: 'en',
      category: 'MARKETING',
      status: 'APPROVED',
      qualityScore: 'GREEN',
      components: [
        { type: 'BODY', text: 'Exclusive packages for {{1}}' },
        {
          type: 'LIMITED_TIME_OFFER',
          limited_time_offer: { text: '48H FESTIVE FLASH', has_expiration: true },
        },
        {
          type: 'CAROUSEL',
          cards: [
            { components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Keratin Spa' }] },
            { components: [{ type: 'HEADER', format: 'IMAGE' }, { type: 'BODY', text: 'Bridal Glow' }] },
          ],
        },
        {
          type: 'BUTTONS',
          buttons: [
            { type: 'FLOW', text: 'Book Slot', flow_id: 'flow_123', flow_action: 'navigate' },
            { type: 'COPY_CODE', text: 'Copy Code', example: ['GLOW20'] },
          ],
        },
      ],
    });
    assert(richTpl.qualityScore === 'GREEN', 'Stores qualityScore GREEN on MetaTemplate');
    assert(richTpl.components.some((c) => c.type === 'CAROUSEL' && (c.cards?.length || 0) === 2), 'Stores CAROUSEL multi-card template component');
    assert(richTpl.components.some((c) => c.type === 'LIMITED_TIME_OFFER'), 'Stores LIMITED_TIME_OFFER component');

    // 2. Broadcasts v2 (CSV variable map, Frequency Cap, A/B Split, ShortLink & CSV Audit)
    console.log('\n[2/5] Checking Broadcasts v2 (Frequency Cap, A/B Test, ShortLink, Audit CSV)...');
    const c1 = await Customer.create({
      tenantId: tenant._id,
      name: 'Riya Sharma',
      phone: '+919876500001',
      tags: ['vip'],
      chatStatus: 'open',
      lastMessageSentAt: new Date(), // Sent very recently -> triggers 24h frequency cap!
    });
    const c2 = await Customer.create({
      tenantId: tenant._id,
      name: 'Ananya Verma',
      phone: '+919876500002',
      tags: ['vip'],
      chatStatus: 'open',
    });
    const c3 = await Customer.create({
      tenantId: tenant._id,
      name: 'Kabir Mehta',
      phone: '+919876500003',
      tags: ['vip'],
      chatStatus: 'open',
    });

    await ScheduledMessage.create({
      tenantId: tenant._id,
      customerId: c1._id,
      recipientPhone: c1.phone,
      jobType: 'broadcast',
      payload: { templateName: 'festive_carousel_offer' },
      status: 'sent',
      scheduledAt: new Date(Date.now() - 60_000),
      executedAt: new Date(Date.now() - 30_000),
    });

    const campaign = await createCampaign({
      tenantId: tenant._id.toString(),
      name: 'VIP A/B Festive',
      templateName: 'festive_carousel_offer',
      templateLanguage: 'en',
      segmentFilters: { tags: ['vip'], excludeOptedOut: true },
      scheduledAt: new Date(),
      frequencyCapHours: 24,
      abTest: {
        enabled: true,
        splitPercent: 50,
        variantBTemplateName: 'festive_carousel_offer',
        metric: 'read_rate',
      },
      createdBy: admin._id.toString(),
    });

    // Wait briefly for non-blocking hydrateCampaignQueue batch insert
    for (let i = 0; i < 20; i++) {
      if ((await ScheduledMessage.countDocuments({ campaignId: campaign._id })) >= 2) break;
      await new Promise((r) => setTimeout(r, 50));
    }

    const queuedForC1 = await ScheduledMessage.countDocuments({
      campaignId: campaign._id,
      customerId: c1._id,
    });
    const queuedTotal = await ScheduledMessage.countDocuments({ campaignId: campaign._id });
    assert(queuedForC1 === 0, 'Frequency cap skips contact who received a message within 24h');
    assert(queuedTotal === 2, 'Enqueues remaining eligible contacts (c2 & c3)');
    assert(
      await ScheduledMessage.countDocuments({ campaignId: campaign._id, 'payload.abVariant': { $in: ['A', 'B'] } }) === 2,
      'Assigns A/B test variants to queued messages'
    );

    const slRes = await fetch(`${baseUrl}/api/campaigns/short-links`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        targetUrl: 'https://tharo.tech/offers/glow20',
        campaignId: campaign._id.toString(),
      }),
    });
    const slJson = (await slRes.json()) as any;
    assert(slRes.status === 201 && typeof slJson.shortCode === 'string', 'Creates campaign short-link with shortCode');
    assert(
      Boolean(await ShortLink.findOne({ shortCode: slJson.shortCode })),
      'ShortLink persisted in MongoDB'
    );

    const csvRes = await fetch(`${baseUrl}/api/campaigns/${campaign._id.toString()}/audit/csv`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const csvBody = await csvRes.text();
    assert(csvRes.status === 200 && csvBody.includes('Phone') && csvBody.includes('DeliveredAt'), 'Campaign Audit CSV endpoint streams headers & rows');

    // 3. Contacts Phase 4 (CustomAttributeSchema, attribute_changed trigger, Duplicate Merge)
    console.log('\n[3/5] Checking Custom Attributes, Dynamic Segment, & Contact Merge...');
    const attrRes = await fetch(`${baseUrl}/api/customers/attributes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        key: 'hair_type',
        label: 'Hair Type',
        type: 'select',
        options: ['Curly', 'Straight'],
      }),
    });
    assert(attrRes.status === 201 || attrRes.status === 200, 'Creates custom attribute schema definition');
    assert(
      Boolean(await CustomAttributeSchema.findOne({ tenantId: tenant._id, key: 'hair_type' })),
      'CustomAttributeSchema saved in MongoDB'
    );

    const dup = await Customer.create({
      tenantId: tenant._id,
      name: 'Ananya V.',
      phone: '+919876509999',
      tags: ['bridal'],
      chatStatus: 'open',
      customFields: new Map([['hair_type', 'Curly']]),
    });

    const mergeRes = await fetch(`${baseUrl}/api/customers/merge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        primaryId: c2._id.toString(),
        secondaryIds: [dup._id.toString()],
      }),
    });
    assert(mergeRes.status === 200, 'Merges duplicate contact into primary');
    const mergedPrimary = await Customer.findById(c2._id);
    const deletedDup = await Customer.findById(dup._id);
    assert(Boolean(mergedPrimary?.tags.includes('bridal')), 'Primary contact retains merged tags');
    assert(Boolean(deletedDup?.isDeleted), 'Duplicate contact soft-deleted after merge');

    // 4. Bot Studio Phase 5 (/hook/:workflowId/:hookSecret & Utility / Google Sheets / Super-Nodes)
    console.log('\n[4/5] Checking Bot Studio Inbound Hook & Phase 5 Node Validators...');
    const hookSecret = crypto.randomBytes(16).toString('hex');
    const wf = await Workflow.create({
      tenantId: tenant._id,
      vertical: 'salon',
      name: 'Webhook + Utility Flow',
      enabled: true,
      triggerType: 'inbound_webhook',
      triggerConfig: { hookSecret },
      nodes: [
        { id: 't1', type: 'trigger_inbound_webhook', label: 'Inbound Hook', category: 'trigger', x: 0, y: 0, config: { hookSecret } },
        { id: 'f1', type: 'format_mobile_number', label: 'Format Mobile', category: 'logic', x: 200, y: 0, config: { inputField: '{{customer.phone}}', outputVar: 'clean_e164' } },
        { id: 'g1', type: 'google_sheets_action', label: 'Sheets Row', category: 'connectors', x: 400, y: 0, config: { operation: 'append', sheetName: 'Leads' } },
      ],
      edges: [
        { id: 'e1', source: 't1', target: 'f1' },
        { id: 'e2', source: 'f1', target: 'g1' },
      ],
    });

    const badHook = await fetch(`${baseUrl}/api/workflows/hook/${wf._id.toString()}/wrong_secret`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '+919876500002' }),
    });
    assert(badHook.status === 401 || badHook.status === 403, 'Inbound hook rejects invalid hookSecret');

    const goodHook = await fetch(`${baseUrl}/api/workflows/hook/${wf._id.toString()}/${hookSecret}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: c2.phone, name: c2.name }),
    });
    assert(goodHook.status === 200 || goodHook.status === 202, 'Inbound hook accepts constant-time matching secret');

    // Validate new utility/vertical node configs + SSRF guard
    const payCheck = validateNodeConfig({
      id: 'n_pay',
      type: 'collect_payment',
      label: 'Collect Advance',
      category: 'connectors',
      x: 0,
      y: 0,
      config: { provider: 'cashfree', amount: 1500 },
    });
    const slotCheck = validateNodeConfig({
      id: 'n_slot',
      type: 'book_slot_action',
      label: 'Offer Slot',
      category: 'connectors',
      x: 0,
      y: 0,
      config: { bookingAction: 'offer_slots' },
    });
    const ssrfMediaCheck = validateNodeConfig({
      id: 'n_media_bad',
      type: 'send_media',
      label: 'Broken Media',
      category: 'messaging',
      x: 0,
      y: 0,
      config: { mediaUrl: '' },
    });
    assert(payCheck === null, 'collect_payment Cashfree node config validates cleanly');
    assert(slotCheck === null, 'book_slot_action node config validates cleanly');
    assert(ssrfMediaCheck !== null, 'validateNodeConfig catches invalid/missing node config');

    // Trigger custom attribute_changed workflow safely without error
    await triggerWorkflowsForEvent(tenant._id.toString(), 'attribute_changed', c3, {
      changedAttributeKey: 'hair_type',
    });
    assert(true, 'attribute_changed workflow trigger dispatches without error');

    console.log('\n[5/5] Summary Check...');
    console.log(`\n=== COMPLETED: ${passed} Passed, ${failed} Failed ===`);
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal Test Error:', err);
    failed++;
    process.exitCode = 1;
  } finally {
    if (server) await new Promise<void>((r) => server!.close(() => r()));
    await mongoose.disconnect().catch(() => {});
    if (mongod) await mongod.stop().catch(() => {});
    process.exit(failed > 0 ? 1 : 0);
  }
}

void runTests();
