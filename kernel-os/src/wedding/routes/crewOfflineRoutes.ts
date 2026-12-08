import { Router, Request, Response } from 'express';
import getTravelBatchModel from '../models/TravelBatch';
import getRoomModel from '../models/Room';
import getWeddingModelDef from '../models/Wedding';
import getMediaPostModel from '../models/MediaPost';
import {
  syncOfflineCrewActions,
  validateCrewPassAccess,
} from '../services/pickupClusterService';
import { issuePresignedUploadUrl } from '../services/mediaAndArchiveService';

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
      .select('title coupleNames venueCity status isDemo')
      .lean();

    const batchQuery: any = { weddingId: pass.weddingId };
    if (pass.assignedBatchIds && pass.assignedBatchIds.length > 0) {
      batchQuery._id = { $in: pass.assignedBatchIds };
    }

    const [batches, rooms] = await Promise.all([
      getTravelBatchModel().find(batchQuery).sort({ windowStart: 1 }).lean(),
      pass.role === 'hotel_desk' || pass.role === 'family_helper'
        ? getRoomModel().find({ weddingId: pass.weddingId }).sort({ floor: 1, roomNumber: 1 }).lean()
        : Promise.resolve([]),
    ]);

    return res.json({
      pass: {
        role: pass.role,
        label: pass.label,
        expiresAt: pass.expiresAt,
      },
      wedding,
      batches,
      rooms,
    });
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
    const out = await issuePresignedUploadUrl({
      agencyId: String(pass.agencyId),
      weddingId: String(pass.weddingId),
      category: 'bts_media',
      fileName: req.body.fileName || 'bts-reel.mp4',
      mimeType: req.body.mimeType || 'video/mp4',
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
    const post = await getMediaPostModel().create({
      agencyId: pass.agencyId,
      weddingId: pass.weddingId,
      ceremonyId: req.body.ceremonyId || null,
      authorType: 'content_creator',
      authorName: pass.label,
      mediaType: req.body.mediaType || 'reel',
      storageKey: req.body.storageKey,
      thumbnailKey: req.body.thumbnailKey,
      mimeType: req.body.mimeType || 'video/mp4',
      caption: req.body.caption,
      moderationStatus: 'published', // Official BTS uploads auto-publish
    });
    return res.status(201).json({ post });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

export default router;
