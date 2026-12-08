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
import { getStorageAdapter } from '../adapters';
import { generateUrlToken } from '../utils/cryptoUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { buildGuestPortalUrl } from './messagingOrchestrator';
import { resolveWeddingToneCopy } from './toneResolverService';
import { generateSafeOperationalExport } from './householdImportExportService';

/**
 * Generates short-lived presigned PUT upload URLs to private Cloudflare R2 vault.
 * Supports IDs, travel tickets, official BTS reels, Guest Cam photos, and custom invites.
 */
export async function issuePresignedUploadUrl(input: {
  agencyId: string;
  weddingId: string;
  category: 'id_doc' | 'travel_ticket' | 'bts_media' | 'guest_cam' | 'custom_invite';
  fileName: string;
  mimeType: string;
  householdId?: string;
}) {
  const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const scopePrefix = input.category === 'id_doc' || input.category === 'travel_ticket'
    ? 'private-sensitive'
    : 'wedding-media';
  const storageKey = `wedding/${input.agencyId}/${input.weddingId}/${scopePrefix}/${input.category}/${Date.now()}-${generateUrlToken(4)}-${safeName}`;

  const uploadUrl = await getStorageAdapter().createPresignedUploadUrl(
    storageKey,
    input.mimeType,
    180
  );

  return { storageKey, uploadUrl, expiresInSeconds: 180 };
}

/**
 * Queries BTS Feed & Memories Gallery strictly respecting Ceremony Privacy & Post-Wedding open toggle.
 */
export async function getGuestMediaFeed(input: {
  weddingId: string;
  householdInvitedCeremonyIds: string[];
  postWeddingGalleryOpenToAll: boolean;
  weddingStatus: string;
}) {
  const MediaPost = getMediaPostModel();
  const filter: any = {
    weddingId: input.weddingId,
    moderationStatus: 'published',
  };

  const allowAllCeremonies =
    (input.weddingStatus === 'post_wedding' || input.weddingStatus === 'archived') &&
    input.postWeddingGalleryOpenToAll;

  if (!allowAllCeremonies) {
    filter.$or = [
      { ceremonyId: null },
      {
        ceremonyId: {
          $in: input.householdInvitedCeremonyIds.map((id) => new Types.ObjectId(id)),
        },
      },
    ];
  }

  const posts = await MediaPost.find(filter).sort({ createdAt: -1 }).limit(120).lean();
  const storage = getStorageAdapter();

  return Promise.all(
    posts.map(async (p) => ({
      ...p,
      signedUrl: await storage.createPresignedDownloadUrl(p.storageKey, 300),
      thumbnailSignedUrl: p.thumbnailKey
        ? await storage.createPresignedDownloadUrl(p.thumbnailKey, 300)
        : undefined,
    }))
  );
}

/**
 * Streaming ZIP builder for Post-Wedding Ceremony Albums (~40 MB RAM footprint).
 * Builds ONCE per ceremony and caches in Cloudflare R2 so repeated guest downloads pay $0 server compute & $0 egress.
 */
export async function buildCeremonyZipArchive(input: {
  agencyId: string;
  weddingId: string;
  ceremonyId: string;
}) {
  const Ceremony = getCeremonyModel();
  const ceremony = await Ceremony.findOne({
    _id: input.ceremonyId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!ceremony) throw new Error('Ceremony not found.');

  if (ceremony.zipArchive?.status === 'ready' && ceremony.zipArchive.storageKey) {
    const signedDownloadUrl = await getStorageAdapter().createPresignedDownloadUrl(
      ceremony.zipArchive.storageKey,
      120,
      `${ceremony.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`
    );
    return { status: 'ready', storageKey: ceremony.zipArchive.storageKey, signedDownloadUrl, cached: true };
  }

  ceremony.zipArchive = { status: 'building', error: undefined };
  await ceremony.save();

  const posts = await getMediaPostModel()
    .find({
      weddingId: input.weddingId,
      ceremonyId: input.ceremonyId,
      moderationStatus: 'published',
    })
    .lean();

  const storage = getStorageAdapter();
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
    const objStream = await storage.getObjectStream(p.storageKey);
    if (objStream) {
      const ext = p.mimeType?.includes('mp4') ? 'mp4' : 'jpg';
      archive.append(objStream, { name: `${String(i + 1).padStart(3, '0')}-${p.authorName.replace(/[^a-zA-Z0-9]/g, '_')}.${ext}` });
      includedFiles += 1;
    }
  }

  // Always include a small manifest readme inside ZIP even if no cloud files yet
  archive.append(
    `Wedding Ceremony Archive: ${ceremony.title}\nGenerated: ${new Date().toISOString()}\nFiles: ${includedFiles}\n`,
    { name: 'README.txt' }
  );

  await archive.finalize();
  await uploadPromise;

  ceremony.zipArchive = {
    status: 'ready',
    storageKey: zipKey,
    fileCount: includedFiles,
    builtAt: new Date(),
  };
  await ceremony.save();

  const signedDownloadUrl = await storage.createPresignedDownloadUrl(
    zipKey,
    120,
    `${ceremony.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`
  );

  return { status: 'ready', storageKey: zipKey, fileCount: includedFiles, signedDownloadUrl, cached: false };
}

