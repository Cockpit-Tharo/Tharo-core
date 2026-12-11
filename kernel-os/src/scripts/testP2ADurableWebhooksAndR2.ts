import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { Readable } from 'node:stream';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import Tenant from '../core/tenant/Tenant';
import Message from '../core/messaging/Message';
import Customer from '../core/messaging/Customer';
import ScheduledMessage from '../core/queue/ScheduledMessage';
import BroadcastCampaign from '../core/campaign/BroadcastCampaign';
import WebhookInbox from '../core/webhook/WebhookInbox';
import WebhookDeadLetter from '../core/webhook/WebhookDeadLetter';
import {
  enqueueWebhookInbox,
  processWebhookInboxById,
  replayDueWebhookDeadLetters,
} from '../core/webhook/webhookDurabilityService';
import { processWebhookPayload } from '../core/webhook/webhookRouter';
import {
  buildTenantR2Key,
  createByteLimitTransform,
  mimeToExtension,
  R2_UPLOAD_PART_SIZE,
  R2_UPLOAD_QUEUE_SIZE,
} from '../core/media/r2StorageService';
import mediaAccessRouter from '../core/media/mediaAccessRouter';
import { signAccessToken } from '../core/auth/authService';
import { createSimplePdfBuffer } from '../connectors/documents/pdfConnector';
import {
  assertValidWeddingStorageKey,
  buildWatermarkedIdSvg,
} from '../wedding/adapters/storage/PrivateR2WeddingAdapter';

