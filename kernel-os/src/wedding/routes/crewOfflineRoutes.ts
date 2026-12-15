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
import {
  computeCrewPassTelemetryForPass,
  syncOfflineCrewActions,
  validateCrewPassAccess,
} from '../services/pickupClusterService';
import getCeremonyModel from '../models/Ceremony';
import {
  issuePresignedUploadUrl,
  markPendingUploadsAttached,
} from '../services/mediaAndArchiveService';
import { getStorageAdapter } from '../adapters';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';

const router = Router();

/**
 * Fetches offline-cacheable Ground Crew manifest (72h TTL + 4-digit PIN checked).
 */
router.post('/:passToken/manifest', async (req: Request, res: Response) => {
  try {
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const pass = await validateCrewPassAccess(String(req.params.passToken), pin);
    const wedding = await getWeddingModelDef()
      .findById(pass.weddingId)
      .select('title coupleNames venueCity venueTimezone status isDemo allowCrewWatermarkedIdView')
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
    if (pass.role === 'hotel_desk') {
      const orScopes: any[] = [];
      if (pass.assignedRoomIds && pass.assignedRoomIds.length > 0) {
        orScopes.push({ _id: { $in: pass.assignedRoomIds } });
      }
      if (pass.assignedHotelNames && pass.assignedHotelNames.length > 0) {
        orScopes.push({ hotelName: { $in: pass.assignedHotelNames } });
      }
      if (orScopes.length > 0) roomQuery.$or = orScopes;
    }

    const ceremonyQuery: any = { weddingId: pass.weddingId };
    if (pass.role === 'ceremony_runner' && pass.assignedCeremonyIds && pass.assignedCeremonyIds.length > 0) {
      ceremonyQuery._id = { $in: pass.assignedCeremonyIds };
    }

    const [batches, rawRooms, ceremonies, publishedBtsCount] = await Promise.all([
      shouldFetchBatches
        ? getTravelBatchModel().find(batchQuery).sort({ windowStart: 1 }).lean()
        : Promise.resolve([]),
      pass.role === 'hotel_desk' || pass.role === 'family_helper'
        ? getRoomModel().find(roomQuery).sort({ floor: 1, roomNumber: 1 }).lean()
        : Promise.resolve([]),
      pass.role === 'ceremony_runner' || pass.role === 'bts_uploader'
        ? getCeremonyModel()
            .find(ceremonyQuery)
            .select('title phaseKey startTime endTime state venueName venueMode wayfindingNote delayMinutes backupVenueName usingBackupVenue dressCode')
            .sort({ sortOrder: 1 })
            .lean()
        : Promise.resolve([]),
      pass.role === 'bts_uploader'
        ? getMediaPostModel().countDocuments({
            weddingId: pass.weddingId,
            authorType: 'content_creator',
            moderationStatus: 'published',
          })
        : Promise.resolve(0),
    ]);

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
            .select('_id householdName members._id members.fullName members.ageGroup members.idDocKey members.idDocumentType')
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
        assignedBatchIds: pass.assignedBatchIds || [],
        assignedHotelNames: pass.assignedHotelNames || [],
        assignedRoomIds: pass.assignedRoomIds || [],
        assignedCeremonyIds: pass.assignedCeremonyIds || [],
        lastSyncedAt: pass.lastSyncedAt,
        ...telemetry,
      },
      wedding,
      allowCrewWatermarkedIdView: Boolean(wedding?.allowCrewWatermarkedIdView),
      batches,
      rooms,
      ceremonies,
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
    const pass = await validateCrewPassAccess(String(req.params.passToken), pin);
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
 * Offline Mutation Queue Replay endpoint (idempotent via clientActionId).
 */
router.post('/sync', async (req: Request, res: Response) => {
  try {
    const passToken = String(req.body?.passToken || req.headers['x-crew-pass-token'] || '');
    const pin = String(req.body?.pin || req.headers['x-crew-pin'] || '');
    const actions = Array.isArray(req.body?.actions) ? req.body.actions : [];
    const out = await syncOfflineCrewActions({
      passToken,
      pin,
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
    const actions = Array.isArray(req.body?.actions) ? req.body.actions : [];
    const out = await syncOfflineCrewActions({
      passToken: String(req.params.passToken),
      pin,
      actions,
    });
    return res.json(out);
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
    const pass = await validateCrewPassAccess(String(req.params.passToken), pin);
    if (pass.role !== 'bts_uploader' && pass.role !== 'family_helper') {
      return res.status(403).json({
        error: 'Only BTS Uploader or Family Helper passes can upload official Moments media.',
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
    const pass = await validateCrewPassAccess(String(req.params.passToken), pin);
    if (pass.role !== 'bts_uploader' && pass.role !== 'family_helper') {
      return res.status(403).json({
        error: 'Only BTS Uploader or Family Helper passes can publish to Moments.',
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

export default router;
