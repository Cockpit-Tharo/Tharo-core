import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import { z } from 'zod';
import { decryptSecret } from '../../core/security/secretCrypto';
import { computeWeddingCateringSummary } from '../services/householdImportExportService';
import authRoutes from './authRoutes';
import plannerRoutes from './plannerRoutes';
import hostRoutes from './hostRoutes';
import guestPortalRoutes from './guestPortalRoutes';
import webhookRoutes from './webhookRoutes';
import adminThemeRoutes from './adminThemeRoutes';
import { requireInternalHmacSignature } from '../middleware/hmacInternalAuth';
import { applyInternalEntitlementUpdate } from '../services/entitlementService';
import {
  buildClearCookieOptions,
  buildFirstPartyCookieOptions,
  canUserAccessWedding,
  getWeddingSessionCookieName,
  HOST_COOKIE_NAME,
  PLANNER_COOKIE_NAME,
  resolveGuestSessionFromRequest,
  resolvePlannerSessionFromRequest,
  verifyWeddingUserJwt,
  normalizeWeddingUserPayload,
} from '../middleware/weddingAuth';
import {
  weddingOtpRequestLimiter,
  weddingOtpVerifyLimiter,
  weddingPinVerifyLimiter,
  weddingSlotClaimLimiter,
} from '../middleware/weddingRateLimits';
import { authorizeWeddingPusherChannel, subscribeWeddingSse } from '../adapters/events/WeddingEventBus';
import { resolveEffectiveHospitalityConfig } from '../utils/hospitalityConfig';
import { normalizeHamperStatus } from '../utils/weddingStatusCanonical';
import { resolveWeddingUserFromCoreToken } from '../services/coreBridgeService';
import getWeddingUserModel from '../models/WeddingUser';
import getGuestSessionModel from '../models/GuestSession';
import {
  assertValidWeddingSlug,
  buildRbacRoutesForRole,
  claimHouseholdMemberSlot,
  redeemHostMagicLink,
  requestUnifiedSlugOtp,
  verifyUnifiedSlugOtp,
} from '../services/authService';
import { submitGuestRsvp } from '../services/householdImportExportService';
import {
  buildHouseholdIcsCalendar,
  resolvePortalCeremonyStateForHousehold,
} from '../services/ceremonyStateService';
import getCeremonyModel from '../models/Ceremony';
import getCrewPassModel from '../models/CrewPass';
import getHouseholdModel from '../models/Household';
import getWeddingModelDef from '../models/Wedding';
import getWeddingAgencyModel from '../models/Agency';
import { getWeddingDbHealthStatus } from '../db/weddingConnection';
import { getStorageAdapter } from '../adapters';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { validateCrewPassAccess } from '../services/pickupClusterService';
import getRoomModel from '../models/Room';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import { assertValidWeddingStorageKey, buildWatermarkedIdAsset } from '../adapters/storage/PrivateR2WeddingAdapter';
import { normalizeToE164, resolveCountryIso2 } from '../utils/phoneUtils';
import { resolveSignedCoupleStory, resolveSignedRoyalHaveliMedia } from '../services/coupleStoryService';
import getWeddingGameModel from '../models/WeddingGame';
import { previewPortalTicketOcr } from '../services/weddingOcrService';
import { resolveInviteHeroForHousehold } from '../services/heroResolverService';

const weddingRouter = Router();

export const handleWeddingHealthCheck = (_req: Request, res: Response) => {
  const weddingDb = getWeddingDbHealthStatus();
  return res.status(weddingDb.connected ? 200 : 503).json({
    status: weddingDb.connected ? 'online' : 'degraded',
    vertical: 'wedding_os',
    db: (process.env.WEDDING_DB_NAME || 'tharo_wedding_os').trim() || 'tharo_wedding_os',
    zeroAudioDownload: true,
    weddingDb: {
      status: weddingDb.status,
      dedicatedPool: weddingDb.dedicatedPool,
    },
    timestamp: new Date().toISOString(),
  });
};

weddingRouter.get('/health', handleWeddingHealthCheck);

weddingRouter.use('/auth', authRoutes);
weddingRouter.use('/planner', plannerRoutes);
weddingRouter.use('/host', hostRoutes);
weddingRouter.use('/guest', guestPortalRoutes);
weddingRouter.use('/admin/theme-presets', adminThemeRoutes);

/**
 * Direct Zero-OTP Decline endpoint for WhatsApp invitation links (`POST /api/wedding/g/:token/decline`).
 */
weddingRouter.post('/g/:token/decline', async (req: Request, res: Response) => {
  try {
    const Household = getHouseholdModel();
    const household = await Household.findOne({ accessToken: String(req.params.token) }).lean();
    if (!household) return res.status(404).json({ error: 'Invite link not found.' });

    const wedding = await getWeddingModelDef().findById(household.weddingId).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    if (wedding.isDemo || wedding.status === 'draft') {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
        allowPreviewToken: false,
      });
      if (!planner || !canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))) {
        return res.status(404).json({ error: 'Not found.' });
      }
    }

    // Security guard: Zero-OTP decline is strictly allowed ONLY while RSVP is still `pending`,
    // preventing someone with a forwarded `/g/<accessToken>` link from silently declining a confirmed family.
    if (household.rsvpStatus !== 'pending') {
      const scopedSession = await resolveGuestSessionFromRequest(
        req,
        String(wedding._id),
        String(household._id)
      );
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
        allowPreviewToken: false,
      });
      const isPlannerOwner = Boolean(
        planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
      );
      if (!scopedSession && !isPlannerOwner) {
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

    return res.json({
      rsvpStatus: updated.rsvpStatus,
      declineBlessingNote: updated.declineBlessingNote,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

weddingRouter.use('/', webhookRoutes);

/**
 * Authenticated Pusher Private Channel Subscription Authorization (`POST /api/wedding/pusher/auth`).
 * Strictly verifies role membership (`planner`, `host`, `crew`, `guests`, or `hh-<householdId>`).
 */
weddingRouter.post('/pusher/auth', async (req: Request, res: Response) => {
  const socketId = String(req.body?.socket_id || '').trim();
  const channelName = String(req.body?.channel_name || '').trim();
  const match = channelName.match(
    /^private-wedding-([a-f0-9]{24})-(planner|host|crew|guests|hh-([a-f0-9]{24}))$/i
  );
  if (!socketId || !match) {
    return res.status(403).json({ error: 'Invalid or unauthorized Pusher channel.' });
  }

  const weddingId = match[1];
  const scope = match[2].toLowerCase();
  const targetHouseholdId = match[3];

  const wedding = await getWeddingModelDef()
    .findById(weddingId)
    .select('_id agencyId')
    .lean();
  if (!wedding) {
    return res.status(404).json({ error: 'Wedding not found.' });
  }

  const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
    allowPreviewToken: false,
  }).catch(() => null);
  const isPlannerOwner = Boolean(
    planner &&
      !planner.isPreviewSession &&
      canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
  );

  let authorized = isPlannerOwner;

  if (!authorized && scope === 'host') {
    const hostCookie = req.cookies?.[HOST_COOKIE_NAME];
    const bearer = req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';
    const token = typeof hostCookie === 'string' && hostCookie ? hostCookie : bearer;
    if (token) {
      try {
        const decoded = verifyWeddingUserJwt(token);
        const liveUser = await getWeddingUserModel()
          .findById(decoded.userId)
          .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
          .lean();
        if (liveUser && liveUser.isActive) {
          const wedUser = normalizeWeddingUserPayload(liveUser);
          authorized = canUserAccessWedding(wedUser, String(wedding.agencyId), String(wedding._id));
        }
      } catch {
        // fallback below
      }
    }
    if (!authorized) {
      const coreUser = await resolveWeddingUserFromCoreToken(req, { allowHost: true }).catch(() => null);
      if (coreUser) {
        authorized = canUserAccessWedding(coreUser, String(wedding.agencyId), String(wedding._id));
      }
    }
    if (!authorized) {
      const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));
      authorized = Boolean(scoped && (scoped.role === 'HOST' || scoped.role === 'PLANNER'));
    }
  } else if (!authorized && scope === 'crew') {
    const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));
    if (scoped && scoped.role === 'CREW') {
      authorized = true;
    } else {
      const passToken = String(req.headers['x-crew-pass-token'] || req.body?.passToken || '').trim();
      const pin = String(req.headers['x-crew-pin'] || req.body?.pin || '').trim();
      if (passToken) {
        try {
          const pass = await validateCrewPassAccess(passToken, pin);
          authorized = String(pass.weddingId) === String(wedding._id);
        } catch {
          authorized = false;
        }
      }
    }
  } else if (!authorized && scope === 'guests') {
    const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));
    authorized = Boolean(scoped && scoped.role !== 'MOMENTS_VIEWER');
  } else if (!authorized && scope.startsWith('hh-') && targetHouseholdId) {
    const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id), targetHouseholdId);
    authorized = Boolean(scoped && scoped.role === 'GUEST');
  }

  if (!authorized) {
    return res.status(403).json({ error: 'Forbidden: unauthorized Pusher channel subscription.' });
  }

  const authPayload = authorizeWeddingPusherChannel(socketId, channelName);
  if (!authPayload) {
    return res.status(503).json({ error: 'Pusher is not configured on this server.' });
  }
  return res.json(authPayload);
});

