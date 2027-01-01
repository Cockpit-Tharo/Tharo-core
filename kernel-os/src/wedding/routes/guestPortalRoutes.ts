import { Router, Request, Response } from 'express';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import { Types } from 'mongoose';
import {
  findWeddingFunctionGroupById,
  readHouseholdFunctionGroupId,
  readWeddingFunctionGroups,
} from '../utils/functionGroups';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getHostGuestRequestModel from '../models/HostGuestRequest';
import {
  emitWeddingDomainEvent,
  replayWeddingSseEvents,
  subscribeWeddingSse,
} from '../adapters/events/WeddingEventBus';
import {
  getWeddingSessionCookieName,
  buildFirstPartyCookieOptions,
  buildClearCookieOptions,
  canUserAccessWedding,
  resolveGuestSessionFromRequest,
  resolvePlannerSessionFromRequest,
} from '../middleware/weddingAuth';
import {
  weddingOtpRequestLimiter,
  weddingOtpVerifyLimiter,
  weddingPendingIdUploadLimiter,
  weddingPendingZeroOtpRsvpLimiter,
  weddingPublicPortalLimiter,
} from '../middleware/weddingRateLimits';
import {
  computeEffectiveSeatState,
  isMemberPrimaryInHousehold,
  isMemberSlotUnclaimed,
  requestWeddingOtp,
  toggleHouseholdFamilyLinkLock,
  unlinkHouseholdMemberPhone,
  verifyGuestOtpAndIssueSession,
} from '../services/authService';
import {
  buildHouseholdIcsCalendar,
  resolvePortalCeremonyStateForHousehold,
} from '../services/ceremonyStateService';
import {
  emitHouseholdRsvpUpdatedEvent,
  resolveCountryIso2,
  submitGuestRsvp,
  syncHouseholdRecipientsToContacts,
} from '../services/householdImportExportService';
import { normalizeToE164 } from '../utils/phoneUtils';
import { resolveActiveGuestLocale, resolveWeddingToneCopy } from '../services/toneResolverService';
import {
  buildGuestUpdatesFeed,
  claimPendingGuestUploadKeys,
  issuePresignedUploadUrl,
  markPendingUploadsAttached,
  purgeMemberIdDocument,
} from '../services/mediaAndArchiveService';
import { buildRsvpFieldPolicy } from '../utils/rsvpFieldPolicy';
import {
  filterCeremoniesForHousehold,
  resolveInviteHeroForHousehold,
} from '../services/heroResolverService';
import { getStorageAdapter } from '../adapters';
import { cacheGet, cacheSet } from '../../core/resilience/redisClient';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import { evaluateCeremonyGates } from '../utils/ceremonyGates';
import { previewPortalTicketOcr, undoAutoAppliedOcrItem } from '../services/weddingOcrService';
import {
  resolveSignedCeremonyMediaMap,
  resolveSignedCoupleStory,
  resolveSignedRoyalHaveliMedia,
} from '../services/coupleStoryService';

const router = Router();

function rejectPreviewMutation(req: Request, res: Response): boolean {
  if (
    Boolean(req.query?.preview) ||
    (typeof req.headers['x-wedding-preview-token'] === 'string' &&
      req.headers['x-wedding-preview-token'].trim().length > 0)
  ) {
    res.status(403).json({
      error: 'Preview links are strictly read-only.',
      code: 'PREVIEW_READ_ONLY',
    });
    return true;
  }
  return false;
}

const ALLOWED_ID_DOC_TYPES = new Set([
  'aadhaar_masked',
  'pan',
  'passport',
  'driving_license',
  'voter_id',
  'other',
]);

function sanitizePickupBatchesForGuest(batches: any[], householdId: any) {
  const hhIdStr = String(householdId || '');
  return (Array.isArray(batches) ? batches : []).map((b: any) => ({
    ...b,
    direction: b.direction === 'departure' ? 'departure' : 'arrival',
    memberStops: Array.isArray(b.memberStops)
      ? b.memberStops.filter((s: any) => String(s?.householdId || '') === hhIdStr)
      : [],
  }));
}

function sanitizeMemberForGuest(hh: any, rawMember: any, idx: number) {
  const m = typeof rawMember?.toObject === 'function' ? rawMember.toObject() : { ...rawMember };
  const isPrimary = isMemberPrimaryInHousehold(hh, m, idx);
  const isSlotUnclaimed = isMemberSlotUnclaimed(hh, m, idx);
  const hasOwnPhone = Boolean(m.phoneE164 && (!isSlotUnclaimed || isPrimary));
  const {
    idDocKey,
    idNumberEncrypted,
    ...restMember
  } = m;
  return {
    ...restMember,
    isPrimary,
    isSlotUnclaimed,
    hasPhone: hasOwnPhone,
    phoneMasked: hasOwnPhone && m.phoneE164 ? String(m.phoneE164).replace(/.(?=.{4})/g, '*') : null,
    hasIdDoc: Boolean(idDocKey),
    idDocumentType: m.idDocumentType || null,
    idDocUploadedAt: m.idDocUploadedAt || null,
    idConsentAcceptedAt: m.idConsentAcceptedAt || null,
    travelLegs: Array.isArray(m.travelLegs)
      ? m.travelLegs.map((leg: any) => {
          const { ticketStorageKey, ...restLeg } = leg || {};
          return { ...restLeg, hasTicket: Boolean(ticketStorageKey) };
        })
      : [],
  };
}

function sanitizeTicketAttachmentsForGuest(hh: any) {
  if (!Array.isArray(hh?.ticketAttachments)) return [];
  return hh.ticketAttachments.map((att: any) => ({
    _id: String(att._id),
    fileName: att.fileName,
    mimeType: att.mimeType,
    direction: att.direction || 'arrival',
    appliesToMemberIds: Array.isArray(att.appliesToMemberIds)
      ? att.appliesToMemberIds.map((id: any) => String(id))
      : [],
    sourceChannel: att.sourceChannel || 'portal',
    ocrStatus: att.ocrStatus || null,
    ocrConfidence: typeof att.ocrConfidence === 'number' ? att.ocrConfidence : null,
    uploadedAt: att.uploadedAt,
    uploadedByRole: att.uploadedByRole || 'guest',
  }));
}

function isSessionPrimaryOrPrivileged(ctx: {
  role: string;
  isPlannerDemoPreview: boolean;
  household: any;
  sessionMemberId?: string;
  sessionIdentifier?: string;
}): boolean {
  if (ctx.isPlannerDemoPreview || ctx.role === 'PLANNER' || ctx.role === 'HOST') return true;
  const members = ctx.household.members || [];
  const primaryIdx = members.findIndex((m: any, idx: number) =>
    isMemberPrimaryInHousehold(ctx.household, m, idx)
  );
  const primaryMember = primaryIdx >= 0 ? members[primaryIdx] : members[0];
  if (!primaryMember) return false;
  if (ctx.sessionMemberId && String(primaryMember._id) === ctx.sessionMemberId) return true;
  if (
    ctx.sessionIdentifier &&
    (ctx.sessionIdentifier === ctx.household.primaryPhoneE164 ||
      ctx.sessionIdentifier === ctx.household.primaryEmail ||
      ctx.sessionIdentifier === primaryMember.phoneE164)
  ) {
    return true;
  }
  return false;
}

async function resolveWeddingForGuestOrPlannerPreview(req: Request, slug: string) {
  const cleanSlug = slug.toLowerCase().trim();
  const cacheKey = `wed:slug:${cleanSlug}`;
  let wedding = await cacheGet<any>(cacheKey);
  if (!wedding) {
    wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (wedding && !wedding.isDemo && wedding.status !== 'draft') {
      await cacheSet(cacheKey, wedding, 15).catch(() => {});
    }
  }
  if (!wedding) return { wedding: null, isPlannerDemoPreview: false };

  if (wedding.isDemo || wedding.status === 'draft') {
    // Demo & Draft Guest Portals are 404 to the public, and render ONLY for a valid Planner session/preview.
    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
      allowLocalDevBypass: true,
    });
    if (!planner || !canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))) {
      return { wedding: null, isPlannerDemoPreview: false };
    }
    return { wedding, isPlannerDemoPreview: true };
  }

  return { wedding, isPlannerDemoPreview: false };
}

/**
 * 0. Token-Direct Slug Resolver (`GET /portal/resolve-token/:accessToken`):
 *    Allows direct `/g/<token>` links without requiring `slug` in the URL path.
 */
