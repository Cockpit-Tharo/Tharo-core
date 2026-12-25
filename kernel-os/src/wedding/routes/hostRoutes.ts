import { Router, Request, Response } from 'express';
import multer from 'multer';
import { Types } from 'mongoose';
import { assertValidWeddingStorageKey } from '../adapters/storage/PrivateR2WeddingAdapter';
import {
  canUserAccessWedding,
  canUserEditWedding,
  getUserWeddingAccessLevel,
  requireWeddingHostOrPlanner,
} from '../middleware/weddingAuth';
import getWeddingModelDef, {
  DEFAULT_HOST_PERMISSIONS,
  IHostPermissions,
  WeddingVenueSetting,
} from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getActivityLogModel from '../models/ActivityLog';
import getThemePresetModel from '../models/ThemePreset';
import getCommunityTonePackModel from '../models/CommunityTonePack';
import getMediaPostModel from '../models/MediaPost';
import getHostGuestRequestModel from '../models/HostGuestRequest';
import getWeddingBlessingModel from '../models/WeddingBlessing';
import getWeddingGameModel from '../models/WeddingGame';
import { getStorageAdapter } from '../adapters';
import { normalizeToE164 } from '../utils/phoneUtils';
import {
  assertWeddingVisibleForRole,
  ensureSystemPresetsSeeded,
  getAgencyDemoVisibility,
} from '../services/demoWeddingSeeder';
import { computeWeddingCateringSummary } from '../services/householdImportExportService';
import { applyPlannerCeremonyOverride, approveHostESignProof } from '../services/ceremonyStateService';
import {
  computeCoexHeartbeat,
  getWeddingReminderSummary,
  resolveEffectiveWabaForWedding,
} from '../services/messagingOrchestrator';
import getAgencyModel from '../models/Agency';
import { assertWeddingPhoneNumberIdAvailable, syncAgencyToCoreTenant } from '../services/coreBridgeService';
import { connectEmbeddedSignupChannelToTenant } from '../../core/messaging/channelRouter';
import { normalizeEmbeddedSignupSessionMeta } from '../../core/messaging/coexOnboardingHelper';
import { invalidateWeddingPhoneCache } from '../services/inboundReplyService';
import { CONTINGENCY_SUGGESTION_PRESETS } from '../data/rsvpSuggestionRegistry';
import { createCrewPass } from '../services/pickupClusterService';
import {
  ensureWeddingTableQrToken,
  generateTableQrToken,
  getUnifiedGamesAndActivityLeaderboard,
  issuePresignedUploadUrl,
  markPendingUploadsAttached,
} from '../services/mediaAndArchiveService';
import { runWeddingPipoCopilotChat } from '../../core/pipo/wedding/weddingPipoCopilotService';
import {
  resolveSignedCoupleStory,
  uploadAndOptimizeStoryPhoto,
  validateAndBuildUpdatedCoupleStory,
} from '../services/coupleStoryService';

const hostStoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});
import {
  emitWeddingDomainEvent,
  replayWeddingSseEvents,
  subscribeWeddingSse,
} from '../adapters/events/WeddingEventBus';
import { cacheDel } from '../../core/resilience/redisClient';

const router = Router();

router.use(requireWeddingHostOrPlanner);

router.get('/weddings', async (req: Request, res: Response) => {
  const user = req.weddingUser!;
  const demoVis = await getAgencyDemoVisibility(user.agencyId);
  const includeDemo = req.query.includeDemo === '1' && demoVis.demoModeAvailable;
  const query: any = { agencyId: user.agencyId };
  if (user.role === 'host' || (user.role === 'planner' && user.agencyRole === 'admin')) {
    const scopedIds = Array.from(
      new Set([
        ...(user.allowedWeddingIds || []),
        ...((user.weddingPermissions || []).map((p) => p.weddingId)),
      ])
    )
      .filter((id) => Types.ObjectId.isValid(String(id)))
      .map((id) => new Types.ObjectId(String(id)));
    query._id = { $in: scopedIds };
  }
  if (!includeDemo) {
    query.isDemo = { $ne: true };
  }
  const weddings = await getWeddingModelDef()
    .find(query)
    .select('title coupleNames subdomainSlug startDate endDate venueCity status isDemo eSignApproval customInviteMedia idRetentionDays galleryRetentionDays retentionState hostPermissions')
    .sort({ createdAt: -1 })
    .lean();

  return res.json({ weddings, demoVisibility: demoVis });
});

