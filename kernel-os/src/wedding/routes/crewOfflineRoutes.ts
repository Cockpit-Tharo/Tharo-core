import { Router, Request, Response } from 'express';
import {
  assertValidWeddingStorageKey,
  buildWatermarkedIdAsset,
} from '../adapters/storage/PrivateR2WeddingAdapter';
import { Types } from 'mongoose';
import getTravelBatchModel from '../models/TravelBatch';
import getRoomModel from '../models/Room';
import getWeddingModelDef from '../models/Wedding';
import getHouseholdModel from '../models/Household';
import getMediaPostModel from '../models/MediaPost';
import getCrewPassModel from '../models/CrewPass';
import {
  computeCrewPassTelemetryForPass,
  dispatchCrewDriverWaitingPing,
  syncOfflineCrewActions,
  validateCrewPassAccess,
} from '../services/pickupClusterService';
import { resolveGuestSessionFromRequest } from '../middleware/weddingAuth';
import getCeremonyModel from '../models/Ceremony';
import {
  issuePresignedUploadUrl,
  markPendingUploadsAttached,
} from '../services/mediaAndArchiveService';
import { getStorageAdapter } from '../adapters';
import { emitWeddingDomainEvent, subscribeWeddingSse } from '../adapters/events/WeddingEventBus';

const router = Router();

/**
 * Authenticates a Ground Crew request via either:
 * 1) Unified-OTP `wed_sid_<weddingId>` cookie (`role === 'CREW'`), OR
 * 2) Direct 72h passToken + 4-digit PIN (or PIN-less pass).
 */
async function resolveCrewAuthContext(req: Request, passToken: string, pin?: string) {
  const rawPass = await getCrewPassModel().findOne({ passToken });
  if (!rawPass || rawPass.revokedAt || rawPass.expiresAt.getTime() < Date.now()) {
    const err: any = new Error('Crew pass expired or revoked.');
    err.status = 401;
    throw err;
  }

  const scopedSession = await resolveGuestSessionFromRequest(req, String(rawPass.weddingId));
  if (scopedSession && scopedSession.role === 'CREW') {
    const matchesPassId = Boolean(
      scopedSession.crewPassId && String(scopedSession.crewPassId) === String(rawPass._id)
    );
    const verifiedId = String(scopedSession.verifiedIdentifier || '').trim();
    const matchesPhone = Boolean(rawPass.phoneE164 && verifiedId && verifiedId === rawPass.phoneE164.trim());
    const matchesEmail = Boolean(
      rawPass.email && verifiedId && verifiedId.toLowerCase() === rawPass.email.trim().toLowerCase()
    );
    if (!matchesPassId && !matchesPhone && !matchesEmail) {
      const err: any = new Error('Forbidden: your crew session is not authorized for this crew pass.');
      err.status = 403;
      err.code = 'CREW_PASS_MISMATCH';
      throw err;
    }
    return { pass: rawPass, authMode: 'otp_session' as const };
  }

  const pass = await validateCrewPassAccess(passToken, pin);
  return { pass, authMode: 'pin' as const };
}

/**
 * Fetches offline-cacheable Ground Crew manifest (72h TTL + 4-digit PIN checked).
 */