const UnifiedSlugOtpRequestSchema = z.object({
  identifier: z.string().min(3),
  identifierType: z.enum(['phone', 'email']),
  accessToken: z.string().min(4).max(80).optional(),
  familyInviteCode: z.string().min(3).max(32).optional(),
  momentsViewerCode: z.string().min(4).max(32).optional(),
  memberName: z.string().min(2).max(100).optional(),
});

/**
 * Public Wedding Invitation Cover (`GET /api/wedding/:slug/public-invite`):
 * Returns strictly public cover data (couple names, cover card/video, cultural greeting,
 * base theme, enabledLocales) with ZERO private venues, ceremony schedules, feed posts, or logistics.
 */
weddingRouter.get('/:slug/public-invite', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
      allowLocalDevBypass: Boolean(wedding.isDemo || wedding.status === 'draft'),
    });
    const isDemoPlannerPreview = Boolean(
      (wedding.isDemo || wedding.status === 'draft') &&
        planner &&
        canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    if ((wedding.isDemo || wedding.status === 'draft') && !isDemoPlannerPreview) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }

    const publishedCoverMedia =
      wedding.customInviteMedia?.status === 'published'
        ? {
            url: wedding.customInviteMedia.url,
            mediaType: wedding.customInviteMedia.mediaType,
          }
        : null;

    const ceremoniesForHero = await getCeremonyModel()
      .find({ weddingId: wedding._id })
      .select('_id isPrivate')
      .sort({ sortOrder: 1 })
      .lean();
    const publicCeremonyCount = ceremoniesForHero.filter((c: any) => !c.isPrivate).length;

    const storage = getStorageAdapter();
    const signOptionalArtwork = async (key?: string): Promise<string> => {
      const trimmed = String(key || '').trim();
      if (!trimmed) return '';
      try {
        return await storage.createPresignedDownloadUrl(trimmed, 3600);
      } catch {
        return '';
      }
    };
    const [
      backdropWebpUrl,
      archFrameWebpUrl,
      crestWebpUrl,
      guestCoupleStory,
      royalHaveliMedia,
      publicGamesRaw,
      publicHero,
    ] = await Promise.all([
      signOptionalArtwork((wedding as any).backdropWebpKey),
      signOptionalArtwork((wedding as any).archFrameWebpKey),
      signOptionalArtwork((wedding as any).crestWebpKey),
      resolveSignedCoupleStory(wedding, { onlyWhenEnabled: true, forPublicGuest: true }),
      resolveSignedRoyalHaveliMedia(wedding, { forPublicGuest: true }),
      getWeddingGameModel()
        .find({
          weddingId: wedding._id,
          isEnabled: true,
          type: { $in: ['trivia', 'predictions', 'this_or_that'] },
        })
        .select('type title description questions')
        .lean(),
      resolveInviteHeroForHousehold({
        wedding,
        ceremonies: ceremoniesForHero as any[],
        isPublicNeutral: true,
      }),
    ]);

    const publicGames = (publicGamesRaw || []).map((g: any) => ({
      _id: String(g._id),
      type: g.type,
      title: g.title,
      description: g.description || '',
      questions: Array.isArray(g.questions)
        ? g.questions.map((q: any) => ({
            questionId: q.questionId,
            prompt: q.prompt,
            options: Array.isArray(q.options) ? q.options : [],
          }))
        : [],
    }));

    return res.json({
      weddingId: String(wedding._id),
      slug: wedding.subdomainSlug,
      title: wedding.title,
      coupleNames: wedding.coupleNames,
      startDate: wedding.startDate,
      endDate: wedding.endDate,
      venueCity: wedding.venueCity,
      venueSetting: wedding.venueSetting || 'city_banquet',
      sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
      tonePackKey: wedding.tonePackKey,
      status: wedding.status,
      lifecycleStatus: (wedding as any).lifecycleStatus || 'active',
      completedAt: (wedding as any).completedAt || null,
      officialAlbumUrl:
        (wedding as any).lifecycleStatus === 'completed'
          ? wedding.officialAlbumUrl || null
          : null,
      officialAlbumLabel:
        (wedding as any).lifecycleStatus === 'completed'
          ? wedding.officialAlbumLabel || null
          : null,
      isDemoPlannerPreview,
      publicCeremonyCount,
      hero: publicHero,
      hasWeddingGuide: Array.isArray(wedding.weddingGuideItems) && wedding.weddingGuideItems.length > 0,
      allowMomentsViewerSharing: Boolean(wedding.rsvpConfig?.allowMomentsViewerSharing),
      coverMedia: publishedCoverMedia,
      baseThemeTokens: wedding.baseThemeTokens,
      themePresetKey: wedding.themePresetKey,
      inviteCardMode: (wedding as any).inviteCardMode || 'layered_theme',
      customCrestUrl: crestWebpUrl || wedding.customCrestUrl || '',
      customCoverBannerUrl: backdropWebpUrl || wedding.customCoverBannerUrl || '',
      backdropWebpUrl,
      archFrameWebpUrl,
      crestWebpUrl,
      customPaletteOverrides: wedding.customPaletteOverrides || null,
      defaultLocale: wedding.defaultLocale,
      enabledLocales: wedding.enabledLocales,
      ...(guestCoupleStory ? { coupleStory: guestCoupleStory } : {}),
      royalHaveliMedia,
      royalHaveliEtiquette: (wedding as any).royalHaveliEtiquette || null,
      ...(publicGames.length > 0 ? { publicGames } : {}),
      toneCopy: {
        default: {
          blessingHeader: wedding.toneCopy?.default?.blessingHeader || '',
          greeting: wedding.toneCopy?.default?.greeting || '',
          welcomeLine: wedding.toneCopy?.default?.welcomeLine || '',
          rsvpPrompt: wedding.toneCopy?.default?.rsvpPrompt || '',
        },
        locales: wedding.toneCopy?.locales || {},
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Unified Slug Auth OTP Request (`POST /api/wedding/:slug/auth/otp/request`):
 * Resolves `PLANNER > HOST > CREW > GUEST`, supports joining via `familyInviteCode`,
 * rejects unlisted contacts with 404 BEFORE burning OTP, and blocks reserved route slugs.
 */
weddingRouter.post('/:slug/auth/otp/request', weddingOtpRequestLimiter, async (req: Request, res: Response) => {
  const parsed = UnifiedSlugOtpRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    const planner = await resolvePlannerSessionFromRequest(req);
    const out = await requestUnifiedSlugOtp({
      slug: String(req.params.slug),
      identifier: parsed.data.identifier,
      identifierType: parsed.data.identifierType,
      accessToken: parsed.data.accessToken,
      familyInviteCode: parsed.data.familyInviteCode,
      momentsViewerCode: parsed.data.momentsViewerCode,
      memberName: parsed.data.memberName,
      plannerPreviewAgencyId: planner?.agencyId || null,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({
      error: err.message,
      code: err.code,
      ...(err.canUseMomentsViewer !== undefined ? { canUseMomentsViewer: err.canUseMomentsViewer } : {}),
      ...(err.needsMemberName !== undefined ? { needsMemberName: err.needsMemberName } : {}),
    });
  }
});

const UnifiedSlugOtpVerifySchema = z.object({
  challengeId: z.string().min(6),
  code: z.string().length(6),
});

/**
 * Unified Slug Auth OTP Verify (`POST /api/wedding/:slug/auth/otp/verify`):
 * Sets agency-wide `wed_planner_sid` for PLANNER or namespaced `wed_sid_<weddingId>` (`endDate + 30d`)
 * for HOST / CREW / GUEST, returning `{ role, defaultRoute, allowedRoutes, linkedHouseholdId }`.
 */
weddingRouter.post('/:slug/auth/otp/verify', weddingOtpVerifyLimiter, async (req: Request, res: Response) => {
  const parsed = UnifiedSlugOtpVerifySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }

  try {
    const out = await verifyUnifiedSlugOtp({
      slug: String(req.params.slug),
      challengeId: parsed.data.challengeId,
      code: parsed.data.code,
      userAgent: req.headers['user-agent'],
    });
    if ((out as any).requiresSlotClaim) {
      const slotOut = out as any;
      return res.json({
        verified: true,
        requiresSlotClaim: true,
        claimToken: slotOut.claimToken,
        weddingId: slotOut.weddingId,
        slug: slotOut.slug,
        householdId: slotOut.householdId,
        householdName: slotOut.householdName,
        claimableMembers: slotOut.claimableMembers,
      });
    }
    const sessionOut = out as any;
    res.cookie(sessionOut.cookieName, sessionOut.cookieToken, buildFirstPartyCookieOptions(sessionOut.expiresAt, req));
    return res.json({
      verified: true,
      requiresSlotClaim: false,
      role: sessionOut.role,
      weddingId: sessionOut.weddingId,
      slug: sessionOut.slug,
      cookieName: sessionOut.cookieName,
      defaultRoute: sessionOut.defaultRoute,
      allowedRoutes: sessionOut.allowedRoutes,
      linkedHouseholdId: sessionOut.linkedHouseholdId,
      memberId: sessionOut.memberId || null,
      joinedViaInviteCode: Boolean(sessionOut.joinedViaInviteCode),
      joinedViaSlotClaim: Boolean(sessionOut.joinedViaSlotClaim),
      joinedAsMomentsViewer: Boolean(sessionOut.joinedAsMomentsViewer),
      expiresAt: sessionOut.expiresAt,
    });
  } catch (err: any) {
    return res.status(err.status || 401).json({
      error: err.message,
      code: err.code,
      ...(err.canUseMomentsViewer !== undefined ? { canUseMomentsViewer: err.canUseMomentsViewer } : {}),
    });
  }
});

const ClaimSlotSchema = z.object({
  claimToken: z.string().min(10),
  memberId: z.string().min(12),
});

/**
 * Post-OTP Atomic Family Slot Claim (`POST /api/wedding/:slug/auth/claim-slot`):
 * Links a verified phone/email to a pre-listed unclaimed family member slot without typing any invite code.
 */
weddingRouter.post('/:slug/auth/claim-slot', weddingSlotClaimLimiter, async (req: Request, res: Response) => {
  const parsed = ClaimSlotSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.flatten().fieldErrors });
  }
  try {
    const out = await claimHouseholdMemberSlot({
      slug: String(req.params.slug),
      claimToken: parsed.data.claimToken,
      memberId: parsed.data.memberId,
      userAgent: req.headers['user-agent'],
    });
    res.cookie(out.cookieName, out.cookieToken, buildFirstPartyCookieOptions(out.expiresAt, req));
    return res.json({
      verified: true,
      role: out.role,
      weddingId: out.weddingId,
      slug: out.slug,
      cookieName: out.cookieName,
      defaultRoute: out.defaultRoute,
      allowedRoutes: out.allowedRoutes,
      linkedHouseholdId: out.linkedHouseholdId,
      memberId: out.memberId,
      memberName: out.memberName,
      joinedViaSlotClaim: true,
      expiresAt: out.expiresAt,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Guest / Host Per-Wedding Logout (`POST /api/wedding/:slug/session/logout`):
 * Revokes the active `GuestSession` in MongoDB and clears `wed_sid_<weddingId>` + `wed_host_sid`
 * with matching first-party cookie flags (and optionally `wed_planner_sid` if `clearPlanner=true`).
 */
weddingRouter.post('/:slug/session/logout', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).select('_id').lean();
    const clearOpts = buildClearCookieOptions(req);

    if (wedding) {
      const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));
      if (scoped?.sessionId) {
        await getGuestSessionModel().updateOne(
          { _id: scoped.sessionId, revokedAt: null },
          { $set: { revokedAt: new Date() } }
        );
      }
      res.clearCookie(getWeddingSessionCookieName(String(wedding._id)), clearOpts);
    }

    res.clearCookie(HOST_COOKIE_NAME, clearOpts);
    if (req.body?.clearPlanner === true || req.query.clearPlanner === '1') {
      res.clearCookie(PLANNER_COOKIE_NAME, clearOpts);
    }

    return res.json({ success: true });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Resolves the active role/cover context for `weds.tharo.tech/<slug>` (including Demo Planner Preview).
 */
weddingRouter.get('/:slug/session', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
      allowLocalDevBypass: Boolean(wedding.isDemo || wedding.status === 'draft'),
    });
    const isAgencyPlanner = Boolean(
      planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    const isDemoPlannerPreview = Boolean((wedding.isDemo || wedding.status === 'draft') && isAgencyPlanner);

    if ((wedding.isDemo || wedding.status === 'draft') && !isDemoPlannerPreview) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }

    const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));
    if (scoped) {
      let crewPassToken: string | null = null;
      if (scoped.role === 'CREW' && scoped.verifiedIdentifier) {
        const cleanId = String(scoped.verifiedIdentifier).trim();
        const passDoc = await getCrewPassModel()
          .findOne({
            weddingId: wedding._id,
            revokedAt: null,
            expiresAt: { $gt: new Date() },
            $or: [{ phoneE164: cleanId }, { email: cleanId.toLowerCase() }],
          })
          .select('passToken')
          .lean();
        crewPassToken = passDoc?.passToken || null;
      }
      return res.json({
        authenticated: true,
        role: scoped.role,
        isDemoPlannerPreview: false,
        hasPlannerAccess: isAgencyPlanner,
        weddingId: String(wedding._id),
        slug: wedding.subdomainSlug,
        linkedHouseholdId: scoped.householdId || null,
        crewPassToken,
        ...buildRbacRoutesForRole(wedding.subdomainSlug, scoped.role),
      });
    }

    if (isAgencyPlanner) {
      const sampleHh = wedding.isDemo
        ? await getHouseholdModel().findOne({ weddingId: wedding._id }).select('_id accessToken').lean()
        : null;
      return res.json({
        authenticated: true,
        role: 'PLANNER',
        isDemoPlannerPreview,
        hasPlannerAccess: true,
        weddingId: String(wedding._id),
        slug: wedding.subdomainSlug,
        ...buildRbacRoutesForRole(wedding.subdomainSlug, 'PLANNER'),
        sampleGuestToken: sampleHh?.accessToken || null,
      });
    }

    return res.json({
      authenticated: false,
      role: null,
      isDemoPlannerPreview: false,
      weddingId: String(wedding._id),
      slug: wedding.subdomainSlug,
      title: wedding.title,
      coupleNames: wedding.coupleNames,
      startDate: wedding.startDate,
      endDate: wedding.endDate,
      venueCity: wedding.venueCity,
      baseThemeTokens: wedding.baseThemeTokens,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, code: err.code });
  }
});