router.get('/weddings/by-slug/:slug', async (req: Request, res: Response) => {
  try {
    const user = req.weddingUser!;
    const wedding = await getWeddingModelDef().findOne({
      subdomainSlug: String(req.params.slug).toLowerCase().trim(),
    });
    if (!wedding || !canUserAccessWedding(user, String(wedding.agencyId), String(wedding._id))) {
      return res.status(403).json({ error: 'Forbidden or wedding not found.' });
    }
    await assertWeddingVisibleForRole(wedding, 'host');
    return res.json({ weddingId: String(wedding._id), slug: wedding.subdomainSlug, title: wedding.title });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

function resolveEffectiveHostPermissions(wedding: { hostPermissions?: Partial<IHostPermissions> | null }): IHostPermissions {
  return {
    ...DEFAULT_HOST_PERMISSIONS,
    ...(wedding.hostPermissions || {}),
  };
}

async function loadHostScopedWedding(
  req: Request,
  opts: {
    requireEdit?: boolean;
    requiredHostPermission?: keyof IHostPermissions;
  } = {}
) {
  const user = req.weddingUser!;
  const wedding = await getWeddingModelDef().findById(req.params.weddingId);
  if (!wedding || !canUserAccessWedding(user, String(wedding.agencyId), String(wedding._id))) {
    const err: any = new Error('Forbidden or wedding not found.');
    err.status = 403;
    throw err;
  }
  await assertWeddingVisibleForRole(wedding, 'host');

  if (opts.requireEdit && !canUserEditWedding(user, String(wedding.agencyId), String(wedding._id))) {
    const err: any = new Error(
      'You currently have view-only access to this wedding. Request edit access from your Super Admin.'
    );
    err.status = 403;
    err.code = 'WEDDING_EDIT_ACCESS_REQUIRED';
    throw err;
  }

  if (opts.requiredHostPermission && user.role === 'host') {
    const perms = resolveEffectiveHostPermissions(wedding);
    if (!perms[opts.requiredHostPermission]) {
      const err: any = new Error(
        'Your Wedding Planner has disabled this control for Host accounts. Please contact your Planner.'
      );
      err.status = 403;
      err.code = 'HOST_PERMISSION_DISABLED';
      throw err;
    }
  }

  return wedding;
}

function getHostSideIsolationContext(
  req: Request,
  wedding: { hostSideIsolation?: boolean }
) {
  const viewerHostSide: 'bride' | 'groom' | 'both' =
    req.weddingUser?.role === 'host' &&
    (req.weddingUser.hostSide === 'bride' || req.weddingUser.hostSide === 'groom')
      ? req.weddingUser.hostSide
      : 'both';
  const isolateSide = Boolean(wedding.hostSideIsolation) && viewerHostSide !== 'both';
  return { viewerHostSide, isolateSide };
}

/**
 * Calm, read-mostly Host Dashboard projection (internal planner crew/triage notes stripped).
 */
router.get('/weddings/:weddingId/dashboard', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    await ensureSystemPresetsSeeded();
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const householdSideQuery = isolateSide
      ? { weddingId: wedding._id, side: { $in: [viewerHostSide, 'both'] } }
      : { weddingId: wedding._id };
    const guestReqSideQuery = isolateSide
      ? { weddingId: wedding._id, side: { $in: [viewerHostSide, 'both'] } }
      : { weddingId: wedding._id };

    const mediaLimit = Math.max(10, Math.min(300, Number(req.query.mediaLimit || 80) || 80));
    const blessingsLimit = Math.max(10, Math.min(500, Number(req.query.blessingsLimit || 100) || 100));

    const households = await getHouseholdModel()
      .find(householdSideQuery)
      .select(
        'householdName salutation side vipTier guestOrigin city customTags isIndividualGuest needsRoom needsPickup inviteWave whatsappOptOut sangeetPerformanceOptIn earlyArrivalRequested lateCheckoutRequested songRequest inviteTierId inviteScope invitedSeatCap maxMembersCap accessToken primaryPhoneE164 rsvpStatus declineBlessingNote declineNoteHidden elderlyFlag accessibilityNeeds gateCheckedInAt roomIds familyInviteCode ticketAttachments members._id members.fullName members.salutation members.isPrimary members.relationLabel members.age members.ageGroup members.whatsappRecipient members.joinSource members.invitedCeremonyIds members.dietaryTags members.accessibilityTags members.ceremonyRsvps members.travelLegs members.idDocKey'
      )
      .lean();

    const visibleHouseholdIds = households.map((h: any) => h._id);
    const visibleHouseholdIdSet = new Set(households.map((h: any) => String(h._id)));

    const guestCamQuery: Record<string, any> = { weddingId: wedding._id, authorType: 'guest' };
    if (isolateSide) {
      guestCamQuery.$or = [
        { authorHouseholdId: { $exists: false } },
        { authorHouseholdId: null },
        { authorHouseholdId: { $in: visibleHouseholdIds } },
      ];
    }

    const blessingsQuery: Record<string, any> = { weddingId: wedding._id };
    if (isolateSide) {
      blessingsQuery.$or = [
        { householdId: { $exists: false } },
        { householdId: null },
        { householdId: { $in: visibleHouseholdIds } },
      ];
    }

    const [agency, catering, ceremonies, roomsRaw, batchesRaw, liveFeedRaw, themes, tonePacks, automationSummary, guestRequests, guestCamRaw, totalMediaCount, blessingDocs, totalBlessingsCount, gamesRaw, leaderboardRaw, signedCoupleStory] = await Promise.all([
      getAgencyModel().findById(wedding.agencyId).lean(),
      computeWeddingCateringSummary(
        String(wedding._id),
        isolateSide && (viewerHostSide === 'bride' || viewerHostSide === 'groom')
          ? { sideFilter: viewerHostSide }
          : undefined
      ),
      getCeremonyModel()
        .find({ weddingId: wedding._id })
        .select('title phaseKey sortOrder startTime endTime delayMinutes state isPrivate isSolemnRitual venueName venueMode wayfindingNote venueMapUrl backupVenueName backupVenueMapUrl usingBackupVenue contingencies activeContingencyId activeNoticeReason activeChangeNote dressCode dressColorSwatches programNotes mealTimings poeticSubtitle fullAddress subRituals')
        .sort({ sortOrder: 1 })
        .lean(),
      getRoomModel()
        .find({ weddingId: wedding._id })
        .select('hotelName wing floor unitType roomNumber roomType capacity visibility assignedHouseholdId hamperPlaced hostPreferenceNote elderFriendly isAccessible preferredSide earlyArrivalReserved lateCheckoutReserved checkInDate checkOutDate keyHandedOver keyHandedOverAt')
        .lean(),
      getTravelBatchModel()
        .find({ weddingId: wedding._id })
        .select('batchLabel direction mode carrierCode vehicleType vehicleLabel vehiclePlate driverName driverPhoneE164 pickupGate status windowStart memberStops.householdId memberStops.memberId memberStops.travelLegId memberStops.memberName memberStops.householdName memberStops.paxCount memberStops.arrivalTime')
        .sort({ windowStart: 1 })
        .lean(),
      getActivityLogModel()
        .find({ weddingId: wedding._id, hostVisible: true })
        .sort({ createdAt: -1 })
        .limit(80)
        .lean(),
      getThemePresetModel().find({ isActive: { $ne: false } }).sort({ isSystem: -1, createdAt: 1 }).lean(),
      getCommunityTonePackModel()
        .find({ $or: [{ scope: 'system' }, { agencyId: wedding.agencyId }] })
        .lean(),
      getWeddingReminderSummary(String(wedding._id)),
      getHostGuestRequestModel()
        .find(guestReqSideQuery)
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      getMediaPostModel()
        .find(guestCamQuery)
        .sort({ createdAt: -1 })
        .limit(mediaLimit)
        .lean(),
      getMediaPostModel().countDocuments(guestCamQuery),
      getWeddingBlessingModel()
        .find(blessingsQuery)
        .sort({ createdAt: -1 })
        .limit(blessingsLimit)
        .lean(),
      getWeddingBlessingModel().countDocuments(blessingsQuery),
      getWeddingGameModel()
        .find({ weddingId: wedding._id })
        .select('type title isEnabled isPausedByHost lockedDuringSolemnRitual questions bingoTiles responses')
        .lean(),
      getUnifiedGamesAndActivityLeaderboard(String(wedding._id)),
      resolveSignedCoupleStory(wedding, {
        viewerHostSide:
          isolateSide && (viewerHostSide === 'bride' || viewerHostSide === 'groom')
            ? viewerHostSide
            : null,
      }),
    ]);

    // Strictly sanitize private R2 storage keys before returning households to Host Lounge
    const sanitizedHouseholds = (households as any[]).map((h) => ({
      ...h,
      ticketAttachments: (Array.isArray(h.ticketAttachments) ? h.ticketAttachments : []).map((t: any) => ({
        _id: t._id,
        fileName: t.fileName,
        mimeType: t.mimeType,
        direction: t.direction,
        appliesToMemberIds: t.appliesToMemberIds || [],
        uploadedAt: t.uploadedAt,
        uploadedByRole: t.uploadedByRole,
      })),
      members: (Array.isArray(h.members) ? h.members : []).map((m: any) => {
        const { idDocKey, ...restMember } = m;
        return {
          ...restMember,
          hasIdDoc: Boolean(idDocKey),
          travelLegs: (Array.isArray(m.travelLegs) ? m.travelLegs : []).map((leg: any) => {
            const { ticketStorageKey, ...safeLeg } = leg || {};
            return {
              ...safeLeg,
              hasTicket: Boolean(ticketStorageKey),
            };
          }),
        };
      }),
    }));

    const rooms = isolateSide
      ? roomsRaw.filter((r: any) => {
          if (r.assignedHouseholdId) return visibleHouseholdIdSet.has(String(r.assignedHouseholdId));
          return !r.preferredSide || r.preferredSide === 'any' || r.preferredSide === viewerHostSide;
        })
      : roomsRaw;
    const batches = isolateSide
      ? batchesRaw
          .map((b: any) => {
            const scopedStops = (b.memberStops || []).filter(
              (s: any) => !s.householdId || visibleHouseholdIdSet.has(String(s.householdId))
            );
            return { ...b, memberStops: scopedStops };
          })
          .filter((b: any) => (b.memberStops || []).length > 0)
      : batchesRaw;
    const liveFeed = (
      isolateSide
        ? liveFeedRaw.filter((a: any) => {
            if (a.entityType === 'household' && a.entityId && !visibleHouseholdIdSet.has(String(a.entityId))) {
              return false;
            }
            if (a.metadata?.householdId && !visibleHouseholdIdSet.has(String(a.metadata.householdId))) {
              return false;
            }
            return true;
          })
        : liveFeedRaw
    ).slice(0, 40);
    const games = isolateSide
      ? (gamesRaw as any[]).map((g) => ({
          ...g,
          responses: (g.responses || []).filter(
            (r: any) => !r.householdId || visibleHouseholdIdSet.has(String(r.householdId))
          ),
        }))
      : gamesRaw;
    const leaderboard = isolateSide
      ? (Array.isArray(leaderboardRaw)
          ? leaderboardRaw.filter(
              (row: any) => !row?.householdId || visibleHouseholdIdSet.has(String(row.householdId))
            )
          : leaderboardRaw)
      : leaderboardRaw;

    const storage = getStorageAdapter();
    const guestCamPhotos = await Promise.all(
      guestCamRaw
        .sort((a: any, b: any) => {
          if (a.moderationStatus === 'pending_review' && b.moderationStatus !== 'pending_review') return -1;
          if (b.moderationStatus === 'pending_review' && a.moderationStatus !== 'pending_review') return 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
        .map(async (p: any) => {
          const { reactedByKeys, ...safePost } = p;
          return {
            ...safePost,
            signedUrl: await storage.createPresignedDownloadUrl(p.storageKey, 300),
            thumbnailSignedUrl: p.thumbnailKey
              ? await storage.createPresignedDownloadUrl(p.thumbnailKey, 300)
              : undefined,
          };
        })
    );

    const tableQrToken = wedding.tableQrToken || (await ensureWeddingTableQrToken(String(wedding._id)));
    const maybeCount = households.filter((h: any) => h.rsvpStatus === 'maybe').length;
    const pendingMediaCount = guestCamPhotos.filter((p: any) => p.moderationStatus === 'pending_review').length;

    // Unify cateringBreakdown with computeWeddingCateringSummary so Host Lounge & Caterer Link match 1:1
    const cateringBreakdown = {
      totalAttendingGuests: catering.totalAttendingPax,
      maybePax: catering.totalMaybePax,
      vegCount: catering.vegCount,
      jainCount: catering.jainCount,
      chauviharCount: catering.chauviharCount,
      nonVegCount: catering.nonVegCount,
      kidsCount: catering.kidsCount,
      barGuestsCount: catering.barGuestsCount,
      dietaryTagCounts: catering.dietaryTotals,
    };

    const blessingsFeed = [
      ...blessingDocs.map((b: any) => ({
        blessingId: String(b._id),
        householdId: b.householdId ? String(b.householdId) : undefined,
        householdName: b.authorName,
        authorName: b.authorName,
        relationshipTag: b.relationshipTag || '',
        blessingNote: b.message,
        message: b.message,
        source: b.source,
        status: b.status || 'published',
        createdAt: b.createdAt,
      })),
      ...households
        .filter((h) => h.rsvpStatus === 'declined' && h.declineBlessingNote)
        .map((h) => ({
          blessingId: `decline:${String(h._id)}`,
          householdId: String(h._id),
          householdName: h.householdName,
          authorName: h.householdName,
          relationshipTag: 'Warm Wishes',
          blessingNote: h.declineBlessingNote,
          message: h.declineBlessingNote,
          source: 'decline_note',
          status: h.declineNoteHidden ? 'hidden' : 'published',
          createdAt: (h as any).updatedAt || (h as any).createdAt || new Date(),
        })),
    ].sort((a: any, b: any) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    const vvipAndElderArrivals = households.filter(
      (h) => h.vipTier === 'vvip' || h.vipTier === 'vip' || h.elderlyFlag
    );

    const familyCodeJoins = households.flatMap((h) =>
      (h.members || [])
        .filter((m: any) => m.joinSource === 'invite_code' || m.joinSource === 'family_invite_code')
        .map((m: any) => ({
          householdName: h.householdName,
          memberName: m.fullName,
          familyInviteCode: h.familyInviteCode,
        }))
    );

    const resolvedSender = resolveEffectiveWabaForWedding(agency, wedding);

    return res.json({
      wedding: {
        _id: wedding._id,
        title: wedding.title,
        coupleNames: wedding.coupleNames,
        parentsNames: wedding.parentsNames || null,
        agencyName: agency?.name || '',
        leadPartnerName: wedding.leadPartnerName || '',
        leadPartnerPhoneE164: wedding.leadPartnerPhoneE164 || '',
        hospitalityDeskPhoneE164: wedding.hospitalityDeskPhoneE164 || '',
        weddingMode: wedding.weddingMode || 'destination',
        community: wedding.community || 'hindu',
        venueName: wedding.venueName || '',
        venueMapUrl: wedding.venueMapUrl || '',
        subdomainSlug: wedding.subdomainSlug,
        startDate: wedding.startDate,
        endDate: wedding.endDate,
        venueCity: wedding.venueCity,
        venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
        venueSetting: wedding.venueSetting || 'city_banquet',
        sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
        themePresetKey: wedding.themePresetKey,
        themeConfirmedByHost: Boolean(wedding.themeConfirmedByHost),
        themeConfirmedAt: wedding.themeConfirmedAt || null,
        hostSideIsolation: Boolean(wedding.hostSideIsolation),
        tableQrEnabled: wedding.tableQrEnabled !== false,
        tableQrToken,
        hostIntake: wedding.hostIntake || { status: 'not_started' },
        viewerHostSide,
        baseThemeTokens: wedding.baseThemeTokens,
        customCrestUrl: wedding.customCrestUrl || '',
        customCoverBannerUrl: wedding.customCoverBannerUrl || '',
        customPaletteOverrides: wedding.customPaletteOverrides || null,
        tonePackKey: wedding.tonePackKey,
        toneCopy: wedding.toneCopy,
        inviteTiers: wedding.inviteTiers || [],
        weddingGuideItems: wedding.weddingGuideItems || [],
        hospitalityDirectory: wedding.hospitalityDirectory || null,
        helpdeskContacts: wedding.helpdeskContacts || [],
        rsvpConfig: resolveEffectiveRsvpConfigForWedding(wedding),
        hostDesignRequest: wedding.hostDesignRequest || null,
        status: wedding.status,
        isDemo: wedding.isDemo,
        eSignApproval: wedding.eSignApproval,
        customInviteMedia: wedding.customInviteMedia,
        officialAlbumUrl: wedding.officialAlbumUrl || null,
        officialAlbumLabel: wedding.officialAlbumLabel || null,
        idRetentionDays: wedding.idRetentionDays,
        galleryRetentionDays: wedding.galleryRetentionDays,
        hostPermissions: resolveEffectiveHostPermissions(wedding),
        pipoConfig: wedding.pipoConfig || {
          conciergeEnabled: false,
          culturalTone: 'warm_en',
          allowGuestRsvpUpdates: true,
          quietHoursEnabled: false,
        },
        coupleStory: signedCoupleStory,
        myAccess: getUserWeddingAccessLevel(
          req.weddingUser!,
          String(wedding.agencyId),
          String(wedding._id)
        ),
      },
      viewer: {
        name: req.weddingUser?.name || '',
        role: req.weddingUser?.role || 'host',
        hostSide: viewerHostSide,
      },
      ceremonies,
      catering,
      cateringBreakdown,
      maybeCount,
      pendingMediaCount,
      totalMediaCount,
      totalBlessingsCount,
      households: sanitizedHouseholds,
      vvipAndElderArrivals: sanitizedHouseholds.filter(
        (h) => h.vipTier === 'vvip' || h.vipTier === 'vip' || h.elderlyFlag
      ),
      familyCodeJoins,
      blessingsFeed,
      guestRequests,
      guestCamPhotos,
      games,
      leaderboard,
      roomsOverview: rooms,
      pickupTracker: batches,
      liveFeed,
      automationSummary,
      senderStatus: {
        mode: resolvedSender.mode,
        senderMode: resolvedSender.senderMode,
        label: resolvedSender.label,
        displayPhoneNumber: resolvedSender.displayPhoneNumber,
        phoneNumberId: resolvedSender.phoneNumberId,
        coExEnabled: resolvedSender.coExEnabled,
        connectionStatus: resolvedSender.connectionStatus,
        offboardedAt: resolvedSender.offboardedAt || null,
        lastCoexActivityAt: resolvedSender.lastCoexActivityAt || null,
        coexDaysSinceActivity: resolvedSender.coexDaysSinceActivity,
        coexHeartbeatLevel: resolvedSender.coexHeartbeatLevel,
        portfolioMessagingLimit: resolvedSender.portfolioMessagingLimit,
        monthlyServiceReplyMonth: resolvedSender.monthlyServiceReplyMonth,
        monthlyServiceReplyCount: resolvedSender.monthlyServiceReplyCount,
        monthlyFreeServiceLimit: resolvedSender.monthlyFreeServiceLimit,
        isHostCustomSender: Boolean(
          wedding.wabaOverride?.useAgencyDefault === false && wedding.wabaOverride?.phoneNumberId
        ),
        metaAppId: process.env.META_APP_ID || null,
        metaConfigId:
          process.env.META_EMBEDDED_SIGNUP_CONFIG_ID ||
          process.env.NEXT_PUBLIC_META_EMBEDDED_SIGNUP_CONFIG_ID ||
          null,
        metaAppIdConfigured: Boolean(process.env.META_APP_ID && process.env.META_APP_SECRET),
      },
      presets: { themes, tonePacks, contingencyPresets: CONTINGENCY_SUGGESTION_PRESETS },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host Self-Serve Meta Embedded Signup v5 (`POST /api/wedding/host/weddings/:weddingId/embedded-signup`):
 * Lets the invited wedding host connect their own WhatsApp Business App number (keeping their DP & Name)
 * directly to this celebration and auto-binds `wedding.wabaOverride`.
 */
router.post('/weddings/:weddingId/embedded-signup', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canSendBroadcasts',
    });
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const label =
      (typeof req.body?.label === 'string' && req.body.label.trim()) ||
      `${wedding.title} Host Line`;
    if (code.length < 5) {
      return res.status(400).json({ error: 'Valid Meta Embedded Signup authorization code is required.' });
    }

    const agency = await getAgencyModel().findById(wedding.agencyId);
    if (!agency) return res.status(404).json({ error: 'Wedding agency not found.' });

    const coreTenant = await syncAgencyToCoreTenant(agency);
    if (!coreTenant) {
      return res.status(503).json({ error: 'Core workspace synchronization unavailable.' });
    }

    if (
      req.weddingUser?.role !== 'planner' &&
      coreTenant.settings?.allowMemberSelfConnectWhatsapp === false
    ) {
      return res.status(403).json({
        error: 'Planner has restricted WhatsApp number onboarding to admins only.',
        code: 'SELF_CONNECT_DISABLED',
      });
    }

    const normalizedSessionMeta = normalizeEmbeddedSignupSessionMeta(req.body?.sessionMeta);
    if (normalizedSessionMeta?.phoneNumberId) {
      await assertWeddingPhoneNumberIdAvailable({
        phoneNumberId: normalizedSessionMeta.phoneNumberId,
        currentAgencyId: String(agency._id),
        currentCoreTenantId: String(coreTenant._id),
      });
    }

    const result = await connectEmbeddedSignupChannelToTenant({
      tenant: coreTenant,
      code,
      label,
      isDefault: false,
      sessionMeta: normalizedSessionMeta,
    });

    await assertWeddingPhoneNumberIdAvailable({
      phoneNumberId: result.channel.phoneNumberId,
      currentAgencyId: String(agency._id),
      currentCoreTenantId: String(coreTenant._id),
    });

    const prevPid = wedding.wabaOverride?.phoneNumberId;
    const nowHostConnect = new Date();
    const hostSenderMode = result.detectedMode === 'coex' ? 'host_coex' : 'dedicated_cloud_api';
    const hostHb =
      hostSenderMode === 'host_coex'
        ? computeCoexHeartbeat(nowHostConnect, nowHostConnect)
        : { coexDaysSinceActivity: null, coexHeartbeatLevel: 'ok' as const };
    wedding.wabaOverride = {
      useAgencyDefault: false,
      senderMode: hostSenderMode,
      wabaEntryId: result.channel.channelId,
      label: result.channel.label,
      displayPhoneNumber: result.channel.displayPhoneNumber,
      phoneNumberId: result.channel.phoneNumberId,
      wabaId: result.channel.wabaId,
      coExEnabled: result.detectedMode === 'coex',
      connectionStatus: 'connected',
      ...(hostSenderMode === 'host_coex' ? { lastCoexActivityAt: nowHostConnect } : {}),
    };
    wedding.markModified('wabaOverride');
    await wedding.save();
    await Promise.all([
      invalidateWeddingPhoneCache(prevPid),
      invalidateWeddingPhoneCache(result.channel.phoneNumberId),
      cacheDel(`wed:slug:${wedding.subdomainSlug}`),
    ]);

    return res.status(result.reauthenticated ? 200 : 201).json({
      success: true,
      channel: result.channel,
      detectedMode: result.detectedMode,
      senderStatus: {
        mode: 'wedding_override',
        senderMode: hostSenderMode,
        label: result.channel.label,
        displayPhoneNumber: result.channel.displayPhoneNumber,
        phoneNumberId: result.channel.phoneNumberId,
        coExEnabled: result.detectedMode === 'coex',
        connectionStatus: 'connected',
        coexDaysSinceActivity: hostHb.coexDaysSinceActivity,
        coexHeartbeatLevel: hostHb.coexHeartbeatLevel,
        monthlyFreeServiceLimit: 1000,
        isHostCustomSender: true,
      },
    });
  } catch (err: any) {
    const status = Number(err?.status) || Number(err?.response?.status) || 400;
    const metaMessage = err?.response?.data?.error?.message;
    return res.status(status >= 400 && status < 600 ? status : 400).json({
      error: metaMessage || err.message || 'Unable to connect WhatsApp Business number.',
      ...(err?.code ? { code: err.code } : {}),
    });
  }
});

/**
 * Host Theme & Design Request (`POST /api/wedding/host/weddings/:weddingId/design-request`):
 * Saves Host's preferred theme, sacred crest, or destination venue setting as a pending request
 * for the Planner to review & publish live without silently breaking live guest pages.
 */
router.post('/weddings/:weddingId/design-request', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canApproveThemes',
    });
    await ensureSystemPresetsSeeded();
    const validSettings: WeddingVenueSetting[] = [
      'palace_fort',
      'beach_resort',
      'hills_garden',
      'temple_heritage',
      'city_banquet',
    ];
    const requestedSetting = validSettings.includes(req.body?.venueSetting)
      ? (req.body.venueSetting as WeddingVenueSetting)
      : wedding.venueSetting || 'city_banquet';

    let requestedThemeKey = wedding.themePresetKey;
    if (req.body?.themeKey) {
      const rawKey = String(req.body.themeKey).toLowerCase().trim();
      const normalizedKey = rawKey === 'classic_nikah_anand' ? 'classic_nikah' : rawKey;
      const preset = await getThemePresetModel()
        .findOne({ presetKey: normalizedKey, isActive: { $ne: false } })
        .select('presetKey')
        .lean();
      if (!preset) {
        return res.status(400).json({ error: 'Requested ThemePreset not found or inactive.' });
      }
      requestedThemeKey = preset.presetKey;
    }

    wedding.hostDesignRequest = {
      themeKey: requestedThemeKey,
      sacredCrest:
        req.body?.sacredCrest !== undefined
          ? String(req.body.sacredCrest).slice(0, 140)
          : wedding.sacredCrest || '',
      venueSetting: requestedSetting,
      note: req.body?.note ? String(req.body.note).slice(0, 300) : '',
      requestedAt: new Date(),
      requestedByName: req.weddingUser!.name || 'Family Host',
      status: 'pending',
    };
    await wedding.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'host.design_requested',
      audience: 'planner',
      data: { hostDesignRequest: wedding.hostDesignRequest },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Family Host',
        summary: `Host requested theme "${wedding.hostDesignRequest.themeKey}" (${requestedSetting})`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });

    return res.json({ hostDesignRequest: wedding.hostDesignRequest });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host draft invite upload: strictly saves as `host_draft` until Planner publishes.
 */
router.post('/weddings/:weddingId/invite-draft/upload-url', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canApproveThemes',
    });
    const signed = await issuePresignedUploadUrl({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      category: 'custom_invite',
      fileName: req.body.fileName || 'host-invite-draft.pdf',
      mimeType: req.body.mimeType || 'application/pdf',
      fileSizeBytes:
        req.body.fileSizeBytes !== undefined ? Number(req.body.fileSizeBytes) : undefined,
    });
    return res.json(signed);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/invite-draft', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canApproveThemes',
    });
    if (req.body.storageKey) {
      assertValidWeddingStorageKey(req.body.storageKey, {
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
      });
    }
    wedding.customInviteMedia = {
      url: req.body.url,
      storageKey: req.body.storageKey,
      mediaType: req.body.mediaType || 'pdf',
      status: 'host_draft', // Guardrail: Host upload NEVER auto-publishes live!
      uploadedByRole: 'host',
      updatedAt: new Date(),
    };
    await wedding.save();
    if (req.body.storageKey) {
      await markPendingUploadsAttached([req.body.storageKey]);
    }
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'host.invite_draft_uploaded',
      audience: 'all',
      data: {
        mediaType: wedding.customInviteMedia.mediaType,
        uploadedBy: req.weddingUser?.name || 'Family Host',
      },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser?.userId,
        actorName: req.weddingUser?.name || 'Family Host',
        summary: `Host uploaded a custom ${wedding.customInviteMedia.mediaType || 'invite'} draft for planner review`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });
    return res.json({ customInviteMedia: wedding.customInviteMedia });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/approve-proof', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canApproveThemes',
    });
    const out = await approveHostESignProof({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      hostUserId: req.weddingUser!.userId,
      hostName: req.weddingUser!.name,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host Direct Theme Selection Confirmation (`POST /weddings/:weddingId/confirm-theme`):
 * Applies & locks the family-confirmed theme preset right from Design Studio (with optional overrides).
 */
router.post('/weddings/:weddingId/confirm-theme', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canApproveThemes',
    });
    await ensureSystemPresetsSeeded();
    if (req.body?.themeKey || req.body?.themePresetKey) {
      const rawKey = String(req.body.themePresetKey || req.body.themeKey).toLowerCase().trim();
      const normalizedKey = rawKey === 'classic_nikah_anand' ? 'classic_nikah' : rawKey;
      const preset = await getThemePresetModel()
        .findOne({ presetKey: normalizedKey, isActive: { $ne: false } })
        .lean();
      if (!preset) return res.status(400).json({ error: 'ThemePreset not found or inactive.' });
      wedding.themePresetKey = preset.presetKey;
      wedding.baseThemeTokens = preset.ceremonySkins.pre_wedding;
      wedding.postWeddingThemeTokens = preset.ceremonySkins.post_wedding;
      const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id });
      await Promise.all(
        ceremonies.map((c) => {
          c.themeTokens =
            preset.ceremonySkins[c.phaseKey as keyof typeof preset.ceremonySkins] ||
            preset.ceremonySkins.pre_wedding;
          return c.save();
        })
      );
    }
    wedding.themeConfirmedByHost = true;
    wedding.themeConfirmedAt = new Date();
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`);
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.theme_updated',
      audience: 'all',
      data: {
        themePresetKey: wedding.themePresetKey,
        themeConfirmedByHost: true,
      },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Family Host',
        summary: `Host confirmed celebration theme "${wedding.themePresetKey}"`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });
    return res.json({
      ok: true,
      themePresetKey: wedding.themePresetKey,
      themeConfirmedByHost: wedding.themeConfirmedByHost,
      themeConfirmedAt: wedding.themeConfirmedAt,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.patch('/weddings/:weddingId/hospitality', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canManageGuestRequests',
    });
    if (req.body?.hospitalityDirectory && typeof req.body.hospitalityDirectory === 'object') {
      const raw = req.body.hospitalityDirectory;
      const norm = (v: any) => (v ? normalizeToE164(String(v), 'IN') || undefined : undefined);
      wedding.hospitalityDirectory = {
        hotelDeskPhone: norm(raw.hotelDeskPhone),
        transportDeskPhone: norm(raw.transportDeskPhone),
        medicalDeskPhone: norm(raw.medicalDeskPhone),
        plannerConciergePhone: norm(raw.plannerConciergePhone),
      };
    }
    if (req.body?.officialAlbumUrl !== undefined) {
      const trimmed = String(req.body.officialAlbumUrl || '').trim();
      if (!trimmed) {
        wedding.officialAlbumUrl = undefined;
      } else if (!/^https:\/\//i.test(trimmed)) {
        return res.status(400).json({ error: 'Official Photographer Album URL must start with https://' });
      } else {
        wedding.officialAlbumUrl = trimmed;
      }
    }
    if (req.body?.officialAlbumLabel !== undefined) {
      wedding.officialAlbumLabel = String(req.body.officialAlbumLabel || '').trim() || undefined;
    }
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`);
    return res.json({
      hospitalityDirectory: wedding.hospitalityDirectory || null,
      officialAlbumUrl: wedding.officialAlbumUrl || null,
      officialAlbumLabel: wedding.officialAlbumLabel || null,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.patch('/weddings/:weddingId/games/:gameId/control', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canModerateMoments',
    });
    const game = await getWeddingGameModel().findOne({
      _id: req.params.gameId,
      weddingId: wedding._id,
    });
    if (!game) return res.status(404).json({ error: 'Game not found.' });
    if (req.body?.isPausedByHost !== undefined) game.isPausedByHost = Boolean(req.body.isPausedByHost);
    if (req.body?.isEnabled !== undefined) game.isEnabled = Boolean(req.body.isEnabled);
    if (req.body?.resetScores === true) game.responses = [];
    await game.save();
    return res.json({ game });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/rooms/:roomId/note', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canManageGuestRequests',
    });
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const existingRoom = await getRoomModel().findOne({
      _id: req.params.roomId,
      weddingId: wedding._id,
    });
    if (!existingRoom) return res.status(404).json({ error: 'Room not found.' });
    if (isolateSide) {
      if (existingRoom.assignedHouseholdId) {
        const hh = await getHouseholdModel()
          .findOne({ _id: existingRoom.assignedHouseholdId, weddingId: wedding._id })
          .select('side')
          .lean();
        if (hh && hh.side !== viewerHostSide && hh.side !== 'both') {
          return res.status(403).json({
            error: 'Room belongs to the opposite family side.',
            code: 'HOST_SIDE_ISOLATION_FORBIDDEN',
          });
        }
      } else if (
        existingRoom.preferredSide &&
        existingRoom.preferredSide !== 'any' &&
        existingRoom.preferredSide !== viewerHostSide
      ) {
        return res.status(403).json({
          error: 'Room belongs to the opposite family side.',
          code: 'HOST_SIDE_ISOLATION_FORBIDDEN',
        });
      }
    }
    existingRoom.hostPreferenceNote = String(req.body.note || '').slice(0, 240);
    await existingRoom.save();
    return res.json({ room: existingRoom });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/family-helpers', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canManageGuestRequests',
    });
    const rawBatchIds = Array.isArray(req.body?.assignedBatchIds) ? req.body.assignedBatchIds : [];
    const cleanBatchIds: string[] = rawBatchIds
      .map((id: any) => String(id || '').trim())
      .filter(Boolean);
    if (cleanBatchIds.some((id: string) => !Types.ObjectId.isValid(id))) {
      return res.status(400).json({
        error: 'One or more assignedBatchIds are invalid.',
        code: 'INVALID_BATCH_SCOPE',
      });
    }
    if (cleanBatchIds.length > 0) {
      const uniqueIds: string[] = Array.from(new Set(cleanBatchIds));
      const matchedCount = await getTravelBatchModel().countDocuments({
        _id: { $in: uniqueIds.map((id) => new Types.ObjectId(id)) },
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
      });
      if (matchedCount !== uniqueIds.length) {
        return res.status(403).json({
          error: 'Assigned pickup batches must belong to this wedding.',
          code: 'INVALID_BATCH_SCOPE',
        });
      }
    }
    const out = await createCrewPass({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      role: 'family_helper',
      label: String(req.body.label || 'Family Helper Link'),
      pin: req.body.pin,
      pinRequired: req.body.pinRequired,
      assignedBatchIds: cleanBatchIds,
      createdByRole: 'host',
      createdByUserId: req.weddingUser!.userId,
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/ceremonies/override', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canOverrideCeremonies',
    });
    const result = await applyPlannerCeremonyOverride({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      ceremonyId: req.body.ceremonyId,
      action: req.body.action,
      delayMinutes: req.body.delayMinutes,
      cascade: Boolean(req.body.cascade),
      shiftLaterCeremonies:
        req.body.shiftLaterCeremonies !== undefined ? Boolean(req.body.shiftLaterCeremonies) : undefined,
      reason: req.body.reason,
      contingencyPlanId: req.body.contingencyPlanId,
      customVenueName: req.body.customVenueName,
      customVenueMapUrl: req.body.customVenueMapUrl,
      customReason: req.body.customReason,
      customNote: req.body.customNote,
      notifyAttendingGuests: Boolean(req.body.notifyAttendingGuests),
      includePendingForVenueAlert: Boolean(req.body.includePendingForVenueAlert),
      customWhatsappMessage: req.body.customWhatsappMessage,
      actorRole: 'host',
      actorUserId: req.weddingUser!.userId,
      actorName: req.weddingUser!.name || 'Family Host',
    });
    return res.json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host Suggests New Family / Guest (`POST /api/wedding/host/weddings/:weddingId/guest-requests`):
 * Persists strictly in HostGuestRequest (`pending_review`) until Planner approves + assigns tier.
 */