async function runTests() {
  console.log('🧪 Starting P2-A Durable Webhooks & R2 Streaming Tests...');

  process.env.JWT_ACCESS_SECRET = 'p2a-test-jwt-access-secret-32chars!';
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  await Message.syncIndexes();

  const app = express();
  app.use(express.json());
  app.use('/api/media', mediaAccessRouter);
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

  try {
    // 1. WebhookInbox write-ahead, atomic claim, DLQ escalation & replay
    const inbox = await enqueueWebhookInbox({
      source: 'meta_whatsapp',
      rawPayload: { hello: 'world' },
      incomingPhoneNumberId: 'PNID_P2A',
    });
    assert.ok(inbox?._id, 'WebhookInbox write-ahead persisted');
    await WebhookInbox.updateOne({ _id: inbox._id }, { $set: { maxAttempts: 1 } });

    const failRes = await processWebhookInboxById(inbox._id.toString(), async () => {
      throw new Error('Transient downstream error');
    });
    assert.equal(failRes.claimed, true);
    assert.equal(failRes.status, 'failed');

    // Second claim on same item must not re-claim
    const secondClaim = await processWebhookInboxById(inbox._id.toString(), async () => {});
    assert.equal(secondClaim.claimed, false);

    // Dead letter was created and can be replayed atomically
    const dlqCount = await WebhookDeadLetter.countDocuments({ incomingPhoneNumberId: 'PNID_P2A' });
    assert.equal(dlqCount, 1);
    await WebhookDeadLetter.updateMany(
      { incomingPhoneNumberId: 'PNID_P2A' },
      { $set: { nextRetryAt: new Date(Date.now() - 1000) } }
    );
    const replayRes = await replayDueWebhookDeadLetters(async () => {
      // Successful replay
    }, 5);
    assert.equal(replayRes.replayed, 1);
    console.log('  1. WebhookInbox write-ahead, atomic claim & DLQ backoff replay passed.');

    // 2. Meta batch messages[] + E11000 dedup + batch statuses[] + monotonic transitions
    const tenant = await Tenant.create({
      name: 'P2A Salon',
      slug: 'p2a-salon',
      whatsappNumber: '+919933003300',
      aiConfig: { enabled: false },
      channels: [
        {
          channelId: 'ch_p2a',
          label: 'Main WA',
          phoneNumberId: 'PNID_BATCH_1',
          displayPhoneNumber: '+919933003300',
          accessToken: 'mock_token_p2a',
          wabaId: 'WABA_P2A',
          isDefault: true,
        },
      ],
    });

    const batchMsgPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_P2A',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'PNID_BATCH_1' },
                contacts: [{ profile: { name: 'Batch User' }, wa_id: '919876500001' }],
                messages: [
                  { id: 'wamid.batch.msg1', from: '919876500001', type: 'text', text: { body: 'First message' } },
                  { id: 'wamid.batch.msg2', from: '919876500001', type: 'text', text: { body: 'Second message' } },
                ],
              },
            },
          ],
        },
      ],
    };
    await processWebhookPayload(batchMsgPayload);
    // Replay identical batch to verify dedup
    await processWebhookPayload(batchMsgPayload);

    const savedMsgs = await Message.find({
      tenantId: tenant._id,
      whatsappMessageId: { $in: ['wamid.batch.msg1', 'wamid.batch.msg2'] },
    }).lean();
    assert.equal(savedMsgs.length, 2, 'Both messages in batch must be persisted exactly once');

    // Outbound messages + campaign for monotonic status progression check
    const customer = await Customer.findOne({ tenantId: tenant._id }).lean();
    assert.ok(customer, 'Customer created');
    const campaign = await BroadcastCampaign.create({
      tenantId: tenant._id,
      name: 'P2A Campaign',
      templateName: 'promo_tpl',
      scheduledAt: new Date(),
      createdBy: new mongoose.Types.ObjectId(),
      totalTargeted: 2,
      sentCount: 2,
      deliveredCount: 0,
      readCount: 0,
      failedCount: 0,
      status: 'completed',
    });
    await Message.create([
      {
        tenantId: tenant._id,
        customerId: customer!._id,
        direction: 'outbound',
        senderType: 'agent',
        messageType: 'template',
        status: 'sent',
        content: 'Broadcast 1',
        whatsappMessageId: 'wamid.out.1',
      },
      {
        tenantId: tenant._id,
        customerId: customer!._id,
        direction: 'outbound',
        senderType: 'agent',
        messageType: 'template',
        status: 'sent',
        content: 'Broadcast 2',
        whatsappMessageId: 'wamid.out.2',
      },
    ]);
    await ScheduledMessage.create([
      {
        tenantId: tenant._id,
        customerId: customer!._id,
        campaignId: campaign._id,
        recipientPhone: customer!.phone,
        jobType: 'broadcast',
        status: 'sent',
        deliveryStatus: 'sent',
        whatsappMessageId: 'wamid.out.1',
        scheduledAt: new Date(),
        payload: { customText: 'Broadcast 1' },
      },
      {
        tenantId: tenant._id,
        customerId: customer!._id,
        campaignId: campaign._id,
        recipientPhone: customer!.phone,
        jobType: 'broadcast',
        status: 'sent',
        deliveryStatus: 'sent',
        whatsappMessageId: 'wamid.out.2',
        scheduledAt: new Date(),
        payload: { customText: 'Broadcast 2' },
      },
    ]);

    // Deliver BOTH in one statuses[] batch, then read #1, then send out-of-order delivered + duplicate read for #1
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_P2A',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'PNID_BATCH_1' },
                statuses: [
                  { id: 'wamid.out.1', status: 'delivered' },
                  { id: 'wamid.out.2', status: 'delivered' },
                ],
              },
            },
          ],
        },
      ],
    });
    await processWebhookPayload({
      object: 'whatsapp_business_account',
      entry: [
        {
          id: 'WABA_P2A',
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'PNID_BATCH_1' },
                statuses: [
                  { id: 'wamid.out.1', status: 'read' },
                  { id: 'wamid.out.1', status: 'delivered' }, // out-of-order regression must be ignored
                  { id: 'wamid.out.1', status: 'read' }, // duplicate read must not double-count
                ],
              },
            },
          ],
        },
      ],
    });

    const m1 = await Message.findOne({ tenantId: tenant._id, whatsappMessageId: 'wamid.out.1' }).lean();
    const m2 = await Message.findOne({ tenantId: tenant._id, whatsappMessageId: 'wamid.out.2' }).lean();
    assert.equal(m1?.status, 'read', 'read must not regress to delivered');
    assert.equal(m2?.status, 'delivered', 'second status in batch must be processed');

    const updatedCamp = await BroadcastCampaign.findOne({ _id: campaign._id, tenantId: tenant._id }).lean();
    assert.equal(updatedCamp?.deliveredCount, 2, 'deliveredCount must not double-increment');
    assert.equal(updatedCamp?.readCount, 1, 'readCount must not double-increment');
    console.log('  2. Meta batch messages[]/statuses[], E11000 dedup & monotonic transitions passed.');

    // 3. Streaming R2 vault config, key sanitization, byte-limit stream & /api/media/signed-url
    assert.equal(R2_UPLOAD_PART_SIZE, 5 * 1024 * 1024);
    assert.equal(R2_UPLOAD_QUEUE_SIZE, 1);
    assert.equal(mimeToExtension('image/webp'), 'webp');
    assert.equal(mimeToExtension('audio/ogg; codecs=opus'), 'ogg');

    const r2Key = buildTenantR2Key('tenant123', 'documents', '../../etc/passwd?bad.pdf');
    assert.ok(r2Key.startsWith('tenants/tenant123/documents/'));
    assert.ok(!r2Key.includes('..'));

    await assert.rejects(async () => {
      const limiter = createByteLimitTransform(16);
      const src = Readable.from([Buffer.alloc(10, 1), Buffer.alloc(10, 2)]);
      await new Promise<void>((resolve, reject) => {
        src.on('error', reject);
        limiter.on('error', reject);
        limiter.on('end', () => resolve());
        src.pipe(limiter);
        limiter.resume();
      });
    }, /exceeded maximum allowed size/);

    const tenantAId = new mongoose.Types.ObjectId().toString();
    const tenantBId = new mongoose.Types.ObjectId().toString();
    const tokenA = signAccessToken({
      userId: new mongoose.Types.ObjectId().toString(),
      tenantId: tenantAId,
      role: 'TENANT_ADMIN',
      email: 'a@p2a.test',
    });

    const crossSigned = await fetch(
      `${baseUrl}/api/media/signed-url?key=${encodeURIComponent(`tenants/${tenantBId}/documents/secret.pdf`)}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert.equal(crossSigned.status, 403);

    const ownSigned = await fetch(
      `${baseUrl}/api/media/signed-url?key=${encodeURIComponent(`tenants/${tenantAId}/documents/ok.pdf`)}`,
      { headers: { Authorization: `Bearer ${tokenA}` } }
    );
    assert.equal(ownSigned.status, 200);
    console.log('  3. Streaming R2 vault config, byte limiter & /api/media/signed-url tenant check passed.');

    // 4. PDF exact startxref & xref byte offsets + Wedding R2 isolation & SVG watermark
    const pdfBuf = createSimplePdfBuffer({
      tenantId: tenantAId,
      businessName: 'Tharo (Salon & Spa)',
      customerName: 'Riya (VIP)',
      customerPhone: '+919876543210',
      documentTitle: 'Tax Invoice',
      referenceNumber: 'INV-2026-01',
      date: new Date('2026-12-09T00:00:00Z'),
      items: [{ name: 'Keratin (Smooth)', quantity: 1, total: 4500 }],
      subtotal: 4500,
      grandTotal: 4500,
    });
    const pdfStr = pdfBuf.toString('utf8');
    assert.ok(pdfStr.startsWith('%PDF-1.4\n'));
    const startXrefMatch = pdfStr.match(/startxref\n(\d+)\n%%EOF/);
    assert.ok(startXrefMatch, 'PDF contains startxref');
    const reportedXrefOffset = Number(startXrefMatch![1]);
    const actualXrefOffset = pdfBuf.indexOf(Buffer.from('xref\n', 'utf8'));
    assert.equal(reportedXrefOffset, actualXrefOffset, 'startxref matches exact byte offset of xref table');

    assert.throws(
      () => assertValidWeddingStorageKey('wedding/agB/wedB/id.jpg', { agencyId: 'agA', weddingId: 'wedA' }),
      /Forbidden/
    );
    assert.throws(() => assertValidWeddingStorageKey('wedding/agA/../etc/passwd'), /Invalid/);
    assert.equal(
      assertValidWeddingStorageKey('wedding/agA/wedA/private-sensitive/id.jpg', { agencyId: 'agA', weddingId: 'wedA' }),
      'wedding/agA/wedA/private-sensitive/id.jpg'
    );

    const wmSvg = buildWatermarkedIdSvg(Buffer.from('fakeimg'), 'image/jpeg', 'Desk #1 | Pass 123456').toString('utf8');
    assert.ok(wmSvg.includes('<svg') && wmSvg.includes('Desk #1 | Pass 123456') && wmSvg.includes('data:image/jpeg;base64,'));
    console.log('  4. PDF exact startxref & Wedding R2 isolation/watermark passed.');

    console.log('🎉 ALL P2-A DURABLE WEBHOOKS & R2 STREAMING TESTS PASSED!');
  } finally {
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
    console.error('❌ P2-A Tests failed:', err);
    process.exit(1);
  });
