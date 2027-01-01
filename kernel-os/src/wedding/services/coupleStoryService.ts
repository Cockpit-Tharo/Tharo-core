import sharp from 'sharp';
import { z } from 'zod';
import { Types } from 'mongoose';
import {
  ICoupleStoryMilestone,
  ICoupleStoryPerson,
  IHospQuestionConfig,
  IRoyalHaveliEtiquetteConfig,
  IRoyalHaveliMediaConfig,
  IRoyalHaveliMediaSlotItem,
  IWeddingCoupleStory,
} from '../models/Wedding';
import getPendingMediaUploadModel from '../models/PendingMediaUpload';
import { getStorageAdapter } from '../adapters';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import { generateUrlToken } from '../utils/cryptoUtils';
import { sanitizeWeddingUploadFileName } from './mediaAndArchiveService';

export const MAX_COUPLE_STORY_MILESTONES = 8;
export const MAX_COUPLE_STORY_KEY_PEOPLE = 30;
export const MAX_STORY_IMAGE_BYTES = 10 * 1024 * 1024;

const ALLOWED_STORY_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const EMAIL_IN_TEXT_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_IN_TEXT_REGEX = /(?:\+\d{1,3}[\s-]?)?[6-9]\d{9}|\b\d{10,13}\b/;

function assertNoEmbeddedPiiText(value: string | undefined, fieldName: string): void {
  const clean = String(value || '').trim();
  if (!clean) return;
  if (EMAIL_IN_TEXT_REGEX.test(clean) || PHONE_IN_TEXT_REGEX.test(clean)) {
    const err: any = new Error(
      `Zero-PII policy: remove phone numbers or email addresses from ${fieldName}.`
    );
    err.status = 400;
    err.code = 'ZERO_PII_VIOLATION';
    throw err;
  }
}

function assertValidStoryPhotoKey(
  rawKey: string | undefined,
  scope: { agencyId: string; weddingId: string }
): string {
  const key = String(rawKey || '').trim();
  if (!key) return '';
  const validated = assertValidWeddingStorageKey(key, scope);
  const storyPrefix = `wedding/${String(scope.agencyId)}/${String(scope.weddingId)}/story/`;
  if (!validated.startsWith(storyPrefix)) {
    const err: any = new Error(
      'Invalid story image storageKey: must reside inside the wedding story/ media prefix.'
    );
    err.status = 403;
    err.code = 'INVALID_STORY_STORAGE_KEY';
    throw err;
  }
  return validated;
}

const CoupleStoryMilestoneInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    title: z.string().trim().min(1, 'Milestone title is required.').max(80),
    dateLabel: z.string().trim().max(40).optional().default(''),
    description: z.string().trim().max(300).optional().default(''),
    photoStorageKey: z.string().trim().max(320).optional().default(''),
    sortOrder: z.number().int().min(0).max(50).optional(),
  })
  .strict();

const CoupleStoryPersonInputSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    side: z.enum(['bride', 'groom']),
    name: z.string().trim().min(1, 'Person name is required.').max(80),
    relationLabel: z.string().trim().min(1, 'Relation label is required.').max(50),
    shortBio: z.string().trim().max(200).optional().default(''),
    photoStorageKey: z.string().trim().max(320).optional().default(''),
    sortOrder: z.number().int().min(0).max(100).optional(),
  })
  .strict();

const CoupleStoryPatchSchema = z
  .object({
    enabled: z.boolean().optional(),
    headline: z.string().trim().max(120).optional(),
    milestones: z.array(CoupleStoryMilestoneInputSchema).optional(),
    keyPeople: z.array(CoupleStoryPersonInputSchema).optional(),
  })
  .strict();

