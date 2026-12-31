import { getStorageAdapter } from '../adapters';
import {
  IInviteHeroOverride,
  IInviteHeroSlide,
  IInviteHeroVideo,
  WeddingInviteHeroMode,
} from '../models/Wedding';
import { INVITE_HERO_SIGNED_GET_TTL_SECONDS } from './mediaAndArchiveService';
import getGuestGroupModel from '../models/GuestGroup';
import {
  isFunctionGroupHeroOverride,
  readHouseholdFunctionGroupId,
} from '../utils/functionGroups';

export interface ResolvedHeroSlide {
  id: string;
  order: number;
  storageKey: string;
  url: string;
  mimeType: string;
  width?: number;
  height?: number;
  sizeBytes?: number;
  scope: 'all' | 'cover' | 'ceremony' | 'closing';
  ceremonyId?: string | null;
  altText?: string;
}

export interface ResolvedHeroVideo {
  storageKey: string;
  url: string;
  posterStorageKey: string;
  posterUrl: string;
  mimeType: 'video/mp4';
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  aspectRatio: '9:16' | '4:5' | '16:9';
  hasAudio: boolean;
  deliveryMode: 'progressive_mp4' | 'hls_r2';
  hlsManifestKey?: string;
}

export interface ResolvedInviteHero {
  heroMode: WeddingInviteHeroMode;
  source: 'guest_group' | 'function_group' | 'wedding_default' | 'legacy_fallback' | 'web_theme_fallback';
  overrideId?: string | null;
  video?: ResolvedHeroVideo | null;
  slides?: ResolvedHeroSlide[];
  expiresInSeconds: number;
}

/**
 * Strict fail-closed ceremony visibility filter for a Household.
 * Returns `[]` when all members have empty `invitedCeremonyIds` — never leaks all ceremonies.
 */
export function filterCeremoniesForHousehold<T extends { _id: any }>(
  ceremonies: T[],
  household?: { members?: Array<{ invitedCeremonyIds?: any[] }> } | null
): T[] {
  if (!Array.isArray(ceremonies) || ceremonies.length === 0) return [];
  const invitedSet = new Set<string>();
  for (const m of household?.members || []) {
    for (const cid of m?.invitedCeremonyIds || []) {
      if (cid) invitedSet.add(String(cid));
    }
  }
  if (invitedSet.size === 0) return [];
  return ceremonies.filter((c) => invitedSet.has(String(c._id)));
}

function normalizeLegacyHero(wedding: any): {
  mode: WeddingInviteHeroMode;
  video: IInviteHeroVideo | null;
  slides: IInviteHeroSlide[];
} {
  if (wedding?.inviteHeroMode) {
    return {
      mode: wedding.inviteHeroMode as WeddingInviteHeroMode,
      video: (wedding.inviteHeroVideo || null) as IInviteHeroVideo | null,
      slides: Array.isArray(wedding.inviteHeroSlides) ? wedding.inviteHeroSlides : [],
    };
  }
  const custom = wedding?.customInviteMedia;
  if (
    wedding?.inviteCardMode === 'full_custom_designer' &&
    custom?.status === 'published' &&
    custom?.storageKey
  ) {
    if (custom.mediaType === 'video') {
      return {
        mode: 'video',
        video: {
          storageKey: String(custom.storageKey),
          posterStorageKey: '',
          mimeType: 'video/mp4',
          sizeBytes: 0,
          hasAudio: true,
          aspectRatio: '9:16',
          deliveryMode: 'progressive_mp4',
        },
        slides: [],
      };
    }
    if (custom.mediaType === 'image') {
      return {
        mode: 'image_carousel',
        video: null,
        slides: [
          {
            id: 'legacy-cover',
            order: 0,
            storageKey: String(custom.storageKey),
            mimeType: 'image/webp',
            scope: 'cover',
            ceremonyId: null,
            altText: wedding?.title || 'Wedding Invitation',
          },
        ],
      };
    }
  }
  return { mode: 'web_theme', video: null, slides: [] };
}

