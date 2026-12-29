import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { requestWeddingOtp, verifyPlannerOrHostOtp } from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import {
  executeWeddingAutomationRule,
  isWithinQuietHours,
  runWeddingAutomationSweep,
} from '../services/weddingAutomationService';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getMessageJobModel from '../models/MessageJob';
import getWeddingAutomationRuleModel from '../models/WeddingAutomationRule';
import getWeddingAutomationRunLogModel from '../models/WeddingAutomationRunLog';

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

async function main() {
  console.log(
    '=== THARO WEDDING OS — PHASE 8.2 SUITE 22v (WEDDING AUTOMATE ENGINE, PRIVACY GUARDS & IDEMPOTENCY) ==='
  );
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';

  // Pure function check: Quiet Hours in venueTimezone (Asia/Kolkata = UTC+5:30)
  // 2026-12-23T17:30:00Z -> 23:00 IST (inside 22:00-07:00)
  assert.equal(
    isWithinQuietHours(new Date('2026-12-23T17:30:00Z'), 'Asia/Kolkata', {
      enabled: true,
      startLocal: '22:00',
      endLocal: '07:00',
    }),
    true,
    '23:00 IST must be inside overnight quiet hours'
  );
  // 2026-12-23T06:00:00Z -> 11:30 IST (outside 22:00-07:00)
  assert.equal(
    isWithinQuietHours(new Date('2026-12-23T06:00:00Z'), 'Asia/Kolkata', {
      enabled: true,
      startLocal: '22:00',
      endLocal: '07:00',
    }),
    false,
    '11:30 IST must be outside quiet hours'
  );

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const seedAgency = await getWeddingAgencyModel().create({
      name: 'Utsav Automate Studio',
      slug: `utsav-automate-studio-${Date.now()}`,
    });
    await getWeddingUserModel().create({
      agencyId: seedAgency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Kavya Lead Planner',
      phoneE164: '+919820820001',
      isActive: true,
    });
    const otp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820820001',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp.challengeId,
      code: otp.devPreviewCode!,
      agencyName: 'Utsav Automate Studio',
      name: 'Kavya Lead Planner',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_82_${Date.now()}`,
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

      // Create two distinct weddings to verify strict per-wedding isolation
      const [wedResA, wedResB] = await Promise.all([
        httpJson(
          baseUrl,
          'POST',
          '/planner/weddings',
          { Cookie: plannerCookie },
          {
            title: 'Meera & Dev Jaipur',
            partner1: 'Meera',
            partner2: 'Dev',
            venueCity: 'Jaipur',
            venueName: 'City Palace',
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
            title: 'Zoya & Kabir Dubai',
            partner1: 'Zoya',
            partner2: 'Kabir',
            venueCity: 'Dubai',
            venueName: 'Atlantis',
            venueCountry: 'AE',
            venueTimezone: 'Asia/Dubai',
            startDate: new Date('2027-01-15T10:00:00Z').toISOString(),
            endDate: new Date('2027-01-17T18:00:00Z').toISOString(),
            autoSeedCeremonies: false,
          }
        ),
      ]);
      assert.equal(wedResA.status, 201);
      assert.equal(wedResB.status, 201);
      const wedA = wedResA.data.wedding;
      const wedB = wedResB.data.wedding;
      const wedAId = String(wedA._id);
      const wedBId = String(wedB._id);

      // 1. Auto-seed 8 Wedding Blueprints + Zero Cross-Wedding Leakage
      const [autoResA, autoResB] = await Promise.all([
        httpJson(baseUrl, 'GET', `/planner/weddings/${wedAId}/automations`, { Cookie: plannerCookie }),
        httpJson(baseUrl, 'GET', `/planner/weddings/${wedBId}/automations`, { Cookie: plannerCookie }),
      ]);
      assert.equal(autoResA.status, 200);
      assert.equal(autoResA.data.rules.length, 8, 'Wedding A must seed exact 8 wedding blueprints');
      assert.equal(autoResB.data.rules.length, 8, 'Wedding B must seed exact 8 wedding blueprints');

      const expectedKeys = [
        'rsvp_gentle_chaser',
        'ceremony_briefing',
        'missing_travel_nudge',
        'masked_id_proof_reminder',
        'room_assignment_reveal',
        'daily_host_digest',
        'vendor_manifest_snapshots',
        'post_wedding_album_blast',
      ];
      for (const k of expectedKeys) {
        assert.ok(
          autoResA.data.rules.some((r: any) => r.ruleKey === k),
          `Missing seeded blueprint ${k}`
        );
      }

      const ruleA = autoResA.data.rules.find((r: any) => r.ruleKey === 'rsvp_gentle_chaser');
      const crossPreview = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedBId}/automations/${ruleA._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.equal(crossPreview.status, 404, 'Rule from Wedding A must be 404 on Wedding B');

      // Seed ceremonies, households, and rooms on Wedding A
      const Ceremony = getCeremonyModel();
      const cerPrivate = await Ceremony.create({
        agencyId,
        weddingId: wedAId,
        title: 'Private Family Haldi',
        phaseKey: 'haldi',
        sortOrder: 1,
        startTime: new Date('2026-12-27T06:00:00Z'),
        endTime: new Date('2026-12-27T09:00:00Z'),
        isPrivate: true,
        venueName: 'Secret Zenana Terrace #4',
        dressCode: 'Marigold Yellow',
        state: 'scheduled',
        themeTokens: wedA.baseThemeTokens,
      });

      const Household = getHouseholdModel();
      const [hhPendingValid, hhPendingOptOut, hhConfirmedInvited, hhConfirmedUninvited] =
        await Promise.all([
          Household.create({
            agencyId,
            weddingId: wedAId,
            householdName: 'Verma Pending Family',
            accessToken: 'verma-82v',
            familyInviteCode: 'VER82V',
            salutation: 'Shri',
            primaryPhoneE164: '+919820820011',
            side: 'bride',
            rsvpStatus: 'pending',
            members: [
              {
                fullName: 'Anil Verma',
                phoneE164: '+919820820011',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [cerPrivate._id],
                ceremonyRsvps: [{ ceremonyId: cerPrivate._id, status: 'pending' }],
                travelLegs: [],
              },
            ],
          }),
          Household.create({
            agencyId,
            weddingId: wedAId,
            householdName: 'Muted Pending Family',
            accessToken: 'muted-82v',
            familyInviteCode: 'MUT82V',
            salutation: 'Mrs.',
            primaryPhoneE164: '+919820820022',
            whatsappOptOut: true,
            side: 'groom',
            rsvpStatus: 'pending',
            members: [
              {
                fullName: 'Nisha Kapoor',
                phoneE164: '+919820820022',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [cerPrivate._id],
                ceremonyRsvps: [{ ceremonyId: cerPrivate._id, status: 'pending' }],
                travelLegs: [],
              },
            ],
          }),
          Household.create({
            agencyId,
            weddingId: wedAId,
            householdName: 'Singhania Confirmed Suite',
            accessToken: 'singhania-82v',
            familyInviteCode: 'SIN82V',
            salutation: 'Dr.',
            primaryPhoneE164: '+919820820033',
            side: 'bride',
            rsvpStatus: 'confirmed',
            guestOrigin: 'outstation',
            needsRoom: 'yes',
            members: [
              {
                fullName: 'Rohan Singhania',
                phoneE164: '+919820820033',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [cerPrivate._id],
                ceremonyRsvps: [{ ceremonyId: cerPrivate._id, status: 'attending' }],
                travelLegs: [],
              },
            ],
          }),
          Household.create({
            agencyId,
            weddingId: wedAId,
            householdName: 'Outer Guests Only Reception',
            accessToken: 'outer-82v',
            familyInviteCode: 'OUT82V',
            salutation: 'Mr.',
            primaryPhoneE164: '+919820820044',
            side: 'groom',
            rsvpStatus: 'confirmed',
            members: [
              {
                fullName: 'Amit Khanna',
                phoneE164: '+919820820044',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [],
                ceremonyRsvps: [],
                travelLegs: [],
              },
            ],
          }),
        ]);

      const Room = getRoomModel();
      const draftRoom = await Room.create({
        agencyId,
        weddingId: wedAId,
        hotelName: 'Rambagh Palace',
        roomNumber: '408',
        category: 'suite',
        capacity: 2,
        assignedHouseholdId: hhConfirmedInvited._id,
        visibility: 'draft_assigned',
      });

      // 2. Audience Preview Math + Zero Mutation Check
      const MessageJob = getMessageJobModel();
      const jobCountBeforePreview = await MessageJob.countDocuments({ weddingId: wedAId });
      const previewRsvpRes = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${ruleA._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.equal(previewRsvpRes.status, 200);
      assert.equal(previewRsvpRes.data.matchingCount, 1, 'Only non-opted-out pending household should match');
      assert.equal(previewRsvpRes.data.skipReasons.opted_out, 1);
      assert.equal(
        await MessageJob.countDocuments({ weddingId: wedAId }),
        jobCountBeforePreview,
        'Audience preview must NEVER create MessageJobs'
      );

      // 3. Private Ceremony & Room Visibility Protection
      const ceremonyRule = autoResA.data.rules.find((r: any) => r.ruleKey === 'ceremony_briefing');
      await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/automations/${ceremonyRule._id}`,
        { Cookie: plannerCookie },
        { audienceFilter: { rsvpStatus: 'confirmed', side: 'all', ceremonyId: String(cerPrivate._id) } }
      );
      const ceremonyPreview = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${ceremonyRule._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.equal(ceremonyPreview.status, 200);
      assert.equal(ceremonyPreview.data.matchingCount, 1, 'Only invited confirmed household may receive private ceremony briefing');
      assert.equal(ceremonyPreview.data.skipReasons.uninvited_ceremony, 1);
      assert.ok(
        !String(ceremonyPreview.data.renderedSamplePreview || '').includes('Secret Zenana Terrace #4'),
        'Private ceremony venue name must be masked in automated preview'
      );
      assert.ok(
        String(ceremonyPreview.data.renderedSamplePreview || '').includes('Shared privately inside your Wedding Portal')
      );

      const roomRule = autoResA.data.rules.find((r: any) => r.ruleKey === 'room_assignment_reveal');
      const hiddenRoomPreview = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${roomRule._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.equal(hiddenRoomPreview.data.matchingCount, 0, 'Hidden draft rooms must NOT leak into Room Reveal rule');
      assert.equal(hiddenRoomPreview.data.skipReasons.room_visibility_off, 1);

      await Room.updateOne({ _id: draftRoom._id }, { $set: { visibility: 'published' } });
      const visibleRoomPreview = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${roomRule._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.equal(visibleRoomPreview.data.matchingCount, 1, 'Published room household must become eligible');

      // 4. Post-Wedding Album Blank Guard -> URL Added
      const albumRule = autoResA.data.rules.find((r: any) => r.ruleKey === 'post_wedding_album_blast');
      const blankAlbumPreview = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${albumRule._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.equal(blankAlbumPreview.data.matchingCount, 0);
      assert.ok((blankAlbumPreview.data.skipReasons.missing_album_url || 0) >= 1);

      const Wedding = getWeddingModelDef();
      await Wedding.updateOne(
        { _id: wedAId },
        { $set: { officialAlbumUrl: 'https://photos.example.com/meera-dev' } }
      );
      const liveAlbumPreview = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${albumRule._id}/audience-preview`,
        { Cookie: plannerCookie }
      );
      assert.ok(liveAlbumPreview.data.matchingCount >= 2);
      assert.ok(
        String(liveAlbumPreview.data.renderedSamplePreview || '').includes(
          'https://photos.example.com/meera-dev'
        )
      );

      // Pause unrelated seeded rules so sweep isolation focuses on rsvp_gentle_chaser cleanly
      const Rule = getWeddingAutomationRuleModel();
      await Rule.updateMany(
        { weddingId: wedAId, ruleKey: { $ne: 'rsvp_gentle_chaser' } },
        { $set: { enabled: false } }
      );

      // 5. Quiet Hours Block + Sender Offboarded Guard + Idempotent Execution
      const [wedDocA, agencyDoc] = await Promise.all([
        Wedding.findById(wedAId),
        getWeddingAgencyModel().findById(agencyId).lean(),
      ]);
      const rsvpRuleDoc = await Rule.findById(ruleA._id);
      assert.ok(wedDocA && rsvpRuleDoc);

      // Nighttime 23:00 IST on Dec 22 (17:30Z) -> Quiet hours skip
      const nightRun = await executeWeddingAutomationRule({
        wedding: wedDocA,
        agency: agencyDoc,
        rule: rsvpRuleDoc,
        now: new Date('2026-12-22T17:30:00Z'),
        triggeredBy: 'scheduler',
      });
      assert.equal(nightRun.status, 'skipped');
      assert.equal(nightRun.sentCount, 0);
      assert.ok((nightRun.log.skipReasons?.quiet_hours || 0) >= 1);

      // Offboarded sender -> paused_sender_offboarded skip with 0 messages queued
      await Wedding.updateOne(
        { _id: wedAId },
        {
          $set: {
            'wabaOverride.useAgencyDefault': false,
            'wabaOverride.senderMode': 'host_coex',
            'wabaOverride.phoneNumberId': 'offboarded_82',
            'wabaOverride.connectionStatus': 'offboarded_reconnecting',
          },
        }
      );
      const wedOffboarded = await Wedding.findById(wedAId);
      const offboardedRun = await executeWeddingAutomationRule({
        wedding: wedOffboarded,
        agency: agencyDoc,
        rule: rsvpRuleDoc,
        now: new Date('2026-12-23T06:00:00Z'),
        triggeredBy: 'scheduler',
      });
      assert.equal(offboardedRun.status, 'skipped');
      assert.equal(offboardedRun.sentCount, 0);
      assert.ok((offboardedRun.log.skipReasons?.sender_offboarded || 0) >= 1);

      // Reconnect sender -> Run scheduler sweep TWICE in daytime 11:30 IST -> 1 sent on run 1, 0 on run 2
      await Wedding.updateOne(
        { _id: wedAId },
        { $set: { 'wabaOverride.connectionStatus': 'connected' } }
      );
      const sweepDay = new Date('2026-12-23T06:00:00Z');
      const sweep1 = await runWeddingAutomationSweep(sweepDay, { weddingId: wedAId, force: true });
      assert.equal(sweep1.sentCount, 1, 'First daytime sweep should send 1 RSVP nudge');

      const sweep2 = await runWeddingAutomationSweep(sweepDay, { weddingId: wedAId, force: true });
      assert.equal(sweep2.sentCount, 0, 'Duplicate sweep in same window must send 0 duplicates');

      const RunLog = getWeddingAutomationRunLogModel();
      const latestSweepLog = await RunLog.findOne({ ruleId: ruleA._id })
        .sort({ triggeredAt: -1, _id: -1 })
        .lean();
      assert.equal(latestSweepLog?.skipReasons?.already_sent_idempotent, 1);

      // 6. Test Send + Paginated Logs + System Blueprint Delete 403 + Custom Rule CRUD + Config Sync
      const testSendRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/automations/${ruleA._id}/test-send`,
        { Cookie: plannerCookie },
        { phone: '9820829999' }
      );
      assert.equal(testSendRes.status, 200);
      assert.equal(testSendRes.data.sent, true);
      assert.equal(testSendRes.data.recipientPhoneE164, '+919820829999');

      const logsPage1 = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/automations/${ruleA._id}/logs?page=1&limit=2`,
        { Cookie: plannerCookie }
      );
      assert.equal(logsPage1.status, 200);
      assert.ok(logsPage1.data.total >= 4, 'Should have quiet_hours, sender_offboarded, sweep x2 & test_send logs');
      assert.equal(logsPage1.data.logs.length, 2);

      // Built-in blueprint cannot be deleted
      const delBlueprintRes = await httpJson(
        baseUrl,
        'DELETE',
        `/planner/weddings/${wedAId}/automations/${ruleA._id}`,
        { Cookie: plannerCookie }
      );
      assert.equal(delBlueprintRes.status, 403);
      assert.equal(delBlueprintRes.data.code, 'SYSTEM_BLUEPRINT_PROTECTED');

      // Sync daily_host_digest toggle -> Wedding.dailyHostDigestEnabled
      const digestRule = autoResA.data.rules.find((r: any) => r.ruleKey === 'daily_host_digest');
      const syncDigestRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/automations/${digestRule._id}`,
        { Cookie: plannerCookie },
        { enabled: true, scheduleTimeLocal: '20:30' }
      );
      assert.equal(syncDigestRes.status, 200);
      const wedSynced = await Wedding.findById(wedAId).lean();
      assert.equal(wedSynced?.dailyHostDigestEnabled, true);
      assert.equal(wedSynced?.dailyHostDigestTime, '20:30');

      // Custom Rule Create -> Patch -> Delete
      const createCustomRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/automations`,
        { Cookie: plannerCookie },
        {
          name: 'Mehendi Dress Reminder',
          category: 'ceremonies',
          triggerType: 'custom_schedule',
          scheduleTimeLocal: '09:30',
          enabled: true,
          audienceFilter: { rsvpStatus: 'confirmed', side: 'bride' },
        }
      );
      assert.equal(createCustomRes.status, 201);
      const customId = String(createCustomRes.data.rule._id);
      assert.equal(createCustomRes.data.rule.respectOptOut, true);
      assert.equal(createCustomRes.data.rule.respectPrivateVenues, true);
      assert.equal(createCustomRes.data.rule.respectRoomVisibility, true);

      const delCustomRes = await httpJson(
        baseUrl,
        'DELETE',
        `/planner/weddings/${wedAId}/automations/${customId}`,
        { Cookie: plannerCookie }
      );
      assert.equal(delCustomRes.status, 200);
      assert.equal(delCustomRes.data.deleted, true);

      void hhPendingValid;
      void hhPendingOptOut;
      void hhConfirmedUninvited;

      console.log('✅ PHASE 8.2 SUITE 22v PASSED — ALL ASSERTIONS VERIFIED');
    } finally {
      httpServer.close();
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('❌ PHASE 8.2 SUITE 22v FAILED:', err);
  process.exit(1);
});
