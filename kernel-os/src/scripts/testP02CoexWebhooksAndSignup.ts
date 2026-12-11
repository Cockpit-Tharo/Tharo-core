import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import axios from 'axios';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import Customer from '../core/messaging/Customer';
import Message from '../core/messaging/Message';
import User from '../core/auth/User';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import { processWebhookPayload } from '../core/webhook/webhookRouter';
import {
  subscribeMetaWabaApps,
  scheduleCoexHistorySyncJob,
  executeCoexHistorySyncJob,
} from '../core/messaging/coexOnboardingHelper';
import channelRouter from '../core/messaging/channelRouter';
import { signAccessToken } from '../core/auth/authService';
import { encryptSecret } from '../core/security/secretCrypto';

async function runTests() {
  console.log('🧪 Starting P0.2 Coex Webhooks, Sync & Profile Guardrail Tests...');

  process.env.JWT_ACCESS_SECRET = 'p02-test-jwt-access-secret-32chars!';
  process.env.CONNECTOR_ENCRYPTION_KEY = 'p02-test-connector-key-32bytes!!';

  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Message.syncIndexes();

  const app = express();
  app.use(express.json({ limit: '25mb' }));
  app.use('/api/channels', channelRouter);

  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  const origAxiosPost = axios.post;

  try {
    const oldInboundDate = new Date(Date.now() - 36 * 60 * 60 * 1000);
    const tenant = await Tenant.create({
      name: 'P0.2 Real Estate CoEx',
      slug: 'p02-realty',
      ownerEmail: 'owner@p02.tharo.tech',
      vertical: 'real_estate',
      aiConfig: { enabled: false },
      channels: [
        {
          channelId: 'coex_line_1',
          label: 'Rep Line 1',
          wabaId: 'WABA_COEX_1',
          phoneNumberId: 'PNID_COEX_1',
          displayPhoneNumber: '+919820010001',
          accessToken: encryptSecret('EAAG_LIVE_MOCK_TOKEN_COEX_123456'),
          isDefault: true,
          connectionMode: 'coex',
          throughputMps: 15,
          coexStatus: 'active',
          healthStatus: 'active',
          historySyncStatus: 'in_progress',
          connectedAt: new Date(),
        },
        {
          channelId: 'coex_line_2',
          label: 'Rep Line 2',
          wabaId: 'WABA_COEX_2',
          phoneNumberId: 'PNID_COEX_2',
          displayPhoneNumber: '+919820010002',
          accessToken: encryptSecret('EAAG_LIVE_MOCK_TOKEN_COEX_654321'),
          isDefault: false,
          connectionMode: 'coex',
          throughputMps: 15,
          coexStatus: 'active',
          healthStatus: 'active',
          historySyncStatus: 'pending',
          connectedAt: new Date(),
        },
      ],
    });

    const adminUser = await User.create({
      name: 'P0.2 Owner',
      email: 'owner@p02.tharo.tech',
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

    const closedWindowCust = await Customer.create({
      tenantId: tenant._id,
      name: '+919820099900',
      phone: '+919820099900',
      lastChannelPhoneNumberId: 'PNID_COEX_1',
      lastMessageReceivedAt: oldInboundDate,
      lastInteraction: oldInboundDate,
    });

    // 1. smb_message_echoes must NOT be dropped & must NOT open/reset 24h window
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_1',
          changes: [
            {
              field: 'smb_message_echoes',
              value: {
                metadata: { phone_number_id: 'PNID_COEX_1' },
                message_echoes: [
                  {
                    id: 'wamid.coex.echo.1',
                    from: '919820010001',
                    to: '919820099900',
                    type: 'text',
                    text: { body: 'Sent directly from phone app' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const savedEcho = await Message.findOne({
      tenantId: tenant._id,
      whatsappMessageId: 'wamid.coex.echo.1',
    }).lean();
    assert.ok(savedEcho, 'Coex smb_message_echoes message must be persisted');
    assert.equal(savedEcho.senderType, 'coex_mobile_app');
    assert.equal(savedEcho.direction, 'outbound');

    const refreshedCust = await Customer.findOne({ _id: closedWindowCust._id, tenantId: tenant._id }).lean();
    assert.equal(
      new Date(refreshedCust!.lastMessageReceivedAt!).getTime(),
      oldInboundDate.getTime(),
      'Outbound phone echo must NEVER reset 24h customer window'
    );

    // 2. smb_app_state_sync add & remove contact name sync
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_1',
          changes: [
            {
              field: 'smb_app_state_sync',
              value: {
                metadata: { phone_number_id: 'PNID_COEX_1' },
                state_sync: [
                  {
                    type: 'contact',
                    action: 'add',
                    contact: { phone_number: '919820099900', full_name: 'Priya Sharma' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const renamedCust = await Customer.findOne({ _id: closedWindowCust._id, tenantId: tenant._id }).lean();
    assert.equal(renamedCust?.name, 'Priya Sharma');
    assert.equal(renamedCust?.whatsappName, 'Priya Sharma');

    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_1',
          changes: [
            {
              field: 'smb_app_state_sync',
              value: {
                metadata: { phone_number_id: 'PNID_COEX_1' },
                state_sync: [
                  {
                    type: 'contact',
                    action: 'remove',
                    contact: { phone_number: '919820099900' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const afterRemoveCust = await Customer.findOne({ _id: closedWindowCust._id, tenantId: tenant._id }).lean();
    assert.ok(afterRemoveCust, 'Remove action must preserve Customer record & conversation history');
    assert.equal(afterRemoveCust?.whatsappName, undefined);

    // 3. history phase 2 progress 100 + 2593109 decline
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_1',
          changes: [
            {
              field: 'history',
              value: {
                metadata: { phone_number_id: 'PNID_COEX_1' },
                history: [
                  {
                    metadata: { phase: 2, progress: 100 },
                    threads: [
                      {
                        id: '919820088800',
                        messages: [
                          {
                            id: 'wamid.hist.in.1',
                            from: '919820088800',
                            timestamp: String(Math.floor((Date.now() - 48 * 3600 * 1000) / 1000)),
                            type: 'text',
                            text: { body: 'Hi from history' },
                          },
                        ],
                        message_echoes: [
                          {
                            id: 'wamid.hist.out.1',
                            from: '919820010001',
                            to: '919820088800',
                            timestamp: String(Math.floor((Date.now() - 47 * 3600 * 1000) / 1000)),
                            type: 'text',
                            text: { body: 'Reply from phone history' },
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const histTenantAfter = await Tenant.findById(tenant._id).lean();
    const ch1AfterHist = histTenantAfter?.channels?.find((c) => c.phoneNumberId === 'PNID_COEX_1');
    assert.equal(ch1AfterHist?.historySyncStatus, 'completed');

    // Replay history declined error 2593109 on PNID_COEX_2
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_2',
          changes: [
            {
              field: 'history',
              value: {
                metadata: { phone_number_id: 'PNID_COEX_2' },
                errors: [{ code: 2593109, message: 'History sync declined by business user' }],
              },
            },
          ],
        },
      ],
    });
    const histDeclinedTenant = await Tenant.findById(tenant._id).lean();
    const ch2AfterDecline = histDeclinedTenant?.channels?.find((c) => c.phoneNumberId === 'PNID_COEX_2');
    assert.equal(ch2AfterDecline?.historySyncStatus, 'declined');

    // 4. subscribed_apps #100 fallback + smb_app_data messaging_product: 'whatsapp'
    let subCalls = 0;
    (axios as any).post = async (url: string, body: any) => {
      if (url.endsWith('/subscribed_apps')) {
        subCalls += 1;
        if (subCalls === 1) {
          assert.ok(Array.isArray(body.subscribed_fields) && body.subscribed_fields.includes('smb_message_echoes'));
          const err: any = new Error('Invalid parameter');
          err.response = { data: { error: { code: 100, message: 'Invalid parameter' } } };
          throw err;
        }
        return { data: { success: true } };
      }
      if (url.endsWith('/smb_app_data')) {
        assert.equal(body.messaging_product, 'whatsapp');
        return { data: { request_id: 'req_123' } };
      }
      return { data: {} };
    };

    const subResult = await subscribeMetaWabaApps('WABA_COEX_1', 'EAAG_TEST');
    assert.equal(subResult.subscribed, true);
    assert.equal(subResult.usedFallbackEmptyBody, true);
    assert.equal(subCalls, 2);

    // Scheduled coex_history_sync job stops immediately if declined & succeeds cleanly on PNID_COEX_1 (reset status first)
    await Tenant.updateOne(
      { _id: tenant._id, 'channels.phoneNumberId': 'PNID_COEX_1' },
      { $set: { 'channels.$.historySyncStatus': 'pending' } }
    );
    const job = await scheduleCoexHistorySyncJob({
      tenantId: tenant._id,
      channelId: 'coex_line_1',
      phoneNumberId: 'PNID_COEX_1',
    });
    const jobRes = await executeCoexHistorySyncJob(job);
    assert.equal(jobRes.outcome, 'sent');
    const savedJob = await ScheduledMessage.findOne({ _id: job._id, tenantId: tenant._id }).lean();
    assert.equal(savedJob?.status, 'sent');

    // 5. Coex Business Profile 403 guardrail
    const profileRes = await fetch(`${baseUrl}/api/channels/coex_line_1/profile`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ about: 'Should fail for Coex' }),
    });
    assert.equal(profileRes.status, 403);
    const profileBody: any = await profileRes.json();
    assert.equal(profileBody.code, 'COEX_PROFILE_MANAGED_IN_PHONE_APP');

    // 6. Meta 190 -> needs_reauth & SMB_APP_DISCONNECTED -> disconnected
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_1',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'PNID_COEX_1' },
                statuses: [
                  {
                    id: 'wamid.coex.echo.1',
                    status: 'failed',
                    errors: [{ code: 190, message: 'Session has expired' }],
                  },
                ],
              },
            },
          ],
        },
      ],
    });
    const tAfter190 = await Tenant.findById(tenant._id).lean();
    assert.equal(
      tAfter190?.channels?.find((c) => c.phoneNumberId === 'PNID_COEX_1')?.healthStatus,
      'needs_reauth'
    );

    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_COEX_2',
          changes: [
            {
              field: 'account_update',
              value: {
                phone_number: '+919820010002',
                event: 'SMB_APP_DISCONNECTED',
              },
            },
          ],
        },
      ],
    });
    const tAfterDisc = await Tenant.findById(tenant._id).lean();
    const ch2Disc = tAfterDisc?.channels?.find((c) => c.phoneNumberId === 'PNID_COEX_2');
    assert.equal(ch2Disc?.healthStatus, 'disconnected');
    assert.equal(ch2Disc?.coexStatus, 'disconnected');

    console.log('✅ All P0.2 Coex Webhooks, Sync & Profile Guardrail tests passed!');
  } finally {
    (axios as any).post = origAxiosPost;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

runTests().catch((err) => {
  console.error('❌ P0.2 test failed:', err);
  process.exit(1);
});