function filterAndSortSlides(
  rawSlides: IInviteHeroSlide[] | undefined,
  visibleCeremonyIds: Set<string>,
  allowAllCeremonies: boolean
): IInviteHeroSlide[] {
  if (!Array.isArray(rawSlides) || rawSlides.length === 0) return [];
  return rawSlides
    .filter((s) => {
      if (!s || !s.storageKey) return false;
      if (s.scope === 'ceremony') {
        if (!s.ceremonyId) return false;
        if (allowAllCeremonies) return true;
        return visibleCeremonyIds.has(String(s.ceremonyId));
      }
      return s.scope === 'all' || s.scope === 'cover' || s.scope === 'closing';
    })
    .slice()
    .sort((a, b) => Number(a.order ?? 0) - Number(b.order ?? 0));
}

async function signVideo(video: IInviteHeroVideo): Promise<ResolvedHeroVideo | null> {
  const storage = getStorageAdapter();
  const safeSign = async (key?: string): Promise<string> => {
    const clean = String(key || '').trim();
    if (!clean) return '';
    try {
      return await storage.createPresignedDownloadUrl(clean, INVITE_HERO_SIGNED_GET_TTL_SECONDS);
    } catch {
      return '';
    }
  };
  const [url, posterUrl] = await Promise.all([
    safeSign(video.storageKey),
    safeSign(video.posterStorageKey),
  ]);
  if (!url) return null;
  return {
    storageKey: video.storageKey,
    url,
    posterStorageKey: video.posterStorageKey || '',
    posterUrl,
    mimeType: 'video/mp4',
    sizeBytes: Number(video.sizeBytes || 0),
    durationSec: video.durationSec,
    width: video.width,
    height: video.height,
    aspectRatio: video.aspectRatio || '9:16',
    hasAudio: Boolean(video.hasAudio),
    deliveryMode: video.deliveryMode || 'progressive_mp4',
    ...(video.hlsManifestKey ? { hlsManifestKey: video.hlsManifestKey } : {}),
  };
}

async function signSlides(slides: IInviteHeroSlide[]): Promise<ResolvedHeroSlide[]> {
  const storage = getStorageAdapter();
  const resolved: Array<ResolvedHeroSlide | null> = await Promise.all(
    slides.map(async (s): Promise<ResolvedHeroSlide | null> => {
      let url = '';
      try {
        url = await storage.createPresignedDownloadUrl(s.storageKey, INVITE_HERO_SIGNED_GET_TTL_SECONDS);
      } catch {
        url = '';
      }
      if (!url) return null;
      return {
        id: String(s.id),
        order: Number(s.order ?? 0),
        storageKey: s.storageKey,
        url,
        mimeType: s.mimeType || 'image/webp',
        ...(s.width !== undefined ? { width: s.width } : {}),
        ...(s.height !== undefined ? { height: s.height } : {}),
        ...(s.sizeBytes !== undefined ? { sizeBytes: s.sizeBytes } : {}),
        scope: s.scope,
        ceremonyId: s.ceremonyId ? String(s.ceremonyId) : null,
        ...(s.altText ? { altText: s.altText } : {}),
      };
    })
  );
  return resolved.filter((x): x is ResolvedHeroSlide => x !== null);
}

/**
 * Single Source of Truth for resolving the 3-Mode Guest Invite Hero (`video | image_carousel | web_theme`).
 * Precedence: `guest_group` (ascending `priority ?? 999`, then array index) > `function_group` > wedding default > `web_theme`.
 */
