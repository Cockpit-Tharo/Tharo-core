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
import { WEDDING_STARTER_WORKFLOWS } from '../services/weddingWorkflowCatalog';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getMessageJobModel from '../models/MessageJob';
import getRoomModel from '../models/Room';
import getWeddingModelDef from '../models/Wedding';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingWorkflowModel from '../models/WeddingWorkflow';
import getWeddingWorkflowRunModel from '../models/WeddingWorkflowRun';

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

const DAYTIME_IST_ISO = '2026-12-23T06:00:00Z'; // 11:30 IST
const QUIET_NIGHT_IST_ISO = '2026-12-23T17:30:00Z'; // 23:00 IST

async function main() {
  console.log(
    '=== THARO WEDDING OS — PHASE 8.2B SUITE 26v (VISUAL AUTOMATE WORKFLOW CANVAS & DAG ENGINE) ==='
  );
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const [getWeddingAgencyModel, getWeddingUserModel] = await Promise.all([
      import('../models/Agency').then((m) => m.default),
      import('../models/WeddingUser').then((m) => m.default),
    ]);
    const [seedAgencyA, seedAgencyB] = await Promise.all([
      getWeddingAgencyModel().create({
        name: 'Utsav Canvas Studio A',
        slug: `utsav-canvas-a-${Date.now()}`,
      }),
      getWeddingAgencyModel().create({
        name: 'Cross Agency B',
        slug: `cross-agency-b-${Date.now()}`,
      }),
    ]);
    await Promise.all([
      getWeddingUserModel().create({
        agencyId: seedAgencyA._id,
        role: 'planner',
        agencyRole: 'super_admin',
        name: 'Meera Lead Planner',
        phoneE164: '+919820826001',
        isActive: true,
      }),
      getWeddingUserModel().create({
        agencyId: seedAgencyB._id,
        role: 'planner',
        agencyRole: 'super_admin',
        name: 'Vikram Rival Planner',
        phoneE164: '+919820826999',
        isActive: true,
      }),
    ]);

    const otpA = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820826001',
      identifierType: 'phone',
    });
    const plannerAuthA = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otpA.challengeId,
      code: otpA.devPreviewCode!,
      agencyName: 'Utsav Canvas Studio A',
      name: 'Meera Lead Planner',
    });
    const agencyAId = plannerAuthA.user.agencyId;

    const otpB = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820826999',
      identifierType: 'phone',
    });
    const plannerAuthB = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otpB.challengeId,
      code: otpB.devPreviewCode!,
      agencyName: 'Cross Agency B',
      name: 'Vikram Rival Planner',
    });
    const agencyBId = plannerAuthB.user.agencyId;

    await Promise.all([
      applyInternalEntitlementUpdate({
        agencyId: agencyAId,
        idempotencyKey: `ent_82b_a_${Date.now()}`,
        planType: 'pro_agency',
        maxActiveWeddings: 10,
        addEventCredits: 5,
      }),
      applyInternalEntitlementUpdate({
        agencyId: agencyBId,
        idempotencyKey: `ent_82b_b_${Date.now()}`,
        planType: 'pro_agency',
        maxActiveWeddings: 10,
        addEventCredits: 5,
      }),
    ]);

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
      const plannerCookieA = `wed_planner_sid=${plannerAuthA.token}`;
      const plannerCookieB = `wed_planner_sid=${plannerAuthB.token}`;

      const [wedResA, wedResB] = await Promise.all([
        httpJson(
          baseUrl,
          'POST',
          '/planner/weddings',
          { Cookie: plannerCookieA },
          {
            title: 'Tara & Kabir Udaipur',
            partner1: 'Tara',
            partner2: 'Kabir',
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
          { Cookie: plannerCookieA },
          {
            title: 'Diya & Aarav Goa',
            partner1: 'Diya',
            partner2: 'Aarav',
            venueCity: 'Goa',
            venueName: 'Taj Aguada',
            venueCountry: 'IN',
            venueTimezone: 'Asia/Kolkata',
            startDate: new Date('2027-01-12T10:00:00Z').toISOString(),
            endDate: new Date('2027-01-14T18:00:00Z').toISOString(),
            autoSeedCeremonies: false,
          }
        ),
      ]);
      assert.equal(wedResA.status, 201);
      assert.equal(wedResB.status, 201);
      const wedA = wedResA.data.wedding;
      const wedAId = String(wedA._id);
      const wedBId = String(wedResB.data.wedding._id);

      // Seed Wedding B private ceremony to verify cross-wedding ceremonyId validation rejection
      const Ceremony = getCeremonyModel();
      const [cerPrivateA, cerOtherB] = await Promise.all([
        Ceremony.create({
          agencyId: agencyAId,
          weddingId: wedAId,
          title: 'Private Family Phoolon Ki Holi',
          phaseKey: 'haldi',
          sortOrder: 1,
          startTime: new Date('2026-12-27T06:00:00Z'),
          endTime: new Date('2026-12-27T09:00:00Z'),
          isPrivate: true,
          venueName: 'Hidden Courtyard Wing #7',
          dressCode: 'Marigold Yellow',
          state: 'scheduled',
          themeTokens: wedA.baseThemeTokens,
        }),
        Ceremony.create({
          agencyId: agencyAId,
          weddingId: wedBId,
          title: 'Goa Sundowner',
          phaseKey: 'sangeet',
          sortOrder: 1,
          startTime: new Date('2027-01-12T11:00:00Z'),
          endTime: new Date('2027-01-12T16:00:00Z'),
          venueName: 'Fort Beach Lawn',
          state: 'scheduled',
          themeTokens: wedResB.data.wedding.baseThemeTokens,
        }),
      ]);

      // Seed Households + Rooms + Hosts + View-Only Planner
      const Household = getHouseholdModel();
      const [hhPendingValid, hhPendingOptOut, hhConfirmedInvited, hhConfirmedUninvited] =
        await Promise.all([
          Household.create({
            agencyId: agencyAId,
            weddingId: wedAId,
            householdName: 'Agarwal Pending Family',
            accessToken: 'agarwal-82b',
            familyInviteCode: 'AGA82B',
            salutation: 'Shri',
            primaryPhoneE164: '+919820826101',
            side: 'bride',
            rsvpStatus: 'pending',
            guestOrigin: 'outstation',
            pipoChatMode: 'pipo',
            members: [
              {
                fullName: 'Ramesh Agarwal',
                phoneE164: '+919820826101',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [cerPrivateA._id],
                ceremonyRsvps: [{ ceremonyId: cerPrivateA._id, status: 'pending' }],
                travelLegs: [],
              },
            ],
          }),
          Household.create({
            agencyId: agencyAId,
            weddingId: wedAId,
            householdName: 'OptOut Pending Family',
            accessToken: 'optout-82b',
            familyInviteCode: 'OPT82B',
            salutation: 'Mrs.',
            primaryPhoneE164: '+919820826102',
            whatsappOptOut: true,
            side: 'groom',
            rsvpStatus: 'pending',
            members: [
              {
                fullName: 'Suman Verma',
                phoneE164: '+919820826102',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [cerPrivateA._id],
                ceremonyRsvps: [{ ceremonyId: cerPrivateA._id, status: 'pending' }],
                travelLegs: [],
              },
            ],
          }),
          Household.create({
            agencyId: agencyAId,
            weddingId: wedAId,
            householdName: 'Sharma Confirmed Suite',
            accessToken: 'sharma-82b',
            familyInviteCode: 'SHA82B',
            salutation: 'Dr.',
            primaryPhoneE164: '+919820826103',
            side: 'bride',
            rsvpStatus: 'confirmed',
            guestOrigin: 'outstation',
            needsRoom: 'yes',
            pipoChatMode: 'pipo',
            members: [
              {
                fullName: 'Arjun Sharma',
                phoneE164: '+919820826103',
                isPrimary: true,
                ageGroup: 'adult',
                invitedCeremonyIds: [cerPrivateA._id],
                ceremonyRsvps: [{ ceremonyId: cerPrivateA._id, status: 'attending' }],
                travelLegs: [],
              },
            ],
          }),
          Household.create({
            agencyId: agencyAId,
            weddingId: wedAId,
            householdName: 'Goyal Uninvited Reception',
            accessToken: 'goyal-82b',
            familyInviteCode: 'GOY82B',
            salutation: 'Mr.',
            primaryPhoneE164: '+919820826104',
            side: 'groom',
            rsvpStatus: 'confirmed',
            members: [
              {
                fullName: 'Nitin Goyal',
                phoneE164: '+919820826104',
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
        agencyId: agencyAId,
        weddingId: wedAId,
        hotelName: 'Taj Lake Palace',
        roomNumber: '204',
        category: 'suite',
        capacity: 2,
        assignedHouseholdId: hhConfirmedInvited._id,
        visibility: 'draft_assigned',
      });

      const WeddingUser = getWeddingUserModel();
      await Promise.all([
        WeddingUser.create({
          agencyId: agencyAId,
          role: 'host',
          hostSide: 'bride',
          name: 'Bride Father Host',
          phoneE164: '+919820826201',
          allowedWeddingIds: [wedA._id],
          preferredLocale: 'en',
          isActive: true,
        }),
        WeddingUser.create({
          agencyId: agencyAId,
          role: 'planner',
          agencyRole: 'admin',
          name: 'View Only Coordinator',
          phoneE164: '+919820826301',
          allowedWeddingIds: [wedA._id],
          weddingPermissions: [
            {
              weddingId: wedA._id,
              access: 'view',
              weddingRole: 'view_only',
            },
          ],
          preferredLocale: 'en',
          isActive: true,
        }),
      ]);

      const otpViewOnly = await requestWeddingOtp({
        purpose: 'planner_auth',
        identifier: '9820826301',
        identifierType: 'phone',
      });
      const viewOnlyAuth = await verifyPlannerOrHostOtp({
        role: 'planner',
        challengeId: otpViewOnly.challengeId,
        code: otpViewOnly.devPreviewCode!,
      });
      const viewOnlyCookie = `wed_planner_sid=${viewOnlyAuth.token}`;

      // ── 1. GET /workflows + Clone all 8 Starter Flows ────────────────────────
      const listInitial = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA }
      );
      assert.equal(listInitial.status, 200);
      assert.equal(listInitial.data.starterFlows.length, 7, 'Must expose all 7 active Wedding starter flows');
      assert.equal(listInitial.data.nodeCatalog.length, 16, 'Must expose all 16 Wedding workflow nodes');

      const clonedByKey = new Map<string, any>();
      for (const starter of WEDDING_STARTER_WORKFLOWS) {
        const cloneRes = await httpJson(
          baseUrl,
          'POST',
          `/planner/weddings/${wedAId}/workflows`,
          { Cookie: plannerCookieA },
          { starterKey: starter.starterKey }
        );
        assert.equal(cloneRes.status, 201, `Starter ${starter.starterKey} must clone cleanly`);
        assert.equal(cloneRes.data.validation.valid, true);
        assert.equal(String(cloneRes.data.workflow.agencyId), String(agencyAId));
        assert.equal(String(cloneRes.data.workflow.weddingId), String(wedAId));
        assert.equal(cloneRes.data.workflow.isStarterClone, true);
        assert.equal(cloneRes.data.workflow.starterKey, starter.starterKey);
        clonedByKey.set(starter.starterKey, cloneRes.data.workflow);
      }

      const listWedB = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedBId}/workflows`,
        { Cookie: plannerCookieA }
      );
      assert.equal(listWedB.status, 200);
      assert.equal(listWedB.data.workflows.length, 0, 'Wedding B must remain isolated with 0 workflows');

      // ── 2. DAG & Security Validator Tests ───────────────────────────────────
      // 2a. Cycle detection
      const cycleRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        {
          name: 'Cycle Test',
          nodes: [
            {
              id: 't1',
              type: 'trigger_rsvp_updated',
              category: 'trigger',
              label: 'Trigger',
              position: { x: 40, y: 120 },
              data: {},
            },
            {
              id: 'a1',
              type: 'logic_wait_delay',
              category: 'logic',
              label: 'Step A',
              position: { x: 300, y: 120 },
              data: {},
            },
            {
              id: 'b1',
              type: 'action_notify_planner_or_crew',
              category: 'action',
              label: 'Step B',
              position: { x: 560, y: 120 },
              data: { message: 'Loop' },
            },
          ],
          edges: [
            { id: 'e1', source: 't1', target: 'a1' },
            { id: 'e2', source: 'a1', target: 'b1' },
            { id: 'e3', source: 'b1', target: 'a1' },
          ],
        }
      );
      assert.equal(cycleRes.status, 400);
      assert.equal(cycleRes.data.code, 'WORKFLOW_CYCLE_DETECTED');

      // 2b. Zero triggers
      const noTrigRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        {
          name: 'No Trigger',
          nodes: [
            {
              id: 'a1',
              type: 'action_notify_planner_or_crew',
              category: 'action',
              label: 'Alert',
              position: { x: 100, y: 100 },
              data: {},
            },
          ],
          edges: [],
        }
      );
      assert.equal(noTrigRes.status, 400);
      assert.equal(noTrigRes.data.code, 'TRIGGER_REQUIRED');

      // 2c. Multiple triggers
      const twoTrigRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        {
          name: 'Two Triggers',
          nodes: [
            {
              id: 't1',
              type: 'trigger_rsvp_updated',
              category: 'trigger',
              label: 'T1',
              position: { x: 80, y: 80 },
              data: {},
            },
            {
              id: 't2',
              type: 'trigger_room_revealed',
              category: 'trigger',
              label: 'T2',
              position: { x: 80, y: 240 },
              data: {},
            },
          ],
          edges: [],
        }
      );
      assert.equal(twoTrigRes.status, 400);
      assert.equal(twoTrigRes.data.code, 'MULTIPLE_TRIGGERS_NOT_ALLOWED');

      // 2d. > 40 nodes cap
      const oversizedNodes = [
        {
          id: 't_over',
          type: 'trigger_rsvp_updated',
          category: 'trigger',
          label: 'Trigger',
          position: { x: 40, y: 40 },
          data: {},
        },
        ...Array.from({ length: 40 }).map((_, idx) => ({
          id: `n_over_${idx}`,
          type: 'logic_wait_delay',
          category: 'logic',
          label: `Wait ${idx}`,
          position: { x: 100 + idx * 10, y: 100 },
          data: {},
        })),
      ];
      const overCapRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        { name: 'Over 40 Nodes', nodes: oversizedNodes, edges: [] }
      );
      assert.equal(overCapRes.status, 400);
      assert.equal(overCapRes.data.code, 'WORKFLOW_NODE_LIMIT_EXCEEDED');

      // 2e. Cross-wedding ceremonyId rejected
      const crossCerRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        {
          name: 'Cross Wedding Ceremony',
          nodes: [
            {
              id: 't_cross',
              type: 'trigger_ceremony_offset',
              category: 'trigger',
              label: 'Other Wedding Cer',
              position: { x: 80, y: 120 },
              data: { ceremonyId: String(cerOtherB._id) },
            },
          ],
          edges: [],
        }
      );
      assert.equal(crossCerRes.status, 400);
      assert.equal(crossCerRes.data.code, 'INVALID_CEREMONY_SCOPE');

      // 2f. SSRF webhook URLs rejected
      for (const badUrl of [
        'http://127.0.0.1:8080/hook',
        'http://169.254.169.254/latest/meta-data/',
      ]) {
        const ssrfRes = await httpJson(
          baseUrl,
          'POST',
          `/planner/weddings/${wedAId}/workflows`,
          { Cookie: plannerCookieA },
          {
            name: 'SSRF Hook',
            nodes: [
              {
                id: 't_ssrf',
                type: 'trigger_rsvp_updated',
                category: 'trigger',
                label: 'Trigger',
                position: { x: 80, y: 120 },
                data: {},
              },
              {
                id: 'w_ssrf',
                type: 'action_http_webhook',
                category: 'action',
                label: 'Hook',
                position: { x: 380, y: 120 },
                data: { url: badUrl },
              },
            ],
            edges: [{ id: 'e_ssrf', source: 't_ssrf', target: 'w_ssrf' }],
          }
        );
        assert.equal(ssrfRes.status, 400, `SSRF URL ${badUrl} must be blocked`);
        assert.equal(ssrfRes.data.code, 'UNSAFE_WEBHOOK_URL');
      }

      // 2g. Orphan node warning check via POST /:workflowId/validate
      const rsvpWf = clonedByKey.get('starter_rsvp_gentle_chaser');
      const orphanValRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}/validate`,
        { Cookie: plannerCookieA },
        {
          nodes: [
            ...rsvpWf.nodes,
            {
              id: 'orphan_1',
              type: 'action_notify_planner_or_crew',
              category: 'action',
              label: 'Disconnected Alert',
              position: { x: 500, y: 380 },
              data: { message: 'Orphan' },
            },
          ],
          edges: rsvpWf.edges,
        }
      );
      assert.equal(orphanValRes.status, 200);
      assert.equal(orphanValRes.data.valid, true);
      assert.ok(
        orphanValRes.data.warnings.some((w: any) => w.code === 'ORPHAN_NODE_DISCONNECTED'),
        'Disconnected node must return ORPHAN_NODE_DISCONNECTED warning'
      );

      // ── 3. DAG Branching + DB Mutations + Permanent Pipo Human Handoff ───────
      const branchWfRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        {
          name: 'RSVP Branch Tag & Human Handoff',
          category: 'rsvp',
          nodes: [
            {
              id: 't_branch',
              type: 'trigger_rsvp_updated',
              category: 'trigger',
              label: 'RSVP Updated',
              position: { x: 60, y: 180 },
              data: { rsvpFilter: 'any' },
            },
            {
              id: 'if_branch',
              type: 'logic_if_branch',
              category: 'logic',
              label: 'If Pending RSVP',
              position: { x: 340, y: 180 },
              data: { conditionRule: 'rsvp_is', expectedValue: 'pending' },
            },
            {
              id: 'act_true_tag',
              type: 'action_update_household_tag',
              category: 'action',
              label: 'Tag Pending Followup',
              position: { x: 680, y: 80 },
              data: { operation: 'add_tag', tag: 'Pending Followup' },
            },
            {
              id: 'act_false_human',
              type: 'action_set_pipo_mode',
              category: 'action',
              label: 'Permanent Human Handoff',
              position: { x: 680, y: 280 },
              data: { mode: 'human', reason: 'VIP Confirmed Concierge Handoff' },
            },
          ],
          edges: [
            { id: 'eb1', source: 't_branch', sourceHandle: 'default', target: 'if_branch' },
            { id: 'eb2', source: 'if_branch', sourceHandle: 'true', target: 'act_true_tag', label: 'True' },
            { id: 'eb3', source: 'if_branch', sourceHandle: 'false', target: 'act_false_human', label: 'False' },
          ],
        }
      );
      assert.equal(branchWfRes.status, 201);
      const branchWf = branchWfRes.data.workflow;

      // 3a. Dry Run first: zero DB mutations and zero MessageJobs
      const MessageJob = getMessageJobModel();
      const jobsBeforeDry = await MessageJob.countDocuments({ weddingId: wedAId });
      const dryRunRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${branchWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'dry_run',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
        }
      );
      assert.equal(dryRunRes.status, 200);
      assert.ok(dryRunRes.data.nodeTraces.length >= 3, 'Dry run must return nodeTraces');
      const hhConfAfterDry = await Household.findById(hhConfirmedInvited._id).lean();
      assert.equal(hhConfAfterDry?.pipoChatMode, 'pipo', 'Dry run must NOT mutate pipoChatMode');
      assert.equal(
        await MessageJob.countDocuments({ weddingId: wedAId }),
        jobsBeforeDry,
        'Dry run must NOT create MessageJobs'
      );

      // 3b. Live run on pending household -> True branch adds tag
      const runTrueRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${branchWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhPendingValid._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'branch_true_w1',
        }
      );
      assert.equal(runTrueRes.status, 200);
      assert.ok(runTrueRes.data.nodeTraces.some((t: any) => t.nodeId === 'act_true_tag' && t.status === 'passed'));
      assert.ok(!runTrueRes.data.nodeTraces.some((t: any) => t.nodeId === 'act_false_human'));
      const hhPendAfterTrue = await Household.findById(hhPendingValid._id).lean();
      assert.ok(
        (hhPendAfterTrue?.customTags || []).includes('Pending Followup'),
        'True branch must add customTag'
      );

      // 3c. Live run on confirmed household -> False branch switches Pipo to permanent human
      const runFalseRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${branchWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'branch_false_w1',
        }
      );
      assert.equal(runFalseRes.status, 200);
      assert.ok(runFalseRes.data.nodeTraces.some((t: any) => t.nodeId === 'act_false_human' && t.status === 'passed'));
      assert.ok(!runFalseRes.data.nodeTraces.some((t: any) => t.nodeId === 'act_true_tag'));
      const hhConfAfterFalse = await Household.findById(hhConfirmedInvited._id).lean();
      assert.equal(hhConfAfterFalse?.pipoChatMode, 'human', 'False branch must permanently hand off to Human');
      assert.ok(hhConfAfterFalse?.pipoHandedOffAt);

      const WorkflowRun = getWeddingWorkflowRunModel();
      const persistedRun = await WorkflowRun.findById(runFalseRes.data.run._id).lean();
      assert.ok(persistedRun && persistedRun.nodeTraces.length >= 3, 'WorkflowRun must persist nodeTraces');

      // ── 4. Safety & Privacy Guards ──────────────────────────────────────────
      // 4a. Opt-out guard
      const optOutRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhPendingOptOut._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'optout_w1',
        }
      );
      assert.equal(optOutRun.status, 200);
      assert.equal(optOutRun.data.sentCount, 0);
      assert.ok(optOutRun.data.nodeTraces.some((t: any) => t.skipReason === 'opted_out'));

      // 4b. Quiet Hours guard (23:00 IST)
      const quietRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhPendingValid._id),
          nowIso: QUIET_NIGHT_IST_ISO,
          runWindowKey: 'quiet_w1',
        }
      );
      assert.equal(quietRun.status, 200);
      assert.equal(quietRun.data.sentCount, 0);
      assert.ok(quietRun.data.nodeTraces.some((t: any) => t.skipReason === 'quiet_hours'));

      // 4c. Room visibility guard (`draft_assigned` -> skipped -> `published` -> sent)
      const roomWf = clonedByKey.get('starter_room_reveal_alert');
      const roomBlockedRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${roomWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'room_block_w1',
        }
      );
      assert.equal(roomBlockedRun.status, 200);
      assert.equal(roomBlockedRun.data.sentCount, 0);
      assert.ok(roomBlockedRun.data.nodeTraces.some((t: any) => t.skipReason === 'room_visibility_off'));

      await Room.updateOne({ _id: draftRoom._id }, { $set: { visibility: 'published' } });
      const roomAllowedRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${roomWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'room_allow_w1',
        }
      );
      assert.equal(roomAllowedRun.status, 200);
      assert.equal(roomAllowedRun.data.sentCount, 1);

      // 4d. Private ceremony uninvited skip + venue masking on invited household
      const cerWf = clonedByKey.get('starter_ceremony_briefing');
      const cerUpdatedNodes = cerWf.nodes.map((n: any) =>
        n.type === 'logic_audience_filter'
          ? n
          : {
              ...n,
              data: { ...(n.data || {}), ceremonyId: String(cerPrivateA._id) },
            }
      );
      await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/workflows/${cerWf._id}`,
        { Cookie: plannerCookieA },
        { nodes: cerUpdatedNodes }
      );

      const uninvitedRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${cerWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedUninvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'priv_uninv_w1',
        }
      );
      assert.equal(uninvitedRun.status, 200);
      assert.equal(uninvitedRun.data.sentCount, 0);
      assert.ok(uninvitedRun.data.nodeTraces.some((t: any) => t.skipReason === 'uninvited_ceremony'));

      const invitedRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${cerWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'priv_inv_w1',
        }
      );
      assert.equal(invitedRun.status, 200);
      assert.equal(invitedRun.data.sentCount, 1);
      const maskedJob = await MessageJob.findOne({
        weddingId: wedAId,
        householdId: hhConfirmedInvited._id,
        idempotencyKey: { $regex: 'priv_inv_w1' },
      }).lean();
      assert.ok(maskedJob, 'Invited private ceremony message job must be created');
      assert.ok(!String(maskedJob?.resolvedBody || '').includes('Hidden Courtyard Wing #7'));
      assert.ok(
        String(maskedJob?.resolvedBody || '').includes('Shared after confirmation inside your invite'),
        'Private ceremony message must mask exact venue location'
      );

      // [RETIRED-PHASE-5] starter_daily_host_digest removed from starter flows; verify post-wedding thank-you starter
      const Wedding = getWeddingModelDef();
      await Wedding.updateOne({ _id: wedAId }, { $set: { hostSideIsolation: true } });
      const thankYouWf = clonedByKey.get('starter_post_wedding_thank_you');
      const thankYouRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${thankYouWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'dry_run',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'thanks_w1',
        }
      );
      assert.equal(thankYouRun.status, 200);
      assert.ok(thankYouRun.data.nodeTraces.length >= 2);

      // 4f. Sender offboarded guard
      await Wedding.updateOne(
        { _id: wedAId },
        {
          $set: {
            'wabaOverride.useAgencyDefault': false,
            'wabaOverride.senderMode': 'host_coex',
            'wabaOverride.phoneNumberId': 'offboarded_82b',
            'wabaOverride.connectionStatus': 'offboarded_reconnecting',
          },
        }
      );
      const offboardedRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhPendingValid._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'offboard_w1',
        }
      );
      assert.equal(offboardedRun.status, 200);
      assert.equal(offboardedRun.data.sentCount, 0);
      assert.ok(offboardedRun.data.nodeTraces.some((t: any) => t.skipReason === 'sender_offboarded'));

      // Restore sender connection for subsequent checks
      await Wedding.updateOne(
        { _id: wedAId },
        { $set: { 'wabaOverride.connectionStatus': 'connected' } }
      );

      // 4g. Post-Wedding Album URL guard (`missing_album_url` -> URL added -> sent)
      // Construct a clean direct album workflow so `hhConfirmedInvited` reaches the send node cleanly
      const albumWfRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieA },
        {
          name: 'Album Guard Direct',
          category: 'post_wedding',
          nodes: [
            {
              id: 't_alb',
              type: 'trigger_post_wedding',
              category: 'trigger',
              label: 'Post Wedding',
              position: { x: 80, y: 120 },
              data: { offsetHours: 18 },
            },
            {
              id: 's_alb',
              type: 'action_send_whatsapp_template',
              category: 'action',
              label: 'Send Album Blast',
              position: { x: 420, y: 120 },
              data: {
                recipientRole: 'guest_household',
                requireAlbumUrl: true,
                messageBody: 'Album link: {{albumUrl}}',
              },
            },
          ],
          edges: [{ id: 'e_alb', source: 't_alb', target: 's_alb' }],
        }
      );
      assert.equal(albumWfRes.status, 201);
      const albumWf = albumWfRes.data.workflow;

      const albumMissingRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${albumWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'album_miss_w1',
        }
      );
      assert.equal(albumMissingRun.status, 200);
      assert.equal(albumMissingRun.data.sentCount, 0);
      assert.ok(albumMissingRun.data.nodeTraces.some((t: any) => t.skipReason === 'missing_album_url'));

      await Wedding.updateOne(
        { _id: wedAId },
        { $set: { officialAlbumUrl: 'https://photos.google.com/share/tara-kabir' } }
      );
      const albumOkRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${albumWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'album_ok_w1',
        }
      );
      assert.equal(albumOkRun.status, 200);
      assert.equal(albumOkRun.data.sentCount, 1);

      // 4h. Idempotency: duplicate runWindowKey on same household must skip with `already_sent`
      const dupWindowRun = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/workflows/${albumWf._id}/test-run`,
        { Cookie: plannerCookieA },
        {
          mode: 'live',
          householdId: String(hhConfirmedInvited._id),
          nowIso: DAYTIME_IST_ISO,
          runWindowKey: 'album_ok_w1',
        }
      );
      assert.equal(dupWindowRun.status, 200);
      assert.equal(dupWindowRun.data.sentCount, 0);
      assert.ok(dupWindowRun.data.nodeTraces.some((t: any) => t.skipReason === 'already_sent'));

      // ── 5. Events Pagination, RBAC (Cross-Agency 404 & View-Only 403) & Cron ─
      const [allEventsRes, wfEventsRes] = await Promise.all([
        httpJson(
          baseUrl,
          'GET',
          `/planner/weddings/${wedAId}/workflows/events?page=1&limit=4`,
          { Cookie: plannerCookieA }
        ),
        httpJson(
          baseUrl,
          'GET',
          `/planner/weddings/${wedAId}/workflows/${albumWf._id}/events?page=1&limit=2`,
          { Cookie: plannerCookieA }
        ),
      ]);
      assert.equal(allEventsRes.status, 200);
      assert.ok(allEventsRes.data.totalCount >= 7);
      assert.equal(allEventsRes.data.runs.length, 4);
      assert.equal(wfEventsRes.status, 200);
      assert.equal(wfEventsRes.data.totalCount, 3);
      assert.equal(wfEventsRes.data.runs.length, 2);

      // Cross-agency planner isolation -> 404
      const rivalGet = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: plannerCookieB }
      );
      assert.equal(rivalGet.status, 404);

      // View-only coordinator: GET allowed (200), mutations/validate/test-run blocked (403)
      const viewGet = await httpJson(
        baseUrl,
        'GET',
        `/planner/weddings/${wedAId}/workflows`,
        { Cookie: viewOnlyCookie }
      );
      assert.equal(viewGet.status, 200);

      for (const reqSpec of [
        { method: 'POST', path: `/planner/weddings/${wedAId}/workflows`, body: { starterKey: 'starter_rsvp_gentle_chaser' } },
        { method: 'PATCH', path: `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}`, body: { name: 'Hacked' } },
        { method: 'DELETE', path: `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}` },
        { method: 'POST', path: `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}/validate`, body: {} },
        { method: 'POST', path: `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}/test-run`, body: { mode: 'dry_run' } },
      ]) {
        const deniedRes = await httpJson(
          baseUrl,
          reqSpec.method,
          reqSpec.path,
          { Cookie: viewOnlyCookie },
          reqSpec.body
        );
        assert.equal(
          deniedRes.status,
          403,
          `View-only planner must receive 403 on ${reqSpec.method} ${reqSpec.path}`
        );
      }

      // Align trigger scheduleTimeLocal to current IST hour so the timezone-aware cron sweep executes deterministically
      const currentIstHour = new Intl.DateTimeFormat('en-GB', {
        hour: '2-digit',
        hour12: false,
        timeZone: 'Asia/Kolkata',
      }).format(new Date());
      const rsvpNodesForCron = (rsvpWf.nodes || []).map((n: any) =>
        n.category === 'trigger'
          ? { ...n, data: { ...(n.data || {}), scheduleTimeLocal: `${currentIstHour}:00` } }
          : n
      );
      // Activate a scheduled workflow and verify POST /cron/tick reports workflowStats
      const activateRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/workflows/${rsvpWf._id}`,
        { Cookie: plannerCookieA },
        { status: 'active', nodes: rsvpNodesForCron }
      );
      assert.equal(activateRes.status, 200);
      assert.equal(activateRes.data.workflow.status, 'active');

      const cronRes = await httpJson(
        baseUrl,
        'POST',
        '/cron/tick',
        { Authorization: 'Bearer kernel_cron_secret_123' },
        {}
      );
      assert.equal(cronRes.status, 200);
      assert.ok(cronRes.data.workflowStats, 'cron/tick response must include workflowStats');
      assert.ok(cronRes.data.workflowStats.scannedWorkflows >= 1);
      assert.ok(cronRes.data.workflowStats.runsCreated >= 1);

      // Delete workflow cleanly
      const delRes = await httpJson(
        baseUrl,
        'DELETE',
        `/planner/weddings/${wedAId}/workflows/${albumWf._id}`,
        { Cookie: plannerCookieA }
      );
      assert.equal(delRes.status, 200);
      assert.equal(delRes.data.deleted, true);
      const deletedDoc = await getWeddingWorkflowModel().findById(albumWf._id).lean();
      assert.equal(deletedDoc, null);

      console.log('ALL SUITE 26v VISUAL WORKFLOW CANVAS & DAG ASSERTIONS PASSED ✅');
    } finally {
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('SUITE 26v FAILED ❌:', err);
    process.exit(1);
  });