router.get('/portal/resolve-token/:accessToken', async (req: Request, res: Response) => {
  try {
    const accessToken = String(req.params.accessToken || '').trim();
    if (!accessToken) {
      return res.status(400).json({ error: 'Token required.' });
    }
    const household = await getHouseholdModel()
      .findOne({ accessToken })
      .select('_id weddingId agencyId householdName')
      .lean();
    if (!household) {
      return res.status(404).json({ error: 'Invitation link not found.' });
    }
    const wedding = await getWeddingModelDef()
      .findById(household.weddingId)
      .select('_id agencyId subdomainSlug isDemo status title')
      .lean();
    if (!wedding) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }
    if (wedding.isDemo || wedding.status === 'draft') {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
        allowLocalDevBypass: true,
      });
      if (!planner || !canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))) {
        return res.status(404).json({ error: 'Invitation link not found.' });
      }
    }
    return res.json({
      slug: wedding.subdomainSlug,
      weddingId: String(wedding._id),
      householdId: String(household._id),
      householdName: household.householdName,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/**
 * 1. Opening Guest Portal (`weds.tharo.tech/<slug>/g/<householdToken>`):
 *    Zero Login Wall for invitation card; namespaced `wed_sid_<weddingId>` HttpOnly cookie
 *    automatically unlocks private room/driver/RSVP edits without repeated OTP prompts.
 */
router.get('/portal/:slug/g/:accessToken/hero-media-refresh', weddingPublicPortalLimiter, async (req: Request, res: Response) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Wedding portal not found.' });

    const household = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
      .select('_id functionGroupId inviteTierId members.invitedCeremonyIds rsvpStatus')
      .lean();
    if (!household) return res.status(404).json({ error: 'Household invite link not found.' });

    const ceremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id })
      .select('_id isPrivate')
      .sort({ sortOrder: 1 })
      .lean();
    const hero = await resolveInviteHeroForHousehold({
      wedding,
      ceremonies: ceremonies as any[],
      household,
      isPublicNeutral: household.rsvpStatus !== 'pending',
    });
    return res.json({ hero, expiresInSeconds: hero.expiresInSeconds });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/portal/:slug/g/:accessToken', async (req: Request, res: Response) => {
  res.setHeader('Referrer-Policy', 'no-referrer');
  try {
    const { wedding, isPlannerDemoPreview } = await resolveWeddingForGuestOrPlannerPreview(
      req,
      String(req.params.slug)
    );
    if (!wedding) {
      return res.status(404).json({ error: 'Wedding portal not found.' });
    }

    const Household = getHouseholdModel();
    const household = await Household.findOne({
      weddingId: wedding._id,
      accessToken: String(req.params.accessToken),
    });
    if (!household) {
      return res.status(404).json({ error: 'Household invite link not found.' });
    }

    if (!isPlannerDemoPreview) {
      let dirty = false;
      if (household.inviteStatus === 'pending' || household.inviteStatus === 'sent') {
        household.inviteStatus = 'opened';
        dirty = true;
      }
      if (!household.inviteOpenedAt) {
        household.inviteOpenedAt = new Date();
        dirty = true;
      }
      household.inviteLinkClicks = (household.inviteLinkClicks || 0) + 1;
      dirty = true;
      if (dirty) await household.save();
    }

    const session = isPlannerDemoPreview
      ? null
      : await resolveGuestSessionFromRequest(req, String(wedding._id), String(household._id));
    const isVerifiedSession = Boolean(session) || isPlannerDemoPreview;

    const { activeLocale, uiScript } = resolveActiveGuestLocale({
      cookieLocale: (req.query.locale as string) || req.cookies?.wed_locale,
      householdPreferredLocale: household.preferredLocale,
      weddingDefaultLocale: wedding.defaultLocale,
      enabledLocales: wedding.enabledLocales,
    });

    const inviteMedia =
      wedding.customInviteMedia?.status === 'published' ? wedding.customInviteMedia : null;

    // Strictly enforce Option A Auto-General Switch post-RSVP whenever unauthenticated:
    // scrubs all family names, member lists, RSVP answers, rooms, drivers & private ceremonies.
    if (!isVerifiedSession && household.rsvpStatus !== 'pending') {
      const [ceremoniesForHero, guestCoupleStory, guestRoyalHaveliMedia] = await Promise.all([
        getCeremonyModel().find({ weddingId: wedding._id }).select('_id isPrivate').sort({ sortOrder: 1 }).lean(),
        resolveSignedCoupleStory(wedding, {
          onlyWhenEnabled: true,
          forPublicGuest: true,
        }),
        resolveSignedRoyalHaveliMedia(wedding, { forPublicGuest: true }),
      ]);
      const neutralHero = await resolveInviteHeroForHousehold({
        wedding,
        ceremonies: ceremoniesForHero as any[],
        isPublicNeutral: true,
      });
      const neutralToneCopy = resolveWeddingToneCopy(wedding, activeLocale, {
        salutation: '',
        householdName: '',
      });
      return res.json({
        accessMode: 'post_rsvp_auto_general',
        pendingRsvpAllowed: false,
        isPostRsvpAutoGeneral: true,
        isVerifiedSession: false,
        isPlannerDemoPreview: false,
        momentsEnabled: false,
        hero: neutralHero,
        rsvpFieldPolicy: null,
        activeLocale,
        uiScript,
        enabledLocales: wedding.enabledLocales,
        wedding: {
          id: String(wedding._id),
          title: wedding.title,
          coupleNames: wedding.coupleNames,
          parentsNames: wedding.parentsNames || null,
          weddingMode: wedding.weddingMode || 'destination',
          community: wedding.community || 'hindu',
          venueName: wedding.venueName || '',
          venueMapUrl: wedding.venueMapUrl || '',
          startDate: wedding.startDate,
          endDate: wedding.endDate,
          venueCity: wedding.venueCity,
          venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
          venueSetting: wedding.venueSetting || 'city_banquet',
          sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
          themePresetKey: wedding.themePresetKey,
          themeConfirmedByHost: Boolean(wedding.themeConfirmedByHost),
          customCrestUrl: wedding.customCrestUrl || '',
          customCoverBannerUrl: wedding.customCoverBannerUrl || '',
          customPaletteOverrides: wedding.customPaletteOverrides || null,
          helpdeskContacts: [],
          officialAlbumUrl:
            wedding.lifecycleStatus === 'completed' ? wedding.officialAlbumUrl || null : null,
          officialAlbumLabel:
            wedding.lifecycleStatus === 'completed' ? wedding.officialAlbumLabel || null : null,
          galleryRetentionDays: wedding.galleryRetentionDays ?? 45,
          galleryPurgeScheduledFor: wedding.retentionState?.galleryPurgeScheduledFor || null,
          allowCrewWatermarkedIdView: undefined,
          aiOcrEnabled: wedding.aiOcrEnabled !== false,
          status: wedding.status,
          lifecycleStatus: wedding.lifecycleStatus || 'active',
          customInviteMedia: inviteMedia,
          rsvpConfig: resolveEffectiveRsvpConfigForWedding(wedding),
          functionGroups: readWeddingFunctionGroups(wedding),
          royalHaveliMedia: guestRoyalHaveliMedia,
          royalHaveliEtiquette: (wedding as any).royalHaveliEtiquette || null,
          ...(guestCoupleStory ? { coupleStory: guestCoupleStory } : {}),
        },
        toneCopy: neutralToneCopy,
        household: null,
        recipientMember: null,
        pendingMembers: [],
        hasPrivateCeremoniesCount: 0,
        ceremonyView: null,
      });
    }

    const rawCeremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id })
      .sort({ sortOrder: 1 })
      .lean();
    const ceremonies = filterCeremoniesForHousehold(rawCeremonies as any[], household);

    const ceremonyView = await resolvePortalCeremonyStateForHousehold(
      wedding,
      ceremonies as any,
      household
    );
    const resolvedHero = await resolveInviteHeroForHousehold({
      wedding,
      ceremonies: rawCeremonies as any[],
      household,
    });
    const rsvpFieldPolicy =
      household.rsvpStatus === 'pending' || isVerifiedSession
        ? buildRsvpFieldPolicy(wedding, household)
        : null;

    const toneCopy = resolveWeddingToneCopy(wedding, activeLocale, {
      salutation: household.salutation,
      householdName: household.householdName,
    });

    const seatState = computeEffectiveSeatState(household);

    // Pre-OTP `/g/<accessToken>` hides private ceremonies until OTP verified.
    // When `rsvpConfig.hidePrivateVenuesUntilRsvp` is ON, private ceremonies stay hidden
    // until the verified household has confirmed RSVP as well.
    const requireConfirmedForPrivate = Boolean(wedding?.rsvpConfig?.hidePrivateVenuesUntilRsvp);
    const { hasHouseholdAttendedCeremony } = await import('../utils/weddingStatusCanonical');
    const canRevealPrivateCeremony = (c: any): boolean => {
      if (!c?.isPrivate) return true;
      if (!isVerifiedSession) return false;
      if (!requireConfirmedForPrivate) return true;
      return hasHouseholdAttendedCeremony(household, String(c._id));
    };
    const publicVisibleCeremonies = (ceremonyView.visibleCeremonies || []).filter(canRevealPrivateCeremony);
    const hasPrivateCeremoniesCount = (ceremonyView.visibleCeremonies || []).filter(
      (c: any) => !canRevealPrivateCeremony(c)
    ).length;
    const publicOngoing =
      !ceremonyView.ongoingCeremony || canRevealPrivateCeremony(ceremonyView.ongoingCeremony)
        ? ceremonyView.ongoingCeremony
        : null;
    const publicUpNext =
      !ceremonyView.upNextCeremony || canRevealPrivateCeremony(ceremonyView.upNextCeremony)
        ? ceremonyView.upNextCeremony
        : null;
    const [guestCoupleStory, guestRoyalHaveliMedia, guestCeremonyMediaMap] = await Promise.all([
      resolveSignedCoupleStory(wedding, {
        onlyWhenEnabled: true,
        forPublicGuest: true,
      }),
      resolveSignedRoyalHaveliMedia(wedding, { forPublicGuest: true }),
      resolveSignedCeremonyMediaMap(publicVisibleCeremonies as any[]),
    ]);
    const decoratedPublicCeremonies = (publicVisibleCeremonies || []).map((c: any) => ({
      ...c,
      mediaUrls: guestCeremonyMediaMap[String(c._id)] || [],
    }));

    // Multi-Head Recipient Resolution (`?m=<memberId>` strictly scoped to this household's members)
    const mParam = typeof req.query.m === 'string' ? req.query.m.trim() : '';
    const membersArr = Array.isArray(household.members) ? household.members : [];
    const primaryFallbackMember =
      membersArr.find((m: any, idx: number) => isMemberPrimaryInHousehold(household, m, idx)) ||
      membersArr[0] ||
      null;
    const matchedRecipientMember =
      (mParam ? membersArr.find((m: any) => String(m._id) === mParam) : null) ||
      primaryFallbackMember;
    const recipientMember = matchedRecipientMember
      ? {
          memberId: String(matchedRecipientMember._id),
          fullName: matchedRecipientMember.fullName,
          salutation: matchedRecipientMember.salutation || household.salutation || '',
        }
      : null;

    const publicCeremonyIdSet = new Set(
      (publicVisibleCeremonies || []).map((c: any) => String(c._id))
    );
    const pendingMembers = !isVerifiedSession
      ? membersArr.map((m: any, idx: number) => ({
          memberId: String(m._id),
          fullName: m.fullName,
          salutation: m.salutation || 'Ji',
          ageGroup: m.ageGroup || 'adult',
          isPrimary: isMemberPrimaryInHousehold(household, m, idx),
          invitedCeremonyIds: Array.isArray(m.invitedCeremonyIds)
            ? m.invitedCeremonyIds
                .map((id: any) => String(id))
                .filter((cid: string) => publicCeremonyIdSet.has(cid))
            : [],
        }))
      : undefined;

    // Public / Pending / Verified Invite Card Payload
    const accessMode = isVerifiedSession ? 'verified_session' : 'pending_open';
    const publicInvitePayload = {
      accessMode,
      pendingRsvpAllowed: !isVerifiedSession && household.rsvpStatus === 'pending',
      isPostRsvpAutoGeneral: false,
      isVerifiedSession,
      isPlannerDemoPreview,
      momentsEnabled: false,
      hero: resolvedHero,
      rsvpFieldPolicy,
      activeLocale,
      uiScript,
      enabledLocales: wedding.enabledLocales,
      wedding: {
        id: String(wedding._id),
        title: wedding.title,
        coupleNames: wedding.coupleNames,
        parentsNames: wedding.parentsNames || null,
        weddingMode: wedding.weddingMode || 'destination',
        community: wedding.community || 'hindu',
        venueName: wedding.venueName || '',
        venueMapUrl: wedding.venueMapUrl || '',
        startDate: wedding.startDate,
        endDate: wedding.endDate,
        venueCity: wedding.venueCity,
        venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
        venueSetting: wedding.venueSetting || 'city_banquet',
        sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
        themePresetKey: wedding.themePresetKey,
        themeConfirmedByHost: Boolean(wedding.themeConfirmedByHost),
        customCrestUrl: wedding.customCrestUrl || '',
        customCoverBannerUrl: wedding.customCoverBannerUrl || '',
        customPaletteOverrides: wedding.customPaletteOverrides || null,
        hospitalityDeskPhoneE164: isVerifiedSession ? wedding.hospitalityDeskPhoneE164 : undefined,
        hospitalityDirectory: isVerifiedSession ? wedding.hospitalityDirectory || null : null,
        helpdeskContacts: isVerifiedSession
          ? (wedding.helpdeskContacts || []).filter((c: any) => c?.enabled !== false)
          : [],
        weddingGuideItems: isVerifiedSession ? wedding.weddingGuideItems || [] : [],
        maskSensitiveIds: wedding.maskSensitiveIds !== false,
        privacyContactEmail: isVerifiedSession ? wedding.privacyContactEmail || '' : undefined,
        privacyContactPhoneE164: isVerifiedSession ? wedding.privacyContactPhoneE164 || '' : undefined,
        officialAlbumUrl:
          isVerifiedSession || wedding.lifecycleStatus === 'completed'
            ? wedding.officialAlbumUrl || null
            : null,
        officialAlbumLabel:
          isVerifiedSession || wedding.lifecycleStatus === 'completed'
            ? wedding.officialAlbumLabel || null
            : null,
        galleryRetentionDays: wedding.galleryRetentionDays ?? 45,
        galleryPurgeScheduledFor: wedding.retentionState?.galleryPurgeScheduledFor || null,
        allowCrewWatermarkedIdView: undefined,
        aiOcrEnabled: wedding.aiOcrEnabled !== false,
        status: wedding.status,
        lifecycleStatus: wedding.lifecycleStatus || 'active',
        customInviteMedia: inviteMedia,
        rsvpConfig: resolveEffectiveRsvpConfigForWedding(wedding),
        functionGroups: readWeddingFunctionGroups(wedding),
        royalHaveliMedia: guestRoyalHaveliMedia,
        royalHaveliEtiquette: (wedding as any).royalHaveliEtiquette || null,
        ...(guestCoupleStory ? { coupleStory: guestCoupleStory } : {}),
      },
      toneCopy,
      recipientMember,
      ...(pendingMembers ? { pendingMembers } : {}),
      hasPrivateCeremoniesCount,
      household: {
        id: String(household._id),
        householdName: household.householdName,
        salutation: household.salutation,
        functionGroupId: readHouseholdFunctionGroupId(household) || undefined,
        inviteScope: household.inviteScope || 'sahparivar',
        customGreetingSuffix: household.customGreetingSuffix,
        invitedSeatCap: seatState.invitedSeatCap,
        effectiveSeatCap: seatState.effectiveSeatCap,
        familyLinkLocked: Boolean(household.familyLinkLocked),
        unclaimedSlotCount: seatState.unclaimedSlots.length,
        rsvpStatus: household.rsvpStatus,
        memberCount: household.members.length,
        __v: typeof household.__v === 'number' ? household.__v : 0,
        ...(isVerifiedSession
          ? {
              primaryPhoneMasked: household.primaryPhoneE164.replace(/.(?=.{4})/g, '*'),
              rsvpSubmittedByName: household.rsvpSubmittedByName || undefined,
              songRequest: household.songRequest || '',
              sangeetPerformanceOptIn: Boolean(household.sangeetPerformanceOptIn),
              sangeetPerformanceNote: household.sangeetPerformanceNote || '',
              declineBlessingNote: household.declineBlessingNote || '',
              guestOrigin: household.guestOrigin || 'outstation',
              needsRoom: household.needsRoom || 'unknown',
              needsPickup: household.needsPickup || 'unknown',
              earlyArrivalRequested: Boolean(household.earlyArrivalRequested),
              lateCheckoutRequested: Boolean(household.lateCheckoutRequested),
            }
          : {}),
      },
      ceremonyView: {
        phaseMode: ceremonyView.phaseMode,
        activeThemeTokens: ceremonyView.activeThemeTokens,
        ongoingCeremony: publicOngoing,
        upNextCeremony: publicUpNext,
        delayBannerMinutes: ceremonyView.delayBannerMinutes,
        ceremonyPrivacyApplied: ceremonyView.ceremonyPrivacyApplied,
        visibleCeremonies: decoratedPublicCeremonies,
      },
    };

    if (!isVerifiedSession) {
      return res.json(publicInvitePayload);
    }

    // Verified Portal Payload (auto-unlocked via persistent HttpOnly cookie!)
    const [publishedRooms, pickupBatches] = await Promise.all([
      getRoomModel()
        .find({
          weddingId: wedding._id,
          assignedHouseholdId: household._id,
          visibility: { $in: ['published', 'checked_in'] }, // Strict Reveal Lock enforcement!
        })
        .select('hotelName wing floor roomNumber roomType extraBedCount hamperPlaced hamperStatus visibility')
        .lean(),
      getTravelBatchModel()
        .find({
          weddingId: wedding._id,
          'memberStops.householdId': household._id,
        })
        .select(
          'batchLabel direction vehicleLabel vehiclePlate driverName driverPhoneE164 pickupGate status windowStart memberStops.householdId memberStops.memberName memberStops.paxCount'
        )
        .lean(),
    ]);

    const guestUpdates = await buildGuestUpdatesFeed({
      weddingId: String(wedding._id),
      household,
      ceremonies: publicVisibleCeremonies as any,
      room: (publishedRooms as any[])[0] || null,
    });

    return res.json({
      ...publicInvitePayload,
      unlockedDetails: {
        familyInviteCode:
          household.inviteScope === 'individual' || household.inviteScope === 'named_only'
            ? null
            : household.familyInviteCode,
        momentsViewerCode: null,
        inviteScope: household.inviteScope || 'sahparivar',
        invitedSeatCap: seatState.invitedSeatCap,
        effectiveSeatCap: seatState.effectiveSeatCap,
        maxMembersCap: seatState.invitedSeatCap,
        familyLinkLocked: Boolean(household.familyLinkLocked),
        isPrimarySession: isSessionPrimaryOrPrivileged({
          role: session?.role || (isPlannerDemoPreview ? 'PLANNER' : 'GUEST'),
          isPlannerDemoPreview,
          household,
          sessionMemberId: session?.memberId,
          sessionIdentifier: session?.verifiedIdentifier,
        }),
        members: household.members.map((m: any, idx: number) => sanitizeMemberForGuest(household, m, idx)),
        publishedRooms,
        pickupBatches: sanitizePickupBatchesForGuest(pickupBatches as any[], household._id),
        btsFeed: [],
        guestUpdates,
        games: [],
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * 2. Clicking "No, Unable to Attend" -> ZERO OTP barrier, clean 1-tap decline + optional blessing note.
 */
router.post('/portal/:slug/g/:accessToken/decline', async (req: Request, res: Response) => {
  if (rejectPreviewMutation(req, res)) return;
  try {
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Not found.' });

    const household = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
      .lean();
    if (!household) return res.status(404).json({ error: 'Invite link not found.' });

    const [scoped, planner] = await Promise.all([
      resolveGuestSessionFromRequest(req, String(wedding._id), String(household._id)),
      resolvePlannerSessionFromRequest(req, String(wedding._id), {
        allowPreviewToken: false,
      }),
    ]);
    const isPlannerOwner = Boolean(
      planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    const isVerified = Boolean(scoped || isPlannerOwner);

    if (!isVerified && household.rsvpStatus !== 'pending') {
      return res.status(409).json({
        error: 'This family has already responded to the invitation. Please verify via OTP to update RSVP.',
        code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
      });
    }

    const updated = await submitGuestRsvp({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      householdId: String(household._id),
      mode: 'declined',
      requirePendingStatus: !isVerified,
      declineBlessingNote: req.body?.blessingNote,
      source: 'portal',
    });

    if (!isVerified) {
      res.clearCookie(
        getWeddingSessionCookieName(String(wedding._id)),
        buildClearCookieOptions(req)
      );
    }

    return res.json({ rsvpStatus: updated.rsvpStatus, declineBlessingNote: updated.declineBlessingNote });
  } catch (err: any) {
    return res
      .status(err.status || 400)
      .json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * 3. Clicking "Yes, Attending" -> Request OTP + Verify OTP to issue persistent HttpOnly session cookie.
 */
router.post('/portal/:slug/g/:accessToken/request-otp', weddingOtpRequestLimiter, async (req: Request, res: Response) => {
  if (rejectPreviewMutation(req, res)) return;
  try {
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Not found.' });

    const household = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
      .lean();
    if (!household) return res.status(404).json({ error: 'Invite link not found.' });

    const identifierType = req.body.identifierType === 'email' ? 'email' : 'phone';
    const identifier = String(
      req.body.identifier ||
        (identifierType === 'email' ? household.primaryEmail : household.primaryPhoneE164) ||
        ''
    );

    const out = await requestWeddingOtp({
      purpose: 'guest_rsvp',
      identifier,
      identifierType,
      weddingId: String(wedding._id),
      householdId: String(household._id),
    });

    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/portal/:slug/g/:accessToken/verify-otp', weddingOtpVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const out = await verifyGuestOtpAndIssueSession({
      challengeId: String(req.body.challengeId),
      code: String(req.body.code),
      expectedPurpose: 'guest_rsvp',
      userAgent: req.headers['user-agent'],
    });
    res.cookie(out.cookieName, out.rawSessionToken, buildFirstPartyCookieOptions(out.expiresAt, req));
    return res.json({ verified: true, cookieName: out.cookieName, expiresAt: out.expiresAt, householdId: out.householdId });
  } catch (err: any) {
    return res.status(err.status || 401).json({ error: err.message });
  }
});

/**
 * 4. Bare Subdomain Lookup Fallback (`<slug>.tharo.tech` without `/g/<token>`):
 *    Prompts phone/email lookup + OTP to resolve household and issue persistent cookie.
 */
router.post('/portal/:slug/lookup/request-otp', weddingOtpRequestLimiter, async (req: Request, res: Response) => {
  if (rejectPreviewMutation(req, res)) return;
  try {
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Not found.' });

    const out = await requestWeddingOtp({
      purpose: 'guest_lookup',
      identifier: String(req.body.identifier),
      identifierType: req.body.identifierType === 'email' ? 'email' : 'phone',
      weddingId: String(wedding._id),
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/portal/:slug/lookup/verify-otp', weddingOtpVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const out = await verifyGuestOtpAndIssueSession({
      challengeId: String(req.body.challengeId),
      code: String(req.body.code),
      expectedPurpose: 'guest_lookup',
      userAgent: req.headers['user-agent'],
    });
    res.cookie(out.cookieName, out.rawSessionToken, buildFirstPartyCookieOptions(out.expiresAt, req));
    return res.json({
      verified: true,
      cookieName: out.cookieName,
      redirectPath: `/g/${out.householdAccessToken}`,
      accessToken: out.householdAccessToken,
      expiresAt: out.expiresAt,
    });
  } catch (err: any) {
    return res.status(err.status || 401).json({ error: err.message });
  }
});

/**
 * Middleware verifying persistent `wed_sid_<weddingId>` cookie for protected Guest mutations.
 */
async function requireVerifiedGuest(req: Request, res: Response): Promise<{ wedding: any; household: any } | null> {
  const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found.' });
    return null;
  }

  const household = await getHouseholdModel().findOne({
    weddingId: wedding._id,
    accessToken: String(req.params.accessToken),
  });
  if (!household) {
    res.status(404).json({ error: 'Household not found.' });
    return null;
  }

  const session = await resolveGuestSessionFromRequest(
    req,
    String(wedding._id),
    String(household._id)
  );
  if (!session) {
    res.status(401).json({ error: 'Please verify via OTP first.', code: 'GUEST_OTP_REQUIRED' });
    return null;
  }
  if (session.role === 'MOMENTS_VIEWER') {
    res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
    return null;
  }
  if (session.role === 'HOST') {
    res.status(403).json({
      error: 'Host preview sessions cannot modify another family’s guest record.',
      code: 'HOST_READ_ONLY_GUEST_PREVIEW',
    });
    return null;
  }

  return { wedding, household };
}

router.post(
  '/portal/:slug/g/:accessToken/rsvp',
  weddingPendingZeroOtpRsvpLimiter,
  async (req: Request, res: Response) => {
    if (rejectPreviewMutation(req, res)) return;
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const household = await getHouseholdModel().findOne({
      weddingId: wedding._id,
      accessToken: String(req.params.accessToken),
    });
    if (!household) return res.status(404).json({ error: 'Household not found.' });

    const [session, planner] = await Promise.all([
      resolveGuestSessionFromRequest(req, String(wedding._id), String(household._id)),
      resolvePlannerSessionFromRequest(req, String(wedding._id), { allowPreviewToken: false }),
    ]);

    if (session?.role === 'MOMENTS_VIEWER') {
      return res.status(403).json({
        error: 'Virtual Moments passes provide read-only highlights only.',
        code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
      });
    }
    if (session?.role === 'HOST') {
      return res.status(403).json({
        error: 'Host preview sessions cannot modify another family’s guest record.',
        code: 'HOST_READ_ONLY_GUEST_PREVIEW',
      });
    }

    const isPlannerOwner = Boolean(
      planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    const isVerified = Boolean(session || isPlannerOwner);

    if (!isVerified && household.rsvpStatus !== 'pending') {
      return res.status(409).json({
        error:
          "Your family's RSVP has already been submitted. Please verify with your mobile number to view or update it.",
        code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
      });
    }

    if (!isVerified && req.body?.confirmedIdentity !== true) {
      return res.status(400).json({
        error: 'Please confirm your identity before submitting this RSVP.',
        code: 'IDENTITY_CONFIRMATION_REQUIRED',
      });
    }

    const allowedMemberIds = new Set(
      (household.members || []).map((m: any) => String(m._id))
    );
    const cleanSubmittedByMemberId =
      typeof req.body?.submittedByMemberId === 'string' &&
      allowedMemberIds.has(req.body.submittedByMemberId.trim())
        ? req.body.submittedByMemberId.trim()
        : session?.memberId && allowedMemberIds.has(String(session.memberId))
          ? String(session.memberId)
          : undefined;

    if (!isVerified && Array.isArray(req.body?.memberUpdates)) {
      for (const mu of req.body.memberUpdates) {
        if (!mu || !allowedMemberIds.has(String(mu.memberId || ''))) {
          return res.status(403).json({
            error: 'Invalid household member reference for pending RSVP.',
            code: 'INVALID_MEMBER_SCOPE',
          });
        }
      }
    }

    const rawPendingTickets = Array.isArray(req.body?.pendingTickets)
      ? req.body.pendingTickets.slice(0, 4)
      : [];
    const expectedTicketPrefix = `wedding/${String(wedding.agencyId)}/${String(wedding._id)}/private-sensitive/travel_ticket/`;
    const cleanPendingTickets: Array<{
      storageKey: string;
      fileName: string;
      mimeType: string;
      direction: 'arrival' | 'departure' | 'roundtrip';
    }> = [];
    for (const pt of rawPendingTickets) {
      const cleanKey = String(pt?.storageKey || '').trim();
      if (!cleanKey || !cleanKey.startsWith(expectedTicketPrefix) || cleanKey.includes('..')) {
        return res.status(400).json({
          error: 'Invalid travel ticket upload reference.',
          code: 'INVALID_STORAGE_KEY',
        });
      }
      cleanPendingTickets.push({
        storageKey: cleanKey,
        fileName: String(pt?.fileName || 'travel-ticket.pdf').trim().slice(0, 180),
        mimeType: String(pt?.mimeType || 'application/pdf').trim().slice(0, 120),
        direction: ['arrival', 'departure', 'roundtrip'].includes(String(pt?.direction || ''))
          ? pt.direction
          : 'arrival',
      });
    }

    try {
      if (cleanPendingTickets.length > 0) {
        await claimPendingGuestUploadKeys({
          agencyId: String(wedding.agencyId),
          weddingId: String(wedding._id),
          householdId: String(household._id),
          keys: cleanPendingTickets.map((t) => ({
            storageKey: t.storageKey,
            expectedCategories: ['travel_ticket' as const],
          })),
        });
      }

      const updated = await submitGuestRsvp({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId: String(household._id),
        mode: ['attending', 'maybe', 'declined', 'preserve'].includes(String(req.body.mode || ''))
          ? req.body.mode
          : 'attending',
        expectedVersion: req.body.expectedVersion,
        requirePendingStatus: !isVerified,
        deferRsvpUpdatedEvent: cleanPendingTickets.length > 0,
        submittedByMemberId: cleanSubmittedByMemberId,
        declineBlessingNote: req.body.declineBlessingNote,
        songRequest: req.body.songRequest,
        sangeetPerformanceOptIn: req.body.sangeetPerformanceOptIn,
        sangeetPerformanceNote: req.body.sangeetPerformanceNote,
        guestOrigin: req.body.guestOrigin,
        needsRoom: req.body.needsRoom,
        needsPickup: req.body.needsPickup,
        earlyArrivalRequested: req.body.earlyArrivalRequested,
        lateCheckoutRequested: req.body.lateCheckoutRequested,
        importantNotes: req.body.importantNotes,
        sectionNotes: req.body.sectionNotes,
        wheelchairNeeded: req.body.wheelchairNeeded,
        cribNeeded: req.body.cribNeeded,
        stayNeeded: req.body.stayNeeded,
        beverageSelections: req.body.beverageSelections,
        customQuestionAnswers: req.body.customQuestionAnswers,
        memberUpdates: req.body.memberUpdates,
        applyFirstTravelToAllMembers: req.body.applyFirstTravelToAllMembers,
        source: 'portal',
      });

      if (cleanPendingTickets.length > 0) {
        const memberObjectIds = (updated.members || []).map((m: any) => m._id);
        const ticketDocs = cleanPendingTickets.map((t) => ({
          _id: new Types.ObjectId(),
          storageKey: t.storageKey,
          fileName: t.fileName,
          mimeType: t.mimeType,
          direction: t.direction,
          appliesToMemberIds: memberObjectIds,
          uploadedAt: new Date(),
          uploadedByRole: 'guest' as const,
          sourceChannel: 'portal' as const,
        }));
        const withTickets = await getHouseholdModel().findByIdAndUpdate(
          updated._id,
          { $push: { ticketAttachments: { $each: ticketDocs } } },
          { new: true }
        );
        await markPendingUploadsAttached(cleanPendingTickets.map((t) => t.storageKey)).catch(() => null);
        await emitHouseholdRsvpUpdatedEvent(withTickets || updated, 0, 'portal');
      }

      if (isVerified) {
        return res.json({
          ok: true,
          zeroOtpSubmitted: false,
          household: updated,
          version: updated.__v,
          newVersion: updated.__v,
        });
      }

      // Strictly ZERO persistent session cookie on zero-OTP submit — clear only this wedding's guest cookie!
      res.clearCookie(
        getWeddingSessionCookieName(String(wedding._id)),
        buildClearCookieOptions(req)
      );
      // Return only a safe one-time in-memory confirmation receipt (zero phones/IDs/private venues).
      const ceremonies = await getCeremonyModel()
        .find({ weddingId: wedding._id, isPrivate: { $ne: true } })
        .select('_id title')
        .sort({ sortOrder: 1 })
        .lean();
      const attendingCeremonySet = new Set<string>();
      let attendingMemberCount = 0;
      for (const m of updated.members || []) {
        const hasAtt = (m.ceremonyRsvps || []).some((cr: any) => cr.status === 'attending');
        if (hasAtt) attendingMemberCount += 1;
        for (const cr of m.ceremonyRsvps || []) {
          if (cr.status === 'attending') attendingCeremonySet.add(String(cr.ceremonyId));
        }
      }
      const attendingCeremonyTitles = ceremonies
        .filter((c: any) => attendingCeremonySet.has(String(c._id)))
        .map((c: any) => String(c.title));

      return res.json({
        ok: true,
        zeroOtpSubmitted: true,
        rsvpStatus: updated.rsvpStatus,
        version: updated.__v,
        newVersion: updated.__v,
        household: {
          _id: String(updated._id),
          householdName: updated.householdName,
          rsvpStatus: updated.rsvpStatus,
          rsvpSubmittedByName: updated.rsvpSubmittedByName || undefined,
          songRequest: updated.songRequest || '',
          declineBlessingNote: updated.declineBlessingNote || '',
          __v: updated.__v,
        },
        receipt: {
          householdName: updated.householdName,
          submittedByMemberName: updated.rsvpSubmittedByName || undefined,
          rsvpStatus: updated.rsvpStatus,
          attendingMemberCount,
          attendingCeremonyTitles,
          songRequest: updated.songRequest || '',
          declineBlessingNote: updated.declineBlessingNote || '',
        },
      });
    } catch (err: any) {
      return res
        .status(err.status || 400)
        .json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
  }
);

/**
 * Write-Only Pending ID Upload Presign & Commit (Option 1):
 * Strictly allowed ONLY while `household.rsvpStatus === 'pending'` (or with verified session),
 * requires DPDP consent, validates MIME/size, and NEVER returns previously stored keys or URLs.
 */
router.post(
  '/portal/:slug/g/:accessToken/pending-id-upload-url',
  weddingPendingIdUploadLimiter,
  async (req: Request, res: Response) => {
    if (rejectPreviewMutation(req, res)) return;
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const household = await getHouseholdModel().findOne({
      weddingId: wedding._id,
      accessToken: String(req.params.accessToken),
    });
    if (!household) return res.status(404).json({ error: 'Household not found.' });

    const session = await resolveGuestSessionFromRequest(
      req,
      String(wedding._id),
      String(household._id)
    );
    if (!session && household.rsvpStatus !== 'pending') {
      return res.status(409).json({
        error: 'This RSVP has already been submitted. Please verify via mobile OTP to upload IDs.',
        code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
      });
    }
    if (!session && !buildRsvpFieldPolicy(wedding, household).requireIdProofForOutstation) {
      return res.status(403).json({
        error: 'ID proof upload is not required for this household before OTP verification.',
        code: 'ID_PROOF_NOT_REQUIRED_FOR_HOUSEHOLD',
      });
    }

    const mimeType = String(req.body?.mimeType || 'image/jpeg').trim().toLowerCase();
    const shouldMask = wedding.maskSensitiveIds !== false;
    if (shouldMask && mimeType === 'application/pdf') {
      return res.status(400).json({
        error:
          'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.',
        code: 'ID_PDF_REQUIRES_RASTERIZED_IMAGE',
      });
    }
    const allowedMimes = shouldMask
      ? new Set(['image/jpeg', 'image/png', 'image/webp'])
      : new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    if (!allowedMimes.has(mimeType)) {
      return res.status(400).json({
        error: 'Only JPG, PNG, WebP, or PDF documents are supported for Check-In ID upload.',
        code: 'INVALID_ID_MIME_TYPE',
      });
    }
    const sizeBytes =
      req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined;
    if (sizeBytes !== undefined && (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > 8 * 1024 * 1024)) {
      return res.status(400).json({
        error: 'Document file must be smaller than 8 MB.',
        code: 'INVALID_ID_FILE_SIZE',
      });
    }

    try {
      const signed = await issuePresignedUploadUrl({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId: String(household._id),
        category: 'id_doc',
        fileName: String(req.body?.fileName || 'checkin-id.jpg').slice(0, 120),
        mimeType,
        fileSizeBytes: sizeBytes,
      });
      return res.json(signed);
    } catch (err: any) {
      return res
        .status(err.status || 400)
        .json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
  }
);

router.post(
  '/portal/:slug/g/:accessToken/pending-member-docs',
  weddingPendingIdUploadLimiter,
  async (req: Request, res: Response) => {
    if (rejectPreviewMutation(req, res)) return;
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const household = await getHouseholdModel().findOne({
      weddingId: wedding._id,
      accessToken: String(req.params.accessToken),
    });
    if (!household) return res.status(404).json({ error: 'Household not found.' });

    const session = await resolveGuestSessionFromRequest(
      req,
      String(wedding._id),
      String(household._id)
    );
    if (!session && household.rsvpStatus !== 'pending') {
      return res.status(409).json({
        error: 'This RSVP has already been submitted. Please verify via mobile OTP to attach IDs.',
        code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
      });
    }
    if (!session && !buildRsvpFieldPolicy(wedding, household).requireIdProofForOutstation) {
      return res.status(403).json({
        error: 'ID proof upload is not required for this household before OTP verification.',
        code: 'ID_PROOF_NOT_REQUIRED_FOR_HOUSEHOLD',
      });
    }

    const { memberId, idDocKey, idDocumentType, consentAccepted } = req.body || {};
    const member = household.members.find((m: any) => String(m._id) === String(memberId));
    if (!member) return res.status(404).json({ error: 'Member not found.' });
    if (!idDocKey) return res.status(400).json({ error: 'Document key is required.' });
    if (consentAccepted !== true) {
      return res.status(400).json({
        error: 'Explicit DPDP check-in consent is required before saving an ID document.',
        code: 'DPDP_CONSENT_REQUIRED',
      });
    }

    const expectedPrefix = `wedding/${String(wedding.agencyId)}/${String(wedding._id)}/private-sensitive/id_doc/`;
    const cleanKey = String(idDocKey);
    if (!cleanKey.startsWith(expectedPrefix) || cleanKey.includes('..')) {
      return res.status(400).json({
        error: 'Invalid ID document storage key.',
        code: 'INVALID_STORAGE_KEY',
      });
    }
    if (wedding.maskSensitiveIds !== false && cleanKey.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({
        error:
          'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.',
        code: 'ID_PDF_REQUIRES_RASTERIZED_IMAGE',
      });
    }

    try {
      await claimPendingGuestUploadKeys({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId: String(household._id),
        keys: [{ storageKey: cleanKey, expectedCategories: ['id_doc'] }],
      });
    } catch (claimErr: any) {
      return res.status(claimErr.status || 403).json({
        error: claimErr.message,
        ...(claimErr.code ? { code: claimErr.code } : {}),
      });
    }

    if (member.idDocKey && member.idDocKey !== cleanKey) {
      await getStorageAdapter().deleteObject(member.idDocKey).catch(() => {});
    }
    member.idDocKey = cleanKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = (
      ALLOWED_ID_DOC_TYPES.has(String(idDocumentType || ''))
        ? String(idDocumentType)
        : 'aadhaar_masked'
    ) as any;
    member.idConsentAcceptedAt = new Date();
    member.idConsentVersion = 'dpdp-2025-v1';
    member.idConsentPurpose = 'hotel_checkin';
    await household.save();
    await markPendingUploadsAttached([cleanKey]);

    // Write-only response: returns zero keys or URLs pre-OTP
    return res.json({
      ok: true,
      memberId: String(member._id),
      hasIdDoc: true,
      idDocumentType: member.idDocumentType,
    });
  }
);

/**
 * Write-Only Pending Travel Ticket Upload & Auto-Fill OCR Preview (Pre-OTP RSVP):
 * Strictly scoped to `household.rsvpStatus === 'pending'` (or active verified guest session),
 * validates MIME (JPG/PNG/WebP/PDF) & 8 MB size, and returns zero stored family files pre-OTP.
 */
router.post(
  '/portal/:slug/g/:accessToken/pending-ticket-upload-url',
  weddingPendingIdUploadLimiter,
  async (req: Request, res: Response) => {
    if (rejectPreviewMutation(req, res)) return;
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const household = await getHouseholdModel().findOne({
      weddingId: wedding._id,
      accessToken: String(req.params.accessToken),
    });
    if (!household) return res.status(404).json({ error: 'Household not found.' });

    const session = await resolveGuestSessionFromRequest(
      req,
      String(wedding._id),
      String(household._id)
    );
    if (!session && household.rsvpStatus !== 'pending') {
      return res.status(409).json({
        error: 'This RSVP has already been submitted. Please verify via mobile OTP to upload travel tickets.',
        code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
      });
    }
    const policy = buildRsvpFieldPolicy(wedding, household);
    if (!session && !policy.allowTicketUploadInRsvp) {
      return res.status(403).json({
        error: 'Travel ticket upload is disabled in this invitation configuration.',
        code: 'TICKET_UPLOAD_DISABLED',
      });
    }

    const mimeType = String(req.body?.mimeType || 'application/pdf').trim().toLowerCase();
    const allowedMimes = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
    if (!allowedMimes.has(mimeType)) {
      return res.status(400).json({
        error: 'Only JPG, PNG, WebP images or PDF tickets up to 8 MB are supported.',
        code: 'INVALID_TICKET_MIME_TYPE',
      });
    }
    const sizeBytes =
      req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined;
    if (sizeBytes !== undefined && (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > 8 * 1024 * 1024)) {
      return res.status(400).json({
        error: 'Ticket file must be smaller than 8 MB.',
        code: 'INVALID_TICKET_FILE_SIZE',
      });
    }

    try {
      const signed = await issuePresignedUploadUrl({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        householdId: String(household._id),
        category: 'travel_ticket',
        fileName: String(req.body?.fileName || 'travel-ticket.pdf').slice(0, 120),
        mimeType,
        fileSizeBytes: sizeBytes,
      });
      return res.json(signed);
    } catch (err: any) {
      return res
        .status(err.status || 400)
        .json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
  }
);

router.post(
  '/portal/:slug/g/:accessToken/pending-ticket-ocr-preview',
  weddingPendingIdUploadLimiter,
  async (req: Request, res: Response) => {
    if (rejectPreviewMutation(req, res)) return;
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    if (wedding.aiOcrEnabled === false) {
      return res.status(403).json({
        error: 'Smart ticket auto-fill is disabled for this wedding.',
        code: 'OCR_DISABLED',
      });
    }

    const household = await getHouseholdModel().findOne({
      weddingId: wedding._id,
      accessToken: String(req.params.accessToken),
    });
    if (!household) return res.status(404).json({ error: 'Household not found.' });

    const session = await resolveGuestSessionFromRequest(
      req,
      String(wedding._id),
      String(household._id)
    );
    if (!session && household.rsvpStatus !== 'pending') {
      return res.status(409).json({
        error: 'This RSVP has already been submitted. Please verify via mobile OTP to scan tickets.',
        code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
      });
    }

    try {
      const out = await previewPortalTicketOcr({
        wedding,
        household,
        storageKey: String(req.body?.storageKey || '').trim(),
        fileName: typeof req.body?.fileName === 'string' ? req.body.fileName : undefined,
        mimeType: typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined,
      });
      return res.json(out);
    } catch (err: any) {
      return res.status(err.status || 400).json({
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
      });
    }
  }
);

router.post('/portal/:slug/g/:accessToken/upload-url', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  try {
    const category = req.body.category === 'id_doc' || req.body.category === 'travel_ticket'
      ? req.body.category
      : 'guest_cam';

    const signed = await issuePresignedUploadUrl({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      category,
      fileName: req.body.fileName || 'guest-upload.jpg',
      mimeType: req.body.mimeType || 'image/jpeg',
      fileSizeBytes:
        req.body.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.json(signed);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/portal/:slug/g/:accessToken/member-docs', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  const { memberId, idDocKey, idDocumentType, consentAccepted } = req.body || {};
  const member = ctx.household.members.find((m: any) => String(m._id) === String(memberId));
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  if (idDocKey) {
    if (consentAccepted !== true) {
      return res.status(400).json({
        error: 'Explicit DPDP check-in consent is required before saving an ID document.',
        code: 'DPDP_CONSENT_REQUIRED',
      });
    }
    const expectedPrefix = `wedding/${String(ctx.wedding.agencyId)}/${String(ctx.wedding._id)}/private-sensitive/id_doc/`;
    const cleanKey = String(idDocKey);
    if (!cleanKey.startsWith(expectedPrefix) || cleanKey.includes('..')) {
      return res.status(400).json({
        error: 'Invalid ID document storage key.',
        code: 'INVALID_STORAGE_KEY',
      });
    }
    if (ctx.wedding.maskSensitiveIds !== false && cleanKey.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({
        error:
          'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.',
        code: 'ID_PDF_REQUIRES_RASTERIZED_IMAGE',
      });
    }
    try {
      await claimPendingGuestUploadKeys({
        agencyId: String(ctx.wedding.agencyId),
        weddingId: String(ctx.wedding._id),
        householdId: String(ctx.household._id),
        keys: [{ storageKey: cleanKey, expectedCategories: ['id_doc'] }],
      });
    } catch (claimErr: any) {
      return res.status(claimErr.status || 403).json({
        error: claimErr.message,
        ...(claimErr.code ? { code: claimErr.code } : {}),
      });
    }
    if (member.idDocKey && member.idDocKey !== cleanKey) {
      await getStorageAdapter().deleteObject(member.idDocKey).catch(() => {});
    }
    member.idDocKey = cleanKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = (
      ALLOWED_ID_DOC_TYPES.has(String(idDocumentType || ''))
        ? String(idDocumentType)
        : 'aadhaar_masked'
    ) as any;
    member.idConsentAcceptedAt = new Date();
    member.idConsentVersion = 'dpdp-2025-v1';
    member.idConsentPurpose = 'hotel_checkin';
  }
  await ctx.household.save();
  if (idDocKey) {
    await markPendingUploadsAttached([String(idDocKey)]);
  }
  return res.json({
    ok: true,
    memberId: String(member._id),
    hasIdDoc: Boolean(member.idDocKey),
    idDocumentType: member.idDocumentType || null,
    idDocUploadedAt: member.idDocUploadedAt || null,
  });
});

router.get('/portal/:slug/g/:accessToken/calendar.ics', async (req: Request, res: Response) => {
  const { wedding, isPlannerDemoPreview } = await resolveWeddingForGuestOrPlannerPreview(
    req,
    String(req.params.slug)
  );
  if (!wedding) return res.status(404).json({ error: 'Not found.' });

  const household = await getHouseholdModel()
    .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
    .lean();
  if (!household) return res.status(404).json({ error: 'Invite not found.' });

  const [session, planner] = await Promise.all([
    resolveGuestSessionFromRequest(req, String(wedding._id), String(household._id)),
    resolvePlannerSessionFromRequest(req, String(wedding._id)),
  ]);
  const isAuthorizedPlanner = Boolean(
    isPlannerDemoPreview ||
      (planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)))
  );
  const isVerifiedCalendarViewer = Boolean(session || isAuthorizedPlanner);

  const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();
  const state = await resolvePortalCeremonyStateForHousehold(
    wedding,
    ceremonies as any,
    household as any
  );

  const requireConfirmedForPrivateCal = Boolean(wedding?.rsvpConfig?.hidePrivateVenuesUntilRsvp);
  const { hasHouseholdAttendedCeremony } = await import('../utils/weddingStatusCanonical');
  const exportedCeremonies = (state.visibleCeremonies || []).filter((c: any) => {
    if (!c?.isPrivate) return true;
    if (!isVerifiedCalendarViewer) return false;
    if (!requireConfirmedForPrivateCal) return true;
    return hasHouseholdAttendedCeremony(household, String(c._id));
  });
  const canRevealPrivateCal =
    isVerifiedCalendarViewer &&
    (!requireConfirmedForPrivateCal || exportedCeremonies.some((c: any) => Boolean(c?.isPrivate)));

  const attendingOnly = req.query.attendingOnly === '1' || req.query.attendingOnly === 'true';
  const ics = buildHouseholdIcsCalendar(wedding, exportedCeremonies, {
    household: household as any,
    attendingOnly,
    hidePrivateVenueDetails: !canRevealPrivateCal,
  });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${wedding.subdomainSlug}-schedule.ics"`);
  return res.send(ics);
});

router.get('/portal/:slug/g/:accessToken/events/stream', async (req: Request, res: Response) => {
  const { wedding, isPlannerDemoPreview } = await resolveWeddingForGuestOrPlannerPreview(
    req,
    String(req.params.slug)
  );
  if (!wedding) return res.status(404).json({ error: 'Not found.' });

  const household = await getHouseholdModel()
    .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
    .select('_id')
    .lean();
  if (!household) return res.status(404).json({ error: 'Invite not found.' });

  // Security guard: Require verified guest session or agency planner session before attaching SSE stream
  const session = await resolveGuestSessionFromRequest(
    req,
    String(wedding._id),
    String(household._id)
  );
  const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
  const isPlannerOwner = Boolean(
    isPlannerDemoPreview ||
      (planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)))
  );
  if (!session && !isPlannerOwner) {
    return res.status(401).json({
      error: 'Please verify via OTP before connecting to live ceremony updates.',
      code: 'GUEST_OTP_REQUIRED',
    });
  }

  const pubChannel = `wed:${String(wedding._id)}:guests_public`;
  const hhChannel = `wed:${String(wedding._id)}:household:${String(household._id)}`;
  const writeSseFrame = (payload: any) => {
    if (payload?.eventId) res.write(`id: ${payload.eventId}\n`);
    res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ weddingId: String(wedding._id), householdId: String(household._id) })}\n\n`);

  const lastEventId =
    (typeof req.headers['last-event-id'] === 'string' && req.headers['last-event-id']) ||
    (typeof req.query.lastEventId === 'string' && req.query.lastEventId) ||
    null;
  if (lastEventId) {
    const [missedPub, missedHh] = await Promise.all([
      replayWeddingSseEvents(pubChannel, lastEventId),
      replayWeddingSseEvents(hhChannel, lastEventId),
    ]);
    const combined = [...missedPub, ...missedHh].sort((a, b) =>
      String(a.eventId || '').localeCompare(String(b.eventId || ''))
    );
    for (const ev of combined) {
      writeSseFrame(ev);
    }
  }

  const unsubPub = subscribeWeddingSse(pubChannel, writeSseFrame);
  const unsubHh = subscribeWeddingSse(hhChannel, writeSseFrame);
  const hb = setInterval(() => res.write(`: heartbeat ${Date.now()}\n\n`), 25000);
  req.on('close', () => {
    clearInterval(hb);
    unsubPub();
    unsubHh();
  });
});

/**
 * Resolves the authenticated Guest/Host/Planner-Preview household directly from
 * `wed_sid_<weddingId>` (or `wed_planner_sid` for Planner Preview) so `/<slug>/timetable`,
 * `/<slug>/my-stay`, and `/<slug>/moments` work cleanly without putting household tokens in URLs.
 */
async function resolveAuthenticatedPortalContext(req: Request, res: Response) {
  const { wedding, isPlannerDemoPreview } = await resolveWeddingForGuestOrPlannerPreview(
    req,
    String(req.params.slug)
  );
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found.' });
    return null;
  }

  const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
    allowLocalDevBypass: Boolean(wedding.isDemo || wedding.status === 'draft'),
  });
  const isAgencyPlanner = Boolean(
    isPlannerDemoPreview ||
      (planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)))
  );
  const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));

  if (!scoped && !isAgencyPlanner) {
    res.status(401).json({ error: 'Please sign in via OTP first.', code: 'GUEST_OTP_REQUIRED' });
    return null;
  }

  const queryHhId = typeof req.query.householdId === 'string' ? req.query.householdId.trim() : '';
  const explicitPlannerPreview = Boolean(isAgencyPlanner && queryHhId);

  const Household = getHouseholdModel();
  let household = null;
  if (!explicitPlannerPreview && scoped?.householdId) {
    household = await Household.findOne({ _id: scoped.householdId, weddingId: wedding._id });
  }
  if (!household && (isAgencyPlanner || isPlannerDemoPreview || scoped?.role === 'HOST')) {
    household = queryHhId
      ? await Household.findOne({ _id: queryHhId, weddingId: wedding._id })
      : await Household.findOne({ weddingId: wedding._id }).sort({ createdAt: 1 });
  }
  if (!household) {
    res.status(404).json({ error: 'No household linked to this session.' });
    return null;
  }

  const resolvedRole = explicitPlannerPreview
    ? 'PLANNER'
    : scoped?.role || (isAgencyPlanner ? 'PLANNER' : 'GUEST');
  const resolvedPreview =
    explicitPlannerPreview || (!scoped && (isPlannerDemoPreview || isAgencyPlanner));

  return {
    wedding,
    household,
    role: resolvedRole,
    isPlannerDemoPreview: resolvedPreview,
    sessionMemberId: scoped?.memberId,
    sessionIdentifier: scoped?.verifiedIdentifier,
  };
}

router.get('/portal/:slug/me/events/stream', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;

  const { wedding, household } = ctx;
  const pubChannel = `wed:${String(wedding._id)}:guests_public`;
  const hhChannel = `wed:${String(wedding._id)}:household:${String(household._id)}`;
  const writeSseFrame = (payload: any) => {
    if (payload?.eventId) res.write(`id: ${payload.eventId}\n`);
    res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(
    `event: connected\ndata: ${JSON.stringify({
      weddingId: String(wedding._id),
      householdId: String(household._id),
    })}\n\n`
  );

  const lastEventId =
    (typeof req.headers['last-event-id'] === 'string' && req.headers['last-event-id']) ||
    (typeof req.query.lastEventId === 'string' && req.query.lastEventId) ||
    null;
  if (lastEventId) {
    const [missedPub, missedHh] = await Promise.all([
      replayWeddingSseEvents(pubChannel, lastEventId),
      replayWeddingSseEvents(hhChannel, lastEventId),
    ]);
    const combined = [...missedPub, ...missedHh].sort((a, b) =>
      String(a.eventId || '').localeCompare(String(b.eventId || ''))
    );
    for (const ev of combined) {
      writeSseFrame(ev);
    }
  }

  const unsubPub = subscribeWeddingSse(pubChannel, writeSseFrame);
  const unsubHh = subscribeWeddingSse(hhChannel, writeSseFrame);
  const hb = setInterval(() => res.write(`: heartbeat ${Date.now()}\n\n`), 25000);
  req.on('close', () => {
    clearInterval(hb);
    unsubPub();
    unsubHh();
  });
});

router.get('/portal/:slug/me', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;

  const { wedding, household, role, isPlannerDemoPreview } = ctx;
  const effectiveRsvpConfig = resolveEffectiveRsvpConfigForWedding(wedding);
  const isMomentsViewer = role === 'MOMENTS_VIEWER';

  const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();
    const ceremonyViewRaw = isMomentsViewer
    ? {
        phaseMode: wedding.status === 'post_wedding' || wedding.status === 'archived' ? 'post_wedding' : 'pre_wedding',
        activeThemeTokens: wedding.baseThemeTokens,
        ongoingCeremony: null,
        upNextCeremony: null,
        visibleCeremonies: [],
        delayBannerMinutes: 0,
        ceremonyPrivacyApplied: true,
      }
    : await resolvePortalCeremonyStateForHousehold(wedding, ceremonies as any, household);

  // Enforce `rsvpConfig.hidePrivateVenuesUntilRsvp` identically on `/me` (no pre-RSVP leak).
  const requireConfirmedForPrivateMe = Boolean(wedding?.rsvpConfig?.hidePrivateVenuesUntilRsvp);
  const { hasHouseholdAttendedCeremony: hasAttendedMe } = await import('../utils/weddingStatusCanonical');
  const canRevealPrivateMe = (c: any): boolean => {
    if (!c?.isPrivate) return true;
    if (isMomentsViewer) return false;
    if (!requireConfirmedForPrivateMe) return true;
    return hasAttendedMe(household, String(c._id));
  };
  const ceremonyView = {
    ...ceremonyViewRaw,
    visibleCeremonies: (ceremonyViewRaw.visibleCeremonies || []).filter(canRevealPrivateMe),
    ongoingCeremony:
      !ceremonyViewRaw.ongoingCeremony || canRevealPrivateMe(ceremonyViewRaw.ongoingCeremony)
        ? ceremonyViewRaw.ongoingCeremony
        : null,
    upNextCeremony:
      !ceremonyViewRaw.upNextCeremony || canRevealPrivateMe(ceremonyViewRaw.upNextCeremony)
        ? ceremonyViewRaw.upNextCeremony
        : null,
    ceremonyPrivacyApplied:
      Boolean(ceremonyViewRaw.ceremonyPrivacyApplied) ||
      (ceremonyViewRaw.visibleCeremonies || []).some((c: any) => !canRevealPrivateMe(c)),
  };

  const { activeLocale, uiScript } = resolveActiveGuestLocale({
    cookieLocale: (req.query.locale as string) || req.cookies?.wed_locale,
    householdPreferredLocale: household.preferredLocale,
    weddingDefaultLocale: wedding.defaultLocale,
    enabledLocales: wedding.enabledLocales,
  });

  const toneCopy = resolveWeddingToneCopy(wedding, activeLocale, {
    salutation: household.salutation,
    householdName: household.householdName,
  });

  const invitedCeremonyIds = isMomentsViewer
    ? ceremonies.filter((c: any) => !c.isPrivate).map((c: any) => String(c._id))
    : Array.from(
        new Set(household.members.flatMap((m: any) => (m.invitedCeremonyIds || []).map(String)))
      );

  const [publishedRooms, pickupBatches] = await Promise.all([
    isMomentsViewer
      ? Promise.resolve([])
      : getRoomModel()
          .find({
            weddingId: wedding._id,
            assignedHouseholdId: household._id,
            visibility: { $in: ['published', 'checked_in', 'draft_assigned'] },
          })
          .select('hotelName wing floor roomNumber roomType extraBedCount hamperPlaced hamperStatus visibility')
          .lean(),
    isMomentsViewer
      ? Promise.resolve([])
      : getTravelBatchModel()
          .find({
            weddingId: wedding._id,
            'memberStops.householdId': household._id,
          })
          .select(
            'batchLabel direction vehicleLabel vehiclePlate driverName driverPhoneE164 pickupGate status windowStart memberStops.householdId memberStops.memberName memberStops.paxCount'
          )
          .lean(),
  ]);

  const blessingsFeed: any[] = [];
  const btsFeed: any[] = [];
  const games: any[] = [];
  const [meHero, meRsvpFieldPolicy] = await Promise.all([
    resolveInviteHeroForHousehold({
      wedding,
      ceremonies: ceremonies as any[],
      household,
      isPublicNeutral: isMomentsViewer,
    }),
    Promise.resolve(isMomentsViewer ? null : buildRsvpFieldPolicy(wedding, household)),
  ]);

  const effectiveScope = household.inviteScope || 'sahparivar';
  const seatState = computeEffectiveSeatState(household);
  const effectiveCap = seatState.invitedSeatCap;
  const isPrimarySession = isSessionPrimaryOrPrivileged(ctx);
  const hhFunctionGroupId = readHouseholdFunctionGroupId(household);
  const activeGroup = hhFunctionGroupId
    ? findWeddingFunctionGroupById(wedding, hhFunctionGroupId) || null
    : null;

  const isPhysicallyCheckedIn = (publishedRooms as any[]).some((r) => r.visibility === 'checked_in');
  const guestUpdates = isMomentsViewer
    ? []
    : await buildGuestUpdatesFeed({
        weddingId: String(wedding._id),
        household,
        ceremonies: ceremonyView.visibleCeremonies as any,
        room: (publishedRooms as any[])[0] || null,
      });
  const travelGateNotices = isMomentsViewer
    ? []
    : (ceremonyView.visibleCeremonies || [])
        .map((c: any) => {
          const gate = evaluateCeremonyGates({
            role,
            household: household as any,
            ceremony: c,
            stage: 'prep_t2h',
            gate3TravelFilterEnabled: effectiveRsvpConfig.gate3TravelFilterEnabled,
            transitBufferMinutes: effectiveRsvpConfig.transitBufferMinutes,
            minAttendanceWindowMinutes: effectiveRsvpConfig.minAttendanceWindowMinutes,
            isPhysicallyCheckedIn,
          });
          if (gate.eligible || gate.reason !== 'GATE3_ARRIVES_AFTER_CEREMONY') return null;
          return {
            ceremonyId: String(c._id),
            ceremonyTitle: c.title,
            startTime: c.startTime,
            reason: gate.reason,
            transitBufferMinutes: effectiveRsvpConfig.transitBufferMinutes ?? 45,
            message: `Your recorded arrival lands too close to or after ${c.title} (including ${
              effectiveRsvpConfig.transitBufferMinutes ?? 45
            } min venue transit), so automated prep reminders for this event are paused. Update your arrival timing below if your travel plan changed.`,
          };
        })
        .filter(Boolean);

  const [meCoupleStory, meRoyalHaveliMedia, meCeremonyMediaMap] = await Promise.all([
    resolveSignedCoupleStory(wedding, {
      onlyWhenEnabled: true,
      forPublicGuest: true,
    }),
    resolveSignedRoyalHaveliMedia(wedding, { forPublicGuest: true }),
    resolveSignedCeremonyMediaMap(ceremonyView.visibleCeremonies as any[]),
  ]);
  const decoratedCeremonyView = {
    ...ceremonyView,
    visibleCeremonies: (ceremonyView.visibleCeremonies || []).map((c: any) => ({
      ...c,
      mediaUrls: meCeremonyMediaMap[String(c._id)] || [],
    })),
  };

  return res.json({
    role,
    isMomentsViewer,
    momentsEnabled: false,
    hero: meHero,
    rsvpFieldPolicy: meRsvpFieldPolicy,
    travelGateNotices,
    isVerifiedSession: true,
    isPlannerDemoPreview,
    activeLocale,
    uiScript,
    enabledLocales: wedding.enabledLocales,
    wedding: {
      id: String(wedding._id),
      slug: wedding.subdomainSlug,
      title: wedding.title,
      lifecycleStatus: wedding.lifecycleStatus || 'active',
      venueSetting: wedding.venueSetting || 'city_banquet',
      sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
      customCrestUrl: wedding.customCrestUrl || '',
      customCoverBannerUrl: wedding.customCoverBannerUrl || '',
      customPaletteOverrides: wedding.customPaletteOverrides || null,
      coupleNames: wedding.coupleNames,
      parentsNames: wedding.parentsNames || null,
      weddingMode: wedding.weddingMode || 'destination',
      community: wedding.community || 'hindu',
      venueName: wedding.venueName || '',
      venueMapUrl: wedding.venueMapUrl || '',
      startDate: wedding.startDate,
      endDate: wedding.endDate,
      venueCity: wedding.venueCity,
      venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
      hospitalityDeskPhoneE164: isMomentsViewer ? undefined : wedding.hospitalityDeskPhoneE164,
      hospitalityDirectory: isMomentsViewer ? null : wedding.hospitalityDirectory || null,
      helpdeskContacts: isMomentsViewer
        ? []
        : (wedding.helpdeskContacts || []).filter((c: any) => c?.enabled !== false),
      weddingGuideItems: isMomentsViewer ? [] : wedding.weddingGuideItems || [],
      maskSensitiveIds: wedding.maskSensitiveIds !== false,
      privacyContactEmail: isMomentsViewer ? undefined : wedding.privacyContactEmail || '',
      privacyContactPhoneE164: isMomentsViewer ? undefined : wedding.privacyContactPhoneE164 || '',
      officialAlbumUrl: wedding.officialAlbumUrl || null,
      officialAlbumLabel: wedding.officialAlbumLabel || null,
      galleryRetentionDays: wedding.galleryRetentionDays ?? 45,
      galleryPurgeScheduledFor: wedding.retentionState?.galleryPurgeScheduledFor || null,
      themeConfirmedByHost: Boolean(wedding.themeConfirmedByHost),
      allowCrewWatermarkedIdView: undefined,
      aiOcrEnabled: wedding.aiOcrEnabled !== false,
      status: wedding.status,
      themePresetKey: wedding.themePresetKey,
      customInviteMedia: wedding.customInviteMedia?.status === 'published' ? wedding.customInviteMedia : null,
      rsvpConfig: effectiveRsvpConfig,
      functionGroups: readWeddingFunctionGroups(wedding),
      royalHaveliMedia: meRoyalHaveliMedia,
      royalHaveliEtiquette: (wedding as any).royalHaveliEtiquette || null,
      ...(meCoupleStory ? { coupleStory: meCoupleStory } : {}),
    },
    toneCopy,
    household: {
      id: String(household._id),
      householdName: household.householdName,
      salutation: household.salutation,
      guestOrigin: household.guestOrigin || 'outstation',
      songRequest: household.songRequest || '',
      importantNotes: household.importantNotes || '',
      sectionNotes: household.sectionNotes || {},
      wheelchairNeeded: Boolean(household.wheelchairNeeded),
      cribNeeded: Boolean(household.cribNeeded),
      earlyArrivalRequested: Boolean(household.earlyArrivalRequested),
      lateCheckoutRequested: Boolean(household.lateCheckoutRequested),
      accessToken: household.accessToken,
      familyInviteCode:
        isMomentsViewer || effectiveScope === 'individual' || effectiveScope === 'named_only'
          ? null
          : household.familyInviteCode,
      momentsViewerCode:
        effectiveRsvpConfig.allowMomentsViewerSharing ? household.momentsViewerCode : null,
      functionGroupId: hhFunctionGroupId || undefined,
      functionGroup: activeGroup,
      inviteScope: effectiveScope,
      customGreetingSuffix: household.customGreetingSuffix,
      invitedSeatCap: effectiveCap,
      effectiveSeatCap: seatState.effectiveSeatCap,
      maxMembersCap: effectiveCap,
      familyLinkLocked: Boolean(household.familyLinkLocked),
      isPrimarySession,
      isIndividualGuest: Boolean(household.isIndividualGuest || effectiveScope === 'individual'),
      rsvpStatus: household.rsvpStatus,
      rsvpSubmittedByName: household.rsvpSubmittedByName || undefined,
      __v: typeof household.__v === 'number' ? household.__v : 0,
      memberCount: isMomentsViewer ? 0 : household.members.length,
      customTags: Array.isArray(household.customTags) ? household.customTags : [],
    },
    ceremonyView: decoratedCeremonyView,
    unlockedDetails: {
      familyInviteCode:
        isMomentsViewer || effectiveScope === 'individual' || effectiveScope === 'named_only'
          ? null
          : household.familyInviteCode,
      momentsViewerCode: null,
      inviteScope: effectiveScope,
      invitedSeatCap: effectiveCap,
      effectiveSeatCap: seatState.effectiveSeatCap,
      maxMembersCap: effectiveCap,
      familyLinkLocked: Boolean(household.familyLinkLocked),
      isPrimarySession,
      isIndividualGuest: Boolean(household.isIndividualGuest || effectiveScope === 'individual'),
      members: isMomentsViewer
        ? []
        : household.members.map((m: any, idx: number) => sanitizeMemberForGuest(household, m, idx)),
      ticketAttachments: isMomentsViewer ? [] : sanitizeTicketAttachmentsForGuest(household),
      ocrAutoAppliedItems: isMomentsViewer
        ? []
        : (household.ocrReviewQueue || [])
            .filter((i: any) => i.status === 'auto_applied')
            .map((i: any) => ({
              _id: String(i._id),
              kind: i.kind,
              confidence: i.confidence,
              fileName: i.fileName,
              extractedTicket: i.extractedTicket || null,
              extractedId: i.extractedId || null,
              createdAt: i.createdAt,
            })),
      publishedRooms,
      pickupBatches: sanitizePickupBatchesForGuest(pickupBatches as any[], household._id),
      btsFeed,
      blessingsFeed,
      guestUpdates,
      games,
    },
  });
});

/**
 * Gate-1-Filtered In-Portal Guest Updates (`GET /api/wedding/guest/portal/:slug/me/updates`)
 */
router.get('/portal/:slug/me/updates', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') return res.json({ updates: [] });

  const [ceremonies, publishedRooms] = await Promise.all([
    getCeremonyModel().find({ weddingId: ctx.wedding._id }).sort({ sortOrder: 1 }).lean(),
    getRoomModel()
      .find({
        weddingId: ctx.wedding._id,
        assignedHouseholdId: ctx.household._id,
        visibility: { $in: ['published', 'checked_in'] },
      })
      .select('hotelName wing floor roomNumber visibility updatedAt')
      .lean(),
  ]);
  const cerView = await resolvePortalCeremonyStateForHousehold(
    ctx.wedding,
    ceremonies as any,
    ctx.household
  );
  const updates = await buildGuestUpdatesFeed({
    weddingId: String(ctx.wedding._id),
    household: ctx.household,
    ceremonies: cerView.visibleCeremonies as any,
    room: (publishedRooms as any[])[0] || null,
  });
  return res.json({ updates });
});

/**
 * Guest Request +1 / Extra Seat (`POST /api/wedding/guest/portal/:slug/me/extra-seat-request`)
 * Submits a bounded extra-seat request into HostGuestRequest for Planner/Host approval.
 */
router.post('/portal/:slug/me/extra-seat-request', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments passes cannot request physical event seats.' });
  }
  const effectiveCfg = resolveEffectiveRsvpConfigForWedding(ctx.wedding);
  if (effectiveCfg.allowPlusOneRequests === false) {
    return res.status(403).json({
      error: 'Extra seat (+1) requests are disabled for this celebration.',
      code: 'PLUS_ONE_REQUESTS_DISABLED',
    });
  }

  const guestName = String(req.body?.guestName || '').trim().slice(0, 100);
  const requestedExtraSeats = Math.min(4, Math.max(1, Number(req.body?.requestedExtraSeats) || 1));
  const note = String(req.body?.note || '').trim().slice(0, 300);
  if (!guestName) {
    return res.status(400).json({ error: 'Please enter the additional guest name.' });
  }

  const HostGuestRequest = getHostGuestRequestModel();
  const existingPending = await HostGuestRequest.countDocuments({
    weddingId: ctx.wedding._id,
    targetHouseholdId: ctx.household._id,
    requestType: 'extra_seat',
    status: 'pending_review',
  });
  if (existingPending >= 3) {
    return res.status(429).json({
      error: 'You already have pending extra-seat requests awaiting approval from the wedding planners.',
    });
  }

  const created = await HostGuestRequest.create({
    agencyId: ctx.wedding.agencyId,
    weddingId: ctx.wedding._id,
    requestType: 'extra_seat',
    targetHouseholdId: ctx.household._id,
    submittedByUserId: ctx.household._id,
    submittedByName: ctx.household.householdName,
    householdName: ctx.household.householdName,
    salutation: ctx.household.salutation || 'Dear',
    side: ctx.household.side || 'both',
    primaryPhoneE164: ctx.household.primaryPhoneE164,
    estimatedSeats: requestedExtraSeats,
    memberNames: [guestName],
    notes: note || `Requested +${requestedExtraSeats} additional seat (${guestName}) from Guest Portal`,
    status: 'pending_review',
  });

  await emitWeddingDomainEvent({
    agencyId: String(ctx.wedding.agencyId),
    weddingId: String(ctx.wedding._id),
    eventName: 'host.guest_request_created',
    audience: 'planner',
    data: {
      requestId: String(created._id),
      requestType: 'extra_seat',
      householdName: ctx.household.householdName,
      requestedExtraSeats,
    },
    activity: {
      actorRole: 'guest',
      actorName: ctx.household.householdName,
      summary: `${ctx.household.householdName} requested +${requestedExtraSeats} seat (${guestName})`,
      entityType: 'household',
      entityId: String(ctx.household._id),
      hostVisible: true,
    },
  });

  return res.status(201).json({ request: created });
});

function assertGuestWriteAllowed(
  ctx: NonNullable<Awaited<ReturnType<typeof resolveAuthenticatedPortalContext>>>,
  res: Response
): boolean {
  if (ctx.role === 'MOMENTS_VIEWER') {
    res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
    return false;
  }
  if (ctx.role === 'HOST') {
    res.status(403).json({
      error: 'Host preview sessions cannot modify guest records.',
      code: 'HOST_READ_ONLY_GUEST_PREVIEW',
    });
    return false;
  }
  if (ctx.isPlannerDemoPreview) {
    res.status(403).json({
      error: 'Planner preview mode is read-only. Sign in as a guest to test edits.',
      code: 'PREVIEW_READ_ONLY',
    });
    return false;
  }
  return true;
}

router.post('/portal/:slug/me/rsvp', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  try {
    const rawMode = String(req.body.mode || '').trim();
    const hasMemberCeremonyUpdates =
      Array.isArray(req.body.memberUpdates) &&
      req.body.memberUpdates.some(
        (mu: any) =>
          mu?.allInvitedAttending ||
          (Array.isArray(mu?.ceremonyRsvps) && mu.ceremonyRsvps.length > 0) ||
          Array.isArray(mu?.attendingCeremonyIds) ||
          Array.isArray(mu?.maybeCeremonyIds)
      );
    const hasTravelOrStayFields =
      req.body.needsRoom !== undefined ||
      req.body.needsPickup !== undefined ||
      req.body.stayNeeded !== undefined ||
      req.body.earlyArrivalRequested !== undefined ||
      req.body.lateCheckoutRequested !== undefined ||
      (Array.isArray(req.body.memberUpdates) &&
        req.body.memberUpdates.some(
          (mu: any) => Boolean(mu?.travelLeg) || (Array.isArray(mu?.travelLegs) && mu.travelLegs.length > 0)
        ));
    const effectiveMode: 'attending' | 'maybe' | 'declined' | 'preserve' = [
      'attending',
      'maybe',
      'declined',
      'preserve',
    ].includes(rawMode)
      ? (rawMode as any)
      : !hasMemberCeremonyUpdates && hasTravelOrStayFields
      ? 'preserve'
      : 'attending';

    const updated = await submitGuestRsvp({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      mode: effectiveMode,
      expectedVersion: req.body.expectedVersion,
      submittedByMemberId: ctx.sessionMemberId ? String(ctx.sessionMemberId) : undefined,
      declineBlessingNote: req.body.declineBlessingNote,
      songRequest: req.body.songRequest,
      sangeetPerformanceOptIn: req.body.sangeetPerformanceOptIn,
      sangeetPerformanceNote: req.body.sangeetPerformanceNote,
      guestOrigin: req.body.guestOrigin,
      needsRoom: req.body.needsRoom,
      needsPickup: req.body.needsPickup,
      earlyArrivalRequested: req.body.earlyArrivalRequested,
      lateCheckoutRequested: req.body.lateCheckoutRequested,
      importantNotes: req.body.importantNotes,
      sectionNotes: req.body.sectionNotes,
      wheelchairNeeded: req.body.wheelchairNeeded,
      cribNeeded: req.body.cribNeeded,
      stayNeeded: req.body.stayNeeded,
      beverageSelections: req.body.beverageSelections,
      customQuestionAnswers: req.body.customQuestionAnswers,
      memberUpdates: req.body.memberUpdates,
      applyFirstTravelToAllMembers: req.body.applyFirstTravelToAllMembers,
      source: 'portal',
    });
    return res.json({ household: updated });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/portal/:slug/me/upload-url', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  try {
    const category =
      req.body.category === 'id_doc' || req.body.category === 'travel_ticket'
        ? req.body.category
        : 'guest_cam';
    const signed = await issuePresignedUploadUrl({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      category,
      fileName: req.body.fileName || 'guest-upload.jpg',
      mimeType: req.body.mimeType || 'image/jpeg',
      fileSizeBytes:
        req.body.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.json(signed);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/portal/:slug/me/member-docs', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  const { memberId, idDocKey, idDocumentType, consentAccepted, ticketStorageKey } = req.body || {};
  const member =
    ctx.household.members.find((m: any) => String(m._id) === String(memberId)) ||
    ctx.household.members[0];
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  const keysToClaim: Array<{ storageKey: string; expectedCategories: Array<'id_doc' | 'travel_ticket'> }> = [];
  let cleanIdKey = '';
  let cleanTicketKey = '';

  if (idDocKey) {
    if (consentAccepted !== true) {
      return res.status(400).json({
        error: 'Explicit DPDP check-in consent is required before saving an ID document.',
        code: 'DPDP_CONSENT_REQUIRED',
      });
    }
    const expectedIdPrefix = `wedding/${String(ctx.wedding.agencyId)}/${String(ctx.wedding._id)}/private-sensitive/id_doc/`;
    cleanIdKey = String(idDocKey);
    if (!cleanIdKey.startsWith(expectedIdPrefix) || cleanIdKey.includes('..')) {
      return res.status(400).json({
        error: 'Invalid ID document storage key.',
        code: 'INVALID_STORAGE_KEY',
      });
    }
    if (ctx.wedding.maskSensitiveIds !== false && cleanIdKey.toLowerCase().endsWith('.pdf')) {
      return res.status(400).json({
        error:
          'Please upload a clear photo or screenshot (JPG/PNG/WebP) of the ID so sensitive digits can be safely flat-masked.',
        code: 'ID_PDF_REQUIRES_RASTERIZED_IMAGE',
      });
    }
    keysToClaim.push({ storageKey: cleanIdKey, expectedCategories: ['id_doc'] });
  }
  if (ticketStorageKey) {
    const expectedTicketPrefix = `wedding/${String(ctx.wedding.agencyId)}/${String(ctx.wedding._id)}/private-sensitive/travel_ticket/`;
    cleanTicketKey = String(ticketStorageKey);
    if (!cleanTicketKey.startsWith(expectedTicketPrefix) || cleanTicketKey.includes('..')) {
      return res.status(400).json({
        error: 'Invalid travel ticket storage key.',
        code: 'INVALID_STORAGE_KEY',
      });
    }
    keysToClaim.push({ storageKey: cleanTicketKey, expectedCategories: ['travel_ticket'] });
  }

  if (keysToClaim.length > 0) {
    try {
      await claimPendingGuestUploadKeys({
        agencyId: String(ctx.wedding.agencyId),
        weddingId: String(ctx.wedding._id),
        householdId: String(ctx.household._id),
        keys: keysToClaim,
      });
    } catch (claimErr: any) {
      return res.status(claimErr.status || 403).json({
        error: claimErr.message,
        ...(claimErr.code ? { code: claimErr.code } : {}),
      });
    }
  }

  if (cleanIdKey) {
    if (member.idDocKey && member.idDocKey !== cleanIdKey) {
      await getStorageAdapter().deleteObject(member.idDocKey).catch(() => {});
    }
    member.idDocKey = cleanIdKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = ALLOWED_ID_DOC_TYPES.has(String(idDocumentType || ''))
      ? (String(idDocumentType) as any)
      : 'aadhaar_masked';
    member.idConsentAcceptedAt = new Date();
    member.idConsentVersion = 'dpdp-2025-v1';
    member.idConsentPurpose = 'hotel_checkin';
  }
  if (cleanTicketKey) {
    if (!member.travelLegs || member.travelLegs.length === 0) {
      member.travelLegs.push({
        _id: new Types.ObjectId(),
        direction: 'arrival',
        mode: 'flight',
        ticketStorageKey: cleanTicketKey,
        pickupStatus: 'pending',
      });
    } else {
      const oldTicket = member.travelLegs[0].ticketStorageKey;
      if (oldTicket && oldTicket !== cleanTicketKey) {
        await getStorageAdapter().deleteObject(oldTicket).catch(() => {});
      }
      member.travelLegs[0].ticketStorageKey = cleanTicketKey;
    }
  }
  await ctx.household.save();
  return res.json({
    ok: true,
    memberId: String(member._id),
    hasIdDoc: Boolean(member.idDocKey),
    idDocumentType: member.idDocumentType || null,
    idDocUploadedAt: member.idDocUploadedAt || null,
    idConsentAcceptedAt: member.idConsentAcceptedAt || null,
  });
});

/**
 * DPDP 1-Tap "Delete My ID Now" — permanently purges a family member's ID file & emits PII-free `ID_DOC_PURGED`.
 */
router.delete('/portal/:slug/me/member-docs/:memberId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  try {
    const out = await purgeMemberIdDocument({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      memberId: String(req.params.memberId),
      actorRole: ctx.role === 'PLANNER' ? 'planner' : 'guest',
      actorName: ctx.household.householdName,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Primary Member Unlink Phone — clears a non-primary member's phone and revokes their active GuestSession(s).
 */
router.post('/portal/:slug/me/members/:memberId/unlink', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  if (!isSessionPrimaryOrPrivileged(ctx)) {
    return res.status(403).json({
      error: 'Only the primary family invitee or planner can unlink family phones.',
      code: 'PRIMARY_MEMBER_REQUIRED',
    });
  }
  try {
    const out = await unlinkHouseholdMemberPhone({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      memberId: String(req.params.memberId),
      actorRole: ctx.role === 'PLANNER' ? 'planner' : ctx.role === 'HOST' ? 'host' : 'guest',
      actorName: ctx.household.householdName,
    });
    return res.json({
      ok: true,
      memberId: out.memberId,
      revokedSessions: out.revokedSessions,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Primary Member Lock/Unlock Family Link — prevents further phone claims on forwarded `/g/<accessToken>`.
 */
router.patch('/portal/:slug/me/family-link-lock', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  if (!isSessionPrimaryOrPrivileged(ctx)) {
    return res.status(403).json({
      error: 'Only the primary family invitee or planner can lock or unlock the family link.',
      code: 'PRIMARY_MEMBER_REQUIRED',
    });
  }
  try {
    const out = await toggleHouseholdFamilyLinkLock({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      locked: Boolean(req.body?.locked),
      actorRole: ctx.role === 'PLANNER' ? 'planner' : ctx.role === 'HOST' ? 'host' : 'guest',
      actorName: ctx.household.householdName,
    });
    return res.json({ ok: true, familyLinkLocked: out.familyLinkLocked });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

router.post('/portal/:slug/me/members', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;

  const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
  if (!fullName) {
    return res.status(400).json({ error: 'Please enter the family member name.' });
  }

  const effectiveScope = ctx.household.inviteScope || 'sahparivar';
  const seatCap = ctx.household.invitedSeatCap ?? ctx.household.maxMembersCap ?? 6;
  const effectiveCfg = resolveEffectiveRsvpConfigForWedding(ctx.wedding);
  if (effectiveScope !== 'sahparivar' && ctx.household.members.length >= seatCap) {
    return res.status(403).json({
      error: 'Seat limit reached',
      code: 'SEAT_LIMIT_REACHED',
      allowPlusOneRequests: effectiveCfg.allowPlusOneRequests !== false,
    });
  }
  if (ctx.household.members.length >= 30) {
    return res.status(403).json({ error: 'Maximum family size reached.', code: 'SEAT_LIMIT_REACHED' });
  }

  const countryIso = resolveCountryIso2(ctx.wedding.venueCountry);
  const rawPhone = String(req.body?.phoneE164 || req.body?.phone || '').trim();
  const normPhone = rawPhone ? normalizeToE164(rawPhone, countryIso) : null;
  if (rawPhone && !normPhone) {
    return res.status(400).json({ error: 'Please enter a valid mobile number with country code.' });
  }

  const parsedAge =
    req.body?.age !== undefined && req.body?.age !== '' && Number.isFinite(Number(req.body.age))
      ? Math.max(0, Math.min(120, Math.round(Number(req.body.age))))
      : undefined;
  const ageGroup = ['adult', 'child', 'elder'].includes(String(req.body?.ageGroup || ''))
    ? req.body.ageGroup
    : parsedAge !== undefined && parsedAge <= 12
    ? 'child'
    : parsedAge !== undefined && parsedAge >= 60
    ? 'elder'
    : 'adult';

  const baseCeremonyIds = ctx.household.members[0]?.invitedCeremonyIds || [];
  const defaultDiet = effectiveCfg.dietaryOptions.find((d) => d.enabled)?.label || 'Vegetarian';
  const newMember: any = {
    _id: new Types.ObjectId(),
    fullName,
    salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
    isPrimary: false,
    ...(normPhone ? { phoneE164: normPhone } : {}),
    ...(parsedAge !== undefined ? { age: parsedAge } : {}),
    ...(req.body?.relationLabel ? { relationLabel: String(req.body.relationLabel).trim().slice(0, 60) } : {}),
    whatsappRecipient:
      req.body?.whatsappRecipient !== undefined ? Boolean(req.body.whatsappRecipient) : Boolean(normPhone),
    ageGroup,
    joinSource: 'manual',
    invitedCeremonyIds: baseCeremonyIds,
    ceremonyRsvps: baseCeremonyIds.map((cid: any) => ({ ceremonyId: cid, status: 'pending' as const })),
    dietaryTags: Array.isArray(req.body?.dietaryTags) && req.body.dietaryTags.length > 0
      ? req.body.dietaryTags.map((t: any) => String(t).trim()).filter(Boolean)
      : [defaultDiet],
    accessibilityTags: ageGroup === 'elder' ? ['Lower Floor Assist'] : [],
    travelLegs: [],
  };

  ctx.household.members.push(newMember);
  if (effectiveScope === 'sahparivar' && ctx.household.members.length > (ctx.household.invitedSeatCap || 6)) {
    ctx.household.invitedSeatCap = Math.min(30, ctx.household.members.length);
    ctx.household.maxMembersCap = ctx.household.invitedSeatCap;
  }
  ctx.household.elderlyFlag = ctx.household.members.some((m: any) => m.ageGroup === 'elder');
  await ctx.household.save();

  await syncHouseholdRecipientsToContacts(
    {
      _id: ctx.wedding._id,
      agencyId: ctx.wedding.agencyId,
      title: ctx.wedding.title,
      isDemo: ctx.wedding.isDemo,
      venueCountry: ctx.wedding.venueCountry,
    },
    ctx.household.toObject()
  ).catch(() => null);

  await emitWeddingDomainEvent({
    agencyId: String(ctx.wedding.agencyId),
    weddingId: String(ctx.wedding._id),
    eventName: 'household.updated',
    audience: 'host',
    householdId: String(ctx.household._id),
    data: { householdId: String(ctx.household._id), memberId: String(newMember._id), action: 'member_added' },
  }).catch(() => null);

  const createdIdx = ctx.household.members.length - 1;
  return res.status(201).json({
    member: sanitizeMemberForGuest(ctx.household, ctx.household.members[createdIdx], createdIdx),
    members: ctx.household.members.map((m: any, idx: number) => sanitizeMemberForGuest(ctx.household, m, idx)),
  });
});

router.patch('/portal/:slug/me/members/:memberId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;

  const memberIdx = ctx.household.members.findIndex((m: any) => String(m._id) === String(req.params.memberId));
  if (memberIdx === -1) return res.status(404).json({ error: 'Family member not found.' });
  const member: any = ctx.household.members[memberIdx];

  const countryIso = resolveCountryIso2(ctx.wedding.venueCountry);
  if (req.body?.fullName !== undefined && String(req.body.fullName).trim()) {
    member.fullName = String(req.body.fullName).trim().slice(0, 120);
  }
  if (req.body?.relationLabel !== undefined) {
    member.relationLabel = String(req.body.relationLabel || '').trim().slice(0, 60) || undefined;
  }
  if (req.body?.age !== undefined) {
    if (req.body.age === null || req.body.age === '') {
      member.age = undefined;
    } else if (Number.isFinite(Number(req.body.age))) {
      member.age = Math.max(0, Math.min(120, Math.round(Number(req.body.age))));
    }
  }
  if (['adult', 'child', 'elder'].includes(String(req.body?.ageGroup || ''))) {
    member.ageGroup = req.body.ageGroup;
  }
  if (req.body?.whatsappRecipient !== undefined) {
    member.whatsappRecipient = Boolean(req.body.whatsappRecipient);
  }
  if (req.body?.phoneE164 !== undefined) {
    const raw = String(req.body.phoneE164 || '').trim();
    if (!raw) {
      if (!member.isPrimary) {
        member.phoneE164 = undefined;
        member.whatsappRecipient = false;
      }
    } else {
      const norm = normalizeToE164(raw, countryIso);
      if (!norm) return res.status(400).json({ error: 'Please enter a valid mobile number.' });
      member.phoneE164 = norm;
    }
  }
  if (Array.isArray(req.body?.dietaryTags)) {
    member.dietaryTags = req.body.dietaryTags.map((t: any) => String(t).trim()).filter(Boolean);
  }
  ctx.household.elderlyFlag = ctx.household.members.some((m: any) => m.ageGroup === 'elder');
  await ctx.household.save();

  await syncHouseholdRecipientsToContacts(
    {
      _id: ctx.wedding._id,
      agencyId: ctx.wedding.agencyId,
      title: ctx.wedding.title,
      isDemo: ctx.wedding.isDemo,
      venueCountry: ctx.wedding.venueCountry,
    },
    ctx.household.toObject()
  ).catch(() => null);

  await emitWeddingDomainEvent({
    agencyId: String(ctx.wedding.agencyId),
    weddingId: String(ctx.wedding._id),
    eventName: 'household.updated',
    audience: 'host',
    householdId: String(ctx.household._id),
    data: { householdId: String(ctx.household._id), memberId: String(member._id), action: 'member_updated' },
  }).catch(() => null);

  return res.json({
    member: sanitizeMemberForGuest(ctx.household, member, memberIdx),
    members: ctx.household.members.map((m: any, idx: number) => sanitizeMemberForGuest(ctx.household, m, idx)),
  });
});

router.delete('/portal/:slug/me/members/:memberId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  if (ctx.household.members.length <= 1) {
    return res.status(400).json({ error: 'At least one primary family member is required.' });
  }
  const idx = ctx.household.members.findIndex((m: any) => String(m._id) === String(req.params.memberId));
  if (idx === -1) return res.status(404).json({ error: 'Family member not found.' });

  const target = ctx.household.members[idx];
  if (isMemberPrimaryInHousehold(ctx.household, target, idx)) {
    return res.status(403).json({
      error: 'The primary invitee cannot be removed from the family pass.',
      code: 'CANNOT_REMOVE_PRIMARY_MEMBER',
    });
  }

  const [removed] = ctx.household.members.splice(idx, 1);
  if (removed?.idDocKey) {
    await getStorageAdapter().deleteObject(removed.idDocKey).catch(() => {});
  }
  if (Array.isArray(ctx.household.ticketAttachments)) {
    for (const att of ctx.household.ticketAttachments) {
      att.appliesToMemberIds = (att.appliesToMemberIds || []).filter(
        (id: any) => String(id) !== String(req.params.memberId)
      );
    }
  }
  ctx.household.elderlyFlag = ctx.household.members.some((m: any) => m.ageGroup === 'elder');
  await ctx.household.save();

  await emitWeddingDomainEvent({
    agencyId: String(ctx.wedding.agencyId),
    weddingId: String(ctx.wedding._id),
    eventName: 'household.updated',
    audience: 'host',
    householdId: String(ctx.household._id),
    data: { householdId: String(ctx.household._id), action: 'member_removed' },
  }).catch(() => null);

  return res.json({
    ok: true,
    members: ctx.household.members.map((m: any, i: number) => sanitizeMemberForGuest(ctx.household, m, i)),
  });
});

router.post('/portal/:slug/me/tickets/ocr-preview', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  if (ctx.wedding.aiOcrEnabled === false) {
    return res.status(403).json({
      error: 'Smart ticket auto-fill is disabled for this wedding.',
      code: 'OCR_DISABLED',
    });
  }
  try {
    let resolvedStorageKey = String(req.body?.storageKey || '').trim();
    let resolvedFileName = typeof req.body?.fileName === 'string' ? req.body.fileName : undefined;
    let resolvedMimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
    if (!resolvedStorageKey && req.body?.ticketId) {
      const att = (ctx.household.ticketAttachments || []).find(
        (t: any) => String(t._id) === String(req.body.ticketId)
      );
      if (!att?.storageKey) {
        return res.status(404).json({ error: 'Travel ticket not found.' });
      }
      resolvedStorageKey = att.storageKey;
      resolvedFileName = resolvedFileName || att.fileName;
      resolvedMimeType = resolvedMimeType || att.mimeType;
    }
    const out = await previewPortalTicketOcr({
      wedding: ctx.wedding,
      household: ctx.household,
      storageKey: resolvedStorageKey,
      fileName: resolvedFileName,
      mimeType: resolvedMimeType,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message,
      ...(err.code ? { code: err.code } : {}),
    });
  }
});

router.post('/portal/:slug/me/ocr/:itemId/undo', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  try {
    const out = await undoAutoAppliedOcrItem({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      itemId: String(req.params.itemId),
    });
    return res.json({ ok: true, item: out.item });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/portal/:slug/me/tickets', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;

  const storageKey = String(req.body?.storageKey || '').trim();
  const expectedPrefix = `wedding/${String(ctx.wedding.agencyId)}/${String(ctx.wedding._id)}/private-sensitive/travel_ticket/`;
  if (!storageKey.startsWith(expectedPrefix) || storageKey.includes('..')) {
    return res.status(400).json({ error: 'Invalid travel ticket storage key.', code: 'INVALID_STORAGE_KEY' });
  }
  try {
    await claimPendingGuestUploadKeys({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      keys: [{ storageKey, expectedCategories: ['travel_ticket'] }],
    });
  } catch (claimErr: any) {
    return res.status(claimErr.status || 403).json({
      error: claimErr.message,
      ...(claimErr.code ? { code: claimErr.code } : {}),
    });
  }

  const validMemberSet = new Set(ctx.household.members.map((m: any) => String(m._id)));
  const rawApplies = Array.isArray(req.body?.appliesToMemberIds) ? req.body.appliesToMemberIds : [];
  const appliesToMemberIds = rawApplies
    .map((id: any) => String(id))
    .filter((id: string) => validMemberSet.has(id))
    .map((id: string) => new Types.ObjectId(id));
  if (rawApplies.length > 0 && appliesToMemberIds.length === 0) {
    return res.status(400).json({ error: 'Selected family members were not found on your pass.' });
  }
  const finalMemberIds =
    appliesToMemberIds.length > 0
      ? appliesToMemberIds
      : ctx.household.members[0]?._id
      ? [ctx.household.members[0]._id]
      : [];

  const direction = ['arrival', 'departure', 'roundtrip'].includes(String(req.body?.direction || ''))
    ? req.body.direction
    : 'arrival';

  ctx.household.ticketAttachments = ctx.household.ticketAttachments || [];
  ctx.household.ticketAttachments.push({
    _id: new Types.ObjectId(),
    storageKey,
    fileName: String(req.body?.fileName || 'travel-ticket.pdf').trim().slice(0, 180),
    mimeType: String(req.body?.mimeType || 'application/pdf').trim().slice(0, 120),
    direction,
    appliesToMemberIds: finalMemberIds,
    uploadedAt: new Date(),
    uploadedByRole: 'guest',
  } as any);

  await ctx.household.save();
  await emitWeddingDomainEvent({
    agencyId: String(ctx.wedding.agencyId),
    weddingId: String(ctx.wedding._id),
    eventName: 'household.updated',
    audience: 'host',
    householdId: String(ctx.household._id),
    data: { householdId: String(ctx.household._id), action: 'ticket_attached' },
  }).catch(() => null);

  return res.status(201).json({
    ticketAttachments: sanitizeTicketAttachmentsForGuest(ctx.household),
  });
});

router.delete('/portal/:slug/me/tickets/:ticketId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;

  const list = ctx.household.ticketAttachments || [];
  const idx = list.findIndex((t: any) => String(t._id) === String(req.params.ticketId));
  if (idx === -1) return res.status(404).json({ error: 'Travel ticket not found.' });

  const [removed] = list.splice(idx, 1);
  if (removed?.storageKey) {
    await getStorageAdapter().deleteObject(removed.storageKey).catch(() => {});
  }
  ctx.household.ticketAttachments = list;
  await ctx.household.save();

  await emitWeddingDomainEvent({
    agencyId: String(ctx.wedding.agencyId),
    weddingId: String(ctx.wedding._id),
    eventName: 'household.updated',
    audience: 'host',
    householdId: String(ctx.household._id),
    data: { householdId: String(ctx.household._id), action: 'ticket_removed' },
  }).catch(() => null);

  return res.json({
    ok: true,
    ticketAttachments: sanitizeTicketAttachmentsForGuest(ctx.household),
  });
});

router.get('/portal/:slug/me/tickets/:ticketId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments passes cannot access travel tickets.' });
  }
  const att = (ctx.household.ticketAttachments || []).find(
    (t: any) => String(t._id) === String(req.params.ticketId)
  );
  if (!att?.storageKey) return res.status(404).json({ error: 'Travel ticket not found.' });
  const signedUrl = await getStorageAdapter().createPresignedDownloadUrl(
    att.storageKey,
    180,
    att.fileName
  );
  return res.json({
    url: signedUrl,
    fileName: att.fileName,
    mimeType: att.mimeType,
  });
});

router.get('/portal/:slug/me/calendar.ics', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Schedule export is restricted for Virtual Moments viewers.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
  }
  const ceremonies = await getCeremonyModel().find({ weddingId: ctx.wedding._id }).sort({ sortOrder: 1 }).lean();
  const state = await resolvePortalCeremonyStateForHousehold(
    ctx.wedding,
    ceremonies as any,
    ctx.household
  );
  // Enforce `hidePrivateVenuesUntilRsvp` on `/me/calendar.ics` identically to `/g/:accessToken/calendar.ics`.
  const requireConfirmedForPrivateIcs = Boolean(ctx.wedding?.rsvpConfig?.hidePrivateVenuesUntilRsvp);
  const { hasHouseholdAttendedCeremony: hasAttendedIcs } = await import('../utils/weddingStatusCanonical');
  const icsCeremonies = (state.visibleCeremonies || []).filter((c: any) => {
    if (!c?.isPrivate) return true;
    if (!requireConfirmedForPrivateIcs) return true;
    return hasAttendedIcs(ctx.household, String(c._id));
  });
  const attendingOnly = req.query.attendingOnly === '1' || req.query.attendingOnly === 'true';
  const ics = buildHouseholdIcsCalendar(ctx.wedding, icsCeremonies, {
    household: ctx.household as any,
    attendingOnly,
  });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${ctx.wedding.subdomainSlug}-schedule.ics"`);
  return res.send(ics);
});

export default router;
