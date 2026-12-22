import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { PDFDocument } from 'pdf-lib';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter, { weddingInternalRouter } from '../routes';
import {
  assertValidWeddingSlug,
  requestWeddingOtp,
  verifyPlannerOrHostOtp,
  verifyGuestOtpAndIssueSession,
  inviteHostToWedding,
} from '../services/authService';
import {
  applyInternalEntitlementUpdate,
  assertCanCreateWedding,
  upgradeAgencyPlanOrCustomCredits,
} from '../services/entitlementService';
import { getOtpAdapter } from '../adapters';
import getWeddingAgencyModel from '../models/Agency';
import { assertWeddingVisibleForRole, ensureSystemPresetsSeeded, getAgencyDemoVisibility } from '../services/demoWeddingSeeder';
import { stageHouseholdSpreadsheetImport, commitStagedHouseholds, submitGuestRsvp, computeWeddingCateringSummary, generateSafeOperationalExport } from '../services/householdImportExportService';
import { applyPlannerCeremonyOverride, approveHostESignProof, buildHouseholdIcsCalendar, resolvePortalCeremonyStateForHousehold } from '../services/ceremonyStateService';
import { autoSuggestRoomAllotment, bulkGenerateHotelRooms, publishAssignedRooms, swapAssignedRooms } from '../services/roomAllocatorService';
import { autoClusterArrivalBatches, createCrewPass, syncOfflineCrewActions } from '../services/pickupClusterService';
import { buildGuestPortalUrl, dispatchDueWeddingMessageJobs, isHouseholdEligibleForCeremonyJob, previewCustomGroupDispatch, queueCustomGroupDispatch, queueWeddingInviteCampaign } from '../services/messagingOrchestrator';
import { evaluateCeremonyGates } from '../utils/ceremonyGates';
import { applyInboundReplyToOfficialRsvp, getPlannerReplyTriage, processWeddingInboundWebhook } from '../services/inboundReplyService';
import { buildCeremonyZipArchive, computeRetentionSchedule, getGuestMediaFeed, publishPostWeddingMemories, runWeddingRetentionSweep, submitGameResponse, updateWeddingRetentionPolicy } from '../services/mediaAndArchiveService';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getMessageJobModel from '../models/MessageJob';
import getInboundReplyModel from '../models/InboundReply';
import getMediaPostModel from '../models/MediaPost';
import getWeddingGameModel from '../models/WeddingGame';
import getWeddingUserModel from '../models/WeddingUser';
import getHostGuestRequestModel from '../models/HostGuestRequest';
import getWeddingBlessingModel from '../models/WeddingBlessing';
import getTravelBatchModel from '../models/TravelBatch';
import getGuestSessionModel from '../models/GuestSession';
import getPendingMediaUploadModel from '../models/PendingMediaUpload';
import { Readable } from 'node:stream';
import { getStorageAdapter } from '../adapters';

async function main() {
  console.log('=== THARO WEDDING OS — 150-GUEST END-TO-END BACKEND STRESS TEST ===');
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';
  process.env.THARO_SKIP_AUTO_BOOTSTRAP = 'true';
  process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'stress-test-jwt-access-secret-32b!';
  const { handleHealthCheck } = await import('../../server');

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    // 1. Planner OTP Signup + Auto-Seeded Demo Wedding
    console.log('1. Testing Planner OTP signup & Demo Wedding provisioning...');
    const pOtp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820111222',
      identifierType: 'phone',
    });
    assert.ok(pOtp.devPreviewCode, 'Dev OTP preview code should be generated');
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: pOtp.challengeId,
      code: pOtp.devPreviewCode!,
      agencyName: 'Royal Utsav Planners',
      name: 'Vikram Mehta',
    });
    const agencyId = plannerAuth.user.agencyId;

    const Wedding = getWeddingModelDef();
    const demoWedding = await Wedding.findOne({ agencyId, isDemo: true });
    assert.ok(demoWedding, 'Demo Wedding should auto-provision on first Planner login');

    // Verify Demo Guardrail #1: Guests / outsiders NEVER see Demo Wedding
    await assert.rejects(
      () => assertWeddingVisibleForRole(demoWedding!, 'guest'),
      (err: any) => err.status === 404
    );

    // Demo should be visible to Planner before any real wedding is active
    const visBefore = await getAgencyDemoVisibility(agencyId);
    assert.equal(visBefore.demoVisible, true);

    // 2. Decoupled Entitlements Seam (HMAC + Idempotency) + Creating Real Wedding (Hides Demo!)
    console.log('2. Testing entitlement gate, HMAC billing webhook & Demo auto-hide...');
    await assert.rejects(
      () => assertCanCreateWedding(agencyId, false),
      (err: any) => err.code === 'ENTITLEMENT_LIMIT_REACHED'
    );

    const entRes1 = await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: 'evt_pay_001',
      planType: 'season_pack',
      addEventCredits: 3,
      maxActiveWeddings: 3,
      maxGuestsPerWedding: 500,
    });
    assert.equal(entRes1.deduped, false);
    assert.equal(entRes1.entitlements.eventCreditsRemaining, 3);

    // Idempotent duplicate replay must not double-add credits!
    const entResDup = await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: 'evt_pay_001',
      planType: 'season_pack',
      addEventCredits: 3,
    });
    assert.equal(entResDup.deduped, true);
    assert.equal(entResDup.entitlements.eventCreditsRemaining, 3);

    const baseDayStartUtc = new Date();
    baseDayStartUtc.setUTCHours(4, 30, 0, 0); // 10:00 AM IST
    const startDate = new Date(baseDayStartUtc.getTime() + 2 * 24 * 3600 * 1000);
    const endDate = new Date(startDate.getTime() + 3 * 24 * 3600 * 1000);
    const retSched = computeRetentionSchedule(endDate, 10, 45);

    const realWedding = await Wedding.create({
      agencyId,
      title: 'Priya & Pravin Destination Wedding',
      coupleNames: { partner1: 'Priya', partner2: 'Pravin' },
      subdomainSlug: 'priyawedspravin',
      startDate,
      endDate,
      venueCity: 'Jaipur',
      hospitalityDeskPhoneE164: '+919820000888',
      isDemo: false,
      status: 'active',
      themePresetKey: 'royal_rajasthani',
      baseThemeTokens: demoWedding!.baseThemeTokens,
      postWeddingThemeTokens: demoWedding!.postWeddingThemeTokens,
      defaultLocale: 'marwari_en',
      enabledLocales: ['marwari_en', 'hi', 'en'],
      tonePackKey: 'pack_marwari_roman',
      toneCopy: demoWedding!.toneCopy,
      idRetentionDays: retSched.idRetentionDays,
      galleryRetentionDays: retSched.galleryRetentionDays,
      retentionState: {
        idReminderScheduledFor: retSched.idReminderScheduledFor,
        idPurgeScheduledFor: retSched.idPurgeScheduledFor,
        galleryReminderScheduledFor: retSched.galleryReminderScheduledFor,
        galleryPurgeScheduledFor: retSched.galleryPurgeScheduledFor,
      },
    });

    // Verify Slice 1.1 Real vs. Demo Isolation:
    // Creating a real wedding NEVER hides/deletes Demo for Planner Pre-Sale Mode, while public Guests still get 404!
    const visDuring = await getAgencyDemoVisibility(agencyId);
    assert.equal(visDuring.demoVisible, true);
    assert.equal(visDuring.demoModeAvailable, true);
    assert.ok(visDuring.activeLiveWeddingCount >= 1);
    await assertWeddingVisibleForRole(demoWedding!, 'planner');
    await assert.rejects(
      () => assertWeddingVisibleForRole(demoWedding!, 'guest'),
      (err: any) => err.status === 404
    );

    // 3. Create 4 Ceremonies (1 Private Haldi, 1 Solemn Pheras)
    console.log('3. Setting up 4 ceremonies & Host invite/E-Sign...');
    const Ceremony = getCeremonyModel();
    const ceremonies = await Ceremony.insertMany([
      {
        agencyId,
        weddingId: realWedding._id,
        title: 'Private Family Pithi & Haldi',
        phaseKey: 'haldi',
        sortOrder: 1,
        startTime: new Date(startDate.getTime() + 0 * 3600 * 1000), // Day 1 10:00 IST
        endTime: new Date(startDate.getTime() + 3 * 3600 * 1000),
        isPrivate: true,
        isSolemnRitual: false,
        venueName: 'Courtyard Pool',
        backupVenueName: 'Emerald Tent',
        dressCode: 'Marigold Yellows',
        themeTokens: { ...demoWedding!.baseThemeTokens, background: '#FFF6D6', primary: '#9A3412' },
      },
      {
        agencyId,
        weddingId: realWedding._id,
        title: 'Mehendi Garden',
        phaseKey: 'mehendi',
        sortOrder: 2,
        startTime: new Date(startDate.getTime() + 5 * 3600 * 1000), // Day 1 15:00 IST
        endTime: new Date(startDate.getTime() + 9 * 3600 * 1000),
        isPrivate: false,
        isSolemnRitual: false,
        venueName: 'Banyan Lawn',
        dressCode: 'Sage & Ivory',
        themeTokens: { ...demoWedding!.baseThemeTokens, background: '#F2F7F2', primary: '#1E5631' },
      },
      {
        agencyId,
        weddingId: realWedding._id,
        title: 'Sangeet & Cocktails',
        phaseKey: 'sangeet',
        sortOrder: 3,
        startTime: new Date(startDate.getTime() + 28 * 3600 * 1000),
        endTime: new Date(startDate.getTime() + 33 * 3600 * 1000),
        isPrivate: false,
        isSolemnRitual: false,
        venueName: 'Darbar Hall',
        dressCode: 'Midnight Indo-Western',
        themeTokens: { ...demoWedding!.baseThemeTokens, background: '#11162B', primary: '#E2B857', ink: '#F8FAFC' },
      },
      {
        agencyId,
        weddingId: realWedding._id,
        title: 'Baraat & Sacred Pheras',
        phaseKey: 'pheras',
        sortOrder: 4,
        startTime: new Date(startDate.getTime() + 50 * 3600 * 1000),
        endTime: new Date(startDate.getTime() + 54 * 3600 * 1000),
        isPrivate: false,
        isSolemnRitual: true,
        venueName: 'Mandap Chowk',
        dressCode: 'Crimson Silk',
        themeTokens: { ...demoWedding!.baseThemeTokens, background: '#FFF8F3', primary: '#881337' },
      },
    ]);

    // Host Invite + Auth Scoping + Host Draft Upload + Host E-Sign
    const hostUser = await inviteHostToWedding({
      agencyId,
      weddingId: String(realWedding._id),
      invitedByUserId: plannerAuth.user.userId,
      name: 'Rajesh Sharma (Father of Bride)',
      phone: '+919820999888',
    });
    assert.ok(hostUser.allowedWeddingIds.some((id) => String(id) === String(realWedding._id)));

    const eSign = await approveHostESignProof({
      agencyId,
      weddingId: String(realWedding._id),
      hostUserId: String(hostUser._id),
      hostName: hostUser.name,
    });
    assert.ok(eSign.snapshotHash.length === 64);

    // 4. Bulk Import 150 Synthetic Guests across 75 Households via CSV Staging
    console.log('4. Staging & committing 150 guests (75 households) with E.164 normalization...');
    const csvLines = [
      'householdName,salutation,memberName,phone,side,vipTier,invitedCeremonies,dietary,ageGroup,preferredLocale',
    ];
    for (let i = 0; i < 75; i++) {
      const phoneFormat =
        i % 3 === 0 ? `98100${String(10000 + i).slice(-5)}` : i % 3 === 1 ? `098100-${String(10000 + i).slice(-5)}` : `+91 98100 ${String(10000 + i).slice(-5)}`;
      const invited = i < 25 ? 'ALL' : 'Mehendi Garden, Sangeet & Cocktails, Baraat & Sacred Pheras';
      const vipTier = i < 5 ? 'vvip' : i < 15 ? 'vip' : 'standard';
      const dietary = i % 4 === 0 ? 'Jain' : '=cmd|calc'; // Also tests CSV formula injection safety!
      const side = i % 2 === 0 ? 'bride' : 'groom';

      csvLines.push(`Family${i} Parivar,Shri,${`ElderMember ${i}`},${phoneFormat},${side},${vipTier},"${invited}",${dietary},${i % 5 === 0 ? 'elder' : 'adult'},marwari_en`);
      csvLines.push(`Family${i} Parivar,Smt.,${`SpouseMember ${i}`},${phoneFormat},${side},${vipTier},"${invited}",Vegetarian,adult,marwari_en`);
    }

    const staged = await stageHouseholdSpreadsheetImport({
      agencyId,
      weddingId: String(realWedding._id),
      fileBuffer: Buffer.from(csvLines.join('\n'), 'utf8'),
      fileName: 'guests-150.csv',
    });
    assert.equal(staged.totalRows, 150);
    assert.equal(staged.validRows, 150);

    const committed = await commitStagedHouseholds({
      agencyId,
      weddingId: String(realWedding._id),
      rows: staged.rows.map((r) => ({
        householdName: r.householdName,
        salutation: r.salutation,
        memberName: r.memberName,
        phoneE164: r.phoneE164!,
        side: r.side,
        vipTier: r.vipTier,
        invitedCeremonies: r.invitedCeremonies,
        dietaryTags: r.dietaryTags,
        ageGroup: r.ageGroup,
        preferredLocale: r.preferredLocale,
      })),
    });
    assert.equal(committed.createdHouseholds, 75);
    assert.equal(committed.createdMembers, 150);

    // 5. Guest RSVP Flow: Zero-OTP Decline + OTP Verify Persistent Cookie (endDate + 30d) + Staggered Arrivals
    console.log('5. Testing Guest Zero-OTP Decline, Persistent OTP Verify, and Staggered Arrivals...');
    const Household = getHouseholdModel();
    const allHouseholds = await Household.find({ weddingId: realWedding._id }).sort({ createdAt: 1 });

    // Household 74 declines with blessing (zero OTP)
    const declinedHh = await submitGuestRsvp({
      agencyId,
      weddingId: String(realWedding._id),
      householdId: String(allHouseholds[74]._id),
      mode: 'declined',
      declineBlessingNote: 'Ashirwad! Unable to travel due to health.',
      source: 'portal',
    });
    assert.equal(declinedHh.rsvpStatus, 'declined');

    // Household 0 (invited to Private Haldi) clicks "Yes" -> OTP -> session valid endDate + 30d
    const guestOtp = await requestWeddingOtp({
      purpose: 'guest_rsvp',
      identifier: allHouseholds[0].primaryPhoneE164,
      identifierType: 'phone',
      weddingId: String(realWedding._id),
      householdId: String(allHouseholds[0]._id),
    });
    const guestSession = await verifyGuestOtpAndIssueSession({
      challengeId: guestOtp.challengeId,
      code: guestOtp.devPreviewCode!,
      expectedPurpose: 'guest_rsvp',
      userAgent: 'StressTest/1.0',
    });
    assert.ok(guestSession.expiresAt.getTime() >= endDate.getTime() + 29 * 24 * 3600 * 1000);

    // Confirm Households 0..59 with flight arrivals
    for (let i = 0; i < 60; i++) {
      const hh = allHouseholds[i];
      const arrivalTime =
        i === 30
          ? new Date(startDate.getTime() + 20 * 3600 * 1000) // Arrives AFTER Haldi & Mehendi (Gate 3 test!)
          : new Date(startDate.getTime() - 2 * 3600 * 1000 + (i % 6) * 20 * 60 * 1000);

      await submitGuestRsvp({
        agencyId,
        weddingId: String(realWedding._id),
        householdId: String(hh._id),
        mode: 'attending',
        applyFirstTravelToAllMembers: true,
        memberUpdates: hh.members.map((m, mIdx) => ({
          memberId: String(m._id),
          allInvitedAttending: true,
          ...(mIdx === 0
            ? {
                travelLeg: {
                  direction: 'arrival' as const,
                  mode: 'flight' as const,
                  carrierCode: `6E-${2040 + (i % 3)}`,
                  arrivalTime,
                  originCity: 'Mumbai',
                  terminalOrStation: 'JAI T2',
                },
              }
            : {}),
        })),
      });
    }

    const catering = await computeWeddingCateringSummary(String(realWedding._id));
    assert.equal(catering.confirmedHouseholds, 60);
    assert.equal(catering.declinedHouseholds, 1);

    // Check CSV formula-injection neutralization + UTF-8 BOM
    const csvExport = await generateSafeOperationalExport({
      weddingId: String(realWedding._id),
      exportType: 'caterer',
      format: 'csv',
    });
    assert.equal(csvExport.buffer.slice(0, 3).toString('utf8'), '\uFEFF');
    assert.ok(!csvExport.buffer.toString('utf8').includes(',=cmd'), 'Formula injection must be neutralized');

    // 6. Gate 1 Ceremony Privacy + +45m Cascade Delay Override
    console.log('6. Testing Gate 1 Ceremony Privacy & +45m Cascade Delay Override...');
    const haldi = ceremonies[0];
    const invitedHh = await Household.findById(allHouseholds[0]._id).lean();
    const uninvitedHh = await Household.findById(allHouseholds[30]._id).lean(); // Only Mehendi/Sangeet/Pheras

    // Start Live private Haldi
    await applyPlannerCeremonyOverride({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(haldi._id),
      action: 'live',
      actorUserId: plannerAuth.user.userId,
      actorName: plannerAuth.user.name,
    });

    const refreshedWedding = (await Wedding.findById(realWedding._id).lean())!;
    const refreshedCeremonies = await Ceremony.find({ weddingId: realWedding._id }).lean();

    const invitedView = await resolvePortalCeremonyStateForHousehold(
      refreshedWedding,
      refreshedCeremonies,
      invitedHh!
    );
    const uninvitedView = await resolvePortalCeremonyStateForHousehold(
      refreshedWedding,
      refreshedCeremonies,
      uninvitedHh!
    );

    assert.equal(invitedView.ceremonyPrivacyApplied, false);
    assert.equal(String(invitedView.ongoingCeremony?._id), String(haldi._id));
    assert.equal(uninvitedView.ceremonyPrivacyApplied, true);
    assert.equal(uninvitedView.ongoingCeremony, null);
    assert.equal(uninvitedView.upNextCeremony?.title, 'Mehendi Garden');

    // Privacy-scoped ICS should NOT include Private Haldi for household 30
    const ics = buildHouseholdIcsCalendar(refreshedWedding, uninvitedView.visibleCeremonies);
    assert.ok(!ics.includes('Private Family Pithi & Haldi'));
    assert.ok(ics.includes('Mehendi Garden'));

    // Test +45m Same-Day Cascade Delay (Day 1 Haldi + Mehendi shift; Day 2 Sangeet & Day 3 Pheras stay untouched)
    const beforeMehendiStart = ceremonies[1].startTime.getTime();
    const beforeSangeetStart = ceremonies[2].startTime.getTime();
    const beforePherasStart = ceremonies[3].startTime.getTime();
    const delayRes = await applyPlannerCeremonyOverride({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(haldi._id),
      action: 'delay',
      delayMinutes: 45,
      cascade: true,
      actorUserId: plannerAuth.user.userId,
      actorName: plannerAuth.user.name,
    });
    assert.equal(delayRes.shiftedCeremonyIds.length, 2, 'Cascade must shift only same-day ceremonies in venueTimezone');
    const mehendiAfter = await Ceremony.findById(ceremonies[1]._id).lean();
    const sangeetAfter = await Ceremony.findById(ceremonies[2]._id).lean();
    const pherasAfter = await Ceremony.findById(ceremonies[3]._id).lean();
    assert.equal(mehendiAfter!.startTime.getTime() - beforeMehendiStart, 45 * 60 * 1000);
    assert.equal(sangeetAfter!.startTime.getTime(), beforeSangeetStart, 'Day 2 Sangeet must stay untouched');
    assert.equal(pherasAfter!.startTime.getTime(), beforePherasStart, 'Day 3 Pheras must stay untouched');

    // 7. Auto-Suggest Room Allotment + Reveal Lock + Atomic Swap + Publish
    console.log('7. Testing Room Auto-Suggest Engine, Reveal Lock & Atomic Swap...');
    await bulkGenerateHotelRooms({
      agencyId,
      weddingId: String(realWedding._id),
      blocks: [
        { hotelName: 'Rambagh Annex', wing: 'vip', floor: 3, startRoom: 301, endRoom: 315, roomType: 'suite', capacity: 4 },
        { hotelName: 'Rambagh Annex', wing: 'bride', floor: 1, startRoom: 101, endRoom: 130, roomType: 'deluxe', capacity: 3, isAccessible: true },
        { hotelName: 'Rambagh Annex', wing: 'groom', floor: 2, startRoom: 201, endRoom: 230, roomType: 'deluxe', capacity: 3 },
      ],
    });
    const allocRes = await autoSuggestRoomAllotment({ agencyId, weddingId: String(realWedding._id) });
    assert.equal(allocRes.assignedHouseholds, 60);

    const Room = getRoomModel();
    const draftCount = await Room.countDocuments({ weddingId: realWedding._id, visibility: 'draft_assigned' });
    assert.ok(draftCount >= 60, 'All newly allocated rooms must stay hidden in draft_assigned');

    const firstTwo = await Room.find({ weddingId: realWedding._id, visibility: 'draft_assigned' }).limit(2).lean();
    const origHhA = String(firstTwo[0].assignedHouseholdId);
    await swapAssignedRooms({
      agencyId,
      weddingId: String(realWedding._id),
      roomIdA: String(firstTwo[0]._id),
      roomIdB: String(firstTwo[1]._id),
      actorUserId: plannerAuth.user.userId,
      actorName: plannerAuth.user.name,
    });
    const swappedA = await Room.findById(firstTwo[0]._id).lean();
    assert.equal(String(swappedA!.assignedHouseholdId), String(firstTwo[1].assignedHouseholdId));

    const pubRes = await publishAssignedRooms({
      agencyId,
      weddingId: String(realWedding._id),
      roomIds: [String(firstTwo[0]._id)],
      actorRole: 'planner',
      actorName: plannerAuth.user.name,
    });
    assert.equal(pubRes.publishedCount, 1);

    // 8. Pickup Batch Clustering + 72h Offline Crew Sync (Idempotency & Conflict)
    console.log('8. Testing Pickup Auto-Clustering & Idempotent Offline Crew Sync...');
    const clusterRes = await autoClusterArrivalBatches({
      agencyId,
      weddingId: String(realWedding._id),
    });
    assert.ok(clusterRes.createdBatchesCount >= 15);

    const crewIssued = await createCrewPass({
      agencyId,
      weddingId: String(realWedding._id),
      role: 'airport_desk',
      label: 'Jaipur T2 Crew',
      pin: '4321',
      createdByRole: 'planner',
      createdByUserId: plannerAuth.user.userId,
    });
    const targetBatch = clusterRes.batches[0];
    const offlineActionId = 'offline_act_batch_1_picked_up';

    const sync1 = await syncOfflineCrewActions({
      passToken: crewIssued.pass.passToken,
      pin: '4321',
      actions: [
        {
          clientActionId: offlineActionId,
          actionType: 'pickup_picked_up',
          targetId: String(targetBatch._id),
          expectedVersion: 1,
          clientTimestamp: new Date().toISOString(),
        },
      ],
    });
    assert.equal(sync1.results[0].status, 'applied');

    // Replaying exact same offline action ID must deduplicate cleanly
    const syncDup = await syncOfflineCrewActions({
      passToken: crewIssued.pass.passToken,
      pin: '4321',
      actions: [
        {
          clientActionId: offlineActionId,
          actionType: 'pickup_picked_up',
          targetId: String(targetBatch._id),
          expectedVersion: 1,
          clientTimestamp: new Date().toISOString(),
        },
      ],
    });
    assert.equal(syncDup.results[0].status, 'deduped');

    // Stale version conflict detection
    const syncConflict = await syncOfflineCrewActions({
      passToken: crewIssued.pass.passToken,
      pin: '4321',
      actions: [
        {
          clientActionId: 'offline_act_stale_conflict',
          actionType: 'pickup_dropped',
          targetId: String(targetBatch._id),
          expectedVersion: 1, // Server is already at version 2!
          clientTimestamp: new Date().toISOString(),
        },
      ],
    });
    assert.equal(syncConflict.results[0].status, 'conflict');

    // 9. 3-Gate Filter, Custom Group Dispatch & MockMessagingAdapter
    console.log('9. Testing 3-Gate Filter, Custom Group Composer & Queue Dispatch...');
    const gateLateArriver = isHouseholdEligibleForCeremonyJob({
      household: uninvitedHh as any,
      ceremonyId: String(ceremonies[1]._id), // Mehendi starts at +12h; household 30 arrives at +20h!
      ceremonyStartTime: ceremonies[1].startTime,
      stage: 'prep_t2h',
    });
    assert.equal(gateLateArriver.eligible, false);
    assert.equal(gateLateArriver.reason, 'GATE3_ARRIVES_AFTER_CEREMONY');

    await queueWeddingInviteCampaign({ agencyId, weddingId: String(realWedding._id) });
    const preview = await previewCustomGroupDispatch({
      agencyId,
      weddingId: String(realWedding._id),
      audienceMode: 'individual_member',
      adHocFilter: { side: 'bride', rsvpStatus: 'confirmed' },
      messageTemplate: 'Khamma Ghani {{salutation}} {{member_name}}, your portal: {{portal_link}}',
    });
    assert.ok(preview.totalRecipients > 0);
    await queueCustomGroupDispatch({
      agencyId,
      weddingId: String(realWedding._id),
      campaignId: 'custom_test_1',
      audienceMode: 'household',
      adHocFilter: { side: 'bride', rsvpStatus: 'confirmed' },
      messageTemplate: 'Khamma Ghani {{salutation}} {{household_name}}!',
    });

    // Test atomic job claiming under concurrent overlapping cron ticks (must never double-send)
    const pendingDueBeforeCron = await getMessageJobModel().countDocuments({
      weddingId: realWedding._id,
      status: 'queued',
      scheduledFor: { $lte: new Date() },
    });
    const [tickA, tickB] = await Promise.all([
      dispatchDueWeddingMessageJobs(50),
      dispatchDueWeddingMessageJobs(50),
    ]);
    const totalDispatchedParallel = tickA.simulatedCount + tickB.simulatedCount;
    assert.ok(totalDispatchedParallel > 0, 'Mock adapter should simulate dispatches cleanly');
    assert.ok(totalDispatchedParallel <= pendingDueBeforeCron, 'Concurrent cron ticks must never double-dispatch queued jobs');
    const remaining = await dispatchDueWeddingMessageJobs(100);
    assert.equal(totalDispatchedParallel + remaining.simulatedCount, pendingDueBeforeCron);

    // 10. Strict Zero-Audio-Download Inbound Webhook Triage + Collision Guard
    console.log('10. Testing Strict Zero-Audio-Download WhatsApp Reply Triage...');
    const sentJob = await getMessageJobModel().findOne({ weddingId: realWedding._id, householdId: allHouseholds[61]._id }).lean();
    await processWeddingInboundWebhook({
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                metadata: { phone_number_id: 'wedding_shared_test' },
                contacts: [{ profile: { name: 'Elder Uncle' } }],
                messages: [
                  {
                    id: 'wamid.inbound.voice.test1',
                    from: allHouseholds[61].primaryPhoneE164.replace('+', ''),
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'audio',
                    audio: { id: 'meta_secret_audio_should_never_be_fetched', voice: true, mime_type: 'audio/ogg' },
                    context: sentJob?.wamid ? { id: sentJob.wamid } : undefined,
                  },
                  {
                    id: 'wamid.inbound.unlinked.test2',
                    from: '919999988888',
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: 'Hi beta, coming from my son number!' },
                  },
                ],
              },
            },
          ],
        },
      ],
    });

    const audioDoc = await getInboundReplyModel().findOne({ wamid: 'wamid.inbound.voice.test1' }).lean();
    assert.ok(audioDoc);
    assert.equal(audioDoc!.voiceMeta?.noAudioDownloadEnforced, true);
    assert.equal((audioDoc as any).audioUrl, undefined);

    const triage = await getPlannerReplyTriage({ agencyId, weddingId: String(realWedding._id) });
    assert.equal(triage.counts.audio_replies, 1);
    assert.equal(triage.counts.unlinked_numbers, 1);

    await applyInboundReplyToOfficialRsvp({
      agencyId,
      weddingId: String(realWedding._id),
      replyId: String(audioDoc!._id),
      householdId: String(allHouseholds[61]._id),
      mode: 'attending',
      plannerUserId: plannerAuth.user.userId,
    });

    // 11. Solemn Ritual Game Lock + Streaming ZIP + 10-Day Configurable Retention Sweep
    console.log('11. Testing Solemn Ritual Game Lock, Streaming ZIP & 10-Day Configurable Retention...');
    const Game = getWeddingGameModel();
    const game = await Game.create({
      agencyId,
      weddingId: realWedding._id,
      type: 'trivia',
      title: 'Couple Trivia',
      isEnabled: true,
      lockedDuringSolemnRitual: true,
      questions: [{ questionId: 'q1', prompt: 'City?', options: ['Jaipur', 'Mumbai'], correctOptionIndex: 0 }],
    });

    await applyPlannerCeremonyOverride({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(ceremonies[3]._id), // Sacred Pheras (isSolemnRitual: true)
      action: 'live',
      actorUserId: plannerAuth.user.userId,
      actorName: plannerAuth.user.name,
    });

    await assert.rejects(
      () =>
        submitGameResponse({
          weddingId: String(realWedding._id),
          gameId: String(game._id),
          householdId: String(allHouseholds[0]._id),
          memberName: 'Rajesh',
          answers: { q1: 0 },
        }),
      (err: any) => err.status === 423
    );

    await getMediaPostModel().create({
      agencyId,
      weddingId: realWedding._id,
      ceremonyId: ceremonies[2]._id,
      authorType: 'content_creator',
      authorName: 'BTS Team',
      mediaType: 'photo',
      storageKey: 'wedding/demo/test-sangeet.jpg',
      mimeType: 'image/jpeg',
      moderationStatus: 'published',
    });

    let zipOut: any = await buildCeremonyZipArchive({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(ceremonies[2]._id),
    });
    assert.ok(zipOut.status === 'building' || zipOut.status === 'ready');
    for (let attempt = 0; attempt < 25 && zipOut.status === 'building'; attempt++) {
      await new Promise((r) => setTimeout(r, 80));
      zipOut = await buildCeremonyZipArchive({
        agencyId,
        weddingId: String(realWedding._id),
        ceremonyId: String(ceremonies[2]._id),
        statusOnly: true,
      });
    }
    assert.equal(zipOut.status, 'ready');

    const zipCached = await buildCeremonyZipArchive({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(ceremonies[2]._id),
    });
    assert.equal(zipCached.status, 'ready');
    assert.equal(zipCached.cached, true);

    await publishPostWeddingMemories({
      agencyId,
      weddingId: String(realWedding._id),
      openHighlightsToAll: true,
      sendWhatsAppBroadcast: true,
      actorUserId: plannerAuth.user.userId,
      actorName: plannerAuth.user.name,
    });

    const feed = await getGuestMediaFeed({
      weddingId: String(realWedding._id),
      householdInvitedCeremonyIds: [],
      postWeddingGalleryOpenToAll: true,
      weddingStatus: 'post_wedding',
    });
    assert.equal(feed.length, 1);

    // Planner manually adjusts split retention timers (IDs: 5d, Gallery: 45d) & add sensitive ID to verify fast ID purge vs gallery retention
    await Household.updateOne(
      { _id: allHouseholds[0]._id },
      { $set: { 'members.0.idDocKey': 'wedding/test/private-sensitive/aadhaar.jpg' } }
    );
    const pastEnd = new Date(Date.now() - 3 * 24 * 3600 * 1000);
    await Wedding.updateOne({ _id: realWedding._id }, { $set: { endDate: pastEnd } });

    const retUpdated = await updateWeddingRetentionPolicy({
      agencyId,
      weddingId: String(realWedding._id),
      idRetentionDays: 5,
      galleryRetentionDays: 45,
      actorUserId: plannerAuth.user.userId,
      actorName: plannerAuth.user.name,
    });
    assert.equal(retUpdated.idRetentionDays, 5);
    assert.equal(retUpdated.galleryRetentionDays, 45);

    const sweepReminder = await runWeddingRetentionSweep(new Date(), { force: true });
    assert.equal(sweepReminder.idRemindersSent, 1);
    assert.equal(sweepReminder.idPurgedCount, 0);

    // At Day +6 post-wedding: sensitive IDs purge fast, while gallery photos remain live!
    const sweepIdPurge = await runWeddingRetentionSweep(new Date(Date.now() + 3 * 24 * 3600 * 1000), { force: true });
    assert.equal(sweepIdPurge.idPurgedCount, 1);
    assert.equal(sweepIdPurge.galleryPurgedCount, 0);

    const afterIdPurge = await Wedding.findById(realWedding._id).lean();
    assert.ok(afterIdPurge!.retentionState.idPurgedAt);
    assert.equal(afterIdPurge!.retentionState.mediaPurgedAt, null);
    assert.equal(await getMediaPostModel().countDocuments({ weddingId: realWedding._id }), 1);

    // At Day +46 post-wedding: gallery media purges & wedding archives cleanly
    const sweepGalleryPurge = await runWeddingRetentionSweep(new Date(Date.now() + 43 * 24 * 3600 * 1000), { force: true });
    assert.equal(sweepGalleryPurge.galleryPurgedCount, 1);
    const archived = await Wedding.findById(realWedding._id).lean();
    assert.equal(archived!.status, 'archived');
    assert.ok(archived!.retentionState.mediaPurgedAt);

    // 12. Phase 1.5 HTTP Contract Suite: Unified Slug OTP + RBAC, Namespaced `wed_sid_<id>` Cookie, Demo Preview & Direct `/g/:token/decline`
    console.log('12. Testing Phase 1.5 Unified Slug Auth, Namespaced Cookies & Planner Demo Preview via Express HTTP...');
    const testApp = express();
    testApp.use(cookieParser());
    testApp.use(express.json());
    testApp.use('/api/wedding', weddingRouter);
    testApp.use('/api/internal/v1/wedding', weddingInternalRouter);

    const httpServer = await new Promise<import('node:http').Server>((resolve) => {
      const srv = testApp.listen(0, '127.0.0.1', () => resolve(srv));
    });

    try {
      const addr = httpServer.address() as { port: number };
      const baseUrl = `http://127.0.0.1:${addr.port}/api/wedding`;

      // A. Reserved slug denylist check (`admin` hits /:slug/auth/otp/request -> 400 RESERVED_SLUG; `planner` stays gated at /planner -> 401)
      const reservedRes = await fetch(`${baseUrl}/admin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9820111222', identifierType: 'phone' }),
      });
      assert.equal(reservedRes.status, 400);
      const reservedPlannerGate = await fetch(`${baseUrl}/planner/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9820111222', identifierType: 'phone' }),
      });
      assert.equal(reservedPlannerGate.status, 401);

      // B. Unlisted contact rejected with 404 BEFORE burning OTP
      const unlistedRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '+919900000999', identifierType: 'phone' }),
      });
      assert.equal(unlistedRes.status, 404);

      // C. Host who is ALSO a family member -> RBAC resolves HOST + linkedHouseholdId + namespaced `wed_sid_<weddingId>`
      await Household.updateOne(
        { _id: allHouseholds[2]._id },
        { $set: { primaryPhoneE164: '+919820999888' } }
      );
      const hostSlugOtpReq = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9820999888', identifierType: 'phone' }),
      });
      assert.equal(hostSlugOtpReq.status, 200);
      const hostSlugOtpData = (await hostSlugOtpReq.json()) as any;
      assert.equal(hostSlugOtpData.rolePreview, undefined, 'Pre-OTP response must not leak privileged rolePreview');

      const hostSlugVerify = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: hostSlugOtpData.challengeId, code: hostSlugOtpData.devPreviewCode }),
      });
      assert.equal(hostSlugVerify.status, 200);
      const hostVerifyData = (await hostSlugVerify.json()) as any;
      assert.equal(hostVerifyData.role, 'HOST');
      assert.equal(hostVerifyData.linkedHouseholdId, String(allHouseholds[2]._id));
      assert.equal(hostVerifyData.defaultRoute, '/priyawedspravin/host');
      const hostSetCookie = hostSlugVerify.headers.get('set-cookie') || '';
      assert.ok(hostSetCookie.includes(`wed_sid_${String(realWedding._id)}=`), 'Must issue namespaced wed_sid_<weddingId> cookie');

      // D. Crew phone login -> RBAC resolves CREW + namespaced cookie
      await createCrewPass({
        agencyId,
        weddingId: String(realWedding._id),
        role: 'hotel_desk',
        label: 'Hotel Desk Runner',
        phone: '+919820777666',
        pin: '5678',
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });
      const crewOtpReq = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9820777666', identifierType: 'phone' }),
      });
      const crewOtpData = (await crewOtpReq.json()) as any;
      assert.equal(crewOtpData.rolePreview, undefined, 'Pre-OTP response must not leak CREW role');
      assert.equal(crewOtpData.defaultRoute, undefined, 'Pre-OTP response must not leak defaultRoute');
      const crewSlugVerify = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: crewOtpData.challengeId, code: crewOtpData.devPreviewCode }),
      });
      assert.equal(crewSlugVerify.status, 200);
      const crewVerifyData = (await crewSlugVerify.json()) as any;
      assert.equal(crewVerifyData.role, 'CREW');
      assert.equal(crewVerifyData.defaultRoute, '/priyawedspravin/crew');

      // E. Direct Zero-OTP Decline on `/api/wedding/g/:token/decline`
      const directDecline = await fetch(`${baseUrl}/g/${allHouseholds[73].accessToken}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blessingNote: 'Warm blessings from Pune!' }),
      });
      assert.equal(directDecline.status, 200);
      const declineJson = (await directDecline.json()) as any;
      assert.equal(declineJson.rsvpStatus, 'declined');

      // F. Demo Guest Portal: 404 to public, 200 Preview to authenticated Planner (`wed_planner_sid`)!
      const demoHh = await Household.findOne({ weddingId: demoWedding!._id }).lean();
      assert.ok(demoHh);
      const publicDemoRes = await fetch(
        `${baseUrl}/guest/portal/${demoWedding!.subdomainSlug}/g/${demoHh!.accessToken}`
      );
      assert.equal(publicDemoRes.status, 404, 'Public strangers must receive 404 on Demo portal');

      const plannerPreviewRes = await fetch(
        `${baseUrl}/guest/portal/${demoWedding!.subdomainSlug}/g/${demoHh!.accessToken}`,
        { headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` } }
      );
      assert.equal(plannerPreviewRes.status, 200, 'Planner with wed_planner_sid must be able to preview Demo Guest portal');
      const plannerPreviewJson = (await plannerPreviewRes.json()) as any;
      assert.equal(plannerPreviewJson.isPlannerDemoPreview, true);
      assert.equal(plannerPreviewJson.isVerifiedSession, true);

      // G. Layer 0: Public Cover Endpoint (zero private leak) + Family Invite Code Join + Cap Guard
      const publicCoverRes = await fetch(`${baseUrl}/priyawedspravin/public-invite`);
      assert.equal(publicCoverRes.status, 200);
      const coverJson = (await publicCoverRes.json()) as any;
      assert.equal(coverJson.coupleNames.partner1, 'Priya');
      assert.equal(coverJson.ceremonies, undefined, 'Public cover must never leak ceremonies');
      assert.equal(coverJson.rooms, undefined, 'Public cover must never leak rooms');

      const publicDemoCover = await fetch(`${baseUrl}/${demoWedding!.subdomainSlug}/public-invite`);
      assert.equal(publicDemoCover.status, 404, 'Demo public cover must be 404 without wed_planner_sid');

      const targetHh = await Household.findById(allHouseholds[1]._id).lean();
      assert.ok(targetHh?.familyInviteCode, 'Household must auto-generate familyInviteCode');
      const joinReq = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820555444',
          identifierType: 'phone',
          familyInviteCode: targetHh!.familyInviteCode,
          memberName: 'Cousin Rohan',
        }),
      });
      assert.equal(joinReq.status, 200);
      const joinReqJson = (await joinReq.json()) as any;
      const joinVerify = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: joinReqJson.challengeId, code: joinReqJson.devPreviewCode }),
      });
      assert.equal(joinVerify.status, 200);
      const joinVerifyJson = (await joinVerify.json()) as any;
      assert.equal(joinVerifyJson.joinedViaInviteCode, true);
      assert.equal(joinVerifyJson.role, 'GUEST');
      const updatedTargetHh = await Household.findById(allHouseholds[1]._id).lean();
      const joinedMember = updatedTargetHh!.members.find((m) => m.phoneE164 === '+919820555444');
      assert.ok(joinedMember, 'New relative should be appended to household');
      assert.equal(joinedMember!.joinSource, 'invite_code');
      assert.ok(joinedMember!.invitedCeremonyIds.length > 0, 'Joined relative must inherit invitedCeremonyIds');

      // H. Layer 3: 9 Religion/Tradition Themes, venueSetting/sacredCrest, Host Design Request & Planner Theme Publish
      const presetsRes = await fetch(`${baseUrl}/planner/presets`, {
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      assert.equal(presetsRes.status, 200);
      const presetsJson = (await presetsRes.json()) as any;
      const presetKeys = new Set((presetsJson.themes || []).map((t: any) => t.presetKey));
      for (const expectedKey of [
        'royal_rajasthani',
        'south_indian_gold',
        'heritage_courtyard',
        'jain_sangam',
        'anand_karaj',
        'classic_nikah',
        'christian_grace',
        'minimal_ivory',
        'modern_dark',
      ]) {
        assert.ok(presetKeys.has(expectedKey), `Missing seeded theme preset: ${expectedKey}`);
      }

      const hostDesignReq = await fetch(`${baseUrl}/host/weddings/${String(realWedding._id)}/design-request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          themeKey: 'jain_sangam',
          sacredCrest: '|| Jai Jinendra ||',
          venueSetting: 'palace_fort',
          note: 'We love the pearl-ivory Jain Sangam frame!',
        }),
      });
      assert.equal(hostDesignReq.status, 200);
      const hostDesignJson = (await hostDesignReq.json()) as any;
      assert.equal(hostDesignJson.hostDesignRequest.status, 'pending');
      assert.equal(hostDesignJson.hostDesignRequest.themeKey, 'jain_sangam');

      const plannerPublishTheme = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/theme-design`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            themePresetKey: 'jain_sangam',
            sacredCrest: '|| Jai Jinendra ||',
            venueSetting: 'palace_fort',
            approveHostRequest: true,
          }),
        }
      );
      assert.equal(plannerPublishTheme.status, 200);
      const publishedThemeJson = (await plannerPublishTheme.json()) as any;
      assert.equal(publishedThemeJson.wedding.themePresetKey, 'jain_sangam');
      assert.equal(publishedThemeJson.wedding.venueSetting, 'palace_fort');
      assert.equal(publishedThemeJson.wedding.sacredCrest, '|| Jai Jinendra ||');
      assert.equal(publishedThemeJson.wedding.hostDesignRequest.status, 'published');

      const updatedCoverRes = await fetch(`${baseUrl}/priyawedspravin/public-invite`);
      assert.equal(updatedCoverRes.status, 200);
      const updatedCoverJson = (await updatedCoverRes.json()) as any;
      assert.equal(updatedCoverJson.themePresetKey, 'jain_sangam');
      assert.equal(updatedCoverJson.venueSetting, 'palace_fort');
      assert.equal(updatedCoverJson.sacredCrest, '|| Jai Jinendra ||');

      // I. Dynamic Admin ThemePreset Upsert + Dynamic Theme Validation + Designer Overrides
      const adminThemeKey =
        (
          process.env.WEDDING_THEME_ADMIN_KEY ||
          process.env.WEDDING_INTERNAL_HMAC_SECRET ||
          'tharo_wedding_dev_internal_secret'
        ).trim();
      const adminUpsertRes = await fetch(`${baseUrl}/admin/theme-presets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-wedding-admin-key': adminThemeKey,
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          presetKey: 'udaipur_atelier_custom',
          name: 'Udaipur Atelier Custom',
          description: 'Creative team custom luxury sandstone & antique gold theme.',
          religionTag: 'Bespoke Luxury',
          defaultCrest: '|| Shubh Vivah ||',
          ceremonySkins: {
            pre_wedding: {
              background: '#FCF8F1',
              surface: '#F4EAE0',
              primary: '#7A1C24',
              accent: '#B8893A',
              ink: '#241013',
              mutedInk: '#6B524E',
              motifAsset: 'custom_atelier_arch',
            },
          },
        }),
      });
      assert.equal(adminUpsertRes.status, 200);
      const upsertedPreset = (await adminUpsertRes.json()) as any;
      assert.equal(upsertedPreset.preset.presetKey, 'udaipur_atelier_custom');

      // Reject nonexistent theme dynamically
      const badThemeRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/theme-design`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({ themePresetKey: 'nonexistent_theme_xyz' }),
        }
      );
      assert.equal(badThemeRes.status, 400);

      // Accept newly registered custom theme + designer overrides
      const customPublishRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/theme-design`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            themePresetKey: 'udaipur_atelier_custom',
            customCrestUrl: 'https://cdn.tharo.tech/crests/priya-pravin.svg',
            customCoverBannerUrl: 'https://cdn.tharo.tech/banners/palace-watercolor.webp',
            customPaletteOverrides: { primary: '#701A28', accent: '#C9963B' },
          }),
        }
      );
      assert.equal(customPublishRes.status, 200);

      const overrideCoverRes = await fetch(`${baseUrl}/priyawedspravin/public-invite`);
      assert.equal(overrideCoverRes.status, 200);
      const overrideCoverJson = (await overrideCoverRes.json()) as any;
      assert.equal(overrideCoverJson.themePresetKey, 'udaipur_atelier_custom');
      assert.equal(overrideCoverJson.customCrestUrl, 'https://cdn.tharo.tech/crests/priya-pravin.svg');
      assert.equal(
        overrideCoverJson.customCoverBannerUrl,
        'https://cdn.tharo.tech/banners/palace-watercolor.webp'
      );
      assert.equal(overrideCoverJson.customPaletteOverrides?.primary, '#701A28');

      // J. Dev Auto-Bootstrap & Live Ceremony Create/Update CRUD
      const devBootRes = await fetch(`${baseUrl}/auth/dev-bootstrap`, { method: 'POST' });
      assert.equal(devBootRes.status, 200);
      const devBootJson = (await devBootRes.json()) as any;
      assert.ok(devBootJson.demoWeddingSlug, 'Dev bootstrap must return demoWeddingSlug');

      const createCerRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            title: 'Sunset Welcome High Tea',
            phaseKey: 'mehendi',
            venueName: 'Lakefront Verandah',
            dressCode: 'Sage & Ivory Linen',
            isPrivate: false,
          }),
        }
      );
      assert.equal(createCerRes.status, 201);
      const createdCer = (await createCerRes.json()) as any;
      assert.equal(createdCer.ceremony.title, 'Sunset Welcome High Tea');

      const patchCerRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/${String(createdCer.ceremony._id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            dressCode: 'Marigold & Ivory Silk',
            backupVenueName: 'Crystal Conservatory',
          }),
        }
      );
      assert.equal(patchCerRes.status, 200);
      const patchedCer = (await patchCerRes.json()) as any;
      assert.equal(patchedCer.ceremony.dressCode, 'Marigold & Ivory Silk');

      // K. SUITE 13: Invite Tiers, Scope/Strict Seat Cap, Jain Suggestion Split RSVP & MOMENTS_VIEWER Lock
      console.log('13. Testing Invite Tiers, Split RSVP, Jain Suggestion Config, Strict Seat Cap & MOMENTS_VIEWER RBAC...');

      // 13a. Fetch Suggestion Registry & Apply Jain Strict Preset + Reception Only Tier + allowMomentsViewerSharing
      const suggRes = await fetch(`${baseUrl}/planner/rsvp-suggestions`, {
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      assert.equal(suggRes.status, 200);
      const suggJson = (await suggRes.json()) as any;
      const jainPreset = (suggJson.presets || []).find((p: any) => p.presetKey === 'jain_strict');
      assert.ok(jainPreset, 'jain_strict suggestion preset must exist');

      const wedCeremonies = await Ceremony.find({ weddingId: realWedding._id }).sort({ sortOrder: 1 }).lean();
      assert.ok(wedCeremonies.length >= 2, 'Wedding must have at least 2 ceremonies');
      const receptionCeremony = wedCeremonies[wedCeremonies.length - 1];
      const earlierCeremony = wedCeremonies[0];

      const inviteCfgRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/invite-config`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            rsvpConfig: {
              ...jainPreset.rsvpConfig,
              allowMomentsViewerSharing: true,
              momentsViewerCapPerHousehold: 3,
            },
            inviteTiers: [
              {
                tierId: 'vip_all_tier',
                label: 'Close Family — All Events',
                ceremonyIds: wedCeremonies.map((c: any) => String(c._id)),
                defaultScope: 'sahparivar',
                defaultSeatCap: 4,
                questionVisibility: {
                  showStayNeeded: true,
                  showTravelArrival: true,
                  showAccessibility: true,
                },
              },
              {
                tierId: 'reception_only_tier',
                label: 'Reception Only',
                ceremonyIds: [String(receptionCeremony._id)],
                defaultScope: 'sahparivar',
                defaultSeatCap: 2,
                questionVisibility: {
                  showStayNeeded: false,
                  showTravelArrival: false,
                  showAccessibility: true,
                },
              },
            ],
          }),
        }
      );
      assert.equal(inviteCfgRes.status, 200);

      // 13b. Manual Household Creation: Individual (cap=1) & Reception-Only Sahparivar (cap=2, 2 members)
      const indivCreateRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/households`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdName: 'Aarav Solo Guest',
            salutation: 'Shri',
            primaryPhoneE164: '+919820600001',
            inviteScope: 'individual',
            invitedSeatCap: 1,
            invitedCeremonyIds: [String(receptionCeremony._id)],
            members: [{ fullName: 'Aarav Parekh', ageGroup: 'adult' }],
          }),
        }
      );
      assert.equal(indivCreateRes.status, 201);
      const indivJson = (await indivCreateRes.json()) as any;
      assert.equal(indivJson.household.invitedSeatCap, 1);
      assert.equal(indivJson.household.inviteScope, 'individual');

      const recHhCreateRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/households`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdName: 'Shah Parivar (Reception Tier)',
            salutation: 'Parivar',
            primaryPhoneE164: '+919820600002',
            inviteTierId: 'reception_only_tier',
            inviteScope: 'sahparivar',
            invitedSeatCap: 2,
            members: [
              { fullName: 'Nikhil Shah', ageGroup: 'adult' },
              { fullName: 'Meera Shah', ageGroup: 'adult' },
            ],
          }),
        }
      );
      assert.equal(recHhCreateRes.status, 201);
      const recHhJson = (await recHhCreateRes.json()) as any;
      const recHousehold = await Household.findById(recHhJson.household._id);
      assert.ok(recHousehold && recHousehold.momentsViewerCode?.startsWith('BTS-'));

      // Strict Tier Ceremony Gating: Non-private earlier ceremony is hidden for Reception-Only tier
      const refreshedRealWed = (await getWeddingModelDef().findById(realWedding._id).lean()) as any;
      const refreshedRealCeremonies = (await Ceremony.find({ weddingId: realWedding._id }).lean()) as any[];
      const gatedState = await resolvePortalCeremonyStateForHousehold(
        refreshedRealWed,
        refreshedRealCeremonies,
        recHousehold!.toObject()
      );
      const visibleIds = gatedState.visibleCeremonies.map((c: any) => String(c._id));
      assert.ok(visibleIds.includes(String(receptionCeremony._id)), 'Reception must be visible');
      assert.ok(
        !visibleIds.includes(String(earlierCeremony._id)),
        'Earlier non-private ceremony must be strictly gated out for Reception-Only tier'
      );

      // 13c. Strict Seat Cap enforcement on familyInviteCode (Individual = 403, Full 2/2 Sahparivar = 409)
      const indivCodeJoin = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820600011',
          identifierType: 'phone',
          familyInviteCode: indivJson.household.familyInviteCode,
          memberName: 'Uninvited Plus One',
        }),
      });
      assert.equal(indivCodeJoin.status, 403);

      const fullCapJoin = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820600012',
          identifierType: 'phone',
          familyInviteCode: recHousehold!.familyInviteCode,
          memberName: 'Third Member Over Cap',
        }),
      });
      assert.equal(fullCapJoin.status, 409);

      // 13d. Split RSVP (1/2 attending Reception) + Jain Chauvihar Catering Rollup + Export
      await submitGuestRsvp({
        agencyId,
        weddingId: String(realWedding._id),
        householdId: String(recHousehold!._id),
        mode: 'attending',
        memberUpdates: [
          {
            memberId: String(recHousehold!.members[0]._id),
            attendingCeremonyIds: [String(receptionCeremony._id)],
            dietaryTags: ['Jain (No Onion/Garlic/Roots)', 'Jain Chauvihar'],
            rsvpAnswers: { accessibility: 'Wheelchair assist at porch' },
          },
          {
            memberId: String(recHousehold!.members[1]._id),
            attendingCeremonyIds: [],
            dietaryTags: ['Regular Veg'],
          },
        ],
      });
      const updatedSummary = await computeWeddingCateringSummary(String(realWedding._id));
      assert.ok(updatedSummary.chauviharCount >= 1, 'Chauvihar rollup must count Jain pre-sunset selection');
      assert.ok(
        updatedSummary.totalAttendingPax >= 1,
        'Split RSVP attending count must roll up cleanly'
      );
      const catererCsv = await generateSafeOperationalExport({
        weddingId: String(realWedding._id),
        exportType: 'caterer',
        format: 'csv',
      });
      assert.ok(
        catererCsv.buffer.toString('utf8').includes('Jain Chauvihar'),
        'Caterer export must include dynamic Jain Chauvihar column'
      );

      // 13e. Separate Virtual MOMENTS_VIEWER Pass (0 physical seats, 200 /me stripped, 403 on RSVP/upload)
      const mvOtpReq = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820600099',
          identifierType: 'phone',
          momentsViewerCode: recHousehold!.momentsViewerCode,
          memberName: 'Remote Uncle',
        }),
      });
      assert.equal(mvOtpReq.status, 200);
      const mvOtpJson = (await mvOtpReq.json()) as any;
      assert.equal(mvOtpJson.rolePreview, undefined, 'Pre-OTP response must not leak MOMENTS_VIEWER rolePreview');

      const mvVerifyRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          challengeId: mvOtpJson.challengeId,
          code: mvOtpJson.devPreviewCode,
        }),
      });
      assert.equal(mvVerifyRes.status, 200);
      const mvVerifyJson = (await mvVerifyRes.json()) as any;
      assert.equal(mvVerifyJson.role, 'MOMENTS_VIEWER');
      assert.equal(mvVerifyJson.defaultRoute, '/priyawedspravin/moments');
      const mvCookie = (mvVerifyRes.headers.get('set-cookie') || '').split(';')[0];

      // Zero physical seats added to household
      const refreshedRecHh = await Household.findById(recHousehold!._id).lean();
      assert.equal(refreshedRecHh?.members.length, 2, 'MOMENTS_VIEWER must consume 0 physical seats');

      const mvMeRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: mvCookie },
      });
      assert.equal(mvMeRes.status, 200);
      const mvMeJson = (await mvMeRes.json()) as any;
      assert.equal(mvMeJson.isMomentsViewer, true);
      assert.equal(mvMeJson.ceremonyView.visibleCeremonies.length, 0);
      assert.equal(mvMeJson.unlockedDetails.publishedRooms.length, 0);
      assert.equal(mvMeJson.unlockedDetails.members.length, 0);

      const mvRsvpBlock = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: mvCookie },
        body: JSON.stringify({ mode: 'attending', memberUpdates: [] }),
      });
      assert.equal(mvRsvpBlock.status, 403);
      const mvUploadBlock = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: mvCookie },
        body: JSON.stringify({ category: 'guest_cam', fileName: 'x.jpg', mimeType: 'image/jpeg' }),
      });
      assert.equal(mvUploadBlock.status, 403);

      // 13f. Direct Gate-1 Calendar (.ics) feed respects tier scope & blocks MOMENTS_VIEWER
      const tierIcsRes = await fetch(
        `${baseUrl}/priyawedspravin/calendar.ics?token=${encodeURIComponent(recHousehold!.accessToken)}`
      );
      assert.equal(tierIcsRes.status, 200);
      const tierIcsText = await tierIcsRes.text();
      assert.ok(tierIcsText.includes('BEGIN:VCALENDAR'));
      assert.ok(tierIcsText.includes(receptionCeremony.title));
      assert.ok(!tierIcsText.includes(earlierCeremony.title), 'Tier-gated ceremony must be excluded from .ics feed');

      const mvIcsBlock = await fetch(`${baseUrl}/priyawedspravin/calendar.ics`, {
        headers: { Cookie: mvCookie },
      });
      assert.equal(mvIcsBlock.status, 403);

      // 13g. Planner & Host Configurable Contingency, VALARM Calendar Sync & WhatsApp Reminders
      assert.ok(Array.isArray(suggJson.contingencyPresets) && suggJson.contingencyPresets.length >= 5);

      const plannerContingencyRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/override`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            ceremonyId: String(receptionCeremony._id),
            action: 'contingency',
            customVenueName: 'Grand AC Heritage Hall',
            customReason: 'Afternoon Heat Shift',
            delayMinutes: 15,
            notifyAttendingGuests: true,
          }),
        }
      );
      assert.equal(plannerContingencyRes.status, 200);
      const contingencyJson = (await plannerContingencyRes.json()) as any;
      assert.equal(contingencyJson.ceremony.activeNoticeReason, 'Afternoon Heat Shift');
      assert.ok(contingencyJson.queuedAlerts >= 1, 'Attending guests must receive WhatsApp alert');

      // Check VALARM + SEQUENCE + Updated Venue in attendingOnly .ics
      const updatedIcsRes = await fetch(
        `${baseUrl}/priyawedspravin/calendar.ics?token=${encodeURIComponent(
          recHousehold!.accessToken
        )}&attendingOnly=1`
      );
      assert.equal(updatedIcsRes.status, 200);
      const updatedIcsText = await updatedIcsRes.text();
      assert.ok(updatedIcsText.includes('BEGIN:VALARM'), 'ICS must include VALARM reminders');
      assert.ok(updatedIcsText.includes('TRIGGER:-PT60M'), 'ICS must include 60m reminder trigger');
      assert.ok(updatedIcsText.includes('SEQUENCE:1'), 'ICS must increment SEQUENCE after contingency update');
      assert.ok(updatedIcsText.includes('Grand AC Heritage Hall'), 'ICS must reflect custom contingency venue');

      // Host Portal live adjustment & WhatsApp reminder sync/dispatch
      const hostAdjustRes = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/ceremonies/override`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            ceremonyId: String(receptionCeremony._id),
            action: 'delay',
            delayMinutes: 15,
            customReason: 'VIP Arrival Shift',
            notifyAttendingGuests: true,
          }),
        }
      );
      assert.equal(hostAdjustRes.status, 200);

      const syncRemRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/reminders/dispatch-now`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({}),
        }
      );
      if (syncRemRes.status !== 200) {
        throw new Error(`reminders/dispatch-now returned ${syncRemRes.status}: ${await syncRemRes.text()}`);
      }
      assert.equal(syncRemRes.status, 200);
      const remJson = (await syncRemRes.json()) as any;
      assert.ok(
        remJson.completedCount >= 1 || remJson.simulatedCount >= 1 || remJson.sentCount >= 1,
        'Due WhatsApp reminder alerts must dispatch cleanly in dev/mock mode'
      );

      // 13h. Entry 019 Zero-Hardcoding Config, Strict Muhurat, Physical Check-In Bypass & Archive Security
      console.log('13h. Testing Gate 0-3 hardening, zero-hardcoding config, crew check-in re-queue & archive RBAC...');
      const cfgPatchRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/invite-config`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            rsvpConfig: {
              prepReminderEnabled: true,
              prepReminderLeadMinutes: 60,
              gate3TravelFilterEnabled: true,
              transitBufferMinutes: 45,
              minAttendanceWindowMinutes: 60,
            },
          }),
        }
      );
      assert.equal(cfgPatchRes.status, 200);
      const cfgPatchJson = (await cfgPatchRes.json()) as any;
      assert.equal(cfgPatchJson.wedding.rsvpConfig.prepReminderLeadMinutes, 60);
      assert.equal(cfgPatchJson.wedding.rsvpConfig.transitBufferMinutes, 45);
      assert.equal(cfgPatchJson.wedding.rsvpConfig.minAttendanceWindowMinutes, 60);

      // Move receptionCeremony to future (+72h..+76h) with customPrepLeadMinutes=120 override (proving no !==120 bug)
      const futureStart = new Date(Date.now() + 72 * 3600 * 1000);
      const futureEnd = new Date(futureStart.getTime() + 4 * 3600 * 1000);
      const cerPatchRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/${String(receptionCeremony._id)}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            startTime: futureStart.toISOString(),
            endTime: futureEnd.toISOString(),
            customPrepLeadMinutes: 120,
            strictStartTime: false,
          }),
        }
      );
      assert.equal(cerPatchRes.status, 200);

      // Ensure recHousehold is confirmed for receptionCeremony and has an arrival leg initially replaced (not duplicated)
      const MessageJob = getMessageJobModel();
      const Room = getRoomModel();
      // Issue clean challenge using devPreviewCode via HTTP
      const recOtpHttp = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: recHousehold!.primaryPhoneE164,
          identifierType: 'phone',
        }),
      });
      assert.equal(recOtpHttp.status, 200);
      const recOtp = (await recOtpHttp.json()) as any;
      const recVerifyRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: recOtp.challengeId, code: recOtp.devPreviewCode }),
      });
      assert.equal(recVerifyRes.status, 200);
      const recCookie = (recVerifyRes.headers.get('set-cookie') || '').split(';')[0];

      // Check ceremony-zip security: MOMENTS_VIEWER blocked (403), uninvited earlierCeremony blocked (403), invited receptionCeremony allowed (200)
      const zipMvBlock = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/ceremony-zip/${String(receptionCeremony._id)}`,
        { headers: { Cookie: mvCookie } }
      );
      assert.equal(zipMvBlock.status, 403, 'MOMENTS_VIEWER must get 403 on ceremony-zip');
      const zipGate1Block = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/ceremony-zip/${String(earlierCeremony._id)}`,
        { headers: { Cookie: recCookie } }
      );
      assert.equal(zipGate1Block.status, 403, 'Tier-excluded ceremony-zip must return 403 Gate 1 block');
      let zipAllowed = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/ceremony-zip/${String(receptionCeremony._id)}`,
        { headers: { Cookie: recCookie } }
      );
      assert.ok(
        zipAllowed.status === 200 || zipAllowed.status === 202,
        'Invited household must start or download ceremony-zip'
      );
      let zipAllowedJson = (await zipAllowed.json()) as any;
      for (let attempt = 0; attempt < 25 && zipAllowedJson.status === 'building'; attempt++) {
        await new Promise((r) => setTimeout(r, 80));
        zipAllowed = await fetch(
          `${baseUrl}/guest/portal/priyawedspravin/me/ceremony-zip/${String(receptionCeremony._id)}?statusOnly=1`,
          { headers: { Cookie: recCookie } }
        );
        zipAllowedJson = (await zipAllowed.json()) as any;
      }
      assert.equal(zipAllowedJson.status, 'ready', 'Ceremony ZIP background job must complete cleanly');
      const zipAllowedDownload = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/ceremony-zip/${String(receptionCeremony._id)}`,
        { headers: { Cookie: recCookie } }
      );
      assert.equal(zipAllowedDownload.status, 200);
      const zipAllowedDownloadJson = (await zipAllowedDownload.json()) as any;
      assert.equal(zipAllowedDownloadJson.status, 'ready');
      assert.ok(zipAllowedDownloadJson.signedDownloadUrl);

      // Submit late arrival for Nikhil & Meera Shah twice -> replaces leg in-place (count=1), suppresses prep_t2h (Gate 3) & surfaces travelGateNotices
      const lateArrival1 = new Date(futureEnd.getTime() + 60 * 60 * 1000);
      const lateArrival2 = new Date(futureEnd.getTime() + 90 * 60 * 1000);
      const rsvpLeg1Res = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          mode: 'attending',
          applyFirstTravelToAllMembers: true,
          memberUpdates: recHousehold!.members.map((m: any, idx: number) => ({
            memberId: String(m._id),
            attendingCeremonyIds: [String(receptionCeremony._id)],
            ...(idx === 0
              ? {
                  travelLeg: {
                    direction: 'arrival',
                    mode: 'flight',
                    carrierCode: '6E-101',
                    arrivalTime: lateArrival1.toISOString(),
                  },
                }
              : {}),
          })),
        }),
      });
      assert.equal(rsvpLeg1Res.status, 200);
      const rsvpLeg2Res = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          mode: 'attending',
          applyFirstTravelToAllMembers: false,
          memberUpdates: [
            {
              memberId: String(recHousehold!.members[0]._id),
              travelLeg: {
                direction: 'arrival',
                mode: 'flight',
                carrierCode: '6E-999',
                arrivalTime: lateArrival2.toISOString(),
              },
            },
          ],
        }),
      });
      assert.equal(rsvpLeg2Res.status, 200);
      const hhAfterTravel = await Household.findById(recHousehold!._id).lean();
      assert.equal(
        hhAfterTravel!.members[0].travelLegs.filter((l) => l.direction === 'arrival').length,
        1,
        'Submitting arrival update must replace existing arrival leg instead of duplicating'
      );
      assert.equal(hhAfterTravel!.members[0].travelLegs[0].carrierCode, '6E-999');

      // Ensure Member 0 (Nikhil) has phone for individual_member broadcast gate test, while Member 1 arrives early for broadcast test
      await Household.updateOne(
        { _id: recHousehold!._id, 'members._id': recHousehold!.members[0]._id },
        { $set: { 'members.$.phoneE164': '+919820600201' } }
      );
      await Household.updateOne(
        { _id: recHousehold!._id, 'members._id': recHousehold!.members[1]._id },
        {
          $set: {
            'members.$.phoneE164': '+919820600202',
            'members.$.travelLegs.0.arrivalTime': new Date(futureStart.getTime() - 2 * 3600 * 1000),
          },
        }
      );

      // Nikhil arrives late, Meera arrives early -> individual_member broadcast preview filters out Nikhil via Gate 3 while household-level with earliestArrival sees Meera
      const bcPreviewRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/messages/custom/preview`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            audienceMode: 'individual_member',
            messageTemplate: 'Hello {{member_name}} {{portal_link}}',
            householdIds: [String(recHousehold!._id)],
            ceremonyId: String(receptionCeremony._id),
            ceremonyGateMode: 'full_3_gate',
          }),
        }
      );
      assert.equal(bcPreviewRes.status, 200);
      const bcPreviewJson = (await bcPreviewRes.json()) as any;
      assert.equal(bcPreviewJson.totalRecipients, 1, 'Only early-arriving member should match full_3_gate');
      assert.equal(bcPreviewJson.skippedCounts.gate3, 1, 'Late-arriving member must count in skippedCounts.gate3');

      // Reset both members to late arrival and verify prep_t2h cancelled with GATE3_ARRIVES_AFTER_CEREMONY + guest portal travelGateNotices
      await Household.updateOne(
        { _id: recHousehold!._id, 'members._id': recHousehold!.members[1]._id },
        { $set: { 'members.$.travelLegs.0.arrivalTime': lateArrival2 } }
      );
      await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/reminders/sync`, {
        method: 'POST',
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      const recMeLateRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: recCookie },
      });
      const recMeLateJson = (await recMeLateRes.json()) as any;
      assert.ok(
        Array.isArray(recMeLateJson.travelGateNotices) && recMeLateJson.travelGateNotices.length >= 1,
        'Guest portal /me must return calm travelGateNotices when Gate 3 suppresses reminders'
      );

      // Verify Room checked_in via Crew sync bypasses Gate 3 AND automatically re-queues prep_t2h with 120m custom lead!
      const assignedRoom = await Room.create({
        agencyId: realWedding.agencyId,
        weddingId: realWedding._id,
        hotelName: 'Grand Heritage',
        roomNumber: '404',
        assignedHouseholdId: recHousehold!._id,
        visibility: 'published',
        version: 1,
      });
      const crewIssued = await createCrewPass({
        agencyId: String(realWedding.agencyId),
        weddingId: String(realWedding._id),
        role: 'hotel_desk',
        label: 'Lobby Desk 1',
        pin: '4321',
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });
      // Simulate existing cancelled job before check-in, then sync crew room_checked_in
      const crewSyncHttp = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(crewIssued.pass.passToken)}/sync`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: '4321',
            actions: [
              {
                clientActionId: `act-chk-${Date.now()}`,
                actionType: 'room_checked_in',
                targetId: String(assignedRoom._id),
                expectedVersion: 1,
                clientTimestamp: new Date().toISOString(),
              },
            ],
          }),
        }
      );
      assert.equal(crewSyncHttp.status, 200);
      const requeuedPrepJob = await MessageJob.findOne({
        weddingId: realWedding._id,
        householdId: recHousehold!._id,
        ceremonyId: receptionCeremony._id,
        autoStage: 'prep_t2h',
        status: 'queued',
      }).lean();
      assert.ok(requeuedPrepJob, 'Crew room_checked_in must bypass Gate 3 and auto re-queue prep_t2h');
      const updatedRecCer = await Ceremony.findById(receptionCeremony._id).lean();
      assert.equal(updatedRecCer?.customPrepLeadMinutes, 120);
      const expectedLeadScheduled =
        futureStart.getTime() + (updatedRecCer?.delayMinutes || 0) * 60 * 1000 - 120 * 60 * 1000;
      assert.ok(
        Math.abs(new Date(requeuedPrepJob!.scheduledFor).getTime() - expectedLeadScheduled) < 5000,
        'Per-ceremony customPrepLeadMinutes=120 must take precedence over wedding default 60'
      );

      // Verify strictStartTime unit semantics via evaluateCeremonyGates
      const strictEval = evaluateCeremonyGates({
        household: {
          rsvpStatus: 'confirmed',
          members: [
            {
              _id: recHousehold!.members[0]._id,
              invitedCeremonyIds: [receptionCeremony._id],
              ceremonyRsvps: [{ ceremonyId: receptionCeremony._id, status: 'attending' }],
              travelLegs: [
                {
                  _id: new mongoose.Types.ObjectId(),
                  direction: 'arrival',
                  mode: 'flight',
                  arrivalTime: new Date(futureStart.getTime() - 10 * 60 * 1000),
                  pickupStatus: 'pending',
                },
              ],
            } as any,
          ],
        },
        ceremony: {
          _id: receptionCeremony._id,
          startTime: futureStart,
          endTime: futureEnd,
          strictStartTime: true,
        },
        stage: 'prep_t2h',
        transitBufferMinutes: 45,
        minAttendanceWindowMinutes: 60,
      });
      assert.equal(strictEval.eligible, false, 'strictStartTime must block arrival + transit past startTime');

      // Verify pending household alert rule: excluded on delay, included on venue contingency ONLY when includePendingForVenueAlert=true
      const pendingHh = await Household.create({
        agencyId: realWedding.agencyId,
        weddingId: realWedding._id,
        householdName: 'Pending Kapur Parivar',
        salutation: 'Shri',
        primaryPhoneE164: '+919820600333',
        accessToken: 'pendkapur01',
        rsvpStatus: 'pending',
        members: [
          {
            _id: new mongoose.Types.ObjectId(),
            fullName: 'Vikram Kapur',
            salutation: 'Shri',
            invitedCeremonyIds: [receptionCeremony._id],
            ceremonyRsvps: [{ ceremonyId: receptionCeremony._id, status: 'pending' }],
            travelLegs: [],
          } as any,
        ],
      });
      const pendingVenueRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/override`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            ceremonyId: String(receptionCeremony._id),
            action: 'contingency',
            customVenueName: 'Indoor Emerald Darbar',
            customReason: 'Rain Contingency',
            notifyAttendingGuests: true,
            includePendingForVenueAlert: true,
          }),
        }
      );
      assert.equal(pendingVenueRes.status, 200);
      const pendingVenueJob = await MessageJob.findOne({
        weddingId: realWedding._id,
        householdId: pendingHh._id,
        autoStage: 'venue_swap',
      }).lean();
      assert.ok(pendingVenueJob, 'Pending invited household must receive venue_swap when includePendingForVenueAlert=true');

      // Disable prep reminders globally -> cancels queued prep_t2h jobs with PREP_REMINDERS_DISABLED
      const disablePrepRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/invite-config`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({ rsvpConfig: { prepReminderEnabled: false } }),
        }
      );
      assert.equal(disablePrepRes.status, 200);
      const cancelledByCfg = await MessageJob.countDocuments({
        weddingId: realWedding._id,
        householdId: recHousehold!._id,
        autoStage: 'prep_t2h',
        status: 'cancelled',
        lastError: 'PREP_REMINDERS_DISABLED',
      });
      assert.ok(cancelledByCfg >= 1, 'prepReminderEnabled=false must cancel queued prep reminders cleanly');

      // 13i. Cross-device built-in WhatsApp Chats Timeline, Direct Send & CRM Metadata Sync
      const chatSendRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/chats/send`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdId: String(recHousehold!._id),
            text: 'Hi {{household_name}}, chauffeur gate info updated on {{portal_link}}',
            isInternalNote: false,
          }),
        }
      );
      assert.equal(chatSendRes.status, 200);
      const chatNoteRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/chats/send`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdId: String(recHousehold!._id),
            text: 'VIP hamper in room 404 before 5pm',
            isInternalNote: true,
          }),
        }
      );
      assert.equal(chatNoteRes.status, 200);
      const chatMetaRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/households/${String(recHousehold!._id)}/chat-meta`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            deskTag: 'Hospitality',
            resolved: true,
            notes: 'Synced across devices',
          }),
        }
      );
      assert.equal(chatMetaRes.status, 200);

      // Simulate fresh device fetching full wedding WhatsApp chat timeline from server DB
      const timelineRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/chats/timeline`,
        { headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` } }
      );
      assert.equal(timelineRes.status, 200);
      const timelineJson = (await timelineRes.json()) as any;
      const recOutbound = (timelineJson.outboundMessages || []).filter(
        (m: any) => String(m.householdId) === String(recHousehold!._id)
      );
      assert.ok(
        recOutbound.some((m: any) => String(m.resolvedBody).includes('chauffeur gate info updated')),
        'Direct 1-to-1 WhatsApp chat message must persist in cross-device timeline'
      );
      assert.ok(
        recOutbound.some((m: any) => m.autoStage === 'venue_swap' || m.autoStage === 'delay_alert'),
        'Automated live WhatsApp updates must appear in cross-device family chat timeline'
      );
      const recMetaSynced = timelineJson.threadMeta?.[String(recHousehold!._id)];
      assert.equal(recMetaSynced?.deskTag, 'Hospitality');
      assert.equal(recMetaSynced?.resolved, true);
      assert.equal(recMetaSynced?.notes, 'Synced across devices');
      assert.ok(
        (recMetaSynced?.internalChatNotes || []).some((n: any) =>
          String(n.text).includes('VIP hamper in room 404')
        ),
        'Internal coordinator chat notes must sync across devices'
      );

      // 13j. Persistent WABA Sender Config, Custom Templates, DB Campaign History, CoEx Echoes & Retry Backoff
      const patchWaba1 = await fetch(`${baseUrl}/planner/waba-config`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          mode: 'agency_waba',
          brandName: 'Priya Weds Pravin',
          displayPhoneNumber: '+91 98200 11223',
          phoneNumberId: '109988776655',
          wabaId: '223344556677',
          accessToken: 'EAAG_SECRET_TOKEN_XYZ9',
          coExEnabled: true,
        }),
      });
      assert.equal(patchWaba1.status, 200);
      const waba1Json = (await patchWaba1.json()) as any;
      assert.equal(waba1Json.hasAccessToken, true);
      assert.equal(waba1Json.accessTokenMask, '••••XYZ9');
      assert.equal(waba1Json.accessToken, undefined, 'Raw accessToken must NEVER be leaked to frontend');

      // Assert MongoDB stores AES-256-GCM ciphertext (`enc:v1:...`), NEVER plaintext token
      const getAgencyModelMod = (await import('../models/Agency')).default;
      const { decryptSecret, isEncryptedSecret } = await import('../../core/security/secretCrypto');
      const storedAgency = (await getAgencyModelMod().findById(agencyId).lean()) as any;
      assert.ok(
        isEncryptedSecret(storedAgency?.wabaConfig?.accessToken),
        'wabaConfig.accessToken must be AES-256-GCM encrypted in MongoDB'
      );
      assert.notEqual(storedAgency?.wabaConfig?.accessToken, 'EAAG_SECRET_TOKEN_XYZ9');
      assert.equal(decryptSecret(storedAgency?.wabaConfig?.accessToken), 'EAAG_SECRET_TOKEN_XYZ9');

      // Toggling coExEnabled / brandName without accessToken must preserve existing token & mode
      const patchWaba2 = await fetch(`${baseUrl}/planner/waba-config`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          brandName: 'Priya & Pravin Studio',
          coExEnabled: false,
        }),
      });
      assert.equal(patchWaba2.status, 200);
      const getWabaRes = await fetch(`${baseUrl}/planner/waba-config`, {
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      assert.equal(getWabaRes.status, 200);
      const getWabaJson = (await getWabaRes.json()) as any;
      assert.equal(getWabaJson.mode, 'agency_waba');
      assert.equal(getWabaJson.brandName, 'Priya & Pravin Studio');
      assert.equal(getWabaJson.coExEnabled, false);
      assert.equal(getWabaJson.hasAccessToken, true, 'Existing accessToken must remain intact');
      assert.equal(getWabaJson.accessTokenMask, '••••XYZ9');
      assert.equal(getWabaJson.accessToken, undefined);

      // Templates CRUD (auto-seeded presets + custom upsert + delete)
      const listTplRes = await fetch(`${baseUrl}/planner/templates`, {
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      assert.equal(listTplRes.status, 200);
      const listTplJson = (await listTplRes.json()) as any;
      assert.ok((listTplJson.templates || []).length >= 5, 'Default system wedding templates must auto-seed');

      const createTplRes = await fetch(`${baseUrl}/planner/templates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          name: 'sangeet_dress_alert_v1',
          title: 'Sangeet Royal Couture Note',
          category: 'UTILITY',
          body: 'Namaste {{household_name}}! Velvet & Jewel tones tonight at Zenana Courtyard: {{portal_link}}',
        }),
      });
      assert.equal(createTplRes.status, 201);
      const createdTpl = (await createTplRes.json()) as any;
      assert.equal(createdTpl.template.isCustom, true);

      const delTplRes = await fetch(`${baseUrl}/planner/templates/${String(createdTpl.template.id)}`, {
        method: 'DELETE',
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      assert.equal(delTplRes.status, 200);

      // Server-aggregated Campaigns history
      const cmpRes = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/campaigns`, {
        headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
      });
      assert.equal(cmpRes.status, 200);
      const cmpJson = (await cmpRes.json()) as any;
      assert.ok(Array.isArray(cmpJson.campaigns) && cmpJson.campaigns.length >= 1, 'DB campaigns must be listed');

      // CoEx `smb_message_echoes` outbound message logged from business phone appears in chat timeline
      const echoWebhookPayload = {
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                field: 'smb_message_echoes',
                value: {
                  metadata: { phone_number_id: '109988776655' },
                  message_echoes: [
                    {
                      id: 'wamid.coex.echo.001',
                      from: '919820011223',
                      to: '919820600002',
                      timestamp: String(Math.floor(Date.now() / 1000)),
                      type: 'text',
                      text: { body: 'Chauffeur waiting at Gate 1 (sent from mobile WhatsApp Business App)' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      };
      const echoOut = await processWeddingInboundWebhook(echoWebhookPayload);
      assert.equal(echoOut.processedCount, 1);

      const afterEchoTimeline = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/chats/timeline`,
        { headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` } }
      );
      assert.equal(afterEchoTimeline.status, 200);
      const afterEchoJson = (await afterEchoTimeline.json()) as any;
      assert.ok(
        (afterEchoJson.outboundMessages || []).some(
          (m: any) => m.wamid === 'wamid.coex.echo.001' && String(m.resolvedBody).includes('Gate 1')
        ),
        'CoEx echo outbound message must appear in planner chat timeline'
      );

      // Retry backoff check: force deterministic transient adapter failure and verify attempts=1 backs off >= 30s with cleared lock
      const { metaMessagingAdapter } = await import('../adapters');
      const prevForceMock = process.env.WEDDING_FORCE_MOCK_MESSAGING;
      const origSendFreeForm = metaMessagingAdapter.sendFreeForm.bind(metaMessagingAdapter);
      delete process.env.WEDDING_FORCE_MOCK_MESSAGING;
      metaMessagingAdapter.sendFreeForm = async () => ({
        success: false,
        simulated: false,
        error: 'Simulated Meta transient 502',
      });
      try {
        const failJob = await MessageJob.create({
          agencyId: realWedding.agencyId,
          weddingId: realWedding._id,
          householdId: recHousehold!._id,
          recipientPhoneE164: '+919820600002',
          recipientName: 'Shah Parivar',
          idempotencyKey: `retry_backoff_test_${Date.now()}`,
          triggerType: 'manual_custom',
          autoStage: 'custom_group',
          templateCategory: 'service_24h',
          resolvedBody: 'Backoff test body',
          templateVariables: [],
          scheduledFor: new Date(Date.now() - 1000),
          priority: 1,
          attempts: 0,
          status: 'queued',
          isDemoSimulated: false,
        });
        await dispatchDueWeddingMessageJobs(10);
        const reloadedJob = await MessageJob.findById(failJob._id).lean();
        assert.ok(reloadedJob, 'Retry backoff job must still exist');
        assert.equal(reloadedJob.status, 'queued');
        assert.equal(reloadedJob.attempts, 1);
        assert.ok(
          new Date(reloadedJob.scheduledFor).getTime() > Date.now() + 30000,
          'Failed job retry must back off into future instead of hammering in 1ms'
        );
        assert.equal(reloadedJob.lockedAt, undefined);
      } finally {
        metaMessagingAdapter.sendFreeForm = origSendFreeForm;
        process.env.WEDDING_FORCE_MOCK_MESSAGING = prevForceMock || 'true';
      }

      // 13k. Entry 022 Verification: Extended WeddingTemplate Edit + Campaign Funnel Audit + Scheduled 1:1 Chat Send
      const tplCreateRes = await fetch(`${baseUrl}/planner/templates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          name: 'entry022_auth_checkin',
          title: 'Hotel Desk OTP Verification',
          category: 'AUTHENTICATION',
          language: 'hi',
          headerType: 'TEXT',
          headerText: 'Resort Check-In PIN',
          body: 'Namaste {{salutation}} {{household_name}}! Your check-in PIN is 4821: {{portal_link}}',
          footerText: 'Reply HELP for hospitality desk',
          buttons: [{ type: 'QUICK_REPLY', text: 'Confirmed Check-In' }],
        }),
      });
      assert.equal(tplCreateRes.status, 201);
      const tplCreateJson = (await tplCreateRes.json()) as any;
      assert.equal(tplCreateJson.template.category, 'AUTHENTICATION');
      assert.equal(tplCreateJson.template.language, 'hi');
      assert.equal(tplCreateJson.template.headerType, 'TEXT');
      assert.equal(tplCreateJson.template.buttons.length, 1);

      const tplEditRes = await fetch(`${baseUrl}/planner/templates`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: `wed_planner_sid=${plannerAuth.token}`,
        },
        body: JSON.stringify({
          id: String(tplCreateJson.template._id),
          name: 'entry022_auth_checkin',
          title: 'Hotel Desk OTP Verification v2',
          category: 'AUTHENTICATION',
          language: 'hi',
          headerType: 'TEXT',
          headerText: 'Resort Check-In PIN v2',
          body: 'Namaste {{salutation}} {{household_name}}! Updated PIN: {{portal_link}}',
          footerText: 'Tap button once inside resort lobby',
          buttons: [{ type: 'QUICK_REPLY', text: 'At Lobby Now' }],
        }),
      });
      assert.equal(tplEditRes.status, 201);
      const tplEditJson = (await tplEditRes.json()) as any;
      assert.equal(tplEditJson.template.title, 'Hotel Desk OTP Verification v2');

      const auditCmpId = `cmp_entry022_${Date.now()}`;
      const cmpSendRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/messages/custom/send`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            campaignId: auditCmpId,
            audienceMode: 'household',
            householdIds: [String(recHousehold!._id)],
            messageTemplate: 'Broadcast audit ping for {{household_name}}',
          }),
        }
      );
      assert.equal(cmpSendRes.status, 200);

      const cmpDetailRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/campaigns/${auditCmpId}`,
        {
          headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` },
        }
      );
      assert.equal(cmpDetailRes.status, 200);
      const cmpDetailJson = (await cmpDetailRes.json()) as any;
      assert.equal(cmpDetailJson.campaignId, auditCmpId);
      assert.ok(cmpDetailJson.funnel.targeted >= 1, 'Campaign funnel must report targeted count');
      assert.ok(cmpDetailJson.jobs.length >= 1, 'Campaign detail must return recipient audit jobs');

      const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
      const schedChatRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/chats/send`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdId: String(recHousehold!._id),
            toPhoneE164: recHousehold!.primaryPhoneE164,
            text: 'Scheduled airport transfer reminder for Shah Parivar',
            scheduledFor: futureIso,
          }),
        }
      );
      assert.equal(schedChatRes.status, 200);
      const schedJob = await MessageJob.findOne({
        weddingId: realWedding._id,
        resolvedBody: 'Scheduled airport transfer reminder for Shah Parivar',
      }).lean();
      assert.ok(schedJob, 'Scheduled 1:1 chat message must persist as MessageJob');
      assert.equal(schedJob.status, 'queued');
      assert.ok(
        new Date(schedJob.scheduledFor).getTime() > Date.now() + 60 * 60 * 1000,
        'Scheduled 1:1 chat job must preserve future scheduledFor timestamp'
      );
      console.log('✓ 13k. Entry 022 Template Edit + Campaign Funnel Audit + Scheduled 1:1 Chat verified');

      // 13l. Entry 023 End-to-End Verification (All 4 Pillars + Security Hardening)
      // 13l-1. Single-Link Family Login, Phoneless Spouse Slot Claim, Race Safety, Pre-RSVP Guard, Auto-Tighten, Unlink & Lock
      const sharmaCreateRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/households`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdName: 'Sharma Parivar Entry23',
            salutation: 'Shri & Smt.',
            primaryPhoneE164: '+919820800101',
            inviteScope: 'sahparivar',
            invitedSeatCap: 4,
            members: [
              { fullName: 'Rajesh Sharma', ageGroup: 'adult' },
              { fullName: 'Sunita Sharma', ageGroup: 'adult' },
              { fullName: 'Priya Sharma', ageGroup: 'adult' },
              { fullName: 'Rohan Sharma', ageGroup: 'adult' },
            ],
          }),
        }
      );
      assert.equal(sharmaCreateRes.status, 201);
      const sharmaJson = (await sharmaCreateRes.json()) as any;
      const sharmaHh = sharmaJson.household;
      assert.equal(sharmaHh.members[0].isPrimary, true, 'Primary member must be flagged isPrimary');
      assert.equal(sharmaHh.members[1].phoneE164, undefined, 'Non-primary member must NOT copy primary phone');
      assert.ok(sharmaHh.accessToken.length >= 16, 'New accessToken must have high entropy');

      // Pre-OTP security: private ceremonies hidden & SSE stream returns 401
      const unauthPortalRes = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/g/${encodeURIComponent(sharmaHh.accessToken)}`
      );
      assert.equal(unauthPortalRes.status, 200);
      const unauthPortalJson = (await unauthPortalRes.json()) as any;
      assert.equal(
        (unauthPortalJson.ceremonyView?.visibleCeremonies || []).some((c: any) => c.isPrivate),
        false,
        'Pre-OTP portal must hide private ceremonies'
      );
      assert.equal((unauthPortalJson.wedding?.helpdeskContacts || []).length, 0);
      const unauthSseRes = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/g/${encodeURIComponent(sharmaHh.accessToken)}/events/stream`
      );
      assert.equal(unauthSseRes.status, 401, 'Unverified SSE stream must return 401');

      // Pre-RSVP guard: 0-unclaimed pending household blocks adding brand-new unnamed member via accessToken
      const soloPendingRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/households`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            householdName: 'Pending Guard Family',
            primaryPhoneE164: '+919820800199',
            inviteScope: 'sahparivar',
            invitedSeatCap: 4,
            members: [{ fullName: 'Head Pending', ageGroup: 'adult' }],
          }),
        }
      );
      const soloPendingHh = ((await soloPendingRes.json()) as any).household;
      const preRsvpBlockRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820800198',
          identifierType: 'phone',
          accessToken: soloPendingHh.accessToken,
          memberName: 'Early Unlisted Cousin',
        }),
      });
      assert.equal(preRsvpBlockRes.status, 403, 'Pre-RSVP brand-new unnamed member must be blocked');
      assert.equal(((await preRsvpBlockRes.json()) as any).code, 'PRE_RSVP_NEW_MEMBER_BLOCKED');

      // Phoneless spouse Sunita verifies OTP with forwarded accessToken (no invite code) -> requiresSlotClaim
      const sunitaOtpRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820800102',
          identifierType: 'phone',
          accessToken: sharmaHh.accessToken,
        }),
      });
      assert.equal(sunitaOtpRes.status, 200);
      const sunitaOtpJson = (await sunitaOtpRes.json()) as any;
      const sunitaVerifyRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: sunitaOtpJson.challengeId, code: sunitaOtpJson.devPreviewCode }),
      });
      assert.equal(sunitaVerifyRes.status, 200);
      const sunitaVerifyJson = (await sunitaVerifyRes.json()) as any;
      assert.equal(sunitaVerifyJson.requiresSlotClaim, true);
      assert.equal(sunitaVerifyJson.claimableMembers.length, 3);

      // Concurrent slot-claim race: two parallel claims for Sunita's slot -> 1 wins (200), 1 gets 409
      const sunitaMemberId = String(sharmaHh.members[1]._id);
      const [claimA, claimB] = await Promise.all([
        fetch(`${baseUrl}/priyawedspravin/auth/claim-slot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ claimToken: sunitaVerifyJson.claimToken, memberId: sunitaMemberId }),
        }),
        fetch(`${baseUrl}/priyawedspravin/auth/claim-slot`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ claimToken: sunitaVerifyJson.claimToken, memberId: sunitaMemberId }),
        }),
      ]);
      const claimStatuses = [claimA.status, claimB.status].sort();
      assert.deepEqual(claimStatuses, [200, 409], 'Concurrent slot claim must allow exactly 1 winner and reject the race with 409');
      const sunitaWinnerRes = claimA.status === 200 ? claimA : claimB;
      const sunitaCookie = (sunitaWinnerRes.headers.get('set-cookie') || '').split(';')[0];
      assert.ok(sunitaCookie.includes(`wed_sid_${String(realWedding._id)}=`));

      // Rohan also claims his slot so we can test RSVP Auto-Tighten session revocation
      const rohanOtpRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820800104',
          identifierType: 'phone',
          accessToken: sharmaHh.accessToken,
          memberName: 'Rohan Sharma',
        }),
      });
      assert.equal(rohanOtpRes.status, 200);
      const rohanOtpJson = (await rohanOtpRes.json()) as any;
      const rohanVerifyRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: rohanOtpJson.challengeId, code: rohanOtpJson.devPreviewCode }),
      });
      assert.equal(rohanVerifyRes.status, 200);
      const rohanCookie = (rohanVerifyRes.headers.get('set-cookie') || '').split(';')[0];
      assert.ok(rohanCookie.includes(`wed_sid_${String(realWedding._id)}=`));

      // Primary Rajesh logs in
      const rajeshOtpRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '+919820800101', identifierType: 'phone' }),
      });
      const rajeshOtpJson = (await rajeshOtpRes.json()) as any;
      const rajeshVerifyRes = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: rajeshOtpJson.challengeId, code: rajeshOtpJson.devPreviewCode }),
      });
      assert.equal(rajeshVerifyRes.status, 200);
      const rajeshCookie = (rajeshVerifyRes.headers.get('set-cookie') || '').split(';')[0];

      // Rajesh confirms 3 attending (Rajesh, Sunita, Priya) and declines Rohan -> Auto-Tighten revokes Rohan's session!
      await submitGuestRsvp({
        agencyId,
        weddingId: String(realWedding._id),
        householdId: String(sharmaHh._id),
        mode: 'attending',
        memberUpdates: [
          { memberId: String(sharmaHh.members[0]._id), allInvitedAttending: true },
          { memberId: String(sharmaHh.members[1]._id), allInvitedAttending: true },
          { memberId: String(sharmaHh.members[2]._id), allInvitedAttending: true },
          { memberId: String(sharmaHh.members[3]._id), attendingCeremonyIds: [] },
        ],
      });
      const rohanAfterDeclineRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: rohanCookie },
      });
      assert.equal(rohanAfterDeclineRes.status, 401, 'Declined member session must be immediately revoked on Auto-Tighten');

      // Confirmed household rejects unauthenticated zero-OTP /decline
      const unauthDeclineConfirmed = await fetch(`${baseUrl}/g/${encodeURIComponent(sharmaHh.accessToken)}/decline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blessingNote: 'Accidental tap' }),
      });
      assert.equal(unauthDeclineConfirmed.status, 401, 'Zero-OTP decline must be blocked once household is no longer pending');

      // Primary Rajesh unlinks Sunita's phone -> Sunita's session revoked immediately
      const unlinkSunitaRes = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/members/${sunitaMemberId}/unlink`,
        {
          method: 'POST',
          headers: { Cookie: rajeshCookie },
        }
      );
      assert.equal(unlinkSunitaRes.status, 200);
      const sunitaAfterUnlink = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: sunitaCookie },
      });
      assert.equal(sunitaAfterUnlink.status, 401, 'Unlinked member session must be revoked');

      // Primary Rajesh locks family link -> new claim blocked with 403 FAMILY_LINK_LOCKED
      const lockRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/family-link-lock`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({ locked: true }),
      });
      assert.equal(lockRes.status, 200);
      const lockedClaimAttempt = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: '+919820800105',
          identifierType: 'phone',
          accessToken: sharmaHh.accessToken,
        }),
      });
      assert.equal(lockedClaimAttempt.status, 403);
      assert.equal(((await lockedClaimAttempt.json()) as any).code, 'FAMILY_LINK_LOCKED');

      // 13l-2. DPDP Rules 2025 ID Vault, Signed Local Storage, Crew Status-Only, Online Watermarked View, Planner ZIP & Erasure
      const unsignedLocalDownload = await fetch(
        `${baseUrl}/storage/local-download?key=wedding/test/fake.jpg`
      );
      assert.equal(unsignedLocalDownload.status, 403, 'Unsigned local vault download must be rejected with 403');

      const uploadUrlRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({ category: 'id_doc', fileName: 'rajesh_masked.jpg', mimeType: 'image/jpeg' }),
      });
      assert.equal(uploadUrlRes.status, 200);
      const uploadUrlJson = (await uploadUrlRes.json()) as any;
      assert.ok(uploadUrlJson.uploadUrl.includes('sig='), 'Local dev upload URL must be HMAC-signed');

      // Reject missing consent & forged storage prefix
      const noConsentRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({
          memberId: String(sharmaHh.members[0]._id),
          idDocKey: uploadUrlJson.storageKey,
        }),
      });
      assert.equal(noConsentRes.status, 400);
      assert.equal(((await noConsentRes.json()) as any).code, 'DPDP_CONSENT_REQUIRED');

      const badPrefixRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({
          memberId: String(sharmaHh.members[0]._id),
          idDocKey: 'wedding/other-agency/hack/id.jpg',
          consentAccepted: true,
        }),
      });
      assert.equal(badPrefixRes.status, 400);
      assert.equal(((await badPrefixRes.json()) as any).code, 'INVALID_STORAGE_KEY');

      // Valid signed PUT + consented metadata save
      const sampleJpeg = await sharp({
        create: { width: 64, height: 48, channels: 3, background: { r: 230, g: 235, b: 240 } },
      })
        .jpeg()
        .toBuffer();
      const putIdRes = await fetch(`${baseUrl.replace('/api/wedding', '')}${uploadUrlJson.uploadUrl}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/jpeg' },
        body: new Uint8Array(sampleJpeg),
      });
      assert.equal(putIdRes.status, 200);

      const saveDocRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({
          memberId: String(sharmaHh.members[0]._id),
          idDocKey: uploadUrlJson.storageKey,
          idDocumentType: 'aadhaar_masked',
          consentAccepted: true,
        }),
      });
      assert.equal(saveDocRes.status, 200);

      // Guest `/me` strips raw `idDocKey` while exposing `hasIdDoc: true`
      const rajeshMeRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: rajeshCookie },
      });
      const rajeshMeJson = (await rajeshMeRes.json()) as any;
      assert.equal(rajeshMeJson.unlockedDetails.members[0].idDocKey, undefined, 'Guest /me must never leak raw idDocKey');
      assert.equal(rajeshMeJson.unlockedDetails.members[0].hasIdDoc, true);
      assert.equal(rajeshMeJson.unlockedDetails.members[0].idDocumentType, 'aadhaar_masked');

      // Crew hotel_desk pass: manifest returns status-only (no idDocKey), id-view blocked while toggle is off
      const hotelCrewPass = await createCrewPass({
        agencyId,
        weddingId: String(realWedding._id),
        role: 'hotel_desk',
        label: 'Lobby Front Desk E23',
        pin: '4321',
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });
      const crewManifestRes = await fetch(`${baseUrl}/crew/${encodeURIComponent(hotelCrewPass.pass.passToken)}/manifest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '4321' }),
      });
      assert.equal(crewManifestRes.status, 200);
      const crewManifestJson = (await crewManifestRes.json()) as any;
      assert.equal(crewManifestJson.allowCrewWatermarkedIdView, false);
      assert.equal(JSON.stringify(crewManifestJson).includes('private-sensitive'), false, 'Crew manifest must never contain raw storage keys');

      const blockedCrewIdView = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(hotelCrewPass.pass.passToken)}/members/${String(sharmaHh.members[0]._id)}/id-view`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '4321' }),
        }
      );
      assert.equal(blockedCrewIdView.status, 403);
      assert.equal(((await blockedCrewIdView.json()) as any).code, 'CREW_ID_VIEW_DISABLED');

      // Enable Crew Watermarked View + save Helpdesk Contacts + hotelCheckInHour via Planner config
      const cfgPatchResE23 = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/invite-config`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: `wed_planner_sid=${plannerAuth.token}` },
          body: JSON.stringify({
            allowCrewWatermarkedIdView: true,
            privacyContactEmail: 'privacy@priyapravin.in',
            rsvpConfig: { hotelCheckInHour: 14 },
            helpdeskContacts: [
              {
                contactId: 'hd_med_1',
                category: 'medical_wheelchair',
                label: 'Doctor & Wheelchair Desk',
                contactName: 'Dr. Meera',
                phoneE164: '+919820800555',
                deskLocation: 'Ground Lobby',
              },
              {
                contactId: 'hd_hotel_1',
                category: 'hotel_desk',
                label: 'Hotel Check-In Desk',
                contactName: 'Karan Lobby Captain',
                phoneE164: '+919820800556',
              },
            ],
          }),
        }
      );
      assert.equal(cfgPatchResE23.status, 200);

      // Now Crew online watermarked ID view returns 200 with no-store & watermark header
      const allowedCrewIdView = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(hotelCrewPass.pass.passToken)}/members/${String(sharmaHh.members[0]._id)}/id-view`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '4321' }),
        }
      );
      assert.equal(allowedCrewIdView.status, 200);
      assert.ok((allowedCrewIdView.headers.get('cache-control') || '').includes('no-store'));
      assert.ok(Boolean(allowedCrewIdView.headers.get('x-watermark-text')));

      // Planner 1-Click Hotel Check-In Pack ZIP
      const zipPackRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/exports/hotel-pack`,
        { headers: { Cookie: `wed_planner_sid=${plannerAuth.token}` } }
      );
      assert.equal(zipPackRes.status, 200);
      assert.ok((zipPackRes.headers.get('content-type') || '').includes('application/zip'));
      const zipBytes = Buffer.from(await zipPackRes.arrayBuffer());
      assert.equal(zipBytes[0], 0x50, 'Hotel Check-In Pack must be a valid PK ZIP archive');
      assert.equal(zipBytes[1], 0x4b);

      // 13l-3. Structured Helpdesk Directory visible to verified GUEST, hidden from MOMENTS_VIEWER
      const rajeshHelpdeskRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: rajeshCookie },
      });
      const rajeshHelpdeskJson = (await rajeshHelpdeskRes.json()) as any;
      assert.equal(rajeshHelpdeskJson.wedding.helpdeskContacts.length, 2);

      // Guest 1-tap DPDP Erasure (`DELETE /me/member-docs/:memberId`)
      const eraseRes = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/member-docs/${String(sharmaHh.members[0]._id)}`,
        { method: 'DELETE', headers: { Cookie: rajeshCookie } }
      );
      assert.equal(eraseRes.status, 200);
      const afterEraseMe = await (
        await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, { headers: { Cookie: rajeshCookie } })
      ).json();
      assert.equal((afterEraseMe as any).unlockedDetails.members[0].hasIdDoc, false);

      // 13l-4. Cascade Delay No-Double-Shift Fix (deterministic same-day IST anchors)
      const cascadeDayUtc = new Date();
      cascadeDayUtc.setUTCHours(4, 30, 0, 0); // 10:00 AM IST
      const cascadeBaseMs = cascadeDayUtc.getTime() + 10 * 24 * 3600 * 1000;
      const cA = await Ceremony.create({
        agencyId,
        weddingId: realWedding._id,
        title: 'Cascade Anchor Ritual',
        phaseKey: 'mehendi',
        sortOrder: 90,
        startTime: new Date(cascadeBaseMs), // 10:00 IST
        endTime: new Date(cascadeBaseMs + 2 * 3600 * 1000),
        venueName: 'Main Courtyard',
        themeTokens: realWedding.baseThemeTokens,
      });
      const cBOrigStart = new Date(cascadeBaseMs + 4 * 3600 * 1000); // 14:00 IST (same day)
      const cB = await Ceremony.create({
        agencyId,
        weddingId: realWedding._id,
        title: 'Cascade Downstream Ritual',
        phaseKey: 'sangeet',
        sortOrder: 91,
        startTime: cBOrigStart,
        endTime: new Date(cascadeBaseMs + 6 * 3600 * 1000),
        venueName: 'Grand Lawn',
        themeTokens: realWedding.baseThemeTokens,
      });
      await applyPlannerCeremonyOverride({
        agencyId,
        weddingId: String(realWedding._id),
        ceremonyId: String(cA._id),
        action: 'delay',
        delayMinutes: 30,
        cascade: true,
        actorUserId: plannerAuth.user.userId,
        actorName: plannerAuth.user.name,
      });
      const cBAfter = await Ceremony.findById(cB._id).lean();
      assert.ok(cBAfter);
      assert.equal(
        new Date(cBAfter!.startTime).getTime() - cBOrigStart.getTime(),
        30 * 60 * 1000,
        'Cascaded ceremony startTime must shift by +30m'
      );
      assert.equal(
        cBAfter!.delayMinutes,
        0,
        'Cascaded ceremony delayMinutes must stay 0 (preventing 2x double-shift)'
      );

      console.log('✓ 13l. Entry 023 Single-Link Slot Claim, Auto-Tighten, DPDP Vault/ZIP/Erasure, Helpdesk & Cascade Fix verified');

      // --- 13m. Entry 024 UX Redesign & Connected Workflows: Departure Legs, Guide FAQ, Host Guest Request Atomic Review, Couple Guestbook & Host Photo Moderation ---
      console.log('13m. Verifying Entry 024 Departure Legs, Guide FAQ, Atomic Host Guest Requests, Blessings & Photo Moderation...');

      // 13m-1. Host OTP Session Login
      const hOtp = await requestWeddingOtp({
        purpose: 'host_auth',
        identifier: '+919820999888',
        identifierType: 'phone',
      });
      const hostAuth = await verifyPlannerOrHostOtp({
        role: 'host',
        challengeId: hOtp.challengeId,
        code: hOtp.devPreviewCode!,
      });
      const hostCookie = `wed_host_sid=${hostAuth.token}`;

      // 13m-2. Persist weddingGuideItems, hotelCheckOutHour & hotelCheckoutNote via Planner invite-config
      const cfgE24Res = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/invite-config`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            Cookie: `wed_planner_sid=${plannerAuth.token}`,
          },
          body: JSON.stringify({
            rsvpConfig: {
              hotelCheckInHour: 14,
              hotelCheckOutHour: 11,
              hotelCheckoutNote: 'Express bag drop open from 9:30 AM at Royal Desk.',
            },
            weddingGuideItems: [
              {
                itemId: 'g_weather',
                category: 'weather',
                title: 'December Breeze',
                summary: 'Carry a light wrap for lakeside Sangeet evenings.',
              },
            ],
          }),
        }
      );
      assert.equal(cfgE24Res.status, 200);

      // Public Invite Cover projects publicCeremonyCount & hasWeddingGuide without private locations
      const pubCoverRes = await fetch(`${baseUrl}/priyawedspravin/public-invite`);
      assert.equal(pubCoverRes.status, 200);
      const pubCoverJson = (await pubCoverRes.json()) as any;
      assert.ok(typeof pubCoverJson.publicCeremonyCount === 'number' && pubCoverJson.publicCeremonyCount >= 1);
      assert.equal(pubCoverJson.hasWeddingGuide, true);

      // 13m-3. Arrival + Departure travelLegs[] upsert & projection
      const depTime = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      const depRsvpRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({
          mode: 'attending',
          applyFirstTravelToAllMembers: true,
          memberUpdates: [
            {
              memberId: String(sharmaHh.members[0]._id),
              travelLegs: [
                { direction: 'arrival', mode: 'flight', carrierCode: '6E-2045' },
                { direction: 'departure', mode: 'flight', carrierCode: 'UK-812', arrivalTime: depTime },
              ],
            },
          ],
        }),
      });
      assert.equal(depRsvpRes.status, 200);
      const afterDepMe = (await (
        await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, { headers: { Cookie: rajeshCookie } })
      ).json()) as any;
      assert.equal(afterDepMe.wedding.rsvpConfig.hotelCheckOutHour, 11);
      assert.equal(afterDepMe.wedding.weddingGuideItems.length, 1);
      const savedDepLeg = afterDepMe.unlockedDetails.members[0].travelLegs.find(
        (l: any) => l.direction === 'departure'
      );
      assert.equal(savedDepLeg?.carrierCode, 'UK-812');

      // 13m-4. Host Co-Pilot Guest Intake (409 duplicate guard + concurrent atomic approval lock)
      const dupHostReq = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/guest-requests`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
          body: JSON.stringify({
            householdName: 'Dup Sharma Family',
            primaryPhoneE164: sharmaHh.primaryPhoneE164,
            side: 'bride',
            estimatedSeats: 2,
          }),
        }
      );
      assert.equal(dupHostReq.status, 409, 'Host suggestion with existing household phone must 409');

      const newHostReqRes = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/guest-requests`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
          body: JSON.stringify({
            householdName: 'Mehta Uncle Parivar',
            primaryPhoneE164: '+919820700999',
            side: 'groom',
            estimatedSeats: 3,
            memberNames: ['Suresh Mehta', 'Kamla Mehta'],
            notes: 'Groom paternal uncle',
          }),
        }
      );
      assert.equal(newHostReqRes.status, 201);
      const newReqId = ((await newHostReqRes.json()) as any).guestRequest._id;

      // Ensure pending suggestion does NOT pollute Households before Planner Approval
      const beforeApproveCount = await Household.countDocuments({
        weddingId: realWedding._id,
        primaryPhoneE164: '+919820700999',
      });
      assert.equal(beforeApproveCount, 0);

      // Fire 2 concurrent Planner Approvals -> strictly one 200 and one 409 (atomic guard)
      const [rev1, rev2] = await Promise.all([
        fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/guest-requests/${newReqId}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: `wed_planner_sid=${plannerAuth.token}` },
          body: JSON.stringify({ decision: 'approve', plannerNote: 'Welcome VIP Uncle' }),
        }),
        fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/guest-requests/${newReqId}/review`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: `wed_planner_sid=${plannerAuth.token}` },
          body: JSON.stringify({ decision: 'approve', plannerNote: 'Duplicate click' }),
        }),
      ]);
      const statuses = [rev1.status, rev2.status].sort();
      assert.deepEqual(statuses, [200, 409], 'Concurrent HostGuestRequest approvals must lock atomically');
      const approvedHhDocs = await Household.find({
        weddingId: realWedding._id,
        primaryPhoneE164: '+919820700999',
      }).lean();
      assert.equal(approvedHhDocs.length, 1);
      assert.equal(approvedHhDocs[0].members[0].isPrimary, true);
      assert.ok(approvedHhDocs[0].accessToken.length >= 12);

      // 13m-5. Couple Guestbook Blessing & Instant Host Hide/Restore Moderation
      const postBlessRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/blessings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({
          authorName: 'Sharma Parivar',
          relationshipTag: 'Jaipur',
          message: 'May your marriage shine brighter every year!',
        }),
      });
      assert.equal(postBlessRes.status, 201);
      const blessingId = ((await postBlessRes.json()) as any).blessing.blessingId;

      // Visible on Host dashboard & Guest /me right away
      const hostDashE24 = (await (
        await fetch(`${baseUrl}/host/weddings/${String(realWedding._id)}/dashboard`, {
          headers: { Cookie: hostCookie },
        })
      ).json()) as any;
      assert.ok(hostDashE24.blessingsFeed.some((b: any) => b.blessingId === blessingId));

      // Host hides the blessing -> excluded from Guest /me
      const hideBlessRes = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/blessings/${blessingId}/moderation`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
          body: JSON.stringify({ status: 'hidden' }),
        }
      );
      assert.equal(hideBlessRes.status, 200);
      const afterHideMe = (await (
        await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, { headers: { Cookie: rajeshCookie } })
      ).json()) as any;
      assert.equal(
        afterHideMe.unlockedDetails.blessingsFeed.some((b: any) => b.blessingId === blessingId),
        false
      );

      // 13m-6. Host Guest Cam photo moderation (`PATCH /host/.../media/:postId/moderation`)
      const MediaPostModel = getMediaPostModel();
      const guestPost = await MediaPostModel.create({
        agencyId,
        weddingId: realWedding._id,
        authorType: 'guest',
        authorName: 'Meera Guest',
        mediaType: 'photo',
        mimeType: 'image/jpeg',
        storageKey: `wedding/${String(agencyId)}/${String(realWedding._id)}/guest_uploads/guest-cam-sample.jpg`,
        moderationStatus: 'pending_review',
      });
      const modPhotoRes = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/media/${String(guestPost._id)}/moderation`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: hostCookie },
          body: JSON.stringify({ moderationStatus: 'published' }),
        }
      );
      assert.equal(modPhotoRes.status, 200);
      const modPhotoDoc = await MediaPostModel.findById(guestPost._id).lean();
      assert.equal(modPhotoDoc?.moderationStatus, 'published');
      assert.ok((await getWeddingBlessingModel().countDocuments({ weddingId: realWedding._id })) >= 1);
      assert.ok((await getHostGuestRequestModel().countDocuments({ weddingId: realWedding._id })) >= 1);

      console.log('✓ 13m. Entry 024 Departure Legs, Guide FAQ, Atomic Host Guest Requests, Blessings & Photo Moderation verified');

      // =========================================================================
      // 13n. Entry 025 Security, Correctness, IST Demo Seeder & Operations Suite
      // =========================================================================
      console.log('13n. Testing Entry 025 IDOR/Moments Guards, Logout, Bulk Rooms, Groups, Departures, PIN Reset & Lead Partner...');
      const plannerCookie = `wed_planner_sid=${plannerAuth.token}`;

      // 13n-1. IST Demo Seeder verification (snapped :00/:30 IST ceremonies, no Room #200, seeded departure batches)
      if (demoWedding) {
        const demoCeremonies = await getCeremonyModel().find({ weddingId: demoWedding._id }).lean();
        for (const dc of demoCeremonies) {
          const istMins = new Date(new Date(dc.startTime).getTime() + 330 * 60 * 1000).getUTCMinutes();
          assert.equal(istMins % 30, 0, `Demo ceremony "${dc.title}" must align to :00 or :30 IST (got :${istMins})`);
        }
        const badRoom200 = await getRoomModel().findOne({ weddingId: demoWedding._id, roomNumber: '200' }).lean();
        assert.equal(badRoom200, null, 'Demo seeder must never generate Room #200');
        const demoDepBatches = await getTravelBatchModel().countDocuments({
          weddingId: demoWedding._id,
          direction: 'departure',
        });
        assert.ok(demoDepBatches >= 2, 'Demo seeder must include departure shuttle batches');
      }

      // 13n-2. Host IDOR Guard on `/guest/portal/:slug/me/*` mutations (403 HOST_READ_ONLY_GUEST_PREVIEW)
      const hostIdorOtpReq = await fetch(`${baseUrl}/priyawedspravin/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '9820999888', identifierType: 'phone' }),
      });
      const hostIdorOtpJson = (await hostIdorOtpReq.json()) as any;
      if (hostIdorOtpReq.status === 200 && hostIdorOtpJson.devPreviewCode) {
        const hostSlugVerify = await fetch(`${baseUrl}/priyawedspravin/auth/otp/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: hostIdorOtpJson.challengeId,
            code: hostIdorOtpJson.devPreviewCode,
          }),
        });
        const hostScopedCookie = (hostSlugVerify.headers.get('set-cookie') || '').split(';')[0];
        if (hostScopedCookie) {
          const hostIdorRes = await fetch(
            `${baseUrl}/guest/portal/priyawedspravin/me/rsvp?householdId=${String(sharmaHh._id)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Cookie: hostScopedCookie },
              body: JSON.stringify({ mode: 'declined' }),
            }
          );
          assert.equal(hostIdorRes.status, 403, 'HOST session must be blocked (403) from mutating /me/rsvp');
          const hostIdorJson = (await hostIdorRes.json()) as any;
          assert.equal(hostIdorJson.code, 'HOST_READ_ONLY_GUEST_PREVIEW');
        }
      }

      // 13n-3. Bulk Room Generation accepts `{ startNumber, count }` (previously created 0 rooms!) + Manual Room Assign
      const bulkNumRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/rooms/bulk`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            blocks: [
              {
                hotelName: 'Entry025 Palace',
                wing: 'bride',
                floor: 4,
                startNumber: 401,
                count: 3,
                roomType: 'deluxe',
                capacity: 3,
              },
            ],
          }),
        }
      );
      assert.equal(bulkNumRes.status, 201);
      const bulkNumJson = (await bulkNumRes.json()) as any;
      assert.equal(bulkNumJson.createdCount, 3, 'Bulk room creation with startNumber + count must create 3 rooms');

      const room401 = await getRoomModel().findOne({
        weddingId: realWedding._id,
        hotelName: 'Entry025 Palace',
        roomNumber: '401',
      });
      assert.ok(room401, 'Room 401 must exist');
      const assignRoomRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/rooms/${String(room401!._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ assignedHouseholdId: String(sharmaHh._id) }),
        }
      );
      assert.equal(assignRoomRes.status, 200);
      const assigned401 = await getRoomModel().findById(room401!._id).lean();
      assert.equal(String(assigned401?.assignedHouseholdId), String(sharmaHh._id));

      // 13n-4. `GET /groups` returns accurate computed `householdCount` & `memberPhoneCount`
      const createGrpRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/groups`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            name: 'Entry025 Static Pair',
            kind: 'static',
            householdIds: [String(sharmaHh._id)],
          }),
        }
      );
      assert.equal(createGrpRes.status, 201);
      const groupsRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/groups`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(groupsRes.status, 200);
      const groupsJson = (await groupsRes.json()) as any;
      const createdGrp = (groupsJson.groups || []).find((g: any) => g.name === 'Entry025 Static Pair');
      assert.ok(createdGrp, 'Created group should appear in GET /groups');
      assert.equal(createdGrp.householdCount, 1, 'Static 1-household group must report householdCount = 1');
      assert.ok(createdGrp.memberPhoneCount >= 1, 'Group must report memberPhoneCount >= 1');

      // 13n-5. Departure Auto-Clustering + Batch Status Update + Crew Pass PIN Reset
      const depClusterRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/pickups/auto-cluster`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ direction: 'departure', windowMinutes: 45 }),
        }
      );
      assert.equal(depClusterRes.status, 200);
      const depClusterJson = (await depClusterRes.json()) as any;
      assert.ok(depClusterJson.createdBatchesCount >= 1, 'Departure leg from Suite 13m must cluster into departure shuttle');
      const depBatchId = String(depClusterJson.batches[0]._id);

      const batchStatusRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/pickups/${depBatchId}/status`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ status: 'en_route' }),
        }
      );
      assert.equal(batchStatusRes.status, 200);
      const updatedBatch = await getTravelBatchModel().findById(depBatchId).lean();
      assert.equal(updatedBatch?.status, 'en_route');

      const crewCreateRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/crew-passes`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ role: 'airport_desk', label: 'Entry025 Resettable Desk', pin: '1111' }),
        }
      );
      assert.equal(crewCreateRes.status, 201);
      const crewCreateJson = (await crewCreateRes.json()) as any;
      const resetPinRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/crew-passes/${String(crewCreateJson.pass._id)}/reset-pin`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ pin: '8899' }),
        }
      );
      assert.equal(resetPinRes.status, 200);
      const resetPinJson = (await resetPinRes.json()) as any;
      assert.equal(resetPinJson.plainPin, '8899');

      // 13n-6. Lead Partner Persistence on PATCH /weddings/:weddingId + Master Archive Download
      const patchWedRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            leadPartnerName: 'Meera Lead Partner',
            leadPartnerPhone: '+919820777666',
          }),
        }
      );
      assert.equal(patchWedRes.status, 200);
      const patchWedJson = (await patchWedRes.json()) as any;
      assert.equal(patchWedJson.wedding.leadPartnerName, 'Meera Lead Partner');
      assert.equal(patchWedJson.wedding.leadPartnerPhoneE164, '+919820777666');
      assert.ok(patchWedJson.wedding.leadPartnerUserId, 'Lead Partner WeddingUser must be linked');
      const partnerUserDoc = await getWeddingUserModel().findById(patchWedJson.wedding.leadPartnerUserId).lean();
      assert.ok(
        partnerUserDoc?.allowedWeddingIds?.some((id: any) => String(id) === String(realWedding._id)),
        'Lead Partner WeddingUser must include weddingId in allowedWeddingIds'
      );

      const noConsentMasterRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/archive/build`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ consentAccepted: false }),
        }
      );
      assert.equal(noConsentMasterRes.status, 400);
      const noConsentMasterJson = (await noConsentMasterRes.json()) as any;
      assert.equal(noConsentMasterJson.code, 'ARCHIVE_CONSENT_REQUIRED');

      const buildMasterRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/archive/build`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ consentAccepted: true }),
        }
      );
      assert.ok(buildMasterRes.status === 200 || buildMasterRes.status === 202);
      let masterPollJson = (await buildMasterRes.json()) as any;
      for (let attempt = 0; attempt < 25 && masterPollJson.status === 'building'; attempt++) {
        await new Promise((r) => setTimeout(r, 80));
        const pollRes = await fetch(
          `${baseUrl}/planner/weddings/${String(realWedding._id)}/archive/download?statusOnly=1`,
          { headers: { Cookie: plannerCookie } }
        );
        masterPollJson = (await pollRes.json()) as any;
      }
      assert.equal(masterPollJson.status, 'ready');

      const masterZipRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/archive/download`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(masterZipRes.status, 200);
      const masterZipJson = (await masterZipRes.json()) as any;
      assert.equal(masterZipJson.status, 'ready');
      assert.ok(masterZipJson.signedDownloadUrl, 'Master archive must return signed download URL');

      // 13n-7. Per-Wedding Guest Session Logout revokes GuestSession & clears cookie
      const logoutRes = await fetch(`${baseUrl}/priyawedspravin/session/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: rajeshCookie },
        body: JSON.stringify({ clearPlanner: false }),
      });
      assert.equal(logoutRes.status, 200);
      const setCookieAfterLogout = logoutRes.headers.get('set-cookie') || '';
      assert.ok(
        setCookieAfterLogout.includes(`wed_sid_${String(realWedding._id)}=;`),
        'Logout must clear namespaced wed_sid_<weddingId> cookie'
      );
      const afterLogoutMeRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me`, {
        headers: { Cookie: rajeshCookie },
      });
      assert.equal(afterLogoutMeRes.status, 401, 'Revoked guest cookie must immediately return 401');

      console.log('✓ 13n. Entry 025 IST Demo Seeder, Host IDOR 403, Bulk Rooms, Group Counts, Departures, PIN Reset, Lead Partner & Logout verified');

      // ───────────────────────────────────────────────────────────────────────────
      // SUITE 13o: Entry 025.5 Phase 1 — Setup v2, Strict Manual Early-Arrival Rooms,
      //            Crew Runner Scope, Theme Confirm, Bingo/Trivia Masking, Unified
      //            Leaderboard, Gate-1 Guest Updates & Diverse Demo Verification
      // ───────────────────────────────────────────────────────────────────────────
      const autoSlugCreateRes = await fetch(`${baseUrl}/planner/weddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          partner1: 'Rhea',
          partner2: 'Siddharth',
          parentsNames: {
            brideParents: 'Smt. Nita & Shri Ramesh Kothari',
            groomParents: 'Smt. Alka & Shri Vikram Mehta',
          },
          startDate: new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString(),
          endDate: new Date(Date.now() + 22 * 24 * 3600 * 1000).toISOString(),
          venueCity: 'Jodhpur',
          venueName: 'Umaid Palace Retreat',
          weddingMode: 'destination',
          community: 'jain',
          autoSeedCeremonies: true,
          hospitalityDirectory: {
            hotelDeskPhone: '+919820122201',
            transportDeskPhone: '+919820122202',
            medicalDeskPhone: '+919820122203',
            plannerConciergePhone: '+919820122204',
          },
        }),
      });
      assert.equal(autoSlugCreateRes.status, 201, 'Auto-slug Jain wedding creation must succeed');
      const autoWedJson = (await autoSlugCreateRes.json()) as any;
      const w2 = autoWedJson.wedding;
      assert.ok(w2.subdomainSlug.startsWith('rhea-siddharth-'), `Expected auto slug, got ${w2.subdomainSlug}`);
      assert.equal(w2.community, 'jain');
      assert.equal(w2.parentsNames?.brideParents, 'Smt. Nita & Shri Ramesh Kothari');
      assert.equal(w2.hospitalityDirectory?.hotelDeskPhone, '+919820122201');

      const w2Ceremonies = await getCeremonyModel().find({ weddingId: w2._id }).sort({ sortOrder: 1 }).lean();
      assert.ok(w2Ceremonies.length >= 3, 'Community autoSeedCeremonies must create Jain ceremonies');

      // Update ceremonies with both in_property wayfinding and external_map modes
      const w2CerPatchRes = await fetch(
        `${baseUrl}/planner/weddings/${String(w2._id)}/ceremonies/${String(w2Ceremonies[0]._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            venueMode: 'in_property',
            wayfindingNote: 'Garden Lift L2 -> Courtyard South Gate',
            dressColorSwatches: ['#F59E0B', '#FEF3C7'],
          }),
        }
      );
      assert.equal(w2CerPatchRes.status, 200);
      const w2CerPatchJson = (await w2CerPatchRes.json()) as any;
      assert.equal(w2CerPatchJson.ceremony.wayfindingNote, 'Garden Lift L2 -> Courtyard South Gate');
      assert.equal(w2CerPatchJson.ceremony.dressColorSwatches.length, 2);

      const extCerRes = await fetch(
        `${baseUrl}/planner/weddings/${String(w2._id)}/ceremonies/${String(w2Ceremonies[1]._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            venueMode: 'external_map',
            venueMapUrl: 'https://maps.google.com/?q=Mehrangarh+Terrace',
            isPrivate: false,
          }),
        }
      );
      assert.equal(extCerRes.status, 200);

      const secretCerRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/ceremonies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Private Family Tilak',
          phaseKey: 'haldi',
          isPrivate: true,
          venueMode: 'in_property',
          wayfindingNote: 'Private Maharani Suite',
        }),
      });
      assert.equal(secretCerRes.status, 201);
      const secretCer = ((await secretCerRes.json()) as any).ceremony;

      // Households: 1 local + 1 outstation early-arrival + 1 NRI standard (excluding secretCer for Gate 1!)
      const publicW2CerIds = w2Ceremonies.map((c: any) => String(c._id));
      const hhLocalRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/households`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          householdName: 'Bhandari Parivar',
          primaryPhoneE164: '+919820555001',
          side: 'bride',
          guestOrigin: 'local',
          invitedCeremonyIds: publicW2CerIds,
        }),
      });
      assert.equal(hhLocalRes.status, 201);
      const hhEarlyRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/households`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          householdName: 'Kabra Parivar',
          primaryPhoneE164: '+919820555002',
          side: 'bride',
          guestOrigin: 'outstation',
          earlyArrivalRequested: true,
          invitedCeremonyIds: publicW2CerIds,
        }),
      });
      assert.equal(hhEarlyRes.status, 201);
      const hhNriRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/households`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          householdName: 'Doshi Parivar',
          primaryPhoneE164: '+919820555003',
          side: 'bride',
          guestOrigin: 'nri',
          invitedCeremonyIds: publicW2CerIds,
        }),
      });
      assert.equal(hhNriRes.status, 201);
      const hhLocal = ((await hhLocalRes.json()) as any).household;
      const hhEarly = ((await hhEarlyRes.json()) as any).household;
      const hhNri = ((await hhNriRes.json()) as any).household;

      // Confirm all 3 so auto-suggest considers eligible households
      await getHouseholdModel().updateMany(
        { _id: { $in: [hhLocal._id, hhEarly._id, hhNri._id] } },
        { $set: { rsvpStatus: 'confirmed' } }
      );

      // Mixed bulk rooms + CSV room import (with earlyArrivalReserved on room E01)
      const bulkMixRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/rooms/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          blocks: [
            {
              hotelName: 'Umaid Palace Retreat',
              wing: 'Lotus Wing',
              floor: 'Poolside',
              unitType: 'cottage',
              roomListText: '401, 403',
              roomType: 'deluxe',
              capacity: 3,
              preferredSide: 'bride',
              elderFriendly: true,
            },
          ],
        }),
      });
      assert.equal(bulkMixRes.status, 201);

      const csvImportRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/rooms/import-csv`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          csvText:
            'hotelName,wing,floor,unitType,roomNumber,roomType,capacity,preferredSide,earlyArrivalReserved\n' +
            'Umaid Palace Retreat,Royal Wing,Garden Level,suite,E01,suite,4,vip,true\n',
        }),
      });
      assert.equal(csvImportRes.status, 201);

      const suggestRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/rooms/auto-suggest`, {
        method: 'POST',
        headers: { Cookie: plannerCookie },
      });
      assert.equal(suggestRes.status, 200);
      const suggestJson = (await suggestRes.json()) as any;
      assert.ok(suggestJson.skippedEarlyArrivalCount >= 1, 'Auto-suggest must skip early-arrival households');
      assert.equal(
        suggestJson.assignments.some((s: any) => String(s.householdId) === String(hhEarly._id)),
        false,
        'Early-arrival household must NEVER be auto-assigned'
      );
      const e01Room = await getRoomModel().findOne({ weddingId: w2._id, roomNumber: 'E01' }).lean();
      assert.ok(
        e01Room && !e01Room.assignedHouseholdId,
        'Early-arrival reserved room must NEVER be auto-assigned'
      );

      // Issue ceremony_runner CrewPass -> check telemetry + role guard on /bts/*
      const runnerRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/crew-passes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          role: 'ceremony_runner',
          label: 'Mandap Stage Lead',
          pin: '2468',
          assignedCeremonyIds: [String(w2Ceremonies[0]._id)],
        }),
      });
      assert.equal(runnerRes.status, 201);
      const runnerJson = (await runnerRes.json()) as any;
      const crewListRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/crew-passes`, {
        headers: { Cookie: plannerCookie },
      });
      const crewListJson = (await crewListRes.json()) as any;
      const runnerItem = crewListJson.passes.find((p: any) => p.role === 'ceremony_runner');
      assert.equal(runnerItem.totalTasks, 1);

      const runnerManifestRes = await fetch(`${baseUrl}/crew/${runnerJson.pass.passToken}/manifest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '2468' }),
      });
      assert.equal(runnerManifestRes.status, 200);
      const runnerManifest = (await runnerManifestRes.json()) as any;
      assert.equal(runnerManifest.ceremonies.length, 1);
      const forbiddenBtsRes = await fetch(`${baseUrl}/crew/${runnerJson.pass.passToken}/bts/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '2468', fileName: 'clip.mp4', mimeType: 'video/mp4' }),
      });
      assert.equal(forbiddenBtsRes.status, 403, 'ceremony_runner must be blocked from BTS uploader endpoints');

      // Retention officialAlbumUrl validation + Host confirm-theme
      const badAlbumRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/retention`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ officialAlbumUrl: 'http://insecure-example.com/album' }),
      });
      assert.equal(badAlbumRes.status, 400);
      const goodAlbumRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/retention`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          officialAlbumUrl: 'https://pixieset.com/rhea-siddharth',
          officialAlbumLabel: 'Pro Photographer Gallery',
        }),
      });
      assert.equal(goodAlbumRes.status, 200);

      // Games (Bingo 3x3 + Trivia masking) + Unified Leaderboard + Upload MIME + React Toggle
      const triviaRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/games`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          type: 'trivia',
          title: 'Rhea & Siddharth Trivia',
          questions: [
            { questionId: 't1', prompt: 'First trip?', options: ['Goa', 'Ladakh'], correctOptionIndex: 1 },
          ],
        }),
      });
      assert.equal(triviaRes.status, 201);
      const triviaGame = ((await triviaRes.json()) as any).game;

      const bingoRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/games`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          type: 'bingo',
          title: 'Jodhpur Bingo',
          bingoTiles: Array.from({ length: 9 }, (_, idx) => ({ tileId: `t${idx}`, label: `Tile ${idx}` })),
        }),
      });
      assert.equal(bingoRes.status, 201);
      const bingoGame = ((await bingoRes.json()) as any).game;

      // Authenticate NRI guest on w2
      const nriOtpReq = await fetch(`${baseUrl}/${w2.subdomainSlug}/auth/otp/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: '+919820555003', identifierType: 'phone' }),
      });
      assert.equal(nriOtpReq.status, 200, 'Guest OTP request on auto-slug wedding must succeed');
      const nriOtpJson = (await nriOtpReq.json()) as any;
      const nriVerify = await fetch(`${baseUrl}/${w2.subdomainSlug}/auth/otp/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId: nriOtpJson.challengeId, code: nriOtpJson.devPreviewCode }),
      });
      assert.equal(nriVerify.status, 200, 'Guest OTP verify must succeed');
      const nriCookie = (nriVerify.headers.get('set-cookie') || '').split(';')[0];

      // Before trivia answer: correctOptionIndex must be masked
      const preGameMeRes = await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me`, {
        headers: { Cookie: nriCookie },
      });
      assert.equal(preGameMeRes.status, 200);
      const preGameMe = (await preGameMeRes.json()) as any;
      const preTrivia = preGameMe.unlockedDetails.games.find((g: any) => String(g._id) === String(triviaGame._id));
      assert.equal(preTrivia.questions[0].correctOptionIndex, undefined, 'Answer key must be masked before play');
      assert.equal(preGameMe.household.guestOrigin, 'nri', 'guestOrigin must project cleanly on portal /me');
      const inPropCer = preGameMe.ceremonyView.visibleCeremonies.find((c: any) => String(c._id) === String(w2Ceremonies[0]._id));
      const extMapCer = preGameMe.ceremonyView.visibleCeremonies.find((c: any) => String(c._id) === String(w2Ceremonies[1]._id));
      assert.equal(inPropCer?.venueMode, 'in_property');
      assert.equal(inPropCer?.wayfindingNote, 'Garden Lift L2 -> Courtyard South Gate');
      assert.equal(extMapCer?.venueMode, 'external_map');
      assert.equal(extMapCer?.venueMapUrl, 'https://maps.google.com/?q=Mehrangarh+Terrace');

      // Submit travel leg + ID upload on NRI household for Unified Leaderboard +15 Travel & +15 ID points
      await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me/rsvp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
        body: JSON.stringify({
          mode: 'attending',
          songRequest: 'Nachde Ne Saare',
          memberUpdates: [
            {
              memberId: String(hhNri.members[0]._id),
              allInvitedAttending: true,
              travelLeg: {
                direction: 'arrival',
                mode: 'flight',
                carrierCode: 'EK-512',
                arrivalTime: new Date(Date.now() + 20 * 24 * 3600 * 1000).toISOString(),
                originCity: 'Dubai',
              },
            },
          ],
        }),
      });
      const nriIdUpRes = await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
        body: JSON.stringify({ category: 'id_doc', fileName: 'doshi_passport.jpg', mimeType: 'image/jpeg' }),
      });
      const nriIdUpJson = (await nriIdUpRes.json()) as any;
      await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
        body: JSON.stringify({
          memberId: String(hhNri.members[0]._id),
          idDocKey: nriIdUpJson.storageKey,
          idDocumentType: 'passport',
          consentAccepted: true,
        }),
      });

      // Submit full top row on Bingo (0,1,2 -> 30 + 25 line bonus = 55) + trivia answer
      const bingoSubmitRes = await fetch(
        `${baseUrl}/guest/portal/${w2.subdomainSlug}/me/games/${String(bingoGame._id)}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
          body: JSON.stringify({ answers: { t0: true, t1: true, t2: true } }),
        }
      );
      assert.equal(bingoSubmitRes.status, 200);
      const bingoSubmitJson = (await bingoSubmitRes.json()) as any;
      assert.equal(bingoSubmitJson.score, 55);

      await fetch(
        `${baseUrl}/guest/portal/${w2.subdomainSlug}/me/games/${String(triviaGame._id)}/submit`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
          body: JSON.stringify({ answers: { t1: 1 } }),
        }
      );

      const postGameMe = (await (await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me`, {
        headers: { Cookie: nriCookie },
      })).json()) as any;
      const postTrivia = postGameMe.unlockedDetails.games.find((g: any) => String(g._id) === String(triviaGame._id));
      assert.equal(postTrivia.questions[0].correctOptionIndex, 1, 'Answer key reveals after submission');
      assert.equal(postGameMe.wedding.officialAlbumUrl, 'https://pixieset.com/rhea-siddharth');

      const lbRes = await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me/games/leaderboard`, {
        headers: { Cookie: nriCookie },
      });
      const lbJson = (await lbRes.json()) as any;
      const doshiRow = lbJson.leaderboard.find((r: any) => r.familyName === 'Doshi Parivar');
      assert.ok(
        doshiRow && doshiRow.totalPoints === 55 + 10 + 20 + 15 + 15,
        `Expected 115 unified points (55 bingo + 10 trivia + 20 RSVP + 15 travel + 15 ID), got ${doshiRow?.totalPoints}`
      );
      assert.deepEqual(doshiRow.milestones, { rsvpDone: true, travelDone: true, idUploaded: true });

      // Bad media MIME rejected with 400; good photo reaction toggles 1 -> 0
      const badMimeRes = await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
        body: JSON.stringify({ category: 'guest_cam', fileName: 'clip.avi', mimeType: 'video/x-msvideo' }),
      });
      assert.equal(badMimeRes.status, 400);

      // Host confirms theme directly via POST /host/weddings/:weddingId/confirm-theme
      const hostConfirmThemeRes = await fetch(`${baseUrl}/host/weddings/${String(w2._id)}/confirm-theme`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ themePresetKey: 'minimal_ivory' }),
      });
      assert.equal(hostConfirmThemeRes.status, 200);
      const hostConfirmThemeJson = (await hostConfirmThemeRes.json()) as any;
      assert.equal(hostConfirmThemeJson.themeConfirmedByHost, true);
      assert.equal(hostConfirmThemeJson.themePresetKey, 'minimal_ivory');

      // Publish ceremony announcements (public ceremony + uninvited private ceremony) & verify Gate-1 isolation
      await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyId: String(w2Ceremonies[0]._id),
          action: 'delay',
          delayMinutes: 30,
          customReason: 'Rain mist shifting lawn timings',
        }),
      });
      await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/ceremonies/override`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          ceremonyId: String(secretCer._id),
          action: 'delay',
          delayMinutes: 20,
          customReason: 'Secret family tilak delayed',
        }),
      });
      const updatesRes = await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me/updates`, {
        headers: { Cookie: nriCookie },
      });
      assert.equal(updatesRes.status, 200);
      const updatesJson = (await updatesRes.json()) as any;
      assert.ok(updatesJson.updates.some((u: any) => u.kind === 'ceremony_alert'), 'Guest updates must reflect invited ceremony delay');
      assert.equal(
        updatesJson.updates.some((u: any) => String(u.title).includes('Private Family Tilak') || String(u.message).includes('Secret family tilak')),
        false,
        'Gate 1: Uninvited private ceremony delay must NEVER leak into guestUpdates'
      );

      const guestFeedPost = await getMediaPostModel().create({
        agencyId: w2.agencyId,
        weddingId: w2._id,
        authorType: 'content_creator',
        authorName: 'Jodhpur Lens',
        mediaType: 'photo',
        storageKey: `wedding/${String(w2.agencyId)}/${String(w2._id)}/bts_media/sample.jpg`,
        mimeType: 'image/jpeg',
        moderationStatus: 'published',
      });
      const react1 = (await (await fetch(
        `${baseUrl}/guest/portal/${w2.subdomainSlug}/me/media/${String(guestFeedPost._id)}/react`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
          body: JSON.stringify({ reaction: 'heart' }),
        }
      )).json()) as any;
      assert.equal(react1.reactions.heart, 1);
      assert.equal(react1.viewerHasLiked, true);
      const react2 = (await (await fetch(
        `${baseUrl}/guest/portal/${w2.subdomainSlug}/me/media/${String(guestFeedPost._id)}/react`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
          body: JSON.stringify({ reaction: 'heart' }),
        }
      )).json()) as any;
      assert.equal(react2.reactions.heart, 0);
      assert.equal(react2.viewerHasLiked, false);

      // Ensure demo wedding names were upgraded (zero Rajesh primary names & 4 games present)
      const demoPostCount = await getWeddingGameModel().countDocuments({ weddingId: demoWedding._id });
      const demoRajeshPrimary = await getHouseholdModel().exists({ weddingId: demoWedding._id, 'members.0.fullName': /^Rajesh / });
      assert.ok(demoPostCount >= 4, 'Demo wedding should have 4 seeded games');
      assert.equal(Boolean(demoRajeshPrimary), false, 'Demo families should have diverse non-Rajesh primary names');

      console.log('✓ 13o. Entry 025.5 Phase 1 Backend Foundation (Auto-Slug, Manual Early Arrival, Crew Scopes, Games, Leaderboard & Updates) verified');

      // ───────────────────────────────────────────────────────────────────────────
      // SUITE 13p: Trimmed Phase 1.5 Hygiene — MetaWhatsAppOtpAdapter prod fail-closed,
      //            prod self-serve plan gate, cross-agency inbound/crew/dispatch isolation,
      //            viewerHasLiked :heart hydration & instant ceremony live alert dispatch
      // ───────────────────────────────────────────────────────────────────────────
      // 13p-1. MetaWhatsAppOtpAdapter wired as default & fails closed in production when unconfigured
      const otpAdapter = getOtpAdapter();
      assert.equal(otpAdapter.adapterName, 'meta_whatsapp_otp', 'Default OTP adapter must be MetaWhatsAppOtpAdapter');
      const p15PrevNodeEnv = process.env.NODE_ENV;
      const p15PrevForceMock = process.env.WEDDING_FORCE_MOCK_MESSAGING;
      const p15PrevWaId = process.env.WEDDING_PLATFORM_WA_PHONE_NUMBER_ID;
      const p15PrevCoreWaId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      try {
        process.env.NODE_ENV = 'production';
        delete process.env.WEDDING_FORCE_MOCK_MESSAGING;
        delete process.env.WEDDING_PLATFORM_WA_PHONE_NUMBER_ID;
        delete process.env.WHATSAPP_PHONE_NUMBER_ID;
        let otpProdErr: any = null;
        try {
          await otpAdapter.sendOtp({
            identifier: '+919820555003',
            identifierType: 'phone',
            code: '123456',
            purpose: 'prod_test',
          });
        } catch (err: any) {
          otpProdErr = err;
        }
        assert.equal(
          otpProdErr?.code,
          'OTP_PROVIDER_UNCONFIGURED',
          'Production OTP adapter must fail closed when credentials are missing'
        );

        // 13p-2. Self-serve select_plan & add_custom_events blocked in production (403)
        let selectPlanErr: any = null;
        try {
          await upgradeAgencyPlanOrCustomCredits(agencyId, {
            action: 'select_plan',
            planType: 'pro_agency',
          });
        } catch (err: any) {
          selectPlanErr = err;
        }
        assert.equal(selectPlanErr?.status, 403);
        assert.equal(selectPlanErr?.code, 'PROD_PAYMENT_VERIFICATION_REQUIRED');

        let customEventsErr: any = null;
        try {
          await upgradeAgencyPlanOrCustomCredits(agencyId, {
            action: 'add_custom_events',
            customEventsCount: 10,
          });
        } catch (err: any) {
          customEventsErr = err;
        }
        assert.equal(customEventsErr?.status, 403);
        assert.equal(customEventsErr?.code, 'PROD_PAYMENT_VERIFICATION_REQUIRED');
      } finally {
        process.env.NODE_ENV = p15PrevNodeEnv;
        if (p15PrevForceMock !== undefined) process.env.WEDDING_FORCE_MOCK_MESSAGING = p15PrevForceMock;
        if (p15PrevWaId !== undefined) process.env.WEDDING_PLATFORM_WA_PHONE_NUMBER_ID = p15PrevWaId;
        if (p15PrevCoreWaId !== undefined) process.env.WHATSAPP_PHONE_NUMBER_ID = p15PrevCoreWaId;
      }

      // 13p-3. viewerHasLiked :heart hydration on /portal/:slug/me after heart reaction
      await fetch(
        `${baseUrl}/guest/portal/${w2.subdomainSlug}/me/media/${String(guestFeedPost._id)}/react`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: nriCookie },
          body: JSON.stringify({ reaction: 'heart' }),
        }
      );
      const likedMeJson = (await (await fetch(`${baseUrl}/guest/portal/${w2.subdomainSlug}/me`, {
        headers: { Cookie: nriCookie },
      })).json()) as any;
      const likedFeedItem = likedMeJson.unlockedDetails.btsFeed.find(
        (p: any) => String(p._id) === String(guestFeedPost._id)
      );
      assert.equal(likedFeedItem?.viewerHasLiked, true, 'viewerHasLiked must hydrate true via :heart key');

      // 13p-4. Instant scoped ceremony live alert dispatch (no 60s wait)
      const instantOverrideRes = await fetch(
        `${baseUrl}/planner/weddings/${String(w2._id)}/ceremonies/override`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            ceremonyId: String(w2Ceremonies[1]._id),
            action: 'delay',
            delayMinutes: 25,
            notifyAttendingGuests: true,
            customReason: 'Instant live alert dispatch test',
          }),
        }
      );
      assert.equal(instantOverrideRes.status, 200);
      const dispatchedAlertJob = await getMessageJobModel()
        .findOne({
          weddingId: w2._id,
          ceremonyId: w2Ceremonies[1]._id,
          autoStage: 'delay_alert',
        })
        .sort({ createdAt: -1 })
        .lean();
      assert.ok(dispatchedAlertJob, 'Live delay alert job must exist');
      assert.ok(
        dispatchedAlertJob!.status === 'sent' || dispatchedAlertJob!.status === 'simulated',
        `Urgent ceremony live alert must dispatch immediately without waiting for 60s interval (got ${dispatchedAlertJob!.status})`
      );

      // 13p-5. Crew hotel_desk id-view enforces assignedHotelNames/assignedRoomIds scope (403 outside scope)
      await getWeddingModelDef().updateOne({ _id: w2._id }, { $set: { allowCrewWatermarkedIdView: true } });
      const scopedHotelCrewRes = await fetch(`${baseUrl}/planner/weddings/${String(w2._id)}/crew-passes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          role: 'hotel_desk',
          label: 'Other Hotel Desk',
          pin: '5566',
          assignedHotelNames: ['Different Palace Hotel'],
        }),
      });
      assert.equal(scopedHotelCrewRes.status, 201);
      const scopedHotelCrew = ((await scopedHotelCrewRes.json()) as any).pass;
      const outOfScopeIdRes = await fetch(
        `${baseUrl}/crew/${scopedHotelCrew.passToken}/members/${String(hhNri.members[0]._id)}/id-view`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '5566' }),
        }
      );
      assert.equal(outOfScopeIdRes.status, 403, 'hotel_desk pass outside assigned hotel scope must get 403');
      const outOfScopeJson = (await outOfScopeIdRes.json()) as any;
      assert.equal(outOfScopeJson.code, 'CREW_ROOM_SCOPE_FORBIDDEN');

      // 13p-6. Scoped /reminders/dispatch-now must NOT dispatch another wedding's queued jobs
      const otherJob = await getMessageJobModel().create({
        agencyId: realWedding.agencyId,
        weddingId: realWedding._id,
        recipientPhoneE164: '+919820001199',
        recipientName: 'Isolation Test Guest',
        idempotencyKey: `scoped-dispatch-guard-${Date.now()}`,
        triggerType: 'manual_custom',
        autoStage: 'custom_group',
        templateCategory: 'utility_template',
        resolvedBody: 'Should remain queued when another wedding clicks dispatch-now',
        scheduledFor: new Date(Date.now() - 60000),
        priority: 1,
        status: 'queued',
        isDemoSimulated: true,
      });
      const w2DispatchNowRes = await fetch(
        `${baseUrl}/planner/weddings/${String(w2._id)}/reminders/dispatch-now`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ limit: 50 }),
        }
      );
      assert.equal(w2DispatchNowRes.status, 200);
      const otherJobAfter = await getMessageJobModel().findById(otherJob._id).select('status').lean();
      assert.equal(
        otherJobAfter?.status,
        'queued',
        'dispatch-now on wedding B must NOT dispatch queued jobs belonging to wedding A'
      );

      // 13p-7. Multi-agency inbound webhook isolation: unknown phoneNumberId + unlinked sender never leaks
      await getWeddingAgencyModel().create({
        name: 'Second Isolated Agency',
        slug: `second-agency-${Date.now()}`,
        isActive: true,
      });
      await processWeddingInboundWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                field: 'messages',
                value: {
                  metadata: { phone_number_id: 'unknown_multi_agency_number' },
                  contacts: [{ profile: { name: 'Stray Sender' } }],
                  messages: [
                    {
                      id: 'wamid.multiagency.unlinked.leakcheck',
                      from: '919876500099',
                      timestamp: String(Math.floor(Date.now() / 1000)),
                      type: 'text',
                      text: { body: 'Should never route to arbitrary agency when >1 active agency exists' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const leakedInbound = await getInboundReplyModel()
        .findOne({ wamid: 'wamid.multiagency.unlinked.leakcheck' })
        .lean();
      assert.equal(
        leakedInbound,
        null,
        'Unlinked message on unknown WABA number must never leak to an arbitrary agency in multi-agency DB'
      );

      console.log('✓ 13p. Trimmed Phase 1.5 Hygiene (Prod OTP Fail-Closed, Prod Plan Gate, viewerHasLiked, Instant Alerts, Crew Scope, Scoped Dispatch & Multi-Agency Inbound) verified');

      // ── Suite 13q: Subdomain Dot-Slug, Agency Overview, Multi-Wedding Chats, Flat RBAC & Request Edit Access ──
      assert.equal(assertValidWeddingSlug('rahul.priya'), 'rahul.priya');
      assert.throws(() => assertValidWeddingSlug('rahul.js'));
      assert.throws(() => assertValidWeddingSlug('g'));

      const portalUrlSample = buildGuestPortalUrl(w2, hhNri.accessToken);
      assert.ok(
        portalUrlSample.startsWith('https://weds.') &&
          portalUrlSample.endsWith(`/${w2.subdomainSlug}/g/${hhNri.accessToken}`),
        `Expected clean weds subdomain portal link, got ${portalUrlSample}`
      );

      // Token-direct resolution without slug
      const resolveTokRes = await fetch(`${baseUrl}/guest/portal/resolve-token/${hhNri.accessToken}`);
      assert.equal(resolveTokRes.status, 200);
      const resolveTokJson = (await resolveTokRes.json()) as any;
      assert.equal(resolveTokJson.slug, w2.subdomainSlug);

      // Agency Overview endpoint removed in Slice 2.1; verify 404 + Demo preview-link handshake + Multi-Wedding Chats & Scoped /weddings
      const [agOvGoneRes, scopedWeddingsRes, multiChatRes] = await Promise.all([
        fetch(`${baseUrl}/planner/agency-overview`, { headers: { Cookie: plannerCookie } }),
        fetch(`${baseUrl}/planner/weddings`, { headers: { Cookie: plannerCookie } }),
        fetch(`${baseUrl}/planner/chats/overview?page=1&limit=10`, { headers: { Cookie: plannerCookie } }),
      ]);
      assert.equal(agOvGoneRes.status, 404, 'Removed /planner/agency-overview must return 404');
      assert.equal(scopedWeddingsRes.status, 200);
      const scopedWeddingsJson = (await scopedWeddingsRes.json()) as any;
      if (scopedWeddingsJson?.demoWedding?._id && scopedWeddingsJson?.demoWedding?.subdomainSlug) {
        const demoId = String(scopedWeddingsJson.demoWedding._id);
        const demoSlug = String(scopedWeddingsJson.demoWedding.subdomainSlug);
        const unauthDemoRes = await fetch(`${baseUrl}/${encodeURIComponent(demoSlug)}/public-invite`);
        assert.equal(unauthDemoRes.status, 404, 'Public unauthenticated Demo invite must remain 404');
        const previewLinkRes = await fetch(`${baseUrl}/planner/weddings/${encodeURIComponent(demoId)}/preview-link`, {
          headers: { Cookie: plannerCookie },
        });
        assert.equal(previewLinkRes.status, 200, 'Planner preview-link must succeed for agency demo');
        const previewLinkJson = (await previewLinkRes.json()) as any;
        assert.ok(previewLinkJson?.previewToken, 'preview-link must return signed previewToken');
        const [authDemoInviteRes, authDemoSessionRes] = await Promise.all([
          fetch(`${baseUrl}/${encodeURIComponent(demoSlug)}/public-invite?preview=${encodeURIComponent(previewLinkJson.previewToken)}`),
          fetch(`${baseUrl}/${encodeURIComponent(demoSlug)}/session?preview=${encodeURIComponent(previewLinkJson.previewToken)}`),
        ]);
        assert.equal(authDemoInviteRes.status, 200, 'Signed previewToken must unlock Demo public-invite');
        assert.equal(authDemoSessionRes.status, 200, 'Signed previewToken must unlock Demo session');
        const authDemoSessionJson = (await authDemoSessionRes.json()) as any;
        assert.equal(authDemoSessionJson?.authenticated, true);
        assert.equal(authDemoSessionJson?.isDemoPlannerPreview, true);
      }

      assert.equal(multiChatRes.status, 200);
      const multiChatJson = (await multiChatRes.json()) as any;
      assert.ok(Array.isArray(multiChatJson?.weddings) && multiChatJson.weddings.length >= 1);
      assert.ok(multiChatJson?.pagination?.limit === 10);

      // Invite Flat Admin with VIEW-ONLY access on realWedding (super_admin action)
      const inviteAdminRes = await fetch(`${baseUrl}/planner/team/admins`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          name: 'Meera Event Lead',
          email: 'meera.lead@tharoevents.test',
          weddingPermissions: [{ weddingId: String(realWedding._id), access: 'view' }],
        }),
      });
      assert.equal(inviteAdminRes.status, 201);
      const invitedAdmin = ((await inviteAdminRes.json()) as any).admin;
      const adminToken = (await import('../middleware/weddingAuth')).signWeddingUserJwt({
        userId: invitedAdmin.userId,
        agencyId: invitedAdmin.agencyId,
        role: 'planner',
        agencyRole: 'admin',
        allowedWeddingIds: [String(realWedding._id)],
        weddingPermissions: [{ weddingId: String(realWedding._id), access: 'view' }],
        name: invitedAdmin.name,
      });

      // View-only Admin can read overview, but is blocked from writing OR creating agency weddings
      const viewReadRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/overview`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      assert.equal(viewReadRes.status, 200);

      const viewWriteRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ venueCity: 'Jaipur' }),
        }
      );
      assert.equal(viewWriteRes.status, 403);
      const viewWriteJson = (await viewWriteRes.json()) as any;
      assert.equal(viewWriteJson.code, 'WEDDING_EDIT_ACCESS_REQUIRED');

      const adminCreateWedRes = await fetch(`${baseUrl}/planner/weddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ partner1: 'Test', partner2: 'User', venueCity: 'Goa', startDate: '2027-01-10', endDate: '2027-01-12' }),
      });
      assert.equal(adminCreateWedRes.status, 403);

      // Admin submits Request Edit Access -> Super Admin approves -> Admin immediately gains Edit access!
      const reqEditRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/request-edit-access`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ note: 'Need to update reception start time' }),
        }
      );
      assert.equal(reqEditRes.status, 201);
      const createdEditReq = ((await reqEditRes.json()) as any).editRequest;

      const approveReqRes = await fetch(
        `${baseUrl}/planner/team/edit-requests/${String(createdEditReq._id)}/resolve`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ decision: 'approved' }),
        }
      );
      assert.equal(approveReqRes.status, 200);

      const upgradedWriteRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ venueCity: realWedding.venueCity }),
        }
      );
      assert.equal(upgradedWriteRes.status, 200, 'Approved Admin must immediately gain live Edit access without re-login');

      console.log('✓ 13q. Unified Subdomain Dot-Slug, Agency Overview, Multi-Wedding Chats, Flat RBAC & Request Edit Access verified');

      // 13r. Slice 1.1: Core Bridge Security, RBAC Closure, Bounded Host Permissions, Host CRUD, Atomic Credits & Demo Isolation
      console.log('13r. Testing Slice 1.1 Core Bridge lockdown, RBAC closure, Host CRUD, atomic credits & Demo isolation...');

      // (a) Real vs. Demo isolation in GET /planner/weddings + GET /planner/demo
      const listRealRes = await fetch(`${baseUrl}/planner/weddings`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(listRealRes.status, 200);
      const listRealJson = (await listRealRes.json()) as any;
      assert.ok(
        Array.isArray(listRealJson.weddings) && listRealJson.weddings.every((w: any) => !w.isDemo),
        'GET /planner/weddings must return strictly real weddings by default'
      );
      assert.ok(
        listRealJson.demoWedding && listRealJson.demoWedding.isDemo === true,
        'GET /planner/weddings must expose isolated demoWedding separately for super_admin'
      );

      const getDemoRes = await fetch(`${baseUrl}/planner/demo`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(getDemoRes.status, 200);
      const getDemoJson = (await getDemoRes.json()) as any;
      assert.equal(getDemoJson?.wedding?.isDemo, true);

      // (b) Close view -> edit bypass on hostRoutes.ts + POST /templates SUPER_ADMIN guard + unassigned admin preview block
      const demoteRes = await fetch(`${baseUrl}/planner/team/admins/${invitedAdmin.userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          weddingPermissions: [{ weddingId: String(realWedding._id), access: 'view' }],
        }),
      });
      assert.equal(demoteRes.status, 200);

      const viewHostMutateRes = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/hospitality`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
          body: JSON.stringify({ officialAlbumLabel: 'Sneaky View Edit' }),
        }
      );
      assert.equal(viewHostMutateRes.status, 403, 'View-only admin must be blocked from mutating hostRoutes');
      const viewHostMutateJson = (await viewHostMutateRes.json()) as any;
      assert.equal(viewHostMutateJson.code, 'WEDDING_EDIT_ACCESS_REQUIRED');

      const adminTplCreateRes = await fetch(`${baseUrl}/planner/templates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ name: 'rogue_tpl', body: 'Hello {{1}}' }),
      });
      assert.equal(adminTplCreateRes.status, 403, 'Non-super-admin must be blocked from POST /planner/templates');
      const adminTplJson = (await adminTplCreateRes.json()) as any;
      assert.equal(adminTplJson.code, 'SUPER_ADMIN_REQUIRED');

      const unassignedDemoPreviewRes = await fetch(
        `${baseUrl}/${encodeURIComponent(demoWedding!.subdomainSlug)}/public-invite`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      assert.equal(
        unassignedDemoPreviewRes.status,
        404,
        'Scoped admin not assigned to Demo wedding must NOT be allowed to preview it'
      );

      // (c) Bounded Host Permissions (hostPermissions) & Host CRUD (GET/DELETE /weddings/:id/hosts)
      const inviteExtraHostRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/hosts/invite`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ name: 'Mahesh Uncle Host', phone: '+919820011999' }),
        }
      );
      assert.equal(inviteExtraHostRes.status, 201);
      const invitedHostDoc = ((await inviteExtraHostRes.json()) as any).host;

      const listHostsRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/hosts`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(listHostsRes.status, 200);
      const listHostsJson = (await listHostsRes.json()) as any;
      assert.ok(
        Array.isArray(listHostsJson.hosts) &&
          listHostsJson.hosts.some((h: any) => String(h._id) === String(invitedHostDoc._id))
      );
      assert.equal(listHostsJson.hostPermissions?.canOverrideCeremonies, false);

      const hostJwtToken = (await import('../middleware/weddingAuth')).signWeddingUserJwt({
        userId: String(invitedHostDoc._id),
        agencyId: String(realWedding.agencyId),
        role: 'host',
        allowedWeddingIds: [String(realWedding._id)],
        name: invitedHostDoc.name,
      });

      // Default hostPermissions.canOverrideCeremonies === false -> 403 HOST_PERMISSION_DISABLED
      const blockedHostOverrideRes = await fetch(
        `${baseUrl}/host/weddings/${String(realWedding._id)}/ceremonies/override`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostJwtToken}` },
          body: JSON.stringify({
            ceremonyId: String(ceremonies[0]._id),
            action: 'delay',
            delayMinutes: 10,
          }),
        }
      );
      assert.equal(blockedHostOverrideRes.status, 403);
      const blockedHostOverrideJson = (await blockedHostOverrideRes.json()) as any;
      assert.equal(blockedHostOverrideJson.code, 'HOST_PERMISSION_DISABLED');

      // Delete host via DELETE /planner/weddings/:id/hosts/:hostId
      const delHostRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/hosts/${String(invitedHostDoc._id)}`,
        { method: 'DELETE', headers: { Cookie: plannerCookie } }
      );
      assert.equal(delHostRes.status, 200);
      const afterDelHostsRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/hosts`,
        { headers: { Cookie: plannerCookie } }
      );
      const afterDelHostsJson = (await afterDelHostsRes.json()) as any;
      assert.ok(
        !afterDelHostsJson.hosts.some((h: any) => String(h._id) === String(invitedHostDoc._id)),
        'Deleted host must no longer appear in wedding hosts list'
      );

      // (d) Core Bridge Security: P0 privilege escalation fix, WABA removal non-resurrection,
      // subscription lapse preservation + 402 guard, and phone-only planner sync
      const { default: CoreTenant } = await import('../../core/tenant/Tenant');
      const { default: CoreUser } = await import('../../core/auth/User');
      const { default: CoreMembership } = await import('../../core/auth/Membership');
      const { signAccessToken } = await import('../../core/auth/authService');
      const {
        resolveWeddingUserFromCoreToken,
        syncAgencyToCoreTenant,
        syncCoreTenantChannelsToWeddingAgency,
        syncWeddingUserToCoreMembership,
      } = await import('../services/coreBridgeService');

      const ssoCoreTenant = await CoreTenant.create({
        name: 'Slice11 Core Bridge Studio',
        slug: 'slice11-core-bridge-studio',
        vertical: 'wedding',
        planTier: 'enterprise',
        subscriptionStatus: 'active',
        billingStatus: 'active',
        active: true,
        channels: [
          {
            channelId: 'ch_main_s11',
            label: 'Main S11 Line',
            wabaId: 'waba_s11_1',
            phoneNumberId: 'pid_s11_1',
            displayPhoneNumber: '+919900112233',
            accessToken: 'tok_s11_1',
            webhookVerifyToken: 'verify_s11',
            isDefault: true,
            status: 'CONNECTED',
          } as any,
        ],
      });
      const coreMgrUser = await CoreUser.create({
        name: 'Core Manager Person',
        email: 'core.mgr.s11@tharo.test',
        passwordHash: 'hash_s11_mgr',
        tenantId: ssoCoreTenant._id,
        role: 'AGENT',
        isActive: true,
      });
      await CoreMembership.create({
        userId: coreMgrUser._id,
        tenantId: ssoCoreTenant._id,
        role: 'manager',
        status: 'active',
      });
      const coreHostUser = await CoreUser.create({
        name: 'Core Event Host Person',
        email: 'core.host.s11@tharo.test',
        passwordHash: 'hash_s11_host',
        tenantId: ssoCoreTenant._id,
        role: 'AGENT',
        isActive: true,
      });
      await CoreMembership.create({
        userId: coreHostUser._id,
        tenantId: ssoCoreTenant._id,
        role: 'event_host',
        status: 'active',
      });

      const mgrAccessJwt = signAccessToken({
        userId: String(coreMgrUser._id),
        tenantId: String(ssoCoreTenant._id),
        role: 'AGENT',
        email: coreMgrUser.email,
      });
      const resolvedMgr = await resolveWeddingUserFromCoreToken(
        { headers: { authorization: `Bearer ${mgrAccessJwt}` }, cookies: {} } as any,
        { allowHost: false }
      );
      assert.ok(resolvedMgr, 'Core manager should resolve to Wedding planner');
      assert.equal(resolvedMgr!.agencyRole, 'admin', 'P0 check: Core manager must NEVER become Wedding super_admin');

      const hostAccessJwt = signAccessToken({
        userId: String(coreHostUser._id),
        tenantId: String(ssoCoreTenant._id),
        role: 'AGENT',
        email: coreHostUser.email,
      });
      const resolvedHostOnPlanner = await resolveWeddingUserFromCoreToken(
        { headers: { authorization: `Bearer ${hostAccessJwt}` }, cookies: {} } as any,
        { allowHost: false }
      );
      assert.equal(resolvedHostOnPlanner, null, 'P0 check: Core event_host must be denied planner access');
      const leakedHostPlanner = await getWeddingUserModel()
        .findOne({ email: 'core.host.s11@tharo.test', role: 'planner' })
        .lean();
      assert.equal(leakedHostPlanner, null, 'P0 check: event_host must NEVER be provisioned as Wedding planner/super_admin');

      // Verify syncCoreTenantChannelsToWeddingAgency does NOT save when unchanged
      const linkedAgency1 = await getWeddingAgencyModel().findOne({ coreTenantId: ssoCoreTenant._id });
      assert.ok(linkedAgency1);
      const updatedBefore = linkedAgency1!.updatedAt?.getTime();
      await new Promise((r) => setTimeout(r, 25));
      const syncedAgain = await syncCoreTenantChannelsToWeddingAgency(ssoCoreTenant, linkedAgency1);
      assert.equal(
        syncedAgain?.updatedAt?.getTime(),
        updatedBefore,
        'Unchanged tenant channels must NOT trigger redundant agency.save() per request'
      );

      // Verify deleted WABA pool number is NOT resurrected on Core Tenant
      const addPoolRes = await fetch(`${baseUrl}/planner/waba-pool`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          label: 'Temp S11 Pool Line',
          wabaId: 'waba_pool_s11',
          phoneNumberId: 'pid_pool_s11_del',
          displayPhoneNumber: '+919988776655',
          accessToken: 'pool_tok_s11',
        }),
      });
      assert.equal(addPoolRes.status, 201);
      const addPoolJson = (await addPoolRes.json()) as any;
      const addedEntry = (addPoolJson.wabaPool || []).find(
        (p: any) => p.phoneNumberId === 'pid_pool_s11_del'
      );
      assert.ok(addedEntry, 'Pool entry must be added');
      const delPoolRes = await fetch(`${baseUrl}/planner/waba-pool/${addedEntry.entryId}`, {
        method: 'DELETE',
        headers: { Cookie: plannerCookie },
      });
      assert.equal(delPoolRes.status, 200);
      const mainAgencyFresh = await getWeddingAgencyModel().findById(agencyId).lean();
      if (mainAgencyFresh?.coreTenantId) {
        const coreTenantFresh = await CoreTenant.findById(mainAgencyFresh.coreTenantId).lean();
        assert.ok(
          !(coreTenantFresh?.channels || []).some((c) => c.phoneNumberId === 'pid_pool_s11_del'),
          'Deleted WABA pool phoneNumberId must NOT be resurrected in Core Tenant.channels'
        );
      }

      // Verify phone-only Indian planner syncs cleanly to Core User + Membership
      const phoneOnlyPlanner = await getWeddingUserModel().create({
        agencyId: realWedding.agencyId,
        role: 'planner',
        agencyRole: 'admin',
        name: 'Ramesh Phone Planner',
        phoneE164: '+919811223344',
        allowedWeddingIds: [realWedding._id],
        weddingPermissions: [{ weddingId: realWedding._id, access: 'view' }],
        isActive: true,
      });
      await syncWeddingUserToCoreMembership(phoneOnlyPlanner);
      const syncedPhoneCoreUser = await CoreUser.findOne({ primaryMobile: '+919811223344' }).lean();
      assert.ok(syncedPhoneCoreUser, 'Phone-only planner without email must sync to Core User');

      // Verify lapsed Core subscription is NOT overwritten by syncAgencyToCoreTenant AND triggers 402 on mutating planner route
      const agencyDocForLapse = await getWeddingAgencyModel().findById(agencyId);
      const syncedCoreTenant = await syncAgencyToCoreTenant(agencyDocForLapse!);
      assert.ok(syncedCoreTenant);
      await CoreTenant.updateOne(
        { _id: syncedCoreTenant!._id },
        { $set: { subscriptionStatus: 'past_due', billingStatus: 'past_due' } }
      );
      const afterSyncTenant = await syncAgencyToCoreTenant(agencyDocForLapse!);
      assert.equal(
        afterSyncTenant?.subscriptionStatus,
        'past_due',
        'syncAgencyToCoreTenant must NEVER overwrite a lapsed Core subscription back to active'
      );
      const lapsedMutateRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ venueCity: 'Jodhpur' }),
        }
      );
      assert.equal(lapsedMutateRes.status, 402, 'Lapsed Core subscription must return 402 on mutating planner routes');
      const lapsedMutateJson = (await lapsedMutateRes.json()) as any;
      assert.equal(lapsedMutateJson.code, 'SUBSCRIPTION_LAPSED');

      // Restore Core subscription to active for remaining assertions
      await CoreTenant.updateOne(
        { _id: syncedCoreTenant!._id },
        { $set: { subscriptionStatus: 'active', billingStatus: 'active' } }
      );

      // (e) Atomic credit deduction prevents concurrent double-spend with 1 credit remaining
      await getWeddingAgencyModel().updateOne(
        { _id: agencyId },
        {
          $set: {
            'entitlements.planType': 'single_event',
            'entitlements.eventCreditsRemaining': 1,
            'entitlements.maxActiveWeddings': 0,
          },
        }
      );
      const [c1, c2] = await Promise.all([
        fetch(`${baseUrl}/planner/weddings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            partner1: 'AtomicOne',
            partner2: 'BrideOne',
            venueCity: 'Jaipur',
            startDate: '2027-03-10',
            endDate: '2027-03-12',
          }),
        }),
        fetch(`${baseUrl}/planner/weddings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            partner1: 'AtomicTwo',
            partner2: 'BrideTwo',
            venueCity: 'Jaipur',
            startDate: '2027-03-15',
            endDate: '2027-03-17',
          }),
        }),
      ]);
      const atomicStatuses = [c1.status, c2.status].sort();
      assert.deepEqual(
        atomicStatuses,
        [201, 402],
        `Concurrent double-click with 1 credit must allow strictly ONE 201 and block the second with 402 (got ${atomicStatuses.join(',')})`
      );
      const agencyAfterAtomic = await getWeddingAgencyModel().findById(agencyId).lean();
      assert.equal(agencyAfterAtomic?.entitlements?.eventCreditsRemaining, 0);

      console.log('✓ 13r. Slice 1.1 Core Bridge Security, RBAC Closure, Bounded Host Permissions, Host CRUD, Atomic Credits & Demo Isolation verified');

      // 13s. Slice 1.2: RSVP Reminder Storm Fix, Ceremony Delete Job Cancel, False venue_swap Guard,
      // SSE Last-Event-ID Replay, /me/events/stream, GET /planner/notifications & Multi-Wedding Inbound Collision
      console.log('13s. Testing Slice 1.2 reminder storm filter, ceremony-delete cleanup, SSE replay, /me stream & notifications...');

      // (a) Chat timeline & overview must NEVER show queued/cancelled automated reminders as sent chat bubbles
      const { getWeddingChatTimeline, getMultiWeddingChatsOverview } = await import('../services/messagingOrchestrator');
      const stormHh = (await Household.findOne({ weddingId: realWedding._id }).lean())!;
      const queuedStormJob = await getMessageJobModel().create({
        agencyId,
        weddingId: realWedding._id,
        householdId: stormHh._id,
        recipientPhoneE164: stormHh.primaryPhoneE164,
        recipientName: stormHh.householdName,
        idempotencyKey: `storm_test_queued:${Date.now()}`,
        triggerType: 'auto',
        autoStage: 'prep_t2h',
        ceremonyId: ceremonies[0]._id,
        templateCategory: 'utility_template',
        resolvedBody: 'STORM_QUEUED_SHOULD_NOT_RENDER_IN_CHAT',
        templateVariables: [],
        scheduledFor: new Date(Date.now() + 3600 * 1000),
        priority: 2,
        status: 'queued',
        isDemoSimulated: false,
      });
      const cancelledStormJob = await getMessageJobModel().create({
        agencyId,
        weddingId: realWedding._id,
        householdId: stormHh._id,
        recipientPhoneE164: stormHh.primaryPhoneE164,
        recipientName: stormHh.householdName,
        idempotencyKey: `storm_test_cancelled:${Date.now()}`,
        triggerType: 'auto',
        autoStage: 'rsvp_nudge',
        templateCategory: 'utility_template',
        resolvedBody: 'STORM_CANCELLED_SHOULD_NOT_RENDER_IN_CHAT',
        templateVariables: [],
        scheduledFor: new Date(Date.now() + 3600 * 1000),
        priority: 4,
        status: 'cancelled',
        isDemoSimulated: false,
      });
      const timelineClean = await getWeddingChatTimeline({
        agencyId,
        weddingId: String(realWedding._id),
      });
      assert.ok(
        !timelineClean.outboundMessages.some(
          (m: any) =>
            m.resolvedBody === 'STORM_QUEUED_SHOULD_NOT_RENDER_IN_CHAT' ||
            m.resolvedBody === 'STORM_CANCELLED_SHOULD_NOT_RENDER_IN_CHAT'
        ),
        'Chat timeline must exclude queued/cancelled automated reminder jobs'
      );
      const overviewClean = await getMultiWeddingChatsOverview({
        agencyId,
        accessibleWeddings: [realWedding],
        weddingId: String(realWedding._id),
      });
      assert.ok(
        !overviewClean.threads.some(
          (t: any) =>
            t.lastMessageText === 'STORM_QUEUED_SHOULD_NOT_RENDER_IN_CHAT' ||
            t.lastMessageText === 'STORM_CANCELLED_SHOULD_NOT_RENDER_IN_CHAT'
        ),
        'Multi-wedding chat overview must exclude queued/cancelled automated reminder jobs'
      );
      await getMessageJobModel().deleteMany({ _id: { $in: [queuedStormJob._id, cancelledStormJob._id] } });

      // (b) False venue_swap blast guard on action='live' + DELETE ceremony cancels queued jobs
      const tempCer = await Ceremony.create({
        agencyId,
        weddingId: realWedding._id,
        title: 'Temp Slice12 Ceremony',
        phaseKey: 'haldi',
        sortOrder: 99,
        startTime: new Date(Date.now() + 3 * 3600 * 1000),
        endTime: new Date(Date.now() + 5 * 3600 * 1000),
        venueName: 'Garden Courtyard',
        dressCode: 'Yellow',
        themeTokens: realWedding.baseThemeTokens,
      });
      await applyPlannerCeremonyOverride({
        agencyId,
        weddingId: String(realWedding._id),
        ceremonyId: String(tempCer._id),
        action: 'live',
        notifyAttendingGuests: true,
        actorUserId: plannerAuth.user.userId,
        actorName: 'Planner Test',
      });
      const falseVenueSwapCount = await getMessageJobModel().countDocuments({
        weddingId: realWedding._id,
        ceremonyId: tempCer._id,
        autoStage: 'venue_swap',
      });
      assert.equal(falseVenueSwapCount, 0, 'action="live" must NEVER queue a false venue_swap blast');

      const queuedTempJob = await getMessageJobModel().create({
        agencyId,
        weddingId: realWedding._id,
        householdId: stormHh._id,
        recipientPhoneE164: stormHh.primaryPhoneE164,
        recipientName: stormHh.householdName,
        idempotencyKey: `temp_cer_del:${Date.now()}`,
        triggerType: 'auto',
        autoStage: 'prep_t2h',
        ceremonyId: tempCer._id,
        templateCategory: 'utility_template',
        resolvedBody: 'Should be cancelled on ceremony delete',
        templateVariables: [],
        scheduledFor: new Date(Date.now() + 2 * 3600 * 1000),
        priority: 2,
        status: 'queued',
        isDemoSimulated: false,
      });
      const delCerRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/${String(tempCer._id)}`,
        { method: 'DELETE', headers: { Cookie: plannerCookie } }
      );
      assert.equal(delCerRes.status, 200);
      const cancelledAfterDel = await getMessageJobModel().findById(queuedTempJob._id).lean();
      assert.equal(cancelledAfterDel?.status, 'cancelled');
      assert.equal(cancelledAfterDel?.lastError, 'CEREMONY_DELETED');

      // (c) GET /planner/notifications returns ActivityLog entries & blocks unassigned weddings
      const notifRes = await fetch(
        `${baseUrl}/planner/notifications?weddingId=${String(realWedding._id)}&limit=15`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(notifRes.status, 200);
      const notifJson = (await notifRes.json()) as any;
      assert.ok(Array.isArray(notifJson.notifications) && notifJson.notifications.length >= 1);

      const unauthNotifAdminRes = await fetch(
        `${baseUrl}/planner/notifications?weddingId=${String(demoWedding!._id)}`,
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );
      assert.equal(unauthNotifAdminRes.status, 403);

      // (d) SSE Last-Event-ID replay buffer + /guest/portal/:slug/me/events/stream
      const { emitWeddingDomainEvent, replayWeddingSseEvents } = await import('../adapters/events/WeddingEventBus');
      await emitWeddingDomainEvent({
        agencyId,
        weddingId: String(realWedding._id),
        eventName: 'rsvp.updated',
        audience: 'all',
        data: { marker: 'ev_1' },
      });
      const firstReplay = await replayWeddingSseEvents(`wed:${String(realWedding._id)}:guests_public`, '0-000000');
      assert.ok(firstReplay.length >= 1 && firstReplay[0].eventId);
      const firstEvId = firstReplay[firstReplay.length - 1].eventId!;
      await emitWeddingDomainEvent({
        agencyId,
        weddingId: String(realWedding._id),
        eventName: 'room.published',
        audience: 'all',
        data: { marker: 'ev_2' },
      });
      const secondReplay = await replayWeddingSseEvents(`wed:${String(realWedding._id)}:guests_public`, firstEvId);
      assert.ok(
        secondReplay.some((e) => e.eventName === 'room.published' && e.data?.marker === 'ev_2'),
        'replayWeddingSseEvents must replay events after Last-Event-ID'
      );

      // Unauthenticated /me/events/stream -> 401
      const unauthMeStream = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(realWedding.subdomainSlug)}/me/events/stream`
      );
      assert.equal(unauthMeStream.status, 401);

      // (e) Multi-wedding shared-WABA inbound collision without prior outbound still links & flags needsWeddingTag
      const collisionPhone = '+919820055111';
      await Household.create({
        agencyId,
        weddingId: realWedding._id,
        householdName: 'Collision Test Family W1',
        side: 'bride',
        primaryPhoneE164: collisionPhone,
        accessToken: `col_w1_${Date.now()}`,
        familyInviteCode: `CW1${Date.now().toString().slice(-4)}`,
        members: [{ fullName: 'Asha Collision', ageGroup: 'adult', rsvpStatus: 'pending' }],
      });
      await Household.create({
        agencyId,
        weddingId: w2._id,
        householdName: 'Collision Test Family W2',
        side: 'groom',
        primaryPhoneE164: collisionPhone,
        accessToken: `col_w2_${Date.now()}`,
        familyInviteCode: `CW2${Date.now().toString().slice(-4)}`,
        members: [{ fullName: 'Asha Collision', ageGroup: 'adult', rsvpStatus: 'pending' }],
      });
      const colWamid = `wamid.col_${Date.now()}`;
      await processWeddingInboundWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                field: 'messages',
                value: {
                  metadata: { phone_number_id: process.env.WEDDING_SHARED_PHONE_NUMBER_ID || 'wedding_shared_channel' },
                  contacts: [{ profile: { name: 'Asha' }, wa_id: '919820055111' }],
                  messages: [
                    {
                      id: colWamid,
                      from: '919820055111',
                      type: 'text',
                      text: { body: 'Confirming our arrival!' },
                      timestamp: String(Math.floor(Date.now() / 1000)),
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
      const colReply = await getInboundReplyModel().findOne({ wamid: colWamid }).lean();
      assert.ok(colReply, 'Collision inbound reply must be stored');
      assert.equal(colReply!.needsWeddingTag, true, 'Multi-wedding collision must flag needsWeddingTag=true');
      assert.ok(colReply!.weddingId, 'Multi-wedding collision without outbound must still link deterministically to a matching wedding');

      console.log('✓ 13s. Slice 1.2 Reminder Storm Filter, Ceremony-Delete Cleanup, False venue_swap Guard, SSE Replay, /me Stream, Notifications & Multi-Wedding Inbound verified');

      // 13t. Slice 1.3 Private R2 Media Security, Sharp/PDF Watermarking, Async ZIPs, Consent & DPDP Sweep
      console.log('13t. Testing Slice 1.3 Byte Caps, mediaKeys IDOR, Sharp/PDF ID Watermarking, Async ZIP Recovery, Consent & 24h Orphan Purge...');

      // (a) Category byte cap enforcement & PendingMediaUpload tracking -> attachment lifecycle
      const oversizedDocRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          category: 'id_doc',
          fileName: 'huge-passport.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 20 * 1024 * 1024,
        }),
      });
      assert.equal(oversizedDocRes.status, 413);
      const oversizedDocJson = (await oversizedDocRes.json()) as any;
      assert.equal(oversizedDocJson.code, 'FILE_TOO_LARGE');

      // Test small PNG ID upload via signed local-upload URL + size cap reject on /storage/local-upload
      const tinyPng = await sharp({
        create: { width: 96, height: 64, channels: 3, background: { r: 215, g: 224, b: 235 } },
      })
        .png()
        .toBuffer();

      const validIdSignRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          category: 'id_doc',
          fileName: 'aadhaar-masked.png',
          mimeType: 'image/png',
          fileSizeBytes: tinyPng.length,
        }),
      });
      assert.equal(validIdSignRes.status, 200);
      const validIdSign = (await validIdSignRes.json()) as any;
      const pendingDocBeforeAttach = await getPendingMediaUploadModel()
        .findOne({ storageKey: validIdSign.storageKey })
        .lean();
      assert.equal(pendingDocBeforeAttach?.status, 'pending');

      const signedUrlObj = new URL(validIdSign.uploadUrl, baseUrl);
      const localUploadEndpoint = `http://127.0.0.1:${addr.port}${signedUrlObj.pathname}${signedUrlObj.search}`;

      // Uploading a payload larger than signed maxBytes bound -> 413
      const tooLargeLocalPut = await fetch(localUploadEndpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: Buffer.alloc(Math.max(4096, tinyPng.length + 512), 1),
      });
      assert.equal(tooLargeLocalPut.status, 413);

      const goodLocalPut = await fetch(localUploadEndpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: new Uint8Array(tinyPng),
      });
      assert.equal(goodLocalPut.status, 200);

      const attachIdRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          memberId: String(recHousehold!.members[0]._id),
          idDocKey: validIdSign.storageKey,
          idDocumentType: 'aadhaar_masked',
          consentAccepted: true,
        }),
      });
      assert.equal(attachIdRes.status, 200);
      const pendingDocAfterAttach = await getPendingMediaUploadModel()
        .findOne({ storageKey: validIdSign.storageKey })
        .lean();
      assert.equal(pendingDocAfterAttach?.status, 'attached');

      // (b) Cross-wedding IDOR rejection on mediaKeys[] and game photoStorageKey
      const ownMediaSignRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          category: 'guest_cam',
          fileName: 'dance.png',
          mimeType: 'image/png',
          fileSizeBytes: tinyPng.length,
        }),
      });
      assert.equal(ownMediaSignRes.status, 200);
      const ownMediaSign = (await ownMediaSignRes.json()) as any;
      const ownMediaUrlObj = new URL(ownMediaSign.uploadUrl, baseUrl);
      await fetch(`http://127.0.0.1:${addr.port}${ownMediaUrlObj.pathname}${ownMediaUrlObj.search}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: new Uint8Array(tinyPng),
      });

      const idorMediaKeysRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          storageKey: ownMediaSign.storageKey,
          mediaKeys: [`wedding/${agencyId}/${String(w2._id)}/wedding-media/guest_cam/stolen.jpg`],
          mediaType: 'carousel',
          mimeType: 'image/png',
        }),
      });
      assert.equal(idorMediaKeysRes.status, 403, 'Alien wedding key inside mediaKeys[] must be rejected with 403');

      const testGame = await getWeddingGameModel().findOne({ weddingId: realWedding._id }).lean();
      if (testGame) {
        const idorGamePhotoRes = await fetch(
          `${baseUrl}/guest/portal/priyawedspravin/me/games/${String(testGame._id)}/submit`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: recCookie },
            body: JSON.stringify({
              answers: { q1: 'A' },
              photoStorageKey: `wedding/${agencyId}/${String(w2._id)}/private-sensitive/id_doc/leak.jpg`,
            }),
          }
        );
        assert.equal(idorGamePhotoRes.status, 403, 'Alien photoStorageKey in game submit must return 403');
      }

      // (c) Real server-rasterized sharp PNG & pdf-lib PDF watermarking on crew /id-view (no SVG!)
      const crewPassCreated = await createCrewPass({
        agencyId,
        weddingId: String(realWedding._id),
        role: 'hotel_desk',
        label: 'Taj Lobby Desk',
        pin: '4321',
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });
      await Wedding.updateOne({ _id: realWedding._id }, { $set: { allowCrewWatermarkedIdView: true } });

      const pngIdViewRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(crewPassCreated.pass.passToken)}/members/${String(recHousehold!.members[0]._id)}/id-view`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '4321' }),
        }
      );
      assert.equal(pngIdViewRes.status, 200);
      assert.equal(pngIdViewRes.headers.get('content-type'), 'image/png');
      const pngIdBytes = Buffer.from(await pngIdViewRes.arrayBuffer());
      assert.deepEqual(Array.from(pngIdBytes.subarray(0, 4)), [0x89, 0x50, 0x4e, 0x47], 'Must return real raster PNG binary, not SVG');
      assert.ok(!pngIdBytes.toString('utf8').includes('<svg'), 'Must never embed base64 SVG wrapper');

      // Now test PDF ID document -> server returns real pdf-lib stamped PDF binary
      const pdfDoc = await PDFDocument.create();
      pdfDoc.addPage([280, 180]);
      const samplePdfBytes = Buffer.from(await pdfDoc.save());
      const pdfSignRes = await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          category: 'id_doc',
          fileName: 'passport-copy.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: samplePdfBytes.length,
        }),
      });
      assert.equal(pdfSignRes.status, 200);
      const pdfSign = (await pdfSignRes.json()) as any;
      const pdfUrlObj = new URL(pdfSign.uploadUrl, baseUrl);
      await fetch(`http://127.0.0.1:${addr.port}${pdfUrlObj.pathname}${pdfUrlObj.search}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        body: new Uint8Array(samplePdfBytes),
      });
      await fetch(`${baseUrl}/guest/portal/priyawedspravin/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: recCookie },
        body: JSON.stringify({
          memberId: String(recHousehold!.members[0]._id),
          idDocKey: pdfSign.storageKey,
          idDocumentType: 'passport',
          consentAccepted: true,
        }),
      });

      const pdfIdViewRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(crewPassCreated.pass.passToken)}/members/${String(recHousehold!.members[0]._id)}/id-view`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '4321' }),
        }
      );
      assert.equal(pdfIdViewRes.status, 200);
      assert.equal(pdfIdViewRes.headers.get('content-type'), 'application/pdf');
      const stampedPdfBytes = Buffer.from(await pdfIdViewRes.arrayBuffer());
      assert.equal(stampedPdfBytes.subarray(0, 5).toString('ascii'), '%PDF-', 'PDF ID preview must return stamped PDF binary');

      // (d) Stale 'building' (>10 min) Ceremony ZIP recovery -> transitions cleanly back to ready
      await Ceremony.updateOne(
        { _id: receptionCeremony._id },
        {
          $set: {
            zipArchive: {
              status: 'building',
              startedAt: new Date(Date.now() - 15 * 60 * 1000),
            },
          },
        }
      );
      const retryZipRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/memories/zip/${String(receptionCeremony._id)}`,
        { method: 'POST', headers: { Cookie: plannerCookie } }
      );
      assert.ok(retryZipRes.status === 200 || retryZipRes.status === 202);
      let retryZipJson = (await retryZipRes.json()) as any;
      for (let attempt = 0; attempt < 25 && retryZipJson.status === 'building'; attempt++) {
        await new Promise((r) => setTimeout(r, 80));
        const r = await fetch(
          `${baseUrl}/planner/weddings/${String(realWedding._id)}/memories/zip/${String(receptionCeremony._id)}?statusOnly=1`,
          { headers: { Cookie: plannerCookie } }
        );
        retryZipJson = (await r.json()) as any;
      }
      assert.equal(retryZipJson.status, 'ready', 'Stale building ceremony ZIP must recover to ready');

      // (e) 24-hour Abandoned R2 Upload Sweep + Retention Cron Throttling
      const orphanKey = `wedding/${agencyId}/${String(realWedding._id)}/wedding-media/guest_cam/orphan-${Date.now()}.png`;
      await getStorageAdapter().uploadStream(orphanKey, Readable.from(tinyPng), 'image/png');
      const staleTime = new Date(Date.now() - 26 * 60 * 60 * 1000);
      await getPendingMediaUploadModel().collection.insertOne({
        agencyId: new mongoose.Types.ObjectId(agencyId),
        weddingId: realWedding._id,
        storageKey: orphanKey,
        category: 'guest_cam',
        mimeType: 'image/png',
        maxBytesCeiling: 50 * 1024 * 1024,
        status: 'pending',
        createdAt: staleTime,
        updatedAt: staleTime,
      });

      const firstSweep = await runWeddingRetentionSweep(new Date());
      assert.equal(firstSweep.throttled, false);
      assert.ok(firstSweep.abandonedUploadsPurged >= 1, 'Unattached >24h R2 upload must be purged');
      const orphanStreamAfter = await getStorageAdapter().getObjectStream(orphanKey);
      assert.equal(orphanStreamAfter, null, 'Orphan object must be removed from vault storage');

      const secondSweepThrottled = await runWeddingRetentionSweep(new Date());
      assert.equal(secondSweepThrottled.throttled, true, 'Repeated sweep inside 15m window must be throttled via Redis/memory lock');

      console.log('✓ 13t. Slice 1.3 Private R2 Media Security, Sharp/PDF Watermarking, Async ZIPs, Consent & 24h Orphan Purge verified');

      // ── Suite 13u: Slice 2.2 Global Country/Dietary Presets, Acting Lead Delegation & Seat Cap Guard ──
      console.log('13u. Testing Slice 2.2 Country/Dietary Presets, Acting Lead Delegation & Host Side...');
      const patchMetaRes = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          venueCountry: 'AE',
          venueTimezone: 'Asia/Dubai',
          customCommunityLabel: 'Marwari & Punjabi Fusion',
          dietaryPreset: 'jain',
        }),
      });
      assert.equal(patchMetaRes.status, 200);
      const patchedMetaJson = (await patchMetaRes.json()) as any;
      assert.equal(patchedMetaJson.wedding.venueCountry, 'AE');
      assert.equal(patchedMetaJson.wedding.venueTimezone, 'Asia/Dubai');
      assert.equal(patchedMetaJson.wedding.customCommunityLabel, 'Marwari & Punjabi Fusion');
      assert.equal(patchedMetaJson.wedding.dietaryPreset, 'jain');

      // Ensure test agency has admin seat headroom for Acting Lead delegation test
      const getAgencyModel13u = (await import('../models/Agency')).default;
      await getAgencyModel13u().updateOne(
        { _id: realWedding.agencyId },
        { $set: { 'entitlements.maxAdminSeats': 10 } }
      );

      // Invite a second Co-Planner and delegate Acting Lead control to them
      const secondCoPlannerRes = await fetch(`${baseUrl}/planner/team/admins`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          name: 'Kabir Acting Lead',
          phone: '+919820771122',
          weddingPermissions: [{ weddingId: String(realWedding._id), access: 'view' }],
        }),
      });
      assert.equal(secondCoPlannerRes.status, 201);
      const secondCoPlanner = ((await secondCoPlannerRes.json()) as any).admin;

      const delegateRes = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/delegate-lead`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ targetUserId: secondCoPlanner.userId }),
      });
      assert.equal(delegateRes.status, 200, 'Acting Lead delegation must succeed for Super Admin');
      const delegateJson = (await delegateRes.json()) as any;
      assert.equal(delegateJson.wedding.leadPartnerUserId, secondCoPlanner.userId);
      const delegatedPerm = (delegateJson.actingLead.weddingPermissions || []).find(
        (p: any) => String(p.weddingId) === String(realWedding._id)
      );
      assert.equal(delegatedPerm?.weddingRole, 'lead_planner', 'Delegated planner must hold lead_planner role');
      assert.equal(delegatedPerm?.access, 'edit', 'Delegated planner must hold edit access');

      // Invite a Bride-side Host and verify hostSide persists
      const brideHostRes = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/hosts/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          name: 'Sunita Sharma',
          phone: '+919820883344',
          hostSide: 'bride',
        }),
      });
      assert.equal(brideHostRes.status, 201);
      const hostsListRes = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/hosts`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(hostsListRes.status, 200);
      const hostsListJson = (await hostsListRes.json()) as any;
      const sunitaHost = (hostsListJson.hosts || []).find((h: any) => h.name === 'Sunita Sharma');
      assert.equal(sunitaHost?.hostSide, 'bride', 'Host side must persist cleanly');

      console.log('✓ 13u. Slice 2.2 Global Country/Timezone, Custom Community, Acting Lead Delegation & Host Side verified');

      // ── Suite 13v: Slice 2.3 Agency Contacts (.vcf/CSV), Shared-Phone Promote, WA Opt-Out, Maybe/Stay/Pickup RSVP, +1 Seat, Side Isolation & Ceremony Cascade ──
      console.log('13v. Testing Slice 2.3 Agency Contacts, Promote, WA Mute, Maybe/Stay RSVP, +1 Seat, Host Side Isolation & Ceremony Cascade...');
      const { stageAgencyContactsImport, commitAgencyContactsImport, promoteContactsToHouseholds } = await import(
        '../services/contactImportService'
      );
      const { evaluateCeremonyGates: evaluateCeremonyGates13v } = await import('../utils/ceremonyGates');
      const vcfSample = [
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Ramesh Chacha',
        'TEL;TYPE=CELL:+91 98201 77665',
        'CATEGORIES:Mama Side',
        'END:VCARD',
        'BEGIN:VCARD',
        'VERSION:3.0',
        'FN:Meena Chachi',
        'TEL;TYPE=CELL:+91 98201 77665',
        'CATEGORIES:Mama Side',
        'END:VCARD',
      ].join('\n');
      const stagedVcf = await stageAgencyContactsImport({
        agencyId: String(realWedding.agencyId),
        weddingId: String(realWedding._id),
        fileBuffer: Buffer.from(vcfSample, 'utf8'),
        fileName: 'Mama_iPhone.vcf',
      });
      assert.equal(stagedVcf.validRows, 2, 'vCard parser must parse both contacts');
      assert.equal(stagedVcf.sharedPhoneGroups, 1, 'Shared phone group must be detected');
      assert.equal(stagedVcf.uniqueHouseholdsEstimate, 1, 'Shared phone must estimate 1 household');

      const committedContacts = await commitAgencyContactsImport({
        agencyId: String(realWedding.agencyId),
        sourceFile: 'Mama_iPhone.vcf',
        sourceType: 'vcf',
        rows: stagedVcf.rows
          .filter((r) => r.valid && r.phoneE164)
          .map((r) => ({
            fullName: r.fullName,
            phoneE164: r.phoneE164!,
            defaultSide: 'bride' as const,
            defaultOrigin: 'outstation' as const,
            familyTag: r.familyTag,
          })),
      });
      assert.equal(committedContacts.created, 2);

      const listContactsRes = await fetch(`${baseUrl}/planner/contacts?sourceFile=Mama_iPhone.vcf`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(listContactsRes.status, 200);
      const listedContacts = ((await listContactsRes.json()) as any).contacts || [];
      assert.equal(listedContacts.length, 2);

      // Verify Demo Contacts auto-seed in Demo Mode and NEVER leak into Real Wedding contacts
      const demoContactsRes = await fetch(
        `${baseUrl}/planner/contacts?weddingId=${String(demoWedding._id)}`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(demoContactsRes.status, 200);
      const demoContactsJson = (await demoContactsRes.json()) as any;
      assert.equal(demoContactsJson.isDemoContext, true, 'Demo wedding must load Demo Contacts context');
      assert.ok((demoContactsJson.contacts || []).length >= 10, 'Demo wedding must have seeded sample contacts');
      assert.equal(
        (demoContactsJson.contacts || []).every((c: any) => c.isDemo === true),
        true,
        'Demo Contacts view must return only isolated demo contacts'
      );

      const realContactsCheckRes = await fetch(
        `${baseUrl}/planner/contacts?weddingId=${String(realWedding._id)}`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(realContactsCheckRes.status, 200);
      const realContactsCheckJson = (await realContactsCheckRes.json()) as any;
      assert.equal(
        (realContactsCheckJson.contacts || []).some((c: any) => c.isDemo === true),
        false,
        'Demo contacts must NEVER leak into a real wedding phonebook'
      );

      const promoted = await promoteContactsToHouseholds({
        agencyId: String(realWedding.agencyId),
        weddingId: String(realWedding._id),
        contactIds: listedContacts.map((c: any) => String(c._id)),
        inviteWave: 'wave_1_vip',
        groupSharedPhones: true,
      });
      assert.equal(promoted.createdHouseholds, 1, 'Shared-phone contacts must group into 1 Household');
      assert.equal(promoted.createdMembers, 2, 'Grouped Household must contain both members');

      const HouseholdMod13v = (await import('../models/Household')).default();
      const chachaHh = await HouseholdMod13v.findOne({
        weddingId: realWedding._id,
        primaryPhoneE164: '+919820177665',
      });
      assert.ok(chachaHh, 'Promoted household must exist');
      assert.equal(chachaHh!.inviteWave, 'wave_1_vip');

      // Test WhatsApp Opt-Out Gate-0 block + Maybe/Stay/Pickup/Departure/Conflict RSVP
      const gateMuted = evaluateCeremonyGates13v({
        household: { members: chachaHh!.members, rsvpStatus: 'confirmed', whatsappOptOut: true },
        ceremony: { _id: new mongoose.Types.ObjectId(), startTime: new Date(Date.now() + 3 * 3600 * 1000) },
        stage: 'prep_t2h',
      });
      assert.equal(gateMuted.eligible, false);
      assert.equal(gateMuted.reason, 'WHATSAPP_OPT_OUT');

      const depTime13v = new Date(Date.now() + 4 * 86400000);
      const updatedRsvp13v = await submitGuestRsvp({
        agencyId: String(realWedding.agencyId),
        weddingId: String(realWedding._id),
        householdId: String(chachaHh!._id),
        mode: 'attending',
        expectedVersion: chachaHh!.__v,
        needsRoom: 'yes',
        needsPickup: 'yes',
        sangeetPerformanceOptIn: true,
        sangeetPerformanceNote: 'Family Medley',
        memberUpdates: [
          {
            memberId: String(chachaHh!.members[0]._id),
            allInvitedAttending: true,
            travelLeg: {
              direction: 'departure',
              mode: 'flight',
              carrierCode: '6E-404',
              departureTime: depTime13v,
            },
          },
        ],
      });
      assert.equal(updatedRsvp13v.needsRoom, 'yes');
      assert.equal(updatedRsvp13v.needsPickup, 'yes');
      assert.equal(updatedRsvp13v.sangeetPerformanceOptIn, true);
      const depLeg = updatedRsvp13v.members[0].travelLegs.find((l) => l.direction === 'departure');
      assert.ok(depLeg?.departureTime, 'Departure leg must persist departureTime cleanly');

      // Stale expectedVersion must throw 409 RSVP_CONFLICT_RETRY
      let conflictHit = false;
      try {
        await submitGuestRsvp({
          agencyId: String(realWedding.agencyId),
          weddingId: String(realWedding._id),
          householdId: String(chachaHh!._id),
          mode: 'maybe',
          expectedVersion: 999,
        });
      } catch (e: any) {
        if (e?.status === 409 && e?.code === 'RSVP_CONFLICT_RETRY') conflictHit = true;
      }
      assert.equal(conflictHit, true, 'Stale RSVP version must return 409 RSVP_CONFLICT_RETRY');

      // Test extra_seat (+1) HostGuestRequest approval expands invitedSeatCap
      const HostGuestRequestMod = (await import('../models/HostGuestRequest')).default();
      const prevCap = updatedRsvp13v.invitedSeatCap;
      const plusOneReq = await HostGuestRequestMod.create({
        agencyId: realWedding.agencyId,
        weddingId: realWedding._id,
        requestType: 'extra_seat',
        targetHouseholdId: updatedRsvp13v._id,
        householdName: updatedRsvp13v.householdName,
        primaryPhoneE164: updatedRsvp13v.primaryPhoneE164,
        side: 'bride',
        estimatedSeats: 2,
        submittedByName: 'Sunita Sharma',
        status: 'pending_review',
      });
      const approvePlusOneRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/guest-requests/${String(plusOneReq._id)}/review`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ decision: 'approve' }),
        }
      );
      assert.equal(approvePlusOneRes.status, 200);
      const approvePlusOneJson = (await approvePlusOneRes.json()) as any;
      assert.equal(approvePlusOneJson.household.invitedSeatCap, prevCap + 2, 'Extra seat approval must increment cap');

      // Test hostSideIsolation toggle + Ceremony delete-impact & clear dressColorSwatches
      const isoPatch = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ hostSideIsolation: true }),
      });
      assert.equal(isoPatch.status, 200);
      const isoJson = (await isoPatch.json()) as any;
      assert.equal(isoJson.wedding.hostSideIsolation, true);

      const tempCeremonyRes13v = await fetch(`${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Temp Brunch 13v',
          phaseKey: 'haldi',
          venueName: 'Poolside Deck',
          startTime: new Date(Date.now() + 86400000).toISOString(),
          endTime: new Date(Date.now() + 90000000).toISOString(),
          dressColorSwatches: [{ label: 'Marigold', hex: '#f59e0b' }],
        }),
      });
      assert.equal(tempCeremonyRes13v.status, 201);
      const tempCer13v = ((await tempCeremonyRes13v.json()) as any).ceremony;
      const clearSwatchRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/${String(tempCer13v._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ phaseKey: 'sangeet', dressColorSwatches: [] }),
        }
      );
      assert.equal(clearSwatchRes.status, 200);
      const clearedCer = ((await clearSwatchRes.json()) as any).ceremony;
      assert.equal((clearedCer.dressColorSwatches || []).length, 0, 'Clearing dressColorSwatches must persist []');

      const impactRes13v = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/${String(tempCer13v._id)}/delete-impact`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(impactRes13v.status, 200);
      const delCerRes13v = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/ceremonies/${String(tempCer13v._id)}`,
        { method: 'DELETE', headers: { Cookie: plannerCookie } }
      );
      assert.equal(delCerRes13v.status, 200);

      console.log('✓ 13v. Slice 2.3 Agency Contacts (.vcf/CSV), Shared-Phone Promote, WA Mute, Maybe/Stay RSVP, +1 Seat, Side Isolation & Ceremony Cascade verified');

      // ── Suite 14v: Slice 2.4 Rooms Auto-Wiring (`needsRoom`), Bulk Range, Key Handover, Pickup Queues & Vehicle/Driver CRUD ──
      console.log('14v. Testing Slice 2.4 Rooms needsRoom Auto-Wiring, Bulk Range, Key Handover, Pickup Queues & Vehicle CRUD...');
      const WeddingMod14v = (await import('../models/Wedding')).default();
      const RoomMod14v = (await import('../models/Room')).default();
      const HouseholdMod14v = (await import('../models/Household')).default();
      const freshWid14v = new mongoose.Types.ObjectId();
      await WeddingMod14v.create({
        _id: freshWid14v,
        agencyId: realWedding.agencyId,
        title: 'Slice 2.4 Logistics Test Wedding',
        coupleNames: { partner1: 'Meera', partner2: 'Raghav' },
        subdomainSlug: `meera-raghav-14v-${Date.now().toString(36)}`,
        startDate: new Date(Date.now() + 10 * 86400000),
        endDate: new Date(Date.now() + 13 * 86400000),
        venueCity: 'Jaipur',
        venueSetting: 'palace_fort',
        status: 'active',
        isDemo: false,
        baseThemeTokens: realWedding.baseThemeTokens,
        toneCopy: realWedding.toneCopy,
      });

      const bulkRangeRes14v = await fetch(`${baseUrl}/planner/weddings/${String(freshWid14v)}/rooms/bulk-range`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          hotelName: 'Rambagh Palace',
          wing: 'Garden Wing',
          floor: '1st Floor',
          unitType: 'room',
          roomType: 'deluxe',
          startRoom: 501,
          endRoom: 505,
        }),
      });
      assert.equal(bulkRangeRes14v.status, 201, 'POST /rooms/bulk-range must create range');
      const bulkRangeJson14v = (await bulkRangeRes14v.json()) as any;
      assert.equal(bulkRangeJson14v.createdCount, 5);

      const mkHh14v = (overrides: Record<string, any>) =>
        HouseholdMod14v.create({
          agencyId: realWedding.agencyId,
          weddingId: freshWid14v,
          salutation: 'Dear',
          accessToken: `tok14v_${new mongoose.Types.ObjectId().toHexString()}`,
          rsvpStatus: 'confirmed',
          side: 'bride',
          ...overrides,
        });

      const hhNeedsRoom14v = await mkHh14v({
        householdName: 'Needs Room Family',
        primaryPhoneE164: '+919829014001',
        guestOrigin: 'outstation',
        needsRoom: 'yes',
        needsPickup: 'yes',
        members: [
          {
            fullName: 'Vikram Needs Room',
            salutation: 'Mr.',
            isPrimary: true,
            ageGroup: 'adult',
            invitedCeremonyIds: [],
            ceremonyRsvps: [],
            dietaryTags: ['Veg'],
            accessibilityTags: [],
            travelLegs: [
              {
                direction: 'arrival',
                mode: 'flight',
                carrierCode: '6E-711',
                arrivalTime: new Date(Date.now() + 10 * 86400000),
                terminalOrStation: 'JAI Terminal 2',
                pickupStatus: 'pending',
              },
            ],
          },
        ],
      });
      const hhLocal14v = await mkHh14v({
        householdName: 'Local Jaipur Family',
        primaryPhoneE164: '+919829014002',
        guestOrigin: 'local',
        needsRoom: 'not_needed',
        needsPickup: 'not_needed',
        members: [{ fullName: 'Anil Local', salutation: 'Mr.', isPrimary: true, ageGroup: 'adult', invitedCeremonyIds: [], ceremonyRsvps: [], dietaryTags: ['Veg'], accessibilityTags: [], travelLegs: [] }],
      });
      const hhOwnStay14v = await mkHh14v({
        householdName: 'Own Stay Family',
        primaryPhoneE164: '+919829014003',
        guestOrigin: 'outstation',
        needsRoom: 'own_stay',
        needsPickup: 'yes', // No travel leg -> must appear in flightDetailsPending!
        members: [{ fullName: 'Pooja OwnStay', salutation: 'Ms.', isPrimary: true, ageGroup: 'adult', invitedCeremonyIds: [], ceremonyRsvps: [], dietaryTags: ['Veg'], accessibilityTags: [], travelLegs: [] }],
      });
      const hhEarly14v = await mkHh14v({
        householdName: 'Early Arrival Family',
        primaryPhoneE164: '+919829014004',
        guestOrigin: 'nri',
        needsRoom: 'yes',
        earlyArrivalRequested: true,
        needsPickup: 'self_arranged',
        members: [{ fullName: 'Nitin Early', salutation: 'Mr.', isPrimary: true, ageGroup: 'adult', invitedCeremonyIds: [], ceremonyRsvps: [], dietaryTags: ['Veg'], accessibilityTags: [], travelLegs: [] }],
      });

      const autoSuggestRes14v = await fetch(`${baseUrl}/planner/weddings/${String(freshWid14v)}/rooms/auto-suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({}),
      });
      assert.equal(autoSuggestRes14v.status, 200);
      const autoSuggestJson14v = (await autoSuggestRes14v.json()) as any;
      assert.equal(autoSuggestJson14v.assignedCount, 1, 'Only needsRoom=yes non-early household must be auto-assigned');
      assert.equal(autoSuggestJson14v.skippedEarlyArrivalCount, 1, 'Early-arrival household must stay 100% manual');
      assert.equal(autoSuggestJson14v.skippedNotNeedingRoomCount, 2, 'Local and own_stay households must be excluded');
      assert.equal(String(autoSuggestJson14v.assignments[0].householdId), String(hhNeedsRoom14v._id));

      const assignedRoomId14v = String(autoSuggestJson14v.assignments[0].roomIds[0]);
      const assignedRoomDoc14v = await RoomMod14v.findById(assignedRoomId14v).lean();
      assert.ok(assignedRoomDoc14v);

      // Key handover + CAS version conflict check
      const keyHandoverRes14v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/rooms/${assignedRoomId14v}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            keyHandedOver: true,
            expectedVersion: assignedRoomDoc14v!.version,
          }),
        }
      );
      assert.equal(keyHandoverRes14v.status, 200);
      const keyRoomJson14v = (await keyHandoverRes14v.json()) as any;
      assert.equal(keyRoomJson14v.room.keyHandedOver, true);
      assert.equal(keyRoomJson14v.room.visibility, 'checked_in');

      const staleRoomRes14v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/rooms/${assignedRoomId14v}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ keyHandedOver: false, expectedVersion: 1 }),
        }
      );
      assert.equal(staleRoomRes14v.status, 409, 'Stale room version must return 409 conflict');

      // Verify Pickup Two-Bucket Queues (Ready to Cluster vs Flight Details Pending)
      const queuesRes14v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/pickups/queues?direction=arrival`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(queuesRes14v.status, 200);
      const queuesJson14v = (await queuesRes14v.json()) as any;
      assert.equal(queuesJson14v.readyToCluster.length, 1, 'Only needsPickup=yes with arrivalTime enters Ready to Cluster');
      assert.equal(queuesJson14v.readyToCluster[0].householdId, String(hhNeedsRoom14v._id));
      assert.equal(queuesJson14v.flightDetailsPending.length, 1, 'needsPickup=yes without timestamp enters Flight Pending');
      assert.equal(queuesJson14v.flightDetailsPending[0].householdId, String(hhOwnStay14v._id));
      assert.ok(hhLocal14v && hhEarly14v, 'Excluded local & self_arranged households stay out of queues');

      // Full Vehicle & Driver CRUD (`POST -> PATCH assign/remove -> DELETE`)
      const createVehRes14v = await fetch(`${baseUrl}/planner/weddings/${String(freshWid14v)}/pickup-batches`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          vehicleType: 'tempo_traveller',
          vehicleLabel: 'Tempo Traveller #1',
          vehiclePlate: 'RJ-14-PA-7788',
          capacity: 12,
          driverName: 'Mahesh Yadav',
          driverPhoneE164: '+919829099888',
          pickupGate: 'Jaipur Airport Gate 2',
          householdIds: [String(hhNeedsRoom14v._id)],
        }),
      });
      assert.equal(createVehRes14v.status, 201);
      const createdBatch14v = ((await createVehRes14v.json()) as any).batch;
      assert.equal(createdBatch14v.vehicleType, 'tempo_traveller');
      assert.equal(createdBatch14v.vehiclePlate, 'RJ-14-PA-7788');
      assert.equal(createdBatch14v.memberStops.length, 1);

      const patchVehRes14v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/pickup-batches/${String(createdBatch14v._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            driverName: 'Suresh Driver',
            addHouseholdIds: [String(hhOwnStay14v._id)],
            removeHouseholdIds: [String(hhNeedsRoom14v._id)],
          }),
        }
      );
      assert.equal(patchVehRes14v.status, 200);
      const patchedBatch14v = ((await patchVehRes14v.json()) as any).batch;
      assert.equal(patchedBatch14v.driverName, 'Suresh Driver');
      assert.equal(patchedBatch14v.memberStops.length, 1);
      assert.equal(String(patchedBatch14v.memberStops[0].householdId), String(hhOwnStay14v._id));

      const delVehRes14v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/pickup-batches/${String(createdBatch14v._id)}`,
        { method: 'DELETE', headers: { Cookie: plannerCookie } }
      );
      assert.equal(delVehRes14v.status, 200);

      console.log('✓ 14v. Slice 2.4 Rooms Auto-Wiring, Bulk Range, Key Handover CAS, Pickup Queues & Vehicle CRUD verified');

      // ─────────────────────────────────────────────────────────────────────────────
      // 15v. Slice 3.1: Public ICS Venue Strip, reactedByKeys Strip, Paginated Media/Blessings,
      //      Table QR Zero-OTP Signed Upload (`pending_review` + Pause 403), Guest +1 Request,
      //      Host Maybe Count & Catering Breakdown, and Atomic Game Responses
      // ─────────────────────────────────────────────────────────────────────────────
      console.log('15v. Testing Slice 3.1 ICS Privacy, Feed Strip/Pagination, Table QR, Guest +1, Host Catering & Atomic Games...');
      const WeddingMod15v = (await import('../models/Wedding')).default();
      const CeremonyMod15v = (await import('../models/Ceremony')).default();
      const MediaMod15v = (await import('../models/MediaPost')).default();
      const GameMod15v = (await import('../models/WeddingGame')).default();
      const HostReqMod15v = (await import('../models/HostGuestRequest')).default();

      const wed15v = await WeddingMod15v.findById(freshWid14v);
      assert.ok(wed15v, 'Wedding for 15v must exist');
      const slug15v = wed15v!.subdomainSlug;

      // Create a public ceremony with a real venue name and verify unauthenticated /calendar.ics strips venue
      const cer15v = await CeremonyMod15v.create({
        agencyId: wed15v!.agencyId,
        weddingId: wed15v!._id,
        title: 'Sangeet Gala 15v',
        slug: 'sangeet-gala-15v',
        sortOrder: 1,
        startTime: new Date(Date.now() + 9 * 86400000),
        endTime: new Date(Date.now() + 9 * 86400000 + 3 * 3600000),
        venueName: 'Secret Taj Rambagh Ballroom',
        themeTokens: wed15v!.baseThemeTokens,
        isPrivate: false,
      });

      const pubIcsRes15v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/calendar.ics`);
      assert.equal(pubIcsRes15v.status, 200);
      const pubIcsText15v = await pubIcsRes15v.text();
      assert.ok(!pubIcsText15v.includes('Secret Taj Rambagh Ballroom'), 'Public unauthenticated /calendar.ics MUST strip real venue names');
      assert.ok(pubIcsText15v.includes('Private Wedding Venue'), 'Public /calendar.ics must use placeholder venue text');

      // Authenticate via household token for ICS -> real venue IS shown
      const authIcsRes15v = await fetch(
        `${baseUrl}/${encodeURIComponent(slug15v)}/calendar.ics?token=${encodeURIComponent(hhNeedsRoom14v.accessToken)}`
      );
      assert.equal(authIcsRes15v.status, 200);
      const authIcsText15v = await authIcsRes15v.text();
      assert.ok(authIcsText15v.includes('Secret Taj Rambagh Ballroom'), 'Authenticated household /calendar.ics must include real venue');

      // Ensure Table QR token via Planner PATCH endpoint
      const qrToggleRes15v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/table-qr`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ enabled: true, rotateToken: true }),
        }
      );
      assert.equal(qrToggleRes15v.status, 200);
      const qrToggleJson15v = (await qrToggleRes15v.json()) as any;
      assert.ok(qrToggleJson15v.tableQrToken && qrToggleJson15v.tableQrToken.length >= 16);
      const tableQrTok15v = String(qrToggleJson15v.tableQrToken);

      // Invalid token must fail 403
      const badQrStatus15v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/table-qr/status?t=badtoken`);
      assert.equal(badQrStatus15v.status, 403);

      // Valid token succeeds + returns ceremony list
      const okQrStatus15v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/table-qr/status?t=${encodeURIComponent(tableQrTok15v)}`);
      assert.equal(okQrStatus15v.status, 200);
      const okQrStatusJson15v = (await okQrStatus15v.json()) as any;
      assert.equal(okQrStatusJson15v.enabled, true);

      // Signed zero-OTP upload URL + commit -> enters pending_review
      const qrUrlRes15v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/table-qr/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tableQrTok15v,
          mimeType: 'image/jpeg',
          fileName: 'table5-selfie.jpg',
          fileSizeBytes: 245000,
        }),
      });
      assert.equal(qrUrlRes15v.status, 200);
      const qrUrlJson15v = (await qrUrlRes15v.json()) as any;
      assert.ok(qrUrlJson15v.storageKey);

      const qrCommitRes15v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/table-qr/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: tableQrTok15v,
          guestName: 'Chacha Ji Table 5',
          caption: 'Best sangeet night!',
          ceremonyId: String(cer15v._id),
          storageKey: qrUrlJson15v.storageKey,
          mimeType: 'image/jpeg',
          fileSizeBytes: 245000,
        }),
      });
      assert.equal(qrCommitRes15v.status, 201);
      const qrCommitJson15v = (await qrCommitRes15v.json()) as any;
      assert.equal(qrCommitJson15v.post.moderationStatus, 'pending_review', 'Table QR upload must default to pending_review');

      // Pause Table QR -> subsequent upload-url must return 403 TABLE_QR_PAUSED
      const qrPauseRes15v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/table-qr`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ enabled: false }),
        }
      );
      assert.equal(qrPauseRes15v.status, 200);
      const qrPausedAttempt15v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/table-qr/upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: tableQrTok15v, mimeType: 'image/jpeg', fileName: 'blocked.jpg' }),
      });
      assert.equal(qrPausedAttempt15v.status, 403);

      // Verify reactedByKeys stripped from paginated media feed
      await MediaMod15v.create({
        agencyId: wed15v!.agencyId,
        weddingId: wed15v!._id,
        ceremonyId: cer15v._id,
        authorType: 'guest',
        authorName: 'Test Poster 15v',
        kind: 'guest_cam',
        storageKey: qrUrlJson15v.storageKey,
        mimeType: 'image/jpeg',
        sizeBytes: 1024,
        moderationStatus: 'published',
        reactedByKeys: [`${String(hhNeedsRoom14v._id)}:heart`, 'secret-other-hh:heart'],
        reactionsCount: 2,
      });

      const { getPaginatedGuestMediaFeed, submitGameResponse } = await import('../services/mediaAndArchiveService');
      const pagedFeed15v = await getPaginatedGuestMediaFeed({
        weddingId: String(freshWid14v),
        householdInvitedCeremonyIds: [String(cer15v._id)],
        postWeddingGalleryOpenToAll: true,
        weddingStatus: 'live',
        viewerHouseholdKey: String(hhNeedsRoom14v._id),
        page: 1,
        limit: 10,
      });
      assert.equal(pagedFeed15v.items.length, 1);
      assert.equal(pagedFeed15v.items[0].viewerHasLiked, true);
      assert.equal((pagedFeed15v.items[0] as any).reactedByKeys, undefined, 'reactedByKeys MUST be stripped from guest media feed');

      // Verify atomic concurrent game submissions don't clobber each other
      const game15v = await GameMod15v.create({
        agencyId: wed15v!.agencyId,
        weddingId: wed15v!._id,
        type: 'trivia',
        title: 'Couple Quiz 15v',
        isEnabled: true,
        isPausedByHost: false,
        lockedDuringSolemnRitual: false,
        questions: [{ questionId: 'q1', prompt: 'Where did they meet?', options: ['Jaipur', 'Mumbai'], correctOptionIndex: 0 }],
        responses: [],
      });
      await Promise.all([
        submitGameResponse({
          weddingId: String(freshWid14v),
          gameId: String(game15v._id),
          householdId: String(hhNeedsRoom14v._id),
          memberName: 'Vikram 15v',
          answers: { q1: 0 },
        }),
        submitGameResponse({
          weddingId: String(freshWid14v),
          gameId: String(game15v._id),
          householdId: String(hhOwnStay14v._id),
          memberName: 'Pooja 15v',
          answers: { q1: 1 },
        }),
      ]);
      const gameAfter15v = await GameMod15v.findById(game15v._id).lean();
      assert.equal((gameAfter15v?.responses || []).length, 2, 'Concurrent atomic game responses must preserve both submissions');

      // Verify Host Dashboard exposes maybeCount, pendingMediaCount, cateringBreakdown & strips reactedByKeys
      await getHouseholdModel().updateOne(
        { _id: hhOwnStay14v._id },
        { $set: { rsvpStatus: 'maybe' } }
      );
      const hostDashRes15v = await fetch(
        `${baseUrl}/host/weddings/${String(freshWid14v)}/dashboard`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(hostDashRes15v.status, 200);
      const hostDashJson15v = (await hostDashRes15v.json()) as any;
      assert.equal(hostDashJson15v.maybeCount, 1, 'Host dashboard must report maybeCount');
      assert.equal(hostDashJson15v.pendingMediaCount, 1, 'Host dashboard must report pending Table QR review count');
      assert.ok(hostDashJson15v.cateringBreakdown && typeof hostDashJson15v.cateringBreakdown.vegCount === 'number');
      assert.ok(
        (hostDashJson15v.guestCamPhotos || []).every((p: any) => p.reactedByKeys === undefined),
        'Host dashboard guestCamPhotos must also strip reactedByKeys'
      );

      // Verify Guest Request +1 creates extra_seat HostGuestRequest
      const guestSessionToken15v = (await import('../utils/cryptoUtils')).generateUrlToken(24);
      const { hashWeddingSecret: hashSecret15v } = await import('../utils/cryptoUtils');
      const GuestSessionMod15v = (await import('../models/GuestSession')).default();
      await GuestSessionMod15v.create({
        agencyId: wed15v!.agencyId,
        weddingId: wed15v!._id,
        householdId: hhNeedsRoom14v._id,
        role: 'GUEST',
        deviceSessionId: 'dev-15v-session',
        verifiedVia: 'phone',
        verifiedIdentifier: hhNeedsRoom14v.primaryPhoneE164,
        tokenHash: hashSecret15v(guestSessionToken15v, 'guest_session_v1'),
        expiresAt: new Date(Date.now() + 86400000),
      });
      const guestCookie15v = `wed_sid_${String(freshWid14v)}=${guestSessionToken15v}`;
      const plusOneRes15v = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/extra-seat-request`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: guestCookie15v },
          body: JSON.stringify({ guestName: 'Aarav Cousin', requestedExtraSeats: 1, note: 'Visiting from Pune' }),
        }
      );
      assert.equal(plusOneRes15v.status, 201);
      const savedPlusOne15v = await HostReqMod15v.findOne({
        weddingId: wed15v!._id,
        targetHouseholdId: hhNeedsRoom14v._id,
        requestType: 'extra_seat',
      }).lean();
      assert.ok(savedPlusOne15v && savedPlusOne15v.memberNames.includes('Aarav Cousin'));

      console.log('✓ 15v. Slice 3.1 ICS Privacy, Feed Strip/Pagination, Table QR, Guest +1, Host Catering & Atomic Games verified');

      // ── 16v. Slice 3.2 Luxury Theme Studio: R2 Artwork Upload, WCAG Contrast Guard & Public Invite Mode ──
      const badArtworkMimeRes = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/theme-artwork/upload-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ slot: 'backdrop', fileName: 'script.svg', mimeType: 'image/svg+xml' }),
        }
      );
      assert.equal(badArtworkMimeRes.status, 400, 'SVG/unsupported artwork mime must be rejected');

      const backdropUploadRes16v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/theme-artwork/upload-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            slot: 'backdrop',
            fileName: 'palace-card.webp',
            mimeType: 'image/webp',
            fileSizeBytes: 185000,
          }),
        }
      );
      assert.equal(backdropUploadRes16v.status, 200);
      const backdropUploadJson16v = (await backdropUploadRes16v.json()) as any;
      assert.ok(
        String(backdropUploadJson16v.storageKey || '').startsWith(
          `wedding/${String(wed15v!.agencyId)}/${String(freshWid14v)}/`
        )
      );

      const crestUploadRes16v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/theme-artwork/upload-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            slot: 'crest',
            fileName: 'monogram.png',
            mimeType: 'image/png',
            fileSizeBytes: 42000,
          }),
        }
      );
      assert.equal(crestUploadRes16v.status, 200);
      const crestUploadJson16v = (await crestUploadRes16v.json()) as any;

      // Reject unreadable low-contrast custom palette (< 4.5:1 WCAG AA)
      const lowContrastRes16v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/theme-design`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            customPaletteOverrides: {
              background: '#FDFBF7',
              ink: '#E2D8CE',
            },
          }),
        }
      );
      assert.equal(lowContrastRes16v.status, 400, 'Low-contrast ink on background must be rejected with 400');
      const lowContrastJson16v = (await lowContrastRes16v.json()) as any;
      assert.equal(lowContrastJson16v.code, 'CONTRAST_TOO_LOW');

      // Reject cross-wedding artwork key injection
      const badScopeArtRes16v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/theme-design`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            backdropWebpKey: 'wedding/other-agency/other-wedding/wedding-media/custom_invite/hijack.webp',
          }),
        }
      );
      assert.equal(badScopeArtRes16v.status, 403, 'Cross-wedding artwork key must be blocked with 403');

      // Save valid WCAG AA palette + Full Custom Designer mode + scoped R2 artwork keys
      const saveThemeRes16v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/theme-design`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            inviteCardMode: 'full_custom_designer',
            backdropWebpKey: backdropUploadJson16v.storageKey,
            crestWebpKey: crestUploadJson16v.storageKey,
            customPaletteOverrides: {
              background: '#FAF5EC',
              surface: '#FFFDF8',
              primary: '#7D1935',
              accent: '#B98C3D',
              ink: '#1E1412',
              mutedInk: '#64524D',
            },
          }),
        }
      );
      assert.equal(saveThemeRes16v.status, 200);
      const saveThemeJson16v = (await saveThemeRes16v.json()) as any;
      assert.equal(saveThemeJson16v.wedding.inviteCardMode, 'full_custom_designer');
      assert.ok(saveThemeJson16v.wedding.backdropWebpUrl, 'PATCH /theme-design must return signed backdropWebpUrl');
      assert.ok(saveThemeJson16v.wedding.crestWebpUrl, 'PATCH /theme-design must return signed crestWebpUrl');

      // Public invite must hydrate inviteCardMode, signed artwork URLs, and customPaletteOverrides
      const pubInviteRes16v = await fetch(`${baseUrl}/${encodeURIComponent(slug15v)}/public-invite`);
      assert.equal(pubInviteRes16v.status, 200);
      const pubInviteJson16v = (await pubInviteRes16v.json()) as any;
      assert.equal(pubInviteJson16v.inviteCardMode, 'full_custom_designer');
      assert.ok(pubInviteJson16v.backdropWebpUrl, 'public-invite must return signed backdropWebpUrl');
      assert.ok(pubInviteJson16v.crestWebpUrl, 'public-invite must return signed crestWebpUrl');
      assert.equal(pubInviteJson16v.customPaletteOverrides?.primary, '#7D1935');

      console.log('✓ 16v. Slice 3.2 Luxury Theme Studio (R2 Artwork, WCAG AA Guard, inviteCardMode & Public Invite) verified');

      // 17v. Slice 4.1: Paper-Style IMAGE Templates, Per-Household Timeline Filter, TemplateName Chat Send & Unlinked Phone Link/Create
      const badTplMimeRes17v = await fetch(`${baseUrl}/planner/templates/header-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ fileName: 'bad.exe', mimeType: 'application/octet-stream' }),
      });
      assert.equal(badTplMimeRes17v.status, 400, 'Non-image template header upload must be rejected');

      const tplUploadRes17v = await fetch(`${baseUrl}/planner/templates/header-upload-url`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ fileName: 'sangeet-card.webp', mimeType: 'image/webp', fileSizeBytes: 51200 }),
      });
      assert.equal(tplUploadRes17v.status, 200);
      const tplUploadJson17v = (await tplUploadRes17v.json()) as any;
      assert.ok(tplUploadJson17v.storageKey && tplUploadJson17v.uploadUrl);

      const createPaperTplRes17v = await fetch(`${baseUrl}/planner/templates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Sangeet Paper Invite',
          category: 'MARKETING',
          language: 'en',
          headerType: 'IMAGE',
          headerMediaKey: tplUploadJson17v.storageKey,
          attachPortalLink: true,
          submitToMeta: true,
          body: 'Namaste {{salutation}} {{household_name}}! Join us for Sangeet: {{portal_link}}',
        }),
      });
      assert.equal(createPaperTplRes17v.status, 201);
      const createdPaperTpl17v = ((await createPaperTplRes17v.json()) as any).template;
      assert.equal(createdPaperTpl17v.headerType, 'IMAGE');
      assert.equal(createdPaperTpl17v.status, 'PENDING_META', 'Submitted custom template must be PENDING_META, never fake APPROVED');
      assert.equal(createdPaperTpl17v.attachPortalLink, true);
      assert.ok(createdPaperTpl17v.headerMediaUrl, 'IMAGE template must return signed headerMediaUrl');

      // Per-household scoped chat timeline + templateName passthrough
      const tplChatSendRes17v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/chats/send`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            householdId: String(hhNeedsRoom14v._id),
            text: 'Sending your Sangeet invite template!',
            templateName: 'tharo_wedding_invite_v1',
          }),
        }
      );
      assert.equal(tplChatSendRes17v.status, 200);
      const tplChatSendJson17v = (await tplChatSendRes17v.json()) as any;
      assert.equal(tplChatSendJson17v.job?.templateName, 'tharo_wedding_invite_v1', 'POST /chats/send must preserve explicit templateName');

      const scopedTimelineRes17v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/chats/timeline?householdId=${String(hhNeedsRoom14v._id)}`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(scopedTimelineRes17v.status, 200);
      const scopedTimelineJson17v = (await scopedTimelineRes17v.json()) as any;
      assert.ok(
        Array.isArray(scopedTimelineJson17v.outboundMessages) &&
          scopedTimelineJson17v.outboundMessages.length >= 1 &&
          scopedTimelineJson17v.outboundMessages.every(
            (j: any) => String(j.householdId) === String(hhNeedsRoom14v._id)
          ),
        'GET /chats/timeline?householdId= must return strictly scoped household outboundMessages'
      );

      // 1-click Create New Household from unlisted WhatsApp phone + retroactive reply attachment
      const unlistedPhone17v = '+919829099117';
      await getInboundReplyModel().create({
        agencyId,
        weddingId: freshWid14v,
        householdId: null,
        fromPhoneE164: unlistedPhone17v,
        senderProfileName: 'Ritu Bua Alternate',
        wamid: `wamid_unlisted_17v_${Date.now()}`,
        channelPhoneNumberId: 'phone_17v',
        replyType: 'text',
        textBody: 'Hi! Coming for Sangeet from my alternate number',
        whatsappOpenLink: 'https://wa.me/919829099117',
        isUnlinkedNumber: true,
        needsWeddingTag: false,
        reviewStatus: 'unreviewed',
      });

      const createFromChatRes17v = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/replies/link-household`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            mode: 'create',
            fromPhoneE164: unlistedPhone17v,
            householdName: 'Ritu Bua Family',
            memberName: 'Ritu Bua',
            side: 'groom',
            guestOrigin: 'outstation',
          }),
        }
      );
      assert.equal(createFromChatRes17v.status, 201);
      const createFromChatJson17v = (await createFromChatRes17v.json()) as any;
      assert.ok(createFromChatJson17v.household?._id);
      const linkedReplies17v = await getInboundReplyModel()
        .find({ agencyId, fromPhoneE164: unlistedPhone17v })
        .lean();
      assert.ok(
        linkedReplies17v.every(
          (r: any) =>
            String(r.householdId) === String(createFromChatJson17v.household._id) &&
            r.isUnlinkedNumber === false
        ),
        'Creating household from unlisted chat must retroactively link inbound replies'
      );

      console.log('✓ 17v. Slice 4.1 Paper Templates (R2 IMAGE + PENDING_META), Scoped Chat Timeline, templateName & Unlinked Create/Link verified');

      // ── 17.5v. Slice 4.1.5: Households-First Hub, Multi-Recipient WA (Max 8), Contact Sync Safety, Multi-Ticket PDFs & allowPlusOneRequests ──
      const { resolveHouseholdWhatsAppRecipients } = await import('../services/messagingOrchestrator');
      const { syncHouseholdRecipientsToContacts } = await import('../services/householdImportExportService');
      const getWeddingContactModel175 = (await import('../models/WeddingContact')).default;

      // (a) allowPlusOneRequests toggle persists on invite-config and gates Guest Request +1
      const disablePlusOneRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/invite-config`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ rsvpConfig: { allowPlusOneRequests: false } }),
        }
      );
      assert.equal(disablePlusOneRes175.status, 200);
      const guestMeDisabled175 = (await (
        await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me`, {
          headers: { Cookie: guestCookie15v },
        })
      ).json()) as any;
      assert.equal(
        guestMeDisabled175.wedding?.rsvpConfig?.allowPlusOneRequests,
        false,
        'allowPlusOneRequests=false must hydrate through effective rsvpConfig on GET /me'
      );
      const blockedPlusOneRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/extra-seat-request`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: guestCookie15v },
          body: JSON.stringify({ guestName: 'Should Block Plus One', requestedExtraSeats: 1 }),
        }
      );
      assert.equal(blockedPlusOneRes175.status, 403);
      const blockedPlusOneJson175 = (await blockedPlusOneRes175.json()) as any;
      assert.equal(blockedPlusOneJson175.code, 'PLUS_ONE_REQUESTS_DISABLED');

      // Re-enable allowPlusOneRequests for clean default parity
      const reEnablePlusOneRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/invite-config`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ rsvpConfig: { allowPlusOneRequests: true } }),
        }
      );
      assert.equal(reEnablePlusOneRes175.status, 200);

      // (b) Hard-capped family blocks direct Guest /me/members add at seat cap, while Sahparivar allows open family growth
      await getHouseholdModel().updateOne(
        { _id: hhNeedsRoom14v._id },
        {
          $set: {
            inviteScope: 'couple',
            invitedSeatCap: 1,
          },
        }
      );
      const cappedAddMemberRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: guestCookie15v },
          body: JSON.stringify({ fullName: 'Blocked Extra Cousin', relationLabel: 'Cousin' }),
        }
      );
      assert.equal(cappedAddMemberRes175.status, 403);
      const cappedAddJson175 = (await cappedAddMemberRes175.json()) as any;
      assert.equal(cappedAddJson175.code, 'SEAT_LIMIT_REACHED');

      const sahparivarCreateRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/households`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            householdName: 'Sharma Joint Family 175v',
            side: 'bride',
            inviteScope: 'sahparivar',
            guestOrigin: 'outstation',
            customTags: ['vip_175v', 'airport_lane'],
            notifyAllMemberPhones: true,
            members: [
              {
                fullName: 'Arvind Sharma',
                salutation: 'Shri',
                phoneE164: '+919820710001',
                whatsappRecipient: true,
                relationLabel: 'Head',
                age: 58,
              },
              {
                fullName: 'Sunita Sharma',
                salutation: 'Smt',
                phoneE164: '+919820710002',
                whatsappRecipient: true,
                relationLabel: 'Spouse',
                age: 54,
              },
            ],
          }),
        }
      );
      assert.equal(sahparivarCreateRes175.status, 201);
      const sahparivarHh175 = ((await sahparivarCreateRes175.json()) as any).household;
      assert.ok(sahparivarHh175._id);
      const sahparivarSessTok175 = (await import('../utils/cryptoUtils')).generateUrlToken(24);
      const { hashWeddingSecret: hashSecret175 } = await import('../utils/cryptoUtils');
      await (await import('../models/GuestSession')).default().create({
        agencyId: wed15v!.agencyId,
        weddingId: wed15v!._id,
        householdId: sahparivarHh175._id,
        role: 'GUEST',
        deviceSessionId: 'dev-175v-sahparivar',
        verifiedVia: 'phone',
        verifiedIdentifier: '+919820710001',
        tokenHash: hashSecret175(sahparivarSessTok175, 'guest_session_v1'),
        expiresAt: new Date(Date.now() + 86400000),
      });
      const sahparivarCookie175 = `wed_sid_${String(freshWid14v)}=${sahparivarSessTok175}`;
      const sahparivarAddRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: sahparivarCookie175 },
          body: JSON.stringify({
            fullName: 'Kavya Sharma',
            salutation: 'Ji',
            relationLabel: 'Daughter',
            age: 22,
          }),
        }
      );
      assert.equal(sahparivarAddRes175.status, 201, 'Sahparivar household must allow open member additions');
      const sahparivarAddJson175 = (await sahparivarAddRes175.json()) as any;
      const addedKavya175 = sahparivarAddJson175.member;
      assert.ok(addedKavya175?._id);

      // Update & delete newly added member on Sahparivar pass
      const sahparivarPatchRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/members/${String(addedKavya175._id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: sahparivarCookie175 },
          body: JSON.stringify({ age: 23, relationLabel: 'Elder Daughter' }),
        }
      );
      assert.equal(sahparivarPatchRes175.status, 200);
      const sahparivarDelRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/members/${String(addedKavya175._id)}`,
        {
          method: 'DELETE',
          headers: { Cookie: sahparivarCookie175 },
        }
      );
      assert.equal(sahparivarDelRes175.status, 200);

      // (c) Sample CSV & XLSX download + blank-family solo guest CSV import + invalid date & maybeCeremonyIds preservation
      const csvSampleRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/households/import/sample?format=csv`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(csvSampleRes175.status, 200);
      const csvSampleText175 = await csvSampleRes175.text();
      assert.ok(
        csvSampleText175.includes('Family / Head Name') && csvSampleText175.includes('Sub-Tags'),
        'Sample CSV must include updated Slice 4.1.5 columns'
      );

      const xlsxSampleRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/households/import/sample?format=xlsx`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(xlsxSampleRes175.status, 200);
      const xlsxSampleBuf175 = Buffer.from(await xlsxSampleRes175.arrayBuffer());
      assert.ok(xlsxSampleBuf175.length > 500, 'Sample XLSX must be a valid workbook binary');

      const csvBlankFamily175 = [
        'Family / Head Name,Guest Name,Salutation,Phone,Email,Relation,Age,Age Group,City,Guest Origin,Side,Invite Scope,Sub-Tags,Notify WhatsApp',
        ',Rohan Solo 175v,Mr,9820710099,,Solo,29,adult,Mumbai,local,friend,individual,solo_175v,yes',
        'Mehta Pair 175v,Dev Mehta 175v,Mr,9820710100,,Head,34,adult,Pune,outstation,groom,couple,mehta_175v,yes',
        'Mehta Pair 175v,Riya Mehta 175v,Mrs,,,Spouse,31,adult,Pune,outstation,groom,couple,mehta_175v,no',
      ].join('\n');
      const staged175 = await stageHouseholdSpreadsheetImport({
        agencyId: String(wed15v!.agencyId),
        weddingId: String(freshWid14v),
        fileBuffer: Buffer.from(csvBlankFamily175, 'utf8'),
        fileName: 'slice415-import.csv',
      });
      assert.equal(staged175.validRows, 3);
      const commit175 = await commitStagedHouseholds({
        agencyId: String(wed15v!.agencyId),
        weddingId: String(freshWid14v),
        rows: staged175.rows,
      });
      assert.equal(commit175.createdHouseholds, 2, 'Blank Family row must create solo household + Mehta Pair grouped household');
      assert.equal(commit175.createdMembers, 3);

      const soloHh175 = await getHouseholdModel()
        .findOne({ weddingId: freshWid14v, householdName: 'Rohan Solo 175v' })
        .lean();
      assert.ok(soloHh175 && soloHh175.isIndividualGuest === true && soloHh175.inviteScope === 'individual');

      // Ensure Riya Mehta without phoneE164 NEVER creates a blank phone WeddingContact
      const blankContacts175 = await getWeddingContactModel175()
        .find({ agencyId: wed15v!.agencyId, $or: [{ phoneE164: '' }, { phoneE164: null }] })
        .lean();
      assert.equal(blankContacts175.length, 0, 'syncHouseholdRecipientsToContacts must never create blank-phone contacts');

      // Ensure cross-wedding familyTag is never overwritten by contact sync
      const otherWeddingId175 = new mongoose.Types.ObjectId();
      await getWeddingContactModel175().create({
        agencyId: wed15v!.agencyId,
        fullName: 'Cross Wedding Contact',
        phoneE164: '+919820710555',
        last10Digits: '9820710555',
        sourceType: 'manual',
        sourceWeddingId: otherWeddingId175,
        familyTag: 'Other Wedding VIP Tag',
        customTags: ['existing_tag'],
      });
      await syncHouseholdRecipientsToContacts(
        {
          _id: wed15v!._id,
          agencyId: wed15v!.agencyId,
          title: wed15v!.title,
          isDemo: wed15v!.isDemo,
          venueCountry: wed15v!.venueCountry,
        },
        {
          _id: new mongoose.Types.ObjectId(),
          householdName: 'Current Wedding Family',
          primaryPhoneE164: '+919820710555',
          customTags: ['new_sub_tag'],
          members: [
            {
              fullName: 'Cross Wedding Contact',
              salutation: 'Ji',
              phoneE164: '+919820710555',
              isPrimary: true,
            },
          ],
        }
      );
      const protectedContact175 = await getWeddingContactModel175()
        .findOne({ agencyId: wed15v!.agencyId, phoneE164: '+919820710555' })
        .lean();
      assert.equal(
        protectedContact175?.familyTag,
        'Other Wedding VIP Tag',
        'Contact sync must never overwrite familyTag belonging to another wedding'
      );
      assert.ok(
        protectedContact175?.customTags?.includes('new_sub_tag') &&
          protectedContact175?.customTags?.includes('existing_tag'),
        'Contact sync should merge customTags safely without clobbering existing tags'
      );

      // Verify submitGuestRsvp persists maybeCeremonyIds & survives invalid arrival date string
      const soloMember175 = soloHh175!.members[0];
      const rsvpMaybe175 = await submitGuestRsvp({
        agencyId: String(wed15v!.agencyId),
        weddingId: String(freshWid14v),
        householdId: String(soloHh175!._id),
        mode: 'attending',
        source: 'portal',
        memberUpdates: [
          {
            memberId: String(soloMember175._id),
            attendingCeremonyIds: [],
            maybeCeremonyIds: [String(cer15v._id)],
            travelLegs: [
              {
                direction: 'arrival',
                mode: 'flight',
                carrierCode: 'AI-470',
                arrivalTime: 'NOT-A-VALID-DATE' as any,
              },
            ],
          },
        ],
      });
      const maybeRsvpEntry175 = rsvpMaybe175.members[0].ceremonyRsvps.find(
        (r: any) => String(r.ceremonyId) === String(cer15v._id)
      );
      assert.equal(maybeRsvpEntry175?.status, 'maybe', 'submitGuestRsvp must persist maybeCeremonyIds');

      // (d) resolveHouseholdWhatsAppRecipients caps at 8 unique phones & Broadcast Group preview counts billablePhoneCount
      const tenMemberPhones175 = Array.from({ length: 10 }, (_, idx) => ({
        _id: new mongoose.Types.ObjectId(),
        fullName: `Family Phone ${idx + 1}`,
        salutation: 'Ji',
        phoneE164: `+9198207200${String(idx).padStart(2, '0')}`,
        whatsappRecipient: true,
        isPrimary: idx === 0,
      }));
      const recipients175 = resolveHouseholdWhatsAppRecipients({
        salutation: 'Ji',
        householdName: 'Large Joint Family',
        primaryPhoneE164: '+919820720000',
        notifyAllMemberPhones: true,
        members: tenMemberPhones175 as any,
      });
      assert.equal(recipients175.length, 8, 'Multi-recipient WA resolver must cap strictly at 8 phones per household');

      const previewGroupRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/messages/custom/preview`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            adHocFilter: { customTags: ['vip_175v'] },
            messageTemplate: 'Namaste {{household_name}}!',
          }),
        }
      );
      assert.equal(previewGroupRes175.status, 200);
      const previewGroupJson175 = (await previewGroupRes175.json()) as any;
      assert.equal(previewGroupJson175.householdCount, 1);
      assert.equal(
        previewGroupJson175.billablePhoneCount,
        2,
        'Group preview must report exact multi-recipient billablePhoneCount (2 phones for Sharma family)'
      );

      // (e) Multi-ticket PDF attachment via Guest upload-url + retention sweep purge
      const ticketPdfDoc175 = await PDFDocument.create();
      ticketPdfDoc175.addPage([200, 120]);
      const ticketPdfBytes175 = Buffer.from(await ticketPdfDoc175.save());
      const ticketSignRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/upload-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: sahparivarCookie175 },
          body: JSON.stringify({
            category: 'travel_ticket',
            fileName: 'sharma-family-indigo.pdf',
            mimeType: 'application/pdf',
            fileSizeBytes: ticketPdfBytes175.length,
          }),
        }
      );
      assert.equal(ticketSignRes175.status, 200);
      const ticketSignJson175 = (await ticketSignRes175.json()) as any;
      await getStorageAdapter().uploadStream(
        ticketSignJson175.storageKey,
        Readable.from(ticketPdfBytes175),
        'application/pdf'
      );

      const attachTicketRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/tickets`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: sahparivarCookie175 },
          body: JSON.stringify({
            storageKey: ticketSignJson175.storageKey,
            fileName: 'sharma-family-indigo.pdf',
            mimeType: 'application/pdf',
            direction: 'roundtrip',
            appliesToMemberIds: sahparivarHh175.members.map((m: any) => String(m._id)),
          }),
        }
      );
      assert.equal(attachTicketRes175.status, 201);
      const attachTicketJson175 = (await attachTicketRes175.json()) as any;
      assert.equal(attachTicketJson175.ticketAttachments?.length, 1);
      assert.equal(attachTicketJson175.ticketAttachments[0].appliesToMemberIds.length, 2);

      // Planner watermarked ID Proof preview & inline member CRUD
      const plannerAddMemberRes175 = await fetch(
        `${baseUrl}/planner/weddings/${String(freshWid14v)}/households/${String(sahparivarHh175._id)}/members`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            fullName: 'Ramesh Mama 175v',
            salutation: 'Shri',
            phoneE164: '+919820710003',
            whatsappRecipient: true,
            relationLabel: 'Uncle',
          }),
        }
      );
      assert.equal(plannerAddMemberRes175.status, 201);
      const plannerUpdatedHh175 = ((await plannerAddMemberRes175.json()) as any).household;
      const rameshMember175 = plannerUpdatedHh175.members.find((m: any) => m.fullName === 'Ramesh Mama 175v');
      assert.ok(rameshMember175?._id);

      const ticketUrlRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/tickets/${String(attachTicketJson175.ticketAttachments[0]._id)}`,
        { headers: { Cookie: sahparivarCookie175 } }
      );
      assert.equal(ticketUrlRes175.status, 200);
      const ticketUrlJson175 = (await ticketUrlRes175.json()) as any;
      assert.ok(ticketUrlJson175.url, 'Guest ticket GET must return signed url');

      const delTicketRes175 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(slug15v)}/me/tickets/${String(attachTicketJson175.ticketAttachments[0]._id)}`,
        { method: 'DELETE', headers: { Cookie: sahparivarCookie175 } }
      );
      assert.equal(delTicketRes175.status, 200);
      const ticketAfterDel175 = await getStorageAdapter().getObjectStream(ticketSignJson175.storageKey);
      assert.equal(ticketAfterDel175, null, 'Deleting ticket attachment must remove R2 object');

      console.log('✓ 17.5v. Slice 4.1.5 Households-First, Max-8 Multi-Recipient WA, Contact Sync Safety, Multi-Ticket PDF & allowPlusOneRequests verified');

      // ─────────────────────────────────────────────────────────────────────────────
      // 17.6v. Phase 1 AppSec, RBAC, Quotas, Webhooks, ICS, Chats & Draft Isolation Regression Suite
      // ─────────────────────────────────────────────────────────────────────────────
      console.log('17.6v. Running Phase 1 Security, RBAC, Quotas & Infra Lockdown Regression Suite...');
      const fsMod = await import('node:fs');
      const pathMod = await import('node:path');
      const { assertValidWeddingStorageKey } = await import('../adapters/storage/PrivateR2WeddingAdapter');
      const { buildWeddingPusherChannels, isSafeOutboundWebhookUrl } = await import('../adapters/events/WeddingEventBus');
      const { assertWithinGuestQuota } = await import('../services/entitlementService');
      const { promoteContactsToHouseholds: promoteContacts176 } = await import('../services/contactImportService');
      const { sendWeddingChatReaction } = await import('../services/messagingOrchestrator');
      const { signHmacSha256 } = await import('../utils/cryptoUtils');
      const { signWeddingUserJwt } = await import('../middleware/weddingAuth');

      // B-04: Cross-Agency R2 storageKey enforcement even without weddingId + POST /planner/templates guard
      assert.throws(
        () => assertValidWeddingStorageKey('wedding/other_agency_999/123/wedding-media/custom_invite/x.webp', { agencyId }),
        (err: any) => err?.status === 403
      );
      const badTplKeyRes = await fetch(`${baseUrl}/planner/templates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          name: 'cross_agency_tpl_hack',
          title: 'Bad Tpl',
          category: 'UTILITY',
          headerType: 'IMAGE',
          headerMediaKey: 'wedding/other_agency_999/custom_invite/x.webp',
          body: 'Namaste {{1}}',
        }),
      });
      assert.equal(badTplKeyRes.status, 403, 'POST /planner/templates must reject cross-agency headerMediaKey');

      // B-06: Private Pusher channel naming & server auth gate
      const pusherChs = buildWeddingPusherChannels({
        weddingId: String(freshWid14v),
        audience: 'household',
        householdId: String(sahparivarHh175._id),
      });
      assert.ok(pusherChs.every((ch) => ch.startsWith('private-')), 'All Pusher channels must carry private- prefix');
      const unauthPusherRes = await fetch(`${baseUrl}/pusher/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          socket_id: '1234.5678',
          channel_name: `private-wedding-${String(freshWid14v)}-planner`,
        }),
      });
      assert.equal(unauthPusherRes.status, 403, 'Unauthenticated Pusher private channel subscription must fail 403');

      // B-07: Static check that Table QR print HTML escapes dynamic wedding fields
      const retentionComponentPath = pathMod.resolve(
        process.cwd(),
        '../web/src/components/weds/planner/WeddingRetentionArchiveView.tsx'
      );
      const retentionComponentSrc = fsMod.readFileSync(retentionComponentPath, 'utf8');
      assert.ok(
        retentionComponentSrc.includes('escapePrintHtml') && retentionComponentSrc.includes('sanitizePrintColor'),
        'WeddingRetentionArchiveView must escape HTML & CSS colors inside Table QR print preview'
      );

      // B-17 & B-32: Guest quota checks existing DB guests + new additions & atomic entitlements
      const quotaAgency = await getWeddingAgencyModel().create({
        name: 'Quota Lockdown Agency',
        slug: `quota-lock-${Date.now()}`,
        entitlements: {
          planType: 'single_event',
          eventCreditsRemaining: 2,
          maxActiveWeddings: 1,
          maxGuestsPerWedding: 3,
          enabledModules: ['bts', 'games', 'crew_pwa'],
          whatsappCreditBalance: 0,
          updatedAt: new Date(),
        },
        isActive: true,
      });
      const quotaWed = await Wedding.create({
        agencyId: quotaAgency._id,
        title: 'Quota Lock Wedding',
        coupleNames: { partner1: 'Mira', partner2: 'Dev' },
        subdomainSlug: `quota-wed-${Date.now()}`,
        venueCity: 'Jaipur',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 3 * 86400000),
        status: 'active',
        isDemo: false,
        baseThemeTokens: wed15v!.baseThemeTokens,
        toneCopy: { default: {} },
      });
      await Household.create({
        agencyId: quotaAgency._id,
        weddingId: quotaWed._id,
        householdName: 'Existing Pair Family',
        accessToken: `qpair-${Date.now()}`,
        primaryPhoneE164: '+919820790001',
        members: [
          { fullName: 'M1', salutation: 'Shri', isPrimary: true },
          { fullName: 'M2', salutation: 'Smt', isPrimary: false },
        ],
      });
      await assert.rejects(
        () => assertWithinGuestQuota(String(quotaAgency._id), String(quotaWed._id), 2),
        (err: any) => err?.code === 'GUEST_QUOTA_EXCEEDED'
      );
      const qContact1 = await (await import('../models/WeddingContact')).default().create({
        agencyId: quotaAgency._id,
        fullName: 'Promote C1',
        phoneE164: '+919820790011',
        last10Digits: '9820790011',
        sourceType: 'manual',
      });
      const qContact2 = await (await import('../models/WeddingContact')).default().create({
        agencyId: quotaAgency._id,
        fullName: 'Promote C2',
        phoneE164: '+919820790012',
        last10Digits: '9820790012',
        sourceType: 'manual',
      });
      await assert.rejects(
        () =>
          promoteContacts176({
            agencyId: String(quotaAgency._id),
            weddingId: String(quotaWed._id),
            contactIds: [String(qContact1._id), String(qContact2._id)],
          }),
        (err: any) => err?.code === 'GUEST_QUOTA_EXCEEDED'
      );

      // Atomic concurrent applyInternalEntitlementUpdate + NaN rejection + body agencyId shadow protection
      const [concEntA, concEntB] = await Promise.all([
        applyInternalEntitlementUpdate({
          agencyId: String(quotaAgency._id),
          idempotencyKey: 'conc_race_176v',
          addEventCredits: 4,
        }),
        applyInternalEntitlementUpdate({
          agencyId: String(quotaAgency._id),
          idempotencyKey: 'conc_race_176v',
          addEventCredits: 4,
        }),
      ]);
      const concDedupFlags = [concEntA.deduped, concEntB.deduped].sort();
      assert.deepEqual(concDedupFlags, [false, true], 'Concurrent entitlement updates with same key must deduplicate atomically');
      const reloadedQuotaAg = await getWeddingAgencyModel().findById(quotaAgency._id).lean();
      assert.equal(reloadedQuotaAg!.entitlements.eventCreditsRemaining, 6, 'Credits must increment strictly once (2 + 4 = 6)');

      await assert.rejects(
        () =>
          applyInternalEntitlementUpdate({
            agencyId: String(quotaAgency._id),
            idempotencyKey: 'bad_nan_176v',
            addEventCredits: Number.NaN,
          }),
        (err: any) => err?.status === 400
      );

      const shadowBody = JSON.stringify({
        agencyId: String(agencyId),
        addEventCredits: 2,
      });
      const internalBaseUrl = `http://127.0.0.1:${addr.port}/api/internal/v1/wedding`;
      const internalRes = await fetch(
        `${internalBaseUrl}/agencies/${String(quotaAgency._id)}/entitlements`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'no_shadow_176v',
            'X-Tharo-Signature': signHmacSha256(shadowBody, 'tharo_wedding_internal_hmac_dev_secret'),
          },
          body: shadowBody,
        }
      );
      assert.equal(internalRes.status, 200);
      const afterShadowQuota = await getWeddingAgencyModel().findById(quotaAgency._id).lean();
      assert.equal(
        afterShadowQuota!.entitlements.eventCreditsRemaining,
        8,
        'URL :agencyId must apply credits to quotaAgency and ignore req.body.agencyId'
      );

      // B-31: WeddingUser least-privilege default ('admin') + Outbound Webhook SSRF guard
      const defaultRoleUser = await getWeddingUserModel().create({
        agencyId: quotaAgency._id,
        role: 'planner',
        name: 'Default Admin Check',
        email: `defadmin.${Date.now()}@test.local`,
      });
      assert.equal(defaultRoleUser.agencyRole, 'admin', 'WeddingUser without agencyRole must default to least-privilege admin');
      assert.equal(await isSafeOutboundWebhookUrl('https://127.0.0.1/hook'), false);
      assert.equal(await isSafeOutboundWebhookUrl('https://169.254.169.254/latest/meta-data/'), false);
      assert.equal(await isSafeOutboundWebhookUrl('http://8.8.8.8/hook'), false);
      assert.equal(await isSafeOutboundWebhookUrl('https://8.8.8.8/hook'), true);

      // B-02, B-05 & B-19 & Draft isolation on an isolated wedding
      const isoWed = await Wedding.create({
        agencyId,
        title: 'Side Isolation Gala',
        coupleNames: { partner1: 'Ananya', partner2: 'Kabir' },
        subdomainSlug: `iso-gala-${Date.now()}`,
        venueCity: 'Udaipur',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 4 * 86400000),
        status: 'active',
        isDemo: false,
        hostSideIsolation: true,
        hostPermissions: {
          canOverrideCeremonies: false,
          canSendBroadcasts: false,
          canApproveThemes: false,
          canModerateMoments: true,
          canManageGuestRequests: true,
        },
        baseThemeTokens: wed15v!.baseThemeTokens,
        toneCopy: { default: {} },
      });
      const isoCerPublic = await Ceremony.create({
        agencyId,
        weddingId: isoWed._id,
        title: 'Iso Public Sangeet',
        phaseKey: 'sangeet',
        sortOrder: 1,
        startTime: new Date(Date.now() + 2 * 86400000),
        endTime: new Date(Date.now() + 2 * 86400000 + 3 * 3600000),
        venueName: 'Public Courtyard 176v',
        isPrivate: false,
        themeTokens: isoWed.baseThemeTokens,
      });
      const isoCerPrivate = await Ceremony.create({
        agencyId,
        weddingId: isoWed._id,
        title: 'Iso Private Muhurat',
        phaseKey: 'pheras',
        sortOrder: 2,
        startTime: new Date(Date.now() + 3 * 86400000),
        endTime: new Date(Date.now() + 3 * 86400000 + 3 * 3600000),
        venueName: 'Secret Temple Suite 176v',
        isPrivate: true,
        themeTokens: isoWed.baseThemeTokens,
      });
      const brideHh = await Household.create({
        agencyId,
        weddingId: isoWed._id,
        householdName: 'Bride Side Patel Family',
        accessToken: `bride-tok-${Date.now()}`,
        primaryPhoneE164: '+919820791001',
        side: 'bride',
        rsvpStatus: 'confirmed',
        members: [
          {
            fullName: 'Neha Patel',
            salutation: 'Smt',
            isPrimary: true,
            dietaryTags: ['Jain'],
            ceremonyRsvps: [
              { ceremonyId: isoCerPublic._id, status: 'attending' },
              { ceremonyId: isoCerPrivate._id, status: 'attending' },
            ],
          },
        ],
      });
      const groomHh = await Household.create({
        agencyId,
        weddingId: isoWed._id,
        householdName: 'Groom Side Khanna Family',
        accessToken: `groom-tok-${Date.now()}`,
        primaryPhoneE164: '+919820791002',
        side: 'groom',
        rsvpStatus: 'confirmed',
        members: [
          {
            fullName: 'Rohan Khanna',
            salutation: 'Shri',
            isPrimary: true,
            dietaryTags: ['Non-Veg'],
            ceremonyRsvps: [{ ceremonyId: isoCerPublic._id, status: 'attending' }],
          },
        ],
      });
      const [brideRoom, groomRoom] = await Promise.all([
        Room.create({
          agencyId,
          weddingId: isoWed._id,
          hotelName: 'Taj Bride Wing',
          roomNumber: '101',
          capacity: 2,
          visibility: 'published',
          assignedHouseholdId: brideHh._id,
          preferredSide: 'bride',
        }),
        Room.create({
          agencyId,
          weddingId: isoWed._id,
          hotelName: 'Taj Groom Wing',
          roomNumber: '202',
          capacity: 2,
          visibility: 'published',
          assignedHouseholdId: groomHh._id,
          preferredSide: 'groom',
        }),
      ]);
      await getTravelBatchModel().create({
        agencyId,
        weddingId: isoWed._id,
        batchLabel: 'Shared Airport Shuttle 176v',
        direction: 'arrival',
        mode: 'flight',
        windowStart: new Date(Date.now() + 86400000),
        windowEnd: new Date(Date.now() + 90000000),
        vehicleType: 'suv',
        vehicleLabel: 'SUV-176v',
        capacity: 4,
        memberStops: [
          {
            householdId: brideHh._id,
            memberId: brideHh.members[0]._id,
            travelLegId: new mongoose.Types.ObjectId(),
            memberName: 'Neha Patel',
            householdName: brideHh.householdName,
            paxCount: 1,
          },
          {
            householdId: groomHh._id,
            memberId: groomHh.members[0]._id,
            travelLegId: new mongoose.Types.ObjectId(),
            memberName: 'Rohan Khanna',
            householdName: groomHh.householdName,
            paxCount: 1,
          },
        ],
      });
      const [brideMedia, groomMedia] = await Promise.all([
        getMediaPostModel().create({
          agencyId,
          weddingId: isoWed._id,
          authorType: 'guest',
          authorHouseholdId: brideHh._id,
          authorName: 'Neha Patel',
          storageKey: `wedding/${agencyId}/${String(isoWed._id)}/wedding-media/guest_cam/bride.jpg`,
          moderationStatus: 'published',
        }),
        getMediaPostModel().create({
          agencyId,
          weddingId: isoWed._id,
          authorType: 'guest',
          authorHouseholdId: groomHh._id,
          authorName: 'Rohan Khanna',
          storageKey: `wedding/${agencyId}/${String(isoWed._id)}/wedding-media/guest_cam/groom.jpg`,
          moderationStatus: 'published',
        }),
      ]);
      const groomBlessing = await getWeddingBlessingModel().create({
        agencyId,
        weddingId: isoWed._id,
        householdId: groomHh._id,
        authorName: 'Rohan Khanna',
        message: 'Blessings from Groom Side',
        source: 'guest',
        status: 'published',
      });
      await getWeddingGameModel().create({
        agencyId,
        weddingId: isoWed._id,
        type: 'trivia',
        title: 'Side Test Trivia',
        isEnabled: true,
        responses: [
          { householdId: brideHh._id, memberName: 'Neha', score: 10 },
          { householdId: groomHh._id, memberName: 'Rohan', score: 25 },
        ],
      });
      const getActivityLogModel176 = (await import('../models/ActivityLog')).default;
      await getActivityLogModel176().create({
        agencyId,
        weddingId: isoWed._id,
        actorRole: 'guest',
        actorName: 'Rohan Khanna',
        action: 'rsvp.updated',
        summary: 'Groom family updated RSVP',
        entityType: 'household',
        entityId: String(groomHh._id),
        hostVisible: true,
      });

      const brideHostUser = await getWeddingUserModel().create({
        agencyId,
        role: 'host',
        hostSide: 'bride',
        name: 'Bride Mom',
        phoneE164: '+919820791099',
        allowedWeddingIds: [isoWed._id],
        isActive: true,
      });
      const brideHostToken = signWeddingUserJwt({
        userId: String(brideHostUser._id),
        agencyId,
        role: 'host',
        hostSide: 'bride',
        allowedWeddingIds: [String(isoWed._id)],
        name: brideHostUser.name,
      });
      const brideHostCookie = `wed_host_sid=${brideHostToken}`;

      const isoDashRes = await fetch(`${baseUrl}/host/weddings/${String(isoWed._id)}/dashboard`, {
        headers: { Cookie: brideHostCookie },
      });
      assert.equal(isoDashRes.status, 200);
      const isoDash = (await isoDashRes.json()) as any;
      assert.equal(isoDash.households.length, 1);
      assert.equal(isoDash.cateringBreakdown.totalAttendingGuests, 1, 'Catering must count only bride-side pax');
      assert.equal(isoDash.cateringBreakdown.nonVegCount, 0, 'Groom-side Non-Veg meal must not leak into Bride host catering');
      assert.equal(isoDash.guestCamPhotos.length, 1);
      assert.equal(String(isoDash.guestCamPhotos[0]._id), String(brideMedia._id));
      assert.equal(isoDash.blessingsFeed.length, 0, 'Groom blessing must be isolated from Bride host');
      assert.equal(isoDash.roomsOverview.length, 1);
      assert.equal(String(isoDash.roomsOverview[0]._id), String(brideRoom._id));
      assert.equal(isoDash.pickupTracker.length, 1);
      assert.equal(isoDash.pickupTracker[0].memberStops.length, 1, 'Shared shuttle must strip groom stops');
      assert.equal(isoDash.games[0].responses.length, 1, 'Game responses must filter opposite-side household');
      assert.equal(isoDash.leaderboard.length, 1, 'Leaderboard must filter opposite-side household');
      assert.ok(
        !(isoDash.liveFeed || []).some((a: any) => String(a.entityId) === String(groomHh._id)),
        'Live activity feed must exclude opposite-side household entries'
      );

      // Opposite-side host mutations rejected 403
      const groomRoomNoteBlock = await fetch(
        `${baseUrl}/host/weddings/${String(isoWed._id)}/rooms/${String(groomRoom._id)}/note`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: brideHostCookie },
          body: JSON.stringify({ note: 'Sneak edit' }),
        }
      );
      assert.equal(groomRoomNoteBlock.status, 403);
      const groomMediaBlock = await fetch(
        `${baseUrl}/host/weddings/${String(isoWed._id)}/media/${String(groomMedia._id)}/moderation`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: brideHostCookie },
          body: JSON.stringify({ moderationStatus: 'hidden' }),
        }
      );
      assert.equal(groomMediaBlock.status, 403);
      const groomBlessBlock = await fetch(
        `${baseUrl}/host/weddings/${String(isoWed._id)}/blessings/${String(groomBlessing._id)}/moderation`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: brideHostCookie },
          body: JSON.stringify({ status: 'hidden' }),
        }
      );
      assert.equal(groomBlessBlock.status, 403);

      // B-05: Host embedded-signup, intake RBAC & foreign batchId on family-helpers
      const hostSignupBlocked = await fetch(
        `${baseUrl}/host/weddings/${String(isoWed._id)}/embedded-signup`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: brideHostCookie },
          body: JSON.stringify({ code: 'fake_meta_code_12345' }),
        }
      );
      assert.equal(hostSignupBlocked.status, 403, 'Host without canSendBroadcasts must be blocked on /embedded-signup');
      const hostIntakeBlocked = await fetch(
        `${baseUrl}/host/weddings/${String(isoWed._id)}/intake`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: brideHostCookie },
          body: JSON.stringify({ giftPolicy: 'blessings_only' }),
        }
      );
      assert.equal(hostIntakeBlocked.status, 403, 'Host without canApproveThemes must be blocked on /intake');

      const foreignBatch = await getTravelBatchModel().findOne({ weddingId: realWedding._id }).lean();
      if (foreignBatch) {
        const helperForeignBatchRes = await fetch(
          `${baseUrl}/host/weddings/${String(isoWed._id)}/family-helpers`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: brideHostCookie },
            body: JSON.stringify({
              label: 'Cross Wedding Batch Hack',
              assignedBatchIds: [String(foreignBatch._id)],
            }),
          }
        );
        assert.equal(helperForeignBatchRes.status, 403, 'family-helpers must reject TravelBatch IDs from another wedding');
      }

      // B-19: Unauthenticated /guest/portal/:slug/g/:accessToken/calendar.ics strips private ceremony & venue
      const unauthPortalIcsRes = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(isoWed.subdomainSlug)}/g/${encodeURIComponent(brideHh.accessToken)}/calendar.ics`
      );
      assert.equal(unauthPortalIcsRes.status, 200);
      const unauthPortalIcsText = await unauthPortalIcsRes.text();
      assert.ok(!unauthPortalIcsText.includes('Iso Private Muhurat'), 'Unauthenticated portal .ics must hide private ceremony title');
      assert.ok(!unauthPortalIcsText.includes('Public Courtyard 176v'), 'Unauthenticated portal .ics must strip venue names');

      // B-20: link-household & chat reaction never cross wedding boundaries
      const replyOtherWed = await getInboundReplyModel().create({
        agencyId,
        weddingId: realWedding._id,
        fromPhoneE164: '+919820791777',
        wamid: `wamid.iso.other.${Date.now()}`,
        channelPhoneNumberId: 'pid_176v',
        replyType: 'text',
        textBody: 'Owned by realWedding',
        whatsappOpenLink: 'https://wa.me/919820791777',
        receivedAt: new Date(),
      });
      await fetch(`${baseUrl}/planner/weddings/${String(isoWed._id)}/replies/link-household`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          mode: 'create',
          fromPhoneE164: '+919820791777',
          householdName: 'Link Isolation Check',
        }),
      });
      const afterLinkOther = await getInboundReplyModel().findById(replyOtherWed._id).lean();
      assert.equal(
        String(afterLinkOther!.weddingId),
        String(realWedding._id),
        'link-household must never steal an InboundReply already belonging to another wedding'
      );
      await assert.rejects(() =>
        sendWeddingChatReaction({
          agencyId,
          weddingId: String(isoWed._id),
          targetType: 'inbound',
          targetId: String(replyOtherWed._id),
          emoji: '🙏',
        })
      );

      // B-40: Draft wedding stays hidden (404) unauthenticated on public-invite, session & OTP request
      const draftWed = await Wedding.create({
        agencyId,
        title: 'Secret Draft Celebration',
        coupleNames: { partner1: 'Sid', partner2: 'Kiara' },
        subdomainSlug: `draft-hidden-${Date.now()}`,
        venueCity: 'Goa',
        startDate: new Date(Date.now() + 86400000),
        endDate: new Date(Date.now() + 3 * 86400000),
        status: 'draft',
        isDemo: false,
        baseThemeTokens: wed15v!.baseThemeTokens,
        toneCopy: { default: {} },
      });
      const [draftPubRes, draftSessRes, draftOtpRes] = await Promise.all([
        fetch(`${baseUrl}/${encodeURIComponent(draftWed.subdomainSlug)}/public-invite`),
        fetch(`${baseUrl}/${encodeURIComponent(draftWed.subdomainSlug)}/session`),
        fetch(`${baseUrl}/${encodeURIComponent(draftWed.subdomainSlug)}/auth/otp/request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: '+919820791099', identifierType: 'phone' }),
        }),
      ]);
      assert.equal(draftPubRes.status, 404);
      assert.equal(draftSessRes.status, 404);
      assert.equal(draftOtpRes.status, 404);

      console.log('✓ 17.6v. Phase 1 AppSec (B-01–B-07, B-17, B-19, B-20, B-31, B-32, B-40) Regression Suite verified');

      // 17.7v. Phase 2 Math, Business Logic, Multi-Room & OOM/PDF Hardening
      console.log('17.7v. Testing Phase 2 Math, Multi-Room Sahparivar, Table QR Reel & Unicode PDF Watermark...');
      const { recomputeHouseholdRsvpStatusFromMembers } = await import('../services/householdImportExportService');
      const { assignOrUnassignRoom } = await import('../services/roomAllocatorService');
      const { buildWatermarkedIdAsset } = await import('../adapters/storage/PrivateR2WeddingAdapter');
      const { commitTableQrMediaPost } = await import('../services/mediaAndArchiveService');

      const mathWed = await Wedding.create({
        agencyId,
        title: 'Phase 2 Math & Room Regression',
        coupleNames: { partner1: 'Arjun', partner2: 'Meera' },
        subdomainSlug: `phase2-math-${Date.now()}`,
        venueCity: 'Jaipur',
        startDate: new Date(Date.now() + 3 * 86400000),
        endDate: new Date(Date.now() + 5 * 86400000),
        status: 'active',
        isDemo: false,
        tableQrEnabled: true,
        tableQrToken: 'table-qr-token-177v',
        baseThemeTokens: wed15v!.baseThemeTokens,
        toneCopy: { default: {} },
        rsvpConfig: {
          dietaryOptions: [
            { key: 'veg', label: 'Pure Veg', enabled: true },
            { key: 'jain', label: 'Jain (No Onion/Garlic/Roots)', enabled: true },
            { key: 'jain_chauvihar', label: 'Jain Chauvihar', enabled: true, isChauviharEarlyMeal: true },
            { key: 'non_veg', label: 'Non-Veg', enabled: true, isNonVeg: true },
          ],
          customDietaryTags: [],
          beverageConfig: { enabled: false, options: [], allowBarExclusionPerCeremony: false },
          allowMaybeRsvp: true,
          allowDanceOptIn: false,
          prepReminderEnabled: true,
          prepReminderLeadMinutes: 120,
          gate3TravelFilterEnabled: true,
          transitBufferMinutes: 45,
          minAttendanceWindowMinutes: 60,
          allowPlusOneRequests: true,
        },
      });
      const mathCer = await Ceremony.create({
        agencyId,
        weddingId: mathWed._id,
        title: 'Sangeet Pure Veg',
        phaseKey: 'sangeet',
        sortOrder: 1,
        startTime: new Date(Date.now() + 4 * 86400000),
        endTime: new Date(Date.now() + 4 * 86400000 + 4 * 3600000),
        venueName: 'Durbar Hall',
        rsvpOverrides: { pureVegOnly: true, skipRsvp: false, barDisabled: true },
        themeTokens: wed15v!.baseThemeTokens,
      });

      // B-22 + B-23: Multi-tag dietary non-double-counting, pureVegOnly Non Veg/Halal exclusion, anyPending rollup
      const [hhJainMulti, hhNonVegSpace, hhHalal, hhPartialDecline] = await Household.insertMany([
        {
          agencyId,
          weddingId: mathWed._id,
          householdName: 'Multi-Tag Jain Household',
          accessToken: 'p2-jain-177v',
          primaryPhoneE164: '+919820799001',
          inviteScope: 'sahparivar',
          invitedSeatCap: 10,
          members: [
            {
              fullName: 'Hitesh Sanghvi',
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'attending' }],
              dietaryTags: ['Jain (No Onion/Garlic/Roots)', 'Jain Chauvihar'],
            },
            {
              fullName: 'Meena Sanghvi',
              isPrimary: false,
              ageGroup: 'adult',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'pending' }],
              dietaryTags: ['Veg'],
            },
          ],
        },
        {
          agencyId,
          weddingId: mathWed._id,
          householdName: 'Non Veg Space Household',
          accessToken: 'p2-nv-177v',
          primaryPhoneE164: '+919820799002',
          members: [
            {
              fullName: 'Kabir Gill',
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'attending' }],
              dietaryTags: ['Non Veg'],
            },
          ],
        },
        {
          agencyId,
          weddingId: mathWed._id,
          householdName: 'Halal PureVeg Test',
          accessToken: 'p2-halal-177v',
          primaryPhoneE164: '+919820799003',
          members: [
            {
              fullName: 'Zoya Khan',
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'attending' }],
              dietaryTags: ['Halal'],
            },
          ],
        },
        {
          agencyId,
          weddingId: mathWed._id,
          householdName: 'Mixed Decline Pending',
          accessToken: 'p2-decl-177v',
          primaryPhoneE164: '+919820799004',
          members: [
            {
              fullName: 'Member One',
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'declined' }],
            },
            {
              fullName: 'Member Two',
              isPrimary: false,
              ageGroup: 'adult',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'pending' }],
            },
          ],
        },
      ]);
      recomputeHouseholdRsvpStatusFromMembers(hhJainMulti);
      assert.equal(hhJainMulti.rsvpStatus, 'partial', '1 attending + 1 pending must resolve to partial (not confirmed)');
      recomputeHouseholdRsvpStatusFromMembers(hhPartialDecline);
      assert.equal(hhPartialDecline.rsvpStatus, 'partial', '1 declined + 1 pending must resolve to partial (not declined)');

      const mathCatering = await computeWeddingCateringSummary(String(mathWed._id));
      const cerSummary = mathCatering.perCeremony[0];
      assert.equal(cerSummary.jainCount, 1, 'Multi-tag Jain+Chauvihar member must count once in jainCount');
      assert.equal(cerSummary.chauviharCount, 1, 'Multi-tag Jain+Chauvihar member must count once in chauviharCount');
      assert.equal(cerSummary.nonVegCount, 0, 'pureVegOnly ceremony must convert Non Veg & Halal to veg');
      assert.equal(cerSummary.vegCount, 2, 'Two non-veg/halal attending guests on pureVegOnly ceremony become 2 veg plates');

      // B-24: Multi-room Sahparivar allocation (8 pax across 2-pax rooms -> 4 rooms) + CAS 409 check
      const eightPaxHh = await Household.create({
        agencyId,
        weddingId: mathWed._id,
        householdName: 'Eight Pax Joint Family',
        accessToken: 'p2-8pax-177v',
        primaryPhoneE164: '+919820799005',
        guestOrigin: 'outstation',
        needsRoom: 'yes',
        rsvpStatus: 'confirmed',
        inviteScope: 'sahparivar',
        invitedSeatCap: 10,
        members: Array.from({ length: 8 }, (_, idx) => ({
          fullName: `Family Member ${idx + 1}`,
          isPrimary: idx === 0,
          ageGroup: 'adult',
          invitedCeremonyIds: [mathCer._id],
          ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'attending' }],
        })),
      });
      await Household.updateMany(
        { _id: { $in: [hhJainMulti._id, hhNonVegSpace._id, hhHalal._id, hhPartialDecline._id] } },
        { $set: { needsRoom: 'not_needed' } }
      );
      const roomDocsP2 = await Room.insertMany(
        Array.from({ length: 5 }, (_, idx) => ({
          agencyId,
          weddingId: mathWed._id,
          hotelName: 'Heritage Haveli',
          wing: 'East',
          floor: '1',
          roomNumber: `E-10${idx + 1}`,
          roomType: 'deluxe',
          capacity: 2,
          visibility: 'available',
          version: 1,
        }))
      );
      const allocP2 = await autoSuggestRoomAllotment({ agencyId, weddingId: String(mathWed._id) });
      const eightPaxAlloc = allocP2.assignments.find((a) => a.householdId === String(eightPaxHh._id));
      assert.ok(eightPaxAlloc && eightPaxAlloc.roomIds.length === 4, '8-pax family across 2-pax rooms must receive 4 rooms (not capped at 2)');

      await assert.rejects(
        () =>
          assignOrUnassignRoom({
            agencyId,
            weddingId: String(mathWed._id),
            roomId: String(roomDocsP2[4]._id),
            assignedHouseholdId: String(eightPaxHh._id),
            expectedVersion: 999,
            actorName: 'Planner QA',
          }),
        (err: any) => err?.status === 409 && err?.code === 'ROOM_VERSION_CONFLICT'
      );

      // B-21: Table QR Video persists mediaType: 'reel'
      const tableQrPost = await commitTableQrMediaPost({
        wedding: mathWed,
        token: 'table-qr-token-177v',
        ceremonyId: String(mathCer._id),
        guestName: 'Meera Guest',
        storageKey: `wedding/${agencyId}/${String(mathWed._id)}/wedding-media/guest_cam/reel-test.mp4`,
        mimeType: 'video/mp4',
        fileSizeBytes: 2048,
      });
      assert.equal(tableQrPost.mediaType, 'reel', 'Table QR video commit must persist mediaType: reel');

      // B-36: approveHostESignProof persists actual hostUserId (not agencyId)
      const esignHostId = new mongoose.Types.ObjectId();
      await approveHostESignProof({
        agencyId,
        weddingId: String(mathWed._id),
        hostUserId: String(esignHostId),
        hostName: 'Host ESign Verifier',
      });
      const mathWedSigned = (await Wedding.findById(mathWed._id).lean())!;
      assert.equal(
        String(mathWedSigned.eSignApproval?.approvedByUserId),
        String(esignHostId),
        'approveHostESignProof must store hostUserId (not agencyId)'
      );

      // B-40: Unicode Hindi Devanagari PDF watermark must succeed without WinAnsi throw
      const blankPdfDoc = await PDFDocument.create();
      blankPdfDoc.addPage([400, 300]);
      const blankPdfBytes = Buffer.from(await blankPdfDoc.save());
      const wmPdfRes = await buildWatermarkedIdAsset(
        blankPdfBytes,
        'application/pdf',
        'अन्या & कबीर विवाह — HOTEL CHECK-IN PREVIEW',
        'अतिथि पहचान पत्र — HOTEL VERIFICATION'
      );
      assert.equal(wmPdfRes.contentType, 'application/pdf');
      assert.equal(wmPdfRes.buffer.subarray(0, 5).toString('ascii'), '%PDF-');

      // B-42: Mixed local (no travelLegs) + late-arrival household must not suppress entire household in Gate 3
      const mixedGate = evaluateCeremonyGates({
        household: {
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Local Sibling',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'attending' }],
              travelLegs: [],
            },
            {
              fullName: 'Late Flyer',
              invitedCeremonyIds: [mathCer._id],
              ceremonyRsvps: [{ ceremonyId: mathCer._id, status: 'attending' }],
              travelLegs: [
                {
                  direction: 'arrival',
                  arrivalTime: new Date(Date.now() + 10 * 86400000),
                  pickupStatus: 'pending',
                },
              ],
            },
          ],
        } as any,
        ceremony: {
          _id: mathCer._id,
          startTime: mathCer.startTime,
          endTime: mathCer.endTime,
        },
        stage: 'prep_t2h',
      });
      assert.equal(mixedGate.eligible, true, 'Mixed local + late arrival household must stay eligible under Gate 3');

      console.log('✓ 17.7v. Phase 2 Math, Multi-Room Sahparivar, Table QR Reel & Unicode PDF Watermark verified');

      // 17.8v. Phase 4 Enterprise Agency Settings, RBAC Matrix & Wedding Setup Wiring
      console.log('17.8v. Testing Phase 4 Agency Settings, Ledger, Compliance, RBAC Matrix & Setup Fixes...');
      const devTopupRes178 = await fetch(`${baseUrl}/planner/agency/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ action: 'dev_topup' }),
      });
      assert.equal(devTopupRes178.status, 200, 'Dev entitlement topup must succeed');

      const agBefore178 = await fetch(`${baseUrl}/planner/agency`, {
        headers: { Cookie: plannerCookie },
      }).then((r) => r.json());
      assert.ok(agBefore178?.agency?._id, 'GET /planner/agency must return agency');
      assert.equal(agBefore178?.agency?.wabaConfig?.accessToken, undefined, 'Raw WABA token must never be exposed');

      const agPatchRes178 = await fetch(`${baseUrl}/planner/agency`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          legalName: 'Tharo Royal Celebrations LLP',
          gstin: '27aaact1234a1z9',
          defaultWhatsappFooter: 'Hospitality Desk · Royal Celebrations',
          customDomain: 'weds.royalphase4.example.com',
          defaultCountry: 'AE',
          defaultTimezone: 'Asia/Dubai',
          governanceDefaults: {
            defaultIdRetentionDays: 14,
            defaultGalleryRetentionDays: 60,
            whatsappQuietHoursEnabled: true,
            whatsappQuietHoursStart: '23:00',
            whatsappQuietHoursEnd: '08:00',
            requireHostESignBeforeBroadcast: true,
            requireCoPlannerConfirmForHighRisk: true,
            defaultHostPermissions: {
              canOverrideCeremonies: false,
              canSendBroadcasts: true,
              canApproveThemes: true,
              canModerateMoments: true,
              canManageGuestRequests: true,
            },
          },
          wabaCompliance: {
            sharedWabaCollisionPolicy: 'route_latest_active',
            defaultFallbackTemplateLocale: 'hi',
            maxRetryAttempts: 4,
            retryBackoffMinutes: 10,
          },
          catalogs: {
            dietaryOptions: [
              { key: 'veg', label: 'Pure Veg', enabled: true },
              { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, isChauviharEarlyMeal: true },
            ],
            beverageOptions: [{ key: 'chai_bar', label: 'Artisan Masala Chai Bar', enabled: true }],
            defaultInviteTiers: [
              {
                tierId: 'vip_family',
                label: 'VIP Family',
                defaultInviteScope: 'sahparivar',
                defaultSeatCap: 8,
                vipTier: 'vip',
              },
            ],
            rsvpQuestionPresets: [{ key: 'song_request', label: 'Sangeet Song Request', enabled: true }],
          },
        }),
      });
      assert.equal(agPatchRes178.status, 200, 'PATCH /planner/agency must succeed');
      const agPatchJson178 = await agPatchRes178.json();
      assert.equal(agPatchJson178.agency.gstin, '27AAACT1234A1Z9');
      assert.equal(agPatchJson178.agency.customDomain, 'weds.royalphase4.example.com');
      assert.equal(agPatchJson178.agency.customDomainStatus, 'pending_dns');
      assert.equal(agPatchJson178.agency.governanceDefaults.defaultIdRetentionDays, 14);
      assert.equal(agPatchJson178.agency.wabaCompliance.sharedWabaCollisionPolicy, 'route_latest_active');
      assert.equal(agPatchJson178.agency.catalogs.beverageOptions[0].key, 'chai_bar');

      const [ledgerRes178, compRes178] = await Promise.all([
        fetch(`${baseUrl}/planner/agency/billing-ledger`, { headers: { Cookie: plannerCookie } }),
        fetch(`${baseUrl}/planner/agency/compliance-status`, { headers: { Cookie: plannerCookie } }),
      ]);
      assert.equal(ledgerRes178.status, 200);
      assert.equal(compRes178.status, 200);
      const ledgerJson178 = await ledgerRes178.json();
      const compJson178 = await compRes178.json();
      assert.ok(Array.isArray(ledgerJson178.creditLedger) && ledgerJson178.creditLedger.length >= 1, 'Credit ledger must record transactions');
      assert.ok(Array.isArray(ledgerJson178.perWeddingMetaSpend), 'Billing ledger must include perWeddingMetaSpend');
      assert.ok(Array.isArray(compJson178.optOutRegistry) && compJson178.deliveryHealth7d, 'Compliance status must return optOutRegistry and deliveryHealth7d');

      // New wedding must inherit agency governance defaults & catalogs
      const inheritedWedRes178 = await fetch(`${baseUrl}/planner/weddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Phase 4 Inherited Defaults Wedding',
          partner1: 'Rhea',
          partner2: 'Kabir',
          startDate: new Date(Date.now() + 10 * 86400000).toISOString(),
          endDate: new Date(Date.now() + 12 * 86400000).toISOString(),
          venueCity: 'Dubai',
          autoSeedCeremonies: false,
        }),
      });
      assert.equal(inheritedWedRes178.status, 201, 'POST /planner/weddings must succeed with dev credits');
      const inheritedWedJson178 = await inheritedWedRes178.json();
      const inhWed178 = inheritedWedJson178.wedding;
      const inhWedId178 = String(inhWed178._id);
      assert.equal(inhWed178.idRetentionDays, 14, 'Wedding must inherit agency defaultIdRetentionDays');
      assert.equal(inhWed178.galleryRetentionDays, 60, 'Wedding must inherit agency defaultGalleryRetentionDays');
      assert.equal(inhWed178.venueCountry, 'AE', 'Wedding must inherit agency defaultCountry');
      assert.equal(inhWed178.venueTimezone, 'Asia/Dubai', 'Wedding must inherit agency defaultTimezone');
      assert.equal(inhWed178.hostPermissions?.canSendBroadcasts, true, 'Wedding must inherit agency defaultHostPermissions');
      assert.equal(inhWed178.rsvpConfig?.beverageConfig?.options?.[0]?.key, 'chai_bar', 'Custom wedding must inherit agency beverage catalog');

      // Team RBAC Matrix + suspend/reactivate
      const createLeadRes178 = await fetch(`${baseUrl}/planner/team/admins`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          name: 'Meera Coordinator',
          phone: '+919820799088',
          weddingPermissions: [{ weddingId: inhWedId178, access: 'view', weddingRole: 'co_planner' }],
        }),
      });
      assert.equal(createLeadRes178.status, 201);
      const createLeadJson178 = await createLeadRes178.json();
      const leadUserId178 = String(createLeadJson178.admin.userId);

      const suspendRes178 = await fetch(`${baseUrl}/planner/team/admins/${leadUserId178}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ isActive: false }),
      });
      assert.equal(suspendRes178.status, 200);
      assert.equal((await suspendRes178.json()).admin.isActive, false);

      const reactivateRes178 = await fetch(`${baseUrl}/planner/team/admins/${leadUserId178}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          isActive: true,
          weddingPermissions: [
            {
              weddingId: inhWedId178,
              access: 'edit',
              weddingRole: 'hospitality_desk',
              modules: {
                idVault: true,
                roomVisibility: true,
                liveBroadcasts: false,
                csvExport: true,
                canDelete: false,
              },
            },
          ],
        }),
      });
      assert.equal(reactivateRes178.status, 200);
      const reactivatedAdmin178 = (await reactivateRes178.json()).admin;
      assert.equal(reactivatedAdmin178.isActive, true);
      assert.equal(reactivatedAdmin178.weddingPermissions[0].weddingRole, 'hospitality_desk');
      assert.equal(reactivatedAdmin178.weddingPermissions[0].modules.idVault, true);
      assert.equal(reactivatedAdmin178.weddingPermissions[0].modules.liveBroadcasts, false);

      // Edit Authorized Host
      const invHostRes178 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/hosts/invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ name: 'Old Host Name', phone: '+919820799077', hostSide: 'bride' }),
      });
      assert.equal(invHostRes178.status, 201);
      const hostId178 = String((await invHostRes178.json()).host._id);

      const patchHostRes178 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/hosts/${hostId178}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ name: 'Updated Host Name', hostSide: 'both' }),
      });
      assert.equal(patchHostRes178.status, 200);
      const patchHostJson178 = await patchHostRes178.json();
      assert.equal(patchHostJson178.host.name, 'Updated Host Name');
      assert.equal(patchHostJson178.host.hostSide, 'both');

      // Decline Host Design Request
      await Wedding.updateOne(
        { _id: inhWedId178 },
        {
          $set: {
            hostDesignRequest: {
              themeKey: 'royal_marigold',
              venueSetting: 'palace_fort',
              status: 'pending',
              requestedByName: 'Updated Host Name',
              requestedAt: new Date(),
            },
          },
        }
      );
      const declineDesignRes178 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/host-design-request/decline`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ reason: 'Keeping planner stationery proof' }),
        }
      );
      assert.equal(declineDesignRes178.status, 200);
      assert.equal((await Wedding.findById(inhWedId178).lean())?.hostDesignRequest?.status, 'declined');

      // Cleared Helpdesk phones via null + allowDeclinedGuestMomentsAccess + custom beverageOptions
      const setHelpdeskRes178 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/invite-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          hospitalityDirectory: { hotelDeskPhone: '+919820799066' },
        }),
      });
      assert.equal(setHelpdeskRes178.status, 200);
      assert.equal((await setHelpdeskRes178.json()).wedding.hospitalityDirectory.hotelDeskPhone, '+919820799066');

      const clearHelpdeskRes178 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/invite-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          hospitalityDirectory: {
            hotelDeskPhone: null,
            transportDeskPhone: null,
            medicalDeskPhone: null,
            plannerConciergePhone: null,
          },
          rsvpConfig: {
            allowDeclinedGuestMomentsAccess: false,
            beverageConfig: {
              enabled: true,
              label: 'Beverage Counters',
              options: [{ key: 'thandai', label: 'Kesar Thandai', enabled: true }],
            },
          },
        }),
      });
      assert.equal(clearHelpdeskRes178.status, 200);
      const clearHelpdeskJson178 = await clearHelpdeskRes178.json();
      assert.equal(clearHelpdeskJson178.wedding.hospitalityDirectory?.hotelDeskPhone, undefined, 'Cleared phone via null must unset cleanly');
      assert.equal(clearHelpdeskJson178.wedding.hospitalityDeskPhoneE164, undefined, 'Primary desk fallback phone must clear when directory is cleared');
      assert.equal(clearHelpdeskJson178.wedding.rsvpConfig?.allowDeclinedGuestMomentsAccess, false);
      assert.equal(clearHelpdeskJson178.wedding.rsvpConfig?.beverageConfig?.options?.[0]?.key, 'thandai');

      console.log('✓ 17.8v. Phase 4 Agency Settings, Ledger, Compliance, RBAC Matrix & Setup Fixes verified');

      // 17.9v. Phase 5 Overview enrichment & 12-widget telemetry endpoint
      const ovRes179 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/overview`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(ovRes179.status, 200);
      const ovJson179 = await ovRes179.json();
      assert.equal(typeof ovJson179.momentsSummary?.tableQrEnabled, 'boolean');
      assert.equal(typeof ovJson179.whatsappHealth?.sentToday, 'number');
      assert.equal(typeof ovJson179.whatsappHealth?.scheduled24h, 'number');

      const telRes179 = await fetch(
        `${baseUrl}/planner/widgets-telemetry?weddingId=${encodeURIComponent(inhWedId178)}&timeScope=week`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(telRes179.status, 200);
      const telJson179 = await telRes179.json();
      assert.equal(telJson179.success, true);
      assert.equal(String(telJson179.weddingId), String(inhWedId178));
      const expectedWidgetKeys179 = [
        'wedding_confirmed_guests',
        'wedding_room_readiness',
        'wedding_reply_triage',
        'wedding_ceremony_pulse',
        'wedding_readiness_radar',
        'wedding_catering_dietary',
        'wedding_pickup_batches',
        'wedding_host_approvals',
        'wedding_id_and_tickets_tracker',
        'wedding_ground_crew_roster',
        'wedding_moments_and_table_qr',
        'wedding_whatsapp_delivery_health',
      ];
      for (const k of expectedWidgetKeys179) {
        assert.ok(telJson179.telemetry && telJson179.telemetry[k], `Missing widget telemetry key: ${k}`);
        assert.equal(typeof telJson179.telemetry[k].formatted, 'string', `Expected formatted label for ${k}`);
      }
      assert.equal(typeof telJson179.telemetry.wedding_confirmed_guests.partialHh, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_confirmed_guests.maybeHh, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_catering_dietary.maybePax, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_catering_dietary.kidsCount, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_id_and_tickets_tracker.outstationMembers, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_ground_crew_roster.freeCount, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_moments_and_table_qr.daysToArchiveLock, 'number');
      assert.equal(typeof telJson179.telemetry.wedding_whatsapp_delivery_health.sentToday, 'number');

      console.log('✓ 17.9v. Phase 5 12-Widget Telemetry & Overview Enrichment verified');

      // 17.10v. Phase 6 Planner Drawers, Ceremony Validation, Automation Toggles, Crew Edit, Contacts & Chats Routing
      const hhCreateRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/households`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          householdName: 'Mehta Suite 1710',
          salutation: 'Shri',
          primaryPhoneE164: '+919820001710',
          side: 'groom',
          guestOrigin: 'outstation',
          inviteScope: 'couple',
          invitedSeatCap: 2,
          members: [{ fullName: 'Rohan Mehta', isAdult: true }],
        }),
      });
      assert.equal(hhCreateRes1710.status, 201);
      const hhJson1710 = await hhCreateRes1710.json();
      const hh1710Id = String(hhJson1710.household?._id || hhJson1710._id);

      const badCerRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/ceremonies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Invalid Time Ceremony',
          startTime: '2027-03-10T18:00:00.000Z',
          endTime: '2027-03-10T16:00:00.000Z',
          venueName: 'Crystal Hall',
        }),
      });
      assert.equal(badCerRes1710.status, 400, 'POST /ceremonies must reject endTime earlier than startTime');

      const goodCerRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/ceremonies`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Phase 6 Haldi Ceremony',
          startTime: '2027-03-10T10:00:00.000Z',
          endTime: '2027-03-10T13:00:00.000Z',
          venueName: 'Courtyard Lawn',
          invitedHouseholdIds: [hh1710Id],
        }),
      });
      assert.equal(goodCerRes1710.status, 201);
      const cerJson1710 = await goodCerRes1710.json();
      const cer1710Id = String(cerJson1710.ceremony?._id || cerJson1710._id);
      const hhAfterCer1710 = await getHouseholdModel().findById(hh1710Id).lean();
      assert.ok(
        hhAfterCer1710?.members?.[0]?.invitedCeremonyIds?.some((id: any) => String(id) === cer1710Id),
        'POST /ceremonies invitedHouseholdIds must invite targeted household members'
      );

      const badCerPatchRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/ceremonies/${cer1710Id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            startTime: '2027-03-10T14:00:00.000Z',
            endTime: '2027-03-10T12:00:00.000Z',
          }),
        }
      );
      assert.equal(badCerPatchRes1710.status, 400, 'PATCH /ceremonies must reject endTime earlier than startTime');

      const autoOffRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/invite-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          rsvpConfig: {
            autoRsvpNudgeEnabled: false,
            autoRoomRevealGuardEnabled: false,
          },
        }),
      });
      assert.equal(autoOffRes1710.status, 200);
      const autoOffJson1710 = await autoOffRes1710.json();
      assert.equal(autoOffJson1710.wedding.rsvpConfig?.autoRsvpNudgeEnabled, false);
      assert.equal(autoOffJson1710.wedding.rsvpConfig?.autoRoomRevealGuardEnabled, false);

      const remSyncRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/reminders/sync`, {
        method: 'POST',
        headers: { Cookie: plannerCookie },
      });
      assert.equal(remSyncRes1710.status, 200);

      const autoOnRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/invite-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          rsvpConfig: {
            autoRsvpNudgeEnabled: true,
            autoRoomRevealGuardEnabled: true,
          },
        }),
      });
      assert.equal(autoOnRes1710.status, 200);
      const autoOnJson1710 = await autoOnRes1710.json();
      assert.equal(autoOnJson1710.wedding.rsvpConfig?.autoRsvpNudgeEnabled, true);
      assert.equal(autoOnJson1710.wedding.rsvpConfig?.autoRoomRevealGuardEnabled, true);

      const crewCreateRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/crew-passes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          label: 'Airport Gate Team 1710',
          role: 'airport_desk',
          phone: '+919820001711',
          pinRequired: false,
        }),
      });
      assert.equal(crewCreateRes1710.status, 201);
      const crewCreateJson1710 = await crewCreateRes1710.json();
      const pass1710Id = String(crewCreateJson1710.pass._id);

      const crewEditRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/crew-passes/${pass1710Id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            label: 'VIP Airport Desk 1710',
            role: 'hotel_desk',
            pinRequired: true,
          }),
        }
      );
      assert.equal(crewEditRes1710.status, 200);
      const crewEditJson1710 = await crewEditRes1710.json();
      assert.equal(crewEditJson1710.pass.label, 'VIP Airport Desk 1710');
      assert.equal(crewEditJson1710.pass.role, 'hotel_desk');
      assert.equal(crewEditJson1710.pass.pinRequired, true);

      const crewRevokeRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/crew-passes/${pass1710Id}/revoke`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({}),
        }
      );
      assert.equal(crewRevokeRes1710.status, 200);

      const revokedEditRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/crew-passes/${pass1710Id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ label: 'Should Fail On Revoked' }),
        }
      );
      assert.ok(revokedEditRes1710.status >= 400 && revokedEditRes1710.status < 500, 'PATCH on revoked crew pass must fail');

      const c1Res1710 = await fetch(`${baseUrl}/planner/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ fullName: 'Aarav Test 1710', phone: '+919820001712' }),
      });
      assert.equal(c1Res1710.status, 201);
      const c1Id1710 = String((await c1Res1710.json()).contact._id);

      const c2Res1710 = await fetch(`${baseUrl}/planner/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ fullName: 'Aarav Test 1710', phone: '+919820001713' }),
      });
      assert.equal(c2Res1710.status, 201);

      const cPatchRes1710 = await fetch(`${baseUrl}/planner/contacts/${c1Id1710}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          phoneE164: '+919820001714',
          customTags: ['VIP Flight', 'Sangeet Lead'],
        }),
      });
      assert.equal(cPatchRes1710.status, 200);
      const cPatchJson1710 = await cPatchRes1710.json();
      assert.equal(cPatchJson1710.contact.phoneE164, '+919820001714');
      assert.deepEqual(cPatchJson1710.contact.customTags, ['VIP Flight', 'Sangeet Lead']);

      const cCollisionRes1710 = await fetch(`${baseUrl}/planner/contacts/${c1Id1710}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ phoneE164: '+919820001713' }),
      });
      assert.equal(cCollisionRes1710.status, 409, 'PATCH /contacts must reject duplicate phoneE164 + fullName with 409');

      const tplSyncRes1710 = await fetch(`${baseUrl}/planner/templates/sync`, {
        method: 'POST',
        headers: { Cookie: plannerCookie },
      });
      assert.equal(tplSyncRes1710.status, 200);
      const tplSyncJson1710 = await tplSyncRes1710.json();
      assert.equal(typeof tplSyncJson1710.syncedCount, 'number');

      const cmpSendRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/messages/custom/send`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          campaignTitle: 'Phase 6 Utility Blast',
          pricingCategory: 'UTILITY',
          audienceMode: 'household',
          messageTemplate: 'Hi {{household_name}}, shuttle update.',
        }),
      });
      assert.equal(cmpSendRes1710.status, 200);

      const cmpListRes1710 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/campaigns`, {
        headers: { Cookie: plannerCookie },
      });
      assert.equal(cmpListRes1710.status, 200);
      const cmpListJson1710 = await cmpListRes1710.json();
      const matchedCmp1710 = (cmpListJson1710.campaigns || []).find(
        (c: any) => c.name === 'Phase 6 Utility Blast'
      );
      assert.ok(matchedCmp1710, 'Campaign must persist campaignTitle as campaign name');
      assert.equal(matchedCmp1710.pricingCategory, 'UTILITY');

      await getInboundReplyModel().create({
        agencyId: inhWed178.agencyId,
        weddingId: inhWedId178,
        fromPhoneE164: '+919820001715',
        senderProfileName: 'Unlinked Guest 1710',
        wamid: 'wamid_1710_unlinked',
        channelPhoneNumberId: 'phone_1710',
        replyType: 'text',
        textBody: 'Need pickup info',
        whatsappOpenLink: 'https://wa.me/919820001715',
        needsWeddingTag: true,
        isUnlinkedNumber: true,
        reviewStatus: 'unreviewed',
      });

      const unlinkedReadRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/replies/unlinked-action`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ fromPhoneE164: '+919820001715', action: 'mark_read' }),
        }
      );
      assert.equal(unlinkedReadRes1710.status, 200);
      const replyAfterRead1710 = await getInboundReplyModel().findOne({ wamid: 'wamid_1710_unlinked' }).lean();
      assert.equal(replyAfterRead1710?.reviewStatus, 'dismissed');

      const assignWedRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/replies/assign-wedding`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ fromPhoneE164: '+919820001715', targetWeddingId: inhWedId178 }),
        }
      );
      assert.equal(assignWedRes1710.status, 200);
      const replyAfterAssign1710 = await getInboundReplyModel().findOne({ wamid: 'wamid_1710_unlinked' }).lean();
      assert.equal(replyAfterAssign1710?.needsWeddingTag, false);

      const unlinkedResolveRes1710 = await fetch(
        `${baseUrl}/planner/weddings/${inhWedId178}/replies/unlinked-action`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({ fromPhoneE164: '+919820001715', action: 'resolve' }),
        }
      );
      assert.equal(unlinkedResolveRes1710.status, 200);
      const replyAfterResolve1710 = await getInboundReplyModel().findOne({ wamid: 'wamid_1710_unlinked' }).lean();
      assert.equal(replyAfterResolve1710?.isUnlinkedNumber, false);

      console.log('✓ 17.10v. Phase 6 Planner Drawers, Ceremonies Validation, Automations, Crew Edit, Contacts & Chats verified');

      // 17.11v. Phase 7 Guest Portal `preserve` RSVP Mode & Staggered Travel + Host Dashboard Metrics & View-Only Access
      const hhCreateRes1711 = await fetch(`${baseUrl}/planner/weddings/${inhWedId178}/households`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          householdName: 'Agarwal Staggered 1711',
          salutation: 'Shri',
          primaryPhoneE164: '+919820001711',
          side: 'bride',
          guestOrigin: 'outstation',
          inviteScope: 'couple',
          invitedSeatCap: 2,
          members: [
            { fullName: 'Rakesh Agarwal', isAdult: true, phoneE164: '+919820001711' },
            { fullName: 'Ananya Agarwal', isAdult: true },
          ],
        }),
      });
      assert.equal(hhCreateRes1711.status, 201);
      const hh1711 = ((await hhCreateRes1711.json()) as any).household;
      const hh1711Id = String(hh1711._id);
      const m1Id1711 = String(hh1711.members[0]._id);
      const m2Id1711 = String(hh1711.members[1]._id);

      const { hashWeddingSecret: hashSecret1711 } = await import('../utils/cryptoUtils');
      const { signWeddingUserJwt: signJwt1711 } = await import('../middleware/weddingAuth');
      const guestTok1711 = 'guest_tok_1711_secret';
      await getGuestSessionModel().create({
        agencyId: inhWed178.agencyId,
        weddingId: inhWed178._id,
        householdId: hh1711._id,
        role: 'GUEST',
        deviceSessionId: 'dev-1711',
        verifiedVia: 'phone',
        verifiedIdentifier: '+919820001711',
        tokenHash: hashSecret1711(guestTok1711, 'guest_session_v1'),
        expiresAt: new Date(Date.now() + 86400000),
      });
      const guestCookie1711 = `wed_sid_${inhWedId178}=${guestTok1711}`;

      const maybeRes1711 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/rsvp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: guestCookie1711 },
          body: JSON.stringify({
            mode: 'maybe',
            memberUpdates: [
              { memberId: m1Id1711, attendingCeremonyIds: [], maybeCeremonyIds: [cer1710Id] },
              { memberId: m2Id1711, attendingCeremonyIds: [], maybeCeremonyIds: [cer1710Id] },
            ],
          }),
        }
      );
      assert.equal(maybeRes1711.status, 200);
      assert.equal(((await maybeRes1711.json()) as any).household.rsvpStatus, 'maybe');

      const preserveTravelRes1711 = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/rsvp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: guestCookie1711 },
          body: JSON.stringify({
            mode: 'preserve',
            earlyArrivalRequested: true,
            applyFirstTravelToAllMembers: false,
            memberUpdates: [
              {
                memberId: m1Id1711,
                travelLegs: [
                  {
                    direction: 'arrival',
                    mode: 'flight',
                    carrierCode: '6E-1711',
                    arrivalTime: new Date(Date.now() + 36 * 3600 * 1000).toISOString(),
                  },
                ],
              },
            ],
          }),
        }
      );
      assert.equal(preserveTravelRes1711.status, 200);
      const hhAfter1711 = await getHouseholdModel().findById(hh1711Id).lean();
      assert.equal(
        hhAfter1711?.rsvpStatus,
        'maybe',
        'mode: preserve must NOT clobber maybe RSVP back to confirmed on travel / early check-in save'
      );
      assert.equal(hhAfter1711?.earlyArrivalRequested, true);
      assert.equal(
        hhAfter1711?.members?.[0]?.ceremonyRsvps?.[0]?.status,
        'maybe',
        'mode: preserve must keep member ceremonyRsvps status intact'
      );
      assert.equal(hhAfter1711?.members?.[0]?.travelLegs?.length, 1);
      assert.equal(hhAfter1711?.members?.[0]?.travelLegs?.[0]?.carrierCode, '6E-1711');
      assert.equal(
        hhAfter1711?.members?.[1]?.travelLegs?.length || 0,
        0,
        'applyFirstTravelToAllMembers: false must preserve staggered per-member travel legs'
      );

      const plannerHostDashRes1711 = await fetch(
        `${baseUrl}/host/weddings/${inhWedId178}/dashboard?blessingsLimit=450`,
        { headers: { Cookie: plannerCookie } }
      );
      assert.equal(plannerHostDashRes1711.status, 200);
      const plannerHostDash1711 = (await plannerHostDashRes1711.json()) as any;
      assert.equal(typeof plannerHostDash1711.cateringBreakdown?.chauviharCount, 'number');
      assert.equal(typeof plannerHostDash1711.cateringBreakdown?.maybePax, 'number');
      assert.equal(typeof plannerHostDash1711.totalBlessingsCount, 'number');
      assert.ok(plannerHostDash1711.wedding?.hostPermissions, 'Host dashboard must return hostPermissions');
      assert.equal(typeof plannerHostDash1711.wedding?.myAccess, 'string');

      const viewHostUser1711 = await getWeddingUserModel().create({
        agencyId: inhWed178.agencyId,
        role: 'planner',
        agencyRole: 'admin',
        name: 'View Only Coordinator 1711',
        phoneE164: '+919820001712',
        allowedWeddingIds: [inhWed178._id],
        weddingPermissions: [{ weddingId: inhWed178._id, access: 'view' }],
        isActive: true,
      });
      const viewHostTok1711 = signJwt1711({
        userId: String(viewHostUser1711._id),
        agencyId: String(inhWed178.agencyId),
        role: 'planner',
        agencyRole: 'admin',
        allowedWeddingIds: [inhWedId178],
        weddingPermissions: [{ weddingId: inhWedId178, access: 'view' }],
        name: viewHostUser1711.name,
      });
      const viewHostDashRes1711 = await fetch(
        `${baseUrl}/host/weddings/${inhWedId178}/dashboard?blessingsLimit=450`,
        { headers: { Cookie: `wed_planner_sid=${viewHostTok1711}` } }
      );
      assert.equal(viewHostDashRes1711.status, 200);
      const viewHostDash1711 = (await viewHostDashRes1711.json()) as any;
      assert.equal(viewHostDash1711.wedding?.myAccess, 'view', 'User with view permission must receive myAccess=view');

      const previewHostTok1711 = signJwt1711({
        userId: String(viewHostUser1711._id),
        agencyId: String(inhWed178.agencyId),
        role: 'host',
        hostSide: 'both',
        allowedWeddingIds: [inhWedId178],
        isPreviewSession: true,
        name: 'Host Preview Session 1711',
      });
      const previewHostDashRes1711 = await fetch(
        `${baseUrl}/host/weddings/${inhWedId178}/dashboard`,
        { headers: { Cookie: `wed_host_sid=${previewHostTok1711}` } }
      );
      assert.equal(previewHostDashRes1711.status, 200);
      const previewHostDash1711 = (await previewHostDashRes1711.json()) as any;
      assert.equal(previewHostDash1711.wedding?.myAccess, 'view', 'Preview session host must receive myAccess=view');

      console.log('✓ 17.11v. Phase 7 Guest Portal preserve RSVP, Staggered Travel, Host Dashboard & View-Only Access verified');

      // --- 17.12v. Pre-Launch Hotfix Suite (5 Gaps at 085f3bf) ---
      console.log('17.12v. Verifying multi-dot filenames, WABA hijack guard, cross-household upload ownership, same-day venueTimezone cascade & decoupled /health...');

      // (a) Multi-dot filename sanitization (`download....jpg`) on Theme Artwork AND Guest Ticket
      const tinyJpg1712 = await sharp({
        create: { width: 16, height: 16, channels: 3, background: { r: 122, g: 20, b: 36 } },
      }).jpeg().toBuffer();
      const dotArtRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/theme-artwork/upload-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            slot: 'backdrop',
            fileName: 'download....jpg',
            mimeType: 'image/jpeg',
            fileSizeBytes: tinyJpg1712.length,
          }),
        }
      );
      assert.equal(dotArtRes.status, 200, 'download....jpg theme artwork upload-url must succeed');
      const dotArtJson = (await dotArtRes.json()) as any;
      assert.ok(!dotArtJson.storageKey.includes('..'), 'Sanitized storageKey must not contain consecutive dots');
      assert.ok(dotArtJson.storageKey.endsWith('download.jpg'), 'Sanitized storageKey must end with download.jpg');

      const dotArtUrlObj = new URL(dotArtJson.uploadUrl, baseUrl);
      const dotArtPut = await fetch(
        `http://127.0.0.1:${addr.port}${dotArtUrlObj.pathname}${dotArtUrlObj.search}`,
        { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: new Uint8Array(tinyJpg1712) }
      );
      assert.equal(dotArtPut.status, 200, 'Sanitized multi-dot theme artwork PUT must succeed');

      // (b) Cross-Vertical & Cross-Agency WABA phoneNumberId Hijack Guard (Audit A1)
      const TenantModel = (await import('../../core/tenant/Tenant')).default;
      const salonTenant1712 = await TenantModel.create({
        name: 'Frozen Salon 1712',
        slug: `frozen-salon-1712-${Date.now()}`,
        vertical: 'salon',
        channels: [
          {
            channelId: 'ch_salon_1712',
            label: 'Main Salon Line',
            wabaId: 'waba_salon_1712',
            phoneNumberId: 'pid_salon_owned_1712',
            displayPhoneNumber: '+919800001712',
            accessToken: 'enc_tok_1712',
          },
        ],
      });
      assert.ok(salonTenant1712._id);

      const hijackWabaCfgRes = await fetch(`${baseUrl}/planner/waba-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ mode: 'agency_waba', phoneNumberId: 'pid_salon_owned_1712', wabaId: 'waba_x' }),
      });
      assert.equal(hijackWabaCfgRes.status, 409, 'PATCH /waba-config must block Salon phoneNumberId with 409');
      assert.equal(((await hijackWabaCfgRes.json()) as any).code, 'WABA_NUMBER_IN_USE_BY_ANOTHER_VERTICAL');

      const hijackPoolRes = await fetch(`${baseUrl}/planner/waba-pool`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          label: 'Hijack',
          displayPhoneNumber: '+919800001712',
          phoneNumberId: 'pid_salon_owned_1712',
          wabaId: 'waba_x',
        }),
      });
      assert.equal(hijackPoolRes.status, 409, 'POST /waba-pool must block Salon phoneNumberId with 409');
      assert.equal(((await hijackPoolRes.json()) as any).code, 'WABA_NUMBER_IN_USE_BY_ANOTHER_VERTICAL');

      const hijackOverrideRes = await fetch(
        `${baseUrl}/planner/weddings/${String(realWedding._id)}/waba-override`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
          body: JSON.stringify({
            useAgencyDefault: false,
            phoneNumberId: 'pid_salon_owned_1712',
            wabaId: 'waba_x',
          }),
        }
      );
      assert.equal(hijackOverrideRes.status, 409, 'PATCH /waba-override must block Salon phoneNumberId with 409');
      assert.equal(((await hijackOverrideRes.json()) as any).code, 'WABA_NUMBER_IN_USE_BY_ANOTHER_VERTICAL');

      await getWeddingAgencyModel().create({
        name: 'Agency B 1712',
        slug: `agency-b-1712-${Date.now()}`,
        wabaConfig: {
          mode: 'agency_waba',
          phoneNumberId: 'pid_agency_b_1712',
          wabaId: 'waba_agency_b_1712',
          brandName: 'Agency B',
        },
      });
      const hijackAgencyRes = await fetch(`${baseUrl}/planner/waba-config`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({ mode: 'agency_waba', phoneNumberId: 'pid_agency_b_1712', wabaId: 'waba_b' }),
      });
      assert.equal(hijackAgencyRes.status, 409, 'PATCH /waba-config must block another agency phoneNumberId with 409');
      assert.equal(((await hijackAgencyRes.json()) as any).code, 'WABA_NUMBER_IN_USE_BY_ANOTHER_AGENCY');

      // (c) Same-Wedding Cross-Household Upload Ownership & Replay Guard (Audit P0-2)
      const [hhA1712, hhB1712] = await Household.insertMany([
        {
          agencyId: inhWed178.agencyId,
          weddingId: inhWed178._id,
          householdName: 'Household A 1712',
          accessToken: `hh-a-1712-${Date.now()}`,
          salutation: 'Shri',
          side: 'bride',
          primaryPhoneE164: '+919820017121',
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Guest A',
              salutation: 'Shri',
              phoneE164: '+919820017121',
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [cer1710Id],
            },
          ],
        },
        {
          agencyId: inhWed178.agencyId,
          weddingId: inhWed178._id,
          householdName: 'Household B 1712',
          accessToken: `hh-b-1712-${Date.now()}`,
          salutation: 'Shri',
          side: 'groom',
          primaryPhoneE164: '+919820017122',
          rsvpStatus: 'confirmed',
          members: [
            {
              fullName: 'Guest B',
              salutation: 'Shri',
              phoneE164: '+919820017122',
              isPrimary: true,
              ageGroup: 'adult',
              invitedCeremonyIds: [cer1710Id],
            },
          ],
        },
      ]);
      const mkGuestCookie1712 = async (hhDoc: any) => {
        const rawTok = `tok_1712_${String(hhDoc._id)}`;
        const cryptoUtil = await import('../utils/cryptoUtils');
        await getGuestSessionModel().create({
          agencyId: inhWed178.agencyId,
          weddingId: inhWed178._id,
          householdId: hhDoc._id,
          memberId: (hhDoc.members[0] as any)._id,
          role: 'GUEST',
          deviceSessionId: `dev-1712-${String(hhDoc._id)}`,
          verifiedVia: 'phone',
          verifiedIdentifier: hhDoc.primaryPhoneE164,
          tokenHash: cryptoUtil.hashWeddingSecret(rawTok, 'guest_session_v1'),
          expiresAt: new Date(Date.now() + 7 * 24 * 3600 * 1000),
        });
        return `wed_sid_${inhWedId178}=${rawTok}`;
      };
      const cookieA1712 = await mkGuestCookie1712(hhA1712);
      const cookieB1712 = await mkGuestCookie1712(hhB1712);

      const ticketSignA = (await (
        await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/upload-url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieA1712 },
          body: JSON.stringify({ category: 'travel_ticket', fileName: 'ticket....jpg', mimeType: 'image/jpeg', fileSizeBytes: tinyJpg1712.length }),
        })
      ).json()) as any;
      assert.ok(ticketSignA.storageKey.endsWith('ticket.jpg') && !ticketSignA.storageKey.includes('..'));

      const idSignA = (await (
        await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/upload-url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieA1712 },
          body: JSON.stringify({ category: 'id_doc', fileName: 'id-a.jpg', mimeType: 'image/jpeg', fileSizeBytes: tinyJpg1712.length }),
        })
      ).json()) as any;

      const mediaSignA = (await (
        await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/upload-url`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: cookieA1712 },
          body: JSON.stringify({ category: 'guest_cam', fileName: 'cam-a.jpg', mimeType: 'image/jpeg', fileSizeBytes: tinyJpg1712.length }),
        })
      ).json()) as any;

      // Household B tries to steal/attach Household A's keys in the SAME wedding
      const stealTicketRes = await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieB1712 },
        body: JSON.stringify({ storageKey: ticketSignA.storageKey, fileName: 'ticket.jpg', mimeType: 'image/jpeg' }),
      });
      assert.equal(stealTicketRes.status, 403, 'Household B attaching Household A ticket must return 403');
      assert.equal(((await stealTicketRes.json()) as any).code, 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH');

      const stealIdRes = await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/member-docs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieB1712 },
        body: JSON.stringify({ memberId: String((hhB1712.members[0] as any)._id), idDocKey: idSignA.storageKey, consentAccepted: true }),
      });
      assert.equal(stealIdRes.status, 403, 'Household B attaching Household A ID proof must return 403');
      assert.equal(((await stealIdRes.json()) as any).code, 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH');

      const stealMediaRes = await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieB1712 },
        body: JSON.stringify({ storageKey: mediaSignA.storageKey, mimeType: 'image/jpeg' }),
      });
      assert.equal(stealMediaRes.status, 403, 'Household B attaching Household A guest_cam media must return 403');
      assert.equal(((await stealMediaRes.json()) as any).code, 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH');

      // Household A commits its own ticket key -> 201, then replay -> 403
      const ownTicketCommitRes = await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA1712 },
        body: JSON.stringify({ storageKey: ticketSignA.storageKey, fileName: 'ticket.jpg', mimeType: 'image/jpeg' }),
      });
      assert.equal(ownTicketCommitRes.status, 201, 'Household A committing own ticket must succeed');

      const replayTicketRes = await fetch(`${baseUrl}/guest/portal/${encodeURIComponent(inhWed178.subdomainSlug)}/me/tickets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieA1712 },
        body: JSON.stringify({ storageKey: ticketSignA.storageKey, fileName: 'ticket.jpg', mimeType: 'image/jpeg' }),
      });
      assert.equal(replayTicketRes.status, 403, 'Replaying consumed ticket storageKey must return 403');
      assert.equal(((await replayTicketRes.json()) as any).code, 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH');

      // (d) Same-Calendar-Day Boundary strictly in `wedding.venueTimezone` (IST vs UTC midnight crossing)
      const tzWed1712 = await Wedding.create({
        agencyId,
        title: 'Timezone Midnight Test Wedding',
        coupleNames: { partner1: 'Meera', partner2: 'Dev' },
        subdomainSlug: `tz-midnight-1712-${Date.now()}`,
        startDate: new Date('2027-02-10T04:30:00.000Z'),
        endDate: new Date('2027-02-12T18:00:00.000Z'),
        venueCity: 'Udaipur',
        venueTimezone: 'Asia/Kolkata',
        isDemo: false,
        status: 'active',
        themePresetKey: 'royal_rajasthani',
        baseThemeTokens: demoWedding!.baseThemeTokens,
        postWeddingThemeTokens: demoWedding!.postWeddingThemeTokens,
        toneCopy: demoWedding!.toneCopy,
      });
      const c2200Ist = await Ceremony.create({
        agencyId,
        weddingId: tzWed1712._id,
        title: 'Night Sangeet 22:00 IST',
        phaseKey: 'sangeet',
        sortOrder: 1,
        startTime: new Date('2027-02-10T16:30:00.000Z'), // 22:00 IST (Day 1)
        endTime: new Date('2027-02-10T17:30:00.000Z'),
        venueName: 'Darbar Hall',
        themeTokens: tzWed1712.baseThemeTokens,
      });
      const c2330Ist = await Ceremony.create({
        agencyId,
        weddingId: tzWed1712._id,
        title: 'After Party 23:30 IST',
        phaseKey: 'reception',
        sortOrder: 2,
        startTime: new Date('2027-02-10T18:00:00.000Z'), // 23:30 IST (SAME IST Day 1)
        endTime: new Date('2027-02-10T18:45:00.000Z'),
        venueName: 'Pool Terrace',
        themeTokens: tzWed1712.baseThemeTokens,
      });
      const c0030NextIst = await Ceremony.create({
        agencyId,
        weddingId: tzWed1712._id,
        title: 'Midnight Toast 00:30 IST Next Day',
        phaseKey: 'reception',
        sortOrder: 3,
        startTime: new Date('2027-02-10T19:00:00.000Z'), // 00:30 IST Feb 11 (NEXT IST Day, SAME UTC date!)
        endTime: new Date('2027-02-10T20:00:00.000Z'),
        venueName: 'Rooftop Lounge',
        themeTokens: tzWed1712.baseThemeTokens,
      });
      const c2330Orig = c2330Ist.startTime.getTime();
      const c0030Orig = c0030NextIst.startTime.getTime();
      await applyPlannerCeremonyOverride({
        agencyId,
        weddingId: String(tzWed1712._id),
        ceremonyId: String(c2200Ist._id),
        action: 'delay',
        delayMinutes: 20,
        shiftLaterCeremonies: true,
        actorUserId: plannerAuth.user.userId,
        actorName: plannerAuth.user.name,
      });
      const c2330After = (await Ceremony.findById(c2330Ist._id).lean())!;
      const c0030After = (await Ceremony.findById(c0030NextIst._id).lean())!;
      assert.equal(c2330After.startTime.getTime() - c2330Orig, 20 * 60 * 1000, '23:30 IST same-day ceremony must shift +20m');
      assert.equal(c0030After.startTime.getTime(), c0030Orig, '00:30 IST next-day ceremony (same UTC date!) must stay untouched');

      // (e) Global `/health` decoupled from dedicated `WEDDING_MONGO_URI` vs `/api/wedding/health` returning 503
      const prevWeddingMongoUri = process.env.WEDDING_MONGO_URI;
      try {
        process.env.WEDDING_MONGO_URI = 'mongodb://127.0.0.1:27999/tharo_wedding_os';
        let healthStatus = 0;
        let healthBody: any = null;
        const mockRes: any = {
          status(code: number) {
            healthStatus = code;
            return this;
          },
          json(body: any) {
            healthBody = body;
            return this;
          },
        };
        handleHealthCheck({} as any, mockRes);
        assert.equal(
          healthStatus,
          200,
          `Global /health must stay 200 when only dedicated Wedding DB is disconnected (readyState=${mongoose.connection.readyState}, body=${JSON.stringify(healthBody)})`
        );
        assert.equal(healthBody?.weddingDb?.status, 'degraded');
        assert.equal(healthBody?.weddingDb?.dedicatedPool, true);

        const wedHealthDegRes = await fetch(`${baseUrl}/health`);
        assert.equal(wedHealthDegRes.status, 503, '/api/wedding/health must return 503 when dedicated Wedding DB is disconnected');
        const wedHealthDegJson = (await wedHealthDegRes.json()) as any;
        assert.equal(wedHealthDegJson?.weddingDb?.status, 'degraded');
        assert.equal(wedHealthDegJson?.weddingDb?.dedicatedPool, true);
      } finally {
        if (prevWeddingMongoUri === undefined) {
          delete process.env.WEDDING_MONGO_URI;
        } else {
          process.env.WEDDING_MONGO_URI = prevWeddingMongoUri;
        }
      }
      const wedHealthOkRes = await fetch(`${baseUrl}/health`);
      assert.equal(wedHealthOkRes.status, 200, '/api/wedding/health must return 200 when Wedding DB is healthy');
      assert.equal(((await wedHealthOkRes.json()) as any)?.weddingDb?.status, 'ok');

      console.log('✓ 17.12v. Pre-Launch Hotfix Suite (Multi-Dot Sanitizer, WABA Hijack Guard, Upload Ownership, Same-Day Timezone Cascade & Decoupled Health) verified');
    } finally {
      httpServer.close();
    }

    console.log('\nALL 13 PHASE 1.5 STRESS TEST SUITES + ENTRY 024 & ENTRY 025 + SLICE 1.1–4.1.5 + PHASES 6–7 SUITES PASSED SUCCESSFULLY (ZERO FAILURES).');
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('STRESS TEST FAILED:', err);
  process.exit(1);
});
