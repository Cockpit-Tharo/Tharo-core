import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import {
  HOST_COOKIE_NAME,
  PLANNER_COOKIE_NAME,
  signWeddingUserJwt,
} from '../middleware/weddingAuth';
import {
  computeInclusiveWeddingDays,
  normalizeEstimatedInt,
  normalizeSplitParentsInput,
  normalizeWeddingHashtag,
} from '../services/weddingPortfolioService';
import {
  getActivityLogModel,
  getCeremonyModel,
  getHouseholdModel,
  getRoomModel,
  getTravelBatchModel,
  getWeddingAgencyModel,
  getWeddingModelDef,
  getWeddingUserModel,
} from '../models';

async function run() {
  // 1. Pure domain helper unit checks
  assert.equal(normalizeWeddingHashtag('Ananya Kabir 2027'), '#AnanyaKabir2027');
  assert.equal(normalizeWeddingHashtag('###DiyaWedsKabir'), '#DiyaWedsKabir');
  assert.equal(normalizeWeddingHashtag('   '), undefined);
  assert.equal(normalizeEstimatedInt('450', 50000), 450);
  assert.equal(normalizeEstimatedInt(-10, 50000), undefined);
  assert.equal(
    computeInclusiveWeddingDays('2027-01-13T00:00:00.000Z', '2027-01-15T00:00:00.000Z'),
    3
  );
  assert.equal(
    computeInclusiveWeddingDays('2027-01-13T00:00:00.000Z', '2027-01-13T00:00:00.000Z'),
    1
  );

  const normalizedParents = normalizeSplitParentsInput({
    brideFather: 'Shri Ramesh Sharma',
    brideMother: 'Smt. Sunita Sharma',
    groomFather: 'Shri Rajeev Patel',
    groomMother: 'Smt. Meera Patel',
  });
  assert.equal(normalizedParents?.brideFather, 'Shri Ramesh Sharma');
  assert.equal(normalizedParents?.brideMother, 'Smt. Sunita Sharma');
  assert.equal(normalizedParents?.brideParents, 'Smt. Sunita Sharma & Shri Ramesh Sharma');
  assert.equal(normalizedParents?.groomParents, 'Smt. Meera Patel & Shri Rajeev Patel');

  const clearedMother = normalizeSplitParentsInput({ brideMother: '' }, normalizedParents);
  assert.equal(clearedMother?.brideMother, undefined);
  assert.equal(clearedMother?.brideFather, 'Shri Ramesh Sharma');
  assert.equal(clearedMother?.brideParents, 'Shri Ramesh Sharma');
  console.log('✅ 1. Split parents, hashtag, scale & day-count helpers passed');

  // 2. Spin up isolated MongoMemoryServer + Wedding Router
  const mongod = await MongoMemoryServer.create();
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection(uri);
  await ensureSystemPresetsSeeded();

  const app = express();
  app.use(cookieParser());
  app.use(express.json({ limit: '5mb' }));
  app.use('/api/wedding', weddingRouter);

  const server = app.listen(0);
  const port = (server.address() as any).port;
  const base = `http://127.0.0.1:${port}/api/wedding`;

  const reqJson = async (
    path: string,
    opts: { method?: string; body?: any; cookie?: string } = {}
  ) => {
    const res = await fetch(`${base}${path}`, {
      method: opts.method || 'GET',
      headers: {
        'content-type': 'application/json',
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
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
    return { status: res.status, json };
  };

  try {
    const Agency = getWeddingAgencyModel();
    const WeddingUser = getWeddingUserModel();
    const agency = await Agency.create({
      name: 'Royal Portfolio Studio',
      slug: `portfolio-studio-${Date.now()}`,
      primaryEmail: 'super@portfolio.test',
      primaryPhoneE164: '+919820000901',
    });
    await applyInternalEntitlementUpdate({
      agencyId: String(agency._id),
      planType: 'pro_agency',
      addEventCredits: 5,
      maxActiveWeddings: 10,
      idempotencyKey: `portfolio-seed-${Date.now()}`,
    });

    const superUser = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Super Admin',
      email: 'super@portfolio.test',
      phoneE164: '+919820000901',
      isActive: true,
    });
    const subAdmin = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      agencyRole: 'admin',
      name: 'Co Planner',
      email: 'co@portfolio.test',
      phoneE164: '+919820000902',
      isActive: true,
    });

    const superCookie = `${PLANNER_COOKIE_NAME}=${signWeddingUserJwt({
      userId: String(superUser._id),
      agencyId: String(agency._id),
      role: 'planner',
      agencyRole: 'super_admin',
      name: superUser.name,
      allowedWeddingIds: [],
    })}`;
    const subAdminCookie = `${PLANNER_COOKIE_NAME}=${signWeddingUserJwt({
      userId: String(subAdmin._id),
      agencyId: String(agency._id),
      role: 'planner',
      agencyRole: 'admin',
      name: subAdmin.name,
      allowedWeddingIds: [],
    })}`;

    // 3. POST /planner/weddings with split parents, roles, hashtag & estimates
    const createRes1 = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Priya',
        partner2: 'Pravin',
        coupleRoles: { partner1Role: 'bride', partner2Role: 'groom' },
        parentsNames: {
          brideFather: 'Shri Arvind Verma',
          brideMother: 'Smt. Kavita Verma',
          groomFather: 'Shri Mohan Kapoor',
          groomMother: 'Smt. Rekha Kapoor',
        },
        hashtag: 'PriyaWedsPravin',
        estimatedGuests: 320,
        estimatedRoomBlocks: 85,
        startDate: '2027-01-13',
        endDate: '2027-01-15',
        venueCity: 'Udaipur',
        venueCountry: 'IN',
        venueTimezone: 'Asia/Kolkata',
        venueSetting: 'palace_fort',
        community: 'hindu',
        dietaryPreset: 'pure_veg',
        autoSeedCeremonies: true,
      },
    });
    assert.equal(createRes1.status, 201, `Create failed: ${JSON.stringify(createRes1.json)}`);
    const w1 = createRes1.json.wedding;
    assert.ok(w1?._id);
    assert.equal(w1.hashtag, '#PriyaWedsPravin');
    assert.equal(w1.coupleNames?.partner1Role, 'bride');
    assert.equal(w1.coupleNames?.partner2Role, 'groom');
    assert.equal(w1.parentsNames?.brideFather, 'Shri Arvind Verma');
    assert.equal(w1.parentsNames?.brideMother, 'Smt. Kavita Verma');
    assert.equal(w1.parentsNames?.brideParents, 'Smt. Kavita Verma & Shri Arvind Verma');
    assert.equal(w1.estimatedGuests, 320);
    assert.equal(w1.estimatedRoomBlocks, 85);

    const agencyAfterCreate = await Agency.findById(agency._id).lean();
    assert.equal(Number(agencyAfterCreate?.entitlements?.eventCreditsRemaining), 4);
    console.log('✅ 2. POST /planner/weddings split parents + roles + credits passed');

    // Create a second wedding for cascade delete with households test
    const createRes2 = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Mira',
        partner2: 'Rohan',
        startDate: '2027-02-10',
        endDate: '2027-02-12',
        venueCity: 'Jaipur',
        autoSeedCeremonies: true,
      },
    });
    assert.equal(createRes2.status, 201);
    const w2 = createRes2.json.wedding;

    // 4. PATCH /planner/weddings/:id (update split parents, hashtag, status: 'live' -> 'completed')
    const patchRes = await reqJson(`/planner/weddings/${w1._id}`, {
      method: 'PATCH',
      cookie: superCookie,
      body: {
        hashtag: 'PriyaPravin2027',
        parentsNames: { brideFather: 'Late Shri Arvind Verma' },
        sacredCrest: '',
        status: 'live',
      },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json.wedding?.hashtag, '#PriyaPravin2027');
    assert.equal(patchRes.json.wedding?.parentsNames?.brideFather, 'Late Shri Arvind Verma');
    assert.equal(patchRes.json.wedding?.parentsNames?.brideMother, 'Smt. Kavita Verma');
    assert.equal(patchRes.json.wedding?.sacredCrest || '', '');
    assert.equal(patchRes.json.wedding?.status, 'live');
    assert.equal(patchRes.json.wedding?.lifecycleStatus, 'active');

    // Host intake split parents -> apply-intake
    const hostUser = await WeddingUser.create({
      agencyId: agency._id,
      weddingId: w1._id,
      role: 'host',
      hostSide: 'bride',
      name: 'Mama Verma',
      phoneE164: '+919820000909',
      allowedWeddingIds: [w1._id],
      weddingPermissions: [{ weddingId: w1._id, access: 'edit' }],
      isActive: true,
    });
    const hostCookie = `${HOST_COOKIE_NAME}=${signWeddingUserJwt({
      userId: String(hostUser._id),
      agencyId: String(agency._id),
      role: 'host',
      hostSide: 'bride',
      name: hostUser.name,
      allowedWeddingIds: [String(w1._id)],
    })}`;
    const intakeRes = await reqJson(`/host/weddings/${w1._id}/intake`, {
      method: 'POST',
      cookie: hostCookie,
      body: {
        brideFather: 'Shri Arvind Verma Ji',
        brideMother: 'Smt. Kavita Devi Verma',
        groomFather: 'Shri Mohan Lal Kapoor',
        groomMother: 'Smt. Rekha Kapoor',
      },
    });
    assert.equal(intakeRes.status, 200, `Host intake failed: ${JSON.stringify(intakeRes.json)}`);

    const applyIntakeRes = await reqJson(`/planner/weddings/${w1._id}/host-intake/apply`, {
      method: 'POST',
      cookie: superCookie,
      body: {},
    });
    assert.equal(applyIntakeRes.status, 200);
    assert.equal(applyIntakeRes.json.wedding?.parentsNames?.brideMother, 'Smt. Kavita Devi Verma');
    assert.equal(applyIntakeRes.json.wedding?.parentsNames?.groomFather, 'Shri Mohan Lal Kapoor');
    console.log('✅ 3. PATCH & Host Intake split-parent flow passed');

    // 5. Seed Households (canonical ceremonyRsvps per member), Rooms & TravelBatches and check batched GET /planner/weddings stats
    const Household = getHouseholdModel();
    const Room = getRoomModel();
    const TravelBatch = getTravelBatchModel();
    const dummyCerId = new mongoose.Types.ObjectId();
    await Household.create({
      agencyId: agency._id,
      weddingId: w1._id,
      householdName: 'Sharma Family',
      accessToken: 'tok-sharma-1',
      side: 'bride',
      primaryPhoneE164: '+919820001111',
      invitedSeatCap: 4,
      rsvpStatus: 'partial',
      members: [
        { fullName: 'Suresh', ceremonyRsvps: [{ ceremonyId: dummyCerId, status: 'attending' }] },
        { fullName: 'Anita', ceremonyRsvps: [{ ceremonyId: dummyCerId, status: 'attending' }] },
        { fullName: 'Riya', ceremonyRsvps: [{ ceremonyId: dummyCerId, status: 'pending' }] },
        { fullName: 'Karan', ceremonyRsvps: [{ ceremonyId: dummyCerId, status: 'declined' }] },
      ],
    });
    await Household.create({
      agencyId: agency._id,
      weddingId: w2._id,
      householdName: 'Mehta Family',
      accessToken: 'tok-mehta-2',
      side: 'groom',
      primaryPhoneE164: '+919820002222',
      invitedSeatCap: 2,
      rsvpStatus: 'confirmed',
      members: [
        { fullName: 'Amit', ceremonyRsvps: [{ ceremonyId: dummyCerId, status: 'attending' }] },
      ],
    });
    await Room.create([
      {
        agencyId: agency._id,
        weddingId: w1._id,
        hotelName: 'Taj Lake',
        roomNumber: '101',
        capacity: 2,
        assignedHouseholdId: new mongoose.Types.ObjectId(),
      },
      {
        agencyId: agency._id,
        weddingId: w1._id,
        hotelName: 'Taj Lake',
        roomNumber: '102',
        capacity: 2,
      },
    ]);
    await TravelBatch.create({
      agencyId: agency._id,
      weddingId: w1._id,
      batchLabel: 'Morning Flight Batch',
      windowStart: new Date(),
      windowEnd: new Date(Date.now() + 3600_000),
      vehicleLabel: 'Innova Crysta 1',
    });

    const listRes = await reqJson('/planner/weddings', { cookie: superCookie });
    assert.equal(listRes.status, 200);
    const listedW1 = listRes.json.weddings.find((w: any) => String(w._id) === String(w1._id));
    assert.ok(listedW1, 'w1 should appear in list');
    assert.equal(listedW1.daysCount, 3);
    assert.ok(listedW1.stats.ceremoniesCount >= 1);
    assert.equal(listedW1.stats.householdsCount, 1);
    assert.equal(listedW1.stats.totalGuests, 4);
    assert.equal(listedW1.stats.confirmedGuests, 2);
    assert.equal(listedW1.stats.pendingGuests, 1);
    assert.equal(listedW1.stats.declinedGuests, 1);
    assert.equal(listedW1.stats.roomsTotal, 2);
    assert.equal(listedW1.stats.roomsAssigned, 1);
    assert.equal(listedW1.stats.pickupsTotal, 1);
    console.log('✅ 4. Batched live ops stats in GET /planner/weddings passed');

    // 6. Create an unpublished empty wedding to verify conditional 1-credit refund on delete
    const createRes3 = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Dev',
        partner2: 'Tara',
        startDate: '2027-03-01',
        endDate: '2027-03-02',
        venueCity: 'Goa',
        autoSeedCeremonies: true,
      },
    });
    assert.equal(createRes3.status, 201);
    const w3 = createRes3.json.wedding;
    const creditsBeforeDelete = Number(
      (await Agency.findById(agency._id).lean())?.entitlements?.eventCreditsRemaining
    );
    assert.equal(creditsBeforeDelete, 2);

    // Non-super_admin must get 403
    const forbiddenDel = await reqJson(`/planner/weddings/${w3._id}`, {
      method: 'DELETE',
      cookie: subAdminCookie,
    });
    assert.equal(forbiddenDel.status, 403, 'Sub-admin must not delete weddings');

    // Delete unpublished 0-household w3 -> refunds 1 credit & cascades ceremonies/activity
    const delEmptyRes = await reqJson(`/planner/weddings/${w3._id}`, {
      method: 'DELETE',
      cookie: superCookie,
    });
    assert.equal(delEmptyRes.status, 200);
    assert.equal(delEmptyRes.json.creditRefunded, true);
    const creditsAfterRefund = Number(
      (await Agency.findById(agency._id).lean())?.entitlements?.eventCreditsRemaining
    );
    assert.equal(creditsAfterRefund, 3);
    assert.equal(await getCeremonyModel().countDocuments({ weddingId: w3._id }), 0);

    // Delete w2 (has 1 household) -> cascades children WITHOUT refunding credit
    const delWithGuestsRes = await reqJson(`/planner/weddings/${w2._id}`, {
      method: 'DELETE',
      cookie: superCookie,
    });
    assert.equal(delWithGuestsRes.status, 200);
    assert.equal(delWithGuestsRes.json.creditRefunded, false);
    const creditsAfterNoRefund = Number(
      (await Agency.findById(agency._id).lean())?.entitlements?.eventCreditsRemaining
    );
    assert.equal(creditsAfterNoRefund, 3);
    assert.equal(await Household.countDocuments({ weddingId: w2._id }), 0);
    assert.equal(await getWeddingModelDef().countDocuments({ _id: w2._id }), 0);
    assert.equal(await getActivityLogModel().countDocuments({ weddingId: w2._id }), 0);
    console.log('✅ 5. Super-Admin cascade delete & conditional refund guard passed');

    // 7. Drawer-streamlined creation & non-destructive PATCH checks:
    //    - empty dietaryPresets: [] + weddingMode: 'local' + omitted venueSetting/sacredCrest/tonePackKey/firstFamilyHost
    const hostsCountBeforeStreamlined = await WeddingUser.countDocuments({
      agencyId: agency._id,
      role: 'host',
    });
    const emptyDietRes = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Kabir',
        partner2: 'Meera',
        startDate: '2027-04-10',
        endDate: '2027-04-12',
        weddingMode: 'local',
        venueCity: 'Mumbai',
        dietaryPresets: [],
        subdomainSlug: 'kabir-meera-2027',
        autoSeedCeremonies: false,
      },
    });
    assert.equal(emptyDietRes.status, 201, `Empty diet create failed: ${JSON.stringify(emptyDietRes.json)}`);
    const wLocal = emptyDietRes.json.wedding;
    assert.equal(wLocal.weddingMode, 'local');
    assert.deepEqual(wLocal.dietaryPresets, []);
    assert.equal(
      await WeddingUser.countDocuments({ agencyId: agency._id, role: 'host' }),
      hostsCountBeforeStreamlined,
      'Creating without firstFamilyHost must not spawn host records'
    );

    // Multi-select dietary with case-insensitive dedupe & RSVP sync
    const multiDietRes = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Raghav',
        partner2: 'Tara',
        startDate: '2027-05-01',
        endDate: '2027-05-02',
        weddingMode: 'destination',
        venueCity: 'Goa',
        dietaryPresets: ['Jain', 'Non-Veg', 'Bar / Cocktails', 'jain'],
        subdomainSlug: 'raghav-tara-2027',
        sacredCrest: '|| Ek Onkar ||',
        venueSetting: 'beach_resort',
        autoSeedCeremonies: false,
      },
    });
    assert.equal(multiDietRes.status, 201, `Multi diet create failed: ${JSON.stringify(multiDietRes.json)}`);
    const wMulti = multiDietRes.json.wedding;
    assert.deepEqual(wMulti.dietaryPresets, ['Jain', 'Non-Veg', 'Bar / Cocktails']);
    assert.equal(wMulti.rsvpConfig?.dietaryOptions?.length, 3);
    assert.equal(wMulti.rsvpConfig?.beverageConfig?.enabled, true);

    // Slug reserved & duplicate guards on POST
    for (const reserved of ['caterer', 'moments', 'upload']) {
      const badSlugPost = await reqJson('/planner/weddings', {
        method: 'POST',
        cookie: superCookie,
        body: {
          partner1: 'Aarav',
          partner2: 'Diya',
          startDate: '2027-06-01',
          endDate: '2027-06-02',
          weddingMode: 'local',
          venueCity: 'Delhi',
          subdomainSlug: reserved,
        },
      });
      assert.equal(badSlugPost.status, 400);
      assert.equal(badSlugPost.json?.code, 'RESERVED_SLUG');
    }
    const dupSlugPost = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Aarav',
        partner2: 'Diya',
        startDate: '2027-06-01',
        endDate: '2027-06-02',
        weddingMode: 'local',
        venueCity: 'Delhi',
        subdomainSlug: 'kabir-meera-2027',
      },
    });
    assert.equal(dupSlugPost.status, 409);
    assert.equal(dupSlugPost.json?.code, 'SLUG_ALREADY_TAKEN');

    // Non-destructive PATCH preserving omitted sacredCrest / venueSetting / hostPermissions / hostSupportDirectory + slug self vs conflict
    await getWeddingModelDef().updateOne(
      { _id: wMulti._id },
      {
        $set: {
          hostSupportDirectory: [
            { id: 'sup-1', name: 'Desk Lead', responsibilityTag: 'Transport', phoneE164: '+919820001234' },
          ],
          'hostPermissions.showEventsDressCodeWayfinding': false,
        },
      }
    );
    const sameSlugPatch = await reqJson(`/planner/weddings/${wMulti._id}`, {
      method: 'PATCH',
      cookie: superCookie,
      body: {
        subdomainSlug: 'raghav-tara-2027',
        venueCity: 'South Goa',
        dietaryPresets: ['Pure Veg', 'Gluten-Free', 'pure veg'],
      },
    });
    assert.equal(sameSlugPatch.status, 200, `Self-slug PATCH failed: ${JSON.stringify(sameSlugPatch.json)}`);
    const patchedMulti = sameSlugPatch.json.wedding;
    assert.equal(patchedMulti.venueCity, 'South Goa');
    assert.deepEqual(patchedMulti.dietaryPresets, ['Pure Veg', 'Gluten-Free']);
    assert.equal(patchedMulti.sacredCrest, '|| Ek Onkar ||');
    assert.equal(patchedMulti.venueSetting, 'beach_resort');
    assert.equal(patchedMulti.hostPermissions?.showEventsDressCodeWayfinding, false);
    assert.equal(patchedMulti.hostSupportDirectory?.length, 1);

    const conflictSlugPatch = await reqJson(`/planner/weddings/${wMulti._id}`, {
      method: 'PATCH',
      cookie: superCookie,
      body: { subdomainSlug: 'kabir-meera-2027' },
    });
    assert.equal(conflictSlugPatch.status, 409);
    assert.equal(conflictSlugPatch.json?.code, 'SLUG_ALREADY_TAKEN');

    const reservedSlugPatch = await reqJson(`/planner/weddings/${wMulti._id}`, {
      method: 'PATCH',
      cookie: superCookie,
      body: { subdomainSlug: 'hotel' },
    });
    assert.equal(reservedSlugPatch.status, 400);
    assert.equal(reservedSlugPatch.json?.code, 'RESERVED_SLUG');

    // Regression: GET /weddings/by-slug/:slug & GET /weddings/:weddingId must not be shadowed by /:weddingId middleware
    const [bySlugRes, byIdRes] = await Promise.all([
      reqJson(`/planner/weddings/by-slug/${encodeURIComponent(patchedMulti.subdomainSlug)}`, {
        cookie: superCookie,
      }),
      reqJson(`/planner/weddings/${encodeURIComponent(String(wMulti._id))}`, {
        cookie: superCookie,
      }),
    ]);
    assert.equal(bySlugRes.status, 200, `GET /planner/weddings/by-slug/:slug failed: ${JSON.stringify(bySlugRes.json)}`);
    assert.equal(bySlugRes.json?.weddingId, String(wMulti._id));
    assert.equal(bySlugRes.json?.slug, patchedMulti.subdomainSlug);
    assert.equal(byIdRes.status, 200, `GET /planner/weddings/:weddingId failed: ${JSON.stringify(byIdRes.json)}`);
    assert.equal(byIdRes.json?.wedding?._id, String(wMulti._id));

    // Regression: Valid enabled Caterer link works unauthenticated on Draft wedding while invalid token stays 404
    const draftCatWedRes = await reqJson('/planner/weddings', {
      method: 'POST',
      cookie: superCookie,
      body: {
        partner1: 'Kabir',
        partner2: 'Naina',
        startDate: '2027-07-10',
        endDate: '2027-07-12',
        weddingMode: 'local',
        venueCity: 'Mumbai',
      },
    });
    assert.equal(draftCatWedRes.status, 201);
    const draftCatWed = draftCatWedRes.json.wedding;
    await getWeddingModelDef().updateOne({ _id: draftCatWed._id }, { $set: { status: 'draft' } });
    const enableDraftCatRes = await reqJson(`/planner/weddings/${draftCatWed._id}/caterer-link`, {
      method: 'POST',
      cookie: superCookie,
      body: { enabled: true },
    });
    assert.equal(enableDraftCatRes.status, 200);
    const draftCatTok = String(enableDraftCatRes.json.token || '');
    const [validDraftCatRes, badDraftCatRes] = await Promise.all([
      reqJson(`/caterer/${encodeURIComponent(draftCatWed.subdomainSlug)}?t=${encodeURIComponent(draftCatTok)}`),
      reqJson(`/caterer/${encodeURIComponent(draftCatWed.subdomainSlug)}?t=wrong_token`),
    ]);
    assert.equal(validDraftCatRes.status, 200, 'Valid caterer link on draft wedding must succeed unauthenticated');
    assert.equal(badDraftCatRes.status, 404, 'Bad caterer token on draft wedding must remain 404 to strangers');
    console.log('✅ 6. Streamlined drawer dietaryPresets, slug reserved/conflict & non-destructive PATCH checks passed');

    console.log('ALL PORTFOLIO OVERHAUL BACKEND CHECKS PASSED!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