/**
 * Builds or reuses the Master Wedding Keepsake ZIP across all published photos/videos & ceremonies
 * and returns a short-lived signed download URL (`GET /weddings/:weddingId/archive/download`).
 */
export async function buildOrGetMasterKeepsakeArchive(input: {
  agencyId: string;
  weddingId: string;
  forceRebuild?: boolean;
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
      signedDownloadUrl,
      cached: true,
    };
  }

  wedding.masterArchive = {
    ...(wedding.masterArchive || {}),
    status: 'building',
    error: undefined,
  };
  await wedding.save();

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
    const objStream = await storage.getObjectStream(p.storageKey);
    if (objStream) {
      const ext = p.mimeType?.includes('mp4') ? 'mp4' : 'jpg';
      const folder = p.ceremonyId
        ? ceremonyNameById.get(String(p.ceremonyId)) || 'Ceremony'
        : 'Highlights';
      archive.append(objStream, {
        name: `${folder}/${String(i + 1).padStart(3, '0')}-${safeFileSegment(p.authorName)}.${ext}`,
      });
      includedFiles += 1;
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
  wedding.masterArchive = {
    status: 'ready',
    storageKey: zipKey,
    fileCount: includedFiles,
    builtAt,
  };
  await wedding.save();

  const signedDownloadUrl = await storage.createPresignedDownloadUrl(zipKey, 180, fileName);

  return {
    status: 'ready' as const,
    storageKey: zipKey,
    fileCount: includedFiles,
    builtAt,
    signedDownloadUrl,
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
      try {
        await MessageJob.create({
          agencyId: input.agencyId,
          weddingId: wedding._id,
          householdId: hh._id,
          recipientPhoneE164: hh.primaryPhoneE164,
          recipientName: hh.householdName,
          idempotencyKey: `${String(wedding._id)}:${String(hh._id)}:memories_ready`,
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

export async function submitGameResponse(input: {
  weddingId: string;
  gameId: string;
  householdId: string;
  memberName: string;
  answers: Record<string, string | number>;
  photoStorageKey?: string;
}) {
  const Game = getWeddingGameModel();
  const game = await Game.findOne({ _id: input.gameId, weddingId: input.weddingId });
  if (!game || !game.isEnabled) throw new Error('Game is unavailable.');

  if (game.lockedDuringSolemnRitual && (await isSolemnRitualCurrentlyActive(input.weddingId))) {
    const err: any = new Error('Games are paused during the ongoing sacred ceremony.');
    err.status = 423;
    throw err;
  }

  let score = 0;
  for (const q of game.questions || []) {
    if (
      typeof q.correctOptionIndex === 'number' &&
      Number(input.answers[q.questionId]) === q.correctOptionIndex
    ) {
      score += 10;
    }
  }

  game.responses.push({
    householdId: new Types.ObjectId(input.householdId),
    memberName: input.memberName,
    answers: input.answers,
    photoStorageKey: input.photoStorageKey,
    score,
    submittedAt: new Date(),
  });
  await game.save();

  return { score, totalResponses: game.responses.length };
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
  actorUserId: string;
  actorName: string;
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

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
export async function runWeddingRetentionSweep(now = new Date()) {
  const Wedding = getWeddingModelDef();
  const Household = getHouseholdModel();
  const MediaPost = getMediaPostModel();
  const Ceremony = getCeremonyModel();
  const storage = getStorageAdapter();

  let idRemindersSent = 0;
  let galleryRemindersSent = 0;
  let idPurgedCount = 0;
  let galleryPurgedCount = 0;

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

    // 1B. ID/Ticket Purge (leaves Gallery intact!)
    if (!w.retentionState?.idPurgedAt && now.getTime() >= new Date(idPurgeAt).getTime()) {
      const households = await Household.find({ weddingId: w._id });
      let purgedIdDocs = 0;
      let purgedTickets = 0;
      for (const hh of households) {
        let changed = false;
        for (const m of hh.members) {
          if (m.idDocKey) {
            await storage.deleteObject(m.idDocKey).catch(() => {});
            m.idDocKey = undefined;
            m.idDocUploadedAt = undefined;
            m.idDocumentType = undefined;
            changed = true;
            purgedIdDocs += 1;
          }
          for (const leg of m.travelLegs || []) {
            if (leg.ticketStorageKey) {
              await storage.deleteObject(leg.ticketStorageKey).catch(() => {});
              leg.ticketStorageKey = undefined;
              changed = true;
              purgedTickets += 1;
            }
          }
        }
        if (changed) await hh.save();
      }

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

    // 2A. Gallery Pre-Deletion Reminder
    if (
      !w.retentionState?.mediaPurgedAt &&
      !w.retentionState?.galleryReminderSentAt &&
      now.getTime() >= new Date(galleryReminderAt).getTime() &&
      now.getTime() < new Date(galleryPurgeAt).getTime()
    ) {
      await Wedding.updateOne(
        { _id: w._id },
        {
          $set: {
            'retentionState.galleryReminderSentAt': now,
            'retentionState.galleryReminderScheduledFor': galleryReminderAt,
            'retentionState.galleryPurgeScheduledFor': galleryPurgeAt,
          },
        }
      );
      await emitWeddingDomainEvent({
        agencyId: String(w.agencyId),
        weddingId: String(w._id),
        eventName: 'wedding.gallery_retention_reminder',
        audience: 'host',
        data: { galleryRetentionDays: w.galleryRetentionDays || 45, galleryPurgeScheduledFor: galleryPurgeAt },
        activity: {
          actorRole: 'system',
          actorName: 'Retention Guard',
          summary: `Reminder: Wedding gallery & ceremony albums archive on ${new Date(galleryPurgeAt).toISOString().slice(0, 10)}. Download ZIPs or extend gallery retention.`,
          entityType: 'wedding',
          entityId: String(w._id),
          hostVisible: true,
        },
      });
      galleryRemindersSent += 1;
    }

    // 2B. Gallery Media & Cached ZIP Purge
    if (!w.retentionState?.mediaPurgedAt && now.getTime() >= new Date(galleryPurgeAt).getTime()) {
      const posts = await MediaPost.find({ weddingId: w._id }).lean();
      for (const p of posts) {
        await storage.deleteObject(p.storageKey).catch(() => {});
        if (p.thumbnailKey) await storage.deleteObject(p.thumbnailKey).catch(() => {});
      }
      await MediaPost.deleteMany({ weddingId: w._id });

      const ceremoniesWithZips = await Ceremony.find({ weddingId: w._id, 'zipArchive.storageKey': { $exists: true } }).lean();
      for (const c of ceremoniesWithZips) {
        if (c.zipArchive?.storageKey) {
          await storage.deleteObject(c.zipArchive.storageKey).catch(() => {});
        }
      }

      await Wedding.updateOne(
        { _id: w._id },
        {
          $set: {
            status: 'archived',
            'retentionState.mediaPurgedAt': now,
          },
        }
      );
      galleryPurgedCount += 1;
    }
  }

  return { idRemindersSent, galleryRemindersSent, idPurgedCount, galleryPurgedCount };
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
    await getStorageAdapter().deleteObject(oldKey).catch(() => {});
  }

  member.idDocKey = undefined;
  member.idDocUploadedAt = undefined;
  member.idDocumentType = undefined;
  member.idConsentAcceptedAt = undefined;
  member.idConsentVersion = undefined;
  member.idConsentPurpose = undefined;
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
      const stream = await storage.getObjectStream(m.idDocKey);
      if (!stream) {
        missingIdCount += 1;
        continue;
      }
      const extMatch = m.idDocKey.match(/\.([a-zA-Z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'jpg';
      const memberLabel = safeFileSegment(m.fullName);
      const entryName = `IDs/${roomPrefix}_${hhLabel}_${memberLabel}.${ext}`;
      archive.append(stream, { name: entryName });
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
