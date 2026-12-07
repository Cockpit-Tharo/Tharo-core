import http from 'http';
import express from 'express';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import MetaTemplate from '../core/templates/MetaTemplate';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { isSafeWebhookUrl } from '../core/webhook/outboundWebhookService';
import { encryptSecret, isEncryptedSecret, resolveChannelAccessToken } from '../core/security/secretCrypto';
import { processWebhookPayload } from '../core/webhook/webhookRouter';
import { getCampaignAudit } from '../core/campaign/broadcastService';
import { sendWhatsAppSmartMessage } from '../core/messaging/smartInterceptor';
import whatsappCallingRouter from '../core/messaging/whatsappCallingRouter';
import customerRouter from '../core/messaging/customerRouter';
import { ensureTenantCreditWalletsInitialized } from '../core/wallet/walletService';
import { signAccessToken } from '../core/auth/authService';

async function startTestServer(): Promise<{ server: http.Server; baseUrl: string }> {
  const app = express();
  app.use(express.json());
  app.use('/api/whatsapp-calling', whatsappCallingRouter);
  app.use('/api/customers', customerRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address() as { port: number };
  return { server, baseUrl: `http://127.0.0.1:${addr.port}` };
}

async function runTests() {
  console.log('=== STARTING WHATSAPP HARDENING & PARITY (PHASE 0-2) TEST SUITE ===\n');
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
  let testServer: http.Server | null = null;

  try {
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    console.log('Connected to In-Memory MongoDB.\n');

    // 1. SSRF URL guard
    console.log('[1/7] Checking SSRF Webhook URL guard...');
    assert(!isSafeWebhookUrl('http://127.0.0.1/hook'), 'Rejects 127.0.0.1');
    assert(!isSafeWebhookUrl('http://169.254.169.254/latest/meta-data/'), 'Rejects cloud metadata IP 169.254.169.254');
    assert(!isSafeWebhookUrl('http://10.0.0.1/internal'), 'Rejects RFC1918 10.0.0.1');
    assert(!isSafeWebhookUrl('http://localhost:8080/hook'), 'Rejects localhost');
    assert(!isSafeWebhookUrl('ftp://example.com/hook'), 'Rejects non-HTTP(S) scheme');
    assert(isSafeWebhookUrl('https://hooks.example.com/tharo-webhook'), 'Accepts public HTTPS webhook URL');

    // 2. Token Encryption at Rest & Mock Token Preservation
    console.log('\n[2/7] Checking Channel Access Token encryption & resolution...');
    const rawToken = 'EAAG_live_secret_token_987654321';
    const encrypted = encryptSecret(rawToken);
    assert(isEncryptedSecret(encrypted), 'encryptSecret produces encrypted payload');
    assert(resolveChannelAccessToken({ accessToken: encrypted }) === rawToken, 'resolveChannelAccessToken decrypts real token');
    assert(
      resolveChannelAccessToken({ accessToken: 'mock_demo_token_abc' }) === 'mock_demo_token_abc',
      'Preserves mock_ token cleanly in demo mode'
    );

    // Setup Tenant, Agent, Channel, Customers & Template
    const demoTenant = await Tenant.create({
      name: 'Glow Hardening Salon',
      slug: `glow-hardening-${Date.now()}`,
      activeVertical: 'salon',
      walletBalanceInr: 5000,
      channels: [
        {
          channelId: 'ch_primary_desk',
          label: 'Primary Desk',
          phoneNumberId: '1000999888777',
          wabaId: 'WABA_TEST_001',
          displayPhoneNumber: '+919876543210',
          accessToken: 'mock_access_token_primary',
          isDefault: true,
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_1K',
        },
      ],
      settings: {
        whatsappCallingEligible: false,
      },
    });
    await ensureTenantCreditWalletsInitialized(demoTenant._id);

    const adminUser = await User.create({
      name: 'Hardening Admin',
      email: `admin-${Date.now()}@tharo.test`,
      passwordHash: 'hash',
      role: 'TENANT_ADMIN',
      tenantId: demoTenant._id,
    });

    const customerA = await Customer.create({
      tenantId: demoTenant._id,
      phone: '+919811122233',
      name: 'Ananya Sharma',
      optInStatus: 'opted_in',
      callPermissionGranted: false,
      lastMessageReceivedAt: new Date(),
      unreadCount: 2,
    });

    const customerB = await Customer.create({
      tenantId: demoTenant._id,
      phone: '+919822233344',
      name: 'Riya Verma',
      optInStatus: 'opted_in',
      sourceChannel: 'web_widget',
      lastMessageReceivedAt: new Date(),
    });

    const authToken = signAccessToken({
      userId: adminUser._id.toString(),
      email: adminUser.email,
      role: 'TENANT_ADMIN',
      tenantId: demoTenant._id.toString(),
    });
    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authToken}`,
    };

    const started = await startTestServer();
    testServer = started.server;
    const baseUrl = started.baseUrl;

    // 3. WhatsApp Calling criterion (OFF by default -> 403; eligible -> /call-permissions/request allowed even when permission not yet granted)
    console.log('\n[3/7] Checking WhatsApp Calling Eligibility & Permission Request...');
    const permDeniedRes = await fetch(`${baseUrl}/api/whatsapp-calling/call-permissions/request`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ tenantId: demoTenant._id.toString(), customerId: customerA._id.toString() }),
    });
    assert(permDeniedRes.status === 403, `Calling criterion OFF by default returns 403 on /call-permissions/request (got ${permDeniedRes.status})`);

    await Tenant.updateOne(
      { _id: demoTenant._id },
      { $set: { 'settings.whatsappCallingEligible': true } }
    );
    const permOkRes = await fetch(`${baseUrl}/api/whatsapp-calling/call-permissions/request`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ tenantId: demoTenant._id.toString(), customerId: customerA._id.toString() }),
    });
    const permOkJson = (await permOkRes.json()) as any;
    assert(
      permOkRes.status === 200 && permOkJson.success === true,
      `Calling-eligible tenant can send /call-permissions/request even when customer.callPermissionGranted is false (got ${permOkRes.status}: ${JSON.stringify(permOkJson)})`
    );

    // 4. Campaign Audit Delivery, Read, Reply & Click Timestamps
    console.log('\n[4/7] Checking getCampaignAudit timestamps...');
    const tpl = await MetaTemplate.create({
      tenantId: demoTenant._id,
      wabaId: 'WABA_TEST_001',
      metaTemplateId: `meta_tpl_${Date.now()}`,
      name: `audit_tpl_${Date.now()}`,
      category: 'MARKETING',
      language: 'en',
      status: 'APPROVED',
      components: [{ type: 'BODY', text: 'Hi {{1}}, enjoy 20% off!' }],
    });
    const now = new Date();
    const campaign = await BroadcastCampaign.create({
      tenantId: demoTenant._id,
      createdBy: adminUser._id,
      name: 'Diwali Audit Test',
      templateName: tpl.name,
      templateLanguage: 'en',
      scheduledAt: now,
      status: 'completed',
      totalRecipients: 1,
      sentCount: 1,
      deliveredCount: 1,
      readCount: 1,
      repliedCount: 1,
      buttonClickCount: 1,
    });
    await ScheduledMessage.create({
      tenantId: demoTenant._id,
      customerId: customerA._id,
      recipientPhone: customerA.phone,
      campaignId: campaign._id,
      jobType: 'broadcast',
      priority: 10,
      scheduledAt: now,
      status: 'sent',
      deliveryStatus: 'read',
      whatsappMessageId: 'wamid.TEST_AUDIT_001',
      deliveredAt: now,
      readAt: now,
      repliedAt: now,
      clickedAt: now,
      clickedButtonText: 'Book Now',
      executedAt: now,
    });
    const audit = await getCampaignAudit(campaign._id.toString(), demoTenant._id.toString());
    const auditRow = audit?.recipients?.[0];
    assert(
      Boolean(
        auditRow &&
          auditRow.deliveryStatus === 'read' &&
          auditRow.deliveredAt &&
          auditRow.readAt &&
          auditRow.repliedAt &&
          auditRow.clickedAt &&
          auditRow.clickedButtonText === 'Book Now' &&
          auditRow.wamid === 'wamid.TEST_AUDIT_001'
      ),
      'getCampaignAudit returns deliveryStatus, deliveredAt, readAt, repliedAt, clickedAt, clickedButtonText & wamid'
    );

    // 5. CTWA 72-Hour Window & RED Quality Auto-Pause Webhook
    console.log('\n[5/7] Checking 72-hour CTWA window & RED quality auto-pause webhook...');
    const ctwaPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_TEST_001',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: { phone_number_id: '1000999888777', display_phone_number: '+919876543210' },
                contacts: [{ wa_id: '919833344455', profile: { name: 'CTWA Lead' } }],
                messages: [
                  {
                    id: `wamid.CTWA_${Date.now()}`,
                    from: '919833344455',
                    type: 'text',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    text: { body: 'Saw your Instagram CTWA ad' },
                    referral: {
                      source_url: 'https://fb.me/ad123',
                      source_type: 'ad',
                      headline: 'Salon Promo',
                      ctwa_clid: 'ctwa_clid_test_001',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const beforeCtwaMs = Date.now();
    await processWebhookPayload(ctwaPayload);
    const ctwaCustomer = await Customer.findOne({ tenantId: demoTenant._id, phone: '+919833344455' });
    const ctwaDeltaHrs = ctwaCustomer?.ctwaFreeEntryPointExpiresAt
      ? (new Date(ctwaCustomer.ctwaFreeEntryPointExpiresAt).getTime() - beforeCtwaMs) / (60 * 60 * 1000)
      : 0;
    assert(ctwaDeltaHrs > 71 && ctwaDeltaHrs <= 72.1, `CTWA window is 72 hours (measured ${ctwaDeltaHrs.toFixed(2)}h)`);

    const runningCampaign = await BroadcastCampaign.create({
      tenantId: demoTenant._id,
      createdBy: adminUser._id,
      name: 'Running Quality Guard Campaign',
      templateName: tpl.name,
      templateLanguage: 'en',
      scheduledAt: new Date(),
      status: 'running',
      channelPhoneNumberId: '1000999888777',
      totalRecipients: 10,
    });
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_TEST_001',
          changes: [
            {
              field: 'phone_number_quality_update',
              value: {
                display_phone_number: '919876543210',
                event: 'DOWNGRADE',
                current_limit: 'TIER_250',
              },
            },
          ],
        },
      ],
    });
    const refreshedTenant = await Tenant.findById(demoTenant._id);
    const refreshedCamp = await BroadcastCampaign.findById(runningCampaign._id);
    assert(refreshedTenant?.channels?.[0]?.qualityRating === 'RED', 'Quality webhook sets channel.qualityRating to RED');
    assert(refreshedCamp?.status === 'paused', 'RED quality webhook auto-pauses active running campaign');

    // 6. Customer E.164 normalization, Snooze, Unread Filter & Viewing Presence
    console.log('\n[6/7] Checking Customer E.164 normalization, Snooze & Presence endpoints...');
    const putPhoneRes = await fetch(`${baseUrl}/api/customers/${customerB._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({ phone: '9822233344' }),
    });
    const putPhoneJson = (await putPhoneRes.json()) as any;
    assert(
      putPhoneRes.status === 200 && putPhoneJson?.customer?.phone === '+919822233344',
      `PUT /api/customers/:id normalizes 10-digit Indian phone to +91 E.164 (got ${putPhoneRes.status}: ${putPhoneJson?.customer?.phone || putPhoneJson?.error})`
    );

    const snoozeUntil = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const snoozeRes = await fetch(`${baseUrl}/api/customers/${customerA._id}/snooze?tenantId=${demoTenant._id}`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ snoozedUntil: snoozeUntil, reason: 'Client requested callback later' }),
    });
    assert(snoozeRes.status === 200, `POST /api/customers/:id/snooze succeeds (got ${snoozeRes.status})`);

    const snoozedListRes = await fetch(`${baseUrl}/api/customers?tenantId=${demoTenant._id}&snoozedOnly=true`, {
      headers: authHeaders,
    });
    const snoozedList = (await snoozedListRes.json()) as any;
    assert(
      snoozedListRes.status === 200 &&
        Array.isArray(snoozedList.customers) &&
        snoozedList.customers.some((c: any) => String(c._id) === customerA._id.toString()),
      'GET /api/customers?snoozedOnly=true returns snoozed conversation'
    );

    const presenceRes = await fetch(`${baseUrl}/api/customers/${customerA._id}/presence?tenantId=${demoTenant._id}`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ state: 'typing' }),
    });
    assert(presenceRes.status === 200, 'POST /api/customers/:id/presence succeeds');

    // 7. Phase 2 Rich Message Dispatch & Forward Route (cta_url, carousel, catalog_message, contacts, sticker)
    console.log('\n[7/7] Checking Phase 2 rich interactive payloads, contacts, sticker & forward route...');
    const ctaRes = await sendWhatsAppSmartMessage({
      tenantId: demoTenant._id.toString(),
      customerId: customerA._id.toString(),
      interactive: {
        type: 'cta_url',
        bodyText: 'Confirm your appointment slot',
        action: { display_text: 'Open Booking', url: 'https://tharo.in/book' },
      },
    });
    const carouselRes = await sendWhatsAppSmartMessage({
      tenantId: demoTenant._id.toString(),
      customerId: customerA._id.toString(),
      interactive: {
        type: 'carousel',
        bodyText: 'Top Salon Packages',
        action: {
          cards: [
            {
              cardIndex: 0,
              headerMediaUrl: 'https://example.com/spa.jpg',
              headerMediaType: 'image',
              bodyText: 'Keratin Spa ₹1999',
              ctaType: 'cta_url',
              buttonText: 'Book Spa',
              buttonUrl: 'https://tharo.in/spa',
            },
            {
              cardIndex: 1,
              headerMediaUrl: 'https://example.com/hair.jpg',
              headerMediaType: 'image',
              bodyText: 'Global Color ₹3499',
              ctaType: 'cta_url',
              buttonText: 'Book Color',
              buttonUrl: 'https://tharo.in/color',
            },
          ],
        },
      },
    });
    const catalogRes = await sendWhatsAppSmartMessage({
      tenantId: demoTenant._id.toString(),
      customerId: customerA._id.toString(),
      interactive: {
        type: 'catalog_message',
        bodyText: 'Browse our full retail catalog',
        action: {},
      },
    });
    const contactsRes = await sendWhatsAppSmartMessage({
      tenantId: demoTenant._id.toString(),
      customerId: customerA._id.toString(),
      contacts: [
        {
          name: { formatted_name: 'Maya Stylist', first_name: 'Maya' },
          phones: [{ phone: '+919800011122', type: 'CELL' }],
        },
      ],
    });
    const stickerRes = await sendWhatsAppSmartMessage({
      tenantId: demoTenant._id.toString(),
      customerId: customerA._id.toString(),
      mediaType: 'sticker',
      stickerUrl: 'https://example.com/sticker.webp',
    });

    assert(ctaRes.isFreeForm === true && Boolean(ctaRes.messageId), 'cta_url interactive dispatches cleanly');
    assert(Boolean(carouselRes.messageId), 'carousel interactive dispatches cleanly');
    assert(Boolean(catalogRes.messageId), 'catalog_message interactive dispatches cleanly');
    assert(Boolean(contactsRes.messageId), 'contacts vCard dispatches cleanly');
    assert(Boolean(stickerRes.messageId), 'sticker message dispatches cleanly');

    const savedMsg = await Message.findById(ctaRes.messageId);
    const fwdRes = await fetch(
      `${baseUrl}/api/customers/${customerA._id}/messages/${savedMsg?._id}/forward?tenantId=${demoTenant._id}`,
      {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ targetCustomerIds: [customerB._id.toString()] }),
      }
    );
    const fwdJson = (await fwdRes.json()) as any;
    assert(
      fwdRes.status === 200 && fwdJson.forwardedCount === 1,
      'POST /api/customers/:id/messages/:messageId/forward forwards message to target customer'
    );

    console.log(`\n=== HARDENING SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED ===`);
    if (failed > 0) process.exitCode = 1;
  } catch (err) {
    console.error('Fatal test suite error:', err);
    process.exitCode = 1;
  } finally {
    if (testServer) await new Promise<void>((resolve) => testServer!.close(() => resolve()));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  }
}

runTests();
