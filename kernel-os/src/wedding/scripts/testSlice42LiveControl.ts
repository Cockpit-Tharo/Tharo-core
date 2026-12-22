import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import {
  assertCanCreateWedding,
  applyInternalEntitlementUpdate,
} from '../services/entitlementService';
import {
  requestWeddingOtp,
  verifyPlannerOrHostOtp,
  inviteHostToWedding,
} from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { resolvePortalCeremonyStateForHousehold } from '../services/ceremonyStateService';
import { subscribeWeddingSse } from '../adapters/events/WeddingEventBus';
import { computeCanonicalHash } from '../utils/cryptoUtils';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getMessageJobModel from '../models/MessageJob';
import getWeddingContactModel from '../models/WeddingContact';
import getWeddingUserModel from '../models/WeddingUser';
import getGuestGroupModel from '../models/GuestGroup';

async function main() {
  console.log('=== THARO WEDDING OS — SLICE 4.2 SUITE 18v (LIVE CONTROL, CHAINED SEND, WALK-IN & CATERER LINK) ===');
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    // 1. Setup Planner Agency + Plan Entitlements + Wedding + 3 Ceremonies
    const otp1 = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820420001',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp1.challengeId,
      code: otp1.devPreviewCode!,
      agencyName: 'Slice 4.2 Live Agency',
      name: 'Meera Kapoor',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_42_${Date.now()}`,
      planType: 'pro_agency',
      maxActiveWeddings: 10,
      addEventCredits: 5,
    });
    await assertCanCreateWedding(agencyId, false);

    // Cross-agency planner for RBAC isolation test
    const otpOther = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820429999',
      identifierType: 'phone',
    });
    const otherPlannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otpOther.challengeId,
      code: otpOther.devPreviewCode!,
      agencyName: 'Other Rival Agency',
      name: 'Rival Planner',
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
      const otherCookie = `wed_planner_sid=${otherPlannerAuth.token}`;

      // Create wedding via API
      const createWedRes = await fetch(`${baseUrl}/planner/weddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Kabir & Tara Udaipur Celebration',
          partner1: 'Kabir',
          partner2: 'Tara',
          coupleNames: 'Kabir & Tara',
          venueCity: 'Udaipur',
          venueName: 'City Palace Courtyard',
          venueCountry: 'IN',
          venueTimezone: 'Asia/Kolkata',
          startDate: new Date(Date.now() + 3600 * 1000).toISOString(),
          endDate: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
          autoSeedCeremonies: false,
        }),
      });
      assert.equal(createWedRes.status, 201);
      const wed = ((await createWedRes.json()) as any).wedding;
      const weddingId = String(wed._id);
      const slug = wed.subdomainSlug;

      // View-only associate planner to test RBAC write barrier
      const viewOnlyOtp = await requestWeddingOtp({
        purpose: 'planner_auth',
        identifier: '9820420002',
        identifierType: 'phone',
      });
      const viewOnlyAuth = await verifyPlannerOrHostOtp({
        role: 'planner',
        challengeId: viewOnlyOtp.challengeId,
        code: viewOnlyOtp.devPreviewCode!,
        agencyName: 'Unused',
        name: 'View Associate',
      });
      await getWeddingUserModel().updateOne(
        { _id: viewOnlyAuth.user.userId },
        {
          $set: {
            agencyId,
            agencyRole: 'admin',
            allowedWeddingIds: [wed._id],
            weddingPermissions: [{ weddingId: wed._id, access: 'view' }],
          },
        }
      );
      const viewOnlyCookie = `wed_planner_sid=${viewOnlyAuth.token}`;

      // Invite Host WITHOUT canOverrideCeremonies to test Host RBAC barrier
      const hostUser = await inviteHostToWedding({
        agencyId,
        weddingId,
        invitedByUserId: plannerAuth.user.userId,
        name: 'Vikram Singhania',
        phone: '+919820420050',
      });
      const hostOtpRes = await fetch(`${baseUrl}/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ purpose: 'host_auth', identifier: '+919820420050', identifierType: 'phone' }),
      });
      const hostOtpJson = (await hostOtpRes.json()) as any;
      const hostVerifyRes = await fetch(`${baseUrl}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          role: 'host',
          challengeId: hostOtpJson.challengeId,
          code: hostOtpJson.devPreviewCode,
        }),
      });
      const hostVerifyJson = (await hostVerifyRes.json()) as any;
      const hostCookie = `wed_host_sid=${hostVerifyJson.token || hostVerifyJson.sessionToken}`;

      // Create 4 ceremonies chronologically with deterministic IST anchors:
      // Day 1: c1 (10:00 IST), c2 (14:00 IST), c2b (19:00 IST) | Day 2: c3 (10:00 IST)
      const Ceremony = getCeremonyModel();
      const day1Utc = new Date();
      day1Utc.setUTCHours(4, 30, 0, 0); // 10:00 AM IST
      const t0 = day1Utc.getTime() + 2 * 24 * 3600 * 1000;
      const [c1, c2, c2b, c3] = await Ceremony.insertMany([
        {
          agencyId,
          weddingId: wed._id,
          title: 'Private Haldi Courtyard',
          phaseKey: 'haldi',
          sortOrder: 1,
          startTime: new Date(t0), // Day 1 10:00 IST
          endTime: new Date(t0 + 2 * 3600 * 1000),
          isPrivate: true,
          venueName: 'Zenana Lawn',
          backupVenueName: 'Sheesh Mahal Hall',
          themeTokens: wed.baseThemeTokens,
        },
        {
          agencyId,
          weddingId: wed._id,
          title: 'Royal Sangeet Gala',
          phaseKey: 'sangeet',
          sortOrder: 2,
          startTime: new Date(t0 + 4 * 3600 * 1000), // Day 1 14:00 IST
          endTime: new Date(t0 + 7 * 3600 * 1000),
          isPrivate: false,
          venueName: 'Darbar Terrace',
          backupVenueName: 'Grand Ballroom',
          themeTokens: wed.baseThemeTokens,
        },
        {
          agencyId,
          weddingId: wed._id,
          title: 'Cocktail After-Party',
          phaseKey: 'sangeet',
          sortOrder: 3,
          startTime: new Date(t0 + 9 * 3600 * 1000), // Day 1 19:00 IST (same day!)
          endTime: new Date(t0 + 12 * 3600 * 1000),
          isPrivate: false,
          venueName: 'Poolside Pavilion',
          themeTokens: wed.baseThemeTokens,
        },
        {
          agencyId,
          weddingId: wed._id,
          title: 'Baraat & Pheras',
          phaseKey: 'pheras',
          sortOrder: 4,
          startTime: new Date(t0 + 24 * 3600 * 1000), // Day 2 10:00 IST (next day!)
          endTime: new Date(t0 + 28 * 3600 * 1000),
          isPrivate: false,
          venueName: 'Mandap Pavilion',
          backupVenueName: 'Indoor Courtyard',
          themeTokens: wed.baseThemeTokens,
        },
      ]);

      // Seed Households:
      // 1) Multi-phone Sharma family invited to ALL 3 ceremonies (2 WA phones -> 1 consolidated msg each = 2 jobs!)
      // 2) Public-only Mehta family invited ONLY to c2 & c3 (must NOT leak c1 even in chained-send!)
      // 3) Pending contacted family (for no_reply bucket) & Declined family
      const Household = getHouseholdModel();
      const [hhMultiPhone, hhPublicOnly, hhNoReply, hhMaybe] = await Household.insertMany([
        {
          agencyId,
          weddingId: wed._id,
          householdName: 'Vikrant Sharma Family',
          accessToken: 'sharma-multi-18v',
          salutation: 'Shri',
          side: 'bride',
          vipTier: 'vip',
          customTags: ['team_bride', 'sharma_cluster'],
          primaryPhoneE164: '+919820421001',
          notifyAllMemberPhones: true,
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Vikrant Sharma',
              salutation: 'Shri',
              phoneE164: '+919820421001',
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [c1._id, c2._id, c3._id],
              ceremonyRsvps: [
                { ceremonyId: c1._id, status: 'attending' },
                { ceremonyId: c2._id, status: 'attending' },
                { ceremonyId: c3._id, status: 'attending' },
              ],
              dietaryTags: ['Pure Veg'],
            },
            {
              fullName: 'Kavita Sharma',
              salutation: 'Smt',
              phoneE164: '+919820421002',
              whatsappRecipient: true,
              isPrimary: false,
              ageGroup: 'adult',
              invitedCeremonyIds: [c1._id, c2._id, c3._id],
              ceremonyRsvps: [
                { ceremonyId: c1._id, status: 'attending' },
                { ceremonyId: c2._id, status: 'attending' },
                { ceremonyId: c3._id, status: 'attending' },
              ],
              dietaryTags: ['Jain'],
            },
          ],
        },
        {
          agencyId,
          weddingId: wed._id,
          householdName: 'Mehta Public Family',
          accessToken: 'mehta-pub-18v',
          salutation: 'Ji',
          side: 'groom',
          customTags: ['team_groom'],
          primaryPhoneE164: '+919820422001',
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Rohan Mehta',
              salutation: 'Mr',
              phoneE164: '+919820422001',
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'child',
              invitedCeremonyIds: [c2._id, c3._id],
              ceremonyRsvps: [
                { ceremonyId: c2._id, status: 'attending' },
                { ceremonyId: c3._id, status: 'attending' },
              ],
              dietaryTags: ['Non-Veg', 'Cocktails & Bar'],
              beverageChoice: 'Premium Bar',
            },
          ],
        },
        {
          agencyId,
          weddingId: wed._id,
          householdName: 'NoReply Desai Family',
          accessToken: 'desai-nr-18v',
          salutation: 'Ji',
          side: 'both',
          customTags: ['follow_up'],
          primaryPhoneE164: '+919820423001',
          rsvpStatus: 'pending',
          members: [
            {
              fullName: 'Kiran Desai',
              salutation: 'Shri',
              phoneE164: '+919820423001',
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [c2._id],
              ceremonyRsvps: [{ ceremonyId: c2._id, status: 'pending' }],
              dietaryTags: ['Vegetarian'],
            },
          ],
        },
        {
          agencyId,
          weddingId: wed._id,
          householdName: 'Maybe Patel Family',
          accessToken: 'patel-mb-18v',
          salutation: 'Ji',
          side: 'bride',
          customTags: ['maybe_list'],
          primaryPhoneE164: '+919820424001',
          rsvpStatus: 'maybe',
          members: [
            {
              fullName: 'Neha Patel',
              salutation: 'Ms',
              phoneE164: '+919820424001',
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [c2._id],
              ceremonyRsvps: [{ ceremonyId: c2._id, status: 'maybe' }],
              dietaryTags: ['Vegetarian'],
            },
          ],
        },
      ]);

      // Mark NoReply Desai as having a prior sent invite job so live-response-overview classifies it as `noReply`
      await getMessageJobModel().create({
        agencyId,
        weddingId: wed._id,
        householdId: hhNoReply._id,
        recipientPhoneE164: '+919820423001',
        recipientName: 'NoReply Desai Family',
        idempotencyKey: `seed_no_reply_${Date.now()}`,
        triggerType: 'auto',
        autoStage: 'invite',
        templateCategory: 'utility_template',
        resolvedBody: 'Seeded invite',
        scheduledFor: new Date(Date.now() - 3600 * 1000),
        priority: 2,
        status: 'sent',
        isDemoSimulated: false,
      });

      // (1) Legacy auto & pin rejected with 400 + chronological upNextCeremony fallback
      const autoReject = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ action: 'auto' }),
      });
      assert.equal(autoReject.status, 400, 'Legacy auto override must return 400');

      const pinReject = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ ceremonyId: String(c2._id), action: 'pin' }),
      });
      assert.equal(pinReject.status, 400, 'Legacy pin override must return 400');

      const upNextNothingLive = await resolvePortalCeremonyStateForHousehold(
        wed,
        [c1.toObject(), c2.toObject(), c3.toObject()] as any,
        hhMultiPhone.toObject() as any
      );
      assert.equal(upNextNothingLive.ongoingCeremony, null);
      assert.equal(
        String(upNextNothingLive.upNextCeremony?._id),
        String(c1._id),
        'Automatic chronological Up Next must resolve first upcoming ceremony when nothing is live'
      );

      // (2) Start Live & Mark Ended NEVER fire venue_swap + Crew SSE Listener receives Venue Swap
      const crewEvents: any[] = [];
      const unsubCrew = subscribeWeddingSse(`wed:${weddingId}:crew`, (ev) => crewEvents.push(ev));

      const startLiveRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyId: String(c1._id),
          action: 'live_now',
          notifyAttendingGuests: true,
        }),
      });
      assert.equal(startLiveRes.status, 200);
      assert.equal(((await startLiveRes.json()) as any).queuedAlerts, 0, 'Start Live must NEVER blast venue_swap');

      // Verify when c1 is Live, upNextCeremony resolves c2 (never null!)
      const wedWhileLive = (await getWeddingModelDef().findById(wed._id).lean())!;
      const allCersWhileLive = await Ceremony.find({ weddingId: wed._id }).lean();
      const livePortalView = await resolvePortalCeremonyStateForHousehold(
        wedWhileLive,
        allCersWhileLive as any,
        hhMultiPhone.toObject() as any
      );
      assert.equal(String(livePortalView.ongoingCeremony?._id), String(c1._id));
      assert.equal(
        String(livePortalView.upNextCeremony?._id),
        String(c2._id),
        'While Haldi is live, upNextCeremony must resolve to Royal Sangeet Gala instead of null'
      );

      // (3) Delay defaults shiftLaterCeremonies=false and does NOT trigger backupVenueName
      const c3StartBefore = new Date(c3.startTime).getTime();
      const delayIsolateRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyId: String(c2._id),
          action: 'delay',
          delayMinutes: 30,
          notifyAttendingGuests: false,
        }),
      });
      assert.equal(delayIsolateRes.status, 200);
      const delayIsolateJson = (await delayIsolateRes.json()) as any;
      assert.equal(
        delayIsolateJson.shiftedCeremonyIds.length,
        1,
        'Delay must default shiftLaterCeremonies to false (only selected ceremony affected)'
      );
      const c2AfterDelay = (await Ceremony.findById(c2._id).lean())!;
      const c3AfterDelay = (await Ceremony.findById(c3._id).lean())!;
      assert.equal(c2AfterDelay.usingBackupVenue, false, 'Delay must never accidentally trigger backup venue');
      assert.equal(new Date(c3AfterDelay.startTime).getTime(), c3StartBefore, 'Opt-out Delay must leave later ceremonies untouched');

      // Opt-in cascade shifts same-day c2b by +15m while leaving next-day c3 untouched
      const c2bStartBefore = new Date(c2b.startTime).getTime();
      const delayCascadeRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyId: String(c2._id),
          action: 'delay',
          delayMinutes: 15,
          shiftLaterCeremonies: true,
        }),
      });
      assert.equal(delayCascadeRes.status, 200);
      const c2bAfterCascade = (await Ceremony.findById(c2b._id).lean())!;
      const c3AfterCascade = (await Ceremony.findById(c3._id).lean())!;
      assert.equal(
        new Date(c2bAfterCascade.startTime).getTime() - c2bStartBefore,
        15 * 60 * 1000,
        'Opt-in cascade must shift same-day later ceremony'
      );
      assert.equal(
        new Date(c3AfterCascade.startTime).getTime(),
        c3StartBefore,
        'Opt-in cascade must leave next-day ceremony untouched in venueTimezone'
      );

      // Switch Venue on public c2 emits crew SSE
      const venueSwapRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyId: String(c2._id),
          action: 'venue_swap',
          customVenueName: 'Grand Pavilion Rain Backup',
          customReason: 'Evening Shower',
        }),
      });
      assert.equal(venueSwapRes.status, 200);
      assert.ok(
        crewEvents.some((e) => e.eventName === 'ceremony.status_changed' && e.data?.usingBackupVenue === true),
        'Switch Venue must emit SSE on wed:<weddingId>:crew channel'
      );
      unsubCrew();

      // (4) Chained Multi-Event Send: 3 ceremonies to Sharma 2-phone family -> EXACTLY 2 consolidated jobs (NOT 6!)
      const dryRunChainedRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/chained-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyIds: [String(c1._id), String(c2._id), String(c3._id)],
          customTags: ['sharma_cluster', 'team_groom'],
          excludeHouseholdIds: [String(hhPublicOnly._id)],
          customMessage: 'Important venue & timing note:',
          dryRun: true,
        }),
      });
      assert.equal(dryRunChainedRes.status, 200);
      const dryRunChainedJson = (await dryRunChainedRes.json()) as any;
      assert.equal(dryRunChainedJson.householdCount, 1, 'excludeHouseholdIds must remove unchecked family');
      assert.equal(dryRunChainedJson.billablePhoneCount, 2, 'Sharma family has 2 billable WA phones');
      assert.equal(dryRunChainedJson.consolidatedMessageCount, 2, '3 ceremonies must consolidate into 2 messages (1/phone)');
      assert.ok(
        dryRunChainedJson.sampleMessage.includes('Private Haldi Courtyard') &&
          dryRunChainedJson.sampleMessage.includes('Royal Sangeet Gala') &&
          dryRunChainedJson.sampleMessage.includes('Baraat & Pheras'),
        'Consolidated message must mention all 3 selected ceremonies'
      );

      // Verify Gate 1 Privacy when hhPublicOnly IS targeted across c1 + c2: Private Haldi must be omitted for hhPublicOnly!
      const publicOnlyDryRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/chained-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyIds: [String(c1._id), String(c2._id)],
          householdIds: [String(hhPublicOnly._id)],
          dryRun: true,
        }),
      });
      assert.equal(publicOnlyDryRes.status, 200);
      const publicOnlyDryJson = (await publicOnlyDryRes.json()) as any;
      assert.ok(
        !publicOnlyDryJson.sampleMessage.includes('Private Haldi Courtyard') &&
          publicOnlyDryJson.sampleMessage.includes('Royal Sangeet Gala'),
        'Chained Send must NEVER leak uninvited private ceremonies to non-invited families'
      );

      // Live Send 3 ceremonies -> 2 unique phone MessageJobs created
      const sendChainedRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/chained-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyIds: [String(c1._id), String(c2._id), String(c3._id)],
          householdIds: [String(hhMultiPhone._id)],
          customMessage: 'Heads up family ({{couple_names}}) — consolidated timing update:',
        }),
      });
      assert.equal(sendChainedRes.status, 200);
      const sendChainedJson = (await sendChainedRes.json()) as any;
      assert.equal(sendChainedJson.queuedCount, 2);
      assert.ok(
        !sendChainedJson.sampleMessage.includes('[object Object]') &&
          sendChainedJson.sampleMessage.includes('Kabir & Tara'),
        '{{couple_names}} must render partner names cleanly without [object Object]'
      );
      const chainedJobsInDb = await getMessageJobModel()
        .find({ weddingId: wed._id, autoStage: 'live_chained_update' })
        .lean();
      assert.equal(chainedJobsInDb.length, 2, '3 ceremonies across 2 WA phones must create strictly 2 MessageJobs total');

      // (5) Live Response Overview endpoint
      const overviewRes = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/live/live-response-overview?ceremonyIds=${String(c2._id)}`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(overviewRes.status, 200);
      const overviewJson = (await overviewRes.json()) as any;
      assert.equal(overviewJson.confirmed, 2);
      assert.equal(overviewJson.maybe, 1);
      assert.equal(overviewJson.noReply, 1);
      assert.equal(overviewJson.pending, 0);

      // B-18 & B-23: Chained Send skips whatsappOptOut, dispatches without GATE1/GATE2 cancellation,
      // and Ceremony Response Overview excludes uninvited households without overall rsvpStatus fallback
      const [hhC1Only, hhOptOut18v] = await Household.insertMany([
        {
          agencyId,
          weddingId: wed._id,
          householdName: 'C1 Only Private Family',
          accessToken: 'c1-only-18v',
          salutation: 'Ji',
          side: 'bride',
          primaryPhoneE164: '+919820425001',
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Alok Jain',
              salutation: 'Shri',
              phoneE164: '+919820425001',
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [c1._id],
              ceremonyRsvps: [{ ceremonyId: c1._id, status: 'attending' }],
              dietaryTags: ['Jain'],
            },
          ],
        },
        {
          agencyId,
          weddingId: wed._id,
          householdName: 'OptOut Kapoor Family',
          accessToken: 'optout-18v',
          salutation: 'Ji',
          side: 'groom',
          primaryPhoneE164: '+919820426001',
          whatsappOptOut: true,
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Suresh Kapoor',
              salutation: 'Shri',
              phoneE164: '+919820426001',
              whatsappRecipient: true,
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [c2._id],
              ceremonyRsvps: [{ ceremonyId: c2._id, status: 'attending' }],
              dietaryTags: ['Pure Veg'],
            },
          ],
        },
      ]);

      const overviewAfterC1Res = await fetch(
        `${baseUrl}/planner/weddings/${weddingId}/live/live-response-overview?ceremonyIds=${String(c2._id)}`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(overviewAfterC1Res.status, 200);
      const overviewAfterC1Json = (await overviewAfterC1Res.json()) as any;
      assert.ok(
        !overviewAfterC1Json.households.some((h: any) => String(h._id) === String(hhC1Only._id)),
        'Uninvited c1-only household must not appear in c2 overview'
      );

      const b18SendRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/chained-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyIds: [String(c1._id), String(c2._id)],
          householdIds: [String(hhPublicOnly._id), String(hhMaybe._id), String(hhOptOut18v._id)],
          customMessage: 'Live update for {{couple_names}}',
        }),
      });
      assert.equal(b18SendRes.status, 200);
      const b18SendJson = (await b18SendRes.json()) as any;
      assert.equal(b18SendJson.householdCount, 2, 'whatsappOptOut household must be excluded');
      assert.equal(b18SendJson.queuedCount, 2, 'Only non-opted-out households should queue');
      const b18Jobs = await getMessageJobModel()
        .find({ weddingId: wed._id, campaignId: b18SendJson.batchToken })
        .lean();
      assert.equal(b18Jobs.length, 2);
      assert.ok(
        b18Jobs.every((j: any) => j.status === 'simulated' && String(j.ceremonyId) === String(c2._id)),
        'Chained send jobs for hhPublicOnly & hhMaybe must dispatch (not cancel GATE1/GATE2) tagged with eligible c2'
      );

      // (6) Quick Walk-In & +1 with Blank Phone Skip + Cross-Wedding familyTag Preservation
      const otherWeddingId = new mongoose.Types.ObjectId();
      await getWeddingContactModel().create({
        agencyId,
        fullName: 'Existing Rival Family Contact',
        phoneE164: '+919820428888',
        last10Digits: '9820428888',
        sourceType: 'manual',
        sourceWeddingId: otherWeddingId,
        familyTag: 'Keep Other Wedding Tag',
      });

      const walkInBlankPhoneRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/walk-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          mode: 'new_walk_in',
          fullName: 'Walk-In Neighbor ZeroPhone',
          side: 'bride',
          dietaryTags: ['Jain'],
          ceremonyIds: [String(c2._id)],
        }),
      });
      assert.equal(walkInBlankPhoneRes.status, 201);
      const blankContacts = await getWeddingContactModel()
        .find({ agencyId, $or: [{ phoneE164: '' }, { phoneE164: null }] })
        .lean();
      assert.equal(blankContacts.length, 0, 'Blank-phone walk-in must never create blank phone WeddingContact');

      const walkInPlusOneRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/walk-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          mode: 'add_plus_one',
          householdId: String(hhPublicOnly._id),
          fullName: 'Protected Walk-In Plus One',
          phoneE164: '+919820428888',
          dietaryTags: ['Pure Veg'],
          ceremonyIds: [String(c2._id)],
        }),
      });
      assert.equal(walkInPlusOneRes.status, 201);
      const keptContact = await getWeddingContactModel()
        .findOne({ agencyId, phoneE164: '+919820428888' })
        .lean();
      assert.equal(
        keptContact?.familyTag,
        'Keep Other Wedding Tag',
        'Walk-In contact sync must never overwrite another wedding familyTag'
      );

      // (7) Public Read-Only Caterer Link (Zero PII & Token Enforcement)
      const disabledCatererRes = await fetch(`${baseUrl}/${encodeURIComponent(slug)}/caterer?t=invalid`);
      assert.equal(disabledCatererRes.status, 403, 'Disabled/bad token caterer link must reject with 403');

      const enableCatererRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/caterer-link`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(enableCatererRes.status, 200);
      const enableCatererJson = (await enableCatererRes.json()) as any;
      assert.ok(enableCatererJson.enabled && enableCatererJson.token);

      const catererRes = await fetch(
        `${baseUrl}/${encodeURIComponent(slug)}/caterer?t=${encodeURIComponent(enableCatererJson.token)}`
      );
      assert.equal(catererRes.status, 200);
      const catererBodyText = await catererRes.text();
      assert.ok(!catererBodyText.includes('+91'), 'Public caterer endpoint must NEVER expose guest phone numbers');
      assert.ok(!catererBodyText.includes('Vikrant Sharma'), 'Public caterer endpoint must NEVER expose individual guest names');
      const catererJson = JSON.parse(catererBodyText);
      assert.ok(catererJson.summary?.vegCount >= 1 && catererJson.summary?.jainCount >= 1 && catererJson.summary?.nonVegCount >= 1);
      assert.ok(Array.isArray(catererJson.summary?.perCeremony) && catererJson.summary.perCeremony.length === 4);

      // (8) RBAC Enforcement: Unauth 401, View-Only Planner 403, Cross-Agency 404, Host w/o permission 403
      const unauthRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/chained-send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ceremonyIds: [String(c2._id)] }),
      });
      assert.equal(unauthRes.status, 401);

      const viewOnlyWriteRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/walk-in`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: viewOnlyCookie },
        body: JSON.stringify({ fullName: 'Blocked WalkIn' }),
      });
      assert.equal(viewOnlyWriteRes.status, 403);

      const crossAgencyRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/live-response-overview`, {
        headers: { Cookie: otherCookie },
      });
      assert.equal(crossAgencyRes.status, 404);

      const hostDeniedRes = await fetch(`${baseUrl}/host/weddings/${weddingId}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
        body: JSON.stringify({ ceremonyId: String(c2._id), action: 'delay', delayMinutes: 15 }),
      });
      assert.equal(hostDeniedRes.status, 403, 'Host without canOverrideCeremonies must be blocked with 403');

      // (9) B-01 Preview Token Escalation Guard: preview tokens stay strictly read-only
      const prevLinkRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/preview-link`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(prevLinkRes.status, 200);
      const prevLinkJson = (await prevLinkRes.json()) as any;
      assert.ok(prevLinkJson.previewToken);

      const previewBearerMutateRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/live/walk-in`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${prevLinkJson.previewToken}`,
        },
        body: JSON.stringify({ fullName: 'Preview Escalation Blocked' }),
      });
      assert.equal(previewBearerMutateRes.status, 401, 'Preview JWT must be rejected as planner Bearer token');

      const previewHostMutateRes = await fetch(
        `${baseUrl}/host/weddings/${weddingId}/ceremonies/override?preview=${encodeURIComponent(prevLinkJson.previewToken)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ceremonyId: String(c2._id), action: 'delay', delayMinutes: 15 }),
        }
      );
      assert.equal(previewHostMutateRes.status, 403, 'Host mutating route must block ?preview= token with 403');
      assert.equal(((await previewHostMutateRes.json()) as any).code, 'PREVIEW_TOKEN_READ_ONLY');

      assert.equal(computeCanonicalHash({ ok: true }).length, 64);
      assert.ok(hostUser._id);

      console.log('✓ 18v. Slice 4.2 Live Control, Crew SSE, Consolidated Chained Send, Response Overview, Walk-In/+1, Caterer Link & RBAC verified');
    } finally {
      httpServer.close();
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('SLICE 4.2 SUITE 18v FAILED:', err);
  process.exit(1);
});
