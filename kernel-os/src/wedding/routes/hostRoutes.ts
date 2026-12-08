import { Router, Request, Response } from 'express';
import { canUserAccessWedding, requireWeddingHostOrPlanner } from '../middleware/weddingAuth';
import getWeddingModelDef, { WeddingVenueSetting } from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel from '../models/Household';
import { resolveEffectiveRsvpConfigForWedding } from '../data/rsvpSuggestionRegistry';
import getRoomModel from '../models/Room';
import getTravelBatchModel from '../models/TravelBatch';
import getActivityLogModel from '../models/ActivityLog';
import getThemePresetModel from '../models/ThemePreset';
import getCommunityTonePackModel from '../models/CommunityTonePack';
import {
  assertWeddingVisibleForRole,
  ensureSystemPresetsSeeded,
  getAgencyDemoVisibility,
} from '../services/demoWeddingSeeder';
import { computeWeddingCateringSummary } from '../services/householdImportExportService';
import { applyPlannerCeremonyOverride, approveHostESignProof } from '../services/ceremonyStateService';
import { getWeddingReminderSummary } from '../services/messagingOrchestrator';
import { CONTINGENCY_SUGGESTION_PRESETS } from '../data/rsvpSuggestionRegistry';
import { createCrewPass } from '../services/pickupClusterService';
import { issuePresignedUploadUrl } from '../services/mediaAndArchiveService';
import { emitWeddingDomainEvent, subscribeWeddingSse } from '../adapters/events/WeddingEventBus';

const router = Router();

router.use(requireWeddingHostOrPlanner);

router.get('/weddings', async (req: Request, res: Response) => {
  const user = req.weddingUser!;
  const demoVis = await getAgencyDemoVisibility(user.agencyId);
  const query: any = { agencyId: user.agencyId };
  if (user.role === 'host') {
    query._id = { $in: user.allowedWeddingIds };
  }
  if (!demoVis.demoVisible) {
    query.isDemo = false; // Auto-hide Demo Wedding whenever real wedding is active/live
  }
  const weddings = await getWeddingModelDef()
    .find(query)
    .select('title coupleNames subdomainSlug startDate endDate venueCity status isDemo eSignApproval customInviteMedia idRetentionDays galleryRetentionDays retentionState')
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
    return res.status(err.status || 400).json({ error: err.message });
  }
});

async function loadHostScopedWedding(req: Request) {
  const user = req.weddingUser!;
  const wedding = await getWeddingModelDef().findById(req.params.weddingId);
  if (!wedding || !canUserAccessWedding(user, String(wedding.agencyId), String(wedding._id))) {
    const err: any = new Error('Forbidden or wedding not found.');
    err.status = 403;
    throw err;
  }
  await assertWeddingVisibleForRole(wedding, 'host');
  return wedding;
}

/**
 * Calm, read-mostly Host Dashboard projection (internal planner crew/triage notes stripped).
 */
