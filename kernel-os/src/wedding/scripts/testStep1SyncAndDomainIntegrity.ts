import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import {
  WEDDING_DEMO_SEED_VERSION,
  ensureDemoWeddingForAgency,
  ensureSystemPresetsSeeded,
} from '../services/demoWeddingSeeder';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { PLANNER_COOKIE_NAME, signWeddingUserJwt } from '../middleware/weddingAuth';
import { submitGuestRsvp } from '../services/householdImportExportService';
import {
  assignOrUnassignRoom,
  swapAssignedRooms,
} from '../services/roomAllocatorService';
import {
  assignHouseholdsToTravelBatch,
  createManualTravelBatch,
  updateHouseholdTravelByPlanner,
} from '../services/pickupClusterService';
import { subscribeWeddingSse } from '../adapters/events/WeddingEventBus';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';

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

  try {
    const Agency = getWeddingAgencyModel();
    const agency = await Agency.create({
      name: 'Step1 Verification Agency',
      slug: `step1-verif-${Date.now()}`,
      primaryEmail: 'step1@verif.test',
      primaryPhoneE164: '+919820002200',
      demoModeVisible: true,
    });
    await applyInternalEntitlementUpdate({
      agencyId: String(agency._id),
      planType: 'pro_agency',
      addEventCredits: 10,
      maxActiveWeddings: 20,
      idempotencyKey: `step1-ent-${Date.now()}`,
    });

    const WeddingUser = getWeddingUserModel();
    const planner = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Step1 Lead',
      email: 'step1@verif.test',
      phoneE164: '+919820002200',
      isActive: true,
    });
    const plannerJwt = signWeddingUserJwt({
      userId: String(planner._id),
      agencyId: String(agency._id),
      role: 'planner',
      agencyRole: 'super_admin',
      name: planner.name,
      allowedWeddingIds: [],
    });
    const plannerCookie = `${PLANNER_COOKIE_NAME}=${plannerJwt}`;

    const Wedding = getWeddingModelDef();
    const deskToken = `desk-step1-${Date.now()}`;
    const wedding = await Wedding.create({
      agencyId: agency._id,
      title: 'Arjun & Riya Celebration',
      coupleNames: { partner1: 'Arjun', partner2: 'Riya' },
      subdomainSlug: `arjun-riya-${Date.now()}`,
      startDate: new Date(Date.now() + 10 * 86400_000),
      endDate: new Date(Date.now() + 12 * 86400_000),
      venueCity: 'Jaipur',
      venueCountry: 'IN',
      venueTimezone: 'Asia/Kolkata',
      status: 'active',
      hotelDeskLinks: [
        {
          linkId: 'lnk_step1',
          hotelName: 'Rambagh Palace',
          token: deskToken,
          hasPin: false,
          enabled: true,
        },
      ],
      baseThemeTokens: {
        background: '#FAF7F2',
        surface: '#FFFFFF',
        primary: '#8B1E2D',
        accent: '#C99A46',
        ink: '#2A1D1B',
        mutedInk: '#6B5A56',
        motifAsset: 'floral-border',
      },
      toneCopy: {
        default: {
          blessingHeader: 'Om',
          greeting: 'Namaste',
          welcomeLine: 'Welcome',
          rsvpPrompt: 'Please RSVP',
          thankYou: 'Thank you',
          whatsappClosing: 'Regards',
          arrivalWelcome: 'Welcome',
        },
      },
    });

    const Ceremony = getCeremonyModel();
    const sangeet = await Ceremony.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      title: 'Sangeet Night',
      phaseKey: 'sangeet',
      sortOrder: 0,
      startTime: new Date(Date.now() + 11 * 86400_000),
      endTime: new Date(Date.now() + 11 * 86400_000 + 3 * 3600_000),
      venueName: 'Durbar Hall',
      themeTokens: wedding.baseThemeTokens,
    });
    const infoPooja = await Ceremony.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      title: 'Morning Katha (Info Only)',
      phaseKey: 'custom',
      sortOrder: 1,
      startTime: new Date(Date.now() + 12 * 86400_000),
      endTime: new Date(Date.now() + 12 * 86400_000 + 2 * 3600_000),
      venueName: 'Courtyard',
      rsvpOverrides: { skipRsvp: true },
      themeTokens: wedding.baseThemeTokens,
    });

    const Household = getHouseholdModel();
    const hhA = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Sharma Family',
      side: 'bride',
      guestOrigin: 'outstation',
      needsRoom: 'yes',
      needsPickup: 'yes',
      primaryPhoneE164: '+919820003301',
      accessToken: `tok-sharma-${Date.now()}`,
      familyInviteCode: `SHA-${Date.now().toString().slice(-4)}`,
      momentsViewerCode: `MV-${Date.now().toString().slice(-4)}A`,
      members: [
        {
          _id: new mongoose.Types.ObjectId(),
          fullName: 'Rohan Sharma',
          isPrimary: true,
          phoneE164: '+919820003301',
          invitedCeremonyIds: [sangeet._id, infoPooja._id],
          ceremonyRsvps: [
            { ceremonyId: sangeet._id, status: 'pending' },
            { ceremonyId: infoPooja._id, status: 'pending' },
          ],
          travelLegs: [
            {
              _id: new mongoose.Types.ObjectId(),
              direction: 'arrival',
              mode: 'flight',
              carrierCode: '6E-101',
              arrivalTime: new Date(Date.now() + 10 * 86400_000),
              pickupStatus: 'pending',
            },
          ],
        },
        {
          _id: new mongoose.Types.ObjectId(),
          fullName: 'Priya Sharma',
          invitedCeremonyIds: [sangeet._id, infoPooja._id],
          ceremonyRsvps: [
            { ceremonyId: sangeet._id, status: 'pending' },
            { ceremonyId: infoPooja._id, status: 'pending' },
          ],
          travelLegs: [],
        },
      ],
    });
    const hhB = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Kapoor Family',
      side: 'groom',
      guestOrigin: 'nri',
      needsRoom: 'yes',
      needsPickup: 'yes',
      primaryPhoneE164: '+919820003302',
      accessToken: `tok-kapoor-${Date.now()}`,
      familyInviteCode: `KAP-${Date.now().toString().slice(-4)}`,
      momentsViewerCode: `MV-${Date.now().toString().slice(-4)}B`,
      members: [
        {
          _id: new mongoose.Types.ObjectId(),
          fullName: 'Vikram Kapoor',
          isPrimary: true,
          phoneE164: '+919820003302',
          invitedCeremonyIds: [sangeet._id, infoPooja._id],
          ceremonyRsvps: [
            { ceremonyId: sangeet._id, status: 'pending' },
            { ceremonyId: infoPooja._id, status: 'pending' },
          ],
          travelLegs: [],
        },
      ],
    });

    // 1. skipRsvp preservation across BOTH client payload formats
    await submitGuestRsvp({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      householdId: String(hhA._id),
      mode: 'attending',
      memberUpdates: [
        {
          memberId: String(hhA.members[0]._id),
          attendingCeremonyIds: [String(sangeet._id)], // excludes skipRsvp infoPooja!
        },
        {
          memberId: String(hhA.members[1]._id),
          ceremonyRsvps: [{ ceremonyId: String(sangeet._id), status: 'attending' }], // omits infoPooja!
        },
      ],
    });
    const hhAfterSkip = await Household.findById(hhA._id).lean();
    for (const m of hhAfterSkip!.members) {
      const infoEntry = m.ceremonyRsvps.find((c: any) => String(c.ceremonyId) === String(infoPooja._id));
      assert.equal(
        infoEntry?.status,
        'attending',
        'skipRsvp ceremony must stay attending (never declined) when guest confirms celebration'
      );
    }
    console.log('✅ 1. skipRsvp preservation passed');

    // 2. Room consistency, Swap, Host SSE & Hotel Desk version increment
    const Room = getRoomModel();
    const room1 = await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Rambagh Palace',
      roomNumber: '101',
      wing: 'Royal',
      floor: '1',
      unitType: 'room',
      roomType: 'deluxe',
      capacity: 3,
      visibility: 'available',
    });
    const room2 = await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Rambagh Palace',
      roomNumber: '102',
      wing: 'Royal',
      floor: '1',
      unitType: 'room',
      roomType: 'suite',
      capacity: 3,
      visibility: 'available',
    });

    const hostEvents: any[] = [];
    const hhAEvents: any[] = [];
    const hhBEvents: any[] = [];
    const unsubHost = subscribeWeddingSse(`wed:${String(wedding._id)}:host`, (ev) => hostEvents.push(ev));
    const unsubA = subscribeWeddingSse(`wed:${String(wedding._id)}:household:${String(hhA._id)}`, (ev) => hhAEvents.push(ev));
    const unsubB = subscribeWeddingSse(`wed:${String(wedding._id)}:household:${String(hhB._id)}`, (ev) => hhBEvents.push(ev));

    // Assigning & marking checked_in syncs keyHandedOver: true and reaches Host + Household SSE
    await assignOrUnassignRoom({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      roomId: String(room1._id),
      assignedHouseholdId: String(hhA._id),
      visibility: 'checked_in',
      hamperStatus: 'packed',
      actorName: 'Step1 Lead',
    });
    let r1 = await Room.findById(room1._id).lean();
    assert.equal(r1!.keyHandedOver, true, 'Setting visibility=checked_in must sync keyHandedOver=true');
    assert.ok(hostEvents.some((e) => e.eventName === 'room.updated'), 'Host channel must receive room.updated even for household audience');

    // Reassigning room1 from hhA -> hhB notifies BOTH prevHouseholdId & nextHouseholdId
    hhAEvents.length = 0;
    hhBEvents.length = 0;
    await assignOrUnassignRoom({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      roomId: String(room1._id),
      assignedHouseholdId: String(hhB._id),
      visibility: 'published',
      actorName: 'Step1 Lead',
    });
    r1 = await Room.findById(room1._id).lean();
    assert.equal(r1!.keyHandedOver, false, 'Switching checked_in -> published must clear keyHandedOver');
    assert.ok(hhAEvents.some((e) => e.eventName === 'room.updated'), 'Previous household must receive room.updated on reassign');
    assert.ok(hhBEvents.some((e) => e.eventName === 'room.updated'), 'Next household must receive room.updated on reassign');

    // Reassigning back hhA + swapping room1 (occupied, checked_in) <-> room2 (available)
    await assignOrUnassignRoom({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      roomId: String(room1._id),
      assignedHouseholdId: String(hhA._id),
      visibility: 'checked_in',
      actorName: 'Step1 Lead',
    });
    hostEvents.length = 0;
    await swapAssignedRooms({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      roomIdA: String(room1._id),
      roomIdB: String(room2._id),
      actorUserId: String(planner._id),
      actorName: planner.name,
    });
    const [afterSwap1, afterSwap2] = await Promise.all([
      Room.findById(room1._id).lean(),
      Room.findById(room2._id).lean(),
    ]);
    assert.equal(afterSwap1!.assignedHouseholdId, null);
    assert.equal(afterSwap1!.visibility, 'available');
    assert.equal(afterSwap1!.keyHandedOver, false, 'Swap to available must clear keyHandedOver');
    assert.equal(afterSwap1!.hamperStatus, 'not_needed', 'Swap to available must reset hamperStatus');
    assert.equal(String(afterSwap2!.assignedHouseholdId), String(hhA._id));
    assert.ok(hostEvents.some((e) => e.eventName === 'room.updated' && e.data?.swapped), 'Swap must emit room.updated');

    // Hotel desk hamper PATCH must increment version
    const preVer = afterSwap2!.version;
    const hamperRes = await fetch(
      `${base}/${encodeURIComponent(wedding.subdomainSlug)}/hotel-desk/rooms/${encodeURIComponent(String(room2._id))}/hamper?t=${encodeURIComponent(deskToken)}`,
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ hamperStatus: 'placed_in_room' }),
      }
    );
    assert.equal(hamperRes.status, 200);
    const afterHamper = await Room.findById(room2._id).lean();
    assert.equal(afterHamper!.version, preVer + 1, 'Hotel desk hamper PATCH must $inc version');

    // Maintenance must unassign occupied room cleanly and reject assigning a different household
    await assignOrUnassignRoom({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      roomId: String(room2._id),
      visibility: 'maintenance',
      actorName: 'Step1 Lead',
    });
    const maintRoom = await Room.findById(room2._id).lean();
    assert.equal(maintRoom!.assignedHouseholdId, null, 'Setting visibility=maintenance must unassign occupant');
    const hhAMaint = await Household.findById(hhA._id).lean();
    assert.equal((hhAMaint!.roomIds || []).length, 0, 'Household roomIds must clear when room moves to maintenance');
    await assert.rejects(
      () =>
        assignOrUnassignRoom({
          agencyId: String(agency._id),
          weddingId: String(wedding._id),
          roomId: String(room2._id),
          assignedHouseholdId: String(hhB._id),
          actorName: 'Step1 Lead',
        }),
      (err: any) => err?.status === 400
    );

    // DELETE /rooms/:roomId must emit room.updated SSE
    hostEvents.length = 0;
    const delRoomRes = await fetch(
      `${base}/planner/weddings/${encodeURIComponent(String(wedding._id))}/rooms/${encodeURIComponent(String(room1._id))}`,
      { method: 'DELETE', headers: { cookie: plannerCookie } }
    );
    assert.equal(delRoomRes.status, 200);
    assert.ok(hostEvents.some((e) => e.eventName === 'room.updated' && e.data?.deleted === true), 'Delete room must emit room.updated');
    unsubHost();
    unsubA();
    unsubB();
    console.log('✅ 2. Room sync, swap, maintenance, hotel-desk version & SSE passed');

    // 3. Vehicle reassignment zero-double-booking & leg clearing
    const winStart = new Date(Date.now() + 10 * 86400_000).toISOString();
    const winEnd = new Date(Date.now() + 10 * 86400_000 + 3600_000).toISOString();
    const { batch: veh1 } = await createManualTravelBatch({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      direction: 'arrival',
      vehicleType: 'suv',
      vehicleLabel: 'Innova Alpha',
      windowStart: winStart,
      windowEnd: winEnd,
      householdIds: [String(hhA._id)],
      actorName: 'Step1 Lead',
    });
    const { batch: veh2 } = await createManualTravelBatch({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      direction: 'arrival',
      vehicleType: 'suv',
      vehicleLabel: 'Innova Beta',
      windowStart: winStart,
      windowEnd: winEnd,
      actorName: 'Step1 Lead',
    });
    assert.equal(veh1.capacity, 6, 'SUV default capacity must be 6');

    await assignHouseholdsToTravelBatch({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      batchId: String(veh2._id),
      addHouseholdIds: [String(hhA._id)],
      actorName: 'Step1 Lead',
    });
    const TravelBatch = getTravelBatchModel();
    const [v1After, v2After] = await Promise.all([
      TravelBatch.findById(veh1._id).lean(),
      TravelBatch.findById(veh2._id).lean(),
    ]);
    assert.equal(
      (v1After!.memberStops || []).some((s: any) => String(s.householdId) === String(hhA._id)),
      false,
      'Previous vehicle must release household stop on reassign'
    );
    assert.equal(
      (v2After!.memberStops || []).some((s: any) => String(s.householdId) === String(hhA._id)),
      true,
      'New vehicle must receive household stop on reassign'
    );

    // Clearing arrival leg via updateHouseholdTravelByPlanner must pull orphan stop from veh2
    await updateHouseholdTravelByPlanner({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      householdId: String(hhA._id),
      arrivalLeg: null,
      actorName: 'Step1 Lead',
    });
    const v2AfterClear = await TravelBatch.findById(veh2._id).lean();
    assert.equal(v2AfterClear!.memberStops.length, 0, 'Clearing arrival leg must prune orphaned batch stops');
    console.log('✅ 3. Vehicle reassignment & orphaned stop cleanup passed');

    // 4. Clean unassignment on guest opt-out (own_stay + self_arranged + declined)
    const room3 = await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Rambagh Palace',
      roomNumber: '103',
      visibility: 'available',
    });
    await assignOrUnassignRoom({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      roomId: String(room3._id),
      assignedHouseholdId: String(hhA._id),
      visibility: 'published',
      actorName: 'Step1 Lead',
    });
    await assignHouseholdsToTravelBatch({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      batchId: String(veh1._id),
      addHouseholdIds: [String(hhA._id)],
      actorName: 'Step1 Lead',
    });

    await submitGuestRsvp({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      householdId: String(hhA._id),
      mode: 'preserve',
      needsRoom: 'own_stay',
      needsPickup: 'self_arranged',
    });
    const [r3OptOut, v1OptOut, hhOptOut] = await Promise.all([
      Room.findById(room3._id).lean(),
      TravelBatch.findById(veh1._id).lean(),
      Household.findById(hhA._id).lean(),
    ]);
    assert.equal(r3OptOut!.assignedHouseholdId, null, 'Switching to own_stay must release Room');
    assert.equal(r3OptOut!.visibility, 'available');
    assert.equal((hhOptOut!.roomIds || []).length, 0);
    assert.equal(v1OptOut!.memberStops.length, 0, 'Switching to self_arranged must pull TravelBatch stops');
    console.log('✅ 4. Guest opt-out auto-unassignment passed');

    // 5. Demo Seeder one-time upgrade & strict isDemo isolation
    const demo1 = await ensureDemoWeddingForAgency(String(agency._id));
    assert.equal(demo1.isDemo, true);
    assert.equal((demo1 as any).demoSeedVersion, WEDDING_DEMO_SEED_VERSION);
    await Wedding.updateOne({ _id: demo1._id }, { $set: { demoSeedVersion: 1 } });
    const upgradedDemo = await ensureDemoWeddingForAgency(String(agency._id));
    assert.equal((upgradedDemo as any).demoSeedVersion, WEDDING_DEMO_SEED_VERSION, 'Stale demoSeedVersion must auto-upgrade once');
    // Calling again keeps exact same _id (no infinite reset loop)
    const idempotentDemo = await ensureDemoWeddingForAgency(String(agency._id));
    assert.equal(String(idempotentDemo._id), String(upgradedDemo._id), 'Subsequent demo load must not reset');
    assert.equal(await Wedding.countDocuments({ _id: wedding._id, isDemo: false }), 1, 'Real wedding stays untouched');
    console.log('✅ 5. Demo seeder one-time upgrade & isDemo isolation passed');

    console.log('ALL STEP 1 DOMAIN & SYNC INTEGRITY TESTS PASSED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

run().catch((err) => {
  console.error('STEP 1 TEST FAILED:', err);
  process.exit(1);
});