/**
 * Live Apple & Google Calendar subscription feed (`GET /api/wedding/:slug/calendar.ics`
 * and rewritten `weds.tharo.tech/<slug>/calendar.ics` / `/weds/<slug>/calendar.ics`).
 * - Strictly Gate 1 filtered: unauthenticated requests include non-private ceremonies only;
 *   requests with `?token=<accessToken>` or valid household/planner session resolve exact tier/ceremony scope.
 * - Demo weddings remain 404 to public without a matching Planner session.
 */
weddingRouter.get('/:slug/calendar.ics', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).send('Wedding not found.');

    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
      allowLocalDevBypass: Boolean(wedding.isDemo || wedding.status === 'draft'),
    });
    const isPlannerOwner = Boolean(
      planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    if ((wedding.isDemo || wedding.status === 'draft') && !isPlannerOwner) {
      return res.status(404).send('Wedding not found.');
    }

    const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));
    if (scoped?.role === 'MOMENTS_VIEWER') {
      return res.status(403).send('Virtual Moments passes do not include ceremony schedules.');
    }

    const ceremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id })
      .sort({ sortOrder: 1 })
      .lean();

    const tokenParam = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const hhIdParam = typeof req.query.householdId === 'string' ? req.query.householdId.trim() : '';
    const Household = getHouseholdModel();

    let household: any = null;
    if (tokenParam) {
      household = await Household.findOne({ weddingId: wedding._id, accessToken: tokenParam }).lean();
    } else if (scoped?.householdId) {
      household = await Household.findOne({ _id: scoped.householdId, weddingId: wedding._id }).lean();
    } else if (isPlannerOwner && hhIdParam) {
      household = await Household.findOne({ _id: hhIdParam, weddingId: wedding._id }).lean();
    }

    const visibleCeremonies = household
      ? (await resolvePortalCeremonyStateForHousehold(wedding as any, ceremonies as any, household))
          .visibleCeremonies
      : (ceremonies as any[]).filter((c) => !c.isPrivate);

    const attendingOnly = req.query.attendingOnly === '1' || req.query.attendingOnly === 'true';
    const ics = buildHouseholdIcsCalendar(wedding as any, visibleCeremonies as any, {
      household: household || undefined,
      attendingOnly,
      hidePrivateVenueDetails: !household,
    });
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', `inline; filename="${wedding.subdomainSlug}-schedule.ics"`);
    res.setHeader('Cache-Control', 'no-cache, max-age=0');
    return res.send(ics);
  } catch (err: any) {
    return res.status(err.status || 400).send(err.message || 'Invalid calendar request.');
  }
});