router.post('/weddings/:weddingId/guest-requests', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canManageGuestRequests',
    });
    const householdName = String(req.body?.householdName || '').trim().slice(0, 120);
    if (!householdName) {
      return res.status(400).json({ error: 'Family or guest name is required.' });
    }
    const phoneE164 = normalizeToE164(String(req.body?.primaryPhoneE164 || req.body?.phone || ''), 'IN');
    if (!phoneE164) {
      return res.status(400).json({ error: 'Valid 10-digit Indian or E.164 WhatsApp number is required.' });
    }

    const Household = getHouseholdModel();
    const HostGuestRequest = getHostGuestRequestModel();
    const [existingHousehold, existingPending] = await Promise.all([
      Household.findOne({
        weddingId: wedding._id,
        $or: [{ primaryPhoneE164: phoneE164 }, { 'members.phoneE164': phoneE164 }],
      })
        .select('_id householdName')
        .lean(),
      HostGuestRequest.findOne({
        weddingId: wedding._id,
        primaryPhoneE164: phoneE164,
        status: 'pending_review',
      })
        .select('_id householdName')
        .lean(),
    ]);
    if (existingHousehold) {
      return res.status(409).json({
        error: `${existingHousehold.householdName} is already on the wedding guest list with this number.`,
        code: 'DUPLICATE_HOUSEHOLD_PHONE',
      });
    }
    if (existingPending) {
      return res.status(409).json({
        error: `${existingPending.householdName} is already pending planner review with this number.`,
        code: 'DUPLICATE_PENDING_REQUEST',
      });
    }

    const side = ['bride', 'groom', 'both', 'vip'].includes(req.body?.side) ? req.body.side : 'bride';
    const estimatedSeats = Math.max(1, Math.min(30, Math.floor(Number(req.body?.estimatedSeats || 2))));
    const memberNames = Array.isArray(req.body?.memberNames)
      ? req.body.memberNames.map((n: any) => String(n).trim()).filter(Boolean).slice(0, 30)
      : String(req.body?.memberNamesText || '')
          .split(/[\n,]+/)
          .map((n) => n.trim())
          .filter(Boolean)
          .slice(0, 30);

    const requestDoc = await HostGuestRequest.create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      submittedByUserId: req.weddingUser!.userId,
      submittedByName: req.weddingUser!.name || 'Family Host',
      householdName,
      salutation: String(req.body?.salutation || 'Dear').trim().slice(0, 30),
      side,
      primaryPhoneE164: phoneE164,
      primaryEmail: req.body?.primaryEmail ? String(req.body.primaryEmail).trim().toLowerCase() : undefined,
      estimatedSeats,
      memberNames: memberNames.length > 0 ? memberNames : [householdName],
      suggestedTierId: req.body?.suggestedTierId ? String(req.body.suggestedTierId).trim() : undefined,
      notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 400) : undefined,
      status: 'pending_review',
    });

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'host.guest_suggested',
      audience: 'planner',
      data: {
        requestId: String(requestDoc._id),
        householdName: requestDoc.householdName,
        side: requestDoc.side,
        estimatedSeats: requestDoc.estimatedSeats,
        submittedByName: requestDoc.submittedByName,
      },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser!.userId,
        actorName: requestDoc.submittedByName,
        summary: `Host suggested adding "${requestDoc.householdName}" (${requestDoc.estimatedSeats} seats)`,
        entityType: 'host_guest_request',
        entityId: String(requestDoc._id),
        hostVisible: true,
      },
    });

    return res.status(201).json({ guestRequest: requestDoc });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host Guest Cam Photo Moderation (`PATCH /api/wedding/host/weddings/:weddingId/media/:postId/moderation`):
 * Toggles guest-submitted photo status between `published` and `hidden`.
 */
