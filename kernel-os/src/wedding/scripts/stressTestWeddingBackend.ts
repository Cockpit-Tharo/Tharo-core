import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import {
  requestWeddingOtp,
  verifyPlannerOrHostOtp,
  verifyGuestOtpAndIssueSession,
  inviteHostToWedding,
} from '../services/authService';
import { applyInternalEntitlementUpdate, assertCanCreateWedding } from '../services/entitlementService';
import { assertWeddingVisibleForRole, ensureSystemPresetsSeeded, getAgencyDemoVisibility } from '../services/demoWeddingSeeder';
import { stageHouseholdSpreadsheetImport, commitStagedHouseholds, submitGuestRsvp, computeWeddingCateringSummary, generateSafeOperationalExport } from '../services/householdImportExportService';
import { applyPlannerCeremonyOverride, approveHostESignProof, buildHouseholdIcsCalendar, resolvePortalCeremonyStateForHousehold } from '../services/ceremonyStateService';
import { autoSuggestRoomAllotment, bulkGenerateHotelRooms, publishAssignedRooms, swapAssignedRooms } from '../services/roomAllocatorService';
import { autoClusterArrivalBatches, createCrewPass, syncOfflineCrewActions } from '../services/pickupClusterService';
import { dispatchDueWeddingMessageJobs, isHouseholdEligibleForCeremonyJob, previewCustomGroupDispatch, queueCustomGroupDispatch, queueWeddingInviteCampaign } from '../services/messagingOrchestrator';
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

async function main() {
  console.log('=== THARO WEDDING OS — 150-GUEST END-TO-END BACKEND STRESS TEST ===');
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';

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

    const startDate = new Date(Date.now() + 2 * 24 * 3600 * 1000);
    const endDate = new Date(Date.now() + 5 * 24 * 3600 * 1000);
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

    // Verify Demo Guardrail #2: Demo automatically hides once real active wedding exists!
    const visDuring = await getAgencyDemoVisibility(agencyId);
    assert.equal(visDuring.demoVisible, false);
    assert.equal(visDuring.reason, 'AUTO_HIDDEN_LIVE_WEDDING_RUNNING');
    await assert.rejects(
      () => assertWeddingVisibleForRole(demoWedding!, 'planner'),
      (err: any) => err.code === 'DEMO_AUTO_HIDDEN'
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
        startTime: new Date(startDate.getTime() + 4 * 3600 * 1000),
        endTime: new Date(startDate.getTime() + 7 * 3600 * 1000),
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
        startTime: new Date(startDate.getTime() + 12 * 3600 * 1000),
        endTime: new Date(startDate.getTime() + 16 * 3600 * 1000),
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

    // Pin private Haldi
    await applyPlannerCeremonyOverride({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(haldi._id),
      action: 'pin',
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

    // Test +45m Cascade Delay
    const beforeMehendiStart = ceremonies[1].startTime.getTime();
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
    assert.equal(delayRes.shiftedCeremonyIds.length, 4);
    const mehendiAfter = await Ceremony.findById(ceremonies[1]._id).lean();
    assert.equal(mehendiAfter!.startTime.getTime() - beforeMehendiStart, 45 * 60 * 1000);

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

    const zipOut = await buildCeremonyZipArchive({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(ceremonies[2]._id),
    });
    assert.equal(zipOut.status, 'ready');
    assert.equal(zipOut.cached, false);

    const zipCached = await buildCeremonyZipArchive({
      agencyId,
      weddingId: String(realWedding._id),
      ceremonyId: String(ceremonies[2]._id),
    });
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

    const sweepReminder = await runWeddingRetentionSweep(new Date());
    assert.equal(sweepReminder.idRemindersSent, 1);
    assert.equal(sweepReminder.idPurgedCount, 0);

    // At Day +6 post-wedding: sensitive IDs purge fast, while gallery photos remain live!
    const sweepIdPurge = await runWeddingRetentionSweep(new Date(Date.now() + 3 * 24 * 3600 * 1000));
    assert.equal(sweepIdPurge.idPurgedCount, 1);
    assert.equal(sweepIdPurge.galleryPurgedCount, 0);

    const afterIdPurge = await Wedding.findById(realWedding._id).lean();
    assert.ok(afterIdPurge!.retentionState.idPurgedAt);
    assert.equal(afterIdPurge!.retentionState.mediaPurgedAt, null);
    assert.equal(await getMediaPostModel().countDocuments({ weddingId: realWedding._id }), 1);

    // At Day +46 post-wedding: gallery media purges & wedding archives cleanly
    const sweepGalleryPurge = await runWeddingRetentionSweep(new Date(Date.now() + 43 * 24 * 3600 * 1000));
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
      assert.equal(hostSlugOtpData.rolePreview, 'HOST');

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
      assert.equal(crewOtpData.rolePreview, 'CREW');
      assert.equal(crewOtpData.defaultRoute, '/priyawedspravin/crew');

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
      const adminUpsertRes = await fetch(`${baseUrl}/admin/theme-presets`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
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
      assert.equal(mvOtpJson.rolePreview, 'MOMENTS_VIEWER');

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
      const zipAllowed = await fetch(
        `${baseUrl}/guest/portal/priyawedspravin/me/ceremony-zip/${String(receptionCeremony._id)}`,
        { headers: { Cookie: recCookie } }
      );
      assert.equal(zipAllowed.status, 200, 'Invited household must access ceremony-zip');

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
    } finally {
      httpServer.close();
    }

    console.log('\nALL 13 PHASE 1.5 STRESS TEST SUITES PASSED SUCCESSFULLY (150+ GUESTS, ZERO FAILURES).');
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('STRESS TEST FAILED:', err);
  process.exit(1);
});