router.post('/:passToken/manifest', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass, authMode } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    const wedding = await getWeddingModelDef()
      .findById(pass.weddingId)
      .select('title coupleNames venueCity venueTimezone status isDemo allowCrewWatermarkedIdView helpdeskContacts leadPartnerName leadPartnerPhoneE164')
      .lean();

    const batchQuery: any = { weddingId: pass.weddingId };
    if (pass.assignedBatchIds && pass.assignedBatchIds.length > 0) {
      batchQuery._id = { $in: pass.assignedBatchIds };
    }
    const shouldFetchBatches =
      pass.role === 'airport_desk' ||
      pass.role === 'family_helper' ||
      (pass.assignedBatchIds && pass.assignedBatchIds.length > 0);

    const roomQuery: any = { weddingId: pass.weddingId };
    const hasExplicitRoomScope =
      (Array.isArray(pass.assignedRoomIds) && pass.assignedRoomIds.length > 0) ||
      (Array.isArray(pass.assignedHotelNames) && pass.assignedHotelNames.length > 0);
    if (pass.role === 'hotel_desk' || pass.role === 'family_helper') {
      const orScopes: any[] = [];
      if (pass.assignedRoomIds && pass.assignedRoomIds.length > 0) {
        orScopes.push({ _id: { $in: pass.assignedRoomIds } });
      }
      if (pass.assignedHotelNames && pass.assignedHotelNames.length > 0) {
        orScopes.push({ hotelName: { $in: pass.assignedHotelNames } });
      }
      if (orScopes.length > 0) roomQuery.$or = orScopes;
    }
    const shouldFetchRooms =
      pass.role === 'hotel_desk' || (pass.role === 'family_helper' && hasExplicitRoomScope);

    const ceremonyQuery: any = { weddingId: pass.weddingId };
    if (pass.role === 'ceremony_runner' && pass.assignedCeremonyIds && pass.assignedCeremonyIds.length > 0) {
      ceremonyQuery._id = { $in: pass.assignedCeremonyIds };
    }

    const [batches, rawRooms, ceremonies, scheduleAll, outstationHhForArrivals, teamPasses, publishedBtsCount] = await Promise.all([
      shouldFetchBatches
        ? getTravelBatchModel().find(batchQuery).sort({ windowStart: 1 }).lean()
        : Promise.resolve([]),
      shouldFetchRooms
        ? getRoomModel().find(roomQuery).sort({ floor: 1, roomNumber: 1 }).lean()
        : Promise.resolve([]),
      pass.role === 'ceremony_runner' || pass.role === 'bts_uploader'
        ? getCeremonyModel()
            .find(ceremonyQuery)
            .select('title phaseKey startTime endTime state venueName venueMode wayfindingNote delayMinutes backupVenueName usingBackupVenue dressCode')
            .sort({ sortOrder: 1 })
            .lean()
        : Promise.resolve([]),
      getCeremonyModel()
        .find({ weddingId: pass.weddingId, isPrivate: { $ne: true } })
        .select('title phaseKey startTime endTime state venueName venueMode wayfindingNote delayMinutes backupVenueName usingBackupVenue dressCode')
        .sort({ sortOrder: 1 })
        .lean(),
      pass.role === 'airport_desk' || pass.role === 'hotel_desk' || pass.role === 'family_helper'
        ? getHouseholdModel()
            .find({ weddingId: pass.weddingId, guestOrigin: { $in: ['outstation', 'nri'] } })
            .select('householdName primaryPhoneE164 guestOrigin ticketAttachments._id ticketAttachments.fileName ticketAttachments.mimeType ticketAttachments.direction ticketAttachments.appliesToMemberIds members._id members.fullName members.phoneE164 members.travelLegs')
            .lean()
        : Promise.resolve([]),
      getCrewPassModel()
        .find({ weddingId: pass.weddingId, revokedAt: null, expiresAt: { $gt: new Date() } })
        .select('_id label role phoneE164 availabilityStatus availabilityUpdatedAt lastSyncedAt')
        .sort({ role: 1, label: 1 })
        .lean(),
      pass.role === 'bts_uploader'
        ? getMediaPostModel().countDocuments({
            weddingId: pass.weddingId,
            authorType: 'content_creator',
            moderationStatus: 'published',
          })
        : Promise.resolve(0),
    ]);

    // Privacy Safeguard: Build lightweight ticket metadata ONLY (never expose `storageKey` in manifest/IndexedDB)
    const mapSafeTicketAttachments = (hh: any, memberId?: string) =>
      ((hh?.ticketAttachments || []) as any[])
        .filter((att) => {
          if (!memberId) return true;
          if (!Array.isArray(att.appliesToMemberIds) || att.appliesToMemberIds.length === 0) return true;
          return att.appliesToMemberIds.some((id: any) => String(id) === String(memberId));
        })
        .map((att) => ({
          ticketId: String(att._id),
          householdId: String(hh._id),
          label: String(att.fileName || 'Travel Ticket'),
          fileName: String(att.fileName || 'Travel Ticket'),
          mimeType: String(att.mimeType || 'application/pdf'),
          legType: String(att.direction || 'arrival'),
          appliesToMemberIds: (att.appliesToMemberIds || []).map((id: any) => String(id)),
        }));

    // Enforce strict pass-role & assigned batch/room scope on Arrivals & ticket metadata (B-25)
    let scopedOutstationHh = outstationHhForArrivals as any[];
    if (pass.role === 'airport_desk' && pass.assignedBatchIds && pass.assignedBatchIds.length > 0) {
      const allowedHhIds = new Set(
        (batches as any[]).flatMap((b) =>
          (b.memberStops || []).map((s: any) => (s.householdId ? String(s.householdId) : '')).filter(Boolean)
        )
      );
      scopedOutstationHh = scopedOutstationHh.filter((hh) => allowedHhIds.has(String(hh._id)));
    } else if (pass.role === 'hotel_desk' && hasExplicitRoomScope) {
      const allowedHhIds = new Set(
        (rawRooms as any[]).map((r) => (r.assignedHouseholdId ? String(r.assignedHouseholdId) : '')).filter(Boolean)
      );
      scopedOutstationHh = scopedOutstationHh.filter((hh) => allowedHhIds.has(String(hh._id)));
    } else if (
      pass.role === 'family_helper' &&
      ((pass.assignedBatchIds && pass.assignedBatchIds.length > 0) || hasExplicitRoomScope)
    ) {
      const allowedHhIds = new Set([
        ...(batches as any[]).flatMap((b) =>
          (b.memberStops || []).map((s: any) => (s.householdId ? String(s.householdId) : '')).filter(Boolean)
        ),
        ...(rawRooms as any[]).map((r) => (r.assignedHouseholdId ? String(r.assignedHouseholdId) : '')).filter(Boolean),
      ]);
      scopedOutstationHh = scopedOutstationHh.filter((hh) => allowedHhIds.has(String(hh._id)));
    }

    const outstationTicketMap = new Map<string, any[]>();
    for (const hh of scopedOutstationHh) {
      outstationTicketMap.set(String(hh._id), mapSafeTicketAttachments(hh));
    }

    const batchStopLookup = new Map<string, any>();
    for (const b of batches as any[]) {
      for (const s of b.memberStops || []) {
        if (s.travelLegId) batchStopLookup.set(String(s.travelLegId), b);
      }
    }
    const enrichedBatches = (batches as any[]).map((b) => {
      const ticketList: any[] = [];
      const seenTicketIds = new Set<string>();
      for (const s of b.memberStops || []) {
        const hhIdStr = s.householdId ? String(s.householdId) : '';
        if (!hhIdStr) continue;
        for (const t of outstationTicketMap.get(hhIdStr) || []) {
          if (!seenTicketIds.has(t.ticketId)) {
            seenTicketIds.add(t.ticketId);
            ticketList.push(t);
          }
        }
      }
      return { ...b, ticketAttachments: ticketList };
    });

    const arrivals = scopedOutstationHh
      .flatMap((hh) =>
        (hh.members || []).flatMap((m: any) =>
          (m.travelLegs || [])
            .filter((l: any) => l.direction !== 'departure')
            .map((l: any) => {
              const matchedBatch = l._id ? batchStopLookup.get(String(l._id)) : null;
              return {
                id: String(l._id || `${hh._id}-${m._id}`),
                householdId: String(hh._id),
                householdName: hh.householdName,
                memberId: String(m._id),
                memberName: m.fullName,
                guestOrigin: hh.guestOrigin,
                guestPhoneE164: m.phoneE164 || hh.primaryPhoneE164 || null,
                mode: l.mode || 'flight',
                carrierCode: l.carrierCode || '',
                arrivalTime: l.arrivalTime || null,
                pickupStatus: l.pickupStatus || 'pending',
                batchId: matchedBatch ? String(matchedBatch._id) : null,
                driverName: matchedBatch?.driverName || null,
                driverPhoneE164: matchedBatch?.driverPhoneE164 || null,
                vehicleLabel: matchedBatch?.vehicleLabel || null,
                ticketAttachments: mapSafeTicketAttachments(hh, String(m._id)),
              };
            })
        )
      )
      .sort(
        (a, b) =>
          new Date(a.arrivalTime || '2099-01-01').getTime() -
          new Date(b.arrivalTime || '2099-01-01').getTime()
      );

    const escalationContacts = [
      ...(wedding?.leadPartnerPhoneE164
        ? [{ label: `Lead Planner (${wedding.leadPartnerName || 'Lead'})`, phoneE164: wedding.leadPartnerPhoneE164, category: 'planner' }]
        : []),
      ...((wedding?.helpdeskContacts || []) as any[])
        .filter((c) => c?.phoneE164)
        .map((c) => ({ label: c.label || c.contactName || 'Helpdesk', phoneE164: c.phoneE164, category: c.category || 'desk' })),
    ];

    pass.lastSyncedAt = new Date();
    await pass.save();

    const telemetry = computeCrewPassTelemetryForPass(pass, {
      batches,
      rooms: rawRooms,
      ceremonies,
      publishedBtsCount,
    });

    // DPDP Safeguard: Attach strictly ID Status-Only (`hasIdDoc`, `idDocumentType`) to hotel_desk rooms.
    // NEVER expose `idDocKey` or signed URLs in the offline manifest / IndexedDB!
    let rooms: any[] = rawRooms;
    if (rawRooms.length > 0) {
      const hhIds = Array.from(
        new Set(rawRooms.map((r) => (r.assignedHouseholdId ? String(r.assignedHouseholdId) : '')).filter(Boolean))
      );
      const households = hhIds.length
        ? await getHouseholdModel()
            .find({ _id: { $in: hhIds }, weddingId: pass.weddingId })
            .select('_id householdName ticketAttachments._id ticketAttachments.fileName ticketAttachments.mimeType ticketAttachments.direction ticketAttachments.appliesToMemberIds members._id members.fullName members.ageGroup members.idDocKey members.idDocumentType')
            .lean()
        : [];
      const hhMap = new Map(households.map((h) => [String(h._id), h]));

      rooms = rawRooms.map((r) => {
        const hh = r.assignedHouseholdId ? hhMap.get(String(r.assignedHouseholdId)) : null;
        const guestIdStatus = hh
          ? (hh.members || []).map((m: any) => ({
              memberId: String(m._id),
              fullName: m.fullName,
              ageGroup: m.ageGroup || 'adult',
              hasIdDoc: Boolean(m.idDocKey),
              idDocumentType: m.idDocKey ? m.idDocumentType || 'aadhaar_masked' : null,
            }))
          : [];
        const uploadedCount = guestIdStatus.filter((g) => g.hasIdDoc).length;
        return {
          ...r,
          assignedHouseholdName: hh?.householdName || null,
          guestIdStatus,
          ticketAttachments: hh ? mapSafeTicketAttachments(hh) : [],
          idUploadedCount: uploadedCount,
          idTotalMembers: guestIdStatus.length,
        };
      });
    }

    return res.json({
      pass: {
        role: pass.role,
        label: pass.label,
        expiresAt: pass.expiresAt,
        availabilityStatus: pass.availabilityStatus || 'free',
        assignedBatchIds: pass.assignedBatchIds || [],
        assignedHotelNames: pass.assignedHotelNames || [],
        assignedRoomIds: pass.assignedRoomIds || [],
        assignedCeremonyIds: pass.assignedCeremonyIds || [],
        lastSyncedAt: pass.lastSyncedAt,
        authMode,
        ...telemetry,
      },
      wedding,
      allowCrewWatermarkedIdView: Boolean(wedding?.allowCrewWatermarkedIdView),
      batches: enrichedBatches,
      rooms,
      ceremonies,
      schedule: scheduleAll,
      arrivals,
      team: teamPasses,
      escalationContacts,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Online-Only Audited Watermarked ID Stream for Hotel Desk Crew (`POST /api/wedding/crew/:passToken/members/:memberId/id-view`):
 * - Disabled by default unless Planner enables `wedding.allowCrewWatermarkedIdView = true`.
 * - Restricted strictly to `hotel_desk` passes, never cached (`Cache-Control: no-store`), and records `CREW_ID_VIEWED`.
 */
router.post('/:passToken/members/:memberId/id-view', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    if (pass.role !== 'hotel_desk') {
      return res.status(403).json({
        error: 'Only hotel check-in desk crew passes can request watermarked ID verification.',
        code: 'CREW_ROLE_FORBIDDEN',
      });
    }

    const wedding = await getWeddingModelDef()
      .findOne({ _id: pass.weddingId, agencyId: pass.agencyId })
      .select('agencyId allowCrewWatermarkedIdView')
      .lean();
    if (!wedding?.allowCrewWatermarkedIdView) {
      return res.status(403).json({
        error: 'Watermarked ID view on crew devices is disabled by the planner for this wedding.',
        code: 'CREW_ID_VIEW_DISABLED',
      });
    }

    const memberIdStr = String(req.params.memberId);
    if (!Types.ObjectId.isValid(memberIdStr)) {
      return res.status(400).json({ error: 'Invalid memberId.' });
    }

    const hh = await getHouseholdModel()
      .findOne({
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
        'members._id': new Types.ObjectId(memberIdStr),
      })
      .select('_id householdName members._id members.fullName members.idDocKey members.idDocumentType')
      .lean();
    const member = hh?.members.find((m) => String(m._id) === memberIdStr);
    if (!hh || !member || !member.idDocKey) {
      return res.status(404).json({ error: 'No uploaded ID found for this guest.' });
    }

    // Enforce hotel_desk assigned room/hotel scope when restricted on the CrewPass
    const hasRoomScope = Array.isArray(pass.assignedRoomIds) && pass.assignedRoomIds.length > 0;
    const hasHotelScope = Array.isArray(pass.assignedHotelNames) && pass.assignedHotelNames.length > 0;
    if (pass.role === 'hotel_desk' && (hasRoomScope || hasHotelScope)) {
      const scopeOr: any[] = [];
      if (hasRoomScope) scopeOr.push({ _id: { $in: pass.assignedRoomIds } });
      if (hasHotelScope) scopeOr.push({ hotelName: { $in: pass.assignedHotelNames } });
      const inAssignedRoom = await getRoomModel().exists({
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
        assignedHouseholdId: hh._id,
        $or: scopeOr,
      });
      if (!inAssignedRoom) {
        return res.status(403).json({
          error: 'This guest is outside your assigned hotel/room scope.',
          code: 'CREW_ROOM_SCOPE_FORBIDDEN',
        });
      }
    }

    assertValidWeddingStorageKey(member.idDocKey, {
      agencyId: String(wedding.agencyId),
      weddingId: String(pass.weddingId),
    });
    const stream = await getStorageAdapter().getObjectStream(member.idDocKey);
    if (!stream) {
      return res.status(404).json({ error: 'ID file no longer exists in private vault.' });
    }

    const viewedAt = new Date();
    const extMatch = member.idDocKey.match(/\.([a-zA-Z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
    const contentType =
      ext === 'pdf'
        ? 'application/pdf'
        : ext === 'png'
        ? 'image/png'
        : ext === 'webp'
        ? 'image/webp'
        : 'image/jpeg';

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(pass.weddingId),
      eventName: 'CREW_ID_VIEWED',
      audience: 'planner',
      data: {
        crewPassId: String(pass._id),
        crewLabel: pass.label,
        householdId: String(hh._id),
        memberId: String(member._id),
        viewedAt: viewedAt.toISOString(),
      },
      activity: {
        actorRole: 'crew',
        actorId: String(pass._id),
        actorName: pass.label,
        summary: `Hotel Desk Crew (${pass.label}) opened watermarked ID check-in preview for ${hh.householdName}`,
        entityType: 'household',
        entityId: String(hh._id),
        hostVisible: false,
      },
    });

    const watermarkText = `${pass.label} | Pass ${String(pass._id).slice(-6)} | ${viewedAt.toISOString()}`;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawIdBuffer = Buffer.concat(chunks);
    const watermarked = await buildWatermarkedIdAsset(rawIdBuffer, contentType, watermarkText);

    res.setHeader('Content-Type', watermarked.contentType);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Watermark-Text', watermarkText);
    return res.status(200).send(watermarked.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Online-Only Role-Scoped Watermarked Travel Ticket Preview:
 * `GET|POST /api/wedding/crew/:passToken/guests/:householdId/tickets/:ticketId/preview`
 * - Enforces `pass.role` (`airport_desk` | `hotel_desk` | `family_helper`) + assigned batch/room scope.
 * - Validates R2 key with `assertValidWeddingStorageKey`, stamps watermark, never cached offline.
 */
async function handleCrewWatermarkedTicketPreview(req: Request, res: Response) {
  try {
    const pin = String(
      req.headers['x-crew-pin'] || req.query?.pin || req.body?.pin || ''
    );
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    if (!['airport_desk', 'hotel_desk', 'family_helper'].includes(pass.role)) {
      return res.status(403).json({
        error: 'Only Airport Desk, Hotel Desk, or Family Helper crew passes can preview guest travel tickets.',
        code: 'CREW_ROLE_FORBIDDEN',
      });
    }

    const householdIdStr = String(req.params.householdId);
    const ticketIdStr = String(req.params.ticketId);
    if (!Types.ObjectId.isValid(householdIdStr) || !Types.ObjectId.isValid(ticketIdStr)) {
      return res.status(400).json({ error: 'Invalid householdId or ticketId.' });
    }

    const hh = await getHouseholdModel()
      .findOne({
        _id: new Types.ObjectId(householdIdStr),
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
      })
      .select('_id householdName ticketAttachments members.travelLegs.batchId')
      .lean();
    if (!hh) {
      return res.status(404).json({ error: 'Household not found.' });
    }

    // Scope enforcement for Airport & Hotel Desk runners when restricted on their CrewPass
    if (
      pass.role === 'airport_desk' &&
      Array.isArray(pass.assignedBatchIds) &&
      pass.assignedBatchIds.length > 0
    ) {
      const assignedBatchSet = new Set(pass.assignedBatchIds.map((id) => String(id)));
      const matchesBatch =
        (hh.members || []).some((m: any) =>
          (m.travelLegs || []).some((l: any) => l.batchId && assignedBatchSet.has(String(l.batchId)))
        ) ||
        Boolean(
          await getTravelBatchModel().exists({
            _id: { $in: pass.assignedBatchIds },
            agencyId: pass.agencyId,
            weddingId: pass.weddingId,
            'memberStops.householdId': hh._id,
          })
        );
      if (!matchesBatch) {
        return res.status(403).json({
          error: 'This guest household is outside your assigned pickup batches.',
          code: 'CREW_BATCH_SCOPE_FORBIDDEN',
        });
      }
    }

    if (pass.role === 'hotel_desk') {
      const hasRoomScope = Array.isArray(pass.assignedRoomIds) && pass.assignedRoomIds.length > 0;
      const hasHotelScope = Array.isArray(pass.assignedHotelNames) && pass.assignedHotelNames.length > 0;
      if (hasRoomScope || hasHotelScope) {
        const scopeOr: any[] = [];
        if (hasRoomScope) scopeOr.push({ _id: { $in: pass.assignedRoomIds } });
        if (hasHotelScope) scopeOr.push({ hotelName: { $in: pass.assignedHotelNames } });
        const inAssignedRoom = await getRoomModel().exists({
          agencyId: pass.agencyId,
          weddingId: pass.weddingId,
          assignedHouseholdId: hh._id,
          $or: scopeOr,
        });
        if (!inAssignedRoom) {
          return res.status(403).json({
            error: 'This guest household is outside your assigned hotel/room scope.',
            code: 'CREW_ROOM_SCOPE_FORBIDDEN',
          });
        }
      }
    }

    const att = ((hh.ticketAttachments || []) as any[]).find(
      (t) => String(t._id) === ticketIdStr
    );
    if (!att || !att.storageKey) {
      return res.status(404).json({ error: 'Travel ticket not found for this household.' });
    }

    assertValidWeddingStorageKey(att.storageKey, {
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
    });
    const stream = await getStorageAdapter().getObjectStream(att.storageKey);
    if (!stream) {
      return res.status(404).json({ error: 'Ticket file no longer exists in private vault.' });
    }

    const viewedAt = new Date();
    const extMatch = String(att.storageKey).match(/\.([a-zA-Z0-9]{2,5})$/);
    const ext = extMatch ? extMatch[1].toLowerCase() : 'pdf';
    const contentType = String(
      att.mimeType || (ext === 'pdf' ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg')
    );

    await emitWeddingDomainEvent({
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
      eventName: 'CREW_TICKET_VIEWED',
      audience: 'planner',
      data: {
        crewPassId: String(pass._id),
        crewLabel: pass.label,
        householdId: String(hh._id),
        ticketId: ticketIdStr,
        viewedAt: viewedAt.toISOString(),
      },
      activity: {
        actorRole: 'crew',
        actorId: String(pass._id),
        actorName: pass.label,
        summary: `Crew (${pass.label}) opened watermarked ticket preview for ${hh.householdName}`,
        entityType: 'household',
        entityId: String(hh._id),
        hostVisible: false,
      },
    });

    const watermarkText = `${pass.label} | Pass ${String(pass._id).slice(-6)} | ${viewedAt.toISOString()}`;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const rawBuffer = Buffer.concat(chunks);
    const watermarked = await buildWatermarkedIdAsset(
      rawBuffer,
      contentType,
      watermarkText,
      'CREW TRAVEL TICKET VERIFICATION'
    );

    res.setHeader('Content-Type', watermarked.contentType);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Watermark-Text', watermarkText);
    return res.status(200).send(watermarked.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
}

router.get('/:passToken/guests/:householdId/tickets/:ticketId/preview', handleCrewWatermarkedTicketPreview);
router.post('/:passToken/guests/:householdId/tickets/:ticketId/preview', handleCrewWatermarkedTicketPreview);

/**
 * Offline Mutation Queue Replay endpoint (idempotent via clientActionId).
 */
router.post('/sync', async (req: Request, res: Response) => {
  try {
    const passToken = String(req.body?.passToken || req.headers['x-crew-pass-token'] || '');
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { authMode } = await resolveCrewAuthContext(req, passToken, pin);
    const actions = Array.isArray(req.body?.actions) ? req.body.actions : [];
    const out = await syncOfflineCrewActions({
      passToken,
      pin,
      skipPinCheck: authMode === 'otp_session',
      actions,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

router.post('/:passToken/sync', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const passToken = String(req.params.passToken);
    const { authMode } = await resolveCrewAuthContext(req, passToken, pin);
    const actions = Array.isArray(req.body?.actions) ? req.body.actions : [];
    const out = await syncOfflineCrewActions({
      passToken,
      pin,
      skipPinCheck: authMode === 'otp_session',
      actions,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Crew Live Availability Toggle (`PATCH /api/wedding/crew/:passToken/availability`).
 */
router.patch('/:passToken/availability', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    const nextStatus = String(req.body?.availabilityStatus || req.body?.status || '').trim();
    if (!['free', 'busy', 'break'].includes(nextStatus)) {
      return res.status(400).json({ error: 'availabilityStatus must be free, busy, or break.' });
    }
    pass.availabilityStatus = nextStatus as 'free' | 'busy' | 'break';
    pass.availabilityUpdatedAt = new Date();
    await pass.save();

    await emitWeddingDomainEvent({
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
      eventName: 'crew.availability_changed',
      audience: 'crew',
      data: {
        crewPassId: String(pass._id),
        label: pass.label,
        role: pass.role,
        availabilityStatus: pass.availabilityStatus,
        availabilityUpdatedAt: pass.availabilityUpdatedAt,
      },
    }).catch(() => null);

    return res.json({
      availabilityStatus: pass.availabilityStatus,
      availabilityUpdatedAt: pass.availabilityUpdatedAt,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Live Role-Scoped Crew SSE Stream (`GET /api/wedding/crew/:passToken/events/stream`).
 */
router.get('/:passToken/events/stream', async (req: Request, res: Response) => {
  try {
    const pin = String(req.query.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ ok: true, weddingId: String(pass.weddingId) })}\n\n`);

    const unsub = subscribeWeddingSse(`wed:${String(pass.weddingId)}:crew`, (ev) => {
      res.write(`event: ${ev.eventName}\ndata: ${JSON.stringify(ev)}\n\n`);
    });
    const hb = setInterval(() => {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    }, 25000);
    req.on('close', () => {
      clearInterval(hb);
      unsub();
    });
  } catch (err: any) {
    return res.status(err.status || 401).json({ error: err.message, code: err.code });
  }
});

/**
 * Gate QR Pass Verification (`POST /api/wedding/crew/:passToken/gate-verify`).
 */
router.post('/:passToken/gate-verify', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    if (pass.role === 'bts_uploader') {
      return res.status(403).json({
        error: 'BTS Uploader passes are not authorized to verify Gate QR passes.',
        code: 'CREW_ROLE_FORBIDDEN',
      });
    }
    const rawCode = String(req.body?.code || '').trim();
    if (!rawCode) return res.status(400).json({ error: 'QR code or invite code is required.' });

    const activeCeremonyId = req.body?.ceremonyId ? String(req.body.ceremonyId) : '';
    if (
      pass.role === 'ceremony_runner' &&
      Array.isArray(pass.assignedCeremonyIds) &&
      pass.assignedCeremonyIds.length > 0 &&
      activeCeremonyId &&
      !pass.assignedCeremonyIds.some((id: any) => String(id) === activeCeremonyId)
    ) {
      return res.status(403).json({
        error: 'Forbidden: this ceremony pass is scoped to a different ceremony.',
        code: 'CREW_CEREMONY_SCOPE_FORBIDDEN',
      });
    }

    const tokenMatch = rawCode.match(/\/g\/([^/?#]+)/i);
    const candidate = tokenMatch ? decodeURIComponent(tokenMatch[1]) : rawCode;
    const hh = await getHouseholdModel()
      .findOne({
        weddingId: pass.weddingId,
        $or: [{ accessToken: candidate }, { familyInviteCode: candidate.toUpperCase() }],
      })
      .select('householdName salutation side vipTier rsvpStatus inviteScope invitedSeatCap members.fullName members.invitedCeremonyIds')
      .lean();

    if (!hh) {
      return res.status(404).json({ valid: false, error: 'Pass not recognized for this wedding.' });
    }

    const invitedMatch = activeCeremonyId
      ? (hh.members || []).some((m: any) =>
          (m.invitedCeremonyIds || []).some((id: any) => String(id) === activeCeremonyId)
        )
      : true;

    await emitWeddingDomainEvent({
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
      eventName: 'crew.gate_checkin',
      audience: 'crew',
      data: {
        householdId: String(hh._id),
        householdName: hh.householdName,
        verifiedBy: pass.label,
        invitedMatch,
      },
    }).catch(() => null);

    return res.json({
      valid: invitedMatch,
      householdId: String(hh._id),
      householdName: `${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}`,
      side: hh.side,
      vipTier: hh.vipTier,
      rsvpStatus: hh.rsvpStatus,
      memberCount: (hh.members || []).length,
      invitedSeatCap: hh.invitedSeatCap,
      invitedForCeremony: invitedMatch,
      memberNames: (hh.members || []).map((m: any) => m.fullName),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Official BTS Content Creator upload lane via 72-hour pass.
 */
router.post('/:passToken/bts/upload-url', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    if (pass.role !== 'bts_uploader') {
      return res.status(403).json({
        error: 'Only BTS Uploader passes can upload official Moments media.',
        code: 'BTS_ROLE_REQUIRED',
      });
    }
    const out = await issuePresignedUploadUrl({
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
      category: 'bts_media',
      fileName: req.body.fileName || 'bts-reel.mp4',
      mimeType: req.body.mimeType || 'video/mp4',
      fileSizeBytes:
        req.body.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

router.post('/:passToken/bts/publish', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    if (pass.role !== 'bts_uploader') {
      return res.status(403).json({
        error: 'Only BTS Uploader passes can publish to Moments.',
        code: 'BTS_ROLE_REQUIRED',
      });
    }
    assertValidWeddingStorageKey(req.body.storageKey, {
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
    });
    if (req.body.thumbnailKey) {
      assertValidWeddingStorageKey(req.body.thumbnailKey, {
        agencyId: String(pass.agencyId),
        weddingId: String(pass.weddingId),
      });
    }
    const rawMediaKeys = Array.isArray(req.body.mediaKeys)
      ? req.body.mediaKeys.slice(0, 10).map((k: any) => String(k || '').trim()).filter(Boolean)
      : undefined;
    if (rawMediaKeys && rawMediaKeys.length > 0) {
      for (const mk of rawMediaKeys) {
        assertValidWeddingStorageKey(mk, {
          agencyId: String(pass.agencyId),
          weddingId: String(pass.weddingId),
        });
      }
    }
    const rawMediaType = String(req.body.mediaType || 'reel');
    const safeMediaType = ['story_video', 'photo', 'carousel', 'reel'].includes(rawMediaType)
      ? rawMediaType
      : 'reel';
    const post = await getMediaPostModel().create({
      agencyId: pass.agencyId,
      weddingId: pass.weddingId,
      ceremonyId: req.body.ceremonyId || null,
      authorType: 'content_creator',
      authorName: pass.label,
      mediaType: safeMediaType,
      storyTitle: req.body.storyTitle ? String(req.body.storyTitle).trim().slice(0, 60) : undefined,
      storageKey: req.body.storageKey,
      thumbnailKey: req.body.thumbnailKey,
      mediaKeys: rawMediaKeys,
      mimeType: req.body.mimeType || 'video/mp4',
      caption: req.body.caption,
      moderationStatus: 'published', // Official BTS uploads auto-publish
      expiresAt:
        safeMediaType === 'story_video'
          ? req.body.expiresAt
            ? new Date(req.body.expiresAt)
            : new Date(Date.now() + 24 * 3600 * 1000)
          : undefined,
    });
    await markPendingUploadsAttached([
      req.body.storageKey,
      req.body.thumbnailKey,
      ...(rawMediaKeys || []),
    ]);
    return res.status(201).json({ post });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * 1-Click "Driver Waiting at Gate" Ping (`POST /api/wedding/crew/:passToken/arrivals/:householdId/driver-waiting`).
 */
router.post('/:passToken/arrivals/:householdId/driver-waiting', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const { pass } = await resolveCrewAuthContext(req, String(req.params.passToken), pin);
    const out = await dispatchCrewDriverWaitingPing({
      pass,
      householdId: String(req.params.householdId),
      receiptId: req.body?.clientActionId ? String(req.body.clientActionId).trim() : undefined,
      driverName: req.body?.driverName,
      vehicleLabel: req.body?.vehicleLabel,
      driverPhoneE164: req.body?.driverPhoneE164,
      gateNote: req.body?.gateNote,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

export default router;
