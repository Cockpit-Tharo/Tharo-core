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
import getHostGuestRequestModel from '../models/HostGuestRequest';
import getWeddingGuestIssueModel from '../models/WeddingGuestIssue';
import { getStorageAdapter } from '../adapters';
import { normalizeToE164 } from '../utils/phoneUtils';
import {
  readHouseholdFunctionGroupId,
  readWeddingFunctionGroups,
} from '../utils/functionGroups';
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
import {
  normalizeRsvpStatus,
  isPickupBatchActiveOrComplete,
  normalizeTravelBatchStatus,
  resolveEffectiveHouseholdHamperStatus,
} from '../utils/weddingStatusCanonical';
import { createCrewPass } from '../services/pickupClusterService';
import {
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
  doesHostSideAllowEvent,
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
  const raw = wedding.hostPermissions as any;
  const plain = raw && typeof raw.toObject === 'function' ? raw.toObject() : raw || {};
  return {
    ...DEFAULT_HOST_PERMISSIONS,
    ...plain,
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

  if (user.role === 'host' && wedding.hostPortalEnabled === false) {
    const err: any = new Error(
      'The Host Portal is currently turned off by your Wedding Planner.'
    );
    err.status = 403;
    err.code = 'HOST_PORTAL_DISABLED';
    throw err;
  }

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
  wedding: { hostSideIsolation?: boolean; hostSideIsolationEnabled?: boolean }
) {
  const previewSideRaw =
    req.weddingUser?.role === 'planner' && typeof req.query?.previewSide === 'string'
      ? req.query.previewSide.trim().toLowerCase()
      : '';
  const viewerHostSide: 'bride' | 'groom' | 'both' =
    req.weddingUser?.role === 'host' &&
    (req.weddingUser.hostSide === 'bride' || req.weddingUser.hostSide === 'groom')
      ? req.weddingUser.hostSide
      : req.weddingUser?.role === 'planner' &&
        (previewSideRaw === 'bride' || previewSideRaw === 'groom')
      ? previewSideRaw
      : 'both';
  const isolateSide =
    Boolean(wedding.hostSideIsolation || wedding.hostSideIsolationEnabled) &&
    viewerHostSide !== 'both';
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
        'householdName salutation side guestOrigin city customTags isIndividualGuest needsRoom needsPickup whatsappOptOut sangeetPerformanceOptIn sangeetPerformanceNote earlyArrivalRequested lateCheckoutRequested songRequest importantNotes sectionNotes wheelchairNeeded cribNeeded stayNeeded beverageSelections customQuestionAnswers hamperStatus hamperTier hamperNotes hamperUpdatedAt functionGroupId inviteTierId inviteScope invitedSeatCap maxMembersCap accessToken primaryPhoneE164 rsvpStatus declineBlessingNote declineNoteHidden elderlyFlag accessibilityNeeds gateCheckedInAt roomIds familyInviteCode ticketAttachments members._id members.fullName members.salutation members.isPrimary members.relationLabel members.age members.ageGroup members.whatsappRecipient members.joinSource members.invitedCeremonyIds members.dietaryTags members.beverageChoice members.rsvpAnswers members.accessibilityTags members.ceremonyRsvps members.travelLegs members.idDocKey'
      )
      .lean();

    const visibleHouseholdIds = households.map((h: any) => h._id);
    const visibleHouseholdIdSet = new Set(households.map((h: any) => String(h._id)));

    const issuesQuery: Record<string, any> = isolateSide
      ? { weddingId: wedding._id, side: { $in: [viewerHostSide, 'both'] } }
      : { weddingId: wedding._id };

    const [agency, catering, ceremonies, roomsRaw, batchesRaw, liveFeedRaw, themes, tonePacks, automationSummaryRaw, guestRequests, guestIssuesRaw, signedCoupleStory] = await Promise.all([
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
        .select('hotelName wing floor unitType roomNumber roomType capacity visibility assignedHouseholdId hamperPlaced hamperStatus hamperTier hamperNotes hamperUpdatedAt hostPreferenceNote elderFriendly isAccessible preferredSide earlyArrivalReserved lateCheckoutReserved checkInDate checkOutDate keyHandedOver keyHandedOverAt')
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
      isolateSide
        ? Promise.resolve({ scopedOut: true, pendingCount: 0, sentTodayCount: 0, upcoming: [] })
        : getWeddingReminderSummary(String(wedding._id)),
      getHostGuestRequestModel()
        .find(guestReqSideQuery)
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      getWeddingGuestIssueModel()
        .find(issuesQuery)
        .sort({ priority: -1, createdAt: -1 })
        .limit(120)
        .lean(),
      resolveSignedCoupleStory(wedding, {
        viewerHostSide:
          isolateSide && (viewerHostSide === 'bride' || viewerHostSide === 'groom')
            ? viewerHostSide
            : null,
      }),
    ]);

    const hidePendingNames =
      req.weddingUser?.role === 'host' && Boolean(wedding.hidePendingGuestNames);
    const roomsByHouseholdId = new Map<string, any[]>();
    for (const r of roomsRaw as any[]) {
      if (r.assignedHouseholdId) {
        const key = String(r.assignedHouseholdId);
        const list = roomsByHouseholdId.get(key) || [];
        list.push(r);
        roomsByHouseholdId.set(key, list);
      }
    }
    const batchStopsByHouseholdId = new Map<string, any[]>();
    for (const b of batchesRaw as any[]) {
      for (const stop of b.memberStops || []) {
        if (stop?.householdId) {
          const key = String(stop.householdId);
          const list = batchStopsByHouseholdId.get(key) || [];
          list.push(b);
          batchStopsByHouseholdId.set(key, list);
        }
      }
    }

    // Strictly sanitize private R2 storage keys before returning households to Host Lounge
    const sanitizedHouseholds = (households as any[]).map((h) => {
      const hhKey = String(h._id);
      const assignedRooms = roomsByHouseholdId.get(hhKey) || [];
      const linkedBatches = batchStopsByHouseholdId.get(hhKey) || [];
      const allLegs = (Array.isArray(h.members) ? h.members : []).flatMap((m: any) =>
        (Array.isArray(m.travelLegs) ? m.travelLegs : []).map((leg: any) => {
          const { ticketStorageKey, ...safeLeg } = leg || {};
          return {
            ...safeLeg,
            memberId: String(m._id),
            memberName: m.fullName,
            hasTicket: Boolean(ticketStorageKey),
          };
        })
      );
      const hasArrivalLeg = allLegs.some((l: any) => l.direction === 'arrival' || l.arrivalTime);
      const hasDroppedBatch = linkedBatches.some(
        (b: any) => normalizeTravelBatchStatus(b.status) === 'dropped'
      );
      const hasPickedUpBatch = linkedBatches.some((b: any) =>
        isPickupBatchActiveOrComplete(b.status)
      );
      const hasDriverBatch = linkedBatches.some(
        (b: any) => Boolean(b.driverName || b.driverPhoneE164)
      );
      const arrivalState: 'details_pending' | 'awaiting_driver' | 'driver_assigned' | 'picked_up' | 'dropped' =
        hasDroppedBatch
          ? 'dropped'
          : hasPickedUpBatch
          ? 'picked_up'
          : hasDriverBatch
          ? 'driver_assigned'
          : hasArrivalLeg
          ? 'awaiting_driver'
          : 'details_pending';
      const isMaskedPending = hidePendingNames && normalizeRsvpStatus(h.rsvpStatus) === 'pending';

      const invitedCeremonyIds = Array.from(
        new Set(
          (Array.isArray(h.members) ? h.members : []).flatMap((m: any) =>
            (Array.isArray(m.invitedCeremonyIds) ? m.invitedCeremonyIds : []).map(String)
          )
        )
      );
      const ceremonyRsvps = (Array.isArray(h.members) ? h.members : []).flatMap((m: any) =>
        (Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : []).map((cr: any) => ({
          memberId: String(m._id),
          ceremonyId: String(cr.ceremonyId),
          status: cr.status,
        }))
      );

      return {
        ...h,
        functionGroupId: readHouseholdFunctionGroupId(h) || undefined,
        householdName: isMaskedPending ? 'Invited Family' : h.householdName,
        primaryPhoneE164: isMaskedPending ? '' : h.primaryPhoneE164,
        invitedCeremonyIds,
        ceremonyRsvps,
        travelLegs: allLegs,
        assignedRooms,
        arrivalState,
        keyHandedOver: assignedRooms.some((r: any) => Boolean(r.keyHandedOver)),
        keyHandedOverAt: assignedRooms.find((r: any) => r.keyHandedOverAt)?.keyHandedOverAt || null,
        hamperStatus: resolveEffectiveHouseholdHamperStatus(h, assignedRooms),
        hamperTier:
          assignedRooms.find((r: any) => r.hamperTier)?.hamperTier || h.hamperTier || '',
        hamperNotes:
          assignedRooms.find((r: any) => r.hamperNotes)?.hamperNotes || h.hamperNotes || '',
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
            fullName: isMaskedPending ? 'Invited Guest' : restMember.fullName,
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
      };
    });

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
    const games: any[] = [];
    const leaderboard: any[] = [];
    const guestCamPhotos: any[] = [];
    const blessingsFeed: any[] = [];
    const totalMediaCount = 0;
    const totalBlessingsCount = 0;
    const pendingMediaCount = 0;
    const maybeCount = households.filter((h: any) => h.rsvpStatus === 'maybe').length;
    const automationSummary = automationSummaryRaw;
    const effectiveHostPerms = resolveEffectiveHostPermissions(wedding);
    const filteredHostSupportDirectory = (
      Array.isArray(wedding.hostSupportDirectory) ? wedding.hostSupportDirectory : []
    ).filter((entry: any) => Boolean(String(entry?.phoneE164 || '').trim()));
    const issuesSummary = {
      openCount: (guestIssuesRaw as any[]).filter((i) => i.status === 'open').length,
      inProgressCount: (guestIssuesRaw as any[]).filter((i) => i.status === 'in_progress').length,
      urgentOpenCount: (guestIssuesRaw as any[]).filter(
        (i) => i.status !== 'resolved' && i.priority === 'urgent'
      ).length,
      resolvedCount: (guestIssuesRaw as any[]).filter((i) => i.status === 'resolved').length,
      items:
        effectiveHostPerms.showSupportGuestIssues === false
          ? []
          : (guestIssuesRaw as any[]).slice(0, 60),
    };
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
      drinkBreakdown: catering.beverageTotals || {},
      allergyCount: Array.isArray(catering.allergySummary) ? catering.allergySummary.length : 0,
      allergySummary: catering.allergySummary || [],
      wheelchairCount: households.filter((h: any) => Boolean(h.wheelchairNeeded)).length,
      cribCount: households.filter((h: any) => Boolean(h.cribNeeded)).length,
    };

    const elderArrivals = households.filter((h) => Boolean(h.elderlyFlag));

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
        hostSideIsolation: Boolean(wedding.hostSideIsolation || wedding.hostSideIsolationEnabled),
        hostPortalEnabled: wedding.hostPortalEnabled !== false,
        hostPortalPublishedAt: wedding.hostPortalPublishedAt || null,
        hidePendingGuestNames: Boolean(wedding.hidePendingGuestNames),
        hostSupportDirectory: filteredHostSupportDirectory,
        lifecycleStatus: wedding.lifecycleStatus || 'active',
        momentsEnabled: false,
        tableQrEnabled: false,
        tableQrToken: null,
        hostIntake: wedding.hostIntake || { status: 'not_started' },
        viewerHostSide,
        baseThemeTokens: wedding.baseThemeTokens,
        customCrestUrl: wedding.customCrestUrl || '',
        customCoverBannerUrl: wedding.customCoverBannerUrl || '',
        customPaletteOverrides: wedding.customPaletteOverrides || null,
        tonePackKey: wedding.tonePackKey,
        toneCopy: wedding.toneCopy,
        functionGroups: readWeddingFunctionGroups(wedding),
        weddingGuideItems: wedding.weddingGuideItems || [],
        hospitalityDirectory: wedding.hospitalityDirectory || null,
        helpdeskContacts: (wedding.helpdeskContacts || []).filter((c: any) => c?.enabled !== false),
        maskSensitiveIds: wedding.maskSensitiveIds !== false,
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
      elderArrivals: sanitizedHouseholds.filter((h) => Boolean(h.elderlyFlag)),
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
      issuesSummary,
      momentsEnabled: false,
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

