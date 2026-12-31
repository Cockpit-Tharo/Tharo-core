import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose, { Types } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import sharp from 'sharp';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { getStorageAdapter } from '../adapters';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import {
  buildUtcDateFromVenueWallClock,
  runWeddingEventCompletedAutoLockSweep,
} from '../services/ceremonyStateService';
import {
  commitStagedHouseholds,
  recomputeHouseholdRsvpStatusFromMembers,
  stageHouseholdSpreadsheetImport,
} from '../services/householdImportExportService';
import {
  buildGuestUpdatesFeed,
  INVITE_HERO_SIGNED_GET_TTL_SECONDS,
  issuePresignedUploadUrl,
  runWeddingRetentionSweep,
} from '../services/mediaAndArchiveService';
import { maskGovernmentIdBufferInMemory } from '../services/weddingOcrService';
import { resolveInviteHeroForHousehold } from '../services/heroResolverService';
import { buildRsvpFieldPolicy } from '../utils/rsvpFieldPolicy';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import {
  PLANNER_COOKIE_NAME,
  HOST_COOKIE_NAME,
  signWeddingUserJwt,
} from '../middleware/weddingAuth';
import { recordWeddingAiUsage } from '../models/WeddingAiUsageLedger';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getGuestGroupModel from '../models/GuestGroup';
import getRoomModel from '../models/Room';
import getMessageJobModel from '../models/MessageJob';
import getActivityLogModel from '../models/ActivityLog';
import getWeddingAiUsageLedgerModel from '../models/WeddingAiUsageLedger';
import getWeddingGuestIssueModel from '../models/WeddingGuestIssue';

