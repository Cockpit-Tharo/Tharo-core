import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import {
  requestWeddingOtp,
  verifyPlannerOrHostOtp,
} from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { processWeddingInboundWebhook } from '../services/inboundReplyService';
import { handleWeddingGuestConciergeInbound } from '../../core/pipo/wedding/weddingGuestConciergeService';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getMessageJobModel from '../models/MessageJob';
import getWeddingUserModel from '../models/WeddingUser';
import { signWeddingUserJwt } from '../middleware/weddingAuth';

async function httpJson(
  baseUrl: string,
  method: string,
  path: string,
  headers: Record<string, string> = {},
  body?: any
) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let data: any = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

function buildMetaInboundTextWebhook(params: {
  phoneNumberId: string;
  fromDigits: string;
  wamid: string;
  text: string;
  timestampSec?: number;
}) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'messages',
            value: {
              metadata: { phone_number_id: params.phoneNumberId },
              contacts: [{ profile: { name: 'Guest Family' } }],
              messages: [
                {
                  id: params.wamid,
                  from: params.fromDigits,
                  type: 'text',
                  text: { body: params.text },
                  timestamp: String(params.timestampSec || Math.floor(Date.now() / 1000)),
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

function buildMetaCoexEchoWebhook(params: {
  phoneNumberId: string;
  toDigits: string;
  wamid: string;
  text: string;
}) {
  return {
    object: 'whatsapp_business_account',
    entry: [
      {
        changes: [
          {
            field: 'smb_message_echoes',
            value: {
              metadata: { phone_number_id: params.phoneNumberId },
              message_echoes: [
                {
                  id: params.wamid,
                  to: params.toDigits,
                  type: 'text',
                  text: { body: params.text },
                  timestamp: String(Math.floor(Date.now() / 1000)),
                },
              ],
            },
          },
        ],
      },
    ],
  };
}

async function main() {
  console.log(
    '=== THARO WEDDING OS — PHASE 8.3 SUITE 23v (DUAL-MODE PIPO AI COPILOT & MANUAL 24x7 CONCIERGE) ==='
  );
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';
  process.env.WEDDING_FORCE_MOCK_PIPO = 'true';

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const seedAgency = await getWeddingAgencyModel().create({
      name: 'Utsav Pipo Studio',
      slug: `utsav-pipo-studio-${Date.now()}`,
    });
    await getWeddingUserModel().create({
      agencyId: seedAgency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Rhea Lead Planner',
      phoneE164: '+919820830001',
      isActive: true,
    });
    const otp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820830001',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp.challengeId,
      code: otp.devPreviewCode!,
      agencyName: 'Utsav Pipo Studio',
      name: 'Rhea Lead Planner',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_83_${Date.now()}`,
      planType: 'pro_agency',
      maxActiveWeddings: 10,
      addEventCredits: 5,
    });

    const app = express();
    app.use(cookieParser());
    app.use(express.json());
    app.use('/api/wedding', weddingRouter);

    const httpServer = await new Promise<import('node:http').Server>((resolve) => {
      const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
    });

    try {
      const addr = httpServer.address() as import('node:net').AddressInfo;
      const baseUrl = `http://127.0.0.1:${addr.port}/api/wedding`;
      const plannerCookie = `wed_planner_sid=${plannerAuth.token}`;

      const [wedResA, wedResB] = await Promise.all([
        httpJson(
          baseUrl,
          'POST',
          '/planner/weddings',
          { Cookie: plannerCookie },
          {
            title: 'Ananya & Vivaan Udaipur',
            partner1: 'Ananya',
            partner2: 'Vivaan',
            venueCity: 'Udaipur',
            venueName: 'Taj Lake Palace',
            venueCountry: 'IN',
            venueTimezone: 'Asia/Kolkata',
            startDate: new Date('2026-12-27T10:00:00Z').toISOString(),
            endDate: new Date('2026-12-30T18:00:00Z').toISOString(),
            autoSeedCeremonies: false,
          }
        ),
        httpJson(
          baseUrl,
          'POST',
          '/planner/weddings',
          { Cookie: plannerCookie },
          {
            title: 'Tara & Kabir Goa',
            partner1: 'Tara',
            partner2: 'Kabir',
            venueCity: 'Goa',
            venueName: 'W Goa',
            venueCountry: 'IN',
            venueTimezone: 'Asia/Kolkata',
            startDate: new Date('2027-01-20T10:00:00Z').toISOString(),
            endDate: new Date('2027-01-22T18:00:00Z').toISOString(),
            autoSeedCeremonies: false,
          }
        ),
      ]);
      assert.equal(wedResA.status, 201);
      assert.equal(wedResB.status, 201);

      const wedAId = String(wedResA.data.wedding._id);
      const wedBId = String(wedResB.data.wedding._id);

      const Wedding = getWeddingModelDef();
      const Agency = getWeddingAgencyModel();
      const Ceremony = getCeremonyModel();
      const Household = getHouseholdModel();
      const Room = getRoomModel();
      const TravelBatch = getTravelBatchModel();
      const MessageJob = getMessageJobModel();
      const WeddingUser = getWeddingUserModel();

      const testPhoneNumberId = 'pid_p83_udaipur';
      await Agency.updateOne(
        { _id: agencyId },
        {
          $set: {
            'wabaConfig.mode': 'agency_waba',
            'wabaConfig.phoneNumberId': testPhoneNumberId,
            'wabaConfig.displayPhoneNumber': '+919999000083',
            'wabaConfig.coExEnabled': true,
          },
        }
      );
      await Wedding.updateOne(
        { _id: wedAId },
        {
          $set: {
            hostSideIsolation: true,
            'wabaOverride.useAgencyDefault': false,
            'wabaOverride.senderMode': 'host_coex',
            'wabaOverride.phoneNumberId': testPhoneNumberId,
            'wabaOverride.displayPhoneNumber': '+919999000083',
            'wabaOverride.coExEnabled': true,
            'wabaOverride.connectionStatus': 'connected',
          },
        }
      );

      // Ceremonies: Haldi (public/invited) + Secret Sangeet (isPrivate: true, UNINVITED for Kapoor)
      const [haldi, secretSangeet] = await Ceremony.create([
        {
          agencyId,
          weddingId: wedAId,
          title: 'Haldi',
          phaseKey: 'haldi',
          sortOrder: 1,
          startTime: new Date('2026-12-27T05:30:00Z'), // 11:00 AM IST
          endTime: new Date('2026-12-27T08:00:00Z'),
          venueName: 'Surya Courtyard',
          dressCode: 'Marigold Yellow',
          isPrivate: false,
          state: 'scheduled',
          themeTokens: wedResA.data.wedding.baseThemeTokens,
        },
        {
          agencyId,
          weddingId: wedAId,
          title: 'Secret Sangeet',
          phaseKey: 'sangeet',
          sortOrder: 2,
          startTime: new Date('2026-12-27T14:00:00Z'),
          endTime: new Date('2026-12-27T18:00:00Z'),
          venueName: 'Hidden Crystal Ballroom',
          dressCode: 'Black Tie Velvet',
          isPrivate: true,
          state: 'scheduled',
          themeTokens: wedResA.data.wedding.baseThemeTokens,
        },
      ]);

      // Households:
      // 1. Kapoor Family (bride side, invited to Haldi only, arriving leg unassigned)
      // 2. CoEx Family (bride side, pending)
      // 3. OptOut STOP Family (groom side, pending)
      const [hhKapoor, hhCoex, hhStop] = await Household.create([
        {
          agencyId,
          weddingId: wedAId,
          householdName: 'Kapoor Family',
          salutation: 'Shri',
          accessToken: 'tok_kapoor_p83',
          side: 'bride',
          vipTier: 'vip',
          guestOrigin: 'outstation',
          needsRoom: 'yes',
          needsPickup: 'yes',
          primaryPhoneE164: '+919820830101',
          rsvpStatus: 'pending',
          members: [
            {
              fullName: 'Vikram Kapoor',
              salutation: 'Shri',
              isPrimary: true,
              phoneE164: '+919820830101',
              invitedCeremonyIds: [haldi._id],
              ceremonyRsvps: [{ ceremonyId: haldi._id, status: 'pending' }],
              dietaryTags: ['Vegetarian'],
              travelLegs: [
                {
                  direction: 'arrival',
                  mode: 'flight',
                  carrierCode: '6E 512',
                  originCity: 'Mumbai',
                  arrivalTime: new Date('2026-12-27T04:00:00Z'),
                  pickupStatus: 'pending',
                },
              ],
            },
          ],
        },
        {
          agencyId,
          weddingId: wedAId,
          householdName: 'Mehta CoEx Family',
          salutation: 'Smt',
          accessToken: 'tok_mehta_p83',
          side: 'bride',
          guestOrigin: 'outstation',
          needsRoom: 'yes',
          primaryPhoneE164: '+919820830102',
          rsvpStatus: 'pending',
          members: [
            {
              fullName: 'Asha Mehta',
              salutation: 'Smt',
              isPrimary: true,
              phoneE164: '+919820830102',
              invitedCeremonyIds: [haldi._id],
              ceremonyRsvps: [{ ceremonyId: haldi._id, status: 'pending' }],
            },
          ],
        },
        {
          agencyId,
          weddingId: wedAId,
          householdName: 'Grover Groom Family',
          salutation: 'Mr',
          accessToken: 'tok_grover_p83',
          side: 'groom',
          guestOrigin: 'outstation',
          needsRoom: 'yes',
          primaryPhoneE164: '+919820830103',
          rsvpStatus: 'pending',
          members: [
            {
              fullName: 'Rohan Grover',
              salutation: 'Mr',
              isPrimary: true,
              phoneE164: '+919820830103',
              invitedCeremonyIds: [haldi._id],
              ceremonyRsvps: [{ ceremonyId: haldi._id, status: 'pending' }],
            },
          ],
        },
      ]);

      // Room 304 assigned in `draft_assigned` (Hidden from Guests!) + Pickup Batch
      const room304 = await Room.create({
        agencyId,
        weddingId: wedAId,
        hotelName: 'Taj Lake Palace',
        wing: 'Palace Wing',
        floor: '3',
        roomNumber: '304',
        roomType: 'suite',
        capacity: 3,
        assignedHouseholdId: hhKapoor._id,
        visibility: 'draft_assigned',
      });
      await Household.updateOne({ _id: hhKapoor._id }, { $set: { roomIds: [room304._id] } });

      const arrivalBatch = await TravelBatch.create({
        agencyId,
        weddingId: wedAId,
        batchLabel: 'Airport Morning Innova-1',
        direction: 'arrival',
        mode: 'flight',
        windowStart: new Date('2026-12-27T03:30:00Z'),
        windowEnd: new Date('2026-12-27T05:00:00Z'),
        vehicleType: 'suv',
        vehicleLabel: 'Innova Crysta RJ-27-1001',
        capacity: 4,
        driverName: 'Mahesh Ji',
        driverPhoneE164: '+919820830999',
        memberStops: [],
      });

      // ── TEST 1: Default Concierge OFF -> 0 AI Replies ─────────────────────────────────
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_off_1',
          text: 'When is Haldi?',
        })
      );
      assert.equal(
        await MessageJob.countDocuments({ weddingId: wedAId, autoStage: 'pipo_concierge' }),
        0,
        'Concierge disabled by default must generate 0 AI replies'
      );

      // ── TEST 2: Enable Concierge (Jain tone) -> Invited Ceremony Answered ───────────
      const cfgRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/pipo/config`,
        { Cookie: plannerCookie },
        {
          conciergeEnabled: true,
          culturalTone: 'jain_en',
          allowGuestRsvpUpdates: true,
          quietHoursEnabled: false,
        }
      );
      assert.equal(cfgRes.status, 200);
      assert.equal(cfgRes.data.pipoConfig.conciergeEnabled, true);
      assert.equal(cfgRes.data.pipoConfig.culturalTone, 'jain_en');

      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_haldi_q1',
          text: 'When is Haldi?',
        })
      );
      const haldiJob = await MessageJob.findOne({
        weddingId: wedAId,
        householdId: hhKapoor._id,
        autoStage: 'pipo_concierge',
      }).lean();
      assert.ok(haldiJob, 'Pipo concierge must queue+send reply for Haldi');
      assert.equal(haldiJob.templateCategory, 'service_24h');
      assert.ok(haldiJob.resolvedBody.includes('Jai Jinendra'), 'Should apply Jain tone greeting');
      assert.ok(haldiJob.resolvedBody.includes('Surya Courtyard'), 'Should include Haldi venue');

      // ── TEST 3: Privacy Guard 1 — Uninvited isPrivate Ceremony NEVER Disclosed or Mutated ──
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_priv_q1',
          text: 'When is Secret Sangeet? We will attend Secret Sangeet!',
        })
      );
      const privReply = await MessageJob.findOne({
        weddingId: wedAId,
        replyToWamid: 'wamid_priv_q1',
        autoStage: 'pipo_concierge',
      }).lean();
      assert.ok(privReply);
      assert.ok(
        !privReply.resolvedBody.includes('Hidden Crystal Ballroom') &&
          !privReply.resolvedBody.includes('Secret Sangeet'),
        'Must NEVER disclose uninvited isPrivate ceremony name or venue'
      );
      const freshKapoorPriv = await Household.findById(hhKapoor._id).lean();
      assert.equal(
        freshKapoorPriv?.members[0].ceremonyRsvps.length,
        1,
        'Must NOT mutate RSVP or add uninvited private ceremony'
      );
      assert.equal(freshKapoorPriv?.members[0].ceremonyRsvps[0].status, 'pending');

      // ── TEST 4: Privacy Guard 2 — draft_assigned Room NEVER Disclosed Until Published ──
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_room_draft',
          text: 'What is my room number?',
        })
      );
      const draftRoomReply = await MessageJob.findOne({
        weddingId: wedAId,
        replyToWamid: 'wamid_room_draft',
        autoStage: 'pipo_concierge',
      }).lean();
      assert.ok(draftRoomReply);
      assert.ok(
        !draftRoomReply.resolvedBody.includes('304'),
        'draft_assigned room number 304 must stay hidden from guest'
      );

      await Room.updateOne({ _id: room304._id }, { $set: { visibility: 'published' } });
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_room_pub',
          text: 'What is my room number?',
        })
      );
      const pubRoomReply = await MessageJob.findOne({
        weddingId: wedAId,
        replyToWamid: 'wamid_room_pub',
        autoStage: 'pipo_concierge',
      }).lean();
      assert.ok(pubRoomReply?.resolvedBody.includes('304'), 'Published room 304 must be shared cleanly');

      // ── TEST 5: Off-Topic Decline ────────────────────────────────────────────────────
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_offtopic',
          text: 'What is Bitcoin price today and write python code?',
        })
      );
      const offtopicReply = await MessageJob.findOne({
        weddingId: wedAId,
        replyToWamid: 'wamid_offtopic',
        autoStage: 'pipo_concierge',
      }).lean();
      assert.ok(offtopicReply?.resolvedBody.toLowerCase().includes('only assist'), 'Should politely decline off-topic');

      // ── TEST 6: Bounded In-Chat RSVP + Dietary Update ────────────────────────────────
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_rsvp_inchat',
          text: 'We will attend Haldi and prefer Jain food',
        })
      );
      const kapoorAfterRsvp = await Household.findById(hhKapoor._id).lean();
      assert.equal(kapoorAfterRsvp?.rsvpStatus, 'confirmed');
      assert.ok(kapoorAfterRsvp?.members[0].dietaryTags.includes('Jain'));

      // ── TEST 7: Instant Handoff Phrase + ZERO Auto-Resume Permanent Suppression ──────
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830101',
          wamid: 'wamid_human_req',
          text: 'Please let me talk to human planner',
        })
      );
      const kapoorHuman = await Household.findById(hhKapoor._id).lean();
      assert.equal(kapoorHuman?.pipoChatMode, 'human');
      assert.ok(kapoorHuman?.pipoHandedOffAt);

      const countBeforeFutureFollowup = await MessageJob.countDocuments({
        weddingId: wedAId,
        householdId: hhKapoor._id,
        autoStage: 'pipo_concierge',
      });
      // Simulate inbound 7 days later via direct concierge call with future receivedAt
      const futureOutcome = await handleWeddingGuestConciergeInbound({
        agencyId,
        weddingId: wedAId,
        householdId: String(hhKapoor._id),
        fromPhoneE164: '+919820830101',
        wamid: 'wamid_future_7d',
        textBody: 'When is Haldi?',
        replyType: 'text',
        receivedAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      });
      assert.equal(futureOutcome.handled, false);
      assert.equal(futureOutcome.reason, 'HUMAN_MODE_SILENT');
      assert.equal(
        await MessageJob.countDocuments({
          weddingId: wedAId,
          householdId: hhKapoor._id,
          autoStage: 'pipo_concierge',
        }),
        countBeforeFutureFollowup,
        'Human mode must remain permanently silent with ZERO auto-resume'
      );

      // Manually switch back to Pipo 24x7 via PATCH .../pipo-mode
      const modePipoRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/households/${hhKapoor._id}/pipo-mode`,
        { Cookie: plannerCookie },
        { mode: 'pipo' }
      );
      assert.equal(modePipoRes.status, 200);
      assert.equal(modePipoRes.data.pipoChatMode, 'pipo');

      // ── TEST 8A: Planner Manual Chat Reply Flips Permanently to Human ────────────────
      const chatSendRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/chats/send`,
        { Cookie: plannerCookie },
        { householdId: String(hhKapoor._id), text: 'Namaste Kapoor ji, planner speaking here!' }
      );
      assert.equal(chatSendRes.status, 200);
      const kapoorAfterPlannerReply = await Household.findById(hhKapoor._id).lean();
      assert.equal(kapoorAfterPlannerReply?.pipoChatMode, 'human');

      // ── TEST 8B: Meta CoEx Echo Flips Permanently to Human ───────────────────────────
      await processWeddingInboundWebhook(
        buildMetaCoexEchoWebhook({
          phoneNumberId: testPhoneNumberId,
          toDigits: '919820830102',
          wamid: 'wamid_coex_echo_1',
          text: 'Replying directly from WhatsApp Business App',
        })
      );
      const mehtaAfterCoex = await Household.findById(hhCoex._id).lean();
      assert.equal(mehtaAfterCoex?.pipoChatMode, 'human');
      const mehtaSilent = await handleWeddingGuestConciergeInbound({
        agencyId,
        weddingId: wedAId,
        householdId: String(hhCoex._id),
        fromPhoneE164: '+919820830102',
        wamid: 'wamid_mehta_q2',
        textBody: 'What is Haldi time?',
        replyType: 'text',
      });
      assert.equal(mehtaSilent.reason, 'HUMAN_MODE_SILENT');

      // ── TEST 8C: STOP Opt-Out Flips OptOut=true + Human + 0 Replies ─────────────────
      await processWeddingInboundWebhook(
        buildMetaInboundTextWebhook({
          phoneNumberId: testPhoneNumberId,
          fromDigits: '919820830103',
          wamid: 'wamid_stop_1',
          text: 'STOP',
        })
      );
      const groverStop = await Household.findById(hhStop._id).lean();
      assert.equal(groverStop?.whatsappOptOut, true);
      assert.equal(groverStop?.pipoChatMode, 'human');
      assert.equal(
        await MessageJob.countDocuments({
          weddingId: wedAId,
          householdId: hhStop._id,
          autoStage: 'pipo_concierge',
        }),
        0,
        'STOP opt-out must produce ZERO replies'
      );

      // ── TEST 9: Quiet Hours Gate ─────────────────────────────────────────────────────
      await Wedding.updateOne({ _id: wedAId }, { $set: { 'pipoConfig.quietHoursEnabled': true } });
      await Household.updateOne({ _id: hhCoex._id }, { $set: { pipoChatMode: 'pipo' } });
      const quietOutcome = await handleWeddingGuestConciergeInbound({
        agencyId,
        weddingId: wedAId,
        householdId: String(hhCoex._id),
        fromPhoneE164: '+919820830102',
        wamid: 'wamid_quiet_1',
        textBody: 'When is Haldi?',
        replyType: 'text',
        receivedAt: new Date('2026-12-23T18:00:00Z'), // 23:30 IST
      });
      assert.equal(quietOutcome.handled, false);
      assert.equal(quietOutcome.reason, 'QUIET_HOURS');

      // ── TEST 10: Mode 1 Planner Copilot Read Tools + Single-Use Confirm Action ──────
      const readRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/chat`,
        { Cookie: plannerCookie },
        { message: 'Summarize confirmed heads and Jain / Veg catering count' }
      );
      assert.equal(readRes.status, 200);
      assert.equal(readRes.data.requiresConfirmation, false);
      assert.ok(readRes.data.toolsUsed.includes('getRsvpAndCateringSummary'));
      assert.ok(readRes.data.reply.includes('Jain: 1'));

      // Preview-only Targeted Reminder Draft -> 0 jobs before confirm
      const jobsBeforeDraft = await MessageJob.countDocuments({ weddingId: wedAId, autoStage: 'custom_group' });
      const draftRemRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/chat`,
        { Cookie: plannerCookie },
        { message: 'Draft WhatsApp reminder for pending households' }
      );
      assert.equal(draftRemRes.status, 200);
      assert.equal(draftRemRes.data.requiresConfirmation, true);
      const remToken = draftRemRes.data.stagedAction?.confirmToken;
      assert.ok(remToken);
      assert.equal(
        await MessageJob.countDocuments({ weddingId: wedAId, autoStage: 'custom_group' }),
        jobsBeforeDraft,
        'Preview draft must NOT queue MessageJobs before confirmation'
      );

      // Cross-wedding confirm attempt MUST fail 403
      const crossWedConfirm = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedBId}/pipo/confirm-action`,
        { Cookie: plannerCookie },
        { confirmToken: remToken }
      );
      assert.equal(crossWedConfirm.status, 403);

      // Confirm on wedA succeeds -> Replay MUST fail 404
      const confirmRemRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/confirm-action`,
        { Cookie: plannerCookie },
        { confirmToken: remToken }
      );
      assert.equal(confirmRemRes.status, 200);
      assert.equal(confirmRemRes.data.success, true);

      const replayRemRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/confirm-action`,
        { Cookie: plannerCookie },
        { confirmToken: remToken }
      );
      assert.equal(replayRemRes.status, 404, 'Replaying confirmToken must be rejected');

      // Draft & Confirm Household Note
      const draftNoteRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/chat`,
        { Cookie: plannerCookie },
        { message: 'Add note for Kapoor Family: "Airport VIP garland welcome"' }
      );
      assert.equal(draftNoteRes.status, 200);
      assert.equal(draftNoteRes.data.requiresConfirmation, true);
      const kapoorPreNote = await Household.findById(hhKapoor._id).lean();
      assert.ok(!String(kapoorPreNote?.internalNotes || '').includes('Airport VIP garland'));
      const confirmNoteRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/confirm-action`,
        { Cookie: plannerCookie },
        { confirmToken: draftNoteRes.data.stagedAction.confirmToken }
      );
      assert.equal(confirmNoteRes.status, 200);
      const kapoorPostNote = await Household.findById(hhKapoor._id).lean();
      assert.ok(String(kapoorPostNote?.internalNotes || '').includes('Airport VIP garland'));

      // Draft & Confirm Pickup Assignment Suggestion
      const draftPickupRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/chat`,
        { Cookie: plannerCookie },
        { message: 'Suggest pickup assignment for Kapoor Family' }
      );
      assert.equal(draftPickupRes.status, 200);
      assert.equal(draftPickupRes.data.requiresConfirmation, true);
      const batchPreConfirm = await TravelBatch.findById(arrivalBatch._id).lean();
      assert.equal(batchPreConfirm?.memberStops.length, 0);
      const confirmPickupRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/confirm-action`,
        { Cookie: plannerCookie },
        { confirmToken: draftPickupRes.data.stagedAction.confirmToken }
      );
      assert.equal(confirmPickupRes.status, 200);
      const batchPostConfirm = await TravelBatch.findById(arrivalBatch._id).lean();
      assert.equal(batchPostConfirm?.memberStops.length, 1);

      // ── TEST 11: View-Only Planner RBAC & Host Side Isolation ────────────────────────
      const viewOnlyUser = await WeddingUser.create({
        agencyId,
        role: 'planner',
        agencyRole: 'admin',
        name: 'View Only Coordinator',
        phoneE164: '+919820830555',
        allowedWeddingIds: [new mongoose.Types.ObjectId(wedAId)],
        weddingPermissions: [
          {
            weddingId: new mongoose.Types.ObjectId(wedAId),
            access: 'view',
            weddingRole: 'view_only',
            grantedAt: new Date(),
            grantedByUserId: new mongoose.Types.ObjectId(plannerAuth.user.userId),
          },
        ],
        isActive: true,
      });
      const viewJwt = signWeddingUserJwt({
        userId: String(viewOnlyUser._id),
        agencyId,
        role: 'planner',
        agencyRole: 'admin',
        name: viewOnlyUser.name,
        allowedWeddingIds: [wedAId],
        weddingPermissions: viewOnlyUser.weddingPermissions as any,
      });
      const viewCookie = `wed_planner_sid=${viewJwt}`;

      // Read-only query works for view-only user
      const viewRead = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/chat`,
        { Cookie: viewCookie },
        { message: 'List unassigned rooms' }
      );
      assert.equal(viewRead.status, 200);
      // Write draft is refused cleanly, and confirm-action + config are rejected with 403
      const viewDraft = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/pipo/chat`,
        { Cookie: viewCookie },
        { message: 'Draft WhatsApp reminder for pending households' }
      );
      assert.equal(viewDraft.status, 200);
      assert.equal(viewDraft.data.requiresConfirmation, false);
      const viewCfg = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/pipo/config`,
        { Cookie: viewCookie },
        { conciergeEnabled: false }
      );
      assert.equal(viewCfg.status, 403);
      const viewMode = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/households/${hhKapoor._id}/pipo-mode`,
        { Cookie: viewCookie },
        { mode: 'pipo' }
      );
      assert.equal(viewMode.status, 403);

      // Side-isolated Bride Host on hostRoutes POST /pipo/chat
      const hostBride = await WeddingUser.create({
        agencyId,
        role: 'host',
        hostSide: 'bride',
        name: 'Bride Mom',
        phoneE164: '+919820830777',
        allowedWeddingIds: [new mongoose.Types.ObjectId(wedAId)],
        isActive: true,
      });
      const hostJwt = signWeddingUserJwt({
        userId: String(hostBride._id),
        agencyId,
        role: 'host',
        hostSide: 'bride',
        name: hostBride.name,
        allowedWeddingIds: [wedAId],
      });
      const hostCookie = `wed_host_sid=${hostJwt}`;

      const hostPending = await httpJson(
        baseUrl,
        'POST',
        `/host/weddings/${wedAId}/pipo/chat`,
        { Cookie: hostCookie },
        { message: 'List pending households' }
      );
      assert.equal(hostPending.status, 200);
      assert.ok(!hostPending.data.reply.includes('Grover Groom'), 'Bride host must NEVER see Groom households');

      const hostWriteAttempt = await httpJson(
        baseUrl,
        'POST',
        `/host/weddings/${wedAId}/pipo/chat`,
        { Cookie: hostCookie },
        { message: 'Draft WhatsApp reminder for pending households' }
      );
      assert.equal(hostWriteAttempt.status, 200);
      assert.equal(hostWriteAttempt.data.requiresConfirmation, false);

      // Verify serialized chat state & sender-status return pipoChatMode / pipoConfig
      const [overviewRes, senderRes, hostDashRes] = await Promise.all([
        httpJson(baseUrl, 'GET', `/planner/chats/overview?weddingId=${wedAId}`, { Cookie: plannerCookie }),
        httpJson(baseUrl, 'GET', `/planner/weddings/${wedAId}/sender-status`, { Cookie: plannerCookie }),
        httpJson(baseUrl, 'GET', `/host/weddings/${wedAId}/dashboard`, { Cookie: hostCookie }),
      ]);
      assert.equal(overviewRes.status, 200);
      const kapoorOverview = overviewRes.data.threads.find(
        (t: any) => String(t.householdId) === String(hhKapoor._id)
      );
      assert.equal(kapoorOverview?.pipoChatMode, 'human');
      assert.equal(senderRes.data.pipoConfig?.culturalTone, 'jain_en');
      assert.equal(hostDashRes.data.wedding?.pipoConfig?.culturalTone, 'jain_en');

      console.log('ALL SUITE 23v DUAL-MODE PIPO AI TESTS PASSED!');
    } finally {
      httpServer.close();
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('SUITE 23v FAILED:', err);
  process.exit(1);
});
