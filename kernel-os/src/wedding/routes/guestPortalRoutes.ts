import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getMediaPostModel from '../models/MediaPost';
import getWeddingGameModel from '../models/WeddingGame';
import {
  getWeddingSessionCookieName,
  buildFirstPartyCookieOptions,
  resolveGuestSessionFromRequest,
  resolvePlannerSessionFromRequest,
} from '../middleware/weddingAuth';
import { requestWeddingOtp, verifyGuestOtpAndIssueSession } from '../services/authService';
import {
  buildHouseholdIcsCalendar,
  resolvePortalCeremonyStateForHousehold,
} from '../services/ceremonyStateService';
import { submitGuestRsvp } from '../services/householdImportExportService';
import { resolveActiveGuestLocale, resolveWeddingToneCopy } from '../services/toneResolverService';
import {
  buildCeremonyZipArchive,
  getGuestMediaFeed,
  issuePresignedUploadUrl,
  isSolemnRitualCurrentlyActive,
  submitGameResponse,
} from '../services/mediaAndArchiveService';
import { subscribeWeddingSse } from '../adapters/events/WeddingEventBus';
import { cacheGet, cacheSet } from '../../core/resilience/redisClient';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import { evaluateCeremonyGates } from '../utils/ceremonyGates';

const router = Router();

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
    // matching that demo wedding's agencyId is present.
    const planner = await resolvePlannerSessionFromRequest(req);
    if (!planner || planner.agencyId !== String(wedding.agencyId)) {
      return { wedding: null, isPlannerDemoPreview: false };
    }
    return { wedding, isPlannerDemoPreview: true };
  }

  return { wedding, isPlannerDemoPreview: false };
}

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

    if (!isPlannerDemoPreview && (household.inviteStatus === 'pending' || household.inviteStatus === 'sent')) {
      household.inviteStatus = 'opened';
      await household.save();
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
        startDate: wedding.startDate,
        endDate: wedding.endDate,
        venueCity: wedding.venueCity,
        venueSetting: wedding.venueSetting || 'city_banquet',
        sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
        themePresetKey: wedding.themePresetKey,
        customCrestUrl: wedding.customCrestUrl || '',
        customCoverBannerUrl: wedding.customCoverBannerUrl || '',
        customPaletteOverrides: wedding.customPaletteOverrides || null,
        hospitalityDeskPhoneE164: wedding.hospitalityDeskPhoneE164,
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
        invitedSeatCap: household.invitedSeatCap ?? household.maxMembersCap ?? 6,
        rsvpStatus: household.rsvpStatus,
        memberCount: household.members.length,
        primaryPhoneMasked: household.primaryPhoneE164.replace(/.(?=.{4})/g, '*'),
      },
      ceremonyView: {
        phaseMode: ceremonyView.phaseMode,
        activeThemeTokens: ceremonyView.activeThemeTokens,
        ongoingCeremony: ceremonyView.ongoingCeremony,
        upNextCeremony: ceremonyView.upNextCeremony,
        delayBannerMinutes: ceremonyView.delayBannerMinutes,
        ceremonyPrivacyApplied: ceremonyView.ceremonyPrivacyApplied,
        visibleCeremonies: ceremonyView.visibleCeremonies,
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
      }),
      getWeddingGameModel()
        .find({ weddingId: wedding._id, isEnabled: true })
        .select('type title description ceremonyId lockedDuringSolemnRitual questions')
        .lean(),
      isSolemnRitualCurrentlyActive(String(wedding._id)),
    ]);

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
        invitedSeatCap: household.invitedSeatCap ?? household.maxMembersCap ?? 6,
        maxMembersCap: household.invitedSeatCap ?? household.maxMembersCap ?? 6,
        members: household.members,
        publishedRooms,
        pickupBatches,
        btsFeed,
        games: games.map((g) => ({
          ...g,
          isPaused: Boolean(g.lockedDuringSolemnRitual && solemnLocked),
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
    res.cookie(out.cookieName, out.rawSessionToken, buildFirstPartyCookieOptions(out.expiresAt));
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
    res.cookie(out.cookieName, out.rawSessionToken, buildFirstPartyCookieOptions(out.expiresAt));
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
      declineBlessingNote: req.body.declineBlessingNote,
      memberUpdates: req.body.memberUpdates,
      applyFirstTravelToAllMembers: req.body.applyFirstTravelToAllMembers,
      source: 'portal',
    });
    return res.json({ household: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/portal/:slug/g/:accessToken/upload-url', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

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
  });
  return res.json(signed);
});

