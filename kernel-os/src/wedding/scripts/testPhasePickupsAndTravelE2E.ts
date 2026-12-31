import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { initWeddingConnection } from '../db/weddingConnection';
import weddingRouter from '../routes';
import { ensureSystemPresetsSeeded } from '../services/demoWeddingSeeder';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import { PLANNER_COOKIE_NAME, getWeddingSessionCookieName, signWeddingUserJwt } from '../middleware/weddingAuth';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import { processWhatsAppInboundTravelText } from '../services/weddingOcrService';
import getGuestSessionModel from '../models/GuestSession';
import getWeddingAgencyModel from '../models/Agency';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getTravelBatchModel from '../models/TravelBatch';
import getInboundReplyModel from '../models/InboundReply';
import getMessageJobModel from '../models/MessageJob';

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
    return { status: res.status, json, text };
  };

  try {
    const Agency = getWeddingAgencyModel();
    const agency = await Agency.create({
      name: 'Royal Logistics Events',
      slug: `royal-log-${Date.now()}`,
      primaryEmail: 'ops@royallog.test',
      primaryPhoneE164: '+919820001100',
    });
    await applyInternalEntitlementUpdate({
      agencyId: String(agency._id),
      planType: 'pro_agency',
      addEventCredits: 10,
      maxActiveWeddings: 20,
      idempotencyKey: `e2e-pickup-${Date.now()}`,
    });

    const WeddingUser = getWeddingUserModel();
    const plannerUser = await WeddingUser.create({
      agencyId: agency._id,
      role: 'planner',
      agencyRole: 'super_admin',
      name: 'Ops Lead',
      email: 'ops@royallog.test',
      phoneE164: '+919820001100',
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

    const Wedding = getWeddingModelDef();
    const wedding = await Wedding.create({
      agencyId: agency._id,
      title: 'Kabir & Tara Wedding',
      coupleNames: { partner1: 'Kabir', partner2: 'Tara' },
      subdomainSlug: `kabir-tara-${Date.now()}`,
      startDate: new Date(Date.now() + 14 * 86400_000),
      endDate: new Date(Date.now() + 16 * 86400_000),
      venueCity: 'Udaipur',
      venueCountry: 'IN',
      venueTimezone: 'Asia/Kolkata',
      status: 'active',
      aiOcrEnabled: true,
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
          blessingHeader: 'Shree Ganeshaya Namah',
          greeting: 'Warm welcome',
          welcomeLine: 'Join us in Udaipur',
          rsvpPrompt: 'Please RSVP',
          thankYou: 'Thank you',
          whatsappClosing: 'Warm regards',
          arrivalWelcome: 'Welcome to Udaipur',
        },
      },
      rsvpConfig: {
        allowMaybeRsvp: true,
        askHotelStay: true,
        askPickupNeed: true,
        allowTicketUploadInRsvp: true,
      },
      inviteTiers: [
        {
          tierId: 'vip_family',
          label: 'Close Family',
          questionVisibility: { showStayNeeded: true, showTravelArrival: true },
        },
      ],
    });

    const Ceremony = getCeremonyModel();
    const sangeet = await Ceremony.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      title: 'Sangeet Evening',
      phaseKey: 'sangeet',
      sortOrder: 0,
      startTime: new Date(Date.now() + 15 * 86400_000),
      endTime: new Date(Date.now() + 15 * 86400_000 + 4 * 3600_000),
      venueName: 'Durbar Lawn',
      themeTokens: wedding.baseThemeTokens,
    });

    const Household = getHouseholdModel();
    const tokenA = `tok-a-${Date.now()}`;
    const tokenB = `tok-b-${Date.now()}`;
    const hhA = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Mehta Family',
      accessToken: tokenA,
      familyInviteCode: `MA${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820002001',
      side: 'bride',
      guestOrigin: 'outstation',
      inviteTierId: 'vip_family',
      rsvpStatus: 'pending',
      members: [
        {
          fullName: 'Vikram Mehta',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [sangeet._id],
          ceremonyRsvps: [{ ceremonyId: sangeet._id, status: 'pending' }],
        },
        {
          fullName: 'Neha Mehta',
          isPrimary: false,
          ageGroup: 'adult',
          invitedCeremonyIds: [sangeet._id],
          ceremonyRsvps: [{ ceremonyId: sangeet._id, status: 'pending' }],
        },
      ],
    });
    const hhB = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Kapoor Family',
      accessToken: tokenB,
      familyInviteCode: `KB${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820002002',
      side: 'groom',
      guestOrigin: 'outstation',
      inviteTierId: 'vip_family',
      rsvpStatus: 'confirmed',
      needsPickup: 'yes',
      members: [
        {
          fullName: 'Rajiv Kapoor',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [sangeet._id],
          ceremonyRsvps: [{ ceremonyId: sangeet._id, status: 'attending' }],
          // Intentional duplicate timing legs to test queue deduplication
          travelLegs: [
            {
              direction: 'arrival',
              mode: 'flight',
              carrierCode: '6E-2045',
              arrivalTime: new Date('2026-06-15T04:00:00.000Z'),
              terminalOrStation: 'UDR T1',
            },
            {
              direction: 'arrival',
              mode: 'flight',
              carrierCode: '6E-2045',
              arrivalTime: new Date('2026-06-15T04:00:00.000Z'),
              terminalOrStation: 'UDR T1',
            },
          ],
        },
      ],
    });
    const hhC = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Patel Opt-Out Family',
      accessToken: `tok-c-${Date.now()}`,
      familyInviteCode: `PC${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820002003',
      side: 'bride',
      guestOrigin: 'outstation',
      rsvpStatus: 'confirmed',
      needsPickup: 'yes',
      whatsappOptOut: true,
      members: [
        {
          fullName: 'Anil Patel',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [sangeet._id],
          ceremonyRsvps: [{ ceremonyId: sangeet._id, status: 'attending' }],
        },
      ],
    });
    const hhD = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Joshi Self-Drive Family',
      accessToken: `tok-d-${Date.now()}`,
      familyInviteCode: `JD${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820002004',
      side: 'groom',
      guestOrigin: 'outstation',
      rsvpStatus: 'confirmed',
      needsPickup: 'self_arranged',
      members: [
        {
          fullName: 'Suresh Joshi',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [sangeet._id],
          ceremonyRsvps: [{ ceremonyId: sangeet._id, status: 'attending' }],
        },
      ],
    });
    const hhE = await Household.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdName: 'Verma Declined Family',
      accessToken: `tok-e-${Date.now()}`,
      familyInviteCode: `VE${Date.now().toString().slice(-4)}`,
      primaryPhoneE164: '+919820002005',
      side: 'bride',
      guestOrigin: 'outstation',
      rsvpStatus: 'declined',
      needsPickup: 'unknown',
      members: [
        {
          fullName: 'Rakesh Verma',
          isPrimary: true,
          ageGroup: 'adult',
          invitedCeremonyIds: [sangeet._id],
          ceremonyRsvps: [{ ceremonyId: sangeet._id, status: 'declined' }],
        },
      ],
    });

    // 1. Configure CRUD: disable -> verify policy + 403 upload -> re-enable
    const disableCfg = await reqJson(`/planner/weddings/${wedding._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        rsvpConfig: {
          askHotelStay: false,
          askPickupNeed: false,
          allowTicketUploadInRsvp: false,
        },
      },
    });
    assert.equal(disableCfg.status, 200);
    assert.equal(disableCfg.json.wedding.rsvpConfig.allowTicketUploadInRsvp, false);

    const portalOff = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${tokenA}`);
    assert.equal(portalOff.status, 200);
    assert.equal(portalOff.json.rsvpFieldPolicy.showPickupNeed, false);
    assert.equal(portalOff.json.rsvpFieldPolicy.allowTicketUploadInRsvp, false);

    const blockedTicketPresign = await reqJson(
      `/guest/portal/${wedding.subdomainSlug}/g/${tokenA}/pending-ticket-upload-url`,
      { method: 'POST', body: { mimeType: 'application/pdf', fileName: 'tkt.pdf', fileSizeBytes: 120000 } }
    );
    assert.equal(blockedTicketPresign.status, 403, 'Disabled allowTicketUploadInRsvp must block pre-OTP upload');

    const enableCfg = await reqJson(`/planner/weddings/${wedding._id}/invite-config`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        rsvpConfig: {
          askHotelStay: true,
          askPickupNeed: true,
          allowTicketUploadInRsvp: true,
        },
      },
    });
    assert.equal(enableCfg.status, 200);
    console.log('✅ 1. Configure toggles (askHotelStay / askPickupNeed / allowTicketUploadInRsvp) & portal enforcement passed');

    // 2. Pre-OTP ticket presign, cross-household guard, and Arrival + Departure RSVP submission
    const presignA = await reqJson(
      `/guest/portal/${wedding.subdomainSlug}/g/${tokenA}/pending-ticket-upload-url`,
      { method: 'POST', body: { mimeType: 'application/pdf', fileName: 'mehta-boarding.pdf', fileSizeBytes: 240000 } }
    );
    assert.equal(presignA.status, 200);
    assert.ok(presignA.json.storageKey, 'Expected storageKey from pending-ticket-upload-url');

    // Cross-household hijack attempt on hhB must reject hhA's pending ticket key without mutating hhB
    const hijackRsvp = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${tokenB}/rsvp`, {
      method: 'POST',
      body: {
        mode: 'attending',
        confirmedIdentity: true,
        needsPickup: 'yes',
        pendingTickets: [
          {
            storageKey: presignA.json.storageKey,
            mimeType: 'application/pdf',
            direction: 'arrival',
            fileName: 'stolen.pdf',
          },
        ],
      },
    });
    assert.ok(hijackRsvp.status >= 400, 'Cross-household pending ticket key must fail');
    const hhBCheck = await Household.findById(hhB._id).lean();
    assert.equal(hhBCheck?.ticketAttachments?.length || 0, 0, 'Zero stolen tickets may attach to hhB');

    // Valid RSVP for hhA with both arrival and departure legs + pendingTickets
    const rsvpA = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${tokenA}/rsvp`, {
      method: 'POST',
      body: {
        mode: 'attending',
        confirmedIdentity: true,
        stayNeeded: 'hotel_room',
        needsRoom: 'yes',
        needsPickup: 'yes',
        applyFirstTravelToAllMembers: true,
        pendingTickets: [
          {
            storageKey: presignA.json.storageKey,
            mimeType: 'application/pdf',
            direction: 'arrival',
            fileName: 'mehta-boarding.pdf',
          },
        ],
        memberUpdates: hhA.members.map((m: any, idx: number) => ({
          memberId: String(m._id),
          ceremonyRsvps: [{ ceremonyId: String(sangeet._id), status: 'attending' }],
          ...(idx === 0
            ? {
                travelLegs: [
                  {
                    direction: 'arrival',
                    mode: 'flight',
                    carrierCode: 'AI-471',
                    arrivalTime: '2026-06-15T06:00:00.000Z',
                    originCity: 'Mumbai',
                    terminalOrStation: 'UDR Terminal 1',
                  },
                  {
                    direction: 'departure',
                    mode: 'flight',
                    carrierCode: 'AI-472',
                    departureTime: '2026-06-17T10:30:00.000Z',
                    destinationCity: 'Mumbai',
                    terminalOrStation: 'UDR Departure',
                  },
                ],
              }
            : {}),
        })),
      },
    });
    assert.equal(rsvpA.status, 200);
    const hhAUpdated = await Household.findById(hhA._id).lean();
    assert.equal(hhAUpdated?.ticketAttachments?.length, 1);
    assert.equal(hhAUpdated?.members?.[0]?.travelLegs?.length, 2);
    console.log('✅ 2. Pre-OTP Ticket Upload Presign, Cross-Household Security & Dual-Leg RSVP passed');

    // 3. TravelBatch 1..100 capacity + CSV Sample + Import + Deduplicated Queues
    const create100 = await reqJson(`/planner/weddings/${wedding._id}/pickup-batches`, {
      method: 'POST',
      cookie: plannerCookie,
      body: {
        direction: 'arrival',
        vehicleType: 'coach',
        vehicleLabel: 'Volvo 100 Charter',
        capacity: 100,
        driverName: 'Mahendra Singh',
        driverPhoneE164: '+919820003333',
        householdIds: [String(hhA._id)],
      },
    });
    assert.equal(create100.status, 201);
    assert.equal(create100.json.batch.capacity, 100);

    const create101 = await reqJson(`/planner/weddings/${wedding._id}/pickup-batches`, {
      method: 'POST',
      cookie: plannerCookie,
      body: {
        direction: 'arrival',
        vehicleType: 'coach',
        vehicleLabel: 'Oversized Bus',
        capacity: 101,
      },
    });
    assert.equal(create101.status, 201);
    assert.equal(create101.json.batch.capacity, 100, 'Manual batch capacity > 100 must clamp at max 100');
    await reqJson(`/planner/weddings/${wedding._id}/pickup-batches/${create101.json.batch._id}`, {
      method: 'DELETE',
      cookie: plannerCookie,
    });

    const sampleRes = await reqJson(`/planner/weddings/${wedding._id}/pickups/import-sample`, {
      cookie: plannerCookie,
    });
    assert.equal(sampleRes.status, 200);
    assert.ok(sampleRes.text.includes('vehicleLabel'), 'Sample CSV must include canonical column headers');

    const csvUploadBody = [
      'direction,vehicleType,vehicleLabel,vehiclePlate,capacity,driverName,driverPhone,pickupGate,scheduledTime,notes',
      'arrival,tempo_traveller,Tempo Traveller Alpha,RJ-27-PA-1010,12,Ramesh Driver,+919820004401,UDR T1,2026-06-15 11:00,Front porch',
      'arrival,bus,Big Wedding Bus,RJ-27-PB-2020,45,Kishan Lal,+919820004402,UDR Bus Bay,2026-06-15 13:00,Large luggage',
      'arrival,bus,,RJ-27-PB-9999,45,Missing Name Driver,+919820004499,Gate 9,2026-06-15 14:00,Missing label skips cleanly',
    ].join('\n');
    const fd = new FormData();
    fd.append('file', new Blob([csvUploadBody], { type: 'text/csv' }), 'vehicles.csv');
    fd.append('defaultDirection', 'arrival');
    const importRes = await fetch(`${base}/planner/weddings/${wedding._id}/pickups/import-file`, {
      method: 'POST',
      headers: { cookie: plannerCookie },
      body: fd,
    });
    const importJson = (await importRes.json()) as any;
    assert.ok(importRes.status === 200 || importRes.status === 201, `Expected 200/201, got ${importRes.status}`);
    assert.equal(importJson.createdCount, 2);
    assert.equal(importJson.skippedCount, 1);

    const queueRes = await reqJson(
      `/planner/weddings/${wedding._id}/pickups/queues?direction=arrival`,
      { cookie: plannerCookie }
    );
    assert.equal(queueRes.status, 200);
    const kapoorReadyRows = (queueRes.json.readyToCluster || []).filter(
      (r: any) => String(r.householdId) === String(hhB._id)
    );
    assert.equal(kapoorReadyRows.length, 1, 'Duplicate carrier/time legs in same family must deduplicate in pickup queues');
    console.log('✅ 3. Capacity 1..100, Sample CSV, Import Sheet & Queue Deduplication passed');

    // 4. Guest Travel Manifest & Planner Manual Travel Edit
    const manifestArrival = await reqJson(
      `/planner/weddings/${wedding._id}/pickups/travel-manifest?direction=arrival`,
      { cookie: plannerCookie }
    );
    assert.equal(manifestArrival.status, 200);
    const c = manifestArrival.json.counts;
    assert.equal(c.total, c.confirmed + c.pending + c.declined, 'Manifest bucket counts must sum cleanly to total');
    assert.equal(c.confirmed, 2, 'hhA (assigned) + hhB (ready) = 2 confirmed pickup');
    assert.equal(c.pending, 1, 'hhC missing flight time = 1 pending');
    assert.equal(c.declined, 2, 'hhD self_arranged + hhE rsvp_declined = 2 declined');

    // Verify chronological ordering: hhB (04:00 UTC) comes BEFORE hhA (06:00 UTC), both come BEFORE missing timings
    const timedRows = (manifestArrival.json.rows as any[]).filter((r) => r.hasTravelTiming);
    assert.equal(timedRows[0].householdId, String(hhB._id), 'Earliest arrival (hhB 04:00Z) must sort first');
    assert.equal(timedRows[1].householdId, String(hhA._id));

    const manualTravel = await reqJson(`/planner/weddings/${wedding._id}/households/${hhC._id}/travel`, {
      method: 'PATCH',
      cookie: plannerCookie,
      body: {
        needsPickup: 'yes',
        arrivalLeg: {
          mode: 'train',
          carrierCode: '12965-UDZ',
          arrivalTime: '2026-06-15T05:00:00.000Z',
          originCity: 'Jaipur',
          terminalOrStation: 'UDZ Platform 1',
        },
      },
    });
    assert.equal(manualTravel.status, 200);

    const manifestAfterEdit = await reqJson(
      `/planner/weddings/${wedding._id}/pickups/travel-manifest?direction=arrival`,
      { cookie: plannerCookie }
    );
    assert.equal(manifestAfterEdit.json.counts.confirmed, 3, 'Manual travel edit should immediately promote hhC to Confirmed');
    console.log('✅ 4. Guest Travel Manifest Math, Chronological Sort & Manual Travel Edit passed');

    // 5. WhatsApp Inbound Plain-Text Travel Extraction
    const InboundReply = getInboundReplyModel();
    const replyTravel = await InboundReply.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdId: hhC._id,
      fromPhoneE164: hhC.primaryPhoneE164,
      wamid: `wamid-travel-${Date.now()}`,
      channelPhoneNumberId: '10000111222',
      replyType: 'text',
      whatsappOpenLink: 'https://wa.me/919820002003',
      textBody: 'Landing Udaipur by IndiGo 6E-5541 at 3:45 PM on 15 June 2026',
    });
    const ocrTextResult = await processWhatsAppInboundTravelText({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      householdId: String(hhC._id),
      replyId: String(replyTravel._id),
      textBody: replyTravel.textBody!,
    });
    assert.notEqual(ocrTextResult.status, 'ignored', 'Flight message text must not be ignored');

    const replyCasual = await InboundReply.create({
      agencyId: agency._id,
      weddingId: wedding._id,
      householdId: hhC._id,
      fromPhoneE164: hhC.primaryPhoneE164,
      wamid: `wamid-casual-${Date.now()}`,
      channelPhoneNumberId: '10000111222',
      replyType: 'text',
      whatsappOpenLink: 'https://wa.me/919820002003',
      textBody: 'Congratulations! Excited to see you soon!',
    });
    const casualResult = await processWhatsAppInboundTravelText({
      agencyId: String(agency._id),
      weddingId: String(wedding._id),
      householdId: String(hhC._id),
      replyId: String(replyCasual._id),
      textBody: replyCasual.textBody!,
    });
    assert.equal(casualResult.status, 'ignored', 'Casual greeting text must be cleanly ignored');
    console.log('✅ 5. WhatsApp Plain-Text Travel Extraction passed');

    // 6. WABA Preview / 409 Non-WABA Guard / Demo Dispatch + Driver Card + Guest Isolation
    const previewRes = await reqJson(`/planner/weddings/${wedding._id}/pickups/reminders/preview`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { direction: 'arrival', householdIds: [String(hhB._id), String(hhC._id)] },
    });
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.json.skippedOptOutCount, 1, 'Opted-out hhC must be counted and skipped');
    assert.equal(previewRes.json.totalRecipients, 1, 'Only non-opted-out hhB should remain eligible');
    assert.equal(
      previewRes.json.free24hCount + previewRes.json.utilityTemplateCount,
      previewRes.json.totalRecipients
    );

    const blockedSend = await reqJson(`/planner/weddings/${wedding._id}/pickups/reminders/send`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { direction: 'arrival', householdIds: [String(hhB._id)] },
    });
    assert.equal(blockedSend.status, 409, 'Live non-WABA wedding must reject send cleanly with 409');
    assert.equal(blockedSend.json.code, 'WABA_NOT_CONNECTED');

    // Switch wedding to isDemo = true -> official WABA reminder + driver card dispatch enqueue cleanly
    await Wedding.updateOne({ _id: wedding._id }, { $set: { isDemo: true } });
    const demoReminder = await reqJson(`/planner/weddings/${wedding._id}/pickups/reminders/send`, {
      method: 'POST',
      cookie: plannerCookie,
      body: { direction: 'arrival', householdIds: [String(hhB._id)] },
    });
    assert.equal(demoReminder.status, 200);
    assert.equal(demoReminder.json.dispatched, true);
    assert.equal(demoReminder.json.queuedCount, 1);

    const batchId = String(create100.json.batch._id);
    const driverCardSend = await reqJson(
      `/planner/weddings/${wedding._id}/pickups/${batchId}/send-driver-card`,
      { method: 'POST', cookie: plannerCookie, body: { send: true } }
    );
    assert.equal(driverCardSend.status, 200);
    assert.equal(driverCardSend.json.queuedCount, 1);

    const MessageJob = getMessageJobModel();
    assert.equal(
      await MessageJob.countDocuments({ weddingId: wedding._id, autoStage: 'travel_nudge' }),
      1
    );
    assert.equal(
      await MessageJob.countDocuments({ weddingId: wedding._id, autoStage: 'custom_group' }),
      1
    );

    // Ensure assigned batch leak guard on Guest Portal /g/:tokenA vs /me vs /g/:tokenB
    await Wedding.updateOne({ _id: wedding._id }, { $set: { isDemo: false } });
    // Unauthenticated post-RSVP invite link MUST switch to post_rsvp_auto_general and scrub pickupBatches
    const unauthPortalA = await reqJson(`/guest/portal/${wedding.subdomainSlug}/g/${tokenA}`);
    assert.equal(unauthPortalA.status, 200);
    assert.equal(unauthPortalA.json.accessMode, 'post_rsvp_auto_general');
    assert.equal(unauthPortalA.json.unlockedDetails, undefined, 'Post-RSVP public link must scrub unlockedDetails without OTP');

    // Authenticated OTP session for hhA sees ONLY hhA's batch & stops
    const GuestSession = getGuestSessionModel();
    const rawSessA = 'raw-guest-sess-tok-a';
    const rawSessB = 'raw-guest-sess-tok-b';
    await GuestSession.create([
      {
        agencyId: agency._id,
        weddingId: wedding._id,
        householdId: hhA._id,
        role: 'GUEST',
        verifiedVia: 'phone',
        verifiedIdentifier: hhA.primaryPhoneE164,
        deviceSessionId: `dev-sess-a-${Date.now()}`,
        tokenHash: hashWeddingSecret(rawSessA, 'guest_session_v1'),
        expiresAt: new Date(Date.now() + 86400_000),
      },
      {
        agencyId: agency._id,
        weddingId: wedding._id,
        householdId: hhB._id,
        role: 'GUEST',
        verifiedVia: 'phone',
        verifiedIdentifier: hhB.primaryPhoneE164,
        deviceSessionId: `dev-sess-b-${Date.now()}`,
        tokenHash: hashWeddingSecret(rawSessB, 'guest_session_v1'),
        expiresAt: new Date(Date.now() + 86400_000),
      },
    ]);
    const cookieName = getWeddingSessionCookieName(String(wedding._id));
    const authPortalA = await reqJson(`/guest/portal/${wedding.subdomainSlug}/me`, {
      cookie: `${cookieName}=${rawSessA}`,
    });
    assert.equal(authPortalA.status, 200);
    assert.equal(authPortalA.json.unlockedDetails.pickupBatches.length, 1);
    const visibleStopsA = authPortalA.json.unlockedDetails.pickupBatches[0].memberStops || [];
    assert.ok(visibleStopsA.length >= 1, 'Assigned hhA must see its passenger stop(s)');
    assert.ok(
      visibleStopsA.every((s: any) => String(s.householdId) === String(hhA._id)),
      'Every visible stop on guest portal must belong strictly to hhA'
    );

    const authPortalB = await reqJson(`/guest/portal/${wedding.subdomainSlug}/me`, {
      cookie: `${cookieName}=${rawSessB}`,
    });
    assert.equal(authPortalB.status, 200);
    assert.equal(
      authPortalB.json.unlockedDetails.pickupBatches.length,
      0,
      'Unassigned family hhB must not see hhA vehicle'
    );

    // Retired planner /crew-passes returns 404
    const retiredCrewRes = await reqJson(`/planner/weddings/${wedding._id}/crew-passes`, {
      cookie: plannerCookie,
    });
    assert.equal(retiredCrewRes.status, 404, 'Retired planner /crew-passes must return 404');
    console.log('✅ 6. WABA Dispatch, Driver Card, Portal Stop Isolation & Retired Crew-Pass 404 passed');

    console.log('ALL PICKUPS, TRAVEL, CONFIGURE & WABA E2E CHECKS PASSED!');
  } finally {
    server.close();
    await mongoose.disconnect().catch(() => {});
    await mongod.stop().catch(() => {});
  }
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('PICKUPS E2E FAILED:', err);
    process.exit(1);
  });
