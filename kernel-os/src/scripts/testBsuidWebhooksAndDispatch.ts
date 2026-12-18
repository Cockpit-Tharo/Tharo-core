import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';
import axios from 'axios';
import { MongoMemoryServer } from 'mongodb-memory-server';

process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
process.env.JWT_ACCESS_SECRET = 'bsuid-test-access-secret-32bytes!!';
process.env.JWT_REFRESH_SECRET = 'bsuid-test-refresh-secret-32byte!';
process.env.CONNECTOR_ENCRYPTION_KEY = 'bsuid-test-connector-key-32b!';
process.env.BULLMQ_ENABLED = 'false';

import { app } from '../server';
import Tenant from '../core/tenant/Tenant';
import User from '../core/auth/User';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import SalonClient from '../models/salon/SalonClient';
import { hashPassword, signAccessToken } from '../core/auth/authService';
import { processWebhookPayload } from '../core/webhook/webhookRouter';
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
  console.log('🧪 Starting WhatsApp BSUID & Username Support Tests...');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Customer.syncIndexes();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as any;
  const baseUrl = `http://127.0.0.1:${port}`;

  const originalAxiosPost = axios.post;

  try {
    const tenant = await Tenant.create({
      name: 'Central Salon BSUID',
      slug: 'central-salon-bsuid',
      vertical: 'salon',
      active: true,
      planTier: 'enterprise',
      billingStatus: 'active',
      subscriptionStatus: 'active',
      channels: [
        {
          channelId: 'ch_bsuid_main',
          label: 'Maitri Garden',
          branchId: 'main',
          wabaId: 'waba_bsuid_01',
          phoneNumberId: 'pid_bsuid_01',
          displayPhoneNumber: '+919167672850',
          accessToken: 'EAALiveTestTokenForBsuidUnitCheck12345',
          qualityRating: 'GREEN',
          messagingLimitTier: 'TIER_10K',
          isDefault: true,
          assignedQueues: ['general'],
          connectionMode: 'cloud_api',
          status: 'CONNECTED',
        },
      ],
    });

    const ownerUser = await User.create({
      name: 'Himank L',
      email: 'himank-bsuid@test.in',
      passwordHash: await hashPassword('BsuidTestPass@2026!'),
      role: 'SUPER_ADMIN',
      tenantId: tenant._id,
      isActive: true,
    });
    const token = signAccessToken({
      userId: ownerUser._id.toString(),
      email: ownerUser.email,
      role: ownerUser.role,
      tenantId: tenant._id.toString(),
    });
    const authHeaders = { Authorization: `Bearer ${token}` };

    // 1. Multiple BSUID-only Customers without phone must succeed without E11000
    console.log('  1. Testing Customer partial index & optional phone validation...');
    const c1 = await Customer.create({
      tenantId: tenant._id,
      name: 'Riya Username',
      bsuid: 'IN.1111111111111111',
      whatsappUsername: 'riya.styles',
    });
    const c2 = await Customer.create({
      tenantId: tenant._id,
      name: 'Kabir Username',
      bsuid: 'IN.2222222222222222',
      whatsappUsername: 'kabir.cuts',
    });
    assert.ok(c1._id && c2._id);

    await assert.rejects(
      async () => {
        await Customer.create({
          tenantId: tenant._id,
          name: 'Empty Junk User',
        });
      },
      /requires at least a phone number, BSUID/
    );

    // 2. Ingest Meta @meta.bsuid.pinger check with BSUID ONLY (phone omitted)
    console.log('  2. Testing @meta.bsuid.pinger BSUID-only webhook ingestion...');
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_bsuid_01',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: {
                  display_phone_number: '+919167672850',
                  phone_number_id: 'pid_bsuid_01',
                },
                contacts: [
                  {
                    profile: {
                      name: 'Meta BSUID Pinger',
                      username: 'meta.bsuid.pinger',
                    },
                    user_id: 'US.PINGER001',
                  },
                ],
                messages: [
                  {
                    from_user_id: 'US.PINGER001',
                    id: 'wamid.pinger.001',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: {
                      body: 'Meta BSUID readiness check (automated): reply to this sender BSUID.',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const pingerCust: any = await Customer.findOne({
      tenantId: tenant._id,
      bsuid: 'US.PINGER001',
    }).lean();
    assert.ok(pingerCust, 'BSUID-only customer must be created');
    assert.equal(pingerCust.phone, undefined, 'Phone must remain optional/undefined');
    assert.equal(pingerCust.whatsappUsername, 'meta.bsuid.pinger');

    const pingerSearch = await httpJson(
      baseUrl,
      'GET',
      `/api/customers?tenantId=${tenant._id}&search=meta.bsuid.pinger`,
      { headers: authHeaders }
    );
    assert.equal(pingerSearch.status, 200);
    assert.equal(pingerSearch.data.customers.length, 1);

    const salonClientCount = await SalonClient.countDocuments({ tenantId: tenant._id.toString() });
    assert.equal(salonClientCount, 0, 'Phone-less BSUID user must not create broken SalonClient row');

    // 3. Reply dispatch via POST /api/messages/send -> Graph payload uses `recipient` instead of `to`
    console.log('  3. Testing BSUID outbound reply via Graph API `recipient` field...');
    const capturedGraphPayloads: Array<{ url: string; payload: any }> = [];
    (axios as any).post = async (url: string, payload: any, config?: any) => {
      if (String(url).includes('graph.facebook.com')) {
        capturedGraphPayloads.push({ url, payload });
        return {
          data: {
            messaging_product: 'whatsapp',
            contacts: [{ user_id: 'US.PINGER001' }],
            messages: [{ id: 'wamid.reply.bsuid.001' }],
          },
        };
      }
      return originalAxiosPost.call(axios, url, payload, config);
    };

    const replyRes = await httpJson(baseUrl, 'POST', '/api/messages/send', {
      headers: authHeaders,
      body: {
        tenantId: tenant._id.toString(),
        customerId: pingerCust._id.toString(),
        customText: 'BSUID readiness verified from Central Salon Thane!',
      },
    });
    assert.equal(replyRes.status, 200, `Expected 200 reply, got ${JSON.stringify(replyRes.data)}`);
    assert.equal(capturedGraphPayloads.length, 1);
    assert.equal(capturedGraphPayloads[0].payload.recipient, 'US.PINGER001');
    assert.equal(capturedGraphPayloads[0].payload.to, undefined);

    // 4. Status webhook delivery update with recipient_user_id
    console.log('  4. Testing Meta delivery status webhook update...');
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_bsuid_01',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: {
                  display_phone_number: '+919167672850',
                  phone_number_id: 'pid_bsuid_01',
                },
                statuses: [
                  {
                    id: 'wamid.reply.bsuid.001',
                    status: 'delivered',
                    recipient_user_id: 'US.PINGER001',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const deliveredMsg: any = await Message.findOne({
      tenantId: tenant._id,
      whatsappMessageId: 'wamid.reply.bsuid.001',
    }).lean();
    assert.equal(deliveredMsg?.status, 'delivered');

    // 5. Auto-linking existing phone customer + user_id_update rotation
    console.log('  5. Testing existing phone customer BSUID linking & user_id_update...');
    const phoneCust = await Customer.create({
      tenantId: tenant._id,
      name: 'Meera Nair',
      phone: '+919820012345',
    });
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_bsuid_01',
          changes: [
            {
              field: 'messages',
              value: {
                messaging_product: 'whatsapp',
                metadata: {
                  display_phone_number: '+919167672850',
                  phone_number_id: 'pid_bsuid_01',
                },
                contacts: [
                  {
                    profile: { name: 'Meera Nair', username: 'meera.nair' },
                    wa_id: '919820012345',
                    user_id: 'IN.MEERA.OLD',
                  },
                ],
                messages: [
                  {
                    from: '919820012345',
                    from_user_id: 'IN.MEERA.OLD',
                    id: 'wamid.meera.link.01',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'Hi!' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const linkedPhoneCust: any = await Customer.findOne({
      _id: phoneCust._id,
      tenantId: tenant._id,
    }).lean();
    assert.equal(linkedPhoneCust.bsuid, 'IN.MEERA.OLD');
    assert.equal(linkedPhoneCust.whatsappUsername, 'meera.nair');

    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'waba_bsuid_01',
          changes: [
            {
              field: 'user_id_update',
              value: {
                metadata: { phone_number_id: 'pid_bsuid_01' },
                user_id: { previous: 'IN.MEERA.OLD', current: 'IN.MEERA.NEW' },
              },
            },
          ],
        },
      ],
    });
    const rotatedCust: any = await Customer.findOne({
      _id: phoneCust._id,
      tenantId: tenant._id,
    }).lean();
    assert.equal(rotatedCust.bsuid, 'IN.MEERA.NEW');

    console.log('✅ All WhatsApp BSUID & Username Support Tests PASSED!');
  } finally {
    (axios as any).post = originalAxiosPost;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

run().catch((err) => {
  console.error('❌ testBsuidWebhooksAndDispatch failed:', err);
  process.exit(1);
});