router.post('/portal/:slug/g/:accessToken/member-docs', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  const { memberId, idDocKey } = req.body || {};
  const member = ctx.household.members.find((m: any) => String(m._id) === String(memberId));
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  if (idDocKey) {
    member.idDocKey = String(idDocKey);
    member.idDocUploadedAt = new Date();
  }
  await ctx.household.save();
  return res.json({ ok: true, memberId });
});

router.post('/portal/:slug/g/:accessToken/media', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  const moderationStatus =
    ctx.wedding.guestCamMode === 'auto_live' ? 'published' : 'pending_review';
  const post = await getMediaPostModel().create({
    agencyId: ctx.wedding.agencyId,
    weddingId: ctx.wedding._id,
    ceremonyId: req.body.ceremonyId || null,
    authorType: 'guest',
    authorHouseholdId: ctx.household._id,
    authorName: req.body.authorName || ctx.household.householdName,
    mediaType: req.body.mediaType || 'photo',
    storageKey: req.body.storageKey,
    thumbnailKey: req.body.thumbnailKey,
    mimeType: req.body.mimeType || 'image/jpeg',
    caption: req.body.caption,
    moderationStatus,
  });
  return res.status(201).json({ post });
});

router.post('/portal/:slug/g/:accessToken/media/:postId/react', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  const reaction = req.body.reaction === 'fire' ? 'fire' : req.body.reaction === 'pray' ? 'pray' : 'heart';
  const post = await getMediaPostModel().findOneAndUpdate(
    { _id: req.params.postId, weddingId: ctx.wedding._id, moderationStatus: 'published' },
    { $inc: { [`reactions.${reaction}`]: 1 } },
    { new: true }
  );
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  return res.json({ reactions: post.reactions });
});

router.post('/portal/:slug/g/:accessToken/games/:gameId/submit', async (req: Request, res: Response) => {
  const ctx = await requireVerifiedGuest(req, res);
  if (!ctx) return;

  try {
    const out = await submitGameResponse({
      weddingId: String(ctx.wedding._id),
      gameId: String(req.params.gameId),
      householdId: String(ctx.household._id),
      memberName: String(req.body.memberName || ctx.household.householdName),
      answers: req.body.answers || {},
      photoStorageKey: req.body.photoStorageKey,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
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
  const { wedding } = await resolveWeddingForGuestOrPlannerPreview(req, String(req.params.slug));
  if (!wedding) return res.status(404).json({ error: 'Not found.' });

  const household = await getHouseholdModel()
    .findOne({ weddingId: wedding._id, accessToken: String(req.params.accessToken) })
    .select('_id')
    .lean();
  if (!household) return res.status(404).json({ error: 'Invite not found.' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`event: connected\ndata: ${JSON.stringify({ weddingId: String(wedding._id), householdId: String(household._id) })}\n\n`);

  const unsubPub = subscribeWeddingSse(`wed:${String(wedding._id)}:guests_public`, (payload) => {
    res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  });
  const unsubHh = subscribeWeddingSse(`wed:${String(wedding._id)}:household:${String(household._id)}`, (payload) => {
    res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  });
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
  const isAgencyPlanner = Boolean(planner && planner.agencyId === String(wedding.agencyId));
  const scoped = await resolveGuestSessionFromRequest(req, String(wedding._id));

  if (!scoped && !isAgencyPlanner) {
    res.status(401).json({ error: 'Please sign in via OTP first.', code: 'GUEST_OTP_REQUIRED' });
    return null;
  }

  const Household = getHouseholdModel();
  let household = null;
  if (scoped?.householdId) {
    household = await Household.findOne({ _id: scoped.householdId, weddingId: wedding._id });
  }
  if (!household && (isAgencyPlanner || isPlannerDemoPreview || scoped?.role === 'HOST')) {
    const queryHhId = typeof req.query.householdId === 'string' ? req.query.householdId : null;
    household = queryHhId
      ? await Household.findOne({ _id: queryHhId, weddingId: wedding._id })
      : await Household.findOne({ weddingId: wedding._id }).sort({ createdAt: 1 });
  }
  if (!household) {
    res.status(404).json({ error: 'No household linked to this session.' });
    return null;
  }

  return {
    wedding,
    household,
    role: isAgencyPlanner ? 'PLANNER' : scoped?.role || 'GUEST',
    isPlannerDemoPreview: isPlannerDemoPreview || isAgencyPlanner,
  };
}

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

  const [publishedRooms, pickupBatches, btsFeed, games, solemnLocked] = await Promise.all([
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
    }),
    isMomentsViewer
      ? Promise.resolve([])
      : getWeddingGameModel()
          .find({ weddingId: wedding._id, isEnabled: true })
          .select('type title description ceremonyId lockedDuringSolemnRitual questions')
          .lean(),
    isSolemnRitualCurrentlyActive(String(wedding._id)),
  ]);

  const effectiveScope = household.inviteScope || 'sahparivar';
  const effectiveCap = household.invitedSeatCap ?? household.maxMembersCap ?? 6;
  const activeTier =
    (household.inviteTierId &&
      (wedding.inviteTiers || []).find((t: any) => t.tierId === household.inviteTierId)) ||
    null;

  const isPhysicallyCheckedIn = (publishedRooms as any[]).some((r) => r.visibility === 'checked_in');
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
      startDate: wedding.startDate,
      endDate: wedding.endDate,
      venueCity: wedding.venueCity,
      hospitalityDeskPhoneE164: isMomentsViewer ? undefined : wedding.hospitalityDeskPhoneE164,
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
      maxMembersCap: effectiveCap,
      rsvpStatus: household.rsvpStatus,
      memberCount: isMomentsViewer ? 0 : household.members.length,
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
      maxMembersCap: effectiveCap,
      members: isMomentsViewer ? [] : household.members,
      publishedRooms,
      pickupBatches,
      btsFeed,
      games: games.map((g) => ({
        ...g,
        isPaused: Boolean(g.lockedDuringSolemnRitual && solemnLocked),
      })),
    },
  });
});

