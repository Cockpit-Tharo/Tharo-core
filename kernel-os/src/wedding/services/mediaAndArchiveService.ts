import { PassThrough } from 'node:stream';
import { Response } from 'express';
import { Types } from 'mongoose';
import { ZipArchive } from 'archiver';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getMediaPostModel from '../models/MediaPost';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getWeddingGameModel from '../models/WeddingGame';
import getMessageJobModel from '../models/MessageJob';
import getActivityLogModel from '../models/ActivityLog';
import getTravelBatchModel from '../models/TravelBatch';
import getPendingMediaUploadModel, { PendingUploadCategory } from '../models/PendingMediaUpload';
import { Readable } from 'node:stream';
import { PDFDocument } from 'pdf-lib';
import { decryptSecret } from '../../core/security/secretCrypto';
import { getStorageAdapter } from '../adapters';
import {
  assertValidWeddingStorageKey,
  buildWatermarkedIdAsset,
  WEDDING_MAX_DOC_UPLOAD_BYTES,
  WEDDING_MAX_MEDIA_UPLOAD_BYTES,
} from '../adapters/storage/PrivateR2WeddingAdapter';

function appendStreamSequentially(
  archive: ZipArchive,
  stream: NodeJS.ReadableStream,
  name: string
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = (err?: any) => {
      if (settled) return;
      settled = true;
      stream.removeListener('end', onEnd);
      stream.removeListener('close', onClose);
      stream.removeListener('error', onError);
      archive.removeListener('error', onArchiveError);
      if (err) reject(err);
      else resolve();
    };
    const onEnd = () => done();
    const onClose = () => done();
    const onError = (err: Error) => done(err);
    const onArchiveError = (err: Error) => done(err);

    stream.once('end', onEnd);
    stream.once('close', onClose);
    stream.once('error', onError);
    archive.once('error', onArchiveError);
    archive.append(stream as any, { name });
  });
}
import { acquireLock } from '../../core/resilience/redisClient';
import { generateUrlToken } from '../utils/cryptoUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { buildGuestPortalUrl, resolveHouseholdWhatsAppRecipients } from './messagingOrchestrator';
import { resolveWeddingToneCopy } from './toneResolverService';
import { generateSafeOperationalExport } from './householdImportExportService';
import {
  HospitalityRowScope,
  IHospitalitySheetConfig,
  resolveEffectiveHospitalityConfig,
} from '../utils/hospitalityConfig';
import {
  HAMPER_STATUS_LABELS,
  normalizeHamperStatus,
} from '../utils/weddingStatusCanonical';

const ALLOWED_MEDIA_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
]);

export const PENDING_MEDIA_UPLOAD_TTL_MS = 24 * 60 * 60 * 1000;

export function sanitizeWeddingUploadFileName(rawFileName: string, fallback = 'file'): string {
  const cleaned = String(rawFileName || '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^[._-]+|[._-]+$/g, '')
    .slice(0, 120);
  return cleaned || fallback;
}

/**
 * Atomically verifies and claims pending guest upload keys strictly scoped to
 * `(agencyId, weddingId, householdId, category)` within the 24h upload TTL.
 * Prevents cross-household read/attach IDOR and key replay attacks inside the same wedding.
 */
export async function claimPendingGuestUploadKeys(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  keys: Array<{ storageKey: string; expectedCategories: PendingUploadCategory[] }>;
}): Promise<void> {
  const merged = new Map<string, Set<PendingUploadCategory>>();
  for (const item of input.keys) {
    const cleanKey = String(item?.storageKey || '').trim();
    if (!cleanKey) continue;
    const existing = merged.get(cleanKey);
    if (!existing) {
      merged.set(cleanKey, new Set(item.expectedCategories));
    } else {
      const next = new Set<PendingUploadCategory>();
      for (const cat of item.expectedCategories) {
        if (existing.has(cat)) next.add(cat);
      }
      merged.set(cleanKey, next);
    }
  }
  if (merged.size === 0) return;

  const agencyObjId = new Types.ObjectId(input.agencyId);
  const weddingObjId = new Types.ObjectId(input.weddingId);
  const householdObjId = new Types.ObjectId(input.householdId);
  const cutoff = new Date(Date.now() - PENDING_MEDIA_UPLOAD_TTL_MS);
  const PendingMediaUpload = getPendingMediaUploadModel();
  const claimedKeys: string[] = [];

  for (const [storageKey, catSet] of merged.entries()) {
    const allowedCategories = Array.from(catSet);
    const claimed =
      allowedCategories.length > 0
        ? await PendingMediaUpload.findOneAndUpdate(
            {
              storageKey,
              agencyId: agencyObjId,
              weddingId: weddingObjId,
              householdId: householdObjId,
              category: { $in: allowedCategories },
              status: 'pending',
              createdAt: { $gte: cutoff },
            },
            {
              $set: { status: 'attached', attachedAt: new Date() },
            },
            { new: true }
          )
        : null;

    if (!claimed) {
      if (claimedKeys.length > 0) {
        await PendingMediaUpload.updateMany(
          { storageKey: { $in: claimedKeys } },
          { $set: { status: 'pending' }, $unset: { attachedAt: 1 } }
        ).catch(() => null);
      }
      const err: any = new Error('Forbidden: uploaded file does not belong to this household or has expired/already been used.');
      err.status = 403;
      err.code = 'MEDIA_UPLOAD_OWNERSHIP_MISMATCH';
      throw err;
    }
    claimedKeys.push(storageKey);
  }
}

/**
 * Generates short-lived presigned PUT upload URLs to private Cloudflare R2 vault.
 * Supports IDs, travel tickets, official BTS reels, Guest Cam photos/videos, and custom invites.
 */
export const INVITE_HERO_VIDEO_MAX_BYTES = 20 * 1024 * 1024; // 20 MB
export const INVITE_HERO_POSTER_MAX_BYTES = 1 * 1024 * 1024; // 1 MB
export const INVITE_HERO_SLIDE_MAX_BYTES = 2 * 1024 * 1024; // 2 MB
export const INVITE_HERO_SIGNED_GET_TTL_SECONDS = 1800; // 30 minutes

export async function issuePresignedUploadUrl(input: {
  agencyId: string;
  weddingId?: string;
  category:
    | 'id_doc'
    | 'travel_ticket'
    | 'bts_media'
    | 'guest_cam'
    | 'custom_invite'
    | 'agency_logo'
    | 'story'
    | 'invite_hero_video'
    | 'invite_hero_poster'
    | 'invite_hero_slide';
  fileName: string;
  mimeType: string;
  householdId?: string;
  fileSizeBytes?: number;
}) {
  const normalizedMime = String(input.mimeType || '').trim().toLowerCase();
  const isMediaCategory = input.category === 'guest_cam' || input.category === 'bts_media';
  const isHeroVideo = input.category === 'invite_hero_video';
  const isHeroPoster = input.category === 'invite_hero_poster';
  const isHeroSlide = input.category === 'invite_hero_slide';

  if (isHeroVideo) {
    if (normalizedMime !== 'video/mp4') {
      const err: any = new Error('Invite hero video must be an MP4 file (video/mp4).');
      err.status = 400;
      err.code = 'INVALID_HERO_VIDEO_MIME';
      throw err;
    }
  } else if (isHeroPoster || isHeroSlide) {
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(normalizedMime)) {
      const err: any = new Error(
        `Invite hero ${isHeroPoster ? 'poster' : 'slide'} must be WebP, JPEG, or PNG.`
      );
      err.status = 400;
      err.code = 'INVALID_HERO_IMAGE_MIME';
      throw err;
    }
  } else if (isMediaCategory) {
    const allowed =
      normalizedMime.startsWith('image/') ||
      ALLOWED_MEDIA_MIME_TYPES.has(normalizedMime);
    if (!allowed) {
      const err: any = new Error(
        'Only photos (JPG, PNG, WEBP, HEIC) and short videos (MP4, MOV, WEBM) are allowed.'
      );
      err.status = 400;
      throw err;
    }
  } else {
    const allowedAudioMimes = [
      'audio/mpeg',
      'audio/mp3',
      'audio/mp4',
      'audio/wav',
      'audio/aac',
      'audio/x-m4a',
    ];
    const allowed =
      normalizedMime.startsWith('image/') ||
      normalizedMime === 'application/pdf' ||
      (input.category === 'custom_invite' && allowedAudioMimes.includes(normalizedMime));
    if (!allowed) {
      const err: any = new Error(
        input.category === 'custom_invite'
          ? 'Only image files, PDF documents, or ambient audio files (MP3, WAV, M4A) are supported.'
          : 'Only image files or PDF documents are supported.'
      );
      err.status = 400;
      throw err;
    }
  }

  const maxBytesCeiling = isHeroVideo
    ? INVITE_HERO_VIDEO_MAX_BYTES
    : isHeroPoster
    ? INVITE_HERO_POSTER_MAX_BYTES
    : isHeroSlide
    ? INVITE_HERO_SLIDE_MAX_BYTES
    : isMediaCategory
    ? WEDDING_MAX_MEDIA_UPLOAD_BYTES
    : WEDDING_MAX_DOC_UPLOAD_BYTES;
  let declaredBytes: number | undefined;
  if (input.fileSizeBytes !== undefined && input.fileSizeBytes !== null) {
    const parsedBytes = Number(input.fileSizeBytes);
    if (!Number.isFinite(parsedBytes) || parsedBytes <= 0) {
      const err: any = new Error('fileSizeBytes must be a positive number.');
      err.status = 400;
      throw err;
    }
    if (parsedBytes > maxBytesCeiling) {
      const err: any = new Error(
        `File exceeds the ${Math.round(maxBytesCeiling / (1024 * 1024))} MB upload limit.`
      );
      err.status = 413;
      err.code = 'FILE_TOO_LARGE';
      throw err;
    }
    declaredBytes = Math.round(parsedBytes);
  }

  const safeName = sanitizeWeddingUploadFileName(input.fileName, 'file');
  const scopePrefix = input.category === 'id_doc' || input.category === 'travel_ticket'
    ? 'private-sensitive'
    : 'wedding-media';
  const weddingScopeSegment =
    input.weddingId && String(input.weddingId).trim()
      ? String(input.weddingId).trim()
      : 'agency-branding';
  const extFromMime =
    normalizedMime === 'video/mp4'
      ? '.mp4'
      : normalizedMime === 'image/webp'
      ? '.webp'
      : normalizedMime === 'image/png'
      ? '.png'
      : '.jpg';
  const storageKey = isHeroVideo
    ? `wedding/${input.agencyId}/${weddingScopeSegment}/invite-hero/video/${generateUrlToken(12)}.mp4`
    : isHeroPoster
    ? `wedding/${input.agencyId}/${weddingScopeSegment}/invite-hero/posters/${generateUrlToken(12)}${extFromMime}`
    : isHeroSlide
    ? `wedding/${input.agencyId}/${weddingScopeSegment}/invite-hero/slides/${generateUrlToken(12)}${extFromMime}`
    : input.category === 'story'
    ? `wedding/${input.agencyId}/${weddingScopeSegment}/story/${Date.now()}-${generateUrlToken(4)}-${safeName}`
    : `wedding/${input.agencyId}/${weddingScopeSegment}/${scopePrefix}/${input.category}/${Date.now()}-${generateUrlToken(4)}-${safeName}`;

  const uploadUrl = await getStorageAdapter().createPresignedUploadUrl(
    storageKey,
    normalizedMime || input.mimeType,
    180,
    declaredBytes,
    maxBytesCeiling
  );

  await getPendingMediaUploadModel().create({
    agencyId: input.agencyId,
    ...(input.weddingId && Types.ObjectId.isValid(String(input.weddingId))
      ? { weddingId: input.weddingId }
      : {}),
    householdId: input.householdId,
    storageKey,
    category: input.category,
    mimeType: normalizedMime || input.mimeType,
    fileSizeBytes: declaredBytes,
    maxBytesCeiling,
    status: 'pending',
  });

  return { storageKey, uploadUrl, expiresInSeconds: 180, maxBytesCeiling };
}

