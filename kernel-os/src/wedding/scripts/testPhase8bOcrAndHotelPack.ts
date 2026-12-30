import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { getStorageAdapter, mockMessagingAdapter } from '../adapters';
import {
  normalizeRawGeminiOcrPayload,
  WeddingOcrResultSchema,
} from '../adapters/WeddingOcrAdapter';
import { downloadNonAudioMetaMediaBuffer } from '../adapters/messaging/MetaWhatsAppWeddingAdapter';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { requestWeddingOtp, verifyPlannerOrHostOtp } from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { processWeddingInboundWebhook } from '../services/inboundReplyService';
import { createManualTravelBatch } from '../services/pickupClusterService';
import { localDateTimeToUtcInTimeZone } from '../services/weddingOcrService';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import { getWeddingSessionCookieName } from '../middleware/weddingAuth';
import getHouseholdModel from '../models/Household';
import getInboundReplyModel from '../models/InboundReply';
import getMessageJobModel from '../models/MessageJob';
import getRoomModel from '../models/Room';
import getGuestSessionModel from '../models/GuestSession';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';

function parseZipEntries(zipBuf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  // Locate End of Central Directory (0x06054b50) scanning backward
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'ZIP EOCD signature not found');
  const cdSize = zipBuf.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  const end = cdOffset + cdSize;
  while (pos < end && zipBuf.readUInt32LE(pos) === 0x02014b50) {
    const compression = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);
    const name = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    assert.equal(zipBuf.readUInt32LE(localHeaderOffset), 0x04034b50, `Invalid local header for ${name}`);
    const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    let dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    let payloadBuf: Buffer;
    if (compressedSize > 0) {
      payloadBuf = zipBuf.subarray(dataStart, dataStart + compressedSize);
    } else {
      // Handle data-descriptor streaming ZIP entries (archiver sets bit 3)
      const nextLocal = zipBuf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
      const nextCd = zipBuf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), dataStart);
      const bound = Math.min(
        nextLocal > dataStart ? nextLocal : end,
        nextCd > dataStart ? nextCd : end,
        cdOffset
      );
      let sliceEnd = bound;
      const ddSig = zipBuf.subarray(dataStart, bound).lastIndexOf(Buffer.from([0x50, 0x4b, 0x07, 0x08]));
      if (ddSig >= 0) sliceEnd = dataStart + ddSig;
      payloadBuf = zipBuf.subarray(dataStart, sliceEnd);
    }

    if (compression === 0) {
      entries.set(name, Buffer.from(payloadBuf));
    } else if (compression === 8) {
      entries.set(name, zlib.inflateRawSync(payloadBuf));
    } else {
      entries.set(name, Buffer.alloc(0));
    }

    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function createMinimalPdfBuffer(title?: string): Promise<Buffer> {
  const doc = await PDFDocument.create();
  if (title) doc.setTitle(title);
  const page = doc.addPage([400, 260]);
  page.drawText('Wedding OS Test Document', { x: 24, y: 200, size: 14 });
  return Buffer.from(await doc.save({ useObjectStreams: false }));
}

async function createMinimalPngBuffer(): Promise<Buffer> {
  return sharp({
    create: {
      width: 400,
      height: 260,
      channels: 4,
      background: { r: 245, g: 245, b: 245, alpha: 1 },
    },
  })
    .png()
    .toBuffer();
}

function buildMetaWebhookPayload(phoneNumberId: string, msg: any, fromDigits: string, profileName: string) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        id: 'WABA_TEST_8B',
        changes: [
          {
            field: 'messages',
            value: {
              messaging_product: 'whatsapp',
              metadata: { phone_number_id: phoneNumberId, display_phone_number: '+919820000088' },
              contacts: [{ profile: { name: profileName }, wa_id: fromDigits }],
              messages: [msg],
            },
          },
        ],
      },
    ],
  };
}