router.post('/portal/:slug/me/rsvp', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
  }
  try {
    const updated = await submitGuestRsvp({
      agencyId: String(ctx.wedding.agencyId),
      weddingId: String(ctx.wedding._id),
      householdId: String(ctx.household._id),
      mode: req.body.mode || 'attending',
      declineBlessingNote: req.body.declineBlessingNote,
      memberUpdates: req.body.memberUpdates,
      applyFirstTravelToAllMembers: req.body.applyFirstTravelToAllMembers,
      source: 'portal',
    });
    return res.json({ household: updated });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

router.post('/portal/:slug/me/upload-url', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
  }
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
  });
  return res.json(signed);
});

router.post('/portal/:slug/me/member-docs', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
  }
  const { memberId, idDocKey, ticketStorageKey } = req.body || {};
  const member =
    ctx.household.members.find((m: any) => String(m._id) === String(memberId)) ||
    ctx.household.members[0];
  if (!member) return res.status(404).json({ error: 'Member not found.' });

  if (idDocKey) {
    member.idDocKey = String(idDocKey);
    member.idDocUploadedAt = new Date();
  }
  if (ticketStorageKey) {
    if (!member.travelLegs || member.travelLegs.length === 0) {
      member.travelLegs.push({
        _id: new Types.ObjectId(),
        direction: 'arrival',
        mode: 'flight',
        ticketStorageKey: String(ticketStorageKey),
        pickupStatus: 'pending',
      });
    } else {
      member.travelLegs[0].ticketStorageKey = String(ticketStorageKey);
    }
  }
  await ctx.household.save();
  return res.json({ ok: true, memberId: String(member._id) });
});

router.post('/portal/:slug/me/media', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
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
    mediaType: req.body.mediaType || 'photo',
    storageKey: req.body.storageKey,
    thumbnailKey: req.body.thumbnailKey,
    mimeType: req.body.mimeType || 'image/jpeg',
    caption: req.body.caption,
    moderationStatus,
  });
  return res.status(201).json({ post });
});

router.post('/portal/:slug/me/media/:postId/react', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  const reaction =
    req.body.reaction === 'fire' ? 'fire' : req.body.reaction === 'pray' ? 'pray' : 'heart';
  const post = await getMediaPostModel().findOneAndUpdate(
    { _id: req.params.postId, weddingId: ctx.wedding._id, moderationStatus: 'published' },
    { $inc: { [`reactions.${reaction}`]: 1 } },
    { new: true }
  );
  if (!post) return res.status(404).json({ error: 'Post not found.' });
  return res.json({ reactions: post.reactions });
});

router.post('/portal/:slug/me/games/:gameId/submit', async (req: Request, res: Response) => {
  const ctx = await resolveAuthenticatedPortalContext(req, res);
  if (!ctx) return;
  if (ctx.role === 'MOMENTS_VIEWER') {
    return res.status(403).json({
      error: 'Virtual Moments passes provide read-only highlights only.',
      code: 'FORBIDDEN_FOR_MOMENTS_VIEWER',
    });
  }
  try {
    const out = await submitGameResponse({
      weddingId: String(ctx.wedding._id),
      gameId: String(req.params.gameId),
      householdId: String(ctx.household._id),
      memberName: String(req.body.memberName || ctx.household.householdName),
      answers: req.body.answers || {},
      photoStorageKey: req.body.photoStorageKey,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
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
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