export async function markPendingUploadsAttached(
  storageKeys: Array<string | undefined | null>
): Promise<number> {
  const cleanKeys = Array.from(
    new Set(
      storageKeys
        .map((k) => String(k || '').trim())
        .filter((k) => k.length > 0)
    )
  );
  if (cleanKeys.length === 0) return 0;

  const res = await getPendingMediaUploadModel().updateMany(
    { storageKey: { $in: cleanKeys }, status: 'pending' },
    { $set: { status: 'attached', attachedAt: new Date() } }
  );
  return res.modifiedCount || 0;
}

/**
 * Queries BTS Feed & Memories Gallery strictly respecting Ceremony Privacy, Story Expiry & Post-Wedding open toggle.
 */
export async function getPaginatedGuestMediaFeed(input: {
  weddingId: string;
  householdInvitedCeremonyIds: string[];
  postWeddingGalleryOpenToAll: boolean;
  weddingStatus: string;
  viewerHouseholdKey?: string;
  page?: number;
  limit?: number;
}) {
  const MediaPost = getMediaPostModel();
  const now = new Date();
  const safeLimit = Math.min(100, Math.max(1, Number(input.limit) || 30));
  const safePage = Math.max(1, Number(input.page) || 1);
  const skip = (safePage - 1) * safeLimit;

  const andFilters: any[] = [
    { weddingId: input.weddingId, moderationStatus: 'published' },
    {
      $or: [
        { expiresAt: null },
        { expiresAt: { $exists: false } },
        { expiresAt: { $gt: now } },
      ],
    },
  ];

  const allowAllCeremonies =
    (input.weddingStatus === 'post_wedding' || input.weddingStatus === 'archived') &&
    input.postWeddingGalleryOpenToAll;

  if (!allowAllCeremonies) {
    andFilters.push({
      $or: [
        { ceremonyId: null },
        { ceremonyId: { $exists: false } },
        {
          ceremonyId: {
            $in: input.householdInvitedCeremonyIds.map((id) => new Types.ObjectId(id)),
          },
        },
      ],
    });
  }

  const query = { $and: andFilters };
  const [total, posts] = await Promise.all([
    MediaPost.countDocuments(query),
    MediaPost.find(query).sort({ createdAt: -1 }).skip(skip).limit(safeLimit).lean(),
  ]);

  const storage = getStorageAdapter();
  const items = await Promise.all(
    posts.map(async (p: any) => {
      const { reactedByKeys, ...safePost } = p;
      return {
        ...safePost,
        signedUrl: await storage.createPresignedDownloadUrl(p.storageKey, 300),
        thumbnailSignedUrl: p.thumbnailKey
          ? await storage.createPresignedDownloadUrl(p.thumbnailKey, 300)
          : undefined,
        mediaSignedUrls:
          Array.isArray(p.mediaKeys) && p.mediaKeys.length > 0
            ? await Promise.all(p.mediaKeys.map((k: string) => storage.createPresignedDownloadUrl(k, 300)))
            : undefined,
        viewerHasLiked: input.viewerHouseholdKey
          ? Array.isArray(reactedByKeys) && reactedByKeys.includes(`${input.viewerHouseholdKey}:heart`)
          : false,
      };
    })
  );

  return {
    items,
    total,
    page: safePage,
    limit: safeLimit,
    hasMore: skip + items.length < total,
  };
}

export async function getGuestMediaFeed(input: {
  weddingId: string;
  householdInvitedCeremonyIds: string[];
  postWeddingGalleryOpenToAll: boolean;
  weddingStatus: string;
  viewerHouseholdKey?: string;
  limit?: number;
}) {
  const result = await getPaginatedGuestMediaFeed({
    ...input,
    page: 1,
    limit: input.limit || 40,
  });
  return result.items;
}

/**
 * Streaming ZIP builder for Post-Wedding Ceremony Albums (~40 MB RAM footprint).
 * Builds ONCE per ceremony and caches in Cloudflare R2 so repeated guest downloads pay $0 server compute & $0 egress.
 */
const STALE_ARCHIVE_BUILD_MS = 10 * 60 * 1000;
const activeCeremonyZipJobs = new Map<string, Promise<void>>();
const activeMasterZipJobs = new Map<string, Promise<void>>();

function guessMediaExt(key: string, mimeType?: string): string {
  const extMatch = String(key || '').match(/\.([a-zA-Z0-9]{2,5})$/);
  if (extMatch) return extMatch[1].toLowerCase();
  const mime = String(mimeType || '').toLowerCase();
  if (mime.includes('mp4')) return 'mp4';
  if (mime.includes('quicktime') || mime.includes('mov')) return 'mov';
  if (mime.includes('webm')) return 'webm';
  if (mime.includes('png')) return 'png';
  if (mime.includes('webp')) return 'webp';
  return 'jpg';
}

function isBuildActivelyRunning(startedAt?: Date | string | null, fallbackUpdatedAt?: Date | string | null): boolean {
  const ref = startedAt || fallbackUpdatedAt;
  if (!ref) return false;
  const ageMs = Date.now() - new Date(ref).getTime();
  return ageMs >= 0 && ageMs <= STALE_ARCHIVE_BUILD_MS;
}