export function sanitizeCoupleStoryPatchPayload(rawBody: any): {
  enabled?: boolean;
  headline?: string;
  milestones?: Array<{
    id: string;
    title: string;
    dateLabel: string;
    description: string;
    photoStorageKey?: string;
    sortOrder: number;
  }>;
  keyPeople?: Array<{
    id: string;
    side: 'bride' | 'groom';
    name: string;
    relationLabel: string;
    shortBio?: string;
    photoStorageKey?: string;
    sortOrder: number;
  }>;
} {
  // Strip purely display-only signed `photoUrl` fields sent back from UI forms before `.strict()` validation
  const cleanedBody: Record<string, any> = {};
  if (rawBody && typeof rawBody === 'object') {
    if (rawBody.enabled !== undefined) cleanedBody.enabled = rawBody.enabled;
    if (rawBody.headline !== undefined) cleanedBody.headline = rawBody.headline;
    if (Array.isArray(rawBody.milestones)) {
      cleanedBody.milestones = rawBody.milestones.map((m: any) => {
        if (!m || typeof m !== 'object') return m;
        const { photoUrl: _ignoredUrl, ...rest } = m;
        return rest;
      });
    }
    if (Array.isArray(rawBody.keyPeople)) {
      cleanedBody.keyPeople = rawBody.keyPeople.map((p: any) => {
        if (!p || typeof p !== 'object') return p;
        const { photoUrl: _ignoredUrl, ...rest } = p;
        return rest;
      });
    }
  }

  const parsed = CoupleStoryPatchSchema.safeParse(cleanedBody);
  if (!parsed.success) {
    const hasUnrecognized = parsed.error.issues.some((i) => i.code === 'unrecognized_keys');
    const err: any = new Error(
      hasUnrecognized
        ? 'Zero-PII policy: unrecognized or restricted PII fields (phone, email, room, ID) are not allowed in Couple Story or Family Tree.'
        : parsed.error.issues[0]?.message || 'Invalid coupleStory payload.'
    );
    err.status = 400;
    err.code = hasUnrecognized ? 'ZERO_PII_VIOLATION' : 'INVALID_COUPLE_STORY';
    throw err;
  }

  const out = parsed.data;
  if (out.milestones && out.milestones.length > MAX_COUPLE_STORY_MILESTONES) {
    const err: any = new Error(
      `Story timeline is capped at ${MAX_COUPLE_STORY_MILESTONES} milestones.`
    );
    err.status = 400;
    err.code = 'MILESTONE_LIMIT_EXCEEDED';
    throw err;
  }
  if (out.keyPeople && out.keyPeople.length > MAX_COUPLE_STORY_KEY_PEOPLE) {
    const err: any = new Error(
      `Family Tree is capped at ${MAX_COUPLE_STORY_KEY_PEOPLE} key family members.`
    );
    err.status = 400;
    err.code = 'KEY_PEOPLE_LIMIT_EXCEEDED';
    throw err;
  }

  assertNoEmbeddedPiiText(out.headline, 'story headline');

  return {
    ...(out.enabled !== undefined ? { enabled: out.enabled } : {}),
    ...(out.headline !== undefined ? { headline: out.headline } : {}),
    ...(out.milestones
      ? {
          milestones: out.milestones.map((m, idx) => {
            assertNoEmbeddedPiiText(m.title, 'milestone title');
            assertNoEmbeddedPiiText(m.description, 'milestone description');
            return {
              id: m.id || `ms_${generateUrlToken(6)}`,
              title: m.title,
              dateLabel: m.dateLabel || '',
              description: m.description || '',
              photoStorageKey: m.photoStorageKey || '',
              sortOrder: m.sortOrder ?? idx,
            };
          }),
        }
      : {}),
    ...(out.keyPeople
      ? {
          keyPeople: out.keyPeople.map((p, idx) => {
            assertNoEmbeddedPiiText(p.name, 'family member name');
            assertNoEmbeddedPiiText(p.shortBio, 'family member bio');
            return {
              id: p.id || `fam_${generateUrlToken(6)}`,
              side: p.side,
              name: p.name,
              relationLabel: p.relationLabel,
              shortBio: p.shortBio || '',
              photoStorageKey: p.photoStorageKey || '',
              sortOrder: p.sortOrder ?? idx,
            };
          }),
        }
      : {}),
  };
}