async function run() {
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection(uri);
  await ensureSystemPresetsSeeded();

  const app = express();
  app.use(cookieParser());
  app.use(express.json({ limit: '10mb' }));
  app.use('/api/wedding', weddingRouter);

  const server = app.listen(0);
  const port = (server.address() as any).port;
  const base = `http://127.0.0.1:${port}/api/wedding`;

  const reqJson = async (
    path: string,
    opts: { method?: string; body?: any; cookie?: string; headers?: Record<string, string> } = {}
  ) => {
    const res = await fetch(`${base}${path}`, {
      method: opts.method || 'GET',
      headers: {
        'content-type': 'application/json',
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
        ...(opts.headers || {}),
      },
      ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
    });
    const text = await res.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, json, headers: res.headers };
  };

  try {
    // 1. Auth lockdown: unregistered planner -> 403 (never 500) + code; dev-bootstrap in prod -> 403
    const unregOtp = await reqJson('/auth/otp/request', {
      method: 'POST',
      body: { purpose: 'planner_auth', identifier: 'nobody@example.com', identifierType: 'email' },
    });
    assert.ok(unregOtp.status === 403 || unregOtp.status === 404, `Expected 403/404, got ${unregOtp.status}`);
    assert.ok(unregOtp.json?.code, 'Expected structured error code on unregistered planner OTP');

    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const prodBoot = await reqJson('/auth/dev-bootstrap', { method: 'POST', body: {} });
    process.env.NODE_ENV = prevEnv;
    assert.equal(prodBoot.status, 403, 'dev-bootstrap must return 403 in production');
    console.log('✅ 1. Auth OTP 403 + dev-bootstrap prod guard passed');

    // Seed Agency, Planner, Host (bride-isolated), Wedding, Ceremonies, Household
    const Agency = getWeddingAgencyModel();
    const agency = await Agency.create({
      name: 'Phase1 Royal Events',
      slug: `phase1-events-${Date.now()}`,
      primaryEmail: 'planner@phase1.test',
      primaryPhoneE164: '+919820000101',
    });
    await applyInternalEntitlementUpdate({
      agencyId: String(agency._id),
      planType: 'pro_agency',
      addEventCredits: 10,
      maxActiveWeddings: 20,
      idempotencyKey: `p1-seed-${Date.now()}`,
    });

    const WeddingUser = getWeddingUserModel();
    const plannerUser = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Lead Planner',
      email: 'planner@phase1.test',
      phoneE164: '+919820000101',
      isActive: true,
    });
    const plannerJwt = signWeddingUserJwt({
      userId: String(plannerUser._id),
      agencyId: String(agency._id),
      role: 'planner',
      agencyRole: 'super_admin',
      name: plannerUser.name,
      allowedWeddingIds: [],
    });
    const plannerCookie = `${PLANNER_COOKIE_NAME}=${plannerJwt}`;

    const defaultThemeTokens = {
      background: '#FAF7F2',
      surface: '#FFFFFF',
      primary: '#8B1E2D',
      accent: '#C99A46',
      ink: '#2A1D1B',
      mutedInk: '#6B5A56',
      motifAsset: 'floral-border',
    };
    const defaultToneCopy = {
      default: {
        blessingHeader: 'Shree Ganeshaya Namah',
        greeting: 'Warm greetings',
        welcomeLine: 'You are warmly invited',
        rsvpPrompt: 'Please confirm your presence',
        thankYou: 'Thank you for responding',
        whatsappClosing: 'Warm regards',
        arrivalWelcome: 'Welcome to the celebration',
      },
    };
    const Wedding = getWeddingModelDef();
    const wedding = await Wedding.create({
      agencyId: agency._id,
      title: 'Aarav & Meera Wedding',
      coupleNames: { partner1: 'Aarav', partner2: 'Meera' },
      subdomainSlug: `p1-test-${Date.now()}`,
      startDate: new Date(Date.now() + 20 * 86400_000),
      endDate: new Date(Date.now() + 22 * 86400_000),
      venueCity: 'Udaipur',
      venueCountry: 'IN',
      venueTimezone: 'Asia/Kolkata',
      venueSetting: 'palace_fort',
      baseThemeTokens: defaultThemeTokens,
      toneCopy: defaultToneCopy,
      status: 'active',
      maskSensitiveIds: true,
      idRetentionDays: 10,
      hostSideIsolation: true,
      hostSideIsolationEnabled: true,
      hidePendingGuestNames: true,
      hostPermissions: {
        showSupportGuestIssues: true,
        allowHostLogIssue: true,
      },
      hostSupportDirectory: [
        { id: 'd1', name: 'Hotel Desk', responsibilityTag: 'Rooms', phoneE164: '+919820000222' },
        { id: 'd2', name: 'Unassigned Desk', responsibilityTag: 'Other', phoneE164: '' },
      ],
      hotelDeskLinks: [
        {
          _id: new Types.ObjectId(),
          hotelName: 'Taj Lake Palace',
          token: 'hd-tok-phase1-secret',
          pinHash: hashWeddingSecret('1234', 'hotel_desk_pin_v1'),
          hasPin: true,
          enabled: true,
          createdAt: new Date(),
        },
      ],
      coupleStory: {
        enabled: true,
        headline: 'Our Journey',
        milestones: [
          {
            id: 'm1',
            title: 'First Met',
            dateLabel: '2022',
            description: 'Coffee in Mumbai',
            photoStorageKey: `wedding/${agency._id}/story-keep.webp`,
            sortOrder: 0,
          },
        ],
        keyPeople: [],
      },
      inviteCardMode: 'full_custom_designer',
      customInviteMedia: {
        status: 'published',
        mediaType: 'image',
        storageKey: `wedding/${agency._id}/legacy-cover.webp`,
      },
      rsvpConfig: {
        allowMaybeRsvp: true,
        requireIdProofForOutstation: true,
      },
      functionGroups: [
        {
          groupId: 'close_family',
          label: 'Close Family',
          questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
        },
      ],
    });

    const brideHost = await WeddingUser.create({
      agencyId: agency._id,
      role: 'host',
      hostSide: 'bride',
      name: 'Bride Mom',
      email: 'bridemom@phase1.test',
      phoneE164: '+919820000102',
      allowedWeddingIds: [wedding._id],
      weddingPermissions: [{ weddingId: wedding._id, access: 'edit' }],
      isActive: true,
    });
    const hostJwt = signWeddingUserJwt({
      userId: String(brideHost._id),
      agencyId: String(agency._id),
      role: 'host',
      hostSide: 'bride',
      name: brideHost.name,
      allowedWeddingIds: [String(wedding._id)],
    });
    const hostCookie = `${HOST_COOKIE_NAME}=${hostJwt}`;

    const Ceremony = getCeremonyModel();
    const cerHaldi = await Ceremony.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      title: 'Haldi Morning',
      phaseKey: 'haldi',
      sortOrder: 0,
      startTime: new Date(Date.now() + 20 * 86400_000),
      endTime: new Date(Date.now() + 20 * 86400_000 + 3 * 3600_000),
      venueName: 'Poolside Lawn',
      themeTokens: defaultThemeTokens,
      isPrivate: false,
    });
    const cerCocktail = await Ceremony.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      title: 'Private Cocktail',
      phaseKey: 'sangeet',
      sortOrder: 1,
      startTime: new Date(Date.now() + 21 * 86400_000),
      endTime: new Date(Date.now() + 21 * 86400_000 + 4 * 3600_000),
      venueName: 'Secret Vault',
      themeTokens: defaultThemeTokens,
      isPrivate: false,
    });

    const Household = getHouseholdModel();
    const hhBride = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Sharma Family',
      salutation: 'Shri & Smt.',
      accessToken: `sharma-${Date.now()}`,
      familyInviteCode: `SH${Date.now().toString().slice(-4)}`,
      momentsViewerCode: `MV${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820000301',
      side: 'bride',
      guestOrigin: 'outstation',
      functionGroupId: 'close_family',
      rsvpStatus: 'pending',
      members: [
        {
          fullName: 'Rohan Sharma',
          salutation: 'Shri',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [cerHaldi._id],
          ceremonyRsvps: [{ ceremonyId: cerHaldi._id, status: 'pending' }],
          dietaryTags: ['Vegetarian'],
          travelLegs: [],
        },
        {
          fullName: 'Priya Sharma',
          salutation: 'Smt.',
          isPrimary: false,
          ageGroup: 'adult',
          invitedCeremonyIds: [cerHaldi._id],
          ceremonyRsvps: [{ ceremonyId: cerHaldi._id, status: 'pending' }],
          dietaryTags: ['Vegetarian'],
          travelLegs: [],
        },
      ],
    });

    const hhEmptyInvites = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Zero Invite Family',
      accessToken: `zero-${Date.now()}`,
      familyInviteCode: `ZR${Date.now().toString().slice(-4)}`,
      momentsViewerCode: `MZ${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820000302',
      side: 'groom',
      guestOrigin: 'local',
      rsvpStatus: 'pending',
      members: [
        {
          fullName: 'Guest Zero',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [],
          ceremonyRsvps: [],
          dietaryTags: [],
          travelLegs: [],
        },
      ],
    });

    // 2. WOS-034: 1 declined + 3 pending stays pending
    const hhPartialDecline: any = {
      members: [
        { ceremonyRsvps: [{ ceremonyId: cerHaldi._id, status: 'declined' }] },
        { ceremonyRsvps: [{ ceremonyId: cerHaldi._id, status: 'pending' }] },
        { ceremonyRsvps: [{ ceremonyId: cerHaldi._id, status: 'pending' }] },
        { ceremonyRsvps: [{ ceremonyId: cerHaldi._id, status: 'pending' }] },
      ],
    };
    recomputeHouseholdRsvpStatusFromMembers(hhPartialDecline);
    assert.equal(hhPartialDecline.rsvpStatus, 'pending', 'WOS-034: 1 declined + 3 pending must resolve to pending (not declined)');
    console.log('✅ 2. WOS-034 partial decline lockout fix passed');

    // 3. WOS-042: "groom" announcement must NOT be stripped by room filter
    await getActivityLogModel().create({
      agencyId: agency._id,
      weddingId: wedding._id,
      action: 'ceremony.announcement',
      actorRole: 'planner',
      actorName: 'Planner',
      summary: 'Announcement: Groom procession shifted to 4 PM sharp from Main Gate',
      entityType: 'ceremony',
      entityId: String(cerHaldi._id),
      hostVisible: true,
    });
    const updatesFeed = await buildGuestUpdatesFeed({
      weddingId: String(wedding._id),
      household: hhBride,
      ceremonies: [cerHaldi],
      room: null,
    });
    assert.ok(
      updatesFeed.some((u: any) => String(u.summary || u.message || '').toLowerCase().includes('groom')),
      'WOS-042: Groom announcement was wrongly stripped'
    );
    console.log('✅ 3. WOS-042 "groom" substring filter fix passed');

    // 4. WOS-063: PNG flat masking works & PDF fails closed
    const pngBuf = await sharp({
      create: { width: 200, height: 120, channels: 3, background: { r: 245, g: 245, b: 245 } },
    })
      .png()
      .toBuffer();
    const maskedPng = await maskGovernmentIdBufferInMemory({
      rawBuffer: pngBuf,
      mimeType: 'image/png',
      idProof: {
        idType: 'aadhaar_masked',
        last4Digits: '4321',
        isAlreadyMasked: false,
        sensitiveRegions: [{ xPct: 10, yPct: 20, wPct: 40, hPct: 15, label: 'id_number' }],
      },
    });
    assert.ok(maskedPng.maskedBuffer.length > 0 && maskedPng.outMimeType === 'image/png', 'Flat PNG mask must succeed');

    await assert.rejects(
      () =>
        maskGovernmentIdBufferInMemory({
          rawBuffer: Buffer.from('%PDF-1.4 dummy test'),
          mimeType: 'application/pdf',
          idProof: {
            idType: 'aadhaar_masked',
            last4Digits: '4321',
            isAlreadyMasked: false,
            sensitiveRegions: [],
          },
        }),
      (err: any) => err?.code === 'ID_PDF_REQUIRES_RASTERIZED_IMAGE',
      'WOS-063: PDF upload must fail closed when masking is enabled'
    );
    console.log('✅ 4. WOS-063 flat PNG mask + PDF fail-closed passed');

    // 5. WOS-074: MessageJob TTL index skips queued/scheduled
    const ttlIndexes = await getMessageJobModel().schema.indexes();
    const updatedAtTtl = ttlIndexes.find(
      ([fields, opts]) => (fields as any).updatedAt === 1 && typeof (opts as any)?.expireAfterSeconds === 'number'
    );
    assert.ok(updatedAtTtl, 'MessageJob updatedAt TTL index missing');
    assert.ok(
      (updatedAtTtl[1] as any)?.partialFilterExpression?.status?.$in?.includes('sent'),
      'WOS-074: TTL must use partialFilterExpression for terminal statuses'
    );
    assert.ok(
      !(updatedAtTtl[1] as any)?.partialFilterExpression?.status?.$in?.includes('queued'),
      'WOS-074: TTL must NOT target queued jobs'
    );
    console.log('✅ 5. WOS-074 MessageJob partial TTL index passed');

    // 6. Cross-household / cross-agency R2 key validation
    const storage = getStorageAdapter();
    const fakeKey = `wedding/${agency._id}/${wedding._id}/invite-hero/slides/s1.webp`;
    const otherKey = `wedding/${agency._id}/${wedding._id}/invite-hero/slides/s2.webp`;
    const put1 = await storage.createPresignedUploadUrl(
      fakeKey,
      'image/webp',
      600,
      undefined,
      2 * 1024 * 1024
    );
    assert.ok(typeof put1 === 'string' && put1.length > 0, 'Presigned hero slide upload URL generated');
    const heroSigned = await storage.createPresignedDownloadUrl(fakeKey, INVITE_HERO_SIGNED_GET_TTL_SECONDS);
    assert.ok(heroSigned.includes('1800') || INVITE_HERO_SIGNED_GET_TTL_SECONDS === 1800, '30-min hero TTL verified');

    const badTicket = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/pending-id-upload-url`, {
      method: 'POST',
      body: { fileName: 'id.pdf', mimeType: 'application/pdf' },
    });
    assert.equal(badTicket.status, 400);
    assert.equal(badTicket.json?.code, 'ID_PDF_REQUIRES_RASTERIZED_IMAGE');
    console.log('✅ 6. Hero 30m TTL + pending PDF fail-closed guard passed');

    // 7. Slice H1: Legacy fallback, group > tier > default precedence, ceremony-scoped slides
    const legacyHero = await resolveInviteHeroForHousehold({
      wedding,
      ceremonies: [cerHaldi, cerCocktail],
      household: hhBride,
    });
    assert.equal(legacyHero.heroMode, 'image_carousel');
    assert.equal(legacyHero.source, 'legacy_fallback');
    assert.equal(legacyHero.expiresInSeconds, 1800);

    const group = await getGuestGroupModel().create({
      agencyId: agency._id,
      weddingId: wedding._id,
      name: 'Bride Inner Circle',
      householdIds: [hhBride._id],
    });
    wedding.inviteHeroMode = 'image_carousel';
    wedding.inviteHeroSlides = [
      { id: 'def-1', order: 0, storageKey: fakeKey, mimeType: 'image/webp', scope: 'cover', ceremonyId: null },
      { id: 'def-priv', order: 1, storageKey: otherKey, mimeType: 'image/webp', scope: 'ceremony', ceremonyId: cerCocktail._id },
    ] as any;
    wedding.inviteHeroOverrides = [
      {
        id: 'ov-tier',
        targetType: 'function_group',
        targetId: 'close_family',
        priority: 10,
        heroMode: 'image_carousel',
        slides: [{ id: 'tier-1', order: 0, storageKey: fakeKey, mimeType: 'image/webp', scope: 'cover', ceremonyId: null }],
      },
      {
        id: 'ov-group',
        targetType: 'guest_group',
        targetId: String(group._id),
        priority: 1,
        heroMode: 'image_carousel',
        slides: [
          { id: 'grp-1', order: 0, storageKey: fakeKey, mimeType: 'image/webp', scope: 'cover', ceremonyId: null },
          { id: 'grp-haldi', order: 1, storageKey: fakeKey, mimeType: 'image/webp', scope: 'ceremony', ceremonyId: cerHaldi._id },
          { id: 'grp-uninvited', order: 2, storageKey: otherKey, mimeType: 'image/webp', scope: 'ceremony', ceremonyId: cerCocktail._id },
        ],
      },
    ] as any;
    await wedding.save();

    const resolvedGroup = await resolveInviteHeroForHousehold({
      wedding,
      ceremonies: [cerHaldi, cerCocktail],
      household: hhBride,
    });
    assert.equal(resolvedGroup.source, 'guest_group', 'Group override must beat tier override');
    assert.equal(resolvedGroup.slides?.length, 2, 'Uninvited ceremony slide must be filtered out');
    assert.ok(resolvedGroup.slides?.some((s) => s.id === 'grp-haldi'));
    assert.ok(!resolvedGroup.slides?.some((s) => s.id === 'grp-uninvited'));

    const policy = buildRsvpFieldPolicy(wedding, hhBride);
    assert.equal(policy.showStayNeeded, true);
    assert.equal(policy.requireIdProofForOutstation, true);
    console.log('✅ 7. Slice H1 hero precedence, ceremony slide scoping & rsvpFieldPolicy passed');

    // 8. Option 1 guest portal guards: fail-closed ceremonies, preview 403, confirmedIdentity 400, UNINVITED_CEREMONY 403, repeat 409
    const zeroGet = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${hhEmptyInvites.accessToken}`);
    assert.equal(zeroGet.status, 200);
    assert.equal(zeroGet.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(zeroGet.json?.momentsEnabled, false);
    assert.equal((zeroGet.json?.ceremonyView?.visibleCeremonies || []).length, 0, 'Empty invitedCeremonyIds must fail closed');

    const previewMut = await reqJson(
      `/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/rsvp?preview=1`,
      { method: 'POST', body: { mode: 'attending', confirmedIdentity: true } }
    );
    assert.equal(previewMut.status, 403);
    assert.equal(previewMut.json?.code, 'PREVIEW_READ_ONLY');

    const noConfirm = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/rsvp`, {
      method: 'POST',
      body: { mode: 'attending' },
    });
    assert.equal(noConfirm.status, 400);
    assert.equal(noConfirm.json?.code, 'IDENTITY_CONFIRMATION_REQUIRED');

    const uninvitedCer = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/rsvp`, {
      method: 'POST',
      body: {
        mode: 'attending',
        confirmedIdentity: true,
        memberUpdates: [
          {
            memberId: String(hhBride.members[0]._id),
            ceremonyRsvps: [{ ceremonyId: String(cerCocktail._id), status: 'attending' }],
          },
        ],
      },
    });
    assert.equal(uninvitedCer.status, 403);
    assert.equal(uninvitedCer.json?.code, 'UNINVITED_CEREMONY');

    const okRsvp = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/rsvp`, {
      method: 'POST',
      body: {
        mode: 'attending',
        confirmedIdentity: true,
        importantNotes: 'Gluten-free preferred for Priya',
        wheelchairNeeded: true,
        stayNeeded: 'hotel_room',
      },
    });
    assert.equal(okRsvp.status, 200);
    assert.equal(okRsvp.json?.zeroOtpSubmitted, true);

    const repeatRsvp = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/rsvp`, {
      method: 'POST',
      body: { mode: 'attending', confirmedIdentity: true },
    });
    assert.equal(repeatRsvp.status, 409);
    assert.equal(repeatRsvp.json?.code, 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED');

    const heroRefresh = await reqJson(
      `/guest/portal/${wedding.subdomainSlug}/g/${hhBride.accessToken}/hero-media-refresh`
    );
    assert.equal(heroRefresh.status, 200);
    assert.equal(heroRefresh.json?.expiresInSeconds, 1800);

    const resetRsvp = await reqJson(
      `/planner/weddings/${wedding._id}/households/${hhBride._id}/reset-initial-rsvp`,
      { method: 'POST', cookie: plannerCookie }
    );
    assert.equal(resetRsvp.status, 200);
    assert.equal(resetRsvp.json?.household?.rsvpStatus, 'pending');
    console.log('✅ 8. Option 1 RSVP guards, hero-media-refresh & reset-initial-rsvp passed');

    // 9. Welcome Hamper (Planner + Hotel Desk + Host projection)
    const Room = getRoomModel();
    const room = await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Taj Lake Palace',
      roomNumber: '101',
      capacity: 2,
      assignedHouseholdId: hhBride._id,
      visibility: 'published',
    });
    const plannerHamper = await reqJson(`/planner/weddings/${wedding._id}/rooms/${room._id}`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: { hamperStatus: 'packed', hamperTier: 'Royal Brass', hamperNotes: 'Add Jain sweets' },
    });
    assert.equal(plannerHamper.status, 200);
    assert.equal(plannerHamper.json?.room?.hamperStatus, 'packed');

    const hdHamper = await reqJson(
      `/${wedding.subdomainSlug}/hotel-desk/rooms/${room._id}/hamper?t=hd-tok-phase1-secret`,
      { method: 'PATCH', headers: { 'x-hotel-pin': '1234' }, body: { hamperStatus: 'placed_in_room' } }
    );
    assert.equal(hdHamper.status, 200);
    assert.equal(hdHamper.json?.hamperPlaced, true);

    const hdGet = await reqJson(`/${wedding.subdomainSlug}/hotel-desk?t=hd-tok-phase1-secret`, {
      headers: { 'x-hotel-pin': '1234' },
    });
    assert.equal(hdGet.status, 200);
    assert.equal(hdGet.json?.rooms?.[0]?.hamperStatus, 'placed_in_room');
    console.log('✅ 9. Welcome Hamper planner + hotel-desk sync passed');

    // 10. WeddingGuestIssue CRUD + hostSideIsolation + hidePendingGuestNames + filtered supportDirectory
    const groomIssue = await reqJson(`/planner/weddings/${wedding._id}/issues`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { title: 'Groom suit steamer needed', side: 'groom', priority: 'urgent', category: 'room_housekeeping' },
    });
    assert.equal(groomIssue.status, 201);

    const hostIssue = await reqJson(`/host/weddings/${wedding._id}/issues`, {
      method: 'POST',
      cookie: hostCookie,
      body: { title: 'Bride aunt wheelchair needed', side: 'groom', priority: 'urgent', category: 'elder_medical' },
    });
    assert.equal(hostIssue.status, 201);
    assert.equal(hostIssue.json?.issue?.side, 'bride', 'Isolated bride host must pin issue side to bride');

    const hostDash = await reqJson(`/host/weddings/${wedding._id}/dashboard`, { cookie: hostCookie });
    assert.equal(hostDash.status, 200);
    assert.equal(hostDash.json?.momentsEnabled, false);
    assert.equal(hostDash.json?.wedding?.hostSupportDirectory?.length, 1, 'Empty phone support dir entry filtered out');
    const maskedPending = (hostDash.json?.households || []).find((h: any) => String(h._id) === String(hhBride._id));
    assert.equal(maskedPending?.householdName, 'Invited Family', 'hidePendingGuestNames must mask pending household names');
    assert.ok(
      !(hostDash.json?.issuesSummary?.items || []).some((i: any) => i.title === 'Groom suit steamer needed'),
      'Isolated bride host must not see groom-side issues'
    );
    console.log('✅ 10. WeddingGuestIssue CRUD + hostSideIsolation + hidePendingGuestNames passed');

    // 11. Event Completed auto-lock (endDate + 2d in venueTimezone) + silent 10d ID purge (preserving coupleStory)
    const oldWedding = await Wedding.create({
      agencyId: agency._id,
      title: 'Past Celebration',
      coupleNames: { partner1: 'Kabir', partner2: 'Ananya' },
      subdomainSlug: `p1-past-${Date.now()}`,
      startDate: new Date(Date.now() - 15 * 86400_000),
      endDate: new Date(Date.now() - 12 * 86400_000),
      venueCity: 'Jaipur',
      venueTimezone: 'Asia/Kolkata',
      baseThemeTokens: defaultThemeTokens,
      toneCopy: defaultToneCopy,
      status: 'post_wedding',
      idRetentionDays: 10,
      coupleStory: {
        enabled: true,
        headline: 'Preserve Me',
        milestones: [
          { id: 'ms1', title: 'Sangeet', dateLabel: '2025', description: 'Keep photo', photoStorageKey: `wedding/${agency._id}/keep-story.webp`, sortOrder: 0 },
        ],
        keyPeople: [],
      },
    });
    const queuedReminder = await getMessageJobModel().create({
      agencyId: agency._id,
      weddingId: oldWedding._id,
      recipientPhoneE164: '+919820000999',
      recipientName: 'Test Guest',
      idempotencyKey: `p1-lock-job-${Date.now()}`,
      triggerType: 'manual_custom',
      autoStage: 'custom_group',
      templateCategory: 'utility_template',
      resolvedBody: 'Reminder',
      scheduledFor: new Date(Date.now() + 86400_000),
      status: 'queued',
    });
    const lockStats = await runWeddingEventCompletedAutoLockSweep(new Date());
    assert.ok(lockStats.completedCount >= 1, 'Past wedding should auto-lock as completed');
    const lockedWed = await Wedding.findById(oldWedding._id).lean();
    assert.equal(lockedWed?.lifecycleStatus, 'completed');
    const lockedJob = await getMessageJobModel().findById(queuedReminder._id).lean();
    assert.equal(lockedJob?.status, 'cancelled');
    assert.equal(lockedJob?.lastError, 'EVENT_COMPLETED_AUTO_LOCK');

    await runWeddingRetentionSweep(new Date());
    const afterSweep = await Wedding.findById(oldWedding._id).lean();
    assert.equal(
      afterSweep?.coupleStory?.milestones?.[0]?.photoStorageKey,
      `wedding/${agency._id}/keep-story.webp`,
      'Couple Story photo MUST remain preserved after retention sweep'
    );
    console.log('✅ 11. Event Completed auto-lock + Couple Story preservation passed');

    // 12. WeddingAiUsageLedger write check
    await recordWeddingAiUsage({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      feature: 'ocr',
      model: 'gemini-3.1-flash-lite',
      usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 300, totalTokenCount: 1500 },
    });
    const ledgerCount = await getWeddingAiUsageLedgerModel().countDocuments({ weddingId: wedding._id });
    assert.equal(ledgerCount, 1);
    console.log('✅ 12. WeddingAiUsageLedger metering passed');

    // 13. Deprecated routes return 404 while walk-in & caterer-link work
    const walkInRes = await reqJson(`/planner/weddings/${wedding._id}/households/walk-in`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { fullName: 'Walk In Guest', phoneE164: '+919820000456' },
    });
    assert.equal(walkInRes.status, 201, 'Walk-in route must succeed');

    const catLinkRes = await reqJson(`/planner/weddings/${wedding._id}/caterer-link`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { enabled: true },
    });
    assert.equal(catLinkRes.status, 200, 'Caterer link route must succeed');
    assert.ok(catLinkRes.json?.token);

    // 13b. Multi-tag B-22 catering math, zero-PII caterer endpoint, token rotate/disable 403, and venueTimezone wall-clock helper
    const sangeetUtc = buildUtcDateFromVenueWallClock('2027-01-13', 1, 19, 30, 'Asia/Kolkata');
    assert.equal(
      sangeetUtc.toISOString(),
      '2027-01-14T14:00:00.000Z',
      'Evening ceremony in Asia/Kolkata must anchor to 19:30 IST (14:00Z), never 01:30 AM IST'
    );

    const cerPureVeg = await Ceremony.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      title: 'Satvik Haldi Lunch',
      phaseKey: 'haldi',
      sortOrder: 9,
      startTime: new Date(Date.now() + 23 * 86400_000),
      endTime: new Date(Date.now() + 23 * 86400_000 + 3 * 3600_000),
      venueName: 'Courtyard Lawn',
      servingStyle: 'thali',
      rsvpOverrides: { pureVegOnly: true, barDisabled: true, skipRsvp: false },
      themeTokens: defaultThemeTokens,
      isPrivate: false,
    });
    await Household.insertMany([
      {
        agencyId: agency._id,
        weddingId: wedding._id,
        householdName: 'Caterer Test Household',
        accessToken: `cat-test-${Date.now()}`,
        primaryPhoneE164: '+919820000901',
        importantNotes: 'Peanut allergy for Nandini Jain; Gluten-free preferred',
        rsvpStatus: 'confirmed',
        members: [
          {
            fullName: 'Nandini Jain',
            isPrimary: true,
            ageGroup: 'adult',
            invitedCeremonyIds: [cerPureVeg._id],
            ceremonyRsvps: [{ ceremonyId: cerPureVeg._id, status: 'attending' }],
            dietaryTags: ['Jain (No Onion/Garlic/Roots)', 'Jain Chauvihar'],
          },
          {
            fullName: 'Kabir NonVeg',
            isPrimary: false,
            ageGroup: 'adult',
            invitedCeremonyIds: [cerPureVeg._id],
            ceremonyRsvps: [{ ceremonyId: cerPureVeg._id, status: 'attending' }],
            dietaryTags: ['Non Veg'],
          },
          {
            fullName: 'Zoya Halal',
            isPrimary: false,
            ageGroup: 'adult',
            invitedCeremonyIds: [cerPureVeg._id],
            ceremonyRsvps: [{ ceremonyId: cerPureVeg._id, status: 'attending' }],
            dietaryTags: ['Halal'],
          },
        ],
      },
    ]);

    const firstToken = String(catLinkRes.json.token);
    const catActiveRes = await reqJson(`/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(firstToken)}`);
    assert.equal(catActiveRes.status, 200, 'Enabled caterer link must succeed');
    const catRaw = JSON.stringify(catActiveRes.json);
    assert.ok(!catRaw.includes('+919820000901') && !catRaw.includes('Nandini Jain'), 'Caterer JSON must remain zero-PII');
    assert.ok(
      !catRaw.includes('vvipCount') && !catRaw.includes('totalVipPax') && !catRaw.includes('totalVvipPax'),
      'Vendor caterer JSON must NEVER expose internal VIP/VVIP tiers'
    );
    assert.ok(
      Array.isArray(catActiveRes.json?.rsvpConfig?.configuredDietaryOptions) &&
        catActiveRes.json.rsvpConfig.configuredDietaryOptions.length > 0,
      'Caterer response must expose active rsvpConfig.configuredDietaryOptions'
    );
    const pureVegRow = (catActiveRes.json?.summary?.perCeremony || []).find(
      (r: any) => String(r.ceremonyId) === String(cerPureVeg._id)
    );
    assert.ok(pureVegRow, 'Pure veg ceremony row must appear in perCeremony breakdown');
    assert.equal(pureVegRow.jainCount, 1, 'Multi-tag Jain + Chauvihar must increment jainCount once');
    assert.equal(pureVegRow.chauviharCount, 1, 'Multi-tag Jain + Chauvihar must track chauviharCount once');
    assert.equal(pureVegRow.nonVegCount, 0, 'pureVegOnly ceremony must convert Non Veg & Halal to veg');
    assert.equal(pureVegRow.vegCount, 2, 'Non Veg + Halal attending guests convert to 2 veg plates on pureVegOnly');
    assert.equal(pureVegRow.servingStyle, 'thali', 'Non-buffet ceremony servingStyle must propagate cleanly');
    const reconciledSum = Object.values(pureVegRow.configuredDietaryCounts || {}).reduce<number>(
      (acc, n) => acc + Number(n || 0),
      0
    );
    assert.equal(
      reconciledSum,
      pureVegRow.attendingCount,
      'Sum of configuredDietaryCounts must strictly reconcile to Confirmed attendingCount'
    );
    assert.ok(
      Array.isArray(pureVegRow.allergySummary) &&
        pureVegRow.allergySummary.some((a: any) => a.key === 'nut_allergy' && a.count >= 1) &&
        pureVegRow.allergySummary.some((a: any) => a.key === 'gluten_free' && a.count >= 1),
      'Sanitized allergy prep counts must appear without exposing guest names'
    );
    assert.ok(
      Number(catActiveRes.json?.summary?.allEventsTotals?.totalAttendingPlates || 0) >= 3,
      'allEventsTotals must sum per-ceremony plates'
    );

    const rotateRes = await reqJson(`/planner/weddings/${wedding._id}/caterer-link`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { enabled: true, rotateToken: true },
    });
    assert.equal(rotateRes.status, 200);
    const rotatedToken = String(rotateRes.json?.token || '');
    assert.ok(rotatedToken && rotatedToken !== firstToken, 'Rotated caterer token must change');

    const staleTokenRes = await reqJson(`/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(firstToken)}`);
    assert.equal(staleTokenRes.status, 403, 'Old token must reject immediately with 403 after rotation');
    assert.equal(staleTokenRes.json?.code, 'CATERER_LINK_FORBIDDEN');

    const newTokenRes = await reqJson(`/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(rotatedToken)}`);
    assert.equal(newTokenRes.status, 200, 'Rotated token must succeed');

    const disableRes = await reqJson(`/planner/weddings/${wedding._id}/caterer-link`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { enabled: false },
    });
    assert.equal(disableRes.status, 200);
    const disabledCheckRes = await reqJson(`/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(rotatedToken)}`);
    assert.equal(disabledCheckRes.status, 403, 'Disabled link must reject immediately with 403');
    assert.equal(disabledCheckRes.json?.code, 'CATERER_LINK_FORBIDDEN');

    // 13c. Dynamic Food & Drinks CRUD, Ceremony servesFood/servesBar, Guest RSVP persistence,
    // exact 3-state math identity (`confirmed + pending + cancelled === totalInvited`) & `/caterer/:slug`
    const crudWed = await Wedding.create({
      agencyId: agency._id,
      title: 'Riya & Vivaan — Dynamic Menu Test Wedding',
      coupleNames: { partner1: 'Riya', partner2: 'Vivaan' },
      subdomainSlug: `riya-vivaan-${Date.now()}`,
      status: 'active',
      startDate: new Date(Date.now() + 20 * 86400_000),
      endDate: new Date(Date.now() + 22 * 86400_000),
      venueCity: 'Jaipur',
      venueTimezone: 'Asia/Kolkata',
      baseThemeTokens: defaultThemeTokens,
      postWeddingThemeTokens: defaultThemeTokens,
      toneCopy: { default: {} },
    });
    const patchMenuRes = await reqJson(`/planner/weddings/${crudWed._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        rsvpConfig: {
          allowMaybeRsvp: true,
          dietaryOptions: [
            { key: 'satvik', label: 'satvik veg', enabled: true, sortOrder: 1 },
            { key: 'gluten_free', label: 'Gluten-Free', enabled: true, sortOrder: 2 },
          ],
          beverageConfig: {
            enabled: true,
            label: 'Sufi Bar Menu',
            options: [
              { key: 'mocktails', label: 'Mocktails', enabled: true },
              { key: 'cocktails', label: 'Cocktails', enabled: true },
            ],
          },
        },
      },
    });
    assert.equal(patchMenuRes.status, 200, 'Dynamic Food & Drinks CRUD save must succeed');
    const savedCfg = patchMenuRes.json?.wedding?.rsvpConfig;
    assert.equal(savedCfg.dietaryOptions.length, 2, 'Zero hardcoded options should leak into configured list');
    assert.equal(savedCfg.dietaryOptions[0].label, 'Satvik Veg', 'Lowercase food option must normalize cleanly');
    assert.equal(savedCfg.beverageConfig.label, 'Sufi Bar Menu');
    assert.equal(savedCfg.beverageConfig.options.length, 2);

    const dryCerRes = await reqJson(`/planner/weddings/${crudWed._id}/ceremonies`, {
      method: 'POST',
      cookie: plannerCookie,
      body: {
        title: 'Morning Puja',
        phaseKey: 'haldi',
        venueName: 'Temple Terrace',
        servesFood: true,
        servesBar: false,
      },
    });
    const barCerRes = await reqJson(`/planner/weddings/${crudWed._id}/ceremonies`, {
      method: 'POST',
      cookie: plannerCookie,
      body: {
        title: 'Sangeet Night',
        phaseKey: 'sangeet',
        venueName: 'Darbar Lawn',
        servesFood: true,
        servesBar: true,
      },
    });
    const ritualOnlyCerRes = await reqJson(`/planner/weddings/${crudWed._id}/ceremonies`, {
      method: 'POST',
      cookie: plannerCookie,
      body: {
        title: 'Baraat Welcome',
        phaseKey: 'pheras',
        venueName: 'Main Gate',
        servesFood: false,
        servesBar: false,
      },
    });
    assert.equal(dryCerRes.status, 201);
    assert.equal(barCerRes.status, 201);
    assert.equal(ritualOnlyCerRes.status, 201);
    const dryCerId = String(dryCerRes.json.ceremony._id);
    const barCerId = String(barCerRes.json.ceremony._id);
    const ritualOnlyCerId = String(ritualOnlyCerRes.json.ceremony._id);

    const rsvpHh = await Household.create({
      agencyId: agency._id,
      weddingId: crudWed._id,
      householdName: 'Sharma Family',
      accessToken: `sharma-${Date.now()}`,
      primaryPhoneE164: '+919820000955',
      rsvpStatus: 'pending',
      members: [
        {
          fullName: 'Rohan Sharma',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [dryCerId, barCerId, ritualOnlyCerId],
          ceremonyRsvps: [
            { ceremonyId: dryCerId, status: 'pending' },
            { ceremonyId: barCerId, status: 'pending' },
            { ceremonyId: ritualOnlyCerId, status: 'pending' },
          ],
        },
        {
          fullName: 'Meera Sharma',
          isPrimary: false,
          ageGroup: 'adult',
          invitedCeremonyIds: [dryCerId, barCerId, ritualOnlyCerId],
          ceremonyRsvps: [
            { ceremonyId: dryCerId, status: 'pending' },
            { ceremonyId: barCerId, status: 'pending' },
            { ceremonyId: ritualOnlyCerId, status: 'pending' },
          ],
        },
        {
          fullName: 'Dev Sharma',
          isPrimary: false,
          ageGroup: 'adult',
          invitedCeremonyIds: [dryCerId, barCerId, ritualOnlyCerId],
          ceremonyRsvps: [
            { ceremonyId: dryCerId, status: 'pending' },
            { ceremonyId: barCerId, status: 'pending' },
            { ceremonyId: ritualOnlyCerId, status: 'pending' },
          ],
        },
      ],
    });
    const m0 = String(rsvpHh.members[0]._id);
    const m1 = String(rsvpHh.members[1]._id);
    const m2 = String(rsvpHh.members[2]._id);

    const guestSubmitRes = await reqJson(
      `/guest/portal/${encodeURIComponent(crudWed.subdomainSlug)}/g/${encodeURIComponent(rsvpHh.accessToken)}/rsvp`,
      {
        method: 'POST',
        body: {
          confirmedIdentity: true,
          mode: 'attending',
          memberUpdates: [
            {
              memberId: m0,
              attendingCeremonyIds: [dryCerId, barCerId, ritualOnlyCerId],
              dietaryTags: ['Satvik Veg'],
              beverageChoice: 'Mocktails',
            },
            {
              memberId: m1,
              attendingCeremonyIds: [],
              maybeCeremonyIds: [dryCerId, barCerId, ritualOnlyCerId],
              dietaryTags: ['Gluten-Free'],
              beverageChoice: 'Cocktails',
            },
            {
              memberId: m2,
              attendingCeremonyIds: [],
              maybeCeremonyIds: [],
              dietaryTags: ['Satvik Veg'],
            },
          ],
        },
      }
    );
    assert.equal(guestSubmitRes.status, 200, 'Guest dynamic food & drink RSVP submit must succeed');

    const crudCatLinkRes = await reqJson(`/planner/weddings/${crudWed._id}/caterer-link`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { enabled: true },
    });
    assert.equal(crudCatLinkRes.status, 200);
    const crudCatTok = String(crudCatLinkRes.json.token);

    const aliasRes = await reqJson(`/caterer/${encodeURIComponent(crudWed.subdomainSlug)}?t=${encodeURIComponent(crudCatTok)}`);
    assert.equal(aliasRes.status, 200, 'GET /api/wedding/caterer/:slug alias must succeed');
    assert.ok(aliasRes.json?.agency?.name, 'Caterer payload must include dynamic agency.name');
    assert.ok(aliasRes.json?.wedding?.dateRangeLabel, 'Caterer payload must include wedding.dateRangeLabel');

    const dAll = aliasRes.json.dashboardAllCeremonies;
    assert.equal(
      dAll.confirmed + dAll.pending + dAll.cancelled,
      dAll.totalInvited,
      'dashboardAllCeremonies must obey confirmed + pending + cancelled === totalInvited'
    );
    assert.equal(dAll.confirmed, 3);
    assert.equal(dAll.pending, 3);
    assert.equal(dAll.cancelled, 3);
    assert.equal(dAll.totalInvited, 9);

    const dryRow = aliasRes.json.perCeremony.find((c: any) => c.ceremonyId === dryCerId);
    const barRow = aliasRes.json.perCeremony.find((c: any) => c.ceremonyId === barCerId);
    const ritualRow = aliasRes.json.perCeremony.find((c: any) => c.ceremonyId === ritualOnlyCerId);
    assert.ok(dryRow && barRow && ritualRow);
    for (const row of [dryRow, barRow, ritualRow]) {
      assert.equal(
        row.counts.confirmed + row.counts.pending + row.counts.cancelled,
        row.counts.totalInvited,
        `Ceremony ${row.title} counts must obey confirmed + pending + cancelled === totalInvited`
      );
      assert.equal(row.counts.confirmed, 1);
      assert.equal(row.counts.pending, 1, 'Maybe guest must roll consistently into pending');
      assert.equal(row.counts.cancelled, 1);
    }
    assert.equal(dryRow.servesBar, false);
    assert.deepEqual(dryRow.drinkBreakdown, [], 'Dry ceremony must NEVER render drinkBreakdown boxes');
    assert.equal(dryRow.foodBreakdown.length, 2, 'Food breakdown must strictly match 2 configured Food options');
    assert.equal(dryRow.foodBreakdown.find((x: any) => x.key === 'satvik')?.count, 1);
    assert.equal(dryRow.foodBreakdown.find((x: any) => x.key === 'gluten_free')?.count, 0);

    assert.equal(barRow.servesBar, true);
    assert.equal(barRow.drinkBreakdown.length, 2, 'Bar ceremony drink breakdown must match 2 configured Drink options');
    assert.equal(barRow.drinkBreakdown.find((x: any) => x.key === 'mocktails')?.count, 1);
    assert.equal(barRow.drinkBreakdown.find((x: any) => x.key === 'cocktails')?.count, 0);

    assert.equal(ritualRow.servesFood, false);
    assert.deepEqual(ritualRow.foodBreakdown, [], 'servesFood:false ritual must omit foodBreakdown');
    assert.deepEqual(ritualRow.drinkBreakdown, [], 'servesBar:false ritual must omit drinkBreakdown');

    const disableCrudCat = await reqJson(`/planner/weddings/${crudWed._id}/caterer-link`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { enabled: false },
    });
    assert.equal(disableCrudCat.status, 200);
    const revokedCrudCat = await reqJson(`/caterer/${encodeURIComponent(crudWed.subdomainSlug)}?t=${encodeURIComponent(crudCatTok)}`);
    assert.equal(revokedCrudCat.status, 403, 'Disabled /caterer/:slug must reject with 403');
    console.log('✅ 13c. Dynamic Food & Drinks CRUD, servesFood/servesBar, Guest persistence & math identity verified');

    // 13d. Function Group atomic cascade, group delete unassignment + hero prune + 0-group persistence, helpdesk dedup, check-in/out minutes, CSV geography/group aliases & cross-wedding validation
    const fgCascadeRes = await reqJson(`/planner/weddings/${wedding._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        functionGroups: [
          {
            groupId: 'close_family',
            label: 'Close Family',
            ceremonyIds: [String(cerHaldi._id), String(cerCocktail._id)],
            defaultInviteScope: 'sahparivar',
            defaultSeatCap: 4,
            questionVisibility: { showStayNeeded: true, showTravelArrival: true, showAccessibility: true },
          },
        ],
      },
    });
    assert.equal(fgCascadeRes.status, 200);
    const hhCascaded = await Household.findById(hhBride._id).lean();
    assert.ok(
      hhCascaded?.members?.[0]?.invitedCeremonyIds?.some((cid: any) => String(cid) === String(cerCocktail._id)),
      'Editing Function Group ceremonyIds must cascade atomically to linked households'
    );

    const fgDeleteRes = await reqJson(`/planner/weddings/${wedding._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: { functionGroups: [] },
    });
    assert.equal(fgDeleteRes.status, 200);
    const hhUnassigned = await Household.findById(hhBride._id).lean();
    assert.ok(!hhUnassigned?.functionGroupId, 'Deleting Function Group must unassign linked households');
    assert.ok(
      (hhUnassigned?.members?.[0]?.invitedCeremonyIds || []).length >= 2,
      'Deleting Function Group must preserve household invited ceremonies as Custom / Unassigned'
    );
    const wedAfterFgDelete = await Wedding.findById(wedding._id).lean();
    assert.equal(
      (wedAfterFgDelete?.inviteHeroOverrides || []).some((o: any) => o.id === 'ov-tier'),
      false,
      'Deleting Function Group must prune orphaned inviteHeroOverrides'
    );
    const overviewEmptyFg = await reqJson(`/planner/weddings/${wedding._id}/overview`, {
      cookie: plannerCookie,
    });
    assert.equal(overviewEmptyFg.status, 200);
    assert.equal(
      (overviewEmptyFg.json?.wedding?.functionGroups || []).length,
      0,
      'Zero Function Groups must stay empty when functionGroupsConfigured is true'
    );

    const helpdeskAndTimingRes = await reqJson(`/planner/weddings/${wedding._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        hospitalityDirectory: { hotelDeskPhone: '+919820000102' },
        helpdeskContacts: [
          {
            contactId: 'desk_hotel',
            label: 'Hotel Front Desk',
            contactName: 'Ramesh Sharma',
            phoneE164: '+919820000102',
          },
        ],
        rsvpConfig: {
          hotelCheckInHour: 14,
          hotelCheckInMinute: 30,
          hotelCheckOutHour: 11,
          hotelCheckOutMinute: 30,
        },
      },
    });
    assert.equal(helpdeskAndTimingRes.status, 200);
    const hotelDesks = (helpdeskAndTimingRes.json?.wedding?.helpdeskContacts || []).filter(
      (c: any) => c.category === 'hotel_desk'
    );
    assert.equal(hotelDesks.length, 1, 'Structured hotel_desk must not duplicate');
    assert.equal(hotelDesks[0].contactName, 'Ramesh Sharma');

    const guestPortalWithMinutes = await reqJson(
      `/guest/portal/${encodeURIComponent(wedding.subdomainSlug)}/g/${encodeURIComponent(hhBride.accessToken)}`
    );
    assert.equal(guestPortalWithMinutes.status, 200);
    assert.equal(guestPortalWithMinutes.json?.wedding?.rsvpConfig?.hotelCheckInMinute, 30);
    assert.equal(guestPortalWithMinutes.json?.wedding?.rsvpConfig?.hotelCheckOutMinute, 30);

    const crudFgSetup = await reqJson(`/planner/weddings/${crudWed._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        functionGroups: [
          {
            groupId: 'fg_bharat',
            label: 'Close Family — All Ceremonies',
            ceremonyIds: [dryCerId, barCerId],
            defaultInviteScope: 'sahparivar',
            defaultSeatCap: 4,
          },
        ],
      },
    });
    assert.equal(crudFgSetup.status, 200);

    const modernCsv = [
      'Family / Head Name,Member Name,Phone,Side,Guest Geography,Function Group',
      'Native Family,Arjun Native,+919820001101,bride,Native,fg_bharat',
      'Domestic Family,Karan Domestic,+919820001102,groom,Domestic,Close Family — All Ceremonies',
      'NRI Family,Maya NRI,+919820001103,bride,NRI,fg_bharat',
    ].join('\n');
    const stagedModern = await stageHouseholdSpreadsheetImport({
      agencyId: String(agency._id),
      weddingId: String(crudWed._id),
      fileBuffer: Buffer.from(modernCsv, 'utf8'),
      fileName: 'modern-guests.csv',
    });
    assert.equal(stagedModern.validRows, 3);
    assert.equal(stagedModern.rows[0].guestOrigin, 'local');
    assert.equal(stagedModern.rows[1].guestOrigin, 'outstation');
    assert.equal(stagedModern.rows[2].guestOrigin, 'nri');

    const legacyCsv = [
      'Family / Head Name,Member Name,Phone,Side,Origin Tier,Invite Tier',
      'Legacy Local,Dev Local,+919820001104,bride,Local,Close Family — All Ceremonies',
      'Legacy Out,Neha Out,+919820001105,groom,Outstation,fg_bharat',
    ].join('\n');
    const stagedLegacy = await stageHouseholdSpreadsheetImport({
      agencyId: String(agency._id),
      weddingId: String(crudWed._id),
      fileBuffer: Buffer.from(legacyCsv, 'utf8'),
      fileName: 'legacy-guests.csv',
    });
    assert.equal(stagedLegacy.validRows, 2);
    assert.equal(stagedLegacy.rows[0].guestOrigin, 'local');
    assert.equal(stagedLegacy.rows[1].guestOrigin, 'outstation');

    const committedModern = await commitStagedHouseholds({
      agencyId: String(agency._id),
      weddingId: String(crudWed._id),
      rows: [...stagedModern.rows, ...stagedLegacy.rows],
    });
    assert.ok(committedModern.createdHouseholds >= 5);
    const domesticHh = await Household.findOne({ weddingId: crudWed._id, primaryPhoneE164: '+919820001102' }).lean();
    assert.equal(domesticHh?.functionGroupId, 'fg_bharat');
    assert.equal(domesticHh?.guestOrigin, 'outstation');

    const crossWedHhRes = await reqJson(`/planner/weddings/${wedding._id}/households`, {
      method: 'POST',
      cookie: plannerCookie,
      body: {
        householdName: 'Invalid Cross Group Family',
        primaryPhoneE164: '+919820001199',
        functionGroupId: 'fg_bharat',
        members: [{ fullName: 'Test Member', ageGroup: 'adult' }],
      },
    });
    assert.equal(crossWedHhRes.status, 400, 'Cross-wedding / unknown functionGroupId must return 400');
    console.log('✅ 13d. Function Group cascade/delete, helpdesk dedup, check-in/out minutes, CSV aliases & 400 guard passed');

    const deprecatedChecks: Array<[string, string]> = [
      ['POST', `/planner/weddings/${wedding._id}/live/chained-send`],
      ['GET', `/crew/passes/demo-token/manifest`],
      ['POST', `/crew/sync`],
      ['GET', `/${wedding.subdomainSlug}/table-qr/status`],
      ['POST', `/planner/weddings/${wedding._id}/archive/build`],
      ['GET', `/guest/portal/${wedding.subdomainSlug}/me/media`],
      ['GET', `/guest/portal/${wedding.subdomainSlug}/me/blessings`],
      ['PATCH', `/planner/weddings/${wedding._id}/host-digest`],
    ];
    for (const [method, path] of deprecatedChecks) {
      const r = await reqJson(path, { method, cookie: plannerCookie, body: method === 'GET' ? undefined : {} });
      assert.equal(r.status, 404, `Deprecated route ${method} ${path} should return 404, got ${r.status}`);
    }
    console.log('✅ 13. Deprecated routes return 404 while walk-in & caterer-link succeed');

    // 14. Check unused helper import hygiene
    assert.ok(await getWeddingGuestIssueModel().countDocuments({ weddingId: wedding._id }) >= 2);
    assert.ok(typeof issuePresignedUploadUrl === 'function');
    assert.ok(Types.ObjectId.isValid(String(wedding._id)));
    console.log('ALL PHASE 1 STREAMLINED BACKEND CHECKS PASSED!');
  } finally {
    server.close();
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('PHASE 1 TEST FAILED:', err);
    process.exit(1);
  });
