import { Router, Request, Response } from 'express';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import { Types } from 'mongoose';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getMediaPostModel from '../models/MediaPost';
import getWeddingGameModel from '../models/WeddingGame';
import getWeddingBlessingModel from '../models/WeddingBlessing';
import getHostGuestRequestModel from '../models/HostGuestRequest';
import {
  emitWeddingDomainEvent,
  replayWeddingSseEvents,
  subscribeWeddingSse,
} from '../adapters/events/WeddingEventBus';
import {
  getWeddingSessionCookieName,
  buildFirstPartyCookieOptions,
  canUserAccessWedding,
  resolveGuestSessionFromRequest,
  resolvePlannerSessionFromRequest,
} from '../middleware/weddingAuth';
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
import { submitGuestRsvp, syncHouseholdRecipientsToContacts } from '../services/householdImportExportService';
import { normalizeToE164 } from '../utils/phoneUtils';
import { resolveActiveGuestLocale, resolveWeddingToneCopy } from '../services/toneResolverService';
import {
  buildCeremonyZipArchive,
  buildGuestUpdatesFeed,
  getGuestMediaFeed,
  getPaginatedGuestMediaFeed,
  getUnifiedGamesAndActivityLeaderboard,
  issuePresignedUploadUrl,
  isSolemnRitualCurrentlyActive,
  markPendingUploadsAttached,
  purgeMemberIdDocument,
  sanitizeGamesForGuest,
  submitGameResponse,
} from '../services/mediaAndArchiveService';
import { getStorageAdapter } from '../adapters';
import { cacheGet, cacheSet } from '../../core/resilience/redisClient';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import { evaluateCeremonyGates } from '../utils/ceremonyGates';

const router = Router();

const ALLOWED_ID_DOC_TYPES = new Set([
  'aadhaar_masked',
  'passport',
  'driving_license',
  'voter_id',
  'other',
]);