router.get('/weddings/:weddingId/issues', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const perms = resolveEffectiveHostPermissions(wedding);
    if (req.weddingUser?.role === 'host' && perms.showSupportGuestIssues === false) {
      return res.status(403).json({
        error: 'Guest issue visibility is disabled for Host accounts.',
        code: 'HOST_PERMISSION_DISABLED',
      });
    }
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const query: Record<string, any> = isolateSide
      ? { weddingId: wedding._id, side: { $in: [viewerHostSide, 'both'] } }
      : { weddingId: wedding._id };
    const issues = await getWeddingGuestIssueModel()
      .find(query)
      .sort({ priority: -1, createdAt: -1 })
      .limit(200)
      .lean();
    return res.json({ issues });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message, ...(err.code ? { code: err.code } : {}) });
  }
});

router.post('/weddings/:weddingId/issues', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req, {
      requiredHostPermission: 'allowHostLogIssue',
    });
    const { viewerHostSide, isolateSide } = getHostSideIsolationContext(req, wedding);
    const title = String(req.body?.title || '').trim().slice(0, 180);
    if (!title) {
      return res.status(400).json({ error: 'Issue title is required.' });
    }
    const allowedCategories = new Set([
      'room_housekeeping',
      'airport_delay',
      'dietary_meal',
      'elder_medical',
      'rsvp_pass',
      'other',
    ]);
    const category = allowedCategories.has(String(req.body?.category || ''))
      ? String(req.body.category)
      : 'other';
    const priority = req.body?.priority === 'urgent' ? 'urgent' : 'normal';
    const pinnedSide: 'bride' | 'groom' | 'both' =
      isolateSide && (viewerHostSide === 'bride' || viewerHostSide === 'groom')
        ? viewerHostSide
        : ['bride', 'groom', 'both'].includes(String(req.body?.side || ''))
        ? (req.body.side as 'bride' | 'groom' | 'both')
        : 'both';
    const issue = await getWeddingGuestIssueModel().create({
      agencyId: wedding.agencyId,
      weddingId: wedding._id,
      householdId:
        req.body?.householdId && Types.ObjectId.isValid(String(req.body.householdId))
          ? new Types.ObjectId(String(req.body.householdId))
          : null,
      roomId:
        req.body?.roomId && Types.ObjectId.isValid(String(req.body.roomId))
          ? new Types.ObjectId(String(req.body.roomId))
          : null,
      pickupBatchId:
        req.body?.pickupBatchId && Types.ObjectId.isValid(String(req.body.pickupBatchId))
          ? new Types.ObjectId(String(req.body.pickupBatchId))
          : null,
      category,
      priority,
      title,
      notes: req.body?.notes ? String(req.body.notes).trim().slice(0, 1000) : undefined,
      status: 'open',
      loggedByRole: 'host',
      loggedByName: req.weddingUser?.name || 'Family Host',
      side: pinnedSide,
    });
    const familyDoc = issue.householdId
      ? await getHouseholdModel().findById(issue.householdId).select('householdName').lean()
      : null;
    const familyName = familyDoc?.householdName ? String(familyDoc.householdName) : undefined;
    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'issue.created',
      audience: 'all',
      side: pinnedSide,
      data: {
        issueId: String(issue._id),
        weddingId: String(wedding._id),
        title: issue.title,
        status: issue.status,
        priority: issue.priority,
        category: issue.category,
        ...(familyName ? { familyName } : {}),
        createdAt: issue.createdAt || new Date(),
      },
      activity: {
        actorRole: 'host',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser?.name || 'Family Host',
        summary: `Host logged ${priority === 'urgent' ? 'urgent concern' : 'concern'}${familyName ? ` (${familyName})` : ''}: ${title}`,
        entityType: 'issue',
        entityId: String(issue._id),
        hostVisible: true,
      },
    }).catch(() => {});
    return res.status(201).json({ issue });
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

    const isolateSideForCreate = Boolean(
      (wedding.hostSideIsolation || (wedding as any).hostSideIsolationEnabled) &&
        req.weddingUser!.role === 'host' &&
        (req.weddingUser!.hostSide === 'bride' || req.weddingUser!.hostSide === 'groom')
    );
    const side = isolateSideForCreate
      ? req.weddingUser!.hostSide
      : ['bride', 'groom', 'both'].includes(req.body?.side)
      ? req.body.side
      : 'bride';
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
      suggestedFunctionGroupId: req.body?.suggestedFunctionGroupId
        ? String(req.body.suggestedFunctionGroupId).trim()
        : req.body?.suggestedTierId
        ? String(req.body.suggestedTierId).trim()
        : undefined,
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