export async function buildCeremonyZipArchive(input: {
  agencyId: string;
  weddingId: string;
  ceremonyId: string;
  statusOnly?: boolean;
  forceRebuild?: boolean;
}) {
  const Ceremony = getCeremonyModel();
  const ceremony = await Ceremony.findOne({
    _id: input.ceremonyId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!ceremony) {
    const err: any = new Error('Ceremony not found.');
    err.status = 404;
    throw err;
  }

  const storage = getStorageAdapter();
  const downloadFileName = `${safeFileSegment(ceremony.title)}.zip`;

  if (!input.forceRebuild && ceremony.zipArchive?.status === 'ready' && ceremony.zipArchive.storageKey) {
    const signedDownloadUrl = await storage.createPresignedDownloadUrl(
      ceremony.zipArchive.storageKey,
      120,
      downloadFileName
    );
    return {
      status: 'ready' as const,
      storageKey: ceremony.zipArchive.storageKey,
      fileCount: ceremony.zipArchive.fileCount || 0,
      builtAt: ceremony.zipArchive.builtAt || new Date(),
      signedDownloadUrl,
      cached: true,
    };
  }

  const jobKey = `${input.weddingId}:${input.ceremonyId}`;
  if (
    activeCeremonyZipJobs.has(jobKey) ||
    (ceremony.zipArchive?.status === 'building' && isBuildActivelyRunning(ceremony.zipArchive.startedAt))
  ) {
    return {
      status: 'building' as const,
      startedAt: ceremony.zipArchive?.startedAt || new Date(),
      cached: false,
    };
  }

  if (input.statusOnly) {
    return {
      status: (ceremony.zipArchive?.status || 'idle') as 'idle' | 'building' | 'ready' | 'failed',
      error: ceremony.zipArchive?.error,
      fileCount: ceremony.zipArchive?.fileCount || 0,
      builtAt: ceremony.zipArchive?.builtAt,
      cached: false,
    };
  }

  const startedAt = new Date();
  ceremony.zipArchive = { status: 'building', startedAt, error: undefined };
  await ceremony.save();

  const jobPromise = Promise.resolve()
    .then(async () => {
      const posts = await getMediaPostModel()
        .find({
          weddingId: input.weddingId,
          ceremonyId: input.ceremonyId,
          moderationStatus: 'published',
        })
        .sort({ createdAt: 1 })
        .lean();

      const zipKey = `wedding/${input.agencyId}/${input.weddingId}/archives/ceremony-${input.ceremonyId}.zip`;
      const passThrough = new PassThrough();
      const archive = new ZipArchive({ zlib: { level: 6 } });
      const uploadPromise = storage.uploadStream(zipKey, passThrough, 'application/zip');

      archive.on('error', (err: Error) => {
        passThrough.destroy(err);
      });
      archive.pipe(passThrough);

      let includedFiles = 0;
      for (let i = 0; i < posts.length; i++) {
        const p = posts[i];
        const postKeys = Array.from(
          new Set(
            [p.storageKey, ...(Array.isArray(p.mediaKeys) ? p.mediaKeys : [])]
              .map((k) => String(k || '').trim())
              .filter(Boolean)
          )
        );
        for (let kIdx = 0; kIdx < postKeys.length; kIdx++) {
          const itemKey = postKeys[kIdx];
          try {
            assertValidWeddingStorageKey(itemKey, {
              agencyId: input.agencyId,
              weddingId: input.weddingId,
            });
          } catch {
            continue;
          }
          const objStream = await storage.getObjectStream(itemKey);
          if (objStream) {
            const ext = guessMediaExt(itemKey, kIdx === 0 ? p.mimeType : undefined);
            const itemSuffix = postKeys.length > 1 ? `-${String(kIdx + 1).padStart(2, '0')}` : '';
            await appendStreamSequentially(
              archive,
              objStream,
              `${String(i + 1).padStart(3, '0')}${itemSuffix}-${safeFileSegment(p.authorName)}.${ext}`
            );
            includedFiles += 1;
          }
        }
      }

      archive.append(
        `Wedding Ceremony Archive: ${ceremony.title}\nGenerated: ${new Date().toISOString()}\nFiles: ${includedFiles}\n`,
        { name: 'README.txt' }
      );

      await archive.finalize();
      await uploadPromise;

      await Ceremony.updateOne(
        { _id: ceremony._id },
        {
          $set: {
            zipArchive: {
              status: 'ready',
              storageKey: zipKey,
              fileCount: includedFiles,
              startedAt,
              builtAt: new Date(),
              error: undefined,
            },
          },
        }
      );
    })
    .catch(async (err: any) => {
      await Ceremony.updateOne(
        { _id: ceremony._id },
        {
          $set: {
            'zipArchive.status': 'failed',
            'zipArchive.error': err?.message || 'Failed to build ceremony archive.',
          },
        }
      ).catch(() => {});
    })
    .finally(() => {
      activeCeremonyZipJobs.delete(jobKey);
    });

  activeCeremonyZipJobs.set(jobKey, jobPromise);

  return {
    status: 'building' as const,
    startedAt,
    cached: false,
  };
}

/**
 * Starts, monitors, or downloads the async Master Wedding Keepsake ZIP across all published
 * photos/videos & ceremonies (`POST /archive/build` + `GET /weddings/:weddingId/archive/download`).
 * Requires explicit Planner privacy consent before initiating a build.
 */
export async function buildOrGetMasterKeepsakeArchive(input: {
  agencyId: string;
  weddingId: string;
  forceRebuild?: boolean;
  statusOnly?: boolean;
  consentAccepted?: boolean;
  actorUserId?: string;
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const storage = getStorageAdapter();
  const fileName = `${safeFileSegment(wedding.subdomainSlug)}-keepsake-archive.zip`;

  if (
    !input.forceRebuild &&
    wedding.masterArchive?.status === 'ready' &&
    wedding.masterArchive.storageKey
  ) {
    const signedDownloadUrl = await storage.createPresignedDownloadUrl(
      wedding.masterArchive.storageKey,
      180,
      fileName
    );
    return {
      status: 'ready' as const,
      storageKey: wedding.masterArchive.storageKey,
      fileCount: wedding.masterArchive.fileCount || 0,
      builtAt: wedding.masterArchive.builtAt || new Date(),
      consentAcceptedAt: wedding.masterArchive.consentAcceptedAt,
      consentedByUserId: wedding.masterArchive.consentedByUserId,
      signedDownloadUrl,
      cached: true,
    };
  }

  const jobKey = `${input.agencyId}:${input.weddingId}`;
  if (
    activeMasterZipJobs.has(jobKey) ||
    (wedding.masterArchive?.status === 'building' && isBuildActivelyRunning(wedding.masterArchive.startedAt))
  ) {
    return {
      status: 'building' as const,
      startedAt: wedding.masterArchive?.startedAt || new Date(),
      consentAcceptedAt: wedding.masterArchive?.consentAcceptedAt,
      consentedByUserId: wedding.masterArchive?.consentedByUserId,
      cached: false,
    };
  }

  if (input.statusOnly) {
    return {
      status: (wedding.masterArchive?.status || 'idle') as 'idle' | 'building' | 'ready' | 'failed',
      error: wedding.masterArchive?.error,
      fileCount: wedding.masterArchive?.fileCount || 0,
      builtAt: wedding.masterArchive?.builtAt,
      consentAcceptedAt: wedding.masterArchive?.consentAcceptedAt,
      consentedByUserId: wedding.masterArchive?.consentedByUserId,
      cached: false,
    };
  }

  const hasPriorConsent = Boolean(wedding.masterArchive?.consentAcceptedAt);
  const consentedNow = input.consentAccepted === true;
  if (!consentedNow && !hasPriorConsent) {
    const err: any = new Error(
      'Planner privacy consent is required before generating the Master Keepsake Archive ZIP.'
    );
    err.status = 400;
    err.code = 'ARCHIVE_CONSENT_REQUIRED';
    throw err;
  }

  const startedAt = new Date();
  const consentAcceptedAt = consentedNow
    ? new Date()
    : wedding.masterArchive?.consentAcceptedAt || new Date();
  const consentedByUserId =
    input.actorUserId && Types.ObjectId.isValid(input.actorUserId)
      ? new Types.ObjectId(input.actorUserId)
      : wedding.masterArchive?.consentedByUserId || undefined;

  wedding.masterArchive = {
    ...(wedding.masterArchive || {}),
    status: 'building',
    startedAt,
    consentAcceptedAt,
    consentedByUserId,
    error: undefined,
  };
  await wedding.save();

  const jobPromise = Promise.resolve()
    .then(async () => {
      const [ceremonies, posts] = await Promise.all([
        getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean(),
        getMediaPostModel()
          .find({ weddingId: wedding._id, moderationStatus: 'published' })
          .sort({ createdAt: 1 })
          .lean(),
      ]);

      const ceremonyNameById = new Map(
        ceremonies.map((c) => [String(c._id), safeFileSegment(c.title)])
      );

      const zipKey = `wedding/${input.agencyId}/${input.weddingId}/archives/master-keepsake.zip`;
      const passThrough = new PassThrough();
      const archive = new ZipArchive({ zlib: { level: 6 } });
      const uploadPromise = storage.uploadStream(zipKey, passThrough, 'application/zip');

      archive.on('error', (err: Error) => {
        passThrough.destroy(err);
      });
      archive.pipe(passThrough);

      let includedFiles = 0;
      for (let i = 0; i < posts.length; i++) {
        const p = posts[i];
        const postKeys = Array.from(
          new Set(
            [p.storageKey, ...(Array.isArray(p.mediaKeys) ? p.mediaKeys : [])]
              .map((k) => String(k || '').trim())
              .filter(Boolean)
          )
        );
        const folder = p.ceremonyId
          ? ceremonyNameById.get(String(p.ceremonyId)) || 'Ceremony'
          : 'Highlights';

        for (let kIdx = 0; kIdx < postKeys.length; kIdx++) {
          const itemKey = postKeys[kIdx];
          try {
            assertValidWeddingStorageKey(itemKey, {
              agencyId: input.agencyId,
              weddingId: input.weddingId,
            });
          } catch {
            continue;
          }
          const objStream = await storage.getObjectStream(itemKey);
          if (objStream) {
            const ext = guessMediaExt(itemKey, kIdx === 0 ? p.mimeType : undefined);
            const itemSuffix = postKeys.length > 1 ? `-${String(kIdx + 1).padStart(2, '0')}` : '';
            await appendStreamSequentially(
              archive,
              objStream,
              `${folder}/${String(i + 1).padStart(3, '0')}${itemSuffix}-${safeFileSegment(p.authorName)}.${ext}`
            );
            includedFiles += 1;
          }
        }
      }

      archive.append(
        [
          `Master Keepsake Archive — ${wedding.title}`,
          `Couple: ${wedding.coupleNames.partner1} & ${wedding.coupleNames.partner2}`,
          `City: ${wedding.venueCity}`,
          `Generated: ${new Date().toISOString()}`,
          `Included Media Files: ${includedFiles}`,
        ].join('\n'),
        { name: 'README-KEEPSAKE.txt' }
      );

      await archive.finalize();
      await uploadPromise;

      const builtAt = new Date();
      await Wedding.updateOne(
        { _id: wedding._id },
        {
          $set: {
            masterArchive: {
              status: 'ready',
              storageKey: zipKey,
              fileCount: includedFiles,
              startedAt,
              builtAt,
              consentAcceptedAt,
              consentedByUserId,
              error: undefined,
            },
          },
        }
      );
    })
    .catch(async (err: any) => {
      await Wedding.updateOne(
        { _id: wedding._id },
        {
          $set: {
            'masterArchive.status': 'failed',
            'masterArchive.error': err?.message || 'Failed to build Master Keepsake archive.',
          },
        }
      ).catch(() => {});
    })
    .finally(() => {
      activeMasterZipJobs.delete(jobKey);
    });

  activeMasterZipJobs.set(jobKey, jobPromise);

  return {
    status: 'building' as const,
    startedAt,
    consentAcceptedAt,
    consentedByUserId,
    cached: false,
  };
}

/**
 * Transitions wedding to `post_wedding` Memories mode & optionally broadcasts 1-click utility message.
 */
export async function publishPostWeddingMemories(input: {
  agencyId: string;
  weddingId: string;
  openHighlightsToAll: boolean;
  sendWhatsAppBroadcast: boolean;
  actorUserId: string;
  actorName: string;
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

  wedding.status = 'post_wedding';
  wedding.postWeddingGalleryOpenToAll = input.openHighlightsToAll;
  await wedding.save();

  let jobsQueued = 0;
  if (input.sendWhatsAppBroadcast) {
    const households = await getHouseholdModel()
      .find({ weddingId: wedding._id, rsvpStatus: { $in: ['confirmed', 'partial'] } })
      .lean();
    const MessageJob = getMessageJobModel();
    const now = new Date();

    for (const hh of households) {
      const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
      const tone = resolveWeddingToneCopy(wedding, hh.preferredLocale || wedding.defaultLocale, {
        salutation: hh.salutation,
        householdName: hh.householdName,
      });
      const recipients = resolveHouseholdWhatsAppRecipients(hh);
      for (const rec of recipients) {
        const memKey = rec.isPrimary
          ? `${String(wedding._id)}:${String(hh._id)}:memories_ready`
          : `${String(wedding._id)}:${String(hh._id)}:memories_ready:${rec.phoneE164}`;
        try {
          await MessageJob.create({
            agencyId: input.agencyId,
            weddingId: wedding._id,
            householdId: hh._id,
            ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
            recipientPhoneE164: rec.phoneE164,
            recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
            idempotencyKey: memKey,
            triggerType: 'auto',
            autoStage: 'memories_ready',
            templateCategory: 'utility_template',
            templateName: 'tharo_wedding_memories_ready_v1',
            resolvedBody: `${tone.greeting} ${tone.thankYou} View & download memories: ${portalLink}`,
            templateVariables: [tone.greeting, tone.thankYou, portalLink],
            portalLink,
            scheduledFor: now,
            priority: 3,
            status: 'queued',
            isDemoSimulated: wedding.isDemo,
          });
          jobsQueued += 1;
        } catch (err: any) {
          if (err?.code !== 11000) throw err;
        }
      }
    }
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'wedding.post_wedding_published',
    audience: 'all',
    data: { openHighlightsToAll: input.openHighlightsToAll, jobsQueued },
    activity: {
      actorRole: 'planner',
      actorId: input.actorUserId,
      actorName: input.actorName,
      summary: 'Switched portal to Post-Wedding Memories mode',
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: true,
    },
  });

  return { wedding, jobsQueued };
}

/**
 * Checks whether interactive games should be locked due to an ongoing solemn ritual (Pheras/Nikah/Anand Karaj).
 */
export async function isSolemnRitualCurrentlyActive(weddingId: string): Promise<boolean> {
  const activeSolemn = await getCeremonyModel().findOne({
    weddingId,
    isSolemnRitual: true,
    state: 'live',
  }).lean();
  return Boolean(activeSolemn);
}

const BINGO_WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export async function submitGameResponse(input: {
  weddingId: string;
  gameId: string;
  householdId: string;
  memberId?: string;
  memberName: string;
  answers: Record<string, any>;
  photoStorageKey?: string;
}) {
  const Game = getWeddingGameModel();
  const game = await Game.findOne({ _id: input.gameId, weddingId: input.weddingId });
  if (!game || !game.isEnabled) {
    const err: any = new Error('Game is unavailable.');
    err.status = 404;
    throw err;
  }

  if (game.isPausedByHost) {
    const err: any = new Error('This game is temporarily paused by the hosts.');
    err.status = 423;
    throw err;
  }

  if (game.lockedDuringSolemnRitual && (await isSolemnRitualCurrentlyActive(input.weddingId))) {
    const err: any = new Error('Games are paused during the ongoing sacred ceremony.');
    err.status = 423;
    throw err;
  }

  let score = 0;
  if (game.type === 'bingo') {
    const tiles = (game.bingoTiles || []).slice(0, 9);
    const marked = new Array<boolean>(9).fill(false);
    const rawList = Array.isArray(input.answers?.markedTileIds) ? input.answers.markedTileIds.map(String) : [];
    tiles.forEach((t: any, idx: number) => {
      const val = input.answers?.[t.tileId] ?? input.answers?.[String(idx)];
      if (val === true || val === 1 || val === '1' || val === 'true' || rawList.includes(t.tileId) || rawList.includes(String(idx))) {
        marked[idx] = true;
      }
    });
    const markedCount = marked.filter(Boolean).length;
    let completedLines = 0;
    for (const [a, b, c] of BINGO_WIN_LINES) {
      if (marked[a] && marked[b] && marked[c]) completedLines += 1;
    }
    score = markedCount * 10 + completedLines * 25;
  } else if (game.type === 'trivia') {
    for (const q of game.questions || []) {
      if (
        typeof q.correctOptionIndex === 'number' &&
        input.answers[q.questionId] !== undefined &&
        Number(input.answers[q.questionId]) === q.correctOptionIndex
      ) {
        score += 10;
      }
    }
  } else if (game.type === 'ispy') {
    const answeredCount = Object.keys(input.answers || {}).filter((k) => input.answers[k] !== undefined && input.answers[k] !== '').length;
    score = Math.max(10, answeredCount * 10) + (input.photoStorageKey ? 20 : 0);
  } else {
    // 'predictions' | 'this_or_that'
    const answeredCount = Object.keys(input.answers || {}).filter((k) => input.answers[k] !== undefined && input.answers[k] !== '').length;
    score = Math.max(10, answeredCount * 10);
  }

  const hhObjId = new Types.ObjectId(input.householdId);
  const memberObjId =
    input.memberId && Types.ObjectId.isValid(input.memberId)
      ? new Types.ObjectId(input.memberId)
      : undefined;

  const payload = {
    householdId: hhObjId,
    ...(memberObjId ? { memberId: memberObjId } : {}),
    memberName: input.memberName,
    answers: input.answers,
    photoStorageKey: input.photoStorageKey,
    score,
    submittedAt: new Date(),
  };

  const pullMatch = memberObjId
    ? { householdId: hhObjId, memberId: memberObjId }
    : { householdId: hhObjId };

  await Game.updateOne(
    { _id: game._id, weddingId: input.weddingId },
    { $pull: { responses: pullMatch } }
  );

  const updatedGame = await Game.findOneAndUpdate(
    { _id: game._id, weddingId: input.weddingId },
    { $push: { responses: payload } },
    { new: true, projection: { responses: 1 } }
  ).lean();

  return {
    score,
    totalResponses: Array.isArray((updatedGame as any)?.responses)
      ? (updatedGame as any).responses.length
      : (game.responses?.length || 0) + 1,
  };
}

/**
 * Projects interactive games for guest portal safely:
 * - Masks `correctOptionIndex` until the guest household has answered
 * - Includes live `optionCounts` for polls (`predictions` / `this_or_that`)
 * - Returns the household's own response for instant hydration
 */
export function sanitizeGamesForGuest(games: any[], householdId: string) {
  return (games || [])
    .filter((g) => g && g.isEnabled)
    .map((g) => {
      const responses = Array.isArray(g.responses) ? g.responses : [];
      const myResponse = responses.find((r: any) => String(r.householdId) === String(householdId)) || null;
      const optionCountsByQuestion: Record<string, number[]> = {};
      for (const q of g.questions || []) {
        const counts = new Array<number>((q.options || []).length).fill(0);
        for (const r of responses) {
          const picked = r.answers?.[q.questionId];
          if (picked !== undefined && picked !== null && picked !== '') {
            const idx = Number(picked);
            if (!Number.isNaN(idx) && idx >= 0 && idx < counts.length) {
              counts[idx] += 1;
            }
          }
        }
        optionCountsByQuestion[q.questionId] = counts;
      }

      return {
        _id: g._id,
        type: g.type,
        title: g.title,
        isEnabled: g.isEnabled,
        isPausedByHost: Boolean(g.isPausedByHost),
        lockedDuringSolemnRitual: Boolean(g.lockedDuringSolemnRitual),
        bingoTiles: g.bingoTiles || [],
        questions: (g.questions || []).map((q: any) => ({
          questionId: q.questionId,
          prompt: q.prompt,
          options: q.options || [],
          correctOptionIndex: myResponse ? q.correctOptionIndex : undefined,
          optionCounts: optionCountsByQuestion[q.questionId] || [],
        })),
        responseCount: responses.length,
        myResponse: myResponse
          ? {
              answers: myResponse.answers,
              score: myResponse.score,
              submittedAt: myResponse.submittedAt,
            }
          : null,
      };
    });
}

/**
 * Unified Wedding Leaderboard (`Family Name + Side`, zero PII):
 * Combines interactive Game scores + +20 Completed RSVP + +15 Travel Logged + +15 ID Uploaded.
 */
export async function getUnifiedGamesAndActivityLeaderboard(weddingId: string) {
  const [games, households] = await Promise.all([
    getWeddingGameModel().find({ weddingId, isEnabled: true }).select('title type responses').lean(),
    getHouseholdModel()
      .find({ weddingId })
      .select('householdName side rsvpStatus members.travelLegs members.idDocKey members.idVerifiedStatus')
      .lean(),
  ]);

  const gameScoreByHousehold = new Map<string, number>();
  for (const g of games as any[]) {
    // Take highest response per household per game so multiple members don't inflate endlessly
    const hhBest = new Map<string, number>();
    for (const r of g.responses || []) {
      const hid = String(r.householdId);
      const prev = hhBest.get(hid) || 0;
      if ((r.score || 0) >= prev) hhBest.set(hid, r.score || 0);
    }
    for (const [hid, pts] of hhBest.entries()) {
      gameScoreByHousehold.set(hid, (gameScoreByHousehold.get(hid) || 0) + pts);
    }
  }

  const rows = (households as any[]).map((hh) => {
    const hid = String(hh._id);
    const rsvpPoints = hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial' ? 20 : 0;
    const hasTravel = (hh.members || []).some((m: any) => Array.isArray(m.travelLegs) && m.travelLegs.length > 0);
    const travelPoints = hasTravel ? 15 : 0;
    const hasId = (hh.members || []).some((m: any) => Boolean(m.idDocKey));
    const idPoints = hasId ? 15 : 0;
    const gamePoints = gameScoreByHousehold.get(hid) || 0;
    const totalPoints = gamePoints + rsvpPoints + travelPoints + idPoints;
    return {
      householdId: hid,
      familyName: hh.householdName,
      side: hh.side,
      totalPoints,
      gamePoints,
      milestones: {
        rsvpDone: rsvpPoints > 0,
        travelDone: travelPoints > 0,
        idUploaded: idPoints > 0,
      },
    };
  });

  rows.sort((a, b) => b.totalPoints - a.totalPoints || a.familyName.localeCompare(b.familyName));
  return rows.filter((r) => r.totalPoints > 0).slice(0, 20);
}

export interface GuestUpdateItem {
  id: string;
  kind: 'ceremony_alert' | 'room_reveal' | 'pickup_dispatch' | 'host_announcement';
  title: string;
  message: string;
  createdAt: string;
  severity: 'info' | 'important';
}

/**
 * Computed Gate-1-safe In-Portal Guest Updates feed (max 20 items).
 * Zero duplicate Mongo collection bloat: derives from live visible ceremonies, household room,
 * household travel shuttle dispatch, and manual Host/Planner announcements.
 */
export async function buildGuestUpdatesFeed(input: {
  weddingId: string;
  household: any;
  ceremonies: Array<{
    _id: any;
    title: string;
    state?: string;
    isPausedByHost?: boolean;
    delayMinutes?: number;
    delayReason?: string;
    activeNoticeReason?: string;
    activeChangeNote?: string;
    activeVenueOverride?: string;
    usingBackupVenue?: boolean;
    backupVenueName?: string;
    wayfindingNote?: string;
    updatedAt?: Date | string;
  }>;
  room: {
    _id: any;
    hotelName?: string;
    wing?: string;
    floor?: string;
    roomNumber?: string;
    visibility?: string;
    updatedAt?: Date | string;
  } | null;
}): Promise<GuestUpdateItem[]> {
  const items: GuestUpdateItem[] = [];
  const hhNameLower = String(input.household?.householdName || '').toLowerCase();
  const visibleCeremonyIds = new Set((input.ceremonies || []).map((c) => String(c._id)));

  // 1. Ceremony delays, venue shifts & overrides (strictly scoped to Gate-1 visibleCeremonies)
  for (const c of input.ceremonies || []) {
    const venueShift = c.activeVenueOverride || (c.usingBackupVenue ? c.backupVenueName : undefined);
    const reasonText = c.delayReason || c.activeNoticeReason || c.activeChangeNote;
    if ((c.delayMinutes || 0) > 0 || venueShift || c.isPausedByHost) {
      const parts: string[] = [];
      if ((c.delayMinutes || 0) > 0) parts.push(`Delayed by ${c.delayMinutes} min`);
      if (venueShift) parts.push(`Shifted to ${venueShift}`);
      if (reasonText) parts.push(reasonText);
      if (c.isPausedByHost) parts.push('Temporarily paused by hosts');
      items.push({
        id: `cer-${String(c._id)}`,
        kind: 'ceremony_alert',
        title: `${c.title} Update`,
        message: parts.join(' • '),
        createdAt: new Date(c.updatedAt || Date.now()).toISOString(),
        severity: 'important',
      });
    }
  }

  // 2. Household Room Reveal / Check-in (Gate-1 compliant — only when published or checked_in!)
  if (input.room && (input.room.visibility === 'published' || input.room.visibility === 'checked_in')) {
    const loc = [input.room.hotelName, input.room.wing, input.room.floor ? `Floor ${input.room.floor}` : null]
      .filter(Boolean)
      .join(' · ');
    items.push({
      id: `room-${String(input.room._id)}`,
      kind: 'room_reveal',
      title: input.room.visibility === 'checked_in'
        ? `Checked In — Room #${input.room.roomNumber}`
        : `Room #${input.room.roomNumber} Revealed`,
      message: loc || 'Show your pass at reception to collect keys & welcome hamper.',
      createdAt: new Date(input.room.updatedAt || Date.now()).toISOString(),
      severity: 'important',
    });
  }

  // 3. Household Travel Batch dispatches (filtered strictly to this household's member legs!)
  const batchIds = new Set<string>();
  for (const m of input.household?.members || []) {
    for (const leg of m.travelLegs || []) {
      if (leg.batchId) batchIds.add(String(leg.batchId));
    }
  }
  if (batchIds.size > 0) {
    const batches = await getTravelBatchModel()
      .find({ _id: { $in: Array.from(batchIds) }, weddingId: input.weddingId })
      .select('batchLabel direction status driverName driverPhoneE164 vehiclePlate pickupWindowStart updatedAt')
      .lean();
    for (const b of batches as any[]) {
      if (b.status === 'en_route' || b.status === 'picked_up' || b.status === 'dropped') {
        items.push({
          id: `batch-${String(b._id)}`,
          kind: 'pickup_dispatch',
          title: `${b.direction === 'departure' ? 'Departure' : 'Airport/Arrival'} Transfer: ${b.status.replace('_', ' ')}`,
          message: [
            b.batchLabel,
            b.driverName ? `Driver: ${b.driverName}` : null,
            b.vehiclePlate ? `Cab ${b.vehiclePlate}` : null,
          ]
            .filter(Boolean)
            .join(' • '),
          createdAt: new Date(b.updatedAt || Date.now()).toISOString(),
          severity: b.status === 'en_route' ? 'important' : 'info',
        });
      }
    }
  }

  // 4. Safe curated Planner/Host announcements (Gate-1 enforced: uninvited ceremony logs NEVER leak!)
  const logs = await getActivityLogModel()
    .find({ weddingId: input.weddingId, hostVisible: { $ne: false } })
    .sort({ createdAt: -1 })
    .limit(25)
    .lean();
  const safeAnnouncePattern = /(announce|schedule|welcome|shuttle|dress|weather|reminder|ceremony|live|delayed)/i;
  for (const log of logs as any[]) {
    const sum = String(log.summary || '');
    const isInvitedCeremonyLog =
      log.entityType === 'ceremony' &&
      log.entityId &&
      visibleCeremonyIds.has(String(log.entityId));
    if (
      (log.entityType === 'wedding' || isInvitedCeremonyLog) &&
      safeAnnouncePattern.test(sum) &&
      !/\broom(s)?\b/i.test(sum) &&
      !/\bid\b/i.test(sum)
    ) {
      items.push({
        id: `log-${String(log._id)}`,
        kind: 'host_announcement',
        title: `${log.actorName || 'Concierge'} Note`,
        message: sum,
        createdAt: new Date(log.createdAt || Date.now()).toISOString(),
        severity: 'info',
      });
    } else if (
      log.entityType !== 'ceremony' &&
      hhNameLower &&
      sum.toLowerCase().includes(hhNameLower)
    ) {
      items.push({
        id: `log-${String(log._id)}`,
        kind: 'host_announcement',
        title: 'Personal Concierge Note',
        message: sum,
        createdAt: new Date(log.createdAt || Date.now()).toISOString(),
        severity: 'info',
      });
    }
  }

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return items.slice(0, 20);
}

/**
 * Computes pre-deletion reminder and purge timestamps for split retention timers:
 * - Sensitive IDs & travel tickets default to 10 days (`idRetentionDays`)
 * - Wedding gallery & ceremony ZIPs default to 45 days (`galleryRetentionDays`)
 */
export function computeRetentionSchedule(
  endDate: Date,
  idRetentionDays = 10,
  galleryRetentionDays = 45
) {
  const safeIdDays = Math.max(1, Math.min(365, Math.floor(idRetentionDays)));
  const safeGalleryDays = Math.max(1, Math.min(365, Math.floor(galleryRetentionDays)));
  const endMs = new Date(endDate).getTime();
  const dayMs = 24 * 60 * 60 * 1000;

  const idReminderBefore = safeIdDays >= 5 ? 3 : safeIdDays >= 2 ? 1 : 0;
  const galleryReminderBefore = safeGalleryDays >= 10 ? 7 : safeGalleryDays >= 5 ? 3 : safeGalleryDays >= 2 ? 1 : 0;

  return {
    idRetentionDays: safeIdDays,
    galleryRetentionDays: safeGalleryDays,
    idReminderScheduledFor: new Date(endMs + Math.max(0, safeIdDays - idReminderBefore) * dayMs),
    idPurgeScheduledFor: new Date(endMs + safeIdDays * dayMs),
    galleryReminderScheduledFor: new Date(endMs + Math.max(0, safeGalleryDays - galleryReminderBefore) * dayMs),
    galleryPurgeScheduledFor: new Date(endMs + safeGalleryDays * dayMs),
  };
}

/**
 * Lets the Wedding Planner manually adjust `idRetentionDays` and/or `galleryRetentionDays`
 * per wedding, immediately recalculating automatic reminder & expiry dates.
 */
export async function updateWeddingRetentionPolicy(input: {
  agencyId: string;
  weddingId: string;
  idRetentionDays?: number;
  galleryRetentionDays?: number;
  officialAlbumUrl?: string;
  officialAlbumLabel?: string;
  actorUserId: string;
  actorName: string;
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

  if (input.officialAlbumUrl !== undefined) {
    const trimmed = String(input.officialAlbumUrl || '').trim();
    if (!trimmed) {
      wedding.officialAlbumUrl = undefined;
    } else {
      if (!/^https:\/\//i.test(trimmed)) {
        const err: any = new Error('Official Photographer Album URL must start with https://');
        err.status = 400;
        throw err;
      }
      wedding.officialAlbumUrl = trimmed;
    }
  }
  if (input.officialAlbumLabel !== undefined) {
    wedding.officialAlbumLabel = String(input.officialAlbumLabel || '').trim() || undefined;
  }

  const schedule = computeRetentionSchedule(
    wedding.endDate,
    input.idRetentionDays ?? wedding.idRetentionDays ?? 10,
    input.galleryRetentionDays ?? wedding.galleryRetentionDays ?? 45
  );
  wedding.idRetentionDays = schedule.idRetentionDays;
  wedding.galleryRetentionDays = schedule.galleryRetentionDays;
  wedding.retentionState.idReminderScheduledFor = schedule.idReminderScheduledFor;
  wedding.retentionState.idPurgeScheduledFor = schedule.idPurgeScheduledFor;
  wedding.retentionState.galleryReminderScheduledFor = schedule.galleryReminderScheduledFor;
  wedding.retentionState.galleryPurgeScheduledFor = schedule.galleryPurgeScheduledFor;
  await wedding.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'wedding.retention_updated',
    audience: 'host',
    data: {
      idRetentionDays: wedding.idRetentionDays,
      galleryRetentionDays: wedding.galleryRetentionDays,
      idReminderScheduledFor: schedule.idReminderScheduledFor,
      idPurgeScheduledFor: schedule.idPurgeScheduledFor,
      galleryReminderScheduledFor: schedule.galleryReminderScheduledFor,
      galleryPurgeScheduledFor: schedule.galleryPurgeScheduledFor,
    },
    activity: {
      actorRole: 'planner',
      actorId: input.actorUserId,
      actorName: input.actorName,
      summary: `Updated retention timers: IDs ${wedding.idRetentionDays}d, Gallery ${wedding.galleryRetentionDays}d`,
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: true,
    },
  });

  return wedding;
}

/**
 * Split Retention Cron Runner:
 * - Step 1: ID/Ticket pre-deletion reminder + Day-`idRetentionDays` (default 10d) fast purge.
 * - Step 2: Gallery/ZIP pre-deletion reminder + Day-`galleryRetentionDays` (default 45d) purge.
 */
export async function runWeddingRetentionSweep(
  now = new Date(),
  opts: { force?: boolean } = {}
) {
  if (!opts.force) {
    const sweepLock = await acquireLock('wed:retention:sweep:lock', 21600);
    if (!sweepLock) {
      return {
        idRemindersSent: 0,
        galleryRemindersSent: 0,
        idPurgedCount: 0,
        galleryPurgedCount: 0,
        abandonedUploadsPurged: 0,
        throttled: true,
      };
    }
  }

  const Wedding = getWeddingModelDef();
  const Household = getHouseholdModel();
  const MediaPost = getMediaPostModel();
  const Ceremony = getCeremonyModel();
  const WeddingGame = getWeddingGameModel();
  const PendingMediaUpload = getPendingMediaUploadModel();
  const storage = getStorageAdapter();

  let idRemindersSent = 0;
  let galleryRemindersSent = 0;
  let idPurgedCount = 0;
  let galleryPurgedCount = 0;
  let abandonedUploadsPurged = 0;

  const weddings = await Wedding.find({
    isDemo: false,
    $or: [
      { 'retentionState.idPurgedAt': null },
      { 'retentionState.mediaPurgedAt': null },
    ],
  }).lean();

  for (const w of weddings) {
    const schedule = computeRetentionSchedule(
      w.endDate,
      w.idRetentionDays || 10,
      w.galleryRetentionDays || 45
    );
    const idReminderAt = w.retentionState?.idReminderScheduledFor || schedule.idReminderScheduledFor;
    const idPurgeAt = w.retentionState?.idPurgeScheduledFor || schedule.idPurgeScheduledFor;
    const galleryReminderAt =
      w.retentionState?.galleryReminderScheduledFor || schedule.galleryReminderScheduledFor;
    const galleryPurgeAt = w.retentionState?.galleryPurgeScheduledFor || schedule.galleryPurgeScheduledFor;

    // 1A. ID/Ticket Pre-Deletion Reminder
    if (
      !w.retentionState?.idPurgedAt &&
      !w.retentionState?.idReminderSentAt &&
      now.getTime() >= new Date(idReminderAt).getTime() &&
      now.getTime() < new Date(idPurgeAt).getTime()
    ) {
      await Wedding.updateOne(
        { _id: w._id },
        {
          $set: {
            'retentionState.idReminderSentAt': now,
            'retentionState.idReminderScheduledFor': idReminderAt,
            'retentionState.idPurgeScheduledFor': idPurgeAt,
          },
        }
      );
      await emitWeddingDomainEvent({
        agencyId: String(w.agencyId),
        weddingId: String(w._id),
        eventName: 'wedding.id_retention_reminder',
        audience: 'planner',
        data: { idRetentionDays: w.idRetentionDays || 10, idPurgeScheduledFor: idPurgeAt },
        activity: {
          actorRole: 'system',
          actorName: 'Retention Guard',
          summary: `Reminder: Sensitive guest IDs & travel tickets purge on ${new Date(idPurgeAt).toISOString().slice(0, 10)}.`,
          entityType: 'wedding',
          entityId: String(w._id),
          hostVisible: false,
        },
      });
      idRemindersSent += 1;
    }

    // 1B. ID/Ticket Purge (leaves Gallery intact! Verifies storage deletion before stamping idPurgedAt)
    if (!w.retentionState?.idPurgedAt && now.getTime() >= new Date(idPurgeAt).getTime()) {
      const households = await Household.find({ weddingId: w._id });
      let purgedIdDocs = 0;
      let purgedTickets = 0;
      let hadDeleteFailure = false;
      for (const hh of households) {
        let changed = false;
        for (const m of hh.members) {
          if (m.idDocKey) {
            try {
              await storage.deleteObject(m.idDocKey);
              m.idDocKey = undefined;
              m.idDocUploadedAt = undefined;
              m.idDocumentType = undefined;
              m.idHolderName = undefined;
              m.idDateOfBirth = undefined;
              m.idNumberEncrypted = undefined;
              m.idMaskedLast4 = undefined;
              m.idMaskedOnServer = undefined;
              m.idOcrConfidence = undefined;
              m.idConsentAcceptedAt = undefined;
              m.idConsentVersion = undefined;
              m.idConsentPurpose = undefined;
              changed = true;
              purgedIdDocs += 1;
            } catch {
              hadDeleteFailure = true;
            }
          }
          for (const leg of m.travelLegs || []) {
            if (leg.ticketStorageKey) {
              try {
                await storage.deleteObject(leg.ticketStorageKey);
                leg.ticketStorageKey = undefined;
                changed = true;
                purgedTickets += 1;
              } catch {
                hadDeleteFailure = true;
              }
            }
          }
        }
        if (Array.isArray(hh.ticketAttachments) && hh.ticketAttachments.length > 0) {
          const remainingAttachments: any[] = [];
          for (const att of hh.ticketAttachments) {
            if (att?.storageKey) {
              try {
                await storage.deleteObject(att.storageKey);
                changed = true;
                purgedTickets += 1;
              } catch {
                hadDeleteFailure = true;
                remainingAttachments.push(att);
              }
            }
          }
          hh.ticketAttachments = remainingAttachments as any;
        }
        if (Array.isArray(hh.ocrReviewQueue) && hh.ocrReviewQueue.length > 0) {
          for (const item of hh.ocrReviewQueue) {
            if (item?.storageKey) {
              try {
                await storage.deleteObject(item.storageKey);
                item.storageKey = undefined;
                changed = true;
                if (item.kind === 'id_doc') purgedIdDocs += 1;
                else purgedTickets += 1;
              } catch {
                hadDeleteFailure = true;
              }
            }
          }
          hh.markModified('ocrReviewQueue');
        }
        if (changed) await hh.save();
      }

      if (!hadDeleteFailure) {
        await Wedding.updateOne(
          { _id: w._id },
          { $set: { 'retentionState.idPurgedAt': now } }
        );
        await emitWeddingDomainEvent({
          agencyId: String(w.agencyId),
          weddingId: String(w._id),
          eventName: 'ID_DOC_PURGED',
          audience: 'planner',
          data: {
            reason: 'retention_sweep',
            purgedIdDocs,
            purgedTickets,
            purgedAt: now.toISOString(),
          },
          activity: {
            actorRole: 'system',
            actorName: 'Retention Guard',
            summary: `DPDP retention sweep permanently purged ${purgedIdDocs} guest ID document(s) and ${purgedTickets} travel ticket(s).`,
            entityType: 'wedding',
            entityId: String(w._id),
            hostVisible: false,
          },
        });
        idPurgedCount += 1;
      }
    }

    // Step 2A/2B (Gallery reminder, MediaPost/Game/ZIP/Couple-Story purge) retired in Event Planner OS Phase 1:
    // Couple Story assets and wedding history remain preserved while silent 10-day Guest ID/ticket purge stays active above.
  }

  // 3. Purge abandoned R2 uploads (>24h unattached)
  const orphanCutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const abandonedUploads = await PendingMediaUpload.find({
    status: 'pending',
    createdAt: { $lte: orphanCutoff },
  })
    .limit(200)
    .lean();

  for (const orphan of abandonedUploads) {
    try {
      await storage.deleteObject(orphan.storageKey);
      await PendingMediaUpload.deleteOne({ _id: orphan._id });
      abandonedUploadsPurged += 1;
    } catch {
      // Retry on a later sweep if storage deletion fails
    }
  }

  return {
    idRemindersSent,
    galleryRemindersSent,
    idPurgedCount,
    galleryPurgedCount,
    abandonedUploadsPurged,
    throttled: false,
  };
}

/**
 * DPDP Rules 2025 1-Tap Guest Right-to-Erasure:
 * Permanently deletes a member's ID file from R2/vault, clears metadata, and records a PII-free `ID_DOC_PURGED` receipt.
 */
export async function purgeMemberIdDocument(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  memberId: string;
  actorRole: 'guest' | 'planner' | 'system';
  actorName: string;
  actorId?: string;
}) {
  const Household = getHouseholdModel();
  const hh = await Household.findOne({ _id: input.householdId, weddingId: input.weddingId });
  if (!hh) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }

  const member = hh.members.find((m) => String(m._id) === input.memberId);
  if (!member) {
    const err: any = new Error('Member not found.');
    err.status = 404;
    throw err;
  }

  const oldKey = member.idDocKey;
  if (oldKey) {
    await getStorageAdapter().deleteObject(oldKey);
  }

  member.idDocKey = undefined;
  member.idDocUploadedAt = undefined;
  member.idDocumentType = undefined;
  member.idHolderName = undefined;
  member.idDateOfBirth = undefined;
  member.idNumberEncrypted = undefined;
  member.idMaskedLast4 = undefined;
  member.idMaskedOnServer = undefined;
  member.idOcrConfidence = undefined;
  member.idConsentAcceptedAt = undefined;
  member.idConsentVersion = undefined;
  member.idConsentPurpose = undefined;
  if (oldKey && Array.isArray(hh.ocrReviewQueue)) {
    for (const item of hh.ocrReviewQueue) {
      if (item?.storageKey === oldKey) {
        item.storageKey = undefined;
        item.status = 'discarded';
      }
    }
    hh.markModified('ocrReviewQueue');
  }
  await hh.save();

  const purgedAt = new Date();
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'ID_DOC_PURGED',
    audience: 'planner',
    data: {
      reason: 'guest_erasure_request',
      householdId: String(hh._id),
      memberId: String(member._id),
      hadFile: Boolean(oldKey),
      purgedAt: purgedAt.toISOString(),
    },
    activity: {
      actorRole: input.actorRole,
      actorId: input.actorId,
      actorName: input.actorRole === 'guest' ? 'Guest (Self-Service)' : input.actorName,
      summary: 'Guest ID document permanently erased from private vault (DPDP erasure receipt)',
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: false,
    },
  });

  return { purged: true, hadFile: Boolean(oldKey), purgedAt };
}