export async function resolveInviteHeroForHousehold(input: {
  wedding: any;
  ceremonies: any[];
  household?: any | null;
  previewFunctionGroupId?: string | null;
  /** @deprecated Legacy alias accepted alongside previewFunctionGroupId. */
  previewTierId?: string | null;
  previewGroupIds?: string[];
  isPublicNeutral?: boolean;
  allowAllCeremonies?: boolean;
}): Promise<ResolvedInviteHero> {
  const {
    wedding,
    ceremonies,
    household,
    isPublicNeutral = false,
    allowAllCeremonies = false,
  } = input;
  const visibleCeremonies = allowAllCeremonies
    ? ceremonies
    : isPublicNeutral
    ? ceremonies.filter((c: any) => !c.isPrivate)
    : household
    ? filterCeremoniesForHousehold(ceremonies, household)
    : [];
  const visibleCeremonyIds = new Set(visibleCeremonies.map((c: any) => String(c._id)));

  const overrides: IInviteHeroOverride[] = Array.isArray(wedding?.inviteHeroOverrides)
    ? wedding.inviteHeroOverrides
    : [];

  const groupIdSet = new Set<string>(
    (Array.isArray(input.previewGroupIds) ? input.previewGroupIds : [])
      .filter(Boolean)
      .map(String)
  );
  if (
    household?._id &&
    overrides.some((ov) => ov && ov.targetType === 'guest_group')
  ) {
    const matchedGroups = await getGuestGroupModel()
      .find({
        weddingId: wedding._id,
        householdIds: household._id,
      })
      .select('_id')
      .lean()
      .catch(() => [] as any[]);
    for (const g of matchedGroups) {
      if (g?._id) groupIdSet.add(String(g._id));
    }
  }
  const hhGroupIds = groupIdSet;
  const hhFunctionGroupId = String(
    input.previewFunctionGroupId || input.previewTierId || readHouseholdFunctionGroupId(household) || ''
  ).trim();

  // 1. Check guest_group overrides (sorted by priority asc, then array index)
  const matchingGroupOverrides = overrides
    .map((ov, idx) => ({ ov, idx }))
    .filter(
      ({ ov }) => ov && ov.targetType === 'guest_group' && hhGroupIds.has(String(ov.targetId))
    )
    .sort((a, b) => {
      const pa = typeof a.ov.priority === 'number' ? a.ov.priority : 999;
      const pb = typeof b.ov.priority === 'number' ? b.ov.priority : 999;
      return pa !== pb ? pa - pb : a.idx - b.idx;
    });

  // 2. Check function_group override (with legacy invite_tier fallback)
  const matchingFunctionGroupOverride = hhFunctionGroupId
    ? overrides.find(
        (ov) => ov && isFunctionGroupHeroOverride(ov) && String(ov.targetId) === hhFunctionGroupId
      ) || null
    : null;

  const tryResolveCandidate = async (
    mode: WeddingInviteHeroMode,
    video: IInviteHeroVideo | null | undefined,
    slides: IInviteHeroSlide[] | undefined,
    source: ResolvedInviteHero['source'],
    overrideId?: string | null
  ): Promise<ResolvedInviteHero | null> => {
    if (mode === 'video') {
      if (!video?.storageKey) return null;
      const signedVideo = await signVideo(video);
      if (!signedVideo) return null;
      return {
        heroMode: 'video',
        source,
        overrideId: overrideId || null,
        video: signedVideo,
        slides: [],
        expiresInSeconds: INVITE_HERO_SIGNED_GET_TTL_SECONDS,
      };
    }
    if (mode === 'image_carousel') {
      const visibleSlides = filterAndSortSlides(slides, visibleCeremonyIds, allowAllCeremonies);
      if (visibleSlides.length === 0) return null;
      const signedSlides = await signSlides(visibleSlides);
      if (signedSlides.length === 0) return null;
      return {
        heroMode: 'image_carousel',
        source,
        overrideId: overrideId || null,
        video: null,
        slides: signedSlides,
        expiresInSeconds: INVITE_HERO_SIGNED_GET_TTL_SECONDS,
      };
    }
    return {
      heroMode: 'web_theme',
      source,
      overrideId: null,
      video: null,
      slides: [],
      expiresInSeconds: INVITE_HERO_SIGNED_GET_TTL_SECONDS,
    };
  };

  for (const { ov } of matchingGroupOverrides) {
    const resolved = await tryResolveCandidate(ov.heroMode, ov.video, ov.slides, 'guest_group', ov.id);
    if (resolved) return resolved;
  }

  if (matchingFunctionGroupOverride) {
    const resolved = await tryResolveCandidate(
      matchingFunctionGroupOverride.heroMode,
      matchingFunctionGroupOverride.video,
      matchingFunctionGroupOverride.slides,
      'function_group',
      matchingFunctionGroupOverride.id
    );
    if (resolved) return resolved;
  }

  // 3. Default wedding hero (with legacy inviteCardMode/customInviteMedia fallback)
  const base = normalizeLegacyHero(wedding);
  const baseSource: ResolvedInviteHero['source'] = wedding?.inviteHeroMode
    ? 'wedding_default'
    : base.mode === 'web_theme'
    ? 'wedding_default'
    : 'legacy_fallback';
  const defaultResolved = await tryResolveCandidate(base.mode, base.video, base.slides, baseSource);
  if (defaultResolved) return defaultResolved;

  // 4. Empty-asset graceful fallback to web_theme
  return {
    heroMode: 'web_theme',
    source: 'web_theme_fallback',
    overrideId: null,
    video: null,
    slides: [],
    expiresInSeconds: INVITE_HERO_SIGNED_GET_TTL_SECONDS,
  };
}