router.get('/weddings/:weddingId/events/stream', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const isolateSide = Boolean(
      (wedding.hostSideIsolation || (wedding as any).hostSideIsolationEnabled) &&
        req.weddingUser!.role === 'host' &&
        (req.weddingUser!.hostSide === 'bride' || req.weddingUser!.hostSide === 'groom')
    );
    const viewerHostSide = req.weddingUser!.hostSide || 'both';
    const channelKey = `wed:${String(wedding._id)}:host`;
    const writeSseFrame = (payload: any) => {
      if (!doesHostSideAllowEvent(payload, viewerHostSide, isolateSide)) return;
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
    const cleanSplitStr = (v: unknown, max = 100) => {
      const s = v !== undefined && v !== null ? String(v).trim().slice(0, max) : '';
      return s || undefined;
    };
    const brideFather = cleanSplitStr(req.body?.brideFather);
    const brideMother = cleanSplitStr(req.body?.brideMother);
    const groomFather = cleanSplitStr(req.body?.groomFather);
    const groomMother = cleanSplitStr(req.body?.groomMother);
    const derivedBride =
      brideMother && brideFather
        ? `${brideMother} & ${brideFather}`
        : brideMother || brideFather || cleanSplitStr(req.body?.brideParents, 140);
    const derivedGroom =
      groomMother && groomFather
        ? `${groomMother} & ${groomFather}`
        : groomMother || groomFather || cleanSplitStr(req.body?.groomParents, 140);

    wedding.hostIntake = {
      status: 'submitted',
      submittedAt: new Date(),
      submittedByName: req.weddingUser?.name || 'Family Host',
      brideFather,
      brideMother,
      groomFather,
      groomMother,
      brideParents: derivedBride,
      groomParents: derivedGroom,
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