/**
 * Dining Table QR routes retired in Event Planner OS Phase 1 (backup: backup/moments-future-scope).
 */

/**
 * Read-Only Live Caterer Link Endpoints:
 *   - `GET /api/wedding/caterer/:slug?t=<token>`
 *   - `GET /api/wedding/:slug/caterer?t=<token>`
 * Strictly zero guest PII (returns only agency/wedding header, live ceremony status & RSVP-driven meal/bar counts).
 */
function formatVenueDateRangeLabel(startIso: any, endIso: any, venueTimezone: string): string {
  try {
    const start = new Date(startIso);
    const end = new Date(endIso || startIso);
    if (Number.isNaN(start.getTime())) return '';
    const safeTz = venueTimezone || 'Asia/Kolkata';
    const partFmt = (opts: Intl.DateTimeFormatOptions, d: Date) =>
      new Intl.DateTimeFormat('en-IN', { timeZone: safeTz, ...opts }).format(d);
    const startDay = partFmt({ day: 'numeric' }, start);
    const startMonth = partFmt({ month: 'short' }, start);
    const startYear = partFmt({ year: 'numeric' }, start);
    const endDay = partFmt({ day: 'numeric' }, end);
    const endMonth = partFmt({ month: 'short' }, end);
    const endYear = partFmt({ year: 'numeric' }, end);
    if (startYear === endYear && startMonth === endMonth && startDay === endDay) {
      return `${startDay} ${startMonth} ${startYear}`;
    }
    if (startYear === endYear && startMonth === endMonth) {
      return `${startDay}–${endDay} ${startMonth} ${startYear}`;
    }
    if (startYear === endYear) {
      return `${startDay} ${startMonth} – ${endDay} ${endMonth} ${endYear}`;
    }
    return `${startDay} ${startMonth} ${startYear} – ${endDay} ${endMonth} ${endYear}`;
  } catch {
    return '';
  }
}

