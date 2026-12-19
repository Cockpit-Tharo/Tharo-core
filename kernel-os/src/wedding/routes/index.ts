import crypto from 'node:crypto';
import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { computeWeddingCateringSummary } from '../services/householdImportExportService';
import authRoutes from './authRoutes';
import plannerRoutes from './plannerRoutes';
import hostRoutes from './hostRoutes';
import guestPortalRoutes from './guestPortalRoutes';
import crewOfflineRoutes from './crewOfflineRoutes';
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
} from '../middleware/weddingAuth';
import getGuestSessionModel from '../models/GuestSession';
import {
  assertValidWeddingSlug,
  buildRbacRoutesForRole,
  claimHouseholdMemberSlot,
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
import { getStorageAdapter } from '../adapters';
import {
  commitTableQrMediaPost,
  createTableQrUploadUrl,
  ensureWeddingTableQrToken,
} from '../services/mediaAndArchiveService';

const weddingRouter = Router();

weddingRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'online', vertical: 'wedding_os', db: 'tharo_wedding_os', zeroAudioDownload: true });
});

weddingRouter.use('/auth', authRoutes);
weddingRouter.use('/planner', plannerRoutes);
weddingRouter.use('/host', hostRoutes);
weddingRouter.use('/guest', guestPortalRoutes);
weddingRouter.use('/crew', crewOfflineRoutes);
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

    if (wedding.isDemo) {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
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
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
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

    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
    const isDemoPlannerPreview = Boolean(
      wedding.isDemo &&
        planner &&
        canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    if (wedding.isDemo && !isDemoPlannerPreview) {
      return res.status(404).json({ error: 'Wedding not found.' });
    }

    const publishedCoverMedia =
      wedding.customInviteMedia?.status === 'published'
        ? {
            url: wedding.customInviteMedia.url,
            mediaType: wedding.customInviteMedia.mediaType,
          }
        : null;

    const publicCeremonyCount = await getCeremonyModel().countDocuments({
      weddingId: wedding._id,
      isPrivate: { $ne: true },
    });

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
    const [backdropWebpUrl, archFrameWebpUrl, crestWebpUrl] = await Promise.all([
      signOptionalArtwork((wedding as any).backdropWebpKey),
      signOptionalArtwork((wedding as any).archFrameWebpKey),
      signOptionalArtwork((wedding as any).crestWebpKey),
    ]);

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
      isDemoPlannerPreview,
      publicCeremonyCount,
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
weddingRouter.post('/:slug/auth/otp/request', async (req: Request, res: Response) => {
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
weddingRouter.post('/:slug/auth/otp/verify', async (req: Request, res: Response) => {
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
weddingRouter.post('/:slug/auth/claim-slot', async (req: Request, res: Response) => {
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

    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
    const isAgencyPlanner = Boolean(
      planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    const isDemoPlannerPreview = Boolean(wedding.isDemo && isAgencyPlanner);

    if (wedding.isDemo && !isDemoPlannerPreview) {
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

    const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
    const isPlannerOwner = Boolean(
      planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id))
    );
    if (wedding.isDemo && !isPlannerOwner) {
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
 * Dining Table QR Zero-OTP Status (`GET /api/wedding/:slug/table-qr/status?t=<token>`)
 * Returns minimal public ceremony titles & theme tokens ONLY when token matches and Table QR is enabled.
 */
weddingRouter.get('/:slug/table-qr/status', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    if (wedding.isDemo) {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
      const isOwner = Boolean(planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)));
      if (!isOwner) return res.status(404).json({ error: 'Wedding not found.' });
    }

    const token = typeof req.query.t === 'string' ? req.query.t.trim() : '';
    const expectedToken = wedding.tableQrToken || (await ensureWeddingTableQrToken(String(wedding._id)));
    if (!token || token !== expectedToken) {
      return res.status(403).json({ error: 'Invalid or expired Table QR code.', code: 'TABLE_QR_INVALID_TOKEN' });
    }

    const ceremonies = await getCeremonyModel()
      .find({ weddingId: wedding._id, isPrivate: { $ne: true } })
      .sort({ sortOrder: 1 })
      .select('_id title')
      .lean();

    return res.json({
      enabled: wedding.tableQrEnabled !== false,
      wedding: {
        title: wedding.title,
        coupleNames: wedding.coupleNames,
        subdomainSlug: wedding.subdomainSlug,
        themePresetKey: wedding.themePresetKey,
        baseThemeTokens: wedding.baseThemeTokens,
        customPaletteOverrides: wedding.customPaletteOverrides || null,
      },
      ceremonies: ceremonies.map((c: any) => ({ _id: String(c._id), title: c.title })),
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Dining Table QR Zero-OTP Signed Upload URL (`POST /api/wedding/:slug/table-qr/upload-url`)
 * Strictly token-validated, rate-capped per device/IP, and bounded by R2 byte caps.
 */
weddingRouter.post('/:slug/table-qr/upload-url', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    if (wedding.isDemo) {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
      const isOwner = Boolean(planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)));
      if (!isOwner) return res.status(404).json({ error: 'Wedding not found.' });
    }

    const clientFp = String(
      req.headers['x-forwarded-for'] || req.ip || req.socket.remoteAddress || 'anon'
    )
      .split(',')[0]
      .trim();

    const upload = await createTableQrUploadUrl({
      wedding,
      token: String(req.body?.token || ''),
      mimeType: String(req.body?.mimeType || 'image/jpeg'),
      fileName: String(req.body?.fileName || 'table-moment.jpg'),
      fileSizeBytes: req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
      clientFingerprint: clientFp,
    });
    return res.json(upload);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Dining Table QR Zero-OTP Media Commit (`POST /api/wedding/:slug/table-qr/media`)
 * Creates a MediaPost in `pending_review` moderation status by default.
 */
weddingRouter.post('/:slug/table-qr/media', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    if (wedding.isDemo) {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
      const isOwner = Boolean(planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)));
      if (!isOwner) return res.status(404).json({ error: 'Wedding not found.' });
    }

    const post = await commitTableQrMediaPost({
      wedding,
      token: String(req.body?.token || ''),
      guestName: String(req.body?.guestName || ''),
      caption: typeof req.body?.caption === 'string' ? req.body.caption : undefined,
      ceremonyId: typeof req.body?.ceremonyId === 'string' ? req.body.ceremonyId : undefined,
      storageKey: String(req.body?.storageKey || ''),
      mimeType: String(req.body?.mimeType || 'image/jpeg'),
      fileSizeBytes: req.body?.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.status(201).json({
      post: {
        _id: String(post._id),
        authorName: post.authorName,
        moderationStatus: post.moderationStatus,
        createdAt: post.createdAt,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Read-Only Live Caterer Link Endpoint (`GET /api/wedding/:slug/caterer?t=<token>`).
 * Strictly zero guest PII (returns only wedding title, live ceremony delays/venues & meal counts).
 */
weddingRouter.get('/:slug/caterer', async (req: Request, res: Response) => {
  try {
    const cleanSlug = assertValidWeddingSlug(String(req.params.slug));
    const wedding = await getWeddingModelDef().findOne({ subdomainSlug: cleanSlug }).lean();
    if (!wedding) return res.status(404).json({ error: 'Wedding not found.' });
    if (wedding.isDemo) {
      const planner = await resolvePlannerSessionFromRequest(req, String(wedding._id));
      const isOwner = Boolean(planner && canUserAccessWedding(planner, String(wedding.agencyId), String(wedding._id)));
      if (!isOwner) return res.status(404).json({ error: 'Wedding not found.' });
    }

    const tokenParam = String(req.query.t || '').trim();
    const expectedToken = String(wedding.catererLinkToken || '').trim();
    if (!wedding.catererLinkEnabled || !expectedToken || !tokenParam) {
      return res.status(403).json({ error: 'Live caterer link is disabled or invalid.', code: 'CATERER_LINK_FORBIDDEN' });
    }
    const a = Buffer.from(tokenParam, 'utf8');
    const b = Buffer.from(expectedToken, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(403).json({ error: 'Invalid caterer access token.', code: 'CATERER_LINK_FORBIDDEN' });
    }

    const summary = await computeWeddingCateringSummary(String(wedding._id));
    return res.json({
      weddingTitle: wedding.title,
      coupleNames: wedding.coupleNames,
      venueCity: wedding.venueCity,
      venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
      generatedAt: new Date().toISOString(),
      summary: {
        totalAttendingPax: summary.totalAttendingPax,
        totalMaybePax: summary.totalMaybePax,
        vegCount: summary.vegCount,
        jainCount: summary.jainCount,
        nonVegCount: summary.nonVegCount,
        kidsCount: summary.kidsCount,
        barGuestsCount: summary.barGuestsCount,
        chauviharCount: summary.chauviharCount,
        dietaryTotals: summary.dietaryTotals,
        beverageTotals: summary.beverageTotals,
        perCeremony: summary.perCeremony,
      },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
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
        agencyId: String(req.params.agencyId),
        idempotencyKey,
        ...req.body,
      });
      return res.json(result);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
);

export default weddingRouter;
