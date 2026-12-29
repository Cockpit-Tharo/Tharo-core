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
import { processWeddingInboundWebhook } from '../services/inboundReplyService';
import { createCrewPass } from '../services/pickupClusterService';
import {
  getWeddingMetaGraphBaseUrl,
  getWeddingMetaGraphVersion,
} from '../adapters/messaging/MetaWhatsAppWeddingAdapter';
import {
  acquireWeddingMetaPace,
  computeCoexHeartbeat,
  incrementWeddingMonthlyServiceReplyCount,
  runDailyHostDigestSweep,
} from '../services/messagingOrchestrator';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getWeddingUserModel from '../models/WeddingUser';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getTravelBatchModel from '../models/TravelBatch';
import getRoomModel from '../models/Room';
import getMessageJobModel from '../models/MessageJob';
import getCrewSyncReceiptModel from '../models/CrewSyncReceipt';
import getInboundReplyModel from '../models/InboundReply';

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
  return { status: res.status, data, setCookies: res.headers.getSetCookie?.() || [] };
}

async function main() {
  console.log(
    '=== THARO WEDDING OS — PHASE 8.1 SUITE 21v (META 2026 3-TIER SENDER, COEX RESILIENCE & ROLE DISPATCH) ==='
  );
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';

  // 1. Assert Meta Graph Version Compliance (zero v20.0 - v26.0 stale versions)
  const originalGraphEnv = process.env.META_GRAPH_API_VERSION;
  delete process.env.META_GRAPH_API_VERSION;
  const defaultVer = getWeddingMetaGraphVersion();
  assert.equal(defaultVer, 'v27.0', 'Default Meta Graph API version should be v27.0');
  assert.ok(!/v2[0-6]\.0/.test(defaultVer), 'Meta Graph version must never use deprecated v20.0-v26.0');
  assert.ok(getWeddingMetaGraphBaseUrl().endsWith('/v27.0'));
  if (originalGraphEnv) process.env.META_GRAPH_API_VERSION = originalGraphEnv;

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    // 2. Bootstrap Agency + Planner + Entitlements
    const otp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820810001',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp.challengeId,
      code: otp.devPreviewCode!,
      agencyName: 'Shaadi CoEx Studios',
      name: 'Aditi Planner',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_81_${Date.now()}`,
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

      // 3. Check Initial Launchpad & Dismiss Persistence
      const initAgencyRes = await httpJson(baseUrl, 'GET', '/planner/agency', { Cookie: plannerCookie });
      assert.equal(initAgencyRes.status, 200);
      assert.equal(initAgencyRes.data.launchpad.hasConfiguredWaba, false);
      assert.equal(initAgencyRes.data.launchpad.hasRealWedding, false);
      assert.equal(initAgencyRes.data.launchpad.launchpadDismissed, false);

      const dismissRes = await httpJson(
        baseUrl,
        'PATCH',
        '/planner/agency',
        { Cookie: plannerCookie },
        { launchpadDismissed: true }
      );
      assert.equal(dismissRes.status, 200);
      const afterDismissAgency = await httpJson(baseUrl, 'GET', '/planner/agency', {
        Cookie: plannerCookie,
      });
      assert.equal(afterDismissAgency.data.launchpad.launchpadDismissed, true);

      // 4. Create Client Wedding + Ceremonies + Households + Rooms + Batches + Both-Side Hosts
      const wedRes = await httpJson(
        baseUrl,
        'POST',
        '/planner/weddings',
        { Cookie: plannerCookie },
        {
          title: 'Aanya & Rohan Jaipur',
          partner1: 'Aanya',
          partner2: 'Rohan',
          venueCity: 'Jaipur',
          venueName: 'Rambagh Palace',
          venueCountry: 'IN',
          venueTimezone: 'Asia/Kolkata',
          startDate: new Date(Date.now() + 2 * 86400000).toISOString(),
          endDate: new Date(Date.now() + 5 * 86400000).toISOString(),
          autoSeedCeremonies: false,
        }
      );
      assert.equal(wedRes.status, 201);
      const weddingId = String(wedRes.data.wedding._id);
      const slug = String(wedRes.data.wedding.subdomainSlug);

      const Wedding = getWeddingModelDef();
      await Wedding.updateOne(
        { _id: weddingId },
        {
          $set: {
            hostSideIsolation: true,
            hostPermissions: {
              canOverrideCeremonies: false,
              canSendBroadcasts: true,
              canApproveThemes: true,
              canModerateMoments: true,
              canManageGuestRequests: true,
            },
          },
        }
      );

      const baseThemeTokens = wedRes.data.wedding.baseThemeTokens;
      const Ceremony = getCeremonyModel();
      const [cerUpcoming, cerEnded] = await Promise.all([
        Ceremony.create({
          agencyId,
          weddingId,
          title: 'Sangeet Night',
          phaseKey: 'sangeet',
          sortOrder: 1,
          startTime: new Date(Date.now() + 36 * 3600 * 1000),
          endTime: new Date(Date.now() + 42 * 3600 * 1000),
          isPrivate: false,
          venueName: 'Lawns',
          state: 'scheduled',
          themeTokens: baseThemeTokens,
        }),
        Ceremony.create({
          agencyId,
          weddingId,
          title: 'Welcome Lunch (Ended)',
          phaseKey: 'custom',
          sortOrder: 0,
          startTime: new Date(Date.now() - 10 * 3600 * 1000),
          endTime: new Date(Date.now() - 6 * 3600 * 1000),
          isPrivate: false,
          venueName: 'Courtyard',
          state: 'completed',
          themeTokens: baseThemeTokens,
        }),
      ]);

      const Household = getHouseholdModel();
      const [hhBride, hhGroom] = await Promise.all([
        Household.create({
          agencyId,
          weddingId,
          householdName: 'Sharma Family',
          accessToken: 'sharma-81v',
          familyInviteCode: 'SHA81V',
          salutation: 'Mrs. & Mr.',
          primaryPhoneE164: '+919820810011',
          side: 'bride',
          rsvpStatus: 'confirmed',
          inviteScope: 'named_only',
          invitedSeatCap: 3,
          members: [
            {
              fullName: 'Meera Sharma',
              phoneE164: '+919820810011',
              isPrimary: true,
              ageGroup: 'adult',
              dietaryTags: ['jain'],
              invitedCeremonyIds: [cerUpcoming._id],
              ceremonyRsvps: [{ ceremonyId: cerUpcoming._id, status: 'attending' }],
              travelLegs: [
                {
                  direction: 'arrival',
                  mode: 'flight',
                  carrierCode: 'AI-491',
                  scheduledTime: new Date(Date.now() + 2 * 3600 * 1000),
                },
              ],
            },
            {
              fullName: 'Rajesh Sharma',
              ageGroup: 'adult',
              dietaryTags: ['pure_veg'],
              invitedCeremonyIds: [cerUpcoming._id],
              ceremonyRsvps: [{ ceremonyId: cerUpcoming._id, status: 'attending' }],
              travelLegs: [],
            },
          ],
        }),
        Household.create({
          agencyId,
          weddingId,
          householdName: 'Malhotra Family',
          accessToken: 'malhotra-81v',
          familyInviteCode: 'MAL81V',
          salutation: 'Mrs. & Mr.',
          primaryPhoneE164: '+919820810022',
          side: 'groom',
          rsvpStatus: 'confirmed',
          inviteScope: 'couple',
          invitedSeatCap: 2,
          members: [
            {
              fullName: 'Vikram Malhotra',
              phoneE164: '+919820810022',
              isPrimary: true,
              ageGroup: 'adult',
              dietaryTags: ['non_veg'],
              invitedCeremonyIds: [cerUpcoming._id],
              ceremonyRsvps: [{ ceremonyId: cerUpcoming._id, status: 'attending' }],
              travelLegs: [],
            },
          ],
        }),
      ]);

      const Room = getRoomModel();
      await Room.create({
        agencyId,
        weddingId,
        hotelName: 'Rambagh Palace',
        roomNumber: '101',
        category: 'suite',
        capacity: 2,
        assignedHouseholdId: hhBride._id,
        visibility: 'published',
      });

      const TravelBatch = getTravelBatchModel();
      const batch1 = await TravelBatch.create({
        agencyId,
        weddingId,
        direction: 'arrival',
        batchLabel: 'Airport Wave 1',
        vehicleLabel: 'Innova Crysta #1',
        vehicleType: 'suv',
        capacity: 6,
        pickupGate: 'Jaipur Airport Terminal 2',
        windowStart: new Date(Date.now() + 2 * 3600 * 1000),
        windowEnd: new Date(Date.now() + 4 * 3600 * 1000),
        driverName: 'Ramesh Ji',
        driverPhoneE164: '+919820819999',
        memberStops: [
          {
            householdId: hhBride._id,
            memberId: hhBride.members[0]._id,
            travelLegId: hhBride.members[0].travelLegs[0]._id,
            memberName: 'Meera Sharma',
            householdName: hhBride.householdName,
          },
        ],
      });

      const WeddingUser = getWeddingUserModel();
      const [hostBride, hostGroom] = await Promise.all([
        WeddingUser.create({
          agencyId,
          name: 'Sunita Bride Mom',
          phoneE164: '+919820810101',
          role: 'host',
          hostSide: 'bride',
          allowedWeddingIds: [weddingId],
          weddingPermissions: [{ weddingId, access: 'edit' }],
          isActive: true,
        }),
        WeddingUser.create({
          agencyId,
          name: 'Harish Groom Dad',
          phoneE164: '+919820810202',
          role: 'host',
          hostSide: 'groom',
          allowedWeddingIds: [weddingId],
          weddingPermissions: [{ weddingId, access: 'edit' }],
          isActive: true,
        }),
      ]);

      // 5. Mode 3 (CoEx) Guards & Pace Ceiling vs Mode 2 (Pure Cloud API) Profile/Name & Pool Detach
      const assignCoexRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/waba-override`,
        { Cookie: plannerCookie },
        {
          useAgencyDefault: false,
          senderMode: 'host_coex',
          label: 'CoEx Host Phone',
          wabaId: 'waba_coex_81',
          phoneNumberId: 'coex_pid_81',
          displayPhoneNumber: '+919820810888',
          coExEnabled: true,
        }
      );
      assert.equal(assignCoexRes.status, 200);

      const blockedProfile = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/sender-profile`,
        { Cookie: plannerCookie },
        { about: 'Not allowed on CoEx' }
      );
      assert.equal(blockedProfile.status, 403);
      assert.equal(blockedProfile.data.code, 'COEX_PROFILE_MANAGED_IN_PHONE_APP');

      const blockedName = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/sender-display-name`,
        { Cookie: plannerCookie },
        { displayName: 'Blocked CoEx Name' }
      );
      assert.equal(blockedName.status, 403);
      assert.equal(blockedName.data.code, 'COEX_DISPLAY_NAME_MANAGED_IN_PHONE_APP');

      const coexPace = await acquireWeddingMetaPace('coex_pid_81', 50, { isCoex: true });
      const cloudPace = await acquireWeddingMetaPace('cloud_pid_81', 50, { isCoex: false });
      assert.equal(coexPace.rateCapMps, 15, 'CoEx must enforce safe 15 mps ceiling');
      assert.equal(cloudPace.rateCapMps, 68, 'Cloud API should support high-throughput pacing');

      // Heartbeat threshold tests (<11 ok, 11-12 warning, >=13 urgent)
      const now = new Date();
      assert.equal(
        computeCoexHeartbeat(new Date(now.getTime() - 5 * 86400000), null, now).coexHeartbeatLevel,
        'ok'
      );
      assert.equal(
        computeCoexHeartbeat(new Date(now.getTime() - 11.5 * 86400000), null, now).coexHeartbeatLevel,
        'warning'
      );
      assert.equal(
        computeCoexHeartbeat(new Date(now.getTime() - 13.5 * 86400000), null, now).coexHeartbeatLevel,
        'urgent'
      );

      // Switch to Mode 2 Dedicated Pure Cloud API
      const assignCloudRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/waba-override`,
        { Cookie: plannerCookie },
        {
          useAgencyDefault: false,
          senderMode: 'dedicated_cloud_api',
          label: 'Wedding SIM Cloud #1',
          wabaId: 'waba_cloud_81',
          phoneNumberId: 'cloud_pid_81',
          displayPhoneNumber: '+919820810999',
          coExEnabled: false,
        }
      );
      assert.equal(assignCloudRes.status, 200);

      const cloudProfileRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/sender-profile`,
        { Cookie: plannerCookie },
        { about: 'Welcome to Aanya & Rohan Wedding Concierge', description: 'Jaipur Luxury Desk' }
      );
      assert.equal(cloudProfileRes.status, 200);

      const cloudNameRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/sender-display-name`,
        { Cookie: plannerCookie },
        { displayName: 'Aanya & Rohan byShaadiCoEx' }
      );
      assert.equal(cloudNameRes.status, 200);
      assert.equal(cloudNameRes.data.pendingDisplayName, 'Aanya & Rohan byShaadiCoEx');
      assert.equal(cloudNameRes.data.newNameStatus, 'PENDING_REVIEW');

      // Portfolio messaging limit & display name approval webhooks
      await processWeddingInboundWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba_cloud_81',
            changes: [
              {
                field: 'business_capability_update',
                value: {
                  metadata: { phone_number_id: 'cloud_pid_81' },
                  whatsapp_business_manager_messaging_limit: 'TIER_10K',
                },
              },
              {
                field: 'phone_number_name_update',
                value: {
                  metadata: { phone_number_id: 'cloud_pid_81' },
                  decision: 'APPROVED',
                  requested_verified_name: 'Aanya & Rohan byShaadiCoEx',
                },
              },
            ],
          },
        ],
      });

      const wedAfterHooks = await Wedding.findById(weddingId).lean();
      assert.equal(wedAfterHooks?.wabaOverride?.portfolioMessagingLimit, 'TIER_10K');
      assert.equal(wedAfterHooks?.wabaOverride?.nameStatus, 'APPROVED');
      assert.ok(wedAfterHooks?.wabaOverride?.displayNameApprovedAt);

      // Increment Monthly 1,000 Free Service Reply Counter & Check Rollover
      const reply1 = await incrementWeddingMonthlyServiceReplyCount({
        agencyId,
        weddingId,
        phoneNumberId: 'cloud_pid_81',
        now: new Date('2026-12-10T10:00:00Z'),
      });
      assert.equal(reply1.count, 1);
      assert.equal(reply1.freeLimit, 1000);
      const reply2 = await incrementWeddingMonthlyServiceReplyCount({
        agencyId,
        weddingId,
        phoneNumberId: 'cloud_pid_81',
        now: new Date('2027-01-02T10:00:00Z'),
      });
      assert.equal(reply2.count, 1, 'Monthly free service reply counter must reset on new UTC month');

      // Detach Pure Cloud SIM to Reusable Agency Pool
      const detachRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/waba-override`,
        { Cookie: plannerCookie },
        { detachToPool: true, useAgencyDefault: true }
      );
      assert.equal(detachRes.status, 200);
      const agencyAfterDetach = await getWeddingAgencyModel().findById(agencyId).lean();
      assert.ok(
        (agencyAfterDetach?.wabaPool || []).some((p) => p.phoneNumberId === 'cloud_pid_81'),
        'Detached Pure Cloud SIM must be added to reusable agency wabaPool'
      );

      // Re-attach Cloud SIM for Webhook Offboarded / Reconnected Pause & Resume Verification
      await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/waba-override`,
        { Cookie: plannerCookie },
        {
          useAgencyDefault: false,
          senderMode: 'dedicated_cloud_api',
          wabaId: 'waba_cloud_81',
          phoneNumberId: 'cloud_pid_81',
          displayPhoneNumber: '+919820810999',
        }
      );

      // 6. ACCOUNT_OFFBOARDED / ACCOUNT_RECONNECTED & smb_message_echoes
      const MessageJob = getMessageJobModel();
      const [jobUpcoming, jobEnded] = await Promise.all([
        MessageJob.create({
          agencyId,
          weddingId,
          ceremonyId: cerUpcoming._id,
          householdId: hhBride._id,
          recipientPhoneE164: '+919820810011',
          recipientName: 'Meera Sharma',
          idempotencyKey: `job_up_${Date.now()}`,
          triggerType: 'auto',
          autoStage: 'prep_t2h',
          templateCategory: 'utility_template',
          resolvedBody: 'Upcoming Sangeet update',
          scheduledFor: new Date(Date.now() + 3600 * 1000),
          status: 'queued',
        }),
        MessageJob.create({
          agencyId,
          weddingId,
          ceremonyId: cerEnded._id,
          householdId: hhBride._id,
          recipientPhoneE164: '+919820810011',
          recipientName: 'Meera Sharma',
          idempotencyKey: `job_end_${Date.now()}`,
          triggerType: 'auto',
          autoStage: 'prep_t2h',
          templateCategory: 'utility_template',
          resolvedBody: 'Ended ceremony update',
          scheduledFor: new Date(Date.now() + 3600 * 1000),
          status: 'queued',
        }),
      ]);

      await processWeddingInboundWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba_cloud_81',
            changes: [
              {
                field: 'account_update',
                value: {
                  event: 'ACCOUNT_OFFBOARDED',
                  phone_number: '+919820810999',
                  metadata: { phone_number_id: 'cloud_pid_81' },
                },
              },
            ],
          },
        ],
      });

      const wedOff = await Wedding.findById(weddingId).lean();
      assert.equal(wedOff?.wabaOverride?.connectionStatus, 'offboarded_reconnecting');
      const [offUp, offEnd] = await Promise.all([
        MessageJob.findById(jobUpcoming._id).lean(),
        MessageJob.findById(jobEnded._id).lean(),
      ]);
      assert.equal(offUp?.status, 'paused_sender_offboarded');
      assert.equal(offEnd?.status, 'paused_sender_offboarded');

      await processWeddingInboundWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba_cloud_81',
            changes: [
              {
                field: 'account_update',
                value: {
                  event: 'ACCOUNT_RECONNECTED',
                  phone_number: '+919820810999',
                  metadata: { phone_number_id: 'cloud_pid_81' },
                },
              },
            ],
          },
        ],
      });

      const wedRec = await Wedding.findById(weddingId).lean();
      assert.equal(wedRec?.wabaOverride?.connectionStatus, 'connected');
      const [recUp, recEnd] = await Promise.all([
        MessageJob.findById(jobUpcoming._id).lean(),
        MessageJob.findById(jobEnded._id).lean(),
      ]);
      assert.equal(recUp?.status, 'queued', 'Upcoming ceremony job must auto-resume on reconnect');
      assert.equal(
        recEnd?.status,
        'paused_sender_offboarded',
        'Ended ceremony jobs must stay paused on reconnect'
      );

      // CoEx smb_message_echoes: guest phone logs echo without altering lastInboundReplyAt; unknown personal chat ignored
      const InboundReply = getInboundReplyModel();
      const hhBrideBeforeEcho = await Household.findById(hhBride._id).lean();
      await processWeddingInboundWebhook({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba_cloud_81',
            changes: [
              {
                field: 'smb_message_echoes',
                value: {
                  metadata: { phone_number_id: 'cloud_pid_81' },
                  message_echoes: [
                    {
                      id: 'wamid.coex.guest.81',
                      from: '919820810999',
                      to: '919820810011',
                      timestamp: String(Math.floor(Date.now() / 1000)),
                      type: 'text',
                      text: { body: 'Namaste Meera ji, driver details shared!' },
                    },
                    {
                      id: 'wamid.coex.personal.81',
                      from: '919820810999',
                      to: '919899999888',
                      timestamp: String(Math.floor(Date.now() / 1000)),
                      type: 'text',
                      text: { body: 'Pick up groceries on way home' },
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      const loggedGuestEcho = await MessageJob.findOne({ idempotencyKey: 'coex:wamid.coex.guest.81' }).lean();
      assert.ok(loggedGuestEcho, 'Guest household CoEx echo should be logged in timeline');
      const personalEcho = await MessageJob.findOne({ idempotencyKey: 'coex:wamid.coex.personal.81' }).lean();
      assert.equal(personalEcho, null, 'Personal non-wedding echo must be ignored completely');
      const personalInbound = await InboundReply.findOne({ fromPhoneE164: '+919899999888' }).lean();
      assert.equal(personalInbound, null);
      const hhBrideAfterEcho = await Household.findById(hhBride._id).lean();
      assert.equal(
        String(hhBrideAfterEcho?.lastInboundAt || ''),
        String(hhBrideBeforeEcho?.lastInboundAt || ''),
        'CoEx echo must never alter 24h lastInboundAt window'
      );

      // 7. Host 1-Tap Magic Link (Strict HOST Role, Never Escalates to Planner, Revocable)
      const hostsListRes = await httpJson(baseUrl, 'GET', `/planner/weddings/${weddingId}/hosts`, {
        Cookie: plannerCookie,
      });
      assert.equal(hostsListRes.status, 200);
      assert.equal(hostsListRes.data.hosts.length, 2);
      assert.equal(hostsListRes.data.hosts[0].hasActiveMagicLink, false);

      const magicIssueRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${weddingId}/hosts/${String(hostBride._id)}/magic-link`,
        { Cookie: plannerCookie },
        { ttlHours: 72 }
      );
      assert.equal(magicIssueRes.status, 200);
      assert.ok(magicIssueRes.data.magicToken);
      assert.ok(String(magicIssueRes.data.hostPath).includes('/host?magic='));

      const magicLoginRes = await httpJson(
        baseUrl,
        'POST',
        `/${slug}/host/magic-login`,
        {},
        { magicToken: magicIssueRes.data.magicToken }
      );
      assert.equal(magicLoginRes.status, 200);
      assert.equal(magicLoginRes.data.role, 'HOST');
      assert.equal(magicLoginRes.data.hostSide, 'bride');

      const hostSidCookie = magicLoginRes.setCookies.find((c) => c.startsWith('wed_host_sid='));
      const plannerCookieAttempt = magicLoginRes.setCookies.find((c) => c.startsWith('wed_planner_sid='));
      assert.ok(hostSidCookie, 'Magic link must issue wed_host_sid cookie');
      assert.equal(plannerCookieAttempt, undefined, 'Host magic link must NEVER issue planner session cookie');

      const hostCookiePair = hostSidCookie.split(';')[0];
      const hostDashRes = await httpJson(baseUrl, 'GET', `/host/weddings/${weddingId}/dashboard`, {
        Cookie: hostCookiePair,
      });
      assert.equal(hostDashRes.status, 200);
      assert.equal(hostDashRes.data.households.length, 1, 'Bride host must see strictly bride households when isolated');
      assert.equal(hostDashRes.data.households[0].householdName, 'Sharma Family');
      assert.equal(hostDashRes.data.senderStatus.monthlyFreeServiceLimit, 1000);

      const escalatedPlannerCall = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${weddingId}/hosts`,
        { Cookie: hostCookiePair }
      );
      assert.ok(
        escalatedPlannerCall.status === 401 || escalatedPlannerCall.status === 403,
        'Host magic cookie must strictly be rejected on planner routes'
      );

      // Revoke Magic Link -> next redeem returns 401
      const revokeMagicRes = await httpJson(
        baseUrl,
        'DELETE',
        `/planner/weddings/${weddingId}/hosts/${String(hostBride._id)}/magic-link`,
        { Cookie: plannerCookie }
      );
      assert.equal(revokeMagicRes.status, 200);
      const revokedRedeem = await httpJson(
        baseUrl,
        'POST',
        `/${slug}/host/magic-login`,
        {},
        { magicToken: magicIssueRes.data.magicToken }
      );
      assert.equal(revokedRedeem.status, 401, 'Revoked magic link must fail with 401');

      // 8. Daily Host Digest (Side Isolation + Zero-Delta Skip)
      const cfgDigestRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/host-digest`,
        { Cookie: plannerCookie },
        { enabled: true, digestTime: '20:00' }
      );
      assert.equal(cfgDigestRes.status, 200);

      const digestRun1 = await runDailyHostDigestSweep(new Date(), { weddingId, force: true });
      assert.equal(digestRun1.digestsQueued, 2, 'Should queue isolated digest for both bride & groom hosts');

      const digestJobs = await MessageJob.find({
        weddingId,
        autoStage: 'host_daily_digest',
      }).lean();
      assert.equal(digestJobs.length, 2);
      const digestRun2 = await runDailyHostDigestSweep(new Date(), { weddingId, force: true });
      assert.equal(digestRun2.digestsQueued, 0, 'Zero-delta repeat sweep must skip');
      assert.equal(digestRun2.skippedZeroDelta, 2, 'Both isolated host sides should report zero-delta skip');

      // 9. Zero-PII Vendor Snapshots (Caterer T-24h)
      const snapCfgRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/vendor-snapshots/config`,
        { Cookie: plannerCookie },
        {
          catererPhoneE164: '+919820810777',
          catererT24Enabled: true,
          catererT6Enabled: true,
          hotelDeskSnapshotsEnabled: true,
        }
      );
      assert.equal(snapCfgRes.status, 200);

      const snapSendRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${weddingId}/vendor-snapshots/send`,
        { Cookie: plannerCookie },
        { target: 'caterer_t24' }
      );
      assert.equal(snapSendRes.status, 200);

      const vendorJob = await MessageJob.findOne({
        weddingId,
        autoStage: 'vendor_snapshot',
      }).lean();
      assert.ok(vendorJob, 'Vendor snapshot job should be created');
      assert.ok(!String(vendorJob!.resolvedBody || '').includes('Meera Sharma'), 'Zero PII in vendor snapshot');
      assert.ok(!String(vendorJob!.resolvedBody || '').includes('9820810011'), 'No guest phone in vendor snapshot');

      // 10. Crew Pass WhatsApp Briefing + Crew "Driver Waiting" (Online, Dedup, Offline Sync & Scope 403)
      const [airportPassOut, gatePassOut] = await Promise.all([
        createCrewPass({
          agencyId,
          weddingId,
          createdByRole: 'planner',
          createdByUserId: plannerAuth.user.userId,
          role: 'airport_desk',
          label: 'Jaipur Airport Desk',
          phone: '+919820810333',
          pin: '2468',
          pinRequired: true,
          assignedBatchIds: [String(batch1._id)],
        }),
        createCrewPass({
          agencyId,
          weddingId,
          createdByRole: 'planner',
          createdByUserId: plannerAuth.user.userId,
          role: 'ceremony_runner',
          label: 'Main Ceremony Runner',
          pin: '1357',
          pinRequired: true,
        }),
      ]);

      const briefRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${weddingId}/crew-passes/${String(airportPassOut.pass._id)}/send-briefing`,
        { Cookie: plannerCookie },
        { pin: '2468' }
      );
      assert.equal(briefRes.status, 200);
      assert.equal(briefRes.data.sent, true);
      assert.ok(String(briefRes.data.waMeUrl).includes('wa.me/'));

      const airToken = airportPassOut.pass.passToken;
      const gateToken = gatePassOut.pass.passToken;

      const gateForbiddenPing = await httpJson(
        baseUrl,
        'POST',
        `/crew/${gateToken}/arrivals/${String(hhBride._id)}/driver-waiting`,
        {},
        { pin: '1357', driverName: 'Denied Driver' }
      );
      assert.equal(gateForbiddenPing.status, 403);
      assert.equal(gateForbiddenPing.data.code, 'CREW_ROLE_FORBIDDEN');

      const outOfScopePing = await httpJson(
        baseUrl,
        'POST',
        `/crew/${airToken}/arrivals/${String(hhGroom._id)}/driver-waiting`,
        {},
        { pin: '2468', driverName: 'Out Of Scope Driver' }
      );
      assert.equal(outOfScopePing.status, 403, 'Scoped airport desk must not ping unscoped family');

      const validPingRes = await httpJson(
        baseUrl,
        'POST',
        `/crew/${airToken}/arrivals/${String(hhBride._id)}/driver-waiting`,
        {},
        {
          pin: '2468',
          clientActionId: 'drv_online_1',
          driverName: 'Ramesh Ji',
          vehicleLabel: 'Innova Crysta #1',
          gateNote: 'Exit Gate 2 · Pillar 4',
        }
      );
      assert.equal(validPingRes.status, 200);
      assert.equal(validPingRes.data.sent, true);
      assert.equal(validPingRes.data.recipientCount, 1);
      assert.equal(validPingRes.data.deduped, false);

      const dupPingRes = await httpJson(
        baseUrl,
        'POST',
        `/crew/${airToken}/arrivals/${String(hhBride._id)}/driver-waiting`,
        {},
        {
          pin: '2468',
          clientActionId: 'drv_online_1',
          driverName: 'Ramesh Ji',
        }
      );
      assert.equal(dupPingRes.status, 200);
      assert.equal(dupPingRes.data.deduped, true);

      // Offline Sync `driver_waiting_ping` + idempotent replay
      const syncDriverRes1 = await httpJson(
        baseUrl,
        'POST',
        `/crew/${airToken}/sync`,
        {},
        {
          pin: '2468',
          actions: [
            {
              clientActionId: 'drv_offline_81',
              actionType: 'driver_waiting_ping',
              targetId: String(hhBride._id),
              expectedVersion: 1,
              clientTimestamp: new Date().toISOString(),
              driverName: 'Suresh Ji',
              vehicleLabel: 'Tempo A',
              gateNote: 'Terminal 2 Gate A',
            },
          ],
        }
      );
      assert.equal(syncDriverRes1.status, 200);
      assert.equal(syncDriverRes1.data.results[0].status, 'applied');

      const syncDriverRes2 = await httpJson(
        baseUrl,
        'POST',
        `/crew/${airToken}/sync`,
        {},
        {
          pin: '2468',
          actions: [
            {
              clientActionId: 'drv_offline_81',
              actionType: 'driver_waiting_ping',
              targetId: String(hhBride._id),
              expectedVersion: 1,
              clientTimestamp: new Date().toISOString(),
            },
          ],
        }
      );
      assert.equal(syncDriverRes2.status, 200);
      assert.equal(syncDriverRes2.data.results[0].status, 'deduped');

      const receiptCount = await getCrewSyncReceiptModel().countDocuments({
        weddingId,
        clientActionId: { $in: ['drv_online_1', 'drv_offline_81'] },
      });
      assert.equal(receiptCount, 2);

      // 11. Table QR Post-Upload Gallery Opt-In (Validation + Dedup)
      const qrTokenRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${weddingId}/table-qr`,
        { Cookie: plannerCookie },
        { enabled: true }
      );
      assert.equal(qrTokenRes.status, 200);
      const qrToken = String(qrTokenRes.data.tableQrToken || '');
      assert.ok(qrToken);

      const badOptIn = await httpJson(
        baseUrl,
        'POST',
        `/${slug}/table-qr/gallery-opt-in`,
        {},
        { token: qrToken, phone: '12', guestName: 'Invalid' }
      );
      assert.equal(badOptIn.status, 400);

      const goodOptIn1 = await httpJson(
        baseUrl,
        'POST',
        `/${slug}/table-qr/gallery-opt-in`,
        {},
        { token: qrToken, phone: '9820810555', guestName: 'Priya Table 4' }
      );
      assert.equal(goodOptIn1.status, 200);

      const dupOptIn = await httpJson(
        baseUrl,
        'POST',
        `/${slug}/table-qr/gallery-opt-in`,
        {},
        { token: qrToken, phone: '+919820810555', guestName: 'Priya Table 4' }
      );
      assert.equal(dupOptIn.status, 200);

      const wedOptInCheck = await Wedding.findById(weddingId).lean();
      assert.equal((wedOptInCheck?.galleryOptInPhones || []).length, 1);
      assert.equal(wedOptInCheck?.galleryOptInPhones?.[0]?.phoneE164, '+919820810555');

      console.log('✅ PHASE 8.1 SUITE 21v PASSED — ALL ASSERTIONS VERIFIED');
    } finally {
      httpServer.close();
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('❌ PHASE 8.1 SUITE 21v FAILED:', err);
  process.exit(1);
});
