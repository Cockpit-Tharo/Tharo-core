import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import sharp from 'sharp';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { PLANNER_COOKIE_NAME, signWeddingUserJwt } from '../middleware/weddingAuth';
import { getStorageAdapter } from '../adapters';
import { subscribeWeddingSse } from '../adapters/events/WeddingEventBus';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';

function parseZipEntries(zipBuf: Buffer): Map<string, Buffer> {
  const entries = new Map<string, Buffer>();
  let eocdOffset = -1;
  for (let i = zipBuf.length - 22; i >= Math.max(0, zipBuf.length - 65557); i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset >= 0, 'ZIP EOCD signature not found');
  const cdSize = zipBuf.readUInt32LE(eocdOffset + 12);
  const cdOffset = zipBuf.readUInt32LE(eocdOffset + 16);

  let pos = cdOffset;
  const end = cdOffset + cdSize;
  while (pos < end && zipBuf.readUInt32LE(pos) === 0x02014b50) {
    const compression = zipBuf.readUInt16LE(pos + 10);
    const compressedSize = zipBuf.readUInt32LE(pos + 20);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const localHeaderOffset = zipBuf.readUInt32LE(pos + 42);
    const name = zipBuf.subarray(pos + 46, pos + 46 + nameLen).toString('utf8');

    const localNameLen = zipBuf.readUInt16LE(localHeaderOffset + 26);
    const localExtraLen = zipBuf.readUInt16LE(localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    let payloadBuf: Buffer;
    if (compressedSize > 0) {
      payloadBuf = zipBuf.subarray(dataStart, dataStart + compressedSize);
    } else {
      const nextLocal = zipBuf.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
      const nextCd = zipBuf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]), dataStart);
      const bound = Math.min(
        nextLocal > dataStart ? nextLocal : end,
        nextCd > dataStart ? nextCd : end,
        cdOffset
      );
      let sliceEnd = bound;
      const ddSig = zipBuf.subarray(dataStart, bound).lastIndexOf(Buffer.from([0x50, 0x4b, 0x07, 0x08]));
      if (ddSig >= 0) sliceEnd = dataStart + ddSig;
      payloadBuf = zipBuf.subarray(dataStart, sliceEnd);
    }

    if (compression === 0) entries.set(name, Buffer.from(payloadBuf));
    else if (compression === 8) entries.set(name, zlib.inflateRawSync(payloadBuf));
    else entries.set(name, Buffer.alloc(0));

    pos += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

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
      name: 'Hospitality Test Agency',
      slug: `hosp-verif-${Date.now()}`,
      primaryEmail: 'hosp@verif.test',
      primaryPhoneE164: '+919820004400',
    });
    await applyInternalEntitlementUpdate({
      agencyId: String(agency._id),
      planType: 'pro_agency',
      addEventCredits: 5,
      maxActiveWeddings: 10,
      idempotencyKey: `hosp-ent-${Date.now()}`,
    });

    const WeddingUser = getWeddingUserModel();
    const planner = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      email: 'hosp@verif.test',
      phoneE164: '+919820004400',
      name: 'Aarti Kapoor',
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
    const slug = `hosp-royal-${Date.now()}`;
    const wedding = await Wedding.create({
      agencyId: agency._id,
      title: 'Riya & Kabir Royal Wedding',
      coupleNames: { partner1: 'Riya', partner2: 'Kabir', partner1Role: 'bride', partner2Role: 'groom' },
      subdomainSlug: slug,
      startDate: new Date('2027-02-10T00:00:00.000Z'),
      endDate: new Date('2027-02-12T23:59:59.000Z'),
      venueCity: 'Udaipur',
      venueCountry: 'IN',
      venueName: 'Heritage Palace',
      venueTimezone: 'Asia/Kolkata',
      status: 'active',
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

    const pngId = await sharp({
      create: { width: 640, height: 420, channels: 3, background: { r: 245, g: 245, b: 245 } },
    })
      .png()
      .toBuffer();

    const idKey1 = `wedding/${String(agency._id)}/${String(wedding._id)}/id-proofs/guest1.png`;
    await getStorageAdapter().putBuffer(idKey1, pngId, 'image/png');

    const Household = getHouseholdModel();
    const shahHh = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Shah Parivar',
      side: 'bride',
      guestOrigin: 'outstation',
      needsRoom: 'yes',
      needsPickup: 'yes',
      primaryPhoneE164: '+919811112222',
      accessToken: `tok-shah-${Date.now()}`,
      familyInviteCode: `SHAH-${Date.now().toString().slice(-4)}`,
      momentsViewerCode: `MV-${Date.now().toString().slice(-4)}S`,
      rsvpStatus: 'confirmed',
      stayNeeded: true,
      earlyArrivalRequested: true,
      members: [
        {
          _id: new mongoose.Types.ObjectId(),
          fullName: 'Vikram Shah',
          isPrimary: true,
          age: 54,
          gender: 'male',
          ageGroup: 'adult',
          dietaryTags: ['Jain'],
          idDocKey: idKey1,
          idDocumentType: 'passport',
          idMaskedOnServer: true,
          idMaskedLast4: '7788',
        },
        {
          _id: new mongoose.Types.ObjectId(),
          fullName: 'Meera Shah',
          age: 50,
          gender: 'female',
          ageGroup: 'adult',
          dietaryTags: ['Vegetarian'],
        },
      ],
    });

    const Room = getRoomModel();
    const r101 = await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Heritage Palace',
      wing: 'Lake Wing',
      floor: '1st Floor',
      roomNumber: '101',
      unitType: 'suite',
      roomType: 'suite',
      capacity: 3,
      elderFriendly: true,
      isAccessible: true,
      visibility: 'published',
      assignedHouseholdId: shahHh._id,
      hamperStatus: 'pending',
      keyHandedOver: false,
    });
    // Second room assigned to the SAME Shah Parivar (verifies multi-room deduplication!)
    await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Heritage Palace',
      wing: 'Lake Wing',
      floor: '1st Floor',
      roomNumber: '102',
      unitType: 'room',
      roomType: 'deluxe',
      capacity: 2,
      visibility: 'published',
      assignedHouseholdId: shahHh._id,
      hamperStatus: 'packed',
      keyHandedOver: false,
    });
    // Maintenance room MUST be excluded from Hospitality Desk & Check-In Pack ZIP
    await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Heritage Palace',
      wing: 'Lake Wing',
      floor: '2nd Floor',
      roomNumber: '103',
      roomType: 'standard',
      visibility: 'maintenance',
    });
    // Vacant available room MUST show on default 'all' Desk view
    await Room.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      hotelName: 'Heritage Palace',
      wing: 'Garden Wing',
      floor: 'Ground Floor',
      roomNumber: '104',
      roomType: 'deluxe',
      visibility: 'available',
    });

    // 1. Update wedding default hospitality config (turn Dietary ON)
    const cfgRes = await fetch(`${base}/planner/weddings/${wedding._id}/hospitality-config`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
      body: JSON.stringify({
        hospitalityConfig: {
          columns: { dietaryAndAllergy: true },
          defaultRowScope: 'all',
          allowDeskHamperEdit: true,
          allowDeskKeyHandover: true,
        },
      }),
    });
    assert.equal(cfgRes.status, 200);
    const cfgJson = await cfgRes.json();
    assert.equal(cfgJson.hospitalityConfig.columns.dietaryAndAllergy, true);

    // 2. Create Hospitality Desk link + verify wingsByHotel
    const linkCreateRes = await fetch(`${base}/planner/weddings/${wedding._id}/hotel-desk-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
      body: JSON.stringify({ hotelName: 'Heritage Palace', enabled: true }),
    });
    assert.equal(linkCreateRes.status, 200);
    const { link } = await linkCreateRes.json();
    assert.ok(link.token);

    const linksListRes = await fetch(`${base}/planner/weddings/${wedding._id}/hotel-desk-links`, {
      headers: { Cookie: plannerCookie },
    });
    const linksListJson = await linksListRes.json();
    assert.deepEqual(linksListJson.wingsByHotel['Heritage Palace'], ['Garden Wing', 'Lake Wing']);

    // 3. Public Hospitality Desk GET verifies: maintenance excluded, metadata included, dietary included, zero phones
    const deskRes = await fetch(`${base}/${slug}/hotel-desk?t=${encodeURIComponent(link.token)}`);
    assert.equal(deskRes.status, 200);
    const deskJson = await deskRes.json();
    assert.equal(deskJson.rooms.length, 3, 'Maintenance room 103 must be excluded');
    const row101 = deskJson.rooms.find((r: any) => r.roomNumber === '101');
    assert.equal(row101.roomType, 'suite');
    assert.equal(row101.capacity, 3);
    assert.equal(row101.elderFriendly, true);
    assert.equal(row101.isAccessible, true);
    assert.deepEqual(row101.guests[0].dietaryTags, ['Jain']);
    assert.equal(JSON.stringify(deskJson).includes('+919811112222'), false, 'Zero phone numbers');

    // 4. Key handover toggle emits SSE & updates Room visibility + version
    const plannerEvents: string[] = [];
    const unsub = subscribeWeddingSse(`wed:${String(wedding._id)}:planner`, (ev) => {
      plannerEvents.push(ev.eventName);
    });
    const keyRes = await fetch(
      `${base}/${slug}/hotel-desk/rooms/${r101._id}/key-handover?t=${encodeURIComponent(link.token)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyHandedOver: true }),
      }
    );
    assert.equal(keyRes.status, 200);
    const keyJson = await keyRes.json();
    assert.equal(keyJson.keyHandedOver, true);
    assert.equal(keyJson.visibility, 'checked_in');
    assert.ok(plannerEvents.includes('room.key_handover_updated'));
    unsub();

    // 5. Multi-room Check-In Pack ZIP deduplication + maintenance exclusion
    const zipRes = await fetch(`${base}/planner/weddings/${wedding._id}/exports/hotel-id-zip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
      body: JSON.stringify({ hotelName: 'Heritage Palace', rowScope: 'assigned' }),
    });
    assert.equal(zipRes.status, 200);
    const zipBuf = Buffer.from(await zipRes.arrayBuffer());
    const entries = parseZipEntries(zipBuf);
    const pdfNames = Array.from(entries.keys()).filter((k) => k.endsWith('.pdf'));
    assert.equal(pdfNames.length, 1, 'Multi-room family guest ID must appear ONLY ONCE, not twice');
    assert.ok(pdfNames[0].startsWith('Room-101_102_'), `Expected combined room prefix, got ${pdfNames[0]}`);
    const csvText = entries.get('Hotel_CheckIn_Manifest.csv')!.toString('utf8');
    const csvLines = csvText.trim().split(/\r?\n/);
    assert.equal(csvLines.length, 3, 'Header + 2 guests = 3 lines (deduped across 2 rooms!)');
    assert.ok(csvLines[0].includes('Dietary / Allergy'), 'Custom wedding column appears in CSV');
    assert.ok(csvLines[0].includes('Key Handover'), 'Key Handover column appears in CSV');
    assert.equal(csvText.includes('103'), false, 'Maintenance room 103 must not appear in ZIP');

    // 6. Per-hotel custom override turning OFF ID KYC & Key Handover permissions
    await fetch(`${base}/planner/weddings/${wedding._id}/hotel-desk-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
      body: JSON.stringify({
        hotelName: 'Heritage Palace',
        enabled: true,
        useWeddingDefault: false,
        customConfig: {
          columns: { idProofKyc: false },
          allowDeskKeyHandover: false,
        },
      }),
    });
    const restrictedDeskRes = await fetch(`${base}/${slug}/hotel-desk?t=${encodeURIComponent(link.token)}`);
    const restrictedDesk = await restrictedDeskRes.json();
    assert.equal(restrictedDesk.config.columns.idProofKyc, false);
    const restricted101 = restrictedDesk.rooms.find((r: any) => r.roomNumber === '101');
    assert.ok(restricted101);
    assert.equal(restricted101.guests[0].hasIdDoc, false);

    // 7. Re-enable key handover temporarily and verify untoggle reverts visibility to 'published'
    await fetch(`${base}/planner/weddings/${wedding._id}/hotel-desk-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
      body: JSON.stringify({
        hotelName: 'Heritage Palace',
        enabled: true,
        useWeddingDefault: false,
        customConfig: { columns: { idProofKyc: false }, allowDeskKeyHandover: true },
      }),
    });
    const untoggleKeyRes = await fetch(
      `${base}/${slug}/hotel-desk/rooms/${r101._id}/key-handover?t=${encodeURIComponent(link.token)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyHandedOver: false }),
      }
    );
    assert.equal(untoggleKeyRes.status, 200);
    const untoggleJson = await untoggleKeyRes.json();
    assert.equal(untoggleJson.keyHandedOver, false);
    assert.equal(untoggleJson.visibility, 'published');

    // Re-lock key handover & verify 403 guards
    await fetch(`${base}/planner/weddings/${wedding._id}/hotel-desk-links`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
      body: JSON.stringify({
        hotelName: 'Heritage Palace',
        enabled: true,
        useWeddingDefault: false,
        customConfig: { columns: { idProofKyc: false }, allowDeskKeyHandover: false },
      }),
    });

    const guestMemberId = String((shahHh.members as any)[0]._id);
    const blockedPreview = await fetch(
      `${base}/${slug}/hotel-desk/id-preview/${guestMemberId}?t=${encodeURIComponent(link.token)}`
    );
    assert.equal(blockedPreview.status, 403);

    const blockedKeyToggle = await fetch(
      `${base}/${slug}/hotel-desk/rooms/${r101._id}/key-handover?t=${encodeURIComponent(link.token)}`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keyHandedOver: false }),
      }
    );
    assert.equal(blockedKeyToggle.status, 403);

    console.log('✅ testHospitalityDeskAndPack passed all assertions!');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await mongoose.disconnect();
    await mongod.stop();
  }
}

run().catch((err) => {
  console.error('❌ testHospitalityDeskAndPack failed:', err);
  process.exit(1);
});