router.patch('/weddings/:weddingId/media/:postId/moderation', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canModerateMoments',
    });
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const moderationStatus = req.body?.moderationStatus;
    if (!['published', 'hidden'].includes(moderationStatus)) {
      return res.status(400).json({ error: 'moderationStatus must be "published" or "hidden".' });
    }
    const existingPost = await getMediaPostModel().findOne({
      _id: req.params.postId,
      weddingId: wedding._id,
      authorType: 'guest',
    });
    if (!existingPost) {
      return res.status(404).json({ error: 'Guest Cam photo not found.' });
    }
    if (isolateSide && existingPost.authorHouseholdId) {
      const hh = await getHouseholdModel()
        .findOne({ _id: existingPost.authorHouseholdId, weddingId: wedding._id })
        .select('side')
        .lean();
      if (hh && hh.side !== viewerHostSide && hh.side !== 'both') {
        return res.status(403).json({
          error: 'Photo belongs to the opposite family side.',
          code: 'HOST_SIDE_ISOLATION_FORBIDDEN',
        });
      }
    }
    existingPost.moderationStatus = moderationStatus;
    const post = await existingPost.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'media.moderated',
      audience: 'all',
      data: { postId: String(post._id), moderationStatus },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Family Host',
        summary: `Host ${moderationStatus === 'published' ? 'approved' : 'hid'} a Guest Cam photo`,
        entityType: 'media_post',
        entityId: String(post._id),
        hostVisible: true,
      },
    });

    return res.json({ post });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host Couple Guestbook Moderation (`PATCH /api/wedding/host/weddings/:weddingId/blessings/:blessingId/moderation`):
 * Instant Hide / Restore for both WeddingBlessing posts and `decline:<householdId>` decline notes.
 */