export function validateAndBuildUpdatedCoupleStory(params: {
  existing?: IWeddingCoupleStory | null;
  rawBody: any;
  agencyId: string;
  weddingId: string;
  isolateSide?: boolean;
  viewerHostSide?: 'bride' | 'groom' | 'both';
}): IWeddingCoupleStory {
  const normalized = sanitizeCoupleStoryPatchPayload(params.rawBody);
  const current: IWeddingCoupleStory = {
    enabled: Boolean(params.existing?.enabled),
    headline: String(params.existing?.headline || ''),
    milestones: Array.isArray(params.existing?.milestones)
      ? params.existing!.milestones.map((m) => ({
          id: m.id,
          title: m.title,
          dateLabel: m.dateLabel || '',
          description: m.description || '',
          photoStorageKey: m.photoStorageKey || '',
          sortOrder: Number(m.sortOrder || 0),
        }))
      : [],
    keyPeople: Array.isArray(params.existing?.keyPeople)
      ? params.existing!.keyPeople.map((p) => ({
          id: p.id,
          side: p.side,
          name: p.name,
          relationLabel: p.relationLabel,
          shortBio: p.shortBio || '',
          photoStorageKey: p.photoStorageKey || '',
          sortOrder: Number(p.sortOrder || 0),
        }))
      : [],
  };

  const scope = { agencyId: params.agencyId, weddingId: params.weddingId };

  const nextMilestones: ICoupleStoryMilestone[] = normalized.milestones
    ? normalized.milestones.map((m, idx) => ({
        ...m,
        photoStorageKey: assertValidStoryPhotoKey(m.photoStorageKey, scope),
        sortOrder: idx,
      }))
    : current.milestones;

  let nextKeyPeople: ICoupleStoryPerson[] = current.keyPeople;
  if (normalized.keyPeople) {
    const incomingValidated: ICoupleStoryPerson[] = normalized.keyPeople.map((p, idx) => ({
      ...p,
      photoStorageKey: assertValidStoryPhotoKey(p.photoStorageKey, scope),
      sortOrder: idx,
    }));

    if (
      params.isolateSide &&
      (params.viewerHostSide === 'bride' || params.viewerHostSide === 'groom')
    ) {
      const hasOppositeSideMutation = incomingValidated.some(
        (p) => p.side !== params.viewerHostSide
      );
      if (hasOppositeSideMutation) {
        const err: any = new Error(
          `Side isolation active: ${params.viewerHostSide} Host can only manage ${params.viewerHostSide}-side family members.`
        );
        err.status = 403;
        err.code = 'HOST_SIDE_ISOLATION_VIOLATION';
        throw err;
      }

      const preservedOtherSide = current.keyPeople.filter(
        (p) => p.side !== params.viewerHostSide
      );
      nextKeyPeople = [...incomingValidated, ...preservedOtherSide].map((p, idx) => ({
        ...p,
        sortOrder: idx,
      }));
    } else {
      nextKeyPeople = incomingValidated;
    }
  }

  if (nextKeyPeople.length > MAX_COUPLE_STORY_KEY_PEOPLE) {
    const err: any = new Error(
      `Combined Family Tree cannot exceed ${MAX_COUPLE_STORY_KEY_PEOPLE} key family members.`
    );
    err.status = 400;
    err.code = 'KEY_PEOPLE_LIMIT_EXCEEDED';
    throw err;
  }

  return {
    enabled: normalized.enabled !== undefined ? normalized.enabled : current.enabled,
    headline: normalized.headline !== undefined ? normalized.headline : current.headline,
    milestones: nextMilestones,
    keyPeople: nextKeyPeople,
  };
}

/**
 * Compresses story timeline images (<= 900x600 WebP) and family portraits (<= 256x256 WebP)
 * server-side via sharp and stores strictly inside `wedding/{agencyId}/{weddingId}/story/...`.
 */