function sanitizeMemberForGuest(hh: any, rawMember: any, idx: number) {
  const m = typeof rawMember?.toObject === 'function' ? rawMember.toObject() : { ...rawMember };
  const isPrimary = isMemberPrimaryInHousehold(hh, m, idx);
  const isSlotUnclaimed = isMemberSlotUnclaimed(hh, m, idx);
  const hasOwnPhone = Boolean(m.phoneE164 && (!isSlotUnclaimed || isPrimary));
  const {
    idDocKey,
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
    if (wedding && !wedding.isDemo) {
      await cacheSet(cacheKey, wedding, 15).catch(() => {});
    }
  }
  if (!wedding) return { wedding: null, isPlannerDemoPreview: false };

  if (wedding.isDemo) {
    // Demo Guest Portal is 404 to the public, and renders ONLY if a valid `wed_planner_sid`
    // with access to that demo wedding is present.
    const planner = await resolvePlannerSessionFromRequest(req);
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
      .select('_id agencyId subdomainSlug isDemo title')
      .lean();
    if (!wedding) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }
    if (wedding.isDemo) {
      const planner = await resolvePlannerSessionFromRequest(req);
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
router.get('/portal/:slug/g/:accessToken', async (req: Request, res: Response) => {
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

    const ceremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id })
      .sort({ sortOrder: 1 })
      .lean();

    const ceremonyView = await resolvePortalCeremonyStateForHousehold(
      wedding,
      ceremonies as any,
      household
    );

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

    const inviteMedia =
      wedding.customInviteMedia?.status === 'published' ? wedding.customInviteMedia : null;

    const seatState = computeEffectiveSeatState(household);

    // Pre-OTP `/g/<accessToken>` hides private ceremonies & private helpdesk directory until OTP verified!
    const publicVisibleCeremonies = isVerifiedSession
      ? ceremonyView.visibleCeremonies
      : (ceremonyView.visibleCeremonies || []).filter((c: any) => !c.isPrivate);
    const publicOngoing =
      isVerifiedSession || !(ceremonyView.ongoingCeremony as any)?.isPrivate
        ? ceremonyView.ongoingCeremony
        : null;
    const publicUpNext =
      isVerifiedSession || !(ceremonyView.upNextCeremony as any)?.isPrivate
        ? ceremonyView.upNextCeremony
        : null;

    // Public Invite Card Payload (visible immediately, zero OTP wall)
    const publicInvitePayload = {
      isVerifiedSession,
      isPlannerDemoPreview,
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
        helpdeskContacts: isVerifiedSession ? wedding.helpdeskContacts || [] : [],
        privacyContactEmail: isVerifiedSession ? wedding.privacyContactEmail || '' : undefined,
        privacyContactPhoneE164: isVerifiedSession ? wedding.privacyContactPhoneE164 || '' : undefined,
        officialAlbumUrl: isVerifiedSession ? wedding.officialAlbumUrl || null : null,
        officialAlbumLabel: isVerifiedSession ? wedding.officialAlbumLabel || null : null,
        galleryRetentionDays: wedding.galleryRetentionDays ?? 45,
        galleryPurgeScheduledFor: wedding.retentionState?.galleryPurgeScheduledFor || null,
        status: wedding.status,
        customInviteMedia: inviteMedia,
        rsvpConfig: resolveEffectiveRsvpConfigForWedding(wedding),
        inviteTiers: wedding.inviteTiers || [],
      },
      toneCopy,
      household: {
        id: String(household._id),
        householdName: household.householdName,
        salutation: household.salutation,
        inviteTierId: household.inviteTierId,
        inviteScope: household.inviteScope || 'sahparivar',
        customGreetingSuffix: household.customGreetingSuffix,
        invitedSeatCap: seatState.invitedSeatCap,
        effectiveSeatCap: seatState.effectiveSeatCap,
        familyLinkLocked: Boolean(household.familyLinkLocked),
        unclaimedSlotCount: seatState.unclaimedSlots.length,
        rsvpStatus: household.rsvpStatus,
        memberCount: household.members.length,
        primaryPhoneMasked: household.primaryPhoneE164.replace(/.(?=.{4})/g, '*'),
      },
      ceremonyView: {
        phaseMode: ceremonyView.phaseMode,
        activeThemeTokens: ceremonyView.activeThemeTokens,
        ongoingCeremony: publicOngoing,
        upNextCeremony: publicUpNext,
        delayBannerMinutes: ceremonyView.delayBannerMinutes,
        ceremonyPrivacyApplied: ceremonyView.ceremonyPrivacyApplied,
        visibleCeremonies: publicVisibleCeremonies,
      },
    };

    if (!isVerifiedSession) {
      return res.json(publicInvitePayload);
    }

    // Verified Portal Payload (auto-unlocked via persistent HttpOnly cookie!)
    const [publishedRooms, pickupBatches, btsFeed, games, solemnLocked] = await Promise.all([
      getRoomModel()
        .find({
          weddingId: wedding._id,
          assignedHouseholdId: household._id,
          visibility: { $in: ['published', 'checked_in'] }, // Strict Reveal Lock enforcement!
        })
        .select('hotelName wing floor roomNumber roomType extraBedCount hamperPlaced visibility')
        .lean(),
      getTravelBatchModel()
        .find({
          weddingId: wedding._id,
          'memberStops.householdId': household._id,
        })
        .select('batchLabel vehicleLabel vehiclePlate driverName driverPhoneE164 pickupGate status windowStart')
        .lean(),
      getGuestMediaFeed({
        weddingId: String(wedding._id),
        householdInvitedCeremonyIds: Array.from(
          new Set(household.members.flatMap((m) => (m.invitedCeremonyIds || []).map(String)))
        ),
        postWeddingGalleryOpenToAll: Boolean(wedding.postWeddingGalleryOpenToAll),
        weddingStatus: wedding.status,
        viewerHouseholdKey: String(household._id),
      }),
      getWeddingGameModel()
        .find({ weddingId: wedding._id, isEnabled: true })
        .select('type title description ceremonyId isEnabled isPausedByHost lockedDuringSolemnRitual questions bingoTiles responses')
        .lean(),
      isSolemnRitualCurrentlyActive(String(wedding._id)),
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
        momentsViewerCode: resolveEffectiveRsvpConfigForWedding(wedding).allowMomentsViewerSharing
          ? household.momentsViewerCode
          : null,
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
        pickupBatches,
        btsFeed,
        guestUpdates,
        games: sanitizeGamesForGuest(games, String(household._id)).map((g) => ({
          ...g,
          isPaused: Boolean(g.isPausedByHost || (g.lockedDuringSolemnRitual && solemnLocked)),
        })),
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
  try {
    const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
    if (!wedding) return res.status(404).json({ error: 'Not found.' });

    const household = await getHouseholdModel()
      .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
      .lean();
    if (!household) return res.status(404).json({ error: 'Invite link not found.' });

    if (household.rsvpStatus !== 'pending') {
      const scoped = await resolveGuestSessionFromRequest(
        req,
        String(wedding._id),
        String(household._id)
      );
      const planner = await resolvePlannerSessionFromRequest(req);
      const isPlannerOwner = Boolean(
        planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
      );
      if (!scoped && !isPlannerOwner) {
        return res.status(401).json({
          error: 'This family has already responded to the invitation. Please verify via OTP to update RSVP.',
          code: 'RSVP_ALREADY_SUBMITTED_OTP_REQUIRED',
        });
      }
    }

    const updated = await submitGuestRsvp({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      householdId: String(household._id),
      mode: 'declined',
      declineBlessingNote: req.body?.blessingNote,
      source: 'portal',
    });

    return res.json({ rsvpStatus: updated.rsvpStatus, declineBlessingNote: updated.declineBlessingNote });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * 3. Clicking "Yes, Attending" -> Request OTP + Verify OTP to issue persistent HttpOnly session cookie.
 */
router.post('/portal/:slug/g/:accessToken/request-otp', async (req: Request, res: Response) => {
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

router.post('/portal/:slug/g/:accessToken/verify-otp', async (req: Request, res: Response) => {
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
router.post('/portal/:slug/lookup/request-otp', async (req: Request, res: Response) => {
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

router.post('/portal/:slug/lookup/verify-otp', async (req: Request, res: Response) => {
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

router.post('/portal/:slug/g/:accessToken/rsvp', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  try {
    const updated = await submitGuestRsvp({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      mode: req.body.mode || 'attending',
      expectedVersion: req.body.expectedVersion,
      declineBlessingNote: req.body.declineBlessingNote,
      songRequest: req.body.songRequest,
      sangeetPerformanceOptIn: req.body.sangeetPerformanceOptIn,
      sangeetPerformanceNote: req.body.sangeetPerformanceNote,
      guestOrigin: req.body.guestOrigin,
      needsRoom: req.body.needsRoom,
      needsPickup: req.body.needsPickup,
      earlyArrivalRequested: req.body.earlyArrivalRequested,
      lateCheckoutRequested: req.body.lateCheckoutRequested,
      memberUpdates: req.body.memberUpdates,
      applyFirstTravelToAllMembers: req.body.applyFirstTravelToAllMembers,
      source: 'portal',
    });
    return res.json({ household: updated });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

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
    if (member.idDocKey && member.idDocKey !== cleanKey) {
      await getStorageAdapter().deleteObject(member.idDocKey).catch(() => {});
    }
    member.idDocKey = cleanKey;
    member.idDocUploadedAt = new Date();
    member.idDocumentType = ALLOWED_ID_DOC_TYPES.has(String(idDocumentType || ''))
      ? String(idDocumentType)
      : 'aadhaar_masked';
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

router.post('/portal/:slug/g/:accessToken/media', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  let rawMediaKeys: string[] | undefined;
  try {
    assertValidWeddingStorageKey(req.body.storageKey, {
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
    });
    if (req.body.thumbnailKey) {
      assertValidWeddingStorageKey(req.body.thumbnailKey, {
        agencyId: String(ctx.wedding.agencyId),
        weddingId: String(ctx.wedding._id),
      });
    }
    if (Array.isArray(req.body.mediaKeys)) {
      rawMediaKeys = req.body.mediaKeys
        .slice(0, 5)
        .map((k: any) => String(k || '').trim())
        .filter(Boolean);
      for (const mk of rawMediaKeys!) {
        assertValidWeddingStorageKey(mk, {
          agencyId: String(ctx.wedding.agencyId),
          weddingId: String(ctx.wedding._id),
        });
      }
    }
  } catch (keyErr: any) {
    return res.status(keyErr.status || 400).json({ error: keyErr.message, ...(keyErr.code ? { code: keyErr.code } : {}) });
  }

  const moderationStatus =
    ctx.wedding.guestCamMode === 'auto_live' ? 'published' : 'pending_review';
  const post = await getMediaPostModel().create({
    agencyId: ctx.wedding.agencyId,
    weddingId: ctx.wedding._id,
    ceremonyId: req.body.ceremonyId || null,
    authorType: 'guest',
    authorHouseholdId: ctx.household._id,
    authorName: req.body.authorName || ctx.household.householdName,
    mediaType: ['story_video', 'photo', 'carousel', 'reel'].includes(String(req.body.mediaType || ''))
      ? req.body.mediaType
      : 'photo',
    storageKey: req.body.storageKey,
    thumbnailKey: req.body.thumbnailKey,
    mediaKeys: rawMediaKeys,
    mimeType: req.body.mimeType || 'image/jpeg',
    caption: req.body.caption,
    moderationStatus,
  });
  await markPendingUploadsAttached([
    req.body.storageKey,
    req.body.thumbnailKey,
    ...(rawMediaKeys || []),
  ]);
  return res.status(201).json({ post });
});

router.post('/portal/:slug/g/:accessToken/media/:postId/react', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  const reaction = req.body.reaction === 'fire' ? 'fire' : req.body.reaction === 'pray' ? 'pray' : 'heart';
  const reactKey = `${String(ctx.household._id)}:${reaction}`;
  const existing = await getMediaPostModel().findOne({
    _id: req.params.postId,
    weddingId: ctx.wedding._id,
    moderationStatus: 'published',
  });
  if (!existing) return res.status(404).json({ error: 'Post not found.' });
  const already = Array.isArray(existing.reactedByKeys) && existing.reactedByKeys.includes(reactKey);
  const post = await getMediaPostModel().findOneAndUpdate(
    { _id: existing._id },
    already
      ? { $pull: { reactedByKeys: reactKey }, $inc: { [`reactions.${reaction}`]: -1 } }
      : { $addToSet: { reactedByKeys: reactKey }, $inc: { [`reactions.${reaction}`]: 1 } },
    { new: true }
  );
  return res.json({ reactions: post?.reactions, viewerHasLiked: !already });
});

router.post('/portal/:slug/g/:accessToken/games/:gameId/submit', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  try {
    if (req.body.photoStorageKey) {
      assertValidWeddingStorageKey(req.body.photoStorageKey, {
        agencyId: String(ctx.wedding.agencyId),
        weddingId: String(ctx.wedding._id),
      });
    }
    const out = await submitGameResponse({
      weddingId: String(ctx.wedding._id),
      gameId: String(req.params.gameId),
      householdId: String(ctx.household._id),
      memberId: req.body.memberId ? String(req.body.memberId) : undefined,
      memberName: String(req.body.memberName || ctx.household.householdName),
      answers: req.body.answers || {},
      photoStorageKey: req.body.photoStorageKey,
    });
    if (req.body.photoStorageKey) {
      await markPendingUploadsAttached([req.body.photoStorageKey]);
    }
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.get('/portal/:slug/g/:accessToken/calendar.ics', async (req: Request, res: Response) => {
  const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
  if (!wedding) return res.status(404).json({ error: 'Not found.' });

  const household = await getHouseholdModel()
    .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
    .lean();
  if (!household) return res.status(404).json({ error: 'Invite not found.' });

  const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();
  const state = await resolvePortalCeremonyStateForHousehold(
    wedding,
    ceremonies as any,
    household as any
  );

  const attendingOnly = req.query.attendingOnly === '1' || req.query.attendingOnly === 'true';
  const ics = buildHouseholdIcsCalendar(wedding, state.visibleCeremonies, {
    household: household as any,
    attendingOnly,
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
  const planner = await resolvePlannerSessionFromRequest(req);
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

  const planner = await resolvePlannerSessionFromRequest(req);
  const isAgencyPlanner = Boolean(
    planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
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
  const ceremonyView = isMomentsViewer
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

  const [publishedRooms, pickupBatches, btsFeed, games, solemnLocked, blessingDocs, declinedHouseholds] = await Promise.all([
    isMomentsViewer
      ? Promise.resolve([])
      : getRoomModel()
          .find({
            weddingId: wedding._id,
            assignedHouseholdId: household._id,
            visibility: { $in: ['published', 'checked_in'] },
          })
          .select('hotelName wing floor roomNumber roomType extraBedCount hamperPlaced visibility')
          .lean(),
    isMomentsViewer
      ? Promise.resolve([])
      : getTravelBatchModel()
          .find({
            weddingId: wedding._id,
            'memberStops.householdId': household._id,
          })
          .select('batchLabel vehicleLabel vehiclePlate driverName driverPhoneE164 pickupGate status windowStart')
          .lean(),
    getGuestMediaFeed({
      weddingId: String(wedding._id),
      householdInvitedCeremonyIds: invitedCeremonyIds,
      postWeddingGalleryOpenToAll: Boolean(wedding.postWeddingGalleryOpenToAll),
      weddingStatus: wedding.status,
      viewerHouseholdKey: String(household._id),
    }),
    isMomentsViewer
      ? Promise.resolve([])
      : getWeddingGameModel()
          .find({ weddingId: wedding._id, isEnabled: true })
          .select('type title description ceremonyId isEnabled isPausedByHost lockedDuringSolemnRitual questions bingoTiles responses')
          .lean(),
    isSolemnRitualCurrentlyActive(String(wedding._id)),
    getWeddingBlessingModel()
      .find({ weddingId: wedding._id, status: 'published' })
      .sort({ createdAt: -1 })
      .limit(80)
      .lean(),
    getHouseholdModel()
      .find({
        weddingId: wedding._id,
        rsvpStatus: 'declined',
        declineBlessingNote: { $exists: true, $nin: ['', null] },
        declineNoteHidden: { $ne: true },
      })
      .select('householdName declineBlessingNote updatedAt')
      .sort({ updatedAt: -1 })
      .limit(40)
      .lean(),
  ]);

  const blessingsFeed = [
    ...blessingDocs.map((b: any) => ({
      blessingId: String(b._id),
      authorName: b.authorName,
      relationshipTag: b.relationshipTag || '',
      message: b.message,
      source: b.source,
      createdAt: b.createdAt,
    })),
    ...declinedHouseholds.map((dh: any) => ({
      blessingId: `decline:${String(dh._id)}`,
      authorName: dh.householdName,
      relationshipTag: 'Warm Wishes',
      message: dh.declineBlessingNote,
      source: 'decline_note',
      createdAt: dh.updatedAt,
    })),
  ].sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

  const effectiveScope = household.inviteScope || 'sahparivar';
  const seatState = computeEffectiveSeatState(household);
  const effectiveCap = seatState.invitedSeatCap;
  const isPrimarySession = isSessionPrimaryOrPrivileged(ctx);
  const activeTier =
    (household.inviteTierId &&
      (wedding.inviteTiers || []).find((t: any) => t.tierId === household.inviteTierId)) ||
    null;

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

  return res.json({
    role,
    isMomentsViewer,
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
      helpdeskContacts: isMomentsViewer ? [] : wedding.helpdeskContacts || [],
      weddingGuideItems: isMomentsViewer ? [] : wedding.weddingGuideItems || [],
      privacyContactEmail: isMomentsViewer ? undefined : wedding.privacyContactEmail || '',
      privacyContactPhoneE164: isMomentsViewer ? undefined : wedding.privacyContactPhoneE164 || '',
      officialAlbumUrl: wedding.officialAlbumUrl || null,
      officialAlbumLabel: wedding.officialAlbumLabel || null,
      galleryRetentionDays: wedding.galleryRetentionDays ?? 45,
      galleryPurgeScheduledFor: wedding.retentionState?.galleryPurgeScheduledFor || null,
      themeConfirmedByHost: Boolean(wedding.themeConfirmedByHost),
      status: wedding.status,
      themePresetKey: wedding.themePresetKey,
      customInviteMedia: wedding.customInviteMedia?.status === 'published' ? wedding.customInviteMedia : null,
      rsvpConfig: effectiveRsvpConfig,
      inviteTiers: wedding.inviteTiers || [],
    },
    toneCopy,
    household: {
      id: String(household._id),
      householdName: household.householdName,
      salutation: household.salutation,
      guestOrigin: household.guestOrigin || 'outstation',
      songRequest: household.songRequest || '',
      earlyArrivalRequested: Boolean(household.earlyArrivalRequested),
      lateCheckoutRequested: Boolean(household.lateCheckoutRequested),
      accessToken: household.accessToken,
      familyInviteCode:
        isMomentsViewer || effectiveScope === 'individual' || effectiveScope === 'named_only'
          ? null
          : household.familyInviteCode,
      momentsViewerCode:
        effectiveRsvpConfig.allowMomentsViewerSharing ? household.momentsViewerCode : null,
      inviteTierId: household.inviteTierId,
      inviteTier: activeTier,
      inviteScope: effectiveScope,
      customGreetingSuffix: household.customGreetingSuffix,
      invitedSeatCap: effectiveCap,
      effectiveSeatCap: seatState.effectiveSeatCap,
      maxMembersCap: effectiveCap,
      allowPlusOneRequests: effectiveRsvpConfig.allowPlusOneRequests !== false,
      familyLinkLocked: Boolean(household.familyLinkLocked),
      isPrimarySession,
      rsvpStatus: household.rsvpStatus,
      memberCount: isMomentsViewer ? 0 : household.members.length,
      customTags: household.customTags || [],
    },
    ceremonyView,
    unlockedDetails: {
      familyInviteCode:
        isMomentsViewer || effectiveScope === 'individual' || effectiveScope === 'named_only'
          ? null
          : household.familyInviteCode,
      momentsViewerCode:
        effectiveRsvpConfig.allowMomentsViewerSharing ? household.momentsViewerCode : null,
      inviteScope: effectiveScope,
      invitedSeatCap: effectiveCap,
      effectiveSeatCap: seatState.effectiveSeatCap,
      maxMembersCap: effectiveCap,
      allowPlusOneRequests: effectiveRsvpConfig.allowPlusOneRequests !== false,
      familyLinkLocked: Boolean(household.familyLinkLocked),
      isPrimarySession,
      members: isMomentsViewer
        ? []
        : household.members.map((m: any, idx: number) => sanitizeMemberForGuest(household, m, idx)),
      ticketAttachments: isMomentsViewer
        ? []
        : (household.ticketAttachments || []).map((t: any) => ({
            _id: String(t._id),
            fileName: t.fileName,
            mimeType: t.mimeType,
            direction: t.direction,
            appliesToMemberIds: (t.appliesToMemberIds || []).map(String),
            uploadedBy: t.uploadedBy || 'guest',
            uploadedAt: t.uploadedAt,
          })),
      publishedRooms,
      pickupBatches,
      btsFeed,
      blessingsFeed,
      guestUpdates,
      games: sanitizeGamesForGuest(games, String(household._id)).map((g) => ({
        ...g,
        isPaused: Boolean(g.isPausedByHost || (g.lockedDuringSolemnRitual && solemnLocked)),
      })),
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
 * Paginated Guest Media Feed (`GET /api/wedding/guest/portal/:slug/me/media?page=1&limit=24`)
 * Strips `reactedByKeys` so no other household IDs ever leave the server.
 */
router.get('/portal/:slug/me/media', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
  const invitedCerIds = Array.from(
    new Set(
      (ctx.household.members || []).flatMap((m: any) =>
        (m.invitedCeremonyIds || []).map((id: any) => String(id))
      )
    )
  ) as string[];

  const result = await getPaginatedGuestMediaFeed({
    weddingId: String(ctx.wedding._id),
    householdInvitedCeremonyIds: invitedCerIds,
    postWeddingGalleryOpenToAll: Boolean(ctx.wedding.postWeddingGalleryOpenToAll),
    weddingStatus: ctx.wedding.status,
    viewerHouseholdKey: String(ctx.household._id),
    page,
    limit,
  });
  return res.json(result);
});

/**
 * Paginated Guest Blessings Feed (`GET /api/wedding/guest/portal/:slug/me/blessings?page=1&limit=24`)
 */
router.get('/portal/:slug/me/blessings', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;

  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 24));
  const skip = (page - 1) * limit;

  const WeddingBlessing = getWeddingBlessingModel();
  const [total, docs] = await Promise.all([
    WeddingBlessing.countDocuments({ weddingId: ctx.wedding._id, status: 'published' }),
    WeddingBlessing.find({ weddingId: ctx.wedding._id, status: 'published' })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
  ]);

  const items = docs.map((b: any) => ({
    blessingId: String(b._id),
    authorName: b.authorName,
    householdName: b.authorName,
    relationshipTag: b.relationshipTag || '',
    message: b.message,
    blessingNote: b.message,
    source: b.source,
    createdAt: b.createdAt,
  }));

  return res.json({
    items,
    total,
    page,
    limit,
    hasMore: skip + items.length < total,
  });
});

/**
 * Guest Request +1 / Extra Seat (`POST /api/wedding/guest/portal/:slug/me/extra-seat-request`)
 * Submits a bounded extra-seat request into HostGuestRequest for Planner/Host approval.
 */
router.post('/portal/:slug/me/extra-seat-request', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments passes cannot request physical event seats.' });
  }
  const effectiveCfg = resolveEffectiveRsvpConfigForWedding(ctx.wedding);
  if (effectiveCfg.allowPlusOneRequests === false) {
    return res.status(403).json({
      error: 'Additional seat (+1) requests are disabled for this wedding.',
      code: 'PLUS_ONE_DISABLED',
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

/**
 * Unified PII-Free Wedding Leaderboard (`GET /api/wedding/guest/portal/:slug/me/games/leaderboard`)
 * Combines interactive game points + RSVP (+20), Travel (+15) & ID Upload (+15) milestones.
 */
router.get('/portal/:slug/me/games/leaderboard', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') return res.json({ leaderboard: [] });

  const leaderboard = await getUnifiedGamesAndActivityLeaderboard(String(ctx.wedding._id));
  return res.json({ leaderboard });
});

/**
 * Post Couple Guestbook Blessing (`POST /api/wedding/guest/portal/:slug/me/blessings`):
 * Available to verified physical GUEST and MOMENTS_VIEWER passes (max 5 per household/pass).
 */
router.post('/portal/:slug/me/blessings', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.isPlannerDemoPreview) {
    return res.status(403).json({
      error: 'Read-only planner demo preview cannot submit guestbook blessings.',
      code: 'DEMO_PREVIEW_READ_ONLY',
    });
  }
  try {
    const rawMsg = String(req.body?.message || '')
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim()
      .slice(0, 500);
    if (rawMsg.length < 2) {
      return res.status(400).json({ error: 'Please write a short blessing message first.' });
    }
    const rawAuthor = String(
      req.body?.authorName || `${ctx.household.salutation || ''} ${ctx.household.householdName || ''}`
    )
      .replace(/[\u0000-\u001F\u007F]/g, ' ')
      .trim()
      .slice(0, 100);
    const relationshipTag = req.body?.relationshipTag
      ? String(req.body.relationshipTag).replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 60)
      : undefined;

    const WeddingBlessing = getWeddingBlessingModel();
    const existingCount = await WeddingBlessing.countDocuments({
      weddingId: ctx.wedding._id,
      householdId: ctx.household._id,
    });
    if (existingCount >= 5) {
      return res.status(429).json({
        error: 'You have already posted 5 blessings from this invitation pass.',
      });
    }

    const doc = await WeddingBlessing.create({
      agencyId: ctx.wedding.agencyId,
      weddingId: ctx.wedding._id,
      householdId: ctx.household._id,
      momentsViewerCode: ctx.role === 'MOMENTS_VIEWER' ? ctx.household.momentsViewerCode : undefined,
      authorName: rawAuthor || ctx.household.householdName,
      relationshipTag,
      message: rawMsg,
      source: ctx.role === 'MOMENTS_VIEWER' ? 'moments_viewer' : 'guest',
      status: 'published',
    });

    await emitWeddingDomainEvent({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      eventName: 'guest.blessing_posted',
      audience: 'host',
      householdId: String(ctx.household._id),
      data: {
        blessingId: String(doc._id),
        authorName: doc.authorName,
        source: doc.source,
      },
      activity: {
        actorRole: 'guest',
        actorName: doc.authorName,
        summary: `${doc.authorName} left a blessing in the Couple Guestbook`,
        entityType: 'blessing',
        entityId: String(doc._id),
        hostVisible: true,
      },
    });

    return res.status(201).json({
      blessing: {
        blessingId: String(doc._id),
        authorName: doc.authorName,
        relationshipTag: doc.relationshipTag || '',
        message: doc.message,
        source: doc.source,
        createdAt: doc.createdAt,
      },
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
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
      code: 'DEMO_PREVIEW_READ_ONLY',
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
    const updated = await submitGuestRsvp({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      mode: req.body.mode || 'attending',
      expectedVersion: req.body.expectedVersion,
      declineBlessingNote: req.body.declineBlessingNote,
      songRequest: req.body.songRequest,
      sangeetPerformanceOptIn: req.body.sangeetPerformanceOptIn,
      sangeetPerformanceNote: req.body.sangeetPerformanceNote,
      guestOrigin: req.body.guestOrigin,
      needsRoom: req.body.needsRoom,
      needsPickup: req.body.needsPickup,
      earlyArrivalRequested: req.body.earlyArrivalRequested,
      lateCheckoutRequested: req.body.lateCheckoutRequested,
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

  if (idDocKey) {
    if (consentAccepted !== true) {
      return res.status(400).json({
        error: 'Explicit DPDP check-in consent is required before saving an ID document.',
        code: 'DPDP_CONSENT_REQUIRED',
      });
    }
    const expectedIdPrefix = `wedding/${String(ctx.wedding.agencyId)}/${String(ctx.wedding._id)}/private-sensitive/id_doc/`;
    const cleanIdKey = String(idDocKey);
    if (!cleanIdKey.startsWith(expectedIdPrefix) || cleanIdKey.includes('..')) {
      return res.status(400).json({
        error: 'Invalid ID document storage key.',
        code: 'INVALID_STORAGE_KEY',
      });
    }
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
  if (ticketStorageKey) {
    const expectedTicketPrefix = `wedding/${String(ctx.wedding.agencyId)}/${String(ctx.wedding._id)}/private-sensitive/travel_ticket/`;
    const cleanTicketKey = String(ticketStorageKey);
    if (!cleanTicketKey.startsWith(expectedTicketPrefix) || cleanTicketKey.includes('..')) {
      return res.status(400).json({
        error: 'Invalid travel ticket storage key.',
        code: 'INVALID_STORAGE_KEY',
      });
    }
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
  await markPendingUploadsAttached([
    idDocKey ? String(idDocKey) : null,
    ticketStorageKey ? String(ticketStorageKey) : null,
  ]);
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

router.post('/portal/:slug/me/media', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  let rawMediaKeys: string[] | undefined;
  try {
    assertValidWeddingStorageKey(req.body.storageKey, {
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
    });
    if (req.body.thumbnailKey) {
      assertValidWeddingStorageKey(req.body.thumbnailKey, {
        agencyId: String(ctx.wedding.agencyId),
        weddingId: String(ctx.wedding._id),
      });
    }
    if (Array.isArray(req.body.mediaKeys)) {
      rawMediaKeys = req.body.mediaKeys
        .slice(0, 5)
        .map((k: any) => String(k || '').trim())
        .filter(Boolean);
      for (const mk of rawMediaKeys!) {
        assertValidWeddingStorageKey(mk, {
          agencyId: String(ctx.wedding.agencyId),
          weddingId: String(ctx.wedding._id),
        });
      }
    }
  } catch (keyErr: any) {
    return res.status(keyErr.status || 400).json({ error: keyErr.message, ...(keyErr.code ? { code: keyErr.code } : {}) });
  }
  const moderationStatus =
    ctx.wedding.guestCamMode === 'auto_live' ? 'published' : 'pending_review';
  const post = await getMediaPostModel().create({
    agencyId: ctx.wedding.agencyId,
    weddingId: ctx.wedding._id,
    ceremonyId: req.body.ceremonyId || null,
    authorType: 'guest',
    authorHouseholdId: ctx.household._id,
    authorName: req.body.authorName || ctx.household.householdName,
    mediaType: ['story_video', 'photo', 'carousel', 'reel'].includes(String(req.body.mediaType || ''))
      ? req.body.mediaType
      : 'photo',
    storageKey: req.body.storageKey,
    thumbnailKey: req.body.thumbnailKey,
    mediaKeys: rawMediaKeys,
    mimeType: req.body.mimeType || 'image/jpeg',
    caption: req.body.caption,
    moderationStatus,
  });
  await markPendingUploadsAttached([
    req.body.storageKey,
    req.body.thumbnailKey,
    ...(rawMediaKeys || []),
  ]);
  return res.status(201).json({ post });
});

router.post('/portal/:slug/me/media/:postId/react', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  const reaction =
    req.body.reaction === 'fire' ? 'fire' : req.body.reaction === 'pray' ? 'pray' : 'heart';
  const reactKey = `${String(ctx.household._id)}:${reaction}`;
  const existing = await getMediaPostModel().findOne({
    _id: req.params.postId,
    weddingId: ctx.wedding._id,
    moderationStatus: 'published',
  });
  if (!existing) return res.status(404).json({ error: 'Post not found.' });
  const already = Array.isArray(existing.reactedByKeys) && existing.reactedByKeys.includes(reactKey);
  const post = await getMediaPostModel().findOneAndUpdate(
    { _id: existing._id },
    already
      ? { $pull: { reactedByKeys: reactKey }, $inc: { [`reactions.${reaction}`]: -1 } }
      : { $addToSet: { reactedByKeys: reactKey }, $inc: { [`reactions.${reaction}`]: 1 } },
    { new: true }
  );
  return res.json({ reactions: post?.reactions, viewerHasLiked: !already });
});

router.post('/portal/:slug/me/games/:gameId/submit', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (!assertGuestWriteAllowed(ctx, res)) return;
  try {
    if (req.body.photoStorageKey) {
      assertValidWeddingStorageKey(req.body.photoStorageKey, {
        agencyId: String(ctx.wedding.agencyId),
        weddingId: String(ctx.wedding._id),
      });
    }
    const out = await submitGameResponse({
      weddingId: String(ctx.wedding._id),
      gameId: String(req.params.gameId),
      householdId: String(ctx.household._id),
      memberId: req.body.memberId ? String(req.body.memberId) : undefined,
      memberName: String(req.body.memberName || ctx.household.householdName),
      answers: req.body.answers || {},
      photoStorageKey: req.body.photoStorageKey,
    });
    if (req.body.photoStorageKey) {
      await markPendingUploadsAttached([req.body.photoStorageKey]);
    }
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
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
  const attendingOnly = req.query.attendingOnly === '1' || req.query.attendingOnly === 'true';
  const ics = buildHouseholdIcsCalendar(ctx.wedding, state.visibleCeremonies, {
    household: ctx.household as any,
    attendingOnly,
  });
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${ctx.wedding.subdomainSlug}-schedule.ics"`);
  return res.send(ics);
});

router.get('/portal/:slug/me/ceremony-zip/:ceremonyId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Ceremony archives are restricted for Virtual Moments viewers.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
  }
  try {
    const ceremony = await getCeremonyModel()
      .findOne({ _id: req.params.ceremonyId, weddingId: ctx.wedding._id })
      .lean();
    if (!ceremony) {
      return res.status(404).json({ error: 'Ceremony not found.' });
    }
    const gate = evaluateCeremonyGates({
      role: ctx.role,
      household: ctx.household as any,
      ceremony: ceremony as any,
      stage: 'portal_access',
    });
    if (!gate.eligible) {
      return res.status(403).json({
        error: 'This ceremony archive is restricted for your household invite tier.',
        code: gate.reason || 'FORBIDDEN_CEREMONY_SCOPE',
      });
    }

    const out = await buildCeremonyZipArchive({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      ceremonyId: String(req.params.ceremonyId),
      statusOnly: req.query.statusOnly === '1',
      forceRebuild: req.query.rebuild === '1',
    });
    return res.status(out.status === 'building' ? 202 : 200).json(out);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/**
 * Family Head Self-Service Member Management (`POST/PATCH/DELETE /portal/:slug/me/members`)
 * - Sahparivar: family head may add/name coming members freely (up to safe ceiling 15 / maxMembersCap).
 * - Hard-capped (`individual`, `couple`, `named_only`): strictly enforced up to `invitedSeatCap`;
 *   returns 403 SEAT_CAP_REACHED with `canRequestPlusOne` flag derived from wedding `allowPlusOneRequests`.
 */
router.post('/portal/:slug/me/members', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments viewers cannot edit household members.' });
  }
  try {
    const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
    if (!fullName) {
      return res.status(400).json({ error: 'Please enter the family member full name.' });
    }
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: ctx.household._id, weddingId: ctx.wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    const effectiveCfg = resolveEffectiveRsvpConfigForWedding(ctx.wedding);
    const scope = hh.inviteScope || 'sahparivar';
    const seatState = computeEffectiveSeatState(hh);
    const hardCap = seatState.effectiveSeatCap;

    if (scope !== 'sahparivar') {
      if (hh.members.length >= hardCap) {
        return res.status(403).json({
          error: 'Seat limit reached for your family invitation.',
          code: 'SEAT_CAP_REACHED',
          invitedSeatCap: hardCap,
          canRequestPlusOne: effectiveCfg.allowPlusOneRequests !== false,
        });
      }
    } else if (hh.members.length >= Math.max(hh.maxMembersCap || 15, 15)) {
      return res.status(400).json({
        error: 'Maximum household member limit reached. Please contact the wedding planner.',
        code: 'MAX_HOUSEHOLD_LIMIT',
      });
    }

    const rawPhone = String(req.body?.phoneE164 || '').trim();
    const normalizedPhone = rawPhone ? normalizeToE164(rawPhone, 'IN') : null;
    if (rawPhone && !normalizedPhone) {
      return res.status(400).json({ error: 'Please enter a valid mobile number (or leave blank).' });
    }
    const parsedAge =
      req.body?.age !== undefined && req.body?.age !== '' && Number.isFinite(Number(req.body.age))
        ? Math.max(0, Math.min(120, Math.round(Number(req.body.age))))
        : undefined;
    const ageGroup = ['adult', 'child', 'elder'].includes(req.body?.ageGroup)
      ? req.body.ageGroup
      : parsedAge !== undefined && parsedAge < 13
      ? 'child'
      : parsedAge !== undefined && parsedAge >= 60
      ? 'elder'
      : 'adult';

    const baseCerIds = hh.members[0]?.invitedCeremonyIds || [];
    const defaultDiet = effectiveCfg.dietaryOptions.find((d) => d.enabled)?.label || 'Vegetarian';
    const dietaryTags =
      Array.isArray(req.body?.dietaryTags) && req.body.dietaryTags.length > 0
        ? req.body.dietaryTags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 4)
        : [defaultDiet];

    hh.members.push({
      _id: new Types.ObjectId(),
      fullName,
      salutation: String(req.body?.salutation || 'Ji').trim().slice(0, 30) || 'Ji',
      ...(normalizedPhone && normalizedPhone !== hh.primaryPhoneE164 ? { phoneE164: normalizedPhone } : {}),
      whatsappRecipient: false,
      ...(parsedAge !== undefined ? { age: parsedAge } : {}),
      ...(req.body?.relationLabel ? { relationLabel: String(req.body.relationLabel).trim().slice(0, 48) } : {}),
      ageGroup,
      joinSource: 'manual',
      invitedCeremonyIds: baseCerIds,
      ceremonyRsvps: baseCerIds.map((cid) => ({ ceremonyId: cid, status: 'attending' as const })),
      dietaryTags,
      accessibilityTags: ageGroup === 'elder' ? ['Lower Floor Assist'] : [],
      travelLegs: [],
    });

    if (scope === 'sahparivar' && hh.members.length > hh.invitedSeatCap) {
      hh.invitedSeatCap = hh.members.length;
      hh.maxMembersCap = hh.members.length;
    }
    hh.elderlyFlag = hh.members.some((m) => m.ageGroup === 'elder' || (m.age !== undefined && m.age >= 60));
    await hh.save();

    await syncHouseholdRecipientsToContacts({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      isDemo: Boolean(ctx.wedding.isDemo),
      household: hh,
    }).catch(() => null);

    return res.status(201).json({
      members: hh.members.map((m: any, idx: number) => sanitizeMemberForGuest(hh, m, idx)),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.patch('/portal/:slug/me/members/:memberId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments viewers cannot edit household members.' });
  }
  try {
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: ctx.household._id, weddingId: ctx.wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    const member = hh.members.find((m) => String(m._id) === String(req.params.memberId));
    if (!member) return res.status(404).json({ error: 'Family member not found.' });

    if (req.body?.fullName !== undefined) {
      const clean = String(req.body.fullName || '').trim().slice(0, 120);
      if (!clean) return res.status(400).json({ error: 'Member name cannot be empty.' });
      member.fullName = clean;
    }
    if (req.body?.age !== undefined) {
      member.age =
        req.body.age === '' || req.body.age === null
          ? undefined
          : Math.max(0, Math.min(120, Math.round(Number(req.body.age))));
    }
    if (req.body?.ageGroup && ['adult', 'child', 'elder'].includes(req.body.ageGroup)) {
      member.ageGroup = req.body.ageGroup;
    }
    if (req.body?.relationLabel !== undefined) {
      member.relationLabel = String(req.body.relationLabel || '').trim().slice(0, 48) || undefined;
    }
    if (Array.isArray(req.body?.dietaryTags)) {
      member.dietaryTags = req.body.dietaryTags.map((t: any) => String(t).trim()).filter(Boolean).slice(0, 4);
    }
    if (req.body?.phoneE164 !== undefined && !member.isPrimary) {
      const raw = String(req.body.phoneE164 || '').trim();
      const norm = raw ? normalizeToE164(raw, 'IN') : null;
      if (raw && !norm) return res.status(400).json({ error: 'Invalid mobile number.' });
      member.phoneE164 = norm || undefined;
    }
    await hh.save();
    return res.json({
      members: hh.members.map((m: any, idx: number) => sanitizeMemberForGuest(hh, m, idx)),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/portal/:slug/me/members/:memberId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments viewers cannot edit household members.' });
  }
  try {
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: ctx.household._id, weddingId: ctx.wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    const idx = hh.members.findIndex((m) => String(m._id) === String(req.params.memberId));
    if (idx < 0) return res.status(404).json({ error: 'Family member not found.' });
    if (hh.members[idx].isPrimary || idx === 0) {
      return res.status(400).json({ error: 'The primary family head cannot be removed.' });
    }
    const [removed] = hh.members.splice(idx, 1);
    if (Array.isArray(hh.ticketAttachments)) {
      for (const t of hh.ticketAttachments) {
        t.appliesToMemberIds = (t.appliesToMemberIds || []).filter(
          (id) => String(id) !== String(removed._id)
        );
      }
    }
    await hh.save();
    return res.json({
      deleted: true,
      members: hh.members.map((m: any, i: number) => sanitizeMemberForGuest(hh, m, i)),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Guest Multi-Ticket PDF / Image Attachments (`POST/GET/DELETE /portal/:slug/me/tickets`)
 * Supports 1 combined family PDF mapped to multiple members, separate per-member PDFs, or multi-leg tickets.
 */
router.post('/portal/:slug/me/tickets', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments viewers cannot upload travel tickets.' });
  }
  try {
    const fileKey = assertValidWeddingStorageKey(String(req.body?.fileKey || '').trim(), {
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
    });
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: ctx.household._id, weddingId: ctx.wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });

    if ((hh.ticketAttachments || []).length >= 30) {
      return res.status(400).json({ error: 'Maximum 30 ticket files per household.' });
    }

    const fileName = String(req.body?.fileName || 'travel-ticket.pdf').trim().slice(0, 180);
    const mimeType = String(req.body?.mimeType || 'application/pdf').trim().slice(0, 120);
    const direction = ['arrival', 'departure', 'round_trip'].includes(req.body?.direction)
      ? req.body.direction
      : 'arrival';
    const validIds = new Set(hh.members.map((m) => String(m._id)));
    const requested: string[] = Array.isArray(req.body?.appliesToMemberIds)
      ? req.body.appliesToMemberIds.map(String).filter((id: string) => validIds.has(id))
      : [];
    const appliesToMemberIds = (
      requested.length > 0 ? requested : hh.members.map((m) => String(m._id))
    ).map((id) => new Types.ObjectId(id));

    hh.ticketAttachments = hh.ticketAttachments || [];
    hh.ticketAttachments.push({
      _id: new Types.ObjectId(),
      fileKey,
      fileName,
      mimeType,
      direction,
      appliesToMemberIds,
      uploadedBy: 'guest',
      uploadedAt: new Date(),
    });
    await hh.save();
    await markPendingUploadsAttached([fileKey]).catch(() => null);

    return res.status(201).json({
      ticketAttachments: hh.ticketAttachments.map((t: any) => ({
        _id: String(t._id),
        fileName: t.fileName,
        mimeType: t.mimeType,
        direction: t.direction,
        appliesToMemberIds: (t.appliesToMemberIds || []).map(String),
        uploadedBy: t.uploadedBy,
        uploadedAt: t.uploadedAt,
      })),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/portal/:slug/me/tickets/:ticketId/view', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments viewers cannot access travel tickets.' });
  }
  try {
    const hh = await getHouseholdModel()
      .findOne({ _id: ctx.household._id, weddingId: ctx.wedding._id })
      .select('ticketAttachments')
      .lean();
    const ticket = (hh?.ticketAttachments || []).find((t: any) => String(t._id) === String(req.params.ticketId));
    if (!ticket) return res.status(404).json({ error: 'Ticket attachment not found.' });
    assertValidWeddingStorageKey(ticket.fileKey, {
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
    });
    const signedUrl = await getStorageAdapter().createPresignedDownloadUrl(ticket.fileKey, 300);
    return res.json({ signedUrl, fileName: ticket.fileName, mimeType: ticket.mimeType });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.delete('/portal/:slug/me/tickets/:ticketId', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({ error: 'Moments viewers cannot delete travel tickets.' });
  }
  try {
    const Household = getHouseholdModel();
    const hh = await Household.findOne({ _id: ctx.household._id, weddingId: ctx.wedding._id });
    if (!hh) return res.status(404).json({ error: 'Household not found.' });
    const idx = (hh.ticketAttachments || []).findIndex((t: any) => String(t._id) === String(req.params.ticketId));
    if (idx < 0) return res.status(404).json({ error: 'Ticket attachment not found.' });
    const [removed] = hh.ticketAttachments.splice(idx, 1);
    await hh.save();
    if (removed?.fileKey) {
      await getStorageAdapter().deleteObject(removed.fileKey).catch(() => null);
    }
    return res.json({ deleted: true });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

export default router;
