import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { PDFDocument } from 'pdf-lib';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { getStorageAdapter } from '../adapters';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { requestWeddingOtp, verifyPlannerOrHostOtp } from '../services/authService';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { createCrewPass, syncOfflineCrewActions } from '../services/pickupClusterService';
import { subscribeWeddingSse } from '../adapters/events/WeddingEventBus';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getTravelBatchModel from '../models/TravelBatch';
import getRoomModel from '../models/Room';
import getCrewPassModel from '../models/CrewPass';
import getGuestSessionModel from '../models/GuestSession';

async function main() {
  console.log('=== THARO WEDDING OS — SLICE 5.1 SUITE 19v (72H GROUND CREW PWA, ROLE SCOPING, AVAILABILITY & GATE QR) ===');
  process.env.WEDDING_FORCE_MOCK_MESSAGING = 'true';

  const mongod = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  const uri = mongod.getUri();
  await mongoose.connect(uri);
  await initWeddingConnection();
  await ensureSystemPresetsSeeded();

  try {
    const otp = await requestWeddingOtp({
      purpose: 'planner_auth',
      identifier: '9820510001',
      identifierType: 'phone',
    });
    const plannerAuth = await verifyPlannerOrHostOtp({
      role: 'planner',
      challengeId: otp.challengeId,
      code: otp.devPreviewCode!,
      agencyName: 'Slice 5.1 Crew Agency',
      name: 'Neha Crew Lead',
    });
    const agencyId = plannerAuth.user.agencyId;

    await applyInternalEntitlementUpdate({
      agencyId,
      idempotencyKey: `ent_51_${Date.now()}`,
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

      const wedRes = await fetch(`${baseUrl}/planner/weddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: plannerCookie },
        body: JSON.stringify({
          title: 'Aarav & Diya Udaipur',
          partner1: 'Aarav',
          partner2: 'Diya',
          venueCity: 'Udaipur',
          venueName: 'Lake Palace',
          venueCountry: 'IN',
          startDate: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
          endDate: new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
          autoSeedCeremonies: false,
        }),
      });
      assert.equal(wedRes.status, 201);
      const wed = ((await wedRes.json()) as any).wedding;
      const weddingId = String(wed._id);

      const cer = await getCeremonyModel().create({
        agencyId,
        weddingId: wed._id,
        title: 'Sangeet Night',
        phaseKey: 'sangeet',
        sortOrder: 1,
        startTime: new Date(Date.now() + 4 * 3600 * 1000),
        endTime: new Date(Date.now() + 8 * 3600 * 1000),
        isPrivate: false,
        venueName: 'Darbar Courtyard',
        themeTokens: wed.baseThemeTokens,
      });

      const hhB = await getHouseholdModel().create({
        agencyId,
        weddingId: wed._id,
        householdName: 'Mehta Out-of-Scope Family',
        accessToken: 'mehta-qr-19v',
        familyInviteCode: 'MEH19V',
        salutation: 'Shri',
        side: 'groom',
        guestOrigin: 'outstation',
        primaryPhoneE164: '+919820519002',
        rsvpStatus: 'confirmed',
        members: [
          {
            fullName: 'Vikram Mehta',
            salutation: 'Shri',
            phoneE164: '+919820519002',
            isPrimary: true,
            ageGroup: 'adult',
            invitedCeremonyIds: [cer._id],
            ceremonyRsvps: [{ ceremonyId: cer._id, status: 'attending' }],
            travelLegs: [],
          },
        ],
      });

      const ticketPdfKey19v = `wedding/${String(agencyId)}/${weddingId}/tickets/kapoor_flight_19v.pdf`;
      const otherTicketKey19v = `wedding/${String(agencyId)}/${weddingId}/tickets/mehta_flight_19v.pdf`;
      const samplePdfDoc = await PDFDocument.create();
      samplePdfDoc.addPage([400, 300]);
      samplePdfDoc.addPage([400, 300]);
      const samplePdfBuf = Buffer.from(await samplePdfDoc.save());
      await getStorageAdapter().putBuffer(ticketPdfKey19v, samplePdfBuf, 'application/pdf');
      await getStorageAdapter().putBuffer(otherTicketKey19v, samplePdfBuf, 'application/pdf');

      const hh = await getHouseholdModel().create({
        agencyId,
        weddingId: wed._id,
        householdName: 'Kapoor VIP Family',
        accessToken: 'kapoor-qr-19v',
        familyInviteCode: 'KAP19V',
        salutation: 'Shri',
        side: 'bride',
        guestOrigin: 'outstation',
        primaryPhoneE164: '+919820519001',
        rsvpStatus: 'confirmed',
        ticketAttachments: [
          {
            storageKey: ticketPdfKey19v,
            fileName: 'kapoor_flight_19v.pdf',
            mimeType: 'application/pdf',
            direction: 'arrival',
            appliesToMemberIds: [],
          },
        ],
        members: [
          {
            fullName: 'Rajiv Kapoor',
            salutation: 'Shri',
            phoneE164: '+919820519001',
            isPrimary: true,
            ageGroup: 'adult',
            invitedCeremonyIds: [cer._id],
            ceremonyRsvps: [{ ceremonyId: cer._id, status: 'attending' }],
            dietaryTags: ['Pure Veg'],
            travelLegs: [
              {
                direction: 'arrival',
                mode: 'flight',
                carrierCode: '6E-2104',
                arrivalTime: new Date(Date.now() + 3 * 3600 * 1000),
                pickupStatus: 'pending',
              },
            ],
          },
        ],
      });
      const mehtaTicketObjId = new mongoose.Types.ObjectId();
      await getHouseholdModel().updateOne(
        { _id: hhB._id },
        {
          $set: {
            ticketAttachments: [
              {
                _id: mehtaTicketObjId,
                storageKey: otherTicketKey19v,
                fileName: 'mehta_flight_19v.pdf',
                mimeType: 'application/pdf',
                direction: 'arrival',
                appliesToMemberIds: [],
              },
            ],
          },
        }
      );

      const [batchA, batchB] = await getTravelBatchModel().insertMany([
        {
          agencyId,
          weddingId: wed._id,
          batchLabel: 'Airport Batch A',
          vehicleLabel: 'Innova 1',
          driverName: 'Raju Driver',
          driverPhoneE164: '+919820510111',
          windowStart: new Date(Date.now() + 3 * 3600 * 1000),
          windowEnd: new Date(Date.now() + 5 * 3600 * 1000),
          status: 'scheduled',
          version: 1,
          memberStops: [{ householdId: hh._id, householdName: hh.householdName, memberId: hh.members[0]._id, memberName: 'Rajiv Kapoor', travelLegId: hh.members[0].travelLegs[0]._id }],
        },
        {
          agencyId,
          weddingId: wed._id,
          batchLabel: 'Airport Batch B (Other Runner)',
          vehicleLabel: 'Sedan 2',
          driverName: 'Mohan Driver',
          driverPhoneE164: '+919820510222',
          windowStart: new Date(Date.now() + 6 * 3600 * 1000),
          windowEnd: new Date(Date.now() + 7 * 3600 * 1000),
          status: 'scheduled',
          version: 1,
          memberStops: [],
        },
      ]);

      const [roomA, roomB] = await getRoomModel().insertMany([
        {
          agencyId,
          weddingId: wed._id,
          hotelName: 'Hotel Taj',
          roomNumber: '101',
          roomType: 'suite',
          capacity: 2,
          visibility: 'draft_assigned',
          assignedHouseholdId: hh._id,
          version: 1,
        },
        {
          agencyId,
          weddingId: wed._id,
          hotelName: 'Hotel Oberoi',
          roomNumber: '501',
          roomType: 'suite',
          capacity: 4,
          visibility: 'draft_assigned',
          version: 1,
        },
      ]);

      const runnerPassOut = await createCrewPass({
        agencyId,
        weddingId,
        role: 'ceremony_runner',
        label: 'Stage Runner 1',
        phone: '+919820510903',
        pin: '9999',
        pinRequired: true,
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });

      const airportPassOut = await createCrewPass({
        agencyId,
        weddingId,
        role: 'airport_desk',
        label: 'Airport Runner 1',
        phone: '+919820510901',
        pin: '1234',
        pinRequired: true,
        assignedBatchIds: [String(batchA._id)],
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });

      const hotelPassOut = await createCrewPass({
        agencyId,
        weddingId,
        role: 'hotel_desk',
        label: 'Taj Desk Runner',
        phone: '+919820510902',
        pin: '5678',
        pinRequired: true,
        assignedHotelNames: ['Hotel Taj'],
        assignedRoomIds: [String(roomA._id)],
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });

      // (1) Strict Role & Scope Enforcement in Offline Sync
      const forbiddenSync = await syncOfflineCrewActions({
        passToken: airportPassOut.pass.passToken,
        pin: '1234',
        actions: [
          // Wrong role: airport_desk trying to check in a hotel room
          {
            clientActionId: 'act_wrong_role_19v',
            actionType: 'room_checked_in',
            targetId: String(roomA._id),
            expectedVersion: 1,
            clientTimestamp: new Date().toISOString(),
          },
          // Out-of-scope batch: Batch B is not in assignedBatchIds
          {
            clientActionId: 'act_wrong_batch_19v',
            actionType: 'pickup_picked_up',
            targetId: String(batchB._id),
            expectedVersion: 1,
            clientTimestamp: new Date().toISOString(),
          },
          // Allowed batch: Batch A
          {
            clientActionId: 'act_ok_batch_19v',
            actionType: 'pickup_picked_up',
            targetId: String(batchA._id),
            expectedVersion: 1,
            clientTimestamp: new Date().toISOString(),
          },
        ],
      });
      assert.equal(forbiddenSync.results[0].status, 'forbidden', 'airport_desk must be blocked from room_checked_in');
      assert.equal(forbiddenSync.results[1].status, 'forbidden', 'airport_desk must be blocked from unassigned batch');
      assert.equal(forbiddenSync.results[2].status, 'applied', 'airport_desk must apply assigned batch');

      const hotelForbiddenSync = await syncOfflineCrewActions({
        passToken: hotelPassOut.pass.passToken,
        pin: '5678',
        actions: [
          {
            clientActionId: 'act_wrong_hotel_19v',
            actionType: 'room_checked_in',
            targetId: String(roomB._id),
            expectedVersion: 1,
            clientTimestamp: new Date().toISOString(),
          },
        ],
      });
      assert.equal(hotelForbiddenSync.results[0].status, 'forbidden', 'hotel_desk must be blocked from unassigned hotel');

      // (2) Live Availability Toggle + :crew SSE
      const crewEvents: any[] = [];
      const unsubCrew = subscribeWeddingSse(`wed:${weddingId}:crew`, (ev) => crewEvents.push(ev));
      const availRes = await fetch(`${baseUrl}/crew/${encodeURIComponent(airportPassOut.pass.passToken)}/availability`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', 'x-crew-pin': '1234' },
        body: JSON.stringify({ availabilityStatus: 'busy' }),
      });
      assert.equal(availRes.status, 200);
      assert.ok(
        crewEvents.some((e) => e.eventName === 'crew.availability_changed' && e.data?.availabilityStatus === 'busy'),
        'Availability update must emit crew.availability_changed on :crew SSE channel'
      );
      unsubCrew();

      // (3) Unified-OTP Cookie Bridge (no PIN required when wed_sid_<id> CREW cookie is valid)
      const otpCrewTok = 'crew_otp_tok_19v_secret';
      await getGuestSessionModel().create({
        agencyId,
        weddingId: wed._id,
        role: 'CREW',
        deviceSessionId: 'dev-crew-19v',
        verifiedVia: 'phone',
        verifiedIdentifier: '+919820510901',
        tokenHash: hashWeddingSecret(otpCrewTok, 'guest_session_v1'),
        expiresAt: new Date(Date.now() + 86400000),
      });
      const crewCookie = `wed_sid_${weddingId}=${otpCrewTok}`;

      const sessRes = await fetch(`${baseUrl}/${encodeURIComponent(wed.subdomainSlug)}/session`, {
        headers: { Cookie: crewCookie },
      });
      assert.equal(sessRes.status, 200);
      const sessJson = (await sessRes.json()) as any;
      assert.equal(sessJson.crewPassToken, airportPassOut.pass.passToken, 'GET /:slug/session must return crewPassToken for CREW OTP sessions');

      const manifestViaCookieRes = await fetch(`${baseUrl}/crew/${encodeURIComponent(airportPassOut.pass.passToken)}/manifest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: crewCookie },
        body: JSON.stringify({}),
      });
      assert.equal(manifestViaCookieRes.status, 200, 'OTP CREW session cookie must unlock manifest without PIN');
      const manifestJson = (await manifestViaCookieRes.json()) as any;
      assert.equal(manifestJson.pass.authMode, 'otp_session');
      assert.ok(Array.isArray(manifestJson.schedule) && manifestJson.schedule.length === 1);
      assert.ok(Array.isArray(manifestJson.arrivals) && manifestJson.arrivals.length === 1);
      assert.ok(Array.isArray(manifestJson.team) && manifestJson.team.length === 3);
      const arrivalTickets = manifestJson.arrivals[0].ticketAttachments || [];
      assert.equal(arrivalTickets.length, 1, 'Arrivals manifest must include lightweight ticket metadata');
      assert.equal(arrivalTickets[0].storageKey, undefined, 'Manifest ticket metadata must never leak storageKey');

      // (3b) Watermarked Ticket Preview (Scoped Airport Desk Allowed, Wrong Role & Wrong Batch Forbidden)
      const ticketId19v = arrivalTickets[0].ticketId;
      const ticketOkRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(airportPassOut.pass.passToken)}/guests/${String(hh._id)}/tickets/${encodeURIComponent(ticketId19v)}/preview`,
        {
          method: 'GET',
          headers: { Cookie: crewCookie },
        }
      );
      assert.equal(ticketOkRes.status, 200, 'Airport desk must view watermarked PDF ticket for assigned batch household');
      assert.equal(ticketOkRes.headers.get('content-type'), 'application/pdf');
      assert.ok((ticketOkRes.headers.get('cache-control') || '').includes('no-store'));
      assert.ok(ticketOkRes.headers.get('x-watermark-text'));
      const ticketBytes = Buffer.from(await ticketOkRes.arrayBuffer());
      assert.equal(ticketBytes.subarray(0, 5).toString('ascii'), '%PDF-');

      const ticketWrongRoleRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(runnerPassOut.pass.passToken)}/guests/${String(hh._id)}/tickets/${encodeURIComponent(ticketId19v)}/preview`,
        {
          method: 'GET',
          headers: { 'x-crew-pin': '9999' },
        }
      );
      assert.equal(ticketWrongRoleRes.status, 403, 'ceremony_runner must be forbidden from viewing guest tickets');

      const ticketWrongBatchRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(airportPassOut.pass.passToken)}/guests/${String(hhB._id)}/tickets/${String(mehtaTicketObjId)}/preview`,
        {
          method: 'GET',
          headers: { Cookie: crewCookie },
        }
      );
      assert.equal(ticketWrongBatchRes.status, 403, 'airport_desk must be blocked from tickets outside assigned batches');

      // (4) Gate QR Pass Verification
      const gateOkRes = await fetch(`${baseUrl}/crew/${encodeURIComponent(airportPassOut.pass.passToken)}/gate-verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: crewCookie },
        body: JSON.stringify({ code: 'KAP19V', ceremonyId: String(cer._id) }),
      });
      assert.equal(gateOkRes.status, 200);
      const gateOkJson = (await gateOkRes.json()) as any;
      assert.equal(gateOkJson.valid, true);
      assert.equal(gateOkJson.invitedForCeremony, true);
      assert.equal(gateOkJson.householdId, String(hh._id), 'gate-verify must return householdId for gate check-in');

      // (4b) B-03 Crew OTP Cross-Pass Access + B-05 Family Helper Scope Lockdown
      const crossPassManifestRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(hotelPassOut.pass.passToken)}/manifest`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: crewCookie },
          body: JSON.stringify({}),
        }
      );
      assert.equal(crossPassManifestRes.status, 403, 'CREW OTP cookie bound to airport pass must fail 403 on hotel pass');
      const crossPassJson = (await crossPassManifestRes.json()) as any;
      assert.equal(crossPassJson.code, 'CREW_PASS_MISMATCH');

      const helperPassOut = await createCrewPass({
        agencyId,
        weddingId,
        role: 'family_helper',
        label: 'Unscoped Helper 19v',
        pin: '2468',
        createdByRole: 'host',
        createdByUserId: plannerAuth.user.userId,
      });
      const helperManifestRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(helperPassOut.pass.passToken)}/manifest`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '2468' }),
        }
      );
      assert.equal(helperManifestRes.status, 200);
      const helperManifestJson = (await helperManifestRes.json()) as any;
      assert.equal(helperManifestJson.rooms.length, 0, 'family_helper without assigned room scope must receive 0 rooms');

      const helperBtsUrlRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(helperPassOut.pass.passToken)}/bts/upload-url`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '2468', fileName: 'clip.mp4', mimeType: 'video/mp4', fileSizeBytes: 1024 }),
        }
      );
      assert.equal(helperBtsUrlRes.status, 403, 'family_helper must be blocked from official BTS upload lane');

      const helperBtsPubRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(helperPassOut.pass.passToken)}/bts/publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: '2468',
            storageKey: `wedding/${agencyId}/${weddingId}/wedding-media/bts_media/hack.mp4`,
            mediaType: 'reel',
          }),
        }
      );
      assert.equal(helperBtsPubRes.status, 403, 'family_helper must be blocked from auto-publishing BTS media');

      // (4c) Phase 7: Scoped Arrivals (B-25), gate-verify RBAC/ceremony scoping, ObjectId guard & real gate_checked_in persistence
      const hhUnassigned19v = await getHouseholdModel().create({
        agencyId,
        weddingId: wed._id,
        householdName: 'Out-of-Scope Arrivals 19v',
        accessToken: 'unassigned-arr-19v',
        familyInviteCode: 'UNA19V',
        salutation: 'Shri',
        side: 'groom',
        guestOrigin: 'outstation',
        primaryPhoneE164: '+919820519009',
        rsvpStatus: 'confirmed',
        members: [
          {
            fullName: 'Suresh Unassigned',
            salutation: 'Shri',
            phoneE164: '+919820519009',
            isPrimary: true,
            ageGroup: 'adult',
            invitedCeremonyIds: [cer._id],
            ceremonyRsvps: [{ ceremonyId: cer._id, status: 'attending' }],
            travelLegs: [
              {
                direction: 'arrival',
                mode: 'flight',
                carrierCode: 'AI-999',
                arrivalTime: new Date(Date.now() + 5 * 3600 * 1000),
                pickupStatus: 'pending',
              },
            ],
          },
        ],
      });

      const [scopedAirportRes, scopedHotelRes] = await Promise.all([
        fetch(`${baseUrl}/crew/${encodeURIComponent(airportPassOut.pass.passToken)}/manifest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Cookie: crewCookie },
          body: JSON.stringify({}),
        }),
        fetch(`${baseUrl}/crew/${encodeURIComponent(hotelPassOut.pass.passToken)}/manifest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '5678' }),
        }),
      ]);
      assert.equal(scopedAirportRes.status, 200);
      assert.equal(scopedHotelRes.status, 200);
      const scopedAirportJson = (await scopedAirportRes.json()) as any;
      const scopedHotelJson = (await scopedHotelRes.json()) as any;
      assert.ok(
        (scopedAirportJson.arrivals || []).some((a: any) => a.householdId === String(hh._id)) &&
          !(scopedAirportJson.arrivals || []).some((a: any) => a.householdId === String(hhUnassigned19v._id)),
        'airport_desk manifest arrivals must include assigned batch household and exclude unassigned households'
      );
      assert.ok(
        (scopedHotelJson.arrivals || []).some((a: any) => a.householdId === String(hh._id)) &&
          !(scopedHotelJson.arrivals || []).some((a: any) => a.householdId === String(hhUnassigned19v._id)),
        'hotel_desk manifest arrivals must include assigned room household and exclude unassigned households'
      );

      const btsPassOut = await createCrewPass({
        agencyId,
        weddingId,
        role: 'bts_uploader',
        label: 'BTS Uploader 19v',
        pin: '7788',
        pinRequired: true,
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });
      const btsManifestRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(btsPassOut.pass.passToken)}/manifest`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: '7788' }),
        }
      );
      assert.equal(btsManifestRes.status, 200);
      const btsManifestJson = (await btsManifestRes.json()) as any;
      assert.equal((btsManifestJson.arrivals || []).length, 0, 'bts_uploader must receive 0 arrivals');

      const btsGateRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(btsPassOut.pass.passToken)}/gate-verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-crew-pin': '7788' },
          body: JSON.stringify({ code: 'KAP19V' }),
        }
      );
      assert.equal(btsGateRes.status, 403, 'bts_uploader must be blocked from gate-verify');
      assert.equal(((await btsGateRes.json()) as any).code, 'CREW_ROLE_FORBIDDEN');

      const cerOther = await getCeremonyModel().create({
        agencyId,
        weddingId: wed._id,
        title: 'Other Ceremony 19v',
        phaseKey: 'haldi',
        sortOrder: 2,
        startTime: new Date(Date.now() + 9 * 3600 * 1000),
        endTime: new Date(Date.now() + 11 * 3600 * 1000),
        isPrivate: false,
        venueName: 'Poolside',
        themeTokens: wed.baseThemeTokens,
      });
      const scopedRunnerOut = await createCrewPass({
        agencyId,
        weddingId,
        role: 'ceremony_runner',
        label: 'Scoped Runner 19v',
        pin: '3344',
        pinRequired: true,
        assignedCeremonyIds: [String(cer._id)],
        createdByRole: 'planner',
        createdByUserId: plannerAuth.user.userId,
      });
      const wrongCerGateRes = await fetch(
        `${baseUrl}/crew/${encodeURIComponent(scopedRunnerOut.pass.passToken)}/gate-verify`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-crew-pin': '3344' },
          body: JSON.stringify({ code: 'KAP19V', ceremonyId: String(cerOther._id) }),
        }
      );
      assert.equal(wrongCerGateRes.status, 403, 'ceremony_runner must be blocked from out-of-scope ceremonyId in gate-verify');
      assert.equal(((await wrongCerGateRes.json()) as any).code, 'CREW_CEREMONY_SCOPE_FORBIDDEN');

      const phase7Sync = await syncOfflineCrewActions({
        passToken: airportPassOut.pass.passToken,
        pin: '1234',
        actions: [
          {
            clientActionId: 'act_bad_id_19v',
            actionType: 'room_checked_in',
            targetId: 'not-a-valid-object-id',
            expectedVersion: 1,
            clientTimestamp: new Date().toISOString(),
          },
          {
            clientActionId: 'act_gate_checkin_19v',
            actionType: 'gate_checked_in',
            targetId: String(hh._id),
            expectedVersion: 1,
            clientTimestamp: new Date().toISOString(),
          },
        ],
      });
      assert.equal(phase7Sync.results[0].status, 'not_found', 'Malformed ObjectId must return not_found instead of throwing CastError');
      assert.equal(phase7Sync.results[1].status, 'applied', 'gate_checked_in must apply cleanly');
      const hhCheckedIn = await getHouseholdModel().findById(hh._id).lean();
      assert.ok(hhCheckedIn?.gateCheckedInAt, 'gate_checked_in sync must persist gateCheckedInAt on Household');
      assert.equal(hhCheckedIn?.gateCheckedInBy, airportPassOut.pass.label, 'gate_checked_in sync must persist gateCheckedInBy');

      // (5) Expired pass runtime rejection (401) + Revoke endpoint
      await getCrewPassModel().updateOne(
        { _id: hotelPassOut.pass._id },
        { $set: { expiresAt: new Date(Date.now() - 60_000) } }
      );
      const expiredRes = await fetch(`${baseUrl}/crew/${encodeURIComponent(hotelPassOut.pass.passToken)}/manifest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '5678' }),
      });
      assert.equal(expiredRes.status, 401, 'Expired CrewPass must still fail runtime auth with 401 inside 7-day TTL window');

      const revokeRes = await fetch(`${baseUrl}/planner/weddings/${weddingId}/crew-passes/${String(airportPassOut.pass._id)}/revoke`, {
        method: 'POST',
        headers: { Cookie: plannerCookie },
      });
      assert.equal(revokeRes.status, 200);

      console.log('✓ 19v. Slice 5.1 Ground Crew PWA (Role Scoping, Availability SSE, OTP Cookie Bridge, Gate QR & Expiry/Revoke) verified');
    } finally {
      httpServer.close();
    }
  } finally {
    await mongoose.disconnect();
    await mongod.stop();
  }
}

main().catch((err) => {
  console.error('SLICE 5.1 SUITE 19v FAILED:', err);
  process.exit(1);
});