router.get('/weddings/:weddingId/dashboard', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    await ensureSystemPresetsSeeded();
    const [catering, ceremonies, households, rooms, batches, liveFeed, themes, tonePacks, automationSummary] = await Promise.all([
      computeWeddingCateringSummary(String(wedding._id)),
      getCeremonyModel()
        .find({ weddingId: wedding._id })
        .select('title phaseKey sortOrder startTime endTime delayMinutes state isPrivate isSolemnRitual venueName venueMapUrl backupVenueName backupVenueMapUrl usingBackupVenue contingencies activeContingencyId activeNoticeReason activeChangeNote dressCode')
        .sort({ sortOrder: 1 })
        .lean(),
      getHouseholdModel()
        .find({ weddingId: wedding._id })
        .select(
          'householdName salutation side vipTier inviteTierId inviteScope invitedSeatCap maxMembersCap rsvpStatus declineBlessingNote elderlyFlag roomIds familyInviteCode members.fullName members.ageGroup members.joinSource members.dietaryTags members.ceremonyRsvps members.travelLegs.pickupStatus'
        )
        .lean(),
      getRoomModel()
        .find({ weddingId: wedding._id })
        .select('hotelName wing floor roomNumber roomType capacity visibility assignedHouseholdId hamperPlaced hostPreferenceNote')
        .lean(),
      getTravelBatchModel()
        .find({ weddingId: wedding._id })
        .select('batchLabel vehicleLabel driverName status windowStart memberStops.memberName memberStops.householdName')
        .sort({ windowStart: 1 })
        .lean(),
      getActivityLogModel()
        .find({ weddingId: wedding._id, hostVisible: true })
        .sort({ createdAt: -1 })
        .limit(40)
        .lean(),
      getThemePresetModel().find({ isActive: { $ne: false } }).sort({ isSystem: -1, createdAt: 1 }).lean(),
      getCommunityTonePackModel()
        .find({ $or: [{ scope: 'system' }, { agencyId: wedding.agencyId }] })
        .lean(),
      getWeddingReminderSummary(String(wedding._id)),
    ]);

    const blessingsFeed = households
      .filter((h) => h.rsvpStatus === 'declined' && h.declineBlessingNote)
      .map((h) => ({
        householdId: String(h._id),
        householdName: h.householdName,
        blessingNote: h.declineBlessingNote,
      }));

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

    return res.json({
      wedding: {
        _id: wedding._id,
        title: wedding.title,
        coupleNames: wedding.coupleNames,
        subdomainSlug: wedding.subdomainSlug,
        startDate: wedding.startDate,
        endDate: wedding.endDate,
        venueCity: wedding.venueCity,
        venueSetting: wedding.venueSetting || 'city_banquet',
        sacredCrest: wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '',
        themePresetKey: wedding.themePresetKey,
        baseThemeTokens: wedding.baseThemeTokens,
        customCrestUrl: wedding.customCrestUrl || '',
        customCoverBannerUrl: wedding.customCoverBannerUrl || '',
        customPaletteOverrides: wedding.customPaletteOverrides || null,
        tonePackKey: wedding.tonePackKey,
        toneCopy: wedding.toneCopy,
        inviteTiers: wedding.inviteTiers || [],
        rsvpConfig: resolveEffectiveRsvpConfigForWedding(wedding),
        hostDesignRequest: wedding.hostDesignRequest || null,
        status: wedding.status,
        isDemo: wedding.isDemo,
        eSignApproval: wedding.eSignApproval,
        customInviteMedia: wedding.customInviteMedia,
        idRetentionDays: wedding.idRetentionDays,
        galleryRetentionDays: wedding.galleryRetentionDays,
      },
      ceremonies,
      catering,
      households,
      vvipAndElderArrivals,
      familyCodeJoins,
      blessingsFeed,
      roomsOverview: rooms,
      pickupTracker: batches,
      liveFeed,
      automationSummary,
      presets: { themes, tonePacks, contingencyPresets: CONTINGENCY_SUGGESTION_PRESETS },
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Host Theme & Design Request (`POST /api/wedding/host/weddings/:weddingId/design-request`):
 * Saves Host's preferred theme, sacred crest, or destination venue setting as a pending request
 * for the Planner to review & publish live without silently breaking live guest pages.
 */
router.post('/weddings/:weddingId/design-request', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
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
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Host draft invite upload: strictly saves as `host_draft` until Planner publishes.
 */
router.post('/weddings/:weddingId/invite-draft/upload-url', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const signed = await issuePresignedUploadUrl({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      category: 'custom_invite',
      fileName: req.body.fileName || 'host-invite-draft.pdf',
      mimeType: req.body.mimeType || 'application/pdf',
    });
    return res.json(signed);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/invite-draft', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    wedding.customInviteMedia = {
      url: req.body.url,
      storageKey: req.body.storageKey,
      mediaType: req.body.mediaType || 'pdf',
      status: 'host_draft', // Guardrail: Host upload NEVER auto-publishes live!
      uploadedByRole: 'host',
      updatedAt: new Date(),
    };
    await wedding.save();
    return res.json({ customInviteMedia: wedding.customInviteMedia });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/approve-proof', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const out = await approveHostESignProof({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      hostUserId: req.weddingUser!.userId,
      hostName: req.weddingUser!.name,
    });
    return res.json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/rooms/:roomId/note', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const room = await getRoomModel().findOneAndUpdate(
      { _id: req.params.roomId, weddingId: wedding._id },
      { $set: { hostPreferenceNote: String(req.body.note || '').slice(0, 240) } },
      { new: true }
    );
    if (!room) return res.status(404).json({ error: 'Room not found.' });
    return res.json({ room });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/family-helpers', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const out = await createCrewPass({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      role: 'family_helper',
      label: String(req.body.label || 'Family Helper Link'),
      pin: req.body.pin,
      pinRequired: req.body.pinRequired,
      assignedBatchIds: req.body.assignedBatchIds,
      createdByRole: 'host',
      createdByUserId: req.weddingUser!.userId,
    });
    return res.status(201).json(out);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.post('/weddings/:weddingId/ceremonies/override', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    const result = await applyPlannerCeremonyOverride({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      ceremonyId: req.body.ceremonyId,
      action: req.body.action,
      delayMinutes: req.body.delayMinutes,
      cascade: Boolean(req.body.cascade),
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
    return res.status(err.status || 400).json({ error: err.message });
  }
});

router.get('/weddings/:weddingId/events/stream', async (req: Request, res: Response) => {
  try {
    const wedding = await loadHostScopedWedding(req);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: connected\ndata: ${JSON.stringify({ role: 'host', weddingId: String(wedding._id) })}\n\n`);

    const unsub = subscribeWeddingSse(`wed:${String(wedding._id)}:host`, (payload) => {
      res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    });
    const hb = setInterval(() => res.write(`: heartbeat ${Date.now()}\n\n`), 25000);
    req.on('close', () => {
      clearInterval(hb);
      unsub();
    });
  } catch (err: any) {
    return res.status(err.status || 403).json({ error: err.message });
  }
});

export default router;