function formatCeremonyDateTimeLabel(startIso: any, venueTimezone: string, delayMinutes = 0): string {
  try {
    const dt = new Date(new Date(startIso).getTime() + Number(delayMinutes || 0) * 60_000);
    if (Number.isNaN(dt.getTime())) return '';
    const safeTz = venueTimezone || 'Asia/Kolkata';
    const dayDate = new Intl.DateTimeFormat('en-IN', {
      timeZone: safeTz,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(dt);
    const timePart = new Intl.DateTimeFormat('en-IN', {
      timeZone: safeTz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
    return `${dayDate} · ${timePart}`;
  } catch {
    return '';
  }
}

async function handleCatererSheetGet(req: Request, res: Response) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });

    const tokenParam = String(req.query.t || '').trim();
    const expectedToken = String(wedding.catererLinkToken || '').trim();
    const a = Buffer.from(tokenParam, 'utf8');
    const b = Buffer.from(expectedToken, 'utf8');
    const hasValidCatererToken =
      Boolean(wedding.catererLinkEnabled && expectedToken && tokenParam) &&
      a.length === b.length &&
      crypto.timingSafeEqual(a, b);

    if (!hasValidCatererToken) {
      if (wedding.isDemo || wedding.status === 'draft') {
        const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
          allowLocalDevBypass: true,
        });
        const isOwner = Boolean(planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)));
        if (!isOwner) return res.status(404).json({ error: 'Wedding not found.' });
      }
      return res.status(403).json({
        error: !wedding.catererLinkEnabled || !expectedToken || !tokenParam
          ? 'Live caterer link is disabled or invalid.'
          : 'Invalid caterer access token.',
        code: 'CATERER_LINK_FORBIDDEN',
      });
    }

    const [agencyDoc, summary] = await Promise.all([
      getWeddingAgencyModel().findById(wedding.agencyId).select('name').lean(),
      computeWeddingCateringSummary(String(wedding._id)),
    ]);
    const venueTimezone = wedding.venueTimezone || 'Asia/Kolkata';
    const agencyName = String(agencyDoc?.name || 'Wedding Hospitality').trim();
    const dateRangeLabel = formatVenueDateRangeLabel(wedding.startDate, wedding.endDate, venueTimezone);

    const safePerCeremony = summary.perCeremony.map((row) => ({
      ceremonyId: row.ceremonyId,
      title: row.title,
      phaseKey: row.phaseKey,
      startTime: row.startTime,
      endTime: row.endTime,
      dateTimeFormatted: formatCeremonyDateTimeLabel(row.startTime, venueTimezone, row.delayMinutes),
      delayMinutes: row.delayMinutes,
      state: row.state,
      liveState: row.state,
      venueName: row.venueName,
      usingBackupVenue: row.usingBackupVenue,
      venueSwapped: row.usingBackupVenue,
      ...(row.servingStyle ? { servingStyle: row.servingStyle } : {}),
      servesFood: row.servesFood,
      servesBar: row.servesBar,
      pureVegOnly: row.pureVegOnly,
      barDisabled: row.barDisabled,
      counts: row.counts,
      foodBreakdown: row.foodBreakdown,
      drinkBreakdown: row.drinkBreakdown,
      attendingCount: row.attendingCount,
      maybeCount: row.maybeCount,
      pendingCount: row.pendingCount,
      declinedCount: row.declinedCount,
      vegCount: row.vegCount,
      jainCount: row.jainCount,
      nonVegCount: row.nonVegCount,
      chauviharCount: row.chauviharCount,
      kidsCount: row.kidsCount,
      barCount: row.barCount,
      configuredDietaryCounts: row.configuredDietaryCounts,
      allergySummary: row.allergySummary,
    }));
    return res.json({
      agency: { name: agencyName },
      wedding: {
        title: wedding.title,
        coupleNames: wedding.coupleNames,
        city: wedding.venueCity,
        dateRangeLabel,
        venueTimezone,
      },
      rsvpMenuConfig: summary.rsvpMenuConfig,
      dashboardAllCeremonies: summary.dashboardAllCeremonies,
      mealNotesCount: summary.mealNotesCount ?? 0,
      drinkNotesCount: summary.drinkNotesCount ?? 0,
      perCeremony: safePerCeremony,
      weddingTitle: wedding.title,
      coupleNames: wedding.coupleNames,
      venueCity: wedding.venueCity,
      venueTimezone,
      generatedAt: new Date().toISOString(),
      rsvpConfig: summary.rsvpConfig,
      summary: {
        totalAttendingPax: summary.totalAttendingPax,
        totalMaybePax: summary.totalMaybePax,
        vegCount: summary.vegCount,
        jainCount: summary.jainCount,
        nonVegCount: summary.nonVegCount,
        kidsCount: summary.kidsCount,
        barGuestsCount: summary.barGuestsCount,
        chauviharCount: summary.chauviharCount,
        allEventsTotals: summary.allEventsTotals,
        allergySummary: summary.allergySummary,
        mealNotesCount: summary.mealNotesCount ?? 0,
        drinkNotesCount: summary.drinkNotesCount ?? 0,
        perCeremony: safePerCeremony,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
}

weddingRouter.get('/caterer/:slug', handleCatererSheetGet);
weddingRouter.get('/:slug/caterer', handleCatererSheetGet);

/**
 * Read-Only Hotel Front-Desk Link Endpoints (`GET /api/wedding/:slug/hotel-desk?t=<token>`)
 * Strictly scoped to ONE hotelName; timing-safe token + optional 4-digit PIN (`x-hotel-pin`);
 * zero guest phone numbers, zero catering, zero broadcast, zero other-hotel leakage.
 */
async function resolveScopedHotelDeskAccess(req: Request, res: Response) {
  const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
  const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
  if (!wedding) {
    res.status(404).json({ error: 'Wedding not found.' });
    return null;
  }
  const tokenParam = String(req.query.t || req.headers['x-hotel-token'] || '').trim();
  const tokBuf = tokenParam ? Buffer.from(tokenParam, 'utf8') : null;
  const matchedLink = tokBuf
    ? (wedding.hotelDeskLinks || []).find((l: any) => {
        if (!l?.enabled || !l?.token) return false;
        const expectedBuf = Buffer.from(String(l.token), 'utf8');
        return tokBuf.length === expectedBuf.length && crypto.timingSafeEqual(tokBuf, expectedBuf);
      })
    : undefined;
  if (!matchedLink && (wedding.isDemo || wedding.status === 'draft')) {
    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id), {
      allowLocalDevBypass: true,
    });
    const isOwner = Boolean(planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)));
    if (!isOwner) {
      res.status(404).json({ error: 'Wedding not found.' });
      return null;
    }
  }
  if (!tokenParam) {
    res.status(403).json({ error: 'Missing Hotel Desk access token.', code: 'HOTEL_LINK_FORBIDDEN' });
    return null;
  }
  if (!matchedLink) {
    res.status(403).json({ error: 'Hotel Desk link is invalid or revoked.', code: 'HOTEL_LINK_FORBIDDEN' });
    return null;
  }
  const needsPin = Boolean(matchedLink.hasPin && matchedLink.pinHash);
  const rawPin = String(req.headers['x-hotel-pin'] || req.query.pin || '').trim();
  if (needsPin && !rawPin) {
    return { wedding, link: matchedLink, pinRequired: true as const };
  }
  if (needsPin) {
    const providedHash = hashWeddingSecret(rawPin, 'hotel_desk_pin_v1');
    const a = Buffer.from(providedHash, 'hex');
    const b = Buffer.from(String(matchedLink.pinHash), 'hex');
    if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(403).json({ error: 'Incorrect Hotel Desk PIN.', code: 'INVALID_HOTEL_PIN' });
      return null;
    }
  }
  return { wedding, link: matchedLink, pinRequired: false as const };
}

