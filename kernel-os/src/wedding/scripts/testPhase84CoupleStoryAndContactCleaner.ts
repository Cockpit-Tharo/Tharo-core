import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { requestWeddingOtp, verifyPlannerOrHostOtp } from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { signWeddingPreviewToken, signWeddingUserJwt } from '../middleware/weddingAuth';
import { runWeddingRetentionSweep } from '../services/mediaAndArchiveService';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingModelDef from '../models/Wedding';
import getHouseholdModel from '../models/Household';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingContactModel from '../models/WeddingContact';
import { getStorageAdapter } from '../adapters';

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
    '=== THARO WEDDING OS — PHASE 8.4 SUITE 24v (COUPLE STORY, FAMILY TREE & AI FUZZY CONTACT CLEANER) ==='
  );
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';
  process.env.WEDDING_FORCE_MOCK_PIPO = 'true';
  process.env.WEDDING_FORCE_MOCK_AI_CLEANER = 'true';

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const seedAgency = await getWeddingAgencyModel().create({
      name: 'Utsav Story Studio',
      slug: `utsav-story-studio-${Date.now()}`,
    });
    await getWeddingUserModel().create({
      agencyId: seedAgency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Meera Lead Planner',
      phoneE164: '+919820840001',
      isActive: true,
    });
    const otp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820840001',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp.challengeId,
      code: otp.devPreviewCode!,
      agencyName: 'Utsav Story Studio',
      name: 'Meera Lead Planner',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_84_${Date.now()}`,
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
            title: 'Diya & Aarav Udaipur',
            partner1: 'Diya',
            partner2: 'Aarav',
            venueCity: 'Udaipur',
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
            title: 'Other Wedding Goa',
            partner1: 'Neha',
            partner2: 'Rohan',
            venueCity: 'Goa',
            venueName: 'Taj Fort Aguada',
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

      const wedA = wedResA.data.wedding;
      const wedAId = String(wedA._id);
      const wedBId = String(wedResB.data.wedding._id);

      const Wedding = getWeddingModelDef();
      const Household = getHouseholdModel();
      const WeddingUser = getWeddingUserModel();
      const WeddingContact = getWeddingContactModel();

      await Wedding.updateOne(
        { _id: wedAId },
        { $set: { hostSideIsolation: true, status: 'active' } }
      );

      const hh = await Household.create({
        agencyId,
        weddingId: wedAId,
        householdName: 'Sharma Family',
        salutation: 'Shri',
        accessToken: 'tok_story_guest_p84',
        side: 'bride',
        primaryPhoneE164: '+919820840101',
        rsvpStatus: 'pending',
        members: [
          {
            fullName: 'Ramesh Sharma',
            salutation: 'Shri',
            isPrimary: true,
            phoneE164: '+919820840101',
            invitedCeremonyIds: [],
            ceremonyRsvps: [],
          },
        ],
      });

      // Issue verified guest session cookie for GET /guest/portal/:slug/me check
      const gOtpRes = await httpJson(
        baseUrl,
        'POST',
        `/guest/portal/${encodeURIComponent(wedA.subdomainSlug)}/g/${hh.accessToken}/request-otp`,
        {},
        { identifier: hh.primaryPhoneE164, identifierType: 'phone' }
      );
      assert.equal(gOtpRes.status, 200);
      const gVerifyRes = await fetch(
        `${baseUrl}/guest/portal/${encodeURIComponent(wedA.subdomainSlug)}/g/${hh.accessToken}/verify-otp`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            challengeId: gOtpRes.data.challengeId,
            code: gOtpRes.data.devPreviewCode,
          }),
        }
      );
      assert.equal(gVerifyRes.status, 200);
      const guestCookie = gVerifyRes.headers.get('set-cookie') || '';
      assert.ok(guestCookie.length > 0);

      // ── TEST 1: Guest Portal Omits `coupleStory` When Disabled ──────────────────────
      const [pubOff, tokenOff, meOff] = await Promise.all([
        httpJson(baseUrl, 'GET', `/${encodeURIComponent(wedA.subdomainSlug)}/public-invite`),
        httpJson(
          baseUrl,
          'GET',
          `/guest/portal/${encodeURIComponent(wedA.subdomainSlug)}/g/${hh.accessToken}`
        ),
        httpJson(
          baseUrl,
          'GET',
          `/guest/portal/${encodeURIComponent(wedA.subdomainSlug)}/me`,
          { Cookie: guestCookie }
        ),
      ]);
      assert.equal(pubOff.status, 200);
      assert.equal(pubOff.data.coupleStory, undefined);
      assert.equal(tokenOff.data.wedding?.coupleStory, undefined);
      assert.equal(meOff.data.wedding?.coupleStory, undefined);

      // ── TEST 2: Real sharp WebP Story Photo Upload + Dimension Caps ─────────────────
      const largeImg = await sharp({
        create: { width: 1600, height: 1200, channels: 3, background: { r: 190, g: 120, b: 90 } },
      })
        .jpeg()
        .toBuffer();

      const msForm = new FormData();
      msForm.append('file', new Blob([new Uint8Array(largeImg)], { type: 'image/jpeg' }), 'udaipur-coffee.jpg');
      msForm.append('kind', 'milestone');
      const msUploadRes = await fetch(
        `${baseUrl}/planner/weddings/${wedAId}/couple-story/upload`,
        {
          method: 'POST',
          headers: { Cookie: plannerCookie },
          body: msForm,
        }
      );
      assert.equal(msUploadRes.status, 200);
      const msUploadData = await msUploadRes.json();
      assert.ok(
        msUploadData.storageKey.startsWith(`wedding/${agencyId}/${wedAId}/story/milestone/`),
        'Must store under scoped story/ prefix'
      );
      assert.equal(msUploadData.contentType, 'image/webp');

      // Check actual resized dimensions stored on adapter
      const storage = getStorageAdapter();
      const storedStream = await storage.getObjectStream(msUploadData.storageKey);
      assert.ok(storedStream);
      const chunks: Buffer[] = [];
      for await (const ch of storedStream) chunks.push(Buffer.from(ch));
      const msMeta = await sharp(Buffer.concat(chunks)).metadata();
      assert.ok((msMeta.width || 9999) <= 900 && (msMeta.height || 9999) <= 600);
      assert.equal(msMeta.format, 'webp');

      const personForm = new FormData();
      personForm.append('file', new Blob([new Uint8Array(largeImg)], { type: 'image/jpeg' }), 'mama.jpg');
      personForm.append('kind', 'person');
      const personUploadRes = await fetch(
        `${baseUrl}/planner/weddings/${wedAId}/couple-story/upload`,
        {
          method: 'POST',
          headers: { Cookie: plannerCookie },
          body: personForm,
        }
      );
      assert.equal(personUploadRes.status, 200);
      const personUploadData = await personUploadRes.json();
      const storedPersonStream = await storage.getObjectStream(personUploadData.storageKey);
      assert.ok(storedPersonStream);
      const pChunks: Buffer[] = [];
      for await (const ch of storedPersonStream) pChunks.push(Buffer.from(ch));
      const pMeta = await sharp(Buffer.concat(pChunks)).metadata();
      assert.ok((pMeta.width || 999) <= 256 && (pMeta.height || 999) <= 256);

      // ── TEST 3: Caps (8 milestones / 30 keyPeople), Zero-PII & Key Scoping Guards ────
      const nineMilestones = Array.from({ length: 9 }, (_, i) => ({
        id: `ms_${i}`,
        title: `Milestone ${i + 1}`,
        dateLabel: '2024',
        description: 'Happy memory',
      }));
      const cap9Res = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/couple-story`,
        { Cookie: plannerCookie },
        { enabled: true, milestones: nineMilestones }
      );
      assert.equal(cap9Res.status, 400);
      assert.equal(cap9Res.data.code, 'MILESTONE_LIMIT_EXCEEDED');

      const thirtyOnePeople = Array.from({ length: 31 }, (_, i) => ({
        id: `fam_${i}`,
        side: i % 2 === 0 ? 'bride' : 'groom',
        name: `Relative ${i + 1}`,
        relationLabel: 'Family',
      }));
      const cap31Res = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/couple-story`,
        { Cookie: plannerCookie },
        { enabled: true, keyPeople: thirtyOnePeople }
      );
      assert.equal(cap31Res.status, 400);
      assert.equal(cap31Res.data.code, 'KEY_PEOPLE_LIMIT_EXCEEDED');

      const piiFieldRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/couple-story`,
        { Cookie: plannerCookie },
        {
          enabled: true,
          keyPeople: [
            {
              id: 'fam_pii',
              side: 'bride',
              name: 'Vikram Uncle',
              relationLabel: 'Mama-Mami',
              phone: '+919820012345',
            },
          ],
        }
      );
      assert.equal(piiFieldRes.status, 400);
      assert.equal(piiFieldRes.data.code, 'ZERO_PII_VIOLATION');

      const badKeyRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/couple-story`,
        { Cookie: plannerCookie },
        {
          enabled: true,
          milestones: [
            {
              id: 'ms_bad',
              title: 'Hijack Key',
              dateLabel: '2025',
              description: 'Testing key guard',
              photoStorageKey: `wedding/${agencyId}/${wedBId}/story/milestone/hijack.webp`,
            },
          ],
        }
      );
      assert.equal(badKeyRes.status, 403);

      // Valid Planner save with story enabled + Bride & Groom family members
      const saveValidRes = await httpJson(
        baseUrl,
        'PATCH',
        `/planner/weddings/${wedAId}/couple-story`,
        { Cookie: plannerCookie },
        {
          enabled: true,
          headline: 'Two families from Udaipur & Delhi',
          milestones: [
            {
              id: 'ms_1',
              title: 'First Filter Coffee',
              dateLabel: 'Aug 2022',
              description: 'Met after a Jaipur monsoon delay.',
              photoStorageKey: msUploadData.storageKey,
              sortOrder: 0,
            },
          ],
          keyPeople: [
            {
              id: 'p_bride_1',
              side: 'bride',
              name: 'Sunita & Rajesh Joshi',
              relationLabel: 'Parents',
              shortBio: 'Welcoming everyone warmly at the courtyard gate.',
              photoStorageKey: personUploadData.storageKey,
              sortOrder: 0,
            },
            {
              id: 'p_groom_1',
              side: 'groom',
              name: 'Vikram & Priya Kapoor',
              relationLabel: 'Parents',
              shortBio: 'Leading the Baraat dance rehearsal.',
              sortOrder: 1,
            },
          ],
        }
      );
      assert.equal(saveValidRes.status, 200);
      assert.equal(saveValidRes.data.coupleStory.enabled, true);

      // ── TEST 4: Guest Portal Embeds Signed Couple Story (Zero Extra Calls, Zero PII) ──
      const [pubOn, tokenOn, meOn] = await Promise.all([
        httpJson(baseUrl, 'GET', `/${encodeURIComponent(wedA.subdomainSlug)}/public-invite`),
        httpJson(
          baseUrl,
          'GET',
          `/guest/portal/${encodeURIComponent(wedA.subdomainSlug)}/g/${hh.accessToken}`
        ),
        httpJson(
          baseUrl,
          'GET',
          `/guest/portal/${encodeURIComponent(wedA.subdomainSlug)}/me`,
          { Cookie: guestCookie }
        ),
      ]);
      assert.equal(pubOn.data.coupleStory?.enabled, true);
      assert.equal(pubOn.data.coupleStory?.milestones.length, 1);
      assert.ok(pubOn.data.coupleStory?.milestones[0].photoUrl);
      assert.equal(pubOn.data.coupleStory?.milestones[0].photoStorageKey, undefined);
      assert.equal(tokenOn.data.wedding?.coupleStory?.keyPeople.length, 2);
      assert.equal(meOn.data.wedding?.coupleStory?.headline, 'Two families from Udaipur & Delhi');

      // ── TEST 5: Host Edit Access (`myAccess !== 'view'`) + `hostSideIsolation` ─────
      const [hostView, hostBride] = await Promise.all([
        WeddingUser.create({
          agencyId,
          role: 'planner',
          agencyRole: 'admin',
          name: 'View Only Coordinator',
          phoneE164: '+919820840201',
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
        }),
        WeddingUser.create({
          agencyId,
          role: 'host',
          hostSide: 'bride',
          name: 'Bride Mom',
          phoneE164: '+919820840202',
          allowedWeddingIds: [new mongoose.Types.ObjectId(wedAId)],
          isActive: true,
        }),
      ]);

      const hostViewCookie = `wed_planner_sid=${signWeddingUserJwt({
        userId: String(hostView._id),
        agencyId,
        role: 'planner',
        agencyRole: 'admin',
        name: hostView.name,
        allowedWeddingIds: [wedAId],
        weddingPermissions: hostView.weddingPermissions as any,
      })}`;
      const previewTok = signWeddingPreviewToken({
        userId: plannerAuth.user.userId,
        agencyId,
        weddingId: wedAId,
      });
      const hostBrideCookie = `wed_host_sid=${signWeddingUserJwt({
        userId: String(hostBride._id),
        agencyId,
        role: 'host',
        hostSide: 'bride',
        name: hostBride.name,
        allowedWeddingIds: [wedAId],
      })}`;

      const hostViewRes = await httpJson(
        baseUrl,
        'PATCH',
        `/host/weddings/${wedAId}/couple-story`,
        { Cookie: hostViewCookie },
        { headline: 'Attempted view-only edit' }
      );
      assert.equal(hostViewRes.status, 403);
      assert.equal(hostViewRes.data.code, 'WEDDING_EDIT_ACCESS_REQUIRED');

      const previewHostRes = await httpJson(
        baseUrl,
        'PATCH',
        `/host/weddings/${wedAId}/couple-story`,
        { 'x-wedding-preview-token': previewTok },
        { headline: 'Attempted preview-session edit' }
      );
      assert.equal(previewHostRes.status, 403);
      assert.equal(previewHostRes.data.code, 'PREVIEW_READ_ONLY');

      // Bride host cannot add/mutate Groom-side keyPeople when hostSideIsolation === true
      const hostCrossSideRes = await httpJson(
        baseUrl,
        'PATCH',
        `/host/weddings/${wedAId}/couple-story`,
        { Cookie: hostBrideCookie },
        {
          keyPeople: [
            { id: 'p_bride_1', side: 'bride', name: 'Sunita & Rajesh Joshi', relationLabel: 'Parents' },
            { id: 'p_groom_hack', side: 'groom', name: 'Fake Groom Uncle', relationLabel: 'Mama' },
          ],
        }
      );
      assert.equal(hostCrossSideRes.status, 403);
      assert.equal(hostCrossSideRes.data.code, 'HOST_SIDE_ISOLATION_VIOLATION');

      // Bride host CAN update Bride-side keyPeople while preserving existing Groom-side entries!
      const hostBrideValidRes = await httpJson(
        baseUrl,
        'PATCH',
        `/host/weddings/${wedAId}/couple-story`,
        { Cookie: hostBrideCookie },
        {
          keyPeople: [
            {
              id: 'p_bride_1',
              side: 'bride',
              name: 'Sunita & Rajesh Joshi',
              relationLabel: 'Parents',
            },
            {
              id: 'p_bride_2',
              side: 'bride',
              name: 'Ramesh Mama & Kavita Mami',
              relationLabel: 'Mama-Mami',
            },
          ],
        }
      );
      assert.equal(hostBrideValidRes.status, 200);
      assert.equal(hostBrideValidRes.data.coupleStory.keyPeople.length, 2, 'Host dashboard scoped to Bride side');
      const fullAfterHost = await Wedding.findById(wedAId).lean();
      assert.equal(
        fullAfterHost?.coupleStory?.keyPeople?.length,
        3,
        'Groom-side entry must be preserved untouched in DB'
      );

      // ── TEST 6: Part B — Optional AI Fuzzy Contact Cleaner Preview & Apply ──────────
      const dirtyRows = [
        {
          rowIndex: 1,
          fullName: 'Vikrant Lalani',
          salutation: 'Mr',
          phoneRaw: '+91 98200 11111',
          phoneE164: '+919820011111',
          defaultSide: 'bride',
          defaultOrigin: 'outstation',
          valid: true,
          errors: [],
        },
        {
          rowIndex: 2,
          fullName: 'Vikrantbhai Lalani',
          salutation: 'Mr',
          phoneRaw: '9820011111',
          phoneE164: '+919820011111',
          email: 'vikrant@example.com',
          defaultSide: 'bride',
          defaultOrigin: 'outstation',
          valid: true,
          errors: [],
        },
        {
          rowIndex: 3,
          fullName: 'Rajesh Sharma',
          salutation: 'Shri',
          phoneRaw: '098200-22222',
          phoneE164: null,
          notes: 'Delhi',
          defaultSide: 'bride',
          defaultOrigin: 'outstation',
          valid: false,
          errors: ['Invalid mobile number'],
        },
        {
          rowIndex: 4,
          fullName: 'Sunita Sharma',
          salutation: 'Smt',
          phoneRaw: '+919820022222',
          phoneE164: '+919820022222',
          notes: 'Delhi',
          defaultSide: 'bride',
          defaultOrigin: 'outstation',
          valid: true,
          errors: [],
        },
        {
          rowIndex: 5,
          fullName: 'Kavita Verma',
          salutation: 'Mrs',
          phoneRaw: '+919820033333',
          phoneE164: '+919820033333',
          notes: 'Jaipur',
          defaultSide: 'groom',
          defaultOrigin: 'outstation',
          valid: true,
          errors: [],
        },
        {
          rowIndex: 6,
          fullName: 'Rohan Verma',
          salutation: 'Mr',
          phoneRaw: '+919820044444',
          phoneE164: '+919820044444',
          notes: 'Jaipur',
          defaultSide: 'groom',
          defaultOrigin: 'outstation',
          valid: true,
          errors: [],
        },
      ];

      const beforeContactsCount = await WeddingContact.countDocuments({ agencyId });
      const cleanPreviewRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/contacts/ai-clean-preview`,
        { Cookie: plannerCookie },
        { rows: dirtyRows }
      );
      assert.equal(cleanPreviewRes.status, 200);
      assert.ok(cleanPreviewRes.data.previewSessionId);
      assert.ok(cleanPreviewRes.data.summary.phoneFixesCount >= 1, 'Should detect 098200-22222 phone fix');
      assert.equal(cleanPreviewRes.data.summary.duplicatesCount, 1, 'Must flag Vikrant vs Vikrantbhai ONLY, NOT Sharma couple');
      assert.ok(cleanPreviewRes.data.summary.familyGroupsCount >= 2, 'Should suggest Sharma (Delhi) & Verma (Jaipur) groups');
      assert.equal(
        await WeddingContact.countDocuments({ agencyId }),
        beforeContactsCount,
        'Preview MUST NOT mutate contacts DB'
      );

      // Cross-wedding apply must fail 403
      const crossCleanRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedBId}/contacts/ai-clean-apply`,
        { Cookie: plannerCookie },
        {
          previewSessionId: cleanPreviewRes.data.previewSessionId,
          selectedSuggestionIds: cleanPreviewRes.data.suggestions.map((s: any) => s.id),
          rows: dirtyRows,
        }
      );
      assert.equal(crossCleanRes.status, 403);

      // Apply ONLY phone fix + Vikrant duplicate merge + Sharma group (leave Verma unchecked!)
      const selectedIds = cleanPreviewRes.data.suggestions
        .filter((s: any) => !String(s.title).includes('Verma'))
        .map((s: any) => s.id);
      const applyCleanRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/contacts/ai-clean-apply`,
        { Cookie: plannerCookie },
        {
          previewSessionId: cleanPreviewRes.data.previewSessionId,
          selectedSuggestionIds: selectedIds,
          rows: dirtyRows,
        }
      );
      assert.equal(applyCleanRes.status, 200);
      assert.equal(applyCleanRes.data.stats.totalRows, 5, 'Should remove only the checked duplicate row');
      assert.equal(applyCleanRes.data.stats.invalidRows, 0, 'Checked phone fix should repair Rajesh phone');
      const rajeshCleaned = applyCleanRes.data.rows.find((r: any) => r.fullName === 'Rajesh Sharma');
      const sunitaCleaned = applyCleanRes.data.rows.find((r: any) => r.fullName === 'Sunita Sharma');
      const kavitaCleaned = applyCleanRes.data.rows.find((r: any) => r.fullName === 'Kavita Verma');
      assert.equal(rajeshCleaned?.phoneE164, '+919820022222');
      assert.ok(String(rajeshCleaned?.familyTag || '').includes('Sharma Family'));
      assert.ok(String(sunitaCleaned?.familyTag || '').includes('Sharma Family'));
      assert.equal(kavitaCleaned?.familyTag || '', '', 'Unchecked Verma group must stay untouched');

      // Commit cleaned rows + verify quota still enforced on promote
      const commitRes = await httpJson(
        baseUrl,
        'POST',
        '/planner/contacts/import/commit',
        { Cookie: plannerCookie },
        { sourceFile: 'ai-cleaned.csv', sourceType: 'csv', rows: applyCleanRes.data.rows }
      );
      assert.equal(commitRes.status, 201);
      assert.equal(commitRes.data.created, 5);

      const contactsListRes = await httpJson(
        baseUrl,
        'GET',
        `/planner/contacts?weddingId=${wedAId}`,
        { Cookie: plannerCookie }
      );
      assert.equal(contactsListRes.status, 200);
      const sharmaContacts = (contactsListRes.data.contacts || []).filter((c: any) =>
        String(c.familyTag || '').includes('Sharma Family')
      );
      assert.equal(sharmaContacts.length, 2);
      const promoteRes = await httpJson(
        baseUrl,
        'POST',
        `/planner/weddings/${wedAId}/contacts/promote`,
        { Cookie: plannerCookie },
        { contactIds: sharmaContacts.map((c: any) => String(c._id)), groupSharedPhones: true }
      );
      assert.equal(promoteRes.status, 201);
      assert.equal(promoteRes.data.createdHouseholds, 1, 'Shared-phone cleaned Sharma family groups into 1 Household');
      assert.equal(promoteRes.data.createdMembers, 2);

      // ── TEST 7: Phase 1 Preserves Couple Story Photos During Retention Sweep ───────
      const originalMilestoneKey =
        (await Wedding.findById(wedAId).lean())?.coupleStory?.milestones?.[0]?.photoStorageKey || '';
      assert.ok(originalMilestoneKey.length > 0, 'Milestone photo key must exist before retention sweep');
      const pastEnd = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000);
      await Wedding.updateOne(
        { _id: wedAId },
        {
          $set: {
            endDate: pastEnd,
            'retentionState.galleryPurgeScheduledFor': pastEnd,
            'retentionState.mediaPurgedAt': null,
          },
        }
      );
      await runWeddingRetentionSweep(new Date(), { force: true });
      const wedAfterPurge = await Wedding.findById(wedAId).lean();
      assert.equal(
        wedAfterPurge?.coupleStory?.milestones?.[0]?.photoStorageKey || '',
        originalMilestoneKey,
        'Phase 1 retired Step 2B Couple Story purge so milestone photos stay preserved'
      );
      console.log('[RETIRED-PHASE-1] Step 2B Couple Story purge disabled — verified photo remains preserved.');

      console.log('ALL SUITE 24v COUPLE STORY & AI CONTACT CLEANER TESTS PASSED!');
    } finally {
      httpServer.close();
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('SUITE 24v FAILED:', err);
  process.exit(1);
});