function safeFileSegment(raw: string): string {
  return String(raw || 'item')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'item';
}

/**
 * Planner-only 1-click Hotel Check-In Pack ZIP:
 * Streams Hotel Rooming XLSX + per-room-named masked ID files directly to HTTP response with `HOTEL_PACK_EXPORTED` audit log.
 */
export async function streamPlannerHotelCheckInPackZip(input: {
  agencyId: string;
  weddingId: string;
  actorUserId: string;
  actorName: string;
  res: Response;
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const [rooms, households, roomingXlsx] = await Promise.all([
    getRoomModel().find({ weddingId: wedding._id }).sort({ hotelName: 1, floor: 1, roomNumber: 1 }).lean(),
    getHouseholdModel().find({ weddingId: wedding._id }).lean(),
    generateSafeOperationalExport({
      weddingId: String(wedding._id),
      exportType: 'hotel',
      format: 'xlsx',
    }),
  ]);

  const roomByHouseholdId = new Map<string, string>();
  for (const r of rooms) {
    if (r.assignedHouseholdId && !roomByHouseholdId.has(String(r.assignedHouseholdId))) {
      roomByHouseholdId.set(String(r.assignedHouseholdId), r.roomNumber || 'Room');
    }
  }

  const storage = getStorageAdapter();
  const zipFileName = `hotel-checkin-pack-${safeFileSegment(wedding.subdomainSlug)}.zip`;
  input.res.setHeader('Content-Type', 'application/zip');
  input.res.setHeader('Content-Disposition', `attachment; filename="${zipFileName}"`);
  input.res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');

  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (err: Error) => {
    if (!input.res.headersSent) {
      input.res.status(500).json({ error: err.message });
    } else {
      input.res.destroy(err);
    }
  });
  archive.pipe(input.res);

  archive.append(roomingXlsx.buffer, { name: '00-Hotel-Rooming-List.xlsx' });

  let includedIdCount = 0;
  let missingIdCount = 0;

  for (const hh of households) {
    const roomNum = roomByHouseholdId.get(String(hh._id));
    const roomPrefix = roomNum ? `Room-${safeFileSegment(roomNum)}` : 'Unassigned-Room';
    const hhLabel = safeFileSegment(hh.householdName);

    for (const m of hh.members || []) {
      if (!m.idDocKey) {
        missingIdCount += 1;
        continue;
      }
      try {
        assertValidWeddingStorageKey(m.idDocKey, {
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
        });
      } catch {
        missingIdCount += 1;
        continue;
      }
      const stream = await storage.getObjectStream(m.idDocKey);
      if (!stream) {
        missingIdCount += 1;
        continue;
      }
      const extMatch = m.idDocKey.match(/\.([a-zA-Z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
      const memberLabel = safeFileSegment(m.fullName);
      const entryName = `IDs/${roomPrefix}_${hhLabel}_${memberLabel}.${ext}`;
      await appendStreamSequentially(archive, stream, entryName);
      includedIdCount += 1;
    }
  }

  archive.append(
    [
      `Hotel Front-Desk Check-In Pack — ${wedding.title}`,
      `Generated At: ${new Date().toISOString()}`,
      `Included Masked IDs: ${includedIdCount}`,
      `Guests Without Uploaded ID (Collect at Desk): ${missingIdCount}`,
      '',
      'DPDP COMPLIANCE NOTICE:',
      'These guest identity documents were voluntarily uploaded with masked details solely for statutory hotel check-in.',
      'Do not redistribute on WhatsApp or retain beyond statutory hotel checkout compliance.',
    ].join('\n'),
    { name: 'README-DPDP-NOTICE.txt' }
  );

  await archive.finalize();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'HOTEL_PACK_EXPORTED',
    audience: 'planner',
    data: {
      includedIdCount,
      missingIdCount,
      roomCount: rooms.length,
    },
    activity: {
      actorRole: 'planner',
      actorId: input.actorUserId,
      actorName: input.actorName,
      summary: `Exported Hotel Check-In Pack ZIP (${includedIdCount} masked IDs + rooming XLSX)`,
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: false,
    },
  });
}

// ── Slice 3.1: Signed Zero-OTP Dining Table QR Instant Photo/Video Upload ──

const tableQrRateBuckets = new Map<string, number[]>();
const TABLE_QR_WINDOW_MS = 15 * 60 * 1000;
const TABLE_QR_MAX_UPLOADS_PER_WINDOW = 10;

export function generateTableQrToken(): string {
  return generateUrlToken(16);
}

export async function ensureWeddingTableQrToken(weddingId: string): Promise<string> {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findById(weddingId).select('tableQrToken').lean();
  if (wedding?.tableQrToken && String(wedding.tableQrToken).trim().length >= 16) {
    return String(wedding.tableQrToken).trim();
  }
  const freshToken = generateTableQrToken();
  await Wedding.updateOne({ _id: weddingId }, { $set: { tableQrToken: freshToken } });
  return freshToken;
}

export function assertTableQrRateLimit(weddingId: string, clientFingerprint: string, maxPerWindow = TABLE_QR_MAX_UPLOADS_PER_WINDOW): void {
  const key = `${weddingId}:${clientFingerprint || 'anon'}`;
  const now = Date.now();
  const existing = (tableQrRateBuckets.get(key) || []).filter((ts) => now - ts < TABLE_QR_WINDOW_MS);
  if (existing.length >= maxPerWindow) {
    const err: any = new Error('Too many uploads from this device. Please wait a few minutes before uploading more.');
    err.status = 429;
    err.code = 'TABLE_QR_RATE_LIMITED';
    throw err;
  }
  existing.push(now);
  tableQrRateBuckets.set(key, existing);
  if (tableQrRateBuckets.size > 5000) {
    for (const [k, vals] of tableQrRateBuckets.entries()) {
      const fresh = vals.filter((ts) => now - ts < TABLE_QR_WINDOW_MS);
      if (fresh.length === 0) tableQrRateBuckets.delete(k);
      else tableQrRateBuckets.set(k, fresh);
    }
  }
}

export async function createTableQrUploadUrl(input: {
  wedding: any;
  token: string;
  mimeType: string;
  fileName: string;
  fileSizeBytes?: number;
  clientFingerprint: string;
}) {
  if (input.wedding.tableQrEnabled === false) {
    const err: any = new Error('Table QR uploads are currently paused by the wedding hosts.');
    err.status = 403;
    err.code = 'TABLE_QR_PAUSED';
    throw err;
  }
  const expectedToken = String(input.wedding.tableQrToken || '').trim();
  if (!expectedToken || !input.token || input.token.trim() !== expectedToken) {
    const err: any = new Error('Invalid or expired Table QR link.');
    err.status = 403;
    err.code = 'TABLE_QR_INVALID_TOKEN';
    throw err;
  }

  const mime = String(input.mimeType || '').toLowerCase();
  if (!mime.startsWith('image/') && !mime.startsWith('video/')) {
    const err: any = new Error('Only photos (JPG/PNG/WebP) and short videos (MP4/MOV/WebM) are accepted.');
    err.status = 400;
    throw err;
  }

  if (!Number.isFinite(Number(input.fileSizeBytes)) || Number(input.fileSizeBytes) <= 0) {
    const err: any = new Error('Valid bounded fileSizeBytes is required for Table QR uploads.');
    err.status = 400;
    err.code = 'FILE_SIZE_REQUIRED';
    throw err;
  }

  assertTableQrRateLimit(String(input.wedding._id), input.clientFingerprint);

  return issuePresignedUploadUrl({
    agencyId: String(input.wedding.agencyId),
    weddingId: String(input.wedding._id),
    category: 'guest_cam',
    mimeType: mime,
    fileName: input.fileName || 'table-moment.jpg',
    fileSizeBytes: Number(input.fileSizeBytes),
  });
}

export async function commitTableQrMediaPost(input: {
  wedding: any;
  token: string;
  guestName: string;
  caption?: string;
  ceremonyId?: string;
  storageKey: string;
  mimeType: string;
  fileSizeBytes?: number;
}) {
  if (input.wedding.tableQrEnabled === false) {
    const err: any = new Error('Table QR uploads are currently paused by the wedding hosts.');
    err.status = 403;
    err.code = 'TABLE_QR_PAUSED';
    throw err;
  }
  const expectedToken = String(input.wedding.tableQrToken || '').trim();
  if (!expectedToken || !input.token || input.token.trim() !== expectedToken) {
    const err: any = new Error('Invalid or expired Table QR link.');
    err.status = 403;
    err.code = 'TABLE_QR_INVALID_TOKEN';
    throw err;
  }

  const cleanName = String(input.guestName || '').trim().slice(0, 80);
  if (!cleanName) {
    const err: any = new Error('Please enter your name before sharing a moment.');
    err.status = 400;
    throw err;
  }

  const { assertValidWeddingStorageKey } = await import('../adapters/storage/PrivateR2WeddingAdapter');
  assertValidWeddingStorageKey(input.storageKey, {
    agencyId: String(input.wedding.agencyId),
    weddingId: String(input.wedding._id),
  });
  if (!String(input.storageKey).includes('/wedding-media/guest_cam/')) {
    const err: any = new Error('Invalid Table QR media storage category.');
    err.status = 400;
    throw err;
  }

  const mime = String(input.mimeType || 'image/jpeg').toLowerCase();
  const isVideo = mime.startsWith('video/');

  let validCeremonyId: Types.ObjectId | undefined;
  if (input.ceremonyId && Types.ObjectId.isValid(input.ceremonyId)) {
    const cer = await getCeremonyModel()
      .findOne({ _id: input.ceremonyId, weddingId: input.wedding._id, isPrivate: { $ne: true } })
      .select('_id')
      .lean();
    if (cer) validCeremonyId = cer._id as Types.ObjectId;
  }

  const MediaPost = getMediaPostModel();
  // Locked Slice 3.1 default: Table QR uploads enter `pending_review` so Host/Planner approve before public feed
  const post = await MediaPost.create({
    agencyId: input.wedding.agencyId,
    weddingId: input.wedding._id,
    ceremonyId: validCeremonyId,
    authorType: 'guest',
    authorName: cleanName,
    mediaType: isVideo ? 'reel' : 'photo',
    storageKey: input.storageKey,
    mimeType: mime,
    sizeBytes: Number(input.fileSizeBytes) > 0 ? Number(input.fileSizeBytes) : 1024,
    caption: String(input.caption || '').trim().slice(0, 280) || undefined,
    moderationStatus: 'pending_review',
  });

  await markPendingUploadsAttached([input.storageKey]);

  await emitWeddingDomainEvent({
    agencyId: String(input.wedding.agencyId),
    weddingId: String(input.wedding._id),
    eventName: 'media.moderated',
    audience: 'host',
    data: {
      postId: String(post._id),
      moderationStatus: 'pending_review',
      source: 'table_qr',
      authorName: cleanName,
    },
    activity: {
      actorRole: 'guest',
      actorName: cleanName,
      summary: `${cleanName} uploaded a Table QR ${isVideo ? 'video' : 'photo'} (awaiting review)`,
      entityType: 'media_post',
      entityId: String(post._id),
      hostVisible: true,
    },
  });

  return post;
}

function escapeCsvCellSafe(value: unknown): string {
  const raw = String(value ?? '');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

async function wrapPngBufferAsPdf(pngBuffer: Buffer): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  const img = await pdfDoc.embedPng(pngBuffer);
  const page = pdfDoc.addPage([img.width, img.height]);
  page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  return Buffer.from(await pdfDoc.save());
}

/**
 * 1-Click Hotel-Ready Auto-Renamed ID Pack (`POST /planner/weddings/:weddingId/exports/hotel-id-zip`):
 * - Filterable by `hotelName` and optional `tower`/`wing`.
 * - Sequential 1-at-a-time R2 fetch + watermark ("For check-in at {HotelName} only") + PDF normalization.
 * - Predictable filenames: `Room-{num}_{Household}_{Member}_{IDType}.pdf` (or `Unassigned_...`).
 * - Includes `Hotel_CheckIn_Manifest.csv` with ZERO phone numbers, ZERO WhatsApp notes, ZERO raw ID numbers.
 */
export async function streamHotelReadyIdZip(input: {
  agencyId: string;
  weddingId: string;
  hotelName?: string;
  tower?: string;
  rowScope?: HospitalityRowScope;
  configOverride?: Partial<IHospitalitySheetConfig>;
  actorUserId?: string;
  actorName?: string;
  res: Response;
}): Promise<{ fileCount: number; manifestRowCount: number }> {
  const Wedding = getWeddingModelDef();
  const Room = getRoomModel();
  const Household = getHouseholdModel();
  const storage = getStorageAdapter();

  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId }).lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const filterHotel = String(input.hotelName || '').trim();
  const filterTower = String(input.tower || '').trim();
  const matchedLink =
    filterHotel && filterHotel.toLowerCase() !== 'all'
      ? (wedding.hotelDeskLinks || []).find(
          (l: any) => String(l.hotelName || '').trim().toLowerCase() === filterHotel.toLowerCase()
        )
      : undefined;
  const effectiveConfig = resolveEffectiveHospitalityConfig(
    wedding,
    matchedLink,
    input.configOverride
  );
  const cols = effectiveConfig.columns;
  const rowScope: HospitalityRowScope =
    input.rowScope ||
    (effectiveConfig.defaultRowScope === 'all' ? 'assigned' : effectiveConfig.defaultRowScope);

  const roomQuery: Record<string, any> = {
    weddingId: wedding._id,
    agencyId: wedding.agencyId,
    visibility: { $ne: 'maintenance' },
  };
  if (filterHotel && filterHotel.toLowerCase() !== 'all') {
    roomQuery.hotelName = new RegExp(`^${filterHotel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  }
  if (filterTower) {
    roomQuery.wing = new RegExp(`^${filterTower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  }

  const rooms = await Room.find(roomQuery).sort({ hotelName: 1, wing: 1, floor: 1, roomNumber: 1 }).lean();
  const assignedHhIds = Array.from(
    new Set(rooms.map((r: any) => (r.assignedHouseholdId ? String(r.assignedHouseholdId) : '')).filter(Boolean))
  );

  const hhQuery: Record<string, any> = {
    weddingId: wedding._id,
    agencyId: wedding.agencyId,
    ...(filterHotel && filterHotel.toLowerCase() !== 'all'
      ? { _id: { $in: assignedHhIds.map((id) => new Types.ObjectId(id)) } }
      : {}),
  };
  const households = await Household.find(hhQuery).sort({ householdName: 1 }).lean();
  const hhById = new Map<string, any>();
  for (const hh of households) {
    hhById.set(String(hh._id), hh);
  }

  const venueTz = wedding.venueTimezone || 'Asia/Kolkata';
  const formatDate = (d?: Date | string | null) => {
    if (!d) return '';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: venueTz,
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date(d));
    } catch {
      return '';
    }
  };
  const formatDateTime = (d?: Date | string | null) => {
    if (!d) return '';
    try {
      return new Intl.DateTimeFormat('en-IN', {
        timeZone: venueTz,
        day: '2-digit',
        month: 'short',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date(d));
    } catch {
      return '';
    }
  };

  const hotelLabelForName = filterHotel && filterHotel.toLowerCase() !== 'all' ? filterHotel : 'All-Hotels';
  const zipSlug = safeFileSegment(`${wedding.subdomainSlug || 'wedding'}-${hotelLabelForName}-ID-Pack`);
  input.res.setHeader('Content-Type', 'application/zip');
  input.res.setHeader('Content-Disposition', `attachment; filename="${zipSlug}.zip"`);
  input.res.setHeader('Cache-Control', 'no-store');

  const archive = new ZipArchive({ zlib: { level: 6 } });
  archive.on('error', (err: Error) => {
    if (!input.res.headersSent) {
      input.res.status(500).json({ error: err.message });
    } else {
      input.res.destroy(err);
    }
  });
  archive.pipe(input.res);

  const usedFileNames = new Set<string>();
  const uniqueZipName = (base: string): string => {
    let candidate = `${base}.pdf`;
    let n = 2;
    while (usedFileNames.has(candidate)) {
      candidate = `${base}_${n}.pdf`;
      n += 1;
    }
    usedFileNames.add(candidate);
    return candidate;
  };

  const allowFullIdNumber = wedding.maskSensitiveIds === false;
  const headerColumns: string[] = [];
  if (cols.roomDetails) {
    headerColumns.push('Hotel', 'Room', 'Wing/Floor', 'Room Type', 'Capacity');
  }
  if (cols.guestDetails) {
    headerColumns.push('Household', 'Member Name', 'Age', 'Gender', 'DOB');
  }
  if (cols.stayAndArrival) {
    headerColumns.push(
      'Check-In',
      'Check-Out',
      'Arrival Flight/Train',
      `Arrival Time (${venueTz})`,
      'Early Check-In',
      'Late Checkout'
    );
  }
  if (cols.departureFlight) {
    headerColumns.push('Departure Flight/Train', `Departure Time (${venueTz})`);
  }
  if (cols.accessibility) {
    headerColumns.push('Accessibility / Elder-Friendly');
  }
  if (cols.dietaryAndAllergy) {
    headerColumns.push('Dietary / Allergy');
  }
  if (cols.welcomeHamper) {
    headerColumns.push('Welcome Hamper');
    if (cols.hamperDetails) {
      headerColumns.push('Hamper Tier', 'Hamper Notes');
    }
  }
  if (cols.keyHandover) {
    headerColumns.push('Key Handover');
  }
  if (cols.idProofKyc) {
    headerColumns.push('ID Type', 'ID Number', 'ID Proof Status', 'ID File');
  }

  const manifestRows: string[] = [headerColumns.map(escapeCsvCellSafe).join(',')];

  let fileCount = 0;
  let manifestRowCount = 0;
  const handledHhIds = new Set<string>();

  const matchesRowScope = (hhRooms: any[], hh: any | null): boolean => {
    if (rowScope === 'all') return true;
    if (rowScope === 'assigned') return Boolean(hh);
    if (rowScope === 'early_checkin') {
      return Boolean(hh?.earlyArrivalRequested || hhRooms.some((r) => Boolean(r.earlyArrivalReserved)));
    }
    if (rowScope === 'hampers_pending') {
      if (!hh) return false;
      return hhRooms.some((r) => {
        const eff = normalizeHamperStatus(r.hamperStatus, r.hamperPlaced);
        return eff === 'pending' || eff === 'packed';
      });
    }
    if (rowScope === 'keys_pending') {
      return Boolean(hh) && hhRooms.some((r) => !r.keyHandedOver);
    }
    if (rowScope === 'missing_id') {
      return Boolean(hh) && (hh.members || []).some((m: any) => !m.idDocKey);
    }
    return true;
  };

  const buildManifestRow = (hhRooms: any[], hh: any | null, m: any | null, idFileName: string, idStatus: string, idNumberOut: string) => {
    const primaryRoom = hhRooms[0] || null;
    const roomNumbers = hhRooms.map((r) => r.roomNumber).filter(Boolean).join(', ') || 'Unassigned';
    const wingFloor =
      Array.from(
        new Set(
          hhRooms
            .map((r) => [r.wing, r.floor].filter(Boolean).join(' / '))
            .filter(Boolean)
        )
      ).join('; ') || '-';
    const roomTypes =
      Array.from(new Set(hhRooms.map((r) => r.roomType || r.unitType).filter(Boolean))).join(', ') || '-';
    const totalCap = hhRooms.reduce((sum, r) => sum + (Number(r.capacity) || 0), 0);

    const arrivalLeg = m
      ? (m.travelLegs || []).find((l: any) => l.direction === 'arrival') || m.travelLegs?.[0]
      : null;
    const departureLeg = m
      ? (m.travelLegs || []).find((l: any) => l.direction === 'departure')
      : null;

    const effHampers = Array.from(
      new Set(
        hhRooms.map((r) => {
          const eff = normalizeHamperStatus(r.hamperStatus, r.hamperPlaced);
          return HAMPER_STATUS_LABELS[eff] || eff;
        })
      )
    ).join('; ');
    const hamperTiers = Array.from(new Set(hhRooms.map((r) => r.hamperTier).filter(Boolean))).join('; ');
    const hamperNotes = Array.from(new Set(hhRooms.map((r) => r.hamperNotes).filter(Boolean))).join('; ');
    const anyKey = hhRooms.some((r) => Boolean(r.keyHandedOver));

    const accFlags: string[] = [];
    if (hhRooms.some((r) => r.elderFriendly) || hh?.elderlyFlag || hh?.seniorAssisted) accFlags.push('Elder-Friendly');
    if (hhRooms.some((r) => r.isAccessible)) accFlags.push('Accessible');

    const rowCells: string[] = [];
    if (cols.roomDetails) {
      rowCells.push(
        primaryRoom?.hotelName || (filterHotel && filterHotel.toLowerCase() !== 'all' ? filterHotel : '-'),
        roomNumbers,
        wingFloor,
        roomTypes,
        totalCap > 0 ? String(totalCap) : '-'
      );
    }
    if (cols.guestDetails) {
      rowCells.push(
        hh?.householdName || 'Vacant / Unassigned',
        m?.fullName || '-',
        m && typeof m.age === 'number' ? String(m.age) : '',
        m?.gender || '',
        m?.dateOfBirth || m?.idDateOfBirth || ''
      );
    }
    if (cols.stayAndArrival) {
      rowCells.push(
        formatDate(primaryRoom?.checkInDate || wedding.startDate),
        formatDate(primaryRoom?.checkOutDate || wedding.endDate),
        arrivalLeg?.carrierCode || '',
        formatDateTime(arrivalLeg?.arrivalTime),
        hh?.earlyArrivalRequested || hhRooms.some((r) => r.earlyArrivalReserved) ? 'Yes' : 'No',
        hh?.lateCheckoutRequested || hhRooms.some((r) => r.lateCheckoutReserved) ? 'Yes' : 'No'
      );
    }
    if (cols.departureFlight) {
      rowCells.push(
        departureLeg?.carrierCode || '',
        formatDateTime(departureLeg?.departureTime || departureLeg?.arrivalTime)
      );
    }
    if (cols.accessibility) {
      rowCells.push(accFlags.join(', ') || '-');
    }
    if (cols.dietaryAndAllergy) {
      rowCells.push(m ? (m.dietaryTags || []).join(', ') || '-' : '-');
    }
    if (cols.welcomeHamper) {
      rowCells.push(effHampers || '-');
      if (cols.hamperDetails) {
        rowCells.push(hamperTiers || '-', hamperNotes || '-');
      }
    }
    if (cols.keyHandover) {
      rowCells.push(hh ? (anyKey ? 'Handed Over' : 'Pending') : '-');
    }
    if (cols.idProofKyc) {
      rowCells.push(m?.idDocumentType || '', idNumberOut, idStatus, idFileName);
    }
    manifestRows.push(rowCells.map(escapeCsvCellSafe).join(','));
    manifestRowCount += 1;
  };

  const processHouseholdMembers = async (hh: any, hhRooms: any[]) => {
    const primaryRoom = hhRooms[0] || null;
    const hhLabel = safeFileSegment(hh.householdName || 'Household');
    const joinedRoomNum = hhRooms.map((r) => safeFileSegment(r.roomNumber)).filter(Boolean).join('_');
    const roomPrefix = joinedRoomNum ? `Room-${joinedRoomNum}` : 'Unassigned';
    const hotelWmLabel =
      primaryRoom?.hotelName ||
      (filterHotel && filterHotel.toLowerCase() !== 'all' ? filterHotel : wedding.venueName || 'Partner Hotel');

    for (const m of hh.members || []) {
      const memberLabel = safeFileSegment(m.fullName || 'Guest');
      const idTypeLabel = safeFileSegment(m.idDocumentType || 'id_proof');
      let idFileName = '';
      let idStatus = cols.idProofKyc ? 'Missing' : 'Hidden by Planner';
      let idNumberOut = '';

      if (cols.idProofKyc) {
        if (allowFullIdNumber && m.idNumberEncrypted) {
          try {
            idNumberOut = decryptSecret(m.idNumberEncrypted) || '';
          } catch {
            idNumberOut = '';
          }
        }
        if (!idNumberOut && m.idMaskedLast4) {
          idNumberOut = `XXXX-${m.idMaskedLast4}`;
        }

        if (m.idDocKey) {
          try {
            assertValidWeddingStorageKey(m.idDocKey, {
              agencyId: String(wedding.agencyId),
              weddingId: String(wedding._id),
            });
            const objStream = await storage.getObjectStream(m.idDocKey);
            if (objStream) {
              const chunks: Buffer[] = [];
              let totalBytes = 0;
              for await (const chunk of objStream) {
                const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
                totalBytes += b.length;
                if (totalBytes <= WEDDING_MAX_DOC_UPLOAD_BYTES) chunks.push(b);
              }
              const rawBuf = Buffer.concat(chunks);
              if (rawBuf.length > 0 && rawBuf.length <= WEDDING_MAX_DOC_UPLOAD_BYTES) {
                const watermarked = await buildWatermarkedIdAsset(
                  rawBuf,
                  m.idDocKey,
                  `For check-in at ${hotelWmLabel} only`,
                  `WEDDING: ${wedding.title}`
                );
                const pdfBuf =
                  watermarked.contentType === 'application/pdf'
                    ? watermarked.buffer
                    : await wrapPngBufferAsPdf(watermarked.buffer);
                rawBuf.fill(0);
                idFileName = uniqueZipName(`${roomPrefix}_${hhLabel}_${memberLabel}_${idTypeLabel}`);
                await appendStreamSequentially(archive, Readable.from(pdfBuf), idFileName);
                fileCount += 1;
                idStatus = m.idMaskedOnServer ? 'Verified (Masked)' : 'Uploaded';
              }
            }
          } catch {
            idStatus = 'Unavailable';
          }
        }
      }

      buildManifestRow(hhRooms, hh, m, idFileName, idStatus, idNumberOut);
    }
  };

  // Group multi-room allocations per household so a family with 2+ rooms is never duplicated in PDFs/CSV
  const roomsByHhId = new Map<string, any[]>();
  const vacantRooms: any[] = [];
  for (const room of rooms) {
    if (!room.assignedHouseholdId) {
      vacantRooms.push(room);
      continue;
    }
    const hid = String(room.assignedHouseholdId);
    if (!roomsByHhId.has(hid)) roomsByHhId.set(hid, []);
    roomsByHhId.get(hid)!.push(room);
  }

  for (const [hid, hhRooms] of roomsByHhId.entries()) {
    const hh = hhById.get(hid);
    if (!hh) continue;
    handledHhIds.add(hid);
    if (!matchesRowScope(hhRooms, hh)) continue;
    await processHouseholdMembers(hh, hhRooms);
  }

  if (rowScope === 'all') {
    for (const room of vacantRooms) {
      buildManifestRow([room], null, null, '', '-', '');
    }
  }

  // Include unassigned households with IDs only when exporting All Hotels and enabled by config
  if (
    (!filterHotel || filterHotel.toLowerCase() === 'all') &&
    effectiveConfig.includeUnassignedIdsInAllZip !== false &&
    (rowScope === 'all' || rowScope === 'assigned' || rowScope === 'missing_id' || rowScope === 'early_checkin')
  ) {
    for (const hh of households) {
      if (handledHhIds.has(String(hh._id))) continue;
      if (!matchesRowScope([], hh)) continue;
      if ((hh.members || []).some((m: any) => Boolean(m.idDocKey)) || rowScope === 'missing_id' || rowScope === 'early_checkin') {
        await processHouseholdMembers(hh, []);
      }
    }
  }

  const csvBuffer = Buffer.from(`\uFEFF${manifestRows.join('\r\n')}`, 'utf8');
  await appendStreamSequentially(archive, Readable.from(csvBuffer), 'Hotel_CheckIn_Manifest.csv');

  archive.append(
    [
      `Hospitality Desk Check-In & ID Pack — ${wedding.title}`,
      `Property Scope: ${hotelLabelForName}`,
      ...(filterTower ? [`Wing / Tower: ${filterTower}`] : []),
      `Generated At: ${new Date().toISOString()}`,
      `Included Watermarked ID PDFs: ${fileCount}`,
      `Manifest Rows: ${manifestRowCount}`,
      `Sensitive ID Digits: ${allowFullIdNumber ? 'Unmasked (per Wedding Settings)' : 'Masked (DPDP Safe Mode)'}`,
      '',
      'DPDP COMPLIANCE NOTICE:',
      'These guest identity documents were voluntarily uploaded solely for statutory hotel check-in.',
      'Zero guest phone numbers or WhatsApp planner notes are included in this archive.',
      'Do not redistribute on WhatsApp or retain beyond statutory hotel checkout compliance.',
    ].join('\n'),
    { name: 'README-DPDP-NOTICE.txt' }
  );

  await archive.finalize();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'HOTEL_PACK_EXPORTED',
    audience: 'planner',
    data: {
      hotelName: hotelLabelForName,
      tower: filterTower || undefined,
      roomCount: rooms.length,
      idProofCount: fileCount,
      manifestRowCount,
      maskedIds: !allowFullIdNumber,
    },
    activity: {
      actorRole: 'planner',
      actorId: input.actorUserId,
      actorName: input.actorName || 'Planner',
      summary: `Exported Hotel Check-In & ID Pack ZIP (${hotelLabelForName}: ${fileCount} watermarked ID PDFs, ${manifestRowCount} manifest rows)`,
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: false,
    },
  });

  return { fileCount, manifestRowCount };
}