weddingRouter.get('/:slug/hotel-desk', weddingPinVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const ctx = await resolveScopedHotelDeskAccess(req, res);
    if (!ctx) return;
    if (ctx.pinRequired) {
      return res.status(200).json({
        pinRequired: true,
        weddingTitle: ctx.wedding.title,
        hotelName: ctx.link.hotelName,
      });
    }

    const effectiveConfig = resolveEffectiveHospitalityConfig(ctx.wedding, ctx.link);
    const cols = effectiveConfig.columns;

    const hotelRegex = new RegExp(
      `^${String(ctx.link.hotelName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      'i'
    );
    const rooms = await getRoomModel()
      .find({
        weddingId: ctx.wedding._id,
        agencyId: ctx.wedding.agencyId,
        hotelName: hotelRegex,
        visibility: { $ne: 'maintenance' },
      })
      .sort({ wing: 1, floor: 1, roomNumber: 1 })
      .lean();

    const assignedIds = Array.from(
      new Set(rooms.map((r: any) => (r.assignedHouseholdId ? String(r.assignedHouseholdId) : '')).filter(Boolean))
    );
    const households = assignedIds.length
      ? await getHouseholdModel()
          .find({
            _id: { $in: assignedIds.map((id) => new Types.ObjectId(id)) },
            weddingId: ctx.wedding._id,
          })
          .select('householdName elderlyFlag seniorAssisted earlyArrivalRequested lateCheckoutRequested wheelchairNeeded cribNeeded importantNotes sectionNotes members._id members.fullName members.ageGroup members.age members.dateOfBirth members.gender members.dietaryTags members.idDateOfBirth members.idDocKey members.idDocumentType members.idMaskedOnServer members.idMaskedLast4 members.idNumberEncrypted members.travelLegs')
          .lean()
      : [];
    const hhMap = new Map<string, any>();
    for (const h of households) hhMap.set(String(h._id), h);

    const rows = rooms.map((r: any) => {
      const hh = r.assignedHouseholdId ? hhMap.get(String(r.assignedHouseholdId)) : null;
      const effHamper = normalizeHamperStatus(r.hamperStatus, r.hamperPlaced);
      return {
        roomId: String(r._id),
        roomNumber: r.roomNumber,
        wing: r.wing || '',
        floor: r.floor || '',
        unitType: r.unitType || 'room',
        roomType: r.roomType || 'standard',
        capacity: typeof r.capacity === 'number' ? r.capacity : 2,
        elderFriendly: Boolean(r.elderFriendly || hh?.elderlyFlag || hh?.seniorAssisted),
        isAccessible: Boolean(r.isAccessible || hh?.wheelchairNeeded),
        visibility: r.visibility,
        keyHandedOver: Boolean(r.keyHandedOver),
        keyHandedOverAt: r.keyHandedOverAt || null,
        hamperPlaced: Boolean(r.hamperPlaced),
        hamperStatus: effHamper,
        hamperTier: cols.hamperDetails ? (r.hamperTier || '') : '',
        hamperNotes: cols.hamperDetails ? (r.hamperNotes || '') : '',
        hamperUpdatedAt: r.hamperUpdatedAt || null,
        earlyArrivalReserved: Boolean(r.earlyArrivalReserved || hh?.earlyArrivalRequested),
        lateCheckoutReserved: Boolean(r.lateCheckoutReserved || hh?.lateCheckoutRequested),
        wheelchairNeeded: cols.accessibility ? Boolean(hh?.wheelchairNeeded) : false,
        cribNeeded: cols.accessibility ? Boolean(hh?.cribNeeded) : false,
        careNotes: cols.accessibility ? (hh?.importantNotes || '') : '',
        checkInDate: cols.stayAndArrival ? (r.checkInDate || ctx.wedding.startDate) : null,
        checkOutDate: cols.stayAndArrival ? (r.checkOutDate || ctx.wedding.endDate) : null,
        householdName: hh?.householdName || null,
        guests: hh
          ? (hh.members || []).map((m: any) => {
              const arrLeg = (m.travelLegs || []).find((l: any) => l.direction === 'arrival') || m.travelLegs?.[0];
              const depLeg = (m.travelLegs || []).find((l: any) => l.direction === 'departure');
              let idNumberOut: string | null = null;
              if (cols.idProofKyc && ctx.wedding.maskSensitiveIds === false && m.idNumberEncrypted) {
                try {
                  idNumberOut = decryptSecret(m.idNumberEncrypted) || null;
                } catch {
                  idNumberOut = null;
                }
              }
              return {
                memberId: String(m._id),
                fullName: m.fullName,
                ageGroup: m.ageGroup || 'adult',
                age: typeof m.age === 'number' ? m.age : null,
                dateOfBirth: m.dateOfBirth || m.idDateOfBirth || null,
                gender: m.gender || null,
                carrierCode: cols.stayAndArrival ? (arrLeg?.carrierCode || '') : '',
                arrivalTime: cols.stayAndArrival ? (arrLeg?.arrivalTime || null) : null,
                departureCarrier: cols.departureFlight ? (depLeg?.carrierCode || '') : '',
                departureTime: cols.departureFlight ? (depLeg?.departureTime || depLeg?.arrivalTime || null) : null,
                dietaryTags: cols.dietaryAndAllergy ? (m.dietaryTags || []) : [],
                hasIdDoc: cols.idProofKyc ? Boolean(m.idDocKey) : false,
                idDocumentType: cols.idProofKyc ? (m.idDocumentType || null) : null,
                idMaskedOnServer: cols.idProofKyc ? Boolean(m.idMaskedOnServer) : false,
                idMaskedLast4: cols.idProofKyc ? (m.idMaskedLast4 || null) : null,
                idNumber: idNumberOut,
              };
            })
          : [],
      };
    });

    const totalGuests = rows.reduce((sum, r) => sum + r.guests.length, 0);
    const verifiedIds = cols.idProofKyc
      ? rows.reduce((sum, r) => sum + r.guests.filter((g: any) => g.hasIdDoc).length, 0)
      : 0;
    const earlyCheckIns = rows.filter((r) => r.earlyArrivalReserved).length;

    return res.json({
      pinRequired: false,
      weddingTitle: ctx.wedding.title,
      coupleNames: ctx.wedding.coupleNames,
      hotelName: ctx.link.hotelName,
      venueTimezone: ctx.wedding.venueTimezone || 'Asia/Kolkata',
      hotelCheckInHour: Number.isFinite(Number(ctx.wedding.rsvpConfig?.hotelCheckInHour))
        ? Number(ctx.wedding.rsvpConfig?.hotelCheckInHour)
        : 14,
      hotelCheckInMinute: Number.isFinite(Number(ctx.wedding.rsvpConfig?.hotelCheckInMinute))
        ? Number(ctx.wedding.rsvpConfig?.hotelCheckInMinute)
        : 0,
      hotelCheckOutHour: Number.isFinite(Number(ctx.wedding.rsvpConfig?.hotelCheckOutHour))
        ? Number(ctx.wedding.rsvpConfig?.hotelCheckOutHour)
        : 11,
      hotelCheckOutMinute: Number.isFinite(Number(ctx.wedding.rsvpConfig?.hotelCheckOutMinute))
        ? Number(ctx.wedding.rsvpConfig?.hotelCheckOutMinute)
        : 0,
      hotelCheckoutNote: ctx.wedding.rsvpConfig?.hotelCheckoutNote || '',
      helpdeskContacts: (ctx.wedding.helpdeskContacts || []).filter((c: any) => c?.enabled !== false),
      generatedAt: new Date().toISOString(),
      config: effectiveConfig,
      stats: {
        assignedRooms: rows.filter((r) => Boolean(r.householdName)).length,
        totalRooms: rows.length,
        totalGuests,
        earlyCheckIns,
        verifiedIds,
      },
      rooms: rows,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

weddingRouter.patch('/:slug/hotel-desk/rooms/:roomId/hamper', weddingPinVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const ctx = await resolveScopedHotelDeskAccess(req, res);
    if (!ctx) return;
    if (ctx.pinRequired) {
      return res.status(403).json({ error: 'PIN required to update hamper status.', code: 'PIN_REQUIRED' });
    }
    const effectiveConfig = resolveEffectiveHospitalityConfig(ctx.wedding, ctx.link);
    if (!effectiveConfig.allowDeskHamperEdit) {
      return res.status(403).json({
        error: 'Hamper updates are disabled on this hospitality desk link.',
        code: 'HAMPER_EDIT_DISABLED',
      });
    }
    const roomId = String(req.params.roomId || '');
    if (!Types.ObjectId.isValid(roomId)) {
      return res.status(400).json({ error: 'Invalid roomId.' });
    }
    const allowedStatuses = new Set(['not_needed', 'pending', 'packed', 'placed_in_room', 'handed_over']);
    const nextStatus = String(req.body?.hamperStatus || '').trim();
    if (!allowedStatuses.has(nextStatus)) {
      return res.status(400).json({ error: 'Invalid hamperStatus.' });
    }
    const hotelRegex = new RegExp(
      `^${String(ctx.link.hotelName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      'i'
    );
    const updated = await getRoomModel().findOneAndUpdate(
      { _id: roomId, weddingId: ctx.wedding._id, agencyId: ctx.wedding.agencyId, hotelName: hotelRegex },
      {
        $set: {
          hamperStatus: nextStatus,
          hamperPlaced: nextStatus === 'placed_in_room' || nextStatus === 'handed_over',
          ...(req.body?.hamperTier !== undefined ? { hamperTier: String(req.body.hamperTier || '').trim().slice(0, 60) } : {}),
          ...(req.body?.hamperNotes !== undefined ? { hamperNotes: String(req.body.hamperNotes || '').trim().slice(0, 400) } : {}),
          hamperUpdatedBy: `hotel_desk:${ctx.link.hotelName}`,
          hamperUpdatedAt: new Date(),
        },
        $inc: { version: 1 },
      },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ error: 'Room not found for this hotel desk link.' });

    await emitWeddingDomainEvent({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      eventName: 'room.hamper_updated',
      audience: 'all',
      data: {
        roomId: String(updated._id),
        roomNumber: updated.roomNumber,
        hamperStatus: updated.hamperStatus,
        hamperPlaced: Boolean(updated.hamperPlaced),
      },
    }).catch(() => {});

    return res.json({
      ok: true,
      roomId: String(updated._id),
      hamperStatus: updated.hamperStatus,
      hamperPlaced: Boolean(updated.hamperPlaced),
      hamperTier: updated.hamperTier || '',
      hamperNotes: updated.hamperNotes || '',
      hamperUpdatedAt: updated.hamperUpdatedAt || null,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

weddingRouter.patch('/:slug/hotel-desk/rooms/:roomId/key-handover', weddingPinVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const ctx = await resolveScopedHotelDeskAccess(req, res);
    if (!ctx) return;
    if (ctx.pinRequired) {
      return res.status(403).json({ error: 'PIN required to update key handover.', code: 'PIN_REQUIRED' });
    }
    const effectiveConfig = resolveEffectiveHospitalityConfig(ctx.wedding, ctx.link);
    if (!effectiveConfig.allowDeskKeyHandover) {
      return res.status(403).json({
        error: 'Key handover toggles are disabled on this hospitality desk link.',
        code: 'KEY_HANDOVER_DISABLED',
      });
    }
    const roomId = String(req.params.roomId || '');
    if (!Types.ObjectId.isValid(roomId)) {
      return res.status(400).json({ error: 'Invalid roomId.' });
    }
    const nextHandedOver = Boolean(req.body?.keyHandedOver);
    const hotelRegex = new RegExp(
      `^${String(ctx.link.hotelName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      'i'
    );
    const existingRoom = await getRoomModel().findOne({
      _id: roomId,
      weddingId: ctx.wedding._id,
      agencyId: ctx.wedding.agencyId,
      hotelName: hotelRegex,
      visibility: { $ne: 'maintenance' },
    }).lean();
    if (!existingRoom) {
      return res.status(404).json({ error: 'Room not found for this hospitality desk link.' });
    }
    const nextVisibility = nextHandedOver
      ? 'checked_in'
      : existingRoom.assignedHouseholdId
      ? existingRoom.visibility === 'draft_assigned'
        ? 'draft_assigned'
        : 'published'
      : 'available';
    const now = new Date();
    const updated = await getRoomModel().findOneAndUpdate(
      { _id: roomId, weddingId: ctx.wedding._id, agencyId: ctx.wedding.agencyId, hotelName: hotelRegex },
      {
        $set: {
          keyHandedOver: nextHandedOver,
          keyHandedOverAt: nextHandedOver ? now : null,
          visibility: nextVisibility,
        },
        $inc: { version: 1 },
      },
      { new: true }
    ).lean();
    if (!updated) {
      return res.status(404).json({ error: 'Room not found for this hospitality desk link.' });
    }

    await emitWeddingDomainEvent({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      eventName: 'room.key_handover_updated',
      audience: 'all',
      data: {
        roomId: String(updated._id),
        roomNumber: updated.roomNumber,
        keyHandedOver: Boolean(updated.keyHandedOver),
        visibility: updated.visibility,
      },
    }).catch(() => {});

    return res.json({
      ok: true,
      roomId: String(updated._id),
      keyHandedOver: Boolean(updated.keyHandedOver),
      keyHandedOverAt: updated.keyHandedOverAt || null,
      visibility: updated.visibility,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

weddingRouter.get('/:slug/hotel-desk/id-preview/:memberId', weddingPinVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const ctx = await resolveScopedHotelDeskAccess(req, res);
    if (!ctx) return;
    if (ctx.pinRequired) {
      return res.status(403).json({ error: 'PIN required to preview Guest ID Proof.', code: 'PIN_REQUIRED' });
    }
    const effectiveConfig = resolveEffectiveHospitalityConfig(ctx.wedding, ctx.link);
    if (!effectiveConfig.columns.idProofKyc) {
      return res.status(403).json({
        error: 'ID proof access is disabled on this hospitality desk link.',
        code: 'ID_PREVIEW_DISABLED',
      });
    }
    if (!Types.ObjectId.isValid(String(req.params.memberId))) {
      return res.status(400).json({ error: 'Invalid member ID.' });
    }

    const hotelRegex = new RegExp(
      `^${String(ctx.link.hotelName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      'i'
    );
    const scopedRooms = await getRoomModel()
      .find({
        weddingId: ctx.wedding._id,
        agencyId: ctx.wedding.agencyId,
        hotelName: hotelRegex,
        visibility: { $ne: 'maintenance' },
        assignedHouseholdId: { $ne: null },
      })
      .select('assignedHouseholdId roomNumber')
      .lean();
    const scopedHhIds = scopedRooms.map((r: any) => r.assignedHouseholdId);
    const hh = await getHouseholdModel()
      .findOne({
        weddingId: ctx.wedding._id,
        _id: { $in: scopedHhIds },
        'members._id': new Types.ObjectId(String(req.params.memberId)),
      })
      .select('householdName members._id members.fullName members.idDocKey members.idDocumentType')
      .lean();
    if (!hh) {
      return res.status(403).json({
        error: 'Guest does not belong to this hotel desk scope.',
        code: 'HOTEL_SCOPE_FORBIDDEN',
      });
    }
    const member = (hh.members || []).find((m: any) => String(m._id) === String(req.params.memberId));
    if (!member?.idDocKey) {
      return res.status(404).json({ error: 'Guest ID Proof not uploaded yet.' });
    }
    assertValidWeddingStorageKey(member.idDocKey, {
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
    });
    const stream = await getStorageAdapter().getObjectStream(member.idDocKey);
    if (!stream) return res.status(404).json({ error: 'Guest ID Proof file unavailable.' });
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    const watermarked = await buildWatermarkedIdAsset(
      Buffer.concat(chunks),
      member.idDocKey,
      `For check-in at ${ctx.link.hotelName} only`,
      `MASKED PREVIEW - ${hh.householdName}`
    );
    res.setHeader('Content-Type', watermarked.contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(watermarked.buffer);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

weddingRouter.get('/:slug/hotel-desk/stream', weddingPinVerifyLimiter, async (req: Request, res: Response) => {
  try {
    const ctx = await resolveScopedHotelDeskAccess(req, res);
    if (!ctx) return;
    if (ctx.pinRequired) {
      return res.status(403).json({ error: 'PIN required for live Hospitality Desk stream.', code: 'PIN_REQUIRED' });
    }
    const ALLOWED_SYNC_EVENTS = new Set([
      'room.updated',
      'room.created',
      'room.deleted',
      'room.hamper_updated',
      'room.key_handover_updated',
      'rsvp.updated',
      'household.updated',
      'pickup.updated',
      'wedding.updated',
      'hospitality_config.updated',
      'hotel_desk_link.updated',
    ]);
    const channelKey = `wed:${String(ctx.wedding._id)}:planner`;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(
      `event: connected\ndata: ${JSON.stringify({ role: 'hospitality_desk', hotelName: ctx.link.hotelName })}\n\n`
    );

    const unsub = subscribeWeddingSse(channelKey, (payload: any) => {
      const evName = String(payload?.eventName || '');
      if (!ALLOWED_SYNC_EVENTS.has(evName)) return;
      res.write(
        `event: desk_sync\ndata: ${JSON.stringify({ reason: evName, timestamp: payload?.timestamp || new Date().toISOString() })}\n\n`
      );
    });
    const hb = setInterval(() => res.write(`: heartbeat ${Date.now()}\n\n`), 25000);
    req.on('close', () => {
      clearInterval(hb);
      unsub();
    });
  } catch (err: any) {
    if (!res.headersSent) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
});

/**
 * 1-Tap Signed Host Magic Link Redemption (`POST /api/wedding/:slug/host/magic-login`):
 * Strictly binds session cookies to `HOST` (`HOST_COOKIE_NAME` + `wed_sid_<weddingId>`), NEVER `PLANNER_COOKIE_NAME`.
 */
weddingRouter.post('/:slug/host/magic-login', async (req: Request, res: Response) => {
  try {
    const magicToken = String(req.body?.magicToken || req.body?.token || '').trim();
    if (!magicToken) {
      return res.status(400).json({ error: 'magicToken is required.' });
    }
    const result = await redeemHostMagicLink({
      slug: String(req.params.slug),
      magicToken,
      userAgent: req.headers['user-agent'],
    });
    res.cookie(HOST_COOKIE_NAME, result.hostJwt, buildFirstPartyCookieOptions(result.expiresAt, req));
    res.cookie(
      getWeddingSessionCookieName(result.weddingId),
      result.sessionToken,
      buildFirstPartyCookieOptions(result.expiresAt, req)
    );
    return res.json({
      authenticated: true,
      role: 'HOST',
      hostSide: result.hostSide,
      weddingId: result.weddingId,
      slug: result.slug,
      redirectTo: `/${result.slug}/host`,
    });
  } catch (err: any) {
    return res
      .status(err.status || 401)
      .json({ error: err.message || 'Magic link verification failed.', ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Table QR gallery opt-in retired in Event Planner OS Phase 1 (backup: backup/moments-future-scope).
 */

/**
 * Direct Alias matching prompt contract: `POST /api/wedding/portal/:slug/me/tickets/ocr-preview`
 * (delegates to identical authenticated household ownership check).
 */
weddingRouter.post('/portal/:slug/me/tickets/ocr-preview', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    if (wedding.aiOcrEnabled === false) {
      return res.status(403).json({ error: 'Smart ticket auto-fill is disabled.', code: 'OCR_DISABLED' });
    }
    const session = await resolveGuestSessionFromRequest(req, String(wedding._id));
    if (!session?.householdId) {
      return res.status(401).json({ error: 'Guest session required.' });
    }
    const household = await getHouseholdModel()
      .findOne({ _id: session.householdId, weddingId: wedding._id })
      .lean();
    if (!household) return res.status(404).json({ error: 'Household not found.' });

    let resolvedStorageKey = String(req.body?.storageKey || '').trim();
    let resolvedFileName = typeof req.body?.fileName === 'string' ? req.body.fileName : undefined;
    let resolvedMimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType : undefined;
    if (!resolvedStorageKey && req.body?.ticketId) {
      const att = (household.ticketAttachments || []).find(
        (t: any) => String(t._id) === String(req.body.ticketId)
      );
      if (!att?.storageKey) return res.status(404).json({ error: 'Travel ticket not found.' });
      resolvedStorageKey = att.storageKey;
      resolvedFileName = resolvedFileName || att.fileName;
      resolvedMimeType = resolvedMimeType || att.mimeType;
    }

    const out = await previewPortalTicketOcr({
      wedding,
      household,
      storageKey: resolvedStorageKey,
      fileName: resolvedFileName,
      mimeType: resolvedMimeType,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Internal HMAC-signed billing/entitlements gateway called by main website pricing backend.
 * Mounted at `/api/internal/v1/wedding`.
 */
export const weddingInternalRouter = Router();

weddingInternalRouter.post(
  '/agencies/:agencyId/entitlements',
  requireInternalHmacSignature,
  async (req: Request, res: Response) => {
    try {
      const idempotencyKey = String(req.headers['idempotency-key']);
      const result = await applyInternalEntitlementUpdate({
        ...(req.body && typeof req.body === 'object' ? req.body : {}),
        agencyId: String(req.params.agencyId),
        idempotencyKey,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
);

export default weddingRouter;