export async function uploadAndOptimizeStoryPhoto(input: {
  agencyId: string;
  weddingId: string;
  kind: 'milestone' | 'person';
  buffer: Buffer;
  fileName: string;
  mimeType: string;
}): Promise<{ storageKey: string; url: string; sizeBytes: number; contentType: 'image/webp' }> {
  const mime = String(input.mimeType || '').trim().toLowerCase();
  if (!ALLOWED_STORY_IMAGE_MIMES.has(mime)) {
    const err: any = new Error('Only JPG, PNG, or WEBP photos are allowed for Couple Story.');
    err.status = 400;
    throw err;
  }
  if (!Buffer.isBuffer(input.buffer) || input.buffer.length === 0) {
    const err: any = new Error('Uploaded photo is empty.');
    err.status = 400;
    throw err;
  }
  if (input.buffer.length > MAX_STORY_IMAGE_BYTES) {
    const err: any = new Error('Uploaded photo exceeds the 10 MB limit.');
    err.status = 413;
    throw err;
  }

  const pipeline = sharp(input.buffer, { failOn: 'none', limitInputPixels: 36_000_000 }).rotate();
  const webpBuffer =
    input.kind === 'person'
      ? await pipeline
          .resize({ width: 256, height: 256, fit: 'cover', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer()
      : await pipeline
          .resize({ width: 900, height: 600, fit: 'inside', withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();

  const safeBase = sanitizeWeddingUploadFileName(
    String(input.fileName || 'story').replace(/\.[^.]+$/, ''),
    input.kind === 'person' ? 'portrait' : 'milestone'
  );
  const storageKey = `wedding/${input.agencyId}/${input.weddingId}/story/${input.kind}/${Date.now()}-${generateUrlToken(4)}-${safeBase}.webp`;

  const storage = getStorageAdapter();
  await storage.putBuffer(storageKey, webpBuffer, 'image/webp');

  await getPendingMediaUploadModel().create({
    agencyId: new Types.ObjectId(input.agencyId),
    weddingId: new Types.ObjectId(input.weddingId),
    storageKey,
    category: 'story',
    mimeType: 'image/webp',
    declaredSizeBytes: webpBuffer.length,
    status: 'attached',
    attachedAt: new Date(),
  });

  const url = await storage.createPresignedDownloadUrl(storageKey, 3600);
  return {
    storageKey,
    url,
    sizeBytes: webpBuffer.length,
    contentType: 'image/webp',
  };
}

export async function resolveSignedCoupleStory(
  wedding: any,
  opts?: {
    onlyWhenEnabled?: boolean;
    viewerHostSide?: 'bride' | 'groom' | null;
    forPublicGuest?: boolean;
  }
) {
  const story = wedding?.coupleStory;
  const enabled = Boolean(story?.enabled);
  if (opts?.onlyWhenEnabled && !enabled) {
    return null;
  }

  const storage = getStorageAdapter();
  const signKey = async (key?: string): Promise<string> => {
    const clean = String(key || '').trim();
    if (!clean) return '';
    try {
      return await storage.createPresignedDownloadUrl(clean, 3600);
    } catch {
      return '';
    }
  };

  const rawMilestones: any[] = Array.isArray(story?.milestones) ? [...story.milestones] : [];
  rawMilestones.sort((a, b) => Number(a?.sortOrder || 0) - Number(b?.sortOrder || 0));

  const rawPeopleAll: any[] = Array.isArray(story?.keyPeople) ? [...story.keyPeople] : [];
  const rawPeople = opts?.viewerHostSide
    ? rawPeopleAll.filter((p) => p?.side === opts.viewerHostSide)
    : rawPeopleAll;
  rawPeople.sort((a, b) => Number(a?.sortOrder || 0) - Number(b?.sortOrder || 0));

  const [milestones, keyPeople] = await Promise.all([
    Promise.all(
      rawMilestones.map(async (m, idx) => {
        const photoUrl = await signKey(m.photoStorageKey);
        return {
          id: String(m.id || `ms_${idx}`),
          title: String(m.title || ''),
          dateLabel: String(m.dateLabel || ''),
          description: String(m.description || ''),
          ...(opts?.forPublicGuest ? {} : { photoStorageKey: String(m.photoStorageKey || '') }),
          photoUrl,
          sortOrder: Number(m.sortOrder ?? idx),
        };
      })
    ),
    Promise.all(
      rawPeople.map(async (p, idx) => {
        const photoUrl = await signKey(p.photoStorageKey);
        return {
          id: String(p.id || `fam_${idx}`),
          side: (p.side === 'groom' ? 'groom' : 'bride') as 'bride' | 'groom',
          name: String(p.name || ''),
          relationLabel: String(p.relationLabel || ''),
          shortBio: String(p.shortBio || ''),
          ...(opts?.forPublicGuest ? {} : { photoStorageKey: String(p.photoStorageKey || '') }),
          photoUrl,
          sortOrder: Number(p.sortOrder ?? idx),
        };
      })
    ),
  ]);

  return {
    enabled,
    headline: String(story?.headline || ''),
    milestones,
    keyPeople,
  };
}

export interface SignedRoyalHaveliMediaSlot {
  storageKey?: string;
  url: string;
  caption?: string;
}

export async function resolveSignedRoyalHaveliMedia(
  wedding: any,
  opts?: { forPublicGuest?: boolean }
): Promise<{
  storyPortrait?: SignedRoyalHaveliMediaSlot | null;
  ambientAudio?: SignedRoyalHaveliMediaSlot | null;
  baraatStrip: SignedRoyalHaveliMediaSlot[];
  shehnaiStrip: SignedRoyalHaveliMediaSlot[];
  gallerySlots: {
    mehndi: SignedRoyalHaveliMediaSlot[];
    myra: SignedRoyalHaveliMediaSlot[];
    reception: SignedRoyalHaveliMediaSlot[];
  };
  album: SignedRoyalHaveliMediaSlot[];
}> {
  const raw = wedding?.royalHaveliMedia || {};
  const storage = getStorageAdapter();
  const signKey = async (key?: string): Promise<string> => {
    const clean = String(key || '').trim();
    if (!clean) return '';
    try {
      return await storage.createPresignedDownloadUrl(clean, 3600);
    } catch {
      return '';
    }
  };

  const resolveList = async (items: any): Promise<SignedRoyalHaveliMediaSlot[]> => {
    if (!Array.isArray(items)) return [];
    const resolved = await Promise.all(
      items.map(async (entry: any) => {
        const key = String(entry?.storageKey || '').trim();
        if (!key) return null;
        const url = await signKey(key);
        if (!url) return null;
        const slot: SignedRoyalHaveliMediaSlot = {
          ...(opts?.forPublicGuest ? {} : { storageKey: key }),
          url,
          ...(entry?.caption ? { caption: String(entry.caption).trim() } : {}),
        };
        return slot;
      })
    );
    return resolved.filter((x): x is SignedRoyalHaveliMediaSlot => x !== null);
  };

  const storyPortraitKey = String(raw?.storyPortraitKey || '').trim();
  const ambientAudioKey = String(raw?.ambientAudioKey || '').trim();
  const [storyPortraitUrl, ambientAudioUrl, baraatStrip, shehnaiStrip, mehndi, myra, reception, album] =
    await Promise.all([
      storyPortraitKey ? signKey(storyPortraitKey) : Promise.resolve(''),
      ambientAudioKey ? signKey(ambientAudioKey) : Promise.resolve(''),
      resolveList(raw?.baraatStripKeys),
      resolveList(raw?.shehnaiStripKeys),
      resolveList(raw?.gallerySlotKeys?.mehndi),
      resolveList(raw?.gallerySlotKeys?.myra),
      resolveList(raw?.gallerySlotKeys?.reception),
      resolveList(raw?.albumKeys),
    ]);

  return {
    storyPortrait:
      storyPortraitUrl
        ? {
            ...(opts?.forPublicGuest ? {} : { storageKey: storyPortraitKey }),
            url: storyPortraitUrl,
          }
        : null,
    ambientAudio:
      ambientAudioUrl
        ? {
            ...(opts?.forPublicGuest ? {} : { storageKey: ambientAudioKey }),
            url: ambientAudioUrl,
          }
        : null,
    baraatStrip,
    shehnaiStrip,
    gallerySlots: { mehndi, myra, reception },
    album,
  };
}

export async function resolveSignedCeremonyMediaMap(
  ceremonies: any[]
): Promise<Record<string, string[]>> {
  const storage = getStorageAdapter();
  const out: Record<string, string[]> = {};
  await Promise.all(
    (ceremonies || []).map(async (c: any) => {
      const keys: string[] = Array.isArray(c?.mediaKeys) ? c.mediaKeys : [];
      if (keys.length === 0) return;
      const urls = await Promise.all(
        keys.slice(0, 3).map(async (k) => {
          const clean = String(k || '').trim();
          if (!clean) return '';
          try {
            return await storage.createPresignedDownloadUrl(clean, 3600);
          } catch {
            return '';
          }
        })
      );
      const valid = urls.filter(Boolean);
      if (valid.length > 0) {
        out[String(c._id || c.id)] = valid;
      }
    })
  );
  return out;
}

export function sanitizeRoyalHaveliMediaInput(
  raw: any,
  scope: { agencyId: string; weddingId: string }
): { config: IRoyalHaveliMediaConfig; keysToAttach: string[] } {
  const keysToAttach: string[] = [];
  const cleanSlotList = (list: any, maxLen: number): IRoyalHaveliMediaSlotItem[] => {
    if (!Array.isArray(list)) return [];
    const out: IRoyalHaveliMediaSlotItem[] = [];
    for (const item of list.slice(0, maxLen)) {
      const keyRaw = String(item?.storageKey || '').trim();
      if (!keyRaw) continue;
      const verifiedKey = assertValidWeddingStorageKey(keyRaw, scope);
      keysToAttach.push(verifiedKey);
      const caption = item?.caption ? String(item.caption).trim().slice(0, 120) : undefined;
      out.push({ storageKey: verifiedKey, ...(caption ? { caption } : {}) });
    }
    return out;
  };

  let storyPortraitKey: string | undefined;
  if (typeof raw?.storyPortraitKey === 'string' && raw.storyPortraitKey.trim()) {
    storyPortraitKey = assertValidWeddingStorageKey(raw.storyPortraitKey.trim(), scope);
    keysToAttach.push(storyPortraitKey);
  }
  let ambientAudioKey: string | undefined;
  if (typeof raw?.ambientAudioKey === 'string' && raw.ambientAudioKey.trim()) {
    ambientAudioKey = assertValidWeddingStorageKey(raw.ambientAudioKey.trim(), scope);
    keysToAttach.push(ambientAudioKey);
  }

  const config: IRoyalHaveliMediaConfig = {
    ...(storyPortraitKey ? { storyPortraitKey } : {}),
    ...(ambientAudioKey ? { ambientAudioKey } : {}),
    baraatStripKeys: cleanSlotList(raw?.baraatStripKeys, 3),
    shehnaiStripKeys: cleanSlotList(raw?.shehnaiStripKeys, 2),
    gallerySlotKeys: {
      mehndi: cleanSlotList(raw?.gallerySlotKeys?.mehndi, 4),
      myra: cleanSlotList(raw?.gallerySlotKeys?.myra, 4),
      reception: cleanSlotList(raw?.gallerySlotKeys?.reception, 4),
    },
    albumKeys: cleanSlotList(raw?.albumKeys, 12),
  };

  return { config, keysToAttach };
}

export function sanitizeRoyalHaveliEtiquetteInput(raw: any): IRoyalHaveliEtiquetteConfig {
  const cleanStringList = (arr: any, maxItems: number, maxLen: number): string[] =>
    Array.isArray(arr)
      ? arr
          .slice(0, maxItems)
          .map((x) => String(x || '').trim().slice(0, maxLen))
          .filter(Boolean)
      : [];

  const lineageRaw = raw?.familyLineage;
  const sideContacts = Array.isArray(raw?.sideContacts)
    ? raw.sideContacts
        .slice(0, 16)
        .map((c: any) => {
          const name = String(c?.name || '').trim().slice(0, 80);
          const phone = String(c?.phone || '').trim().slice(0, 32);
          if (!name || !phone) return null;
          return {
            side: (c?.side === 'groom' ? 'groom' : 'bride') as 'bride' | 'groom',
            name,
            ...(c?.role ? { role: String(c.role).trim().slice(0, 60) } : {}),
            phone,
          };
        })
        .filter(Boolean) as IRoyalHaveliEtiquetteConfig['sideContacts']
    : undefined;

  const closingRaw = raw?.closingHierarchy;

  return {
    ...(raw?.invocationLines !== undefined
      ? { invocationLines: cleanStringList(raw.invocationLines, 3, 140) }
      : {}),
    ...(raw?.showGaneshaEmblem !== undefined
      ? { showGaneshaEmblem: Boolean(raw.showGaneshaEmblem) }
      : {}),
    ...(raw?.regionalGreeting !== undefined
      ? { regionalGreeting: String(raw.regionalGreeting || '').trim().slice(0, 100) }
      : {}),
    ...(raw?.destinationTagline !== undefined
      ? { destinationTagline: String(raw.destinationTagline || '').trim().slice(0, 160) }
      : {}),
    ...(raw?.storyEyebrow !== undefined
      ? { storyEyebrow: String(raw.storyEyebrow || '').trim().slice(0, 100) }
      : {}),
    ...(raw?.storyParagraph !== undefined
      ? { storyParagraph: String(raw.storyParagraph || '').trim().slice(0, 600) }
      : {}),
    ...(raw?.shehnaiPreludeTag !== undefined
      ? { shehnaiPreludeTag: String(raw.shehnaiPreludeTag || '').trim().slice(0, 100) }
      : {}),
    ...(raw?.shehnaiPreludeBody !== undefined
      ? { shehnaiPreludeBody: String(raw.shehnaiPreludeBody || '').trim().slice(0, 420) }
      : {}),
    ...(lineageRaw && typeof lineageRaw === 'object'
      ? {
          familyLineage: {
            enabled: Boolean(lineageRaw.enabled),
            ...(lineageRaw.brideRelationLine
              ? { brideRelationLine: String(lineageRaw.brideRelationLine).trim().slice(0, 180) }
              : {}),
            brideGrandparents: cleanStringList(lineageRaw.brideGrandparents, 4, 120),
            ...(lineageRaw.brideSiblings
              ? { brideSiblings: String(lineageRaw.brideSiblings).trim().slice(0, 180) }
              : {}),
            ...(lineageRaw.groomRelationLine
              ? { groomRelationLine: String(lineageRaw.groomRelationLine).trim().slice(0, 180) }
              : {}),
            groomGrandparents: cleanStringList(lineageRaw.groomGrandparents, 4, 120),
            ...(lineageRaw.groomSiblings
              ? { groomSiblings: String(lineageRaw.groomSiblings).trim().slice(0, 180) }
              : {}),
            multiCitySchedule: Array.isArray(lineageRaw.multiCitySchedule)
              ? lineageRaw.multiCitySchedule
                  .slice(0, 8)
                  .map((row: any) => ({
                    dates: String(row?.dates || '').trim().slice(0, 80),
                    cityVenue: String(row?.cityVenue || '').trim().slice(0, 140),
                  }))
                  .filter((r: any) => r.dates || r.cityVenue)
              : [],
          },
        }
      : {}),
    ...(sideContacts !== undefined ? { sideContacts } : {}),
    ...(closingRaw && typeof closingRaw === 'object'
      ? {
          closingHierarchy: {
            invitees: cleanStringList(closingRaw.invitees, 10, 100),
            bestWishes: cleanStringList(closingRaw.bestWishes, 10, 100),
            withLove: cleanStringList(closingRaw.withLove, 10, 100),
            ...(closingRaw.closingMessage
              ? { closingMessage: String(closingRaw.closingMessage).trim().slice(0, 220) }
              : {}),
          },
        }
      : {}),
    ...(raw?.showCountdown !== undefined ? { showCountdown: Boolean(raw.showCountdown) } : {}),
    ...(raw?.showTrivia !== undefined ? { showTrivia: Boolean(raw.showTrivia) } : {}),
  };
}

export function sanitizeHospQuestionsInput(rawList: any[]): IHospQuestionConfig[] {
  const validTypes = new Set(['boolean', 'text', 'single_choice', 'multi_choice']);
  const validGroups = new Set(['attendance', 'dietary', 'travel_stay']);
  return (Array.isArray(rawList) ? rawList : [])
    .slice(0, 24)
    .map((q: any, idx: number) => {
      const label = String(q?.label || '').trim().slice(0, 160);
      const key = String(q?.key || `custom_${idx + 1}`).trim().slice(0, 80);
      if (!label || !key) return null;
      const type = validTypes.has(String(q?.type))
        ? (String(q.type) as IHospQuestionConfig['type'])
        : 'boolean';
      const options =
        type === 'single_choice' || type === 'multi_choice'
          ? Array.from(
              new Set(
                (Array.isArray(q?.options) ? q.options : [])
                  .map((o: any) => String(o || '').trim().slice(0, 80))
                  .filter(Boolean)
              )
            ).slice(0, 12)
          : undefined;
      const ceremonyIds = Array.isArray(q?.ceremonyIds)
        ? Array.from(
            new Set(q.ceremonyIds.map((id: any) => String(id || '').trim()).filter(Boolean))
          ).slice(0, 20)
        : undefined;
      const helperText = q?.helperText ? String(q.helperText).trim().slice(0, 200) : undefined;
      const groupHeading = q?.groupHeading ? String(q.groupHeading).trim().slice(0, 80) : undefined;
      return {
        key,
        label,
        type,
        ...(options && options.length > 0 ? { options } : {}),
        required: Boolean(q?.required),
        enabled: q?.enabled !== false,
        pageGroup: validGroups.has(String(q?.pageGroup))
          ? (String(q.pageGroup) as IHospQuestionConfig['pageGroup'])
          : 'attendance',
        sortOrder: Number.isFinite(Number(q?.sortOrder)) ? Number(q.sortOrder) : idx + 1,
        ...(ceremonyIds && ceremonyIds.length > 0 ? { ceremonyIds } : {}),
        ...(helperText ? { helperText } : {}),
        ...(groupHeading ? { groupHeading } : {}),
      } as IHospQuestionConfig;
    })
    .filter((x): x is IHospQuestionConfig => x !== null);
}

/**
 * Ready-to-edit Royal Haveli starter etiquette & narrative defaults so every new/demo
 * wedding launches with every section populated and editable 1-click from Theme Studio.
 */
export function buildDefaultRoyalHaveliEtiquette(opts: {
  partner1?: string;
  partner2?: string;
  brideFather?: string;
  brideMother?: string;
  groomFather?: string;
  groomMother?: string;
  brideParents?: string;
  groomParents?: string;
  venueCity?: string;
  sacredCrest?: string;
}): IRoyalHaveliEtiquetteConfig {
  const p1 = String(opts.partner1 || 'Aarav').trim() || 'Aarav';
  const p2 = String(opts.partner2 || 'Diya').trim() || 'Diya';
  const city = String(opts.venueCity || 'Udaipur').trim() || 'Udaipur';
  const crest = String(opts.sacredCrest || '|| श्री गणेशाय नमः ||').trim() || '|| श्री गणेशाय नमः ||';
  const joinedBride =
    opts.brideMother?.trim() && opts.brideFather?.trim()
      ? `${opts.brideMother.trim()} & ${opts.brideFather.trim()}`
      : opts.brideMother?.trim() || opts.brideFather?.trim() || '';
  const joinedGroom =
    opts.groomMother?.trim() && opts.groomFather?.trim()
      ? `${opts.groomMother.trim()} & ${opts.groomFather.trim()}`
      : opts.groomMother?.trim() || opts.groomFather?.trim() || '';
  const brideParents = String(
    joinedBride || opts.brideParents || 'Smt. Kavita & Shri Rajeshwar Singhania'
  ).trim();
  const groomParents = String(
    joinedGroom || opts.groomParents || 'Smt. Meenakshi & Shri Devendra Malhotra'
  ).trim();

  return {
    invocationLines: [crest, 'वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ'],
    showGaneshaEmblem: true,
    regionalGreeting: 'पधारो म्हारे देश • Khamma Ghani',
    destinationTagline: `By the Shimmering Courtyards of ${city}`,
    storyEyebrow: 'Our Story',
    storyParagraph: `From quiet chai conversations and shared laughter to lifelong promises, ${p1} & ${p2} warmly invite your family to witness their new beginning in ${city}.`,
    shehnaiPreludeTag: 'A MELODIOUS WELCOME',
    shehnaiPreludeBody:
      'As twilight gathers, the notes of the shehnai invite you into an evening of music, dance & celebration with {partner1} & {partner2}.',
    familyLineage: {
      enabled: true,
      brideRelationLine: `Beloved daughter of ${brideParents}`,
      brideGrandparents: ['Granddaughter of Smt. Sushila & Late Shri Harishchandra'],
      brideSiblings: 'Sister of Rohan & Meera',
      groomRelationLine: `Beloved son of ${groomParents}`,
      groomGrandparents: ['Grandson of Smt. Shanta & Shri Mohanlal'],
      groomSiblings: 'Brother of Vikram & Riya',
    },
    sideContacts: [
      { side: 'bride', name: 'Rohan Singhania', role: 'Bride Family Host', phone: '+91 98201 10001' },
      { side: 'groom', name: 'Vikram Malhotra', role: 'Groom Family Host', phone: '+91 98201 10002' },
    ],
    closingHierarchy: {
      invitees: [`The ${p1} & ${p2} Families`],
      bestWishes: ['Elders, Relatives & Dear Friends'],
      withLove: ['Aarav, Vihaan & Tara'],
      closingMessage: 'Your presence and warm blessings are the only gift we ask for.',
    },
    showCountdown: true,
    showTrivia: true,
  };
}