async function main() {
  console.log('=== THARO WEDDING OS — PHASE 8B SUITE 20v (AI OCR, SERVER-SIDE ID MASKING, HOTEL ID ZIP & HOTEL DESK LINK) ===');
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';
  process.env.WEDDING_FORCE_MOCK_OCR = 'true';

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const seedAgency = await getWeddingAgencyModel().create({
      name: 'Phase 8B Luxury Events',
      slug: `phase-8b-luxury-events-${Date.now()}`,
    });
    await getWeddingUserModel().create({
      agencyId: seedAgency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Kabir Concierge',
      phoneE164: '+919820880099',
      isActive: true,
    });
    const otp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820880099',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp.challengeId,
      code: otp.devPreviewCode!,
      agencyName: 'Phase 8B Luxury Events',
      name: 'Kabir Concierge',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_8b_${Date.now()}`,
      planType: 'pro_agency',
      maxActiveWeddings: 10,
      addEventCredits: 5,
    });

    const agencyPhoneNumberId = `pn_8b_${Date.now()}`;
    await getWeddingAgencyModel().updateOne(
      { _id: agencyId },
      {
        $set: {
          'wabaConfig.phoneNumberId': agencyPhoneNumberId,
          'wabaConfig.accessTokenEncrypted': '',
        },
      }
    );

    const app = express();
    app.use(cookieParser());
    app.use(express.json({ limit: '15mb' }));
    app.use('/api/wedding', weddingRouter);

    const httpServer = await new Promise<import('node:http').Server>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });

    try {
      const addr = httpServer.address() as import('node:net').AddressInfo;
      const baseUrl = `http://127.0.0.1:${addr.port}/api/wedding`;
      const plannerCookie = `wed_planner_sid=${plannerAuth.token}`;

      const wedRes = await fetch(`${baseUrl}/planner/weddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Riya & Dev Udaipur',
          partner1: 'Riya',
          partner2: 'Dev',
          venueCity: 'Udaipur',
          venueName: 'Taj Lake Palace',
          venueCountry: 'IN',
          venueTimezone: 'Asia/Kolkata',
          startDate: new Date('2027-02-10T06:00:00.000Z').toISOString(),
          endDate: new Date('2027-02-12T18:00:00.000Z').toISOString(),
          autoSeedCeremonies: true,
        }),
      });
      assert.equal(wedRes.status, 201);
      const wed = ((await wedRes.json()) as any).wedding;
      const weddingId = String(wed._id);
      const slug = String(wed.subdomainSlug);

      const Household = getHouseholdModel();
      const InboundReply = getInboundReplyModel();
      const MessageJob = getMessageJobModel();
      const Room = getRoomModel();
      const GuestSession = getGuestSessionModel();

      const hhA = await Household.create({
        agencyId,
        weddingId,
        householdName: 'Mehta Parivar',
        salutation: 'Shri & Smt.',
        primaryPhoneE164: '+919820880001',
        side: 'bride',
        rsvpStatus: 'confirmed',
        accessToken: `tok_hhA_${Date.now()}`,
        familyInviteCode: 'MEHTA-8B1',
        members: [
          { fullName: 'Aarav Mehta', ageGroup: 'adult', phoneE164: '+919820880001', isPrimary: true, dietaryTags: ['Veg'] },
          { fullName: 'Meera Mehta', ageGroup: 'adult', dietaryTags: ['Jain'] },
        ],
      });
      const aaravId = String(hhA.members[0]._id);
      const meeraId = String(hhA.members[1]._id);

      const hhB = await Household.create({
        agencyId,
        weddingId,
        householdName: 'Kapoor Family',
        salutation: 'Dr.',
        primaryPhoneE164: '+919820880002',
        side: 'groom',
        rsvpStatus: 'confirmed',
        accessToken: `tok_hhB_${Date.now()}`,
        familyInviteCode: 'KAPOR-8B2',
        members: [
          { fullName: 'Vikram Kapoor', ageGroup: 'adult', phoneE164: '+919820880002', isPrimary: true, dietaryTags: ['Veg'] },
        ],
      });
      const vikramId = String(hhB.members[0]._id);

      const pdfBuf = await createMinimalPdfBuffer('IndiGo Sample 2345 6789 4829');
      const pngBuf = await createMinimalPngBuffer();
      const nowSec = Math.floor(Date.now() / 1000);

      // ------------------------------------------------------------------
      // 1. High-Confidence Flight (IndiGo 6E-2045) & Train (IRCTC 12964)
      //    Auto-Apply + Venue Timezone + Member Match + 24h Reply + Undo
      // ------------------------------------------------------------------
      mockMessagingAdapter.sentLog.length = 0;
      const flightPayload = buildMetaWebhookPayload(
        agencyPhoneNumberId,
        {
          id: `wamid.8b.flight.${Date.now()}`,
          from: '919820880001',
          timestamp: String(nowSec),
          type: 'document',
          document: {
            id: 'media_flight_1',
            mime_type: 'application/pdf',
            filename: 'IndiGo_6E-2045_PAX_Aarav_Mehta.pdf',
            caption: 'PAX:Aarav Mehta INDIGO 6E-2045',
            _testBufferBase64: pdfBuf.toString('base64'),
          },
        },
        '919820880001',
        'Aarav Mehta'
      );
      await processWeddingInboundWebhook(flightPayload);

      let freshA = await Household.findById(hhA._id).lean();
      const aaravAfterFlight = freshA!.members.find((m: any) => String(m._id) === aaravId)!;
      assert.equal(aaravAfterFlight.travelLegs.length, 1, 'IndiGo high-conf ticket should auto-apply travel leg');
      assert.equal(aaravAfterFlight.travelLegs[0].ocrMeta?.status, 'auto_applied');
      assert.ok(String(aaravAfterFlight.travelLegs[0].carrierCode).includes('6E-2045'));
      assert.equal(
        new Date(aaravAfterFlight.travelLegs[0].arrivalTime!).toISOString(),
        '2027-02-10T09:00:00.000Z',
        '14:30 IST in Asia/Kolkata must convert to 09:00:00Z'
      );
      const flightReviewItem = (freshA!.ocrReviewQueue || []).find((i: any) => i.kind === 'travel_ticket');
      assert.ok(flightReviewItem && flightReviewItem.status === 'auto_applied');
      assert.ok(
        mockMessagingAdapter.sentLog.some(
          (s) => s.kind === 'free_form' && s.toPhoneE164 === '+919820880001' && s.body.includes('6E-2045')
        ),
        'Should send free 24h WhatsApp confirmation with venue-timezone summary'
      );
      assert.equal(freshA!.hasUnreviewedReply, true, 'Document message must mark household unread for Chats');
      assert.ok(freshA!.lastInboundAt, 'Document message must refresh lastInboundAt to keep 24h window open');
      const flightReplyDoc = await InboundReply.findOne({ householdId: hhA._id, replyType: 'document' }).lean();
      assert.ok(flightReplyDoc?.ocrSummary?.status === 'auto_applied');
      const flightOcrJob = await MessageJob.findOne({ idempotencyKey: `ocr_reply:${String(flightReplyDoc!._id)}` }).lean();
      assert.ok(flightOcrJob && flightOcrJob.templateCategory === 'service_24h', 'Ticket OCR 24h reply must be logged in MessageJob');

      // IRCTC Train Ticket matching Meera Mehta
      const trainPayload = buildMetaWebhookPayload(
        agencyPhoneNumberId,
        {
          id: `wamid.8b.train.${Date.now()}`,
          from: '919820880001',
          timestamp: String(nowSec + 1),
          type: 'document',
          document: {
            id: 'media_train_1',
            mime_type: 'application/pdf',
            filename: 'IRCTC_12964.pdf',
            caption: 'PAX:Meera Mehta IRCTC 12964',
            _testBufferBase64: pdfBuf.toString('base64'),
          },
        },
        '919820880001',
        'Aarav Mehta'
      );
      await processWeddingInboundWebhook(trainPayload);

      freshA = await Household.findById(hhA._id).lean();
      const meeraAfterTrain = freshA!.members.find((m: any) => String(m._id) === meeraId)!;
      assert.equal(meeraAfterTrain.travelLegs.length, 1, 'IRCTC ticket should auto-apply to Meera');
      assert.equal(meeraAfterTrain.travelLegs[0].mode, 'train');
      assert.ok(String(meeraAfterTrain.travelLegs[0].carrierCode).includes('12964'));

      // Undo IndiGo auto-apply via Planner route
      const undoRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhA._id)}/ocr-review/${String(
          flightReviewItem!._id
        )}/undo`,
        { method: 'POST', headers: { Cookie: plannerCookie } }
      );
      assert.equal(undoRes.status, 200);
      freshA = await Household.findById(hhA._id).lean();
      assert.equal(
        freshA!.members.find((m: any) => String(m._id) === aaravId)!.travelLegs.length,
        0,
        'Undo must revert auto-applied travel leg'
      );
      assert.equal(
        freshA!.ocrReviewQueue!.find((i: any) => String(i._id) === String(flightReviewItem!._id))!.status,
        'undone'
      );
      console.log('  1. High-conf IndiGo/IRCTC auto-apply, IST->UTC, member match, 24h reply & Undo passed.');

      // ------------------------------------------------------------------
      // 2. Low-Confidence Blurry Ticket -> needs_review + Planner Confirm
      // ------------------------------------------------------------------
      const lowConfPayload = buildMetaWebhookPayload(
        agencyPhoneNumberId,
        {
          id: `wamid.8b.lowconf.${Date.now()}`,
          from: '919820880001',
          timestamp: String(nowSec + 2),
          type: 'image',
          image: {
            id: 'media_lowconf_1',
            mime_type: 'image/png',
            filename: 'BLURRY_LOW_CONF_FLIGHT.png',
            caption: 'LOW_CONF FLIGHT',
            _testBufferBase64: pngBuf.toString('base64'),
          },
        },
        '919820880001',
        'Aarav Mehta'
      );
      await processWeddingInboundWebhook(lowConfPayload);

      freshA = await Household.findById(hhA._id).lean();
      assert.equal(
        freshA!.members.find((m: any) => String(m._id) === aaravId)!.travelLegs.length,
        0,
        'Low-confidence ticket must NEVER mutate travelLegs automatically'
      );
      const qRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ocr-review-queue`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(qRes.status, 200);
      const qJson = (await qRes.json()) as any;
      assert.ok(qJson.needsReviewCount >= 1, 'Queue should show pending low-confidence ticket');
      const lowConfItem = qJson.items.find((i: any) => i.status === 'needs_review');
      assert.ok(lowConfItem);

      const confirmRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhA._id)}/ocr-review/${lowConfItem._id}/confirm`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            edits: {
              memberIds: [aaravId],
              mode: 'flight',
              direction: 'arrival',
              carrierCode: 'AI-471',
              arrivalTime: '2027-02-10T11:30:00.000Z',
            },
          }),
        }
      );
      assert.equal(confirmRes.status, 200);
      freshA = await Household.findById(hhA._id).lean();
      const confirmedLeg = freshA!.members.find((m: any) => String(m._id) === aaravId)!.travelLegs[0];
      assert.equal(confirmedLeg.carrierCode, 'AI-471');
      assert.equal(
        freshA!.ocrReviewQueue!.find((i: any) => String(i._id) === lowConfItem._id)!.status,
        'confirmed'
      );
      console.log('  2. Low-conf blurry ticket -> needs_review (zero mutation) + Planner confirm passed.');

      // ------------------------------------------------------------------
      // 3. Strict Zero-Raw-ID Server-Side Masking + Portal Ownership 403
      // ------------------------------------------------------------------
      const idWamid = `wamid.8b.id.${Date.now()}`;
      const idPayload = buildMetaWebhookPayload(
        agencyPhoneNumberId,
        {
          id: idWamid,
          from: '919820880001',
          timestamp: String(nowSec + 3),
          type: 'image',
          image: {
            id: 'media_aadhaar_1',
            mime_type: 'image/png',
            filename: 'download....aadhaar.png',
            caption: 'HOLDER:Aarav Mehta AADHAAR 2345 6789 4829',
            _testBufferBase64: pngBuf.toString('base64'),
          },
        },
        '919820880001',
        'Aarav Mehta'
      );
      await processWeddingInboundWebhook(idPayload);

      freshA = await Household.findById(hhA._id).lean();
      const aaravWithId = freshA!.members.find((m: any) => String(m._id) === aaravId)!;
      assert.ok(aaravWithId.idDocKey?.includes('/private-sensitive/id_doc/'));
      assert.equal(aaravWithId.idMaskedOnServer, true);
      assert.equal(aaravWithId.idMaskedLast4, '4829');
      const idReply = await InboundReply.findOne({ wamid: idWamid }).lean();
      assert.equal(idReply!.textBody, '[Masked Guest ID Proof received]', 'Raw caption must be scrubbed');
      const idOcrJob = await MessageJob.findOne({ idempotencyKey: `ocr_reply:${String(idReply!._id)}` }).lean();
      assert.ok(idOcrJob && idOcrJob.templateCategory === 'service_24h', 'ID OCR 24h reply must be logged in MessageJob');
      const timelineRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/chats/timeline?householdId=${String(hhA._id)}`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(timelineRes.status, 200);
      const timelineJson = (await timelineRes.json()) as any;
      assert.ok(
        (timelineJson.outboundMessages || []).some((j: any) => String(j.resolvedBody || '').includes('6E-2045')),
        'Chat timeline must include ticket OCR 24h auto-reply'
      );
      assert.ok(
        (timelineJson.inboundMessages || []).some((r: any) => r.ocrSummary?.classification === 'id_doc' && r.ocrSummary?.status === 'auto_applied'),
        'Chat timeline must expose InboundReply.ocrSummary for chat badge rendering'
      );

      const serializedHh = JSON.stringify(freshA);
      const serializedReply = JSON.stringify(idReply);
      assert.ok(!serializedHh.includes('234567894829') && !serializedHh.includes('2345 6789 4829'));
      assert.ok(!serializedReply.includes('234567894829') && !serializedReply.includes('2345 6789 4829'));

      const storedIdStream = await getStorageAdapter().getObjectStream(aaravWithId.idDocKey!);
      assert.ok(storedIdStream);
      const idChunks: Buffer[] = [];
      for await (const c of storedIdStream!) idChunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      const storedIdBytes = Buffer.concat(idChunks);
      assert.ok(!storedIdBytes.toString('latin1').includes('2345 6789 4829'));
      assert.ok(!storedIdBytes.toString('latin1').includes('234567894829'));

      // Phase 1 Option 2: unrasterized PDF ID on WhatsApp inbound must fail closed (discarded, never attached unmasked)
      const idPdfWamid = `wamid.8b.idb.${Date.now()}`;
      await processWeddingInboundWebhook(
        buildMetaWebhookPayload(
          agencyPhoneNumberId,
          {
            id: idPdfWamid,
            from: '919820880002',
            timestamp: String(nowSec + 4),
            type: 'document',
            document: {
              id: 'media_aadhaar_b_pdf_rejected',
              mime_type: 'application/pdf',
              filename: 'Vikram_AADHAAR.pdf',
              caption: 'HOLDER:Vikram Kapoor AADHAAR 9876 5432 1199',
              _testBufferBase64: pdfBuf.toString('base64'),
            },
          },
          '919820880002',
          'Vikram Kapoor'
        )
      );
      const freshBAfterPdf = await Household.findById(hhB._id).lean();
      const vikramAfterPdf = freshBAfterPdf!.members.find((m: any) => String(m._id) === vikramId)!;
      assert.ok(!vikramAfterPdf.idDocKey, 'Option 2: unrasterized PDF ID must be discarded when maskSensitiveIds !== false');

      // Now attach a flat-masked PNG ID to Household B (for Hotel Scope / ZIP exclusion check)
      const vikramPngBuf = await sharp({
        create: { width: 420, height: 260, channels: 3, background: { r: 245, g: 242, b: 235 } },
      })
        .png()
        .toBuffer();
      const idPngWamid = `wamid.8b.idb.png.${Date.now()}`;
      await processWeddingInboundWebhook(
        buildMetaWebhookPayload(
          agencyPhoneNumberId,
          {
            id: idPngWamid,
            from: '919820880002',
            timestamp: String(nowSec + 5),
            type: 'image',
            image: {
              id: 'media_aadhaar_b_png',
              mime_type: 'image/png',
              caption: 'HOLDER:Vikram Kapoor AADHAAR 9876 5432 1199',
              _testBufferBase64: vikramPngBuf.toString('base64'),
            },
          },
          '919820880002',
          'Vikram Kapoor'
        )
      );
      const freshB = await Household.findById(hhB._id).lean();
      const vikramWithId = freshB!.members.find((m: any) => String(m._id) === vikramId)!;
      assert.equal(vikramWithId.idMaskedOnServer, true);
      assert.equal(vikramWithId.idMaskedLast4, '1199');
      const storedIdBStream = await getStorageAdapter().getObjectStream(vikramWithId.idDocKey!);
      const idBChunks: Buffer[] = [];
      for await (const c of storedIdBStream!) idBChunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
      const storedIdBBytes = Buffer.concat(idBChunks);
      assert.ok(storedIdBBytes.length > 0, 'Flat-masked PNG ID must be stored');

      // Portal Ticket OCR Preview ownership test (Household A allowed, Household B -> 403)
      const rawSessA = `sess_guest_a_${Date.now()}`;
      const rawSessB = `sess_guest_b_${Date.now()}`;
      const sessExpiry = new Date(Date.now() + 7 * 86400 * 1000);
      await GuestSession.create([
        {
          agencyId,
          weddingId,
          householdId: hhA._id,
          memberId: hhA.members[0]._id,
          role: 'GUEST',
          verifiedVia: 'phone',
          verifiedIdentifier: '+919820880001',
          deviceSessionId: `dev_a_${Date.now()}`,
          tokenHash: hashWeddingSecret(rawSessA, 'guest_session_v1'),
          expiresAt: sessExpiry,
        },
        {
          agencyId,
          weddingId,
          householdId: hhB._id,
          memberId: hhB.members[0]._id,
          role: 'GUEST',
          verifiedVia: 'phone',
          verifiedIdentifier: '+919820880002',
          deviceSessionId: `dev_b_${Date.now()}`,
          tokenHash: hashWeddingSecret(rawSessB, 'guest_session_v1'),
          expiresAt: sessExpiry,
        },
      ]);
      const cookieA = `${getWeddingSessionCookieName(weddingId)}=${rawSessA}`;
      const cookieB = `${getWeddingSessionCookieName(weddingId)}=${rawSessB}`;

      const uploadUrlRes = await fetch(`${baseUrl}/guest/portal/${slug}/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA },
        body: JSON.stringify({
          category: 'travel_ticket',
          fileName: 'IndiGo_6E-2045.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: pdfBuf.length,
        }),
      });
      assert.equal(uploadUrlRes.status, 200);
      const signedUpload = (await uploadUrlRes.json()) as { storageKey: string; uploadUrl: string };
      await getStorageAdapter().putBuffer(signedUpload.storageKey, pdfBuf, 'application/pdf');

      const previewARes = await fetch(`${baseUrl}/portal/${slug}/me/tickets/ocr-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA },
        body: JSON.stringify({
          storageKey: signedUpload.storageKey,
          fileName: 'IndiGo_6E-2045.pdf',
          mimeType: 'application/pdf',
        }),
      });
      assert.equal(previewARes.status, 200);
      const previewA = (await previewARes.json()) as any;
      assert.equal(previewA.detected, true);
      assert.equal(previewA.ticket.mode, 'flight');

      const previewBRes = await fetch(`${baseUrl}/portal/${slug}/me/tickets/ocr-preview`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieB },
        body: JSON.stringify({
          storageKey: signedUpload.storageKey,
          fileName: 'IndiGo_6E-2045.pdf',
          mimeType: 'application/pdf',
        }),
      });
      assert.equal(previewBRes.status, 403);
      const previewBErr = (await previewBRes.json()) as any;
      assert.equal(previewBErr.code, 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH');
      console.log('  3. Zero-raw-ID in-memory masking, metadata/caption scrub & portal 403 ownership passed.');

      // ------------------------------------------------------------------
      // 4. Casual Photo Ignored + Zero-Audio-Download Intact
      // ------------------------------------------------------------------
      const queueCountBeforeCasual = (await Household.findById(hhA._id).lean())!.ocrReviewQueue!.length;
      await processWeddingInboundWebhook(
        buildMetaWebhookPayload(
          agencyPhoneNumberId,
          {
            id: `wamid.8b.casual.${Date.now()}`,
            from: '919820880001',
            timestamp: String(nowSec + 5),
            type: 'image',
            image: {
              id: 'media_casual_1',
              mime_type: 'image/png',
              filename: 'selfie.png',
              caption: 'CASUAL SELFIE',
              _testBufferBase64: pngBuf.toString('base64'),
            },
          },
          '919820880001',
          'Aarav Mehta'
        )
      );
      assert.equal(
        (await Household.findById(hhA._id).lean())!.ocrReviewQueue!.length,
        queueCountBeforeCasual,
        'Casual selfie must NOT create an OCR review item'
      );

      const audioWamid = `wamid.8b.audio.${Date.now()}`;
      await processWeddingInboundWebhook(
        buildMetaWebhookPayload(
          agencyPhoneNumberId,
          {
            id: audioWamid,
            from: '919820880001',
            timestamp: String(nowSec + 6),
            type: 'audio',
            audio: { id: 'audio_never_download', mime_type: 'audio/ogg; codecs=opus', voice: true },
          },
          '919820880001',
          'Aarav Mehta'
        )
      );
      const audioReply = await InboundReply.findOne({ wamid: audioWamid }).lean();
      assert.equal(audioReply!.voiceMeta?.noAudioDownloadEnforced, true);
      await assert.rejects(
        () =>
          downloadNonAudioMetaMediaBuffer({
            mediaId: 'audio_never_download',
            accessToken: 'dummy',
            mimeTypeHint: 'audio/ogg',
          }),
        (err: any) => err?.status === 403 && err?.code === 'AUDIO_DOWNLOAD_FORBIDDEN'
      );
      console.log('  4. Casual photo ignored & strict zero-audio-download guard passed.');

      // ------------------------------------------------------------------
      // 5. Hotel-Ready Auto-Renamed ID ZIP (`POST .../exports/hotel-id-zip`)
      // ------------------------------------------------------------------
      await Room.create([
        {
          agencyId,
          weddingId,
          hotelName: 'Taj Lake Palace',
          wing: 'Royal Wing',
          floor: '1st Floor',
          roomNumber: '101',
          unitType: 'room',
          capacity: 3,
          assignedHouseholdId: hhA._id,
          visibility: 'published',
        },
        {
          agencyId,
          weddingId,
          hotelName: 'Oberoi Udaivilas',
          wing: 'Garden Wing',
          floor: '2nd Floor',
          roomNumber: '202',
          unitType: 'room',
          capacity: 2,
          assignedHouseholdId: hhB._id,
          visibility: 'published',
        },
      ]);

      const zipRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/exports/hotel-id-zip`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ hotelName: 'Taj Lake Palace' }),
      });
      if (zipRes.status !== 200) {
        console.error('hotel-id-zip error body:', await zipRes.text());
      }
      assert.equal(zipRes.status, 200);
      const zipBuf = Buffer.from(await zipRes.arrayBuffer());
      const zipEntries = parseZipEntries(zipBuf);
      const entryNames = Array.from(zipEntries.keys());
      assert.ok(entryNames.includes('Hotel_CheckIn_Manifest.csv'), 'ZIP must include Hotel_CheckIn_Manifest.csv');
      assert.ok(
        entryNames.some((n) => /^Room-101_.*Aarav[-_]Mehta.*\.pdf$/i.test(n)),
        `Expected Room-101_*_Aarav[-_]Mehta_*.pdf, got: ${entryNames.join(', ')}`
      );
      assert.ok(!entryNames.some((n) => n.includes('Room-202')), 'Single-hotel ZIP must exclude Room 202');

      const manifestCsv = zipEntries.get('Hotel_CheckIn_Manifest.csv')!.toString('utf8');
      assert.ok(
        manifestCsv.includes('101') &&
          manifestCsv.includes('Royal Wing') &&
          manifestCsv.includes('Mehta Parivar') &&
          manifestCsv.includes('Aarav Mehta'),
        `Unexpected manifestCsv: ${manifestCsv}`
      );
      assert.ok(!manifestCsv.includes('Oberoi Udaivilas') && !manifestCsv.includes('Vikram Kapoor'));
      assert.ok(!manifestCsv.includes('9820880001'), 'Manifest CSV must contain zero phone numbers');
      assert.ok(!manifestCsv.includes('234567894829') && !manifestCsv.includes('2345 6789 4829'));
      console.log('  5. Hotel-Ready auto-renamed ID ZIP & manifest privacy check passed.');

      // ------------------------------------------------------------------
      // 6. Read-Only Hotel Desk Link (Token, Optional PIN, Single-Hotel Scope)
      // ------------------------------------------------------------------
      const linkCreateRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/hotel-desk-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ hotelName: 'Taj Lake Palace', pin: '4821' }),
      });
      assert.equal(linkCreateRes.status, 200);
      const deskLink = ((await linkCreateRes.json()) as any).link;
      assert.ok(deskLink?.token && deskLink.hasPin);

      // Wrong token -> 403
      const badTokRes = await fetch(`${baseUrl}/${slug}/hotel-desk?t=wrong_token_abc`);
      assert.equal(badTokRes.status, 403);

      // Valid token, missing PIN -> 200 { pinRequired: true } (zero rooms/guests)
      const noPinRes = await fetch(`${baseUrl}/${slug}/hotel-desk?t=${encodeURIComponent(deskLink.token)}`);
      assert.equal(noPinRes.status, 200);
      const noPinJson = (await noPinRes.json()) as any;
      assert.equal(noPinJson.pinRequired, true);
      assert.equal(noPinJson.rooms, undefined);

      // Valid token, wrong PIN -> 403 INVALID_HOTEL_PIN
      const wrongPinRes = await fetch(`${baseUrl}/${slug}/hotel-desk?t=${encodeURIComponent(deskLink.token)}`, {
        headers: { 'x-hotel-pin': '0000' },
      });
      assert.equal(wrongPinRes.status, 403);
      assert.equal(((await wrongPinRes.json()) as any).code, 'INVALID_HOTEL_PIN');

      // Valid token, correct PIN -> 200 scoped to Taj Lake Palace ONLY, zero phones
      const okDeskRes = await fetch(`${baseUrl}/${slug}/hotel-desk?t=${encodeURIComponent(deskLink.token)}`, {
        headers: { 'x-hotel-pin': '4821' },
      });
      assert.equal(okDeskRes.status, 200);
      const okDeskJson = (await okDeskRes.json()) as any;
      assert.equal(okDeskJson.pinRequired, false);
      assert.equal(okDeskJson.rooms.length, 1);
      assert.equal(okDeskJson.rooms[0].roomNumber, '101');
      assert.ok(!JSON.stringify(okDeskJson).includes('Oberoi Udaivilas'));
      assert.ok(!JSON.stringify(okDeskJson).includes('9820880001'));

      // Watermarked ID Preview: Taj guest -> 200, Oberoi guest -> 403
      const prevTajRes = await fetch(
        `${baseUrl}/${slug}/hotel-desk/id-preview/${aaravId}?t=${encodeURIComponent(deskLink.token)}`,
        { headers: { 'x-hotel-pin': '4821' } }
      );
      assert.equal(prevTajRes.status, 200);
      const prevOberoiRes = await fetch(
        `${baseUrl}/${slug}/hotel-desk/id-preview/${vikramId}?t=${encodeURIComponent(deskLink.token)}`,
        { headers: { 'x-hotel-pin': '4821' } }
      );
      assert.equal(prevOberoiRes.status, 403);
      assert.equal(((await prevOberoiRes.json()) as any).code, 'HOTEL_SCOPE_FORBIDDEN');

      // Revoke link -> subsequent access 403
      const delRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/hotel-desk-links/${deskLink._id}`,
        { method: 'DELETE', headers: { Cookie: plannerCookie } }
      );
      assert.equal(delRes.status, 200);
      const afterRevokeRes = await fetch(`${baseUrl}/${slug}/hotel-desk?t=${encodeURIComponent(deskLink.token)}`, {
        headers: { 'x-hotel-pin': '4821' },
      });
      assert.equal(afterRevokeRes.status, 403);
      console.log('  6. Hotel Desk Link token, PIN, single-hotel scope, zero phone & revoke passed.');

      // ------------------------------------------------------------------
      // 7. Planner-Side Households Upload (Ticket OCR + ID Masking)
      // ------------------------------------------------------------------
      const pTicketUrlRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          category: 'travel_ticket',
          fileName: 'IndiGo_6E-2045_PAX_Vikram_Kapoor.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: pdfBuf.length,
        }),
      });
      assert.equal(pTicketUrlRes.status, 200);
      const pTicketSigned = (await pTicketUrlRes.json()) as { storageKey: string };
      await getStorageAdapter().putBuffer(pTicketSigned.storageKey, pdfBuf, 'application/pdf');

      const pTicketSaveRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhB._id)}/tickets`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            storageKey: pTicketSigned.storageKey,
            fileName: 'IndiGo_6E-2045_PAX_Vikram_Kapoor.pdf',
            mimeType: 'application/pdf',
            direction: 'arrival',
            appliesToMemberIds: [vikramId],
          }),
        }
      );
      assert.equal(pTicketSaveRes.status, 201);
      const pTicketJson = (await pTicketSaveRes.json()) as any;
      assert.equal(pTicketJson.ocr?.status, 'auto_applied');
      const vikramAfterPlannerTicket = pTicketJson.household.members.find((m: any) => String(m._id) === vikramId);
      assert.ok(
        vikramAfterPlannerTicket.travelLegs.some((l: any) => String(l.carrierCode).includes('6E-2045')),
        'Planner ticket upload should auto-fill matched member travel leg'
      );

      const pIdUrlRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          category: 'id_doc',
          fileName: 'Vikram_AADHAAR_LAST4=7788.png',
          mimeType: 'image/png',
          fileSizeBytes: pngBuf.length,
        }),
      });
      assert.equal(pIdUrlRes.status, 200);
      const pIdSigned = (await pIdUrlRes.json()) as { storageKey: string };
      await getStorageAdapter().putBuffer(pIdSigned.storageKey, pngBuf, 'image/png');

      const pIdSaveRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhB._id)}/members/${vikramId}/id-proof`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ idDocKey: pIdSigned.storageKey, idDocumentType: 'aadhaar_masked' }),
        }
      );
      assert.equal(pIdSaveRes.status, 200);
      const pIdJson = (await pIdSaveRes.json()) as any;
      assert.equal(pIdJson.ocr?.maskedOnServer, true);
      assert.equal(pIdJson.ocr?.maskedLast4, '4829');
      const vikramMasked = pIdJson.household.members.find((m: any) => String(m._id) === vikramId);
      assert.notEqual(vikramMasked.idDocKey, pIdSigned.storageKey, 'Raw Planner ID upload key must be replaced by masked key');
      assert.equal(await getStorageAdapter().getObjectStream(pIdSigned.storageKey), null, 'Temp raw ID must be deleted');
      console.log('  7. Planner-side ticket OCR auto-fill & in-memory ID masking passed.');

      // ------------------------------------------------------------------
      // 8. Multi-Doc Smart Batch Upload: Round-Trip 1-PDF + Partial Match
      //    + Duplicate Re-Upload Protection + Bus/Connecting + Multi-Page ID Split
      // ------------------------------------------------------------------
      const statusRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ocr-status`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(statusRes.status, 200);
      const statusJson = (await statusRes.json()) as any;
      assert.equal(statusJson.enabled, true);
      assert.equal(statusJson.engine, 'mock');
      assert.equal(statusJson.model, 'gemini-3.1-flash-lite');

      const hhMulti = await Household.create({
        agencyId,
        weddingId,
        householdName: 'Lalani Parivar',
        salutation: 'Shri & Smt.',
        primaryPhoneE164: '+919820880044',
        side: 'groom',
        rsvpStatus: 'confirmed',
        accessToken: `tok_hhMulti_${Date.now()}`,
        familyInviteCode: 'LALANI-4P',
        members: [
          { fullName: 'Vikrant Lalani', ageGroup: 'adult', phoneE164: '+919820880044', isPrimary: true, dietaryTags: ['Veg'] },
          { fullName: 'Tina Lalani', ageGroup: 'adult', dietaryTags: ['Veg'] },
          { fullName: 'Himank Lalani', ageGroup: 'adult', dietaryTags: ['Veg'] },
          { fullName: 'Rudra Lalani', ageGroup: 'adult', dietaryTags: ['Veg'] },
        ],
      });
      const vikrantId = String(hhMulti.members[0]._id);
      const tinaId = String(hhMulti.members[1]._id);
      const himankId = String(hhMulti.members[2]._id);
      const rudraId = String(hhMulti.members[3]._id);

      // 8a. Round-trip 1-PDF with 3 exact matches + 1 unmatched name ("Z. Kothari")
      const rtPdf = await createMinimalPdfBuffer(
        'ROUNDTRIP INDIGO 6E-2045 PAX:Vikrant Lalani, Tina Lalani, Himank Lalani, Z. Kothari'
      );
      const rtForm = new FormData();
      rtForm.append('files', new Blob([new Uint8Array(rtPdf)], { type: 'application/pdf' }), 'Family_Roundtrip.pdf');
      const rtRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: rtForm }
      );
      assert.equal(rtRes.status, 201);
      const rtJson = (await rtRes.json()) as any;
      assert.equal(rtJson.summary.autoAppliedLegs, 6, '3 matched members x 2 legs (Arrival + Departure) = 6');
      assert.equal(rtJson.summary.needsReviewCount, 2, 'Unmatched passenger queued for Arrival & Departure review');
      assert.equal(rtJson.results[0].status, 'partial');
      assert.ok(rtJson.results[0].unmatchedNames.includes('Z. Kothari'));

      let freshMulti = await Household.findById(hhMulti._id).lean();
      for (const mid of [vikrantId, tinaId, himankId]) {
        const mem = freshMulti!.members.find((m: any) => String(m._id) === mid)!;
        assert.equal(mem.travelLegs.length, 2, 'Each matched member must get Arrival + Optional Departure');
        assert.ok(mem.travelLegs.some((l: any) => l.direction === 'arrival' && String(l.carrierCode).includes('6E-2045')));
        assert.ok(mem.travelLegs.some((l: any) => l.direction === 'departure' && String(l.carrierCode).includes('6E-2046')));
      }
      const rudraBefore = freshMulti!.members.find((m: any) => String(m._id) === rudraId)!;
      assert.equal(rudraBefore.travelLegs.length, 0, 'Unmatched 4th member must stay untouched until manual review');

      // 8b. Re-upload exact same round-trip ticket -> duplicate-leg protection updates in place (still 2 legs each!)
      const rtFormDup = new FormData();
      rtFormDup.append('files', new Blob([new Uint8Array(rtPdf)], { type: 'application/pdf' }), 'Family_Roundtrip.pdf');
      const rtDupRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: rtFormDup }
      );
      assert.equal(rtDupRes.status, 201);
      freshMulti = await Household.findById(hhMulti._id).lean();
      for (const mid of [vikrantId, tinaId, himankId]) {
        const mem = freshMulti!.members.find((m: any) => String(m._id) === mid)!;
        assert.equal(mem.travelLegs.length, 2, 'Re-uploading same ticket must update in place without duplicates');
      }

      // 8c. Multi-file batch: 1 Bus Ticket (Rudra) + 1 Connecting Flight (final leg 6E-5122 for Rudra)
      const busPdf = await createMinimalPdfBuffer('INTRCITY BUS VOLVO-9400 PAX:Rudra Lalani');
      const connPdf = await createMinimalPdfBuffer('CONNECTING INDIGO PAX:Rudra Lalani');
      const multiForm = new FormData();
      multiForm.append('files', new Blob([new Uint8Array(busPdf)], { type: 'application/pdf' }), 'Rudra_Bus.pdf');
      multiForm.append('files', new Blob([new Uint8Array(connPdf)], { type: 'application/pdf' }), 'Rudra_Connecting.pdf');
      const multiRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: multiForm }
      );
      assert.equal(multiRes.status, 201);
      const multiJson = (await multiRes.json()) as any;
      assert.equal(multiJson.summary.totalFiles, 2);
      assert.equal(multiJson.summary.autoAppliedLegs, 2);

      freshMulti = await Household.findById(hhMulti._id).lean();
      const rudraAfter = freshMulti!.members.find((m: any) => String(m._id) === rudraId)!;
      assert.ok(rudraAfter.travelLegs.some((l: any) => l.mode === 'bus' && String(l.carrierCode).includes('VOLVO-9400')));
      assert.ok(rudraAfter.travelLegs.some((l: any) => l.mode === 'flight' && String(l.carrierCode).includes('6E-5122')));

      // Verify manual TravelBatch creation handles `bus` mode cleanly (auto-cluster removed)
      const manualBusOut = await createManualTravelBatch({
        agencyId,
        weddingId,
        direction: 'arrival',
        mode: 'bus',
        vehicleType: 'bus',
        vehicleLabel: 'Volvo 9400 Coach',
        capacity: 32,
        householdIds: [String(hhMulti._id)],
        actorName: 'OCR Test Planner',
      });
      assert.equal(manualBusOut.batch.mode, 'bus', 'createManualTravelBatch must support bus mode');

      // 8d. Single 2-Page Combined Family Aadhaar PDF -> split & masked in memory into 2 separate 1-page PDFs
      const multiIdDoc = await PDFDocument.create();
      multiIdDoc.setTitle('MULTI_ID PAGE1:Vikrant Lalani:5511|PAGE2:Tina Lalani:6622 1122 3344 5511');
      const p1 = multiIdDoc.addPage([400, 260]);
      p1.drawText('Page 1 Vikrant Aadhaar', { x: 24, y: 200, size: 14 });
      const p2 = multiIdDoc.addPage([400, 260]);
      p2.drawText('Page 2 Tina Aadhaar', { x: 24, y: 200, size: 14 });
      const multiIdBuf = Buffer.from(await multiIdDoc.save({ useObjectStreams: false }));

      const idBatchForm = new FormData();
      idBatchForm.append(
        'files',
        new Blob([new Uint8Array(multiIdBuf)], { type: 'application/pdf' }),
        'Lalani_Family_Aadhaar_2Pages.pdf'
      );
      const idBatchRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: idBatchForm }
      );
      assert.equal(idBatchRes.status, 201);
      const idBatchJson = (await idBatchRes.json()) as any;
      // Phase 1 Option 2: unrasterized multi-page PDF IDs fail closed when maskSensitiveIds !== false
      assert.equal(
        idBatchJson.summary.autoAppliedIds,
        0,
        'Option 2: unrasterized multi-page PDF ID must NOT be pseudo-masked or auto-attached'
      );
      assert.ok(
        (idBatchJson.results || []).some((r: any) =>
          String(r?.message || r?.error || '').toLowerCase().includes('jpg') ||
          String(r?.message || r?.error || '').toLowerCase().includes('png') ||
          r?.code === 'ID_PDF_REQUIRES_RASTERIZED_IMAGE' ||
          r?.status === 'failed' ||
          r?.status === 'error' ||
          r?.status === 'skipped'
        ),
        'Option 2: failed PDF ID batch result must be reported cleanly'
      );
      freshMulti = await Household.findById(hhMulti._id).lean();
      assert.ok(!freshMulti!.members.find((m: any) => String(m._id) === vikrantId)!.idDocKey);
      assert.ok(!freshMulti!.members.find((m: any) => String(m._id) === tinaId)!.idDocKey);
      console.log('  8d. Option 2 verified: unrasterized multi-page PDF ID failed closed without attaching.');

      // 8e. Audio upload strictly blocked (Zero-Audio-Download law)
      const audioForm = new FormData();
      audioForm.append('files', new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/ogg' }), 'voice.ogg');
      const audioRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: audioForm }
      );
      assert.equal(audioRes.status, 403);
      assert.equal(((await audioRes.json()) as any).code, 'AUDIO_DOWNLOAD_FORBIDDEN');

      // 8f. Real-world Gemini 0-1000 box coordinates + 0-100 confidence + null strings normalization
      const normalizedGemini = WeddingOcrResultSchema.parse(
        normalizeRawGeminiOcrPayload({
          documentClass: 'id_doc',
          confidence: 96,
          idProof: {
            idType: 'aadhaar_masked',
            holderName: 'Mahesh Agarwal',
            last4Digits: '2345 6789 4829',
            isAlreadyMasked: false,
            pageIndex: 0,
            confidence: 94,
            sensitiveRegions: [
              { xPct: 180, yPct: 580, wPct: 480, hPct: 140, label: 'id_number' },
              { xPct: 680, yPct: 300, wPct: 260, hPct: 440, label: 'qr_code' },
            ],
          },
          ticket: null,
        })
      );
      assert.equal(normalizedGemini.confidence, 0.96);
      assert.equal(normalizedGemini.idProof?.last4Digits, '4829');
      assert.equal(normalizedGemini.idProof?.sensitiveRegions[0].xPct, 18);
      assert.equal(normalizedGemini.idProof?.sensitiveRegions[0].wPct, 48);

      // 8g. UTS / unreserved train fallback (`Not specified` strip, carrier default, station->destinationCity & DD-MM-YYYY IST parsing)
      const normalizedUts = WeddingOcrResultSchema.parse(
        normalizeRawGeminiOcrPayload({
          documentClass: 'travel_ticket',
          confidence: 95,
          ticket: {
            mode: 'train',
            direction: 'arrival',
            carrier: 'Indian Railways',
            flightOrTrainNumber: 'Not specified',
            originCity: 'Thane',
            destinationCity: 'Seawoods D K M 22',
            terminalOrStation: 'Seawoods D K M 22',
            localDepartureIso: '19-12-2026 13:49',
            passengerNames: ['Not specified'],
          },
        })
      );
      assert.equal(normalizedUts.ticket?.carrier, 'Indian Railways');
      assert.equal(normalizedUts.ticket?.flightOrTrainNumber, undefined);
      assert.equal(normalizedUts.ticket?.destinationCity, 'Seawoods D K');
      assert.deepEqual(normalizedUts.ticket?.passengerNames, []);
      const utsUtc = localDateTimeToUtcInTimeZone(normalizedUts.ticket?.localDepartureIso, 'Asia/Kolkata');
      assert.equal(utsUtc?.toISOString(), '2026-12-19T08:19:00.000Z');

      const irctcMonUtc = localDateTimeToUtcInTimeZone('Mon, 26 Oct 26 07:30', 'Asia/Kolkata');
      assert.equal(irctcMonUtc?.toISOString(), '2026-10-26T02:00:00.000Z');
      const cleanedPromptLeak = WeddingOcrResultSchema.parse(
        normalizeRawGeminiOcrPayload({
          documentClass: 'travel_ticket',
          confidence: 0.98,
          tickets: [
            {
              mode: 'train',
              direction: 'arrival',
              carrier: 'Indian Railways',
              flightOrTrainNumber: '12133 MANGALURU EXP',
              originCity: 'THANE',
              destinationCity: 'MADGAON',
              terminalOrStation: 'MADGAON (MAO) (Destination City: Madgaon, Goa - Venue City',
              localDepartureIso: '2026-10-25T00:00',
              localArrivalIso: '2026-10-26T07:30',
              passengerNames: ['HITESH JAYANTILA'],
            },
          ],
        })
      );
      assert.equal(cleanedPromptLeak.tickets?.[0]?.terminalOrStation, 'MADGAON (MAO)');
      assert.equal(cleanedPromptLeak.tickets?.[0]?.flightOrTrainNumber, '12133 MANGALURU EXP');

      // 8h. Waitlisted IRCTC train ticket -> held in Needs Review even with matched name & high conf, and skipped by pickup clustering
      const wlPdf = await createMinimalPdfBuffer('IRCTC 12964 RLWL 14 PAX:Vikrant Lalani');
      const wlForm = new FormData();
      wlForm.append('files', new Blob([new Uint8Array(wlPdf)], { type: 'application/pdf' }), 'Vikrant_Waitlist.pdf');
      const wlRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: wlForm }
      );
      assert.equal(wlRes.status, 201);
      const wlJson = (await wlRes.json()) as any;
      assert.equal(wlJson.summary.autoAppliedLegs, 0, 'Waitlisted ticket must NOT auto-apply to travelLegs');
      assert.equal(wlJson.summary.needsReviewCount, 1, 'Waitlisted ticket must queue in Needs Review');
      assert.equal(wlJson.results[0].status, 'needs_review');
      assert.ok(wlJson.results[0].message.includes('Waitlisted'));

      const cnfNorm = WeddingOcrResultSchema.parse(
        normalizeRawGeminiOcrPayload({
          documentClass: 'travel_ticket',
          confidence: 0.98,
          tickets: [
            {
              mode: 'train',
              direction: 'arrival',
              carrier: 'Indian Railways',
              flightOrTrainNumber: '12133 MANGALURU EXP',
              originCity: 'Thane',
              destinationCity: 'Madgaon',
              terminalOrStation: 'Madgaon',
              localDepartureIso: '2026-10-25T00:00',
              localArrivalIso: '2026-10-26T07:30',
              bookingStatus: 'unknown',
              bookingStatusDetail: 'CNF/S5/22/UB',
              pnrOrBookingRef: 'PNR: 8255435352',
              passengerNames: ['Hitesh Jayantila'],
            },
          ],
        })
      );
      assert.equal(cnfNorm.tickets?.[0]?.bookingStatus, 'confirmed');
      assert.equal(cnfNorm.tickets?.[0]?.bookingStatusDetail, 'CNF/S5/22/UB');
      assert.equal(cnfNorm.tickets?.[0]?.pnrOrBookingRef, '8255435352');
      console.log('  8. Multi-doc batch OCR (roundtrip, partial match, duplicate upsert, bus cluster, multi-page ID split, WL guard, CNF & PNR) passed.');

      // ------------------------------------------------------------------
      // 9. ID Proof Name/DOB/Age/Gender/PAN Extraction + Configurable maskSensitiveIds Toggle
      // ------------------------------------------------------------------
      // 9a. Default (maskSensitiveIds: true): flat-masked PNG extracts DOB/Age/Gender without persisting raw idNumber (Option 2)
      const maskedRichPngBase = await sharp({
        create: { width: 420, height: 260, channels: 3, background: { r: 248, g: 245, b: 238 } },
      })
        .png()
        .toBuffer();
      const maskedRichIdPng = Buffer.concat([
        maskedRichPngBase,
        Buffer.from('\nAADHAAR HOLDER:Himank Lalani AADHAAR 8877 6655 4433 IDNUM:887766554433 DOB:12-03-1990 AGE:36 GENDER:Male\n'),
      ]);
      const maskedRichForm = new FormData();
      maskedRichForm.append(
        'files',
        new Blob([new Uint8Array(maskedRichIdPng)], { type: 'image/png' }),
        'Himank_Rich_Masked.png'
      );
      const maskedRichRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: maskedRichForm }
      );
      assert.equal(maskedRichRes.status, 201);
      freshMulti = await Household.findById(hhMulti._id).lean();
      const himankRich = freshMulti!.members.find((m: any) => String(m._id) === himankId)!;
      assert.equal(himankRich.idMaskedOnServer, true);
      assert.equal(himankRich.idDateOfBirth, '1990-03-12');
      assert.equal(himankRich.age, 36);
      assert.equal(himankRich.gender, 'male');
      assert.equal(himankRich.idNumberEncrypted, undefined, 'When maskSensitiveIds is true, full ID number must NOT be persisted');

      // 9b. Toggle maskSensitiveIds = false in Wedding Setup -> full PAN / ID number encrypted at rest, decrypted for Planner & Hotel
      const toggleOffRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/invite-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ maskSensitiveIds: false }),
      });
      assert.equal(toggleOffRes.status, 200);
      const toggleOffJson = (await toggleOffRes.json()) as any;
      assert.equal(toggleOffJson.wedding.maskSensitiveIds, false);

      const panPdf = await createMinimalPdfBuffer(
        'PAN HOLDER:Rudra Lalani IDNUM:ABCDE1234F DOB:14-08-2002 AGE:24 GENDER:Male'
      );
      const panForm = new FormData();
      panForm.append('files', new Blob([new Uint8Array(panPdf)], { type: 'application/pdf' }), 'Rudra_PAN.pdf');
      const panRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/households/${String(hhMulti._id)}/ocr-upload`,
        { method: 'POST', headers: { Cookie: plannerCookie }, body: panForm }
      );
      assert.equal(panRes.status, 201);
      const panJson = (await panRes.json()) as any;
      assert.equal(panJson.summary.autoAppliedIds, 1);

      const rawDbMulti = await Household.findById(hhMulti._id).lean();
      const rudraDb = rawDbMulti!.members.find((m: any) => String(m._id) === rudraId)!;
      assert.equal(rudraDb.idDocumentType, 'pan');
      assert.equal(rudraDb.idMaskedOnServer, false);
      assert.equal(rudraDb.idDateOfBirth, '2002-08-14');
      assert.equal(rudraDb.age, 24);
      assert.equal(rudraDb.gender, 'male');
      assert.ok(String(rudraDb.idNumberEncrypted || '').startsWith('enc:v1:'), 'Full PAN must be encrypted at rest');

      const plannerHhRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/households`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(plannerHhRes.status, 200);
      const plannerHhJson = (await plannerHhRes.json()) as any;
      const apiHhMulti = plannerHhJson.households.find((h: any) => String(h._id) === String(hhMulti._id));
      const apiRudra = apiHhMulti.members.find((m: any) => String(m._id) === rudraId);
      assert.equal(apiRudra.idNumber, 'ABCDE1234F', 'Planner view should receive decrypted PAN when maskSensitiveIds is false');
      assert.equal(apiRudra.idNumberEncrypted, undefined, 'Ciphertext field must never leak into Planner API response');

      // Assign Room to hhMulti & verify Hotel CSV manifest + Hotel Desk expose age/gender/DOB/PAN while Guest Portal hides ciphertext
      await Room.create({
        agencyId,
        weddingId,
        hotelName: 'Oberoi Udaivilas',
        wing: 'Palace',
        floor: '1st Floor',
        roomNumber: '205',
        unitType: 'room',
        capacity: 4,
        assignedHouseholdId: hhMulti._id,
        visibility: 'published',
      });

      const hotelZipUnmaskedRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/exports/hotel-id-zip`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ hotelName: 'Oberoi Udaivilas' }),
        }
      );
      assert.equal(hotelZipUnmaskedRes.status, 200);
      const hotelZipUnmaskedBuf = Buffer.from(await hotelZipUnmaskedRes.arrayBuffer());
      const unmaskedZipEntries = parseZipEntries(hotelZipUnmaskedBuf);
      const unmaskedManifest = unmaskedZipEntries.get('Hotel_CheckIn_Manifest.csv')?.toString('utf8') || '';
      assert.ok(unmaskedManifest.includes('ABCDE1234F'), 'Hotel_CheckIn_Manifest.csv must include unmasked PAN when toggle is off');
      assert.ok(unmaskedManifest.includes('2002-08-14'), 'Hotel_CheckIn_Manifest.csv must include DOB');
      assert.ok(unmaskedManifest.includes('"24","male","2002-08-14"'), 'Hotel_CheckIn_Manifest.csv must include Age, Gender & DOB');

      // Hotel Desk exposes age, gender & unmasked PAN when toggle is off, while Guest Portal never exposes idNumberEncrypted
      const oberoiDeskCreate = await fetch(`${baseUrl}/planner/weddings/${weddingId}/hotel-desk-links`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ hotelName: 'Oberoi Udaivilas', label: 'Oberoi Desk' }),
      });
      assert.equal(oberoiDeskCreate.status, 200);
      const oberoiDeskJson = (await oberoiDeskCreate.json()) as any;
      const oberoiRes = await fetch(
        `${baseUrl}/${slug}/hotel-desk?t=${encodeURIComponent(oberoiDeskJson.link.token)}`
      );
      assert.equal(oberoiRes.status, 200);
      const oberoiData = (await oberoiRes.json()) as any;
      const room205 = (oberoiData.rooms || []).find((r: any) => r.roomNumber === '205');
      const deskRudra = room205?.guests?.find((g: any) => String(g.memberId) === rudraId);
      assert.equal(deskRudra?.idNumber, 'ABCDE1234F', 'Hotel Desk must display unmasked PAN when toggle is off');
      assert.equal(deskRudra?.age, 24);
      assert.equal(deskRudra?.gender, 'male');

      const guestPortalARes = await fetch(`${baseUrl}/guest/portal/${slug}/me`, {
        headers: { Cookie: cookieA },
      });
      assert.equal(guestPortalARes.status, 200);
      const guestPortalText = await guestPortalARes.text();
      assert.ok(!guestPortalText.includes('idNumberEncrypted'), 'Guest portal must never leak idNumberEncrypted');

      // Restore maskSensitiveIds = true so wedding returns cleanly to default privacy state
      await fetch(`${baseUrl}/planner/weddings/${weddingId}/invite-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ maskSensitiveIds: true }),
      });
      console.log('  9. ID Proof Name/DOB/Age/Gender/PAN extraction & configurable maskSensitiveIds toggle passed.');

      console.log('✅ ALL SUITE 20v PHASE 8B TESTS PASSED SUCCESSFULLY!');
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('❌ Suite 20v FAILED:', err);
  process.exit(1);
});