router.patch('/weddings/:weddingId/blessings/:blessingId/moderation', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canModerateMoments',
    });
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const nextStatus = req.body?.status === 'hidden' ? 'hidden' : 'published';
    const rawId = String(req.params.blessingId || '');

    if (rawId.startsWith('decline:')) {
      const householdId = rawId.slice('decline:'.length);
      const hh = await getHouseholdModel().findOne({ _id: householdId, weddingId: wedding._id });
      if (!hh) return res.status(404).json({ error: 'Decline blessing record not found.' });
      if (isolateSide && hh.side !== viewerHostSide && hh.side !== 'both') {
        return res.status(403).json({
          error: 'Blessing belongs to the opposite family side.',
          code: 'HOST_SIDE_ISOLATION_FORBIDDEN',
        });
      }
      hh.declineNoteHidden = nextStatus === 'hidden';
      await hh.save();
      return res.json({ blessingId: rawId, status: nextStatus });
    }

    const blessing = await getWeddingBlessingModel().findOne({ _id: rawId, weddingId: wedding._id });
    if (!blessing) {
      return res.status(404).json({ error: 'Blessing record not found.' });
    }
    if (isolateSide && blessing.householdId) {
      const hh = await getHouseholdModel()
        .findOne({ _id: blessing.householdId, weddingId: wedding._id })
        .select('side')
        .lean();
      if (hh && hh.side !== viewerHostSide && hh.side !== 'both') {
        return res.status(403).json({
          error: 'Blessing belongs to the opposite family side.',
          code: 'HOST_SIDE_ISOLATION_FORBIDDEN',
        });
      }
    }
    blessing.status = nextStatus;
    blessing.moderatedByName = req.weddingUser!.name || 'Family Host';
    blessing.moderatedAt = new Date();
    await blessing.save();
    return res.json({ blessingId: String(blessing._id), status: blessing.status });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.get('/weddings/:weddingId/events/stream', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const channelKey = `wed:${String(wedding._id)}:host`;
    const writeSseFrame = (payload: any) => {
      if (payload?.eventId) res.write(`id: ${payload.eventId}\n`);
      res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ role: 'host', weddingId: String(wedding._id) })}\n\n`);

    const lastEventId =
      (typeof req.headers['last-event-id'] === 'string' && req.headers['last-event-id']) ||
      (typeof req.query.lastEventId === 'string' && req.query.lastEventId) ||
      null;
    const missed = await replayWeddingSseEvents(channelKey, lastEventId);
    for (const ev of missed) {
      writeSseFrame(ev);
    }

    const unsub = subscribeWeddingSse(channelKey, writeSseFrame);
    const hb = setInterval(() => res.write(`: heartbeat ${Date.now()}\n\n`), 25000);
    req.on('close', () => {
      clearInterval(hb);
      unsub();
    });
  } catch (err: any) {
    return res.status(err.status || 403).json({ error: err.message });
  }
});

/**
 * Host Kickoff Checklist Submission (`POST /weddings/:weddingId/intake`):
 * Lets invited parents submit couple/parent spellings, sacred crest, gift policy & rituals notes
 * right inside Host Lounge for 1-tap Planner apply into Wedding Setup.
 */
router.post('/weddings/:weddingId/intake', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canApproveThemes',
    });
    const giftPolicy = ['none', 'blessings_only', 'no_boxed_gifts', 'custom'].includes(req.body?.giftPolicy)
      ? req.body.giftPolicy
      : undefined;
    wedding.hostIntake = {
      status: 'submitted',
      submittedAt: new Date(),
      submittedByName: req.weddingUser?.name || 'Family Host',
      brideParents: req.body?.brideParents ? String(req.body.brideParents).trim().slice(0, 140) : undefined,
      groomParents: req.body?.groomParents ? String(req.body.groomParents).trim().slice(0, 140) : undefined,
      sacredCrest: req.body?.sacredCrest ? String(req.body.sacredCrest).trim().slice(0, 140) : undefined,
      giftPolicy,
      giftPolicyNote: req.body?.giftPolicyNote ? String(req.body.giftPolicyNote).trim().slice(0, 220) : undefined,
      ritualsNote: req.body?.ritualsNote ? String(req.body.ritualsNote).trim().slice(0, 500) : undefined,
      dietaryNote: req.body?.dietaryNote ? String(req.body.dietaryNote).trim().slice(0, 300) : undefined,
    };
    wedding.markModified('hostIntake');
    await wedding.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'host.intake_submitted',
      audience: 'planner',
      data: {
        submittedByName: wedding.hostIntake.submittedByName,
      },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser?.userId,
        actorName: req.weddingUser?.name || 'Family Host',
        summary: `${req.weddingUser?.name || 'Family Host'} submitted Wedding Kickoff Intake details`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });

    return res.json({ hostIntake: wedding.hostIntake });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Host Pause / Resume Dining Table QR (`PATCH /weddings/:weddingId/table-qr`)
 */
router.patch('/weddings/:weddingId/table-qr', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requireEdit: true,
      requiredHostPermission: 'canModerateMoments',
    });
    if (typeof req.body?.enabled === 'boolean') {
      wedding.tableQrEnabled = req.body.enabled;
    }
    if (req.body?.rotateToken === true || !wedding.tableQrToken) {
      wedding.tableQrToken = generateTableQrToken();
    }
    await wedding.save();

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'media.moderated',
      audience: 'all',
      data: { tableQrEnabled: wedding.tableQrEnabled !== false },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name || 'Family Host',
        summary: `Host ${wedding.tableQrEnabled === false ? 'paused' : 'resumed'} Table QR photo uploads`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    });

    return res.json({
      tableQrEnabled: wedding.tableQrEnabled !== false,
      tableQrToken: wedding.tableQrToken,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Read-Only Host Pipo Copilot (`POST /weddings/:weddingId/pipo/chat`)
 * Strictly enforces `hostSideIsolation` and never allows write drafts or direct mutations.
 */
router.post('/weddings/:weddingId/pipo/chat', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const message = String(req.body?.message || '').trim();
    if (!message) {
      return res.status(400).json({ error: 'Message is required.' });
    }
    const history = Array.isArray(req.body?.history)
      ? req.body.history
          .slice(-8)
          .map((h: any) => ({
            role: (h?.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            text: String(h?.text || '').slice(0, 1200),
          }))
      : [];

    const out = await runWeddingPipoCopilotChat(
      {
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        actorUserId: String(req.weddingUser!.userId),
        actorName: req.weddingUser!.name || 'Family Host',
        actorRole: 'host',
        canEdit: false,
        viewerHostSide:
          isolateSide && (viewerHostSide === 'bride' || viewerHostSide === 'groom')
            ? viewerHostSide
            : null,
      },
      message,
      history
    );
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

/**
 * Host Couple Story Photo Upload (`POST /weddings/:weddingId/couple-story/upload`)
 */
router.post(
  '/weddings/:weddingId/couple-story/upload',
  hostStoryUpload.single('file'),
  async (req: Request, res: Response) => {
    try {
      const wedding = await loadHostScopedWedding(req, { requireEdit: true });
      if (!req.file?.buffer) {
        return res.status(400).json({ error: 'Attach a JPG, PNG, or WEBP photo file.' });
      }
      const kind = req.body?.kind === 'person' ? 'person' : 'milestone';
      const uploaded = await uploadAndOptimizeStoryPhoto({
        agencyId: String(wedding.agencyId),
        weddingId: String(wedding._id),
        kind,
        buffer: req.file.buffer,
        fileName: req.file.originalname || `${kind}.webp`,
        mimeType: req.file.mimetype || 'image/jpeg',
      });
      return res.json(uploaded);
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
    }
  }
);

/**
 * Host Couple Story & Family Tree Editor (`PATCH /weddings/:weddingId/couple-story`)
 * Enforces `myAccess === 'edit'` and `hostSideIsolation` (`bride` or `groom` cannot mutate opposite side).
 */
router.patch('/weddings/:weddingId/couple-story', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, { requireEdit: true });
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);

    const nextStory = validateAndBuildUpdatedCoupleStory({
      existing: wedding.coupleStory,
      rawBody: req.body || {},
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      isolateSide,
      viewerHostSide,
    });

    wedding.coupleStory = nextStory;
    wedding.markModified('coupleStory');
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => null);

    const signed = await resolveSignedCoupleStory(wedding, {
      viewerHostSide:
        isolateSide && (viewerHostSide === 'bride' || viewerHostSide === 'groom')
          ? viewerHostSide
          : null,
    });

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'wedding.updated',
      audience: 'all',
      data: { coupleStoryUpdated: true, enabled: Boolean(signed?.enabled) },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser?.userId,
        actorName: req.weddingUser?.name || 'Family Host',
        summary: `${req.weddingUser?.name || 'Family Host'} updated Couple Story & Family Tree`,
        entityType: 'wedding',
        entityId: String(wedding._id),
        hostVisible: true,
      },
    }).catch(() => null);

    return res.json({ coupleStory: signed });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

export default router;
