import { Router, Request, Response } from 'express';
import { Types } from 'mongoose';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getHouseholdModel, { generateFamilyInviteCode, generateMomentsViewerCode } from '../models/Household';
import getGuestGroupModel from '../models/GuestGroup';
import getMessageJobModel from '../models/MessageJob';
import getInboundReplyModel from '../models/InboundReply';
import getWeddingTemplateModel from '../models/WeddingTemplate';
import { assertWeddingVisibleForRole } from '../services/demoWeddingSeeder';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { generateUrlToken } from '../utils/cryptoUtils';
import { normalizeToE164 } from '../utils/phoneUtils';
import {
  buildGuestPortalUrl,
  dispatchDueWeddingMessageJobs,
  resolveGroupHouseholds,
  resolveHouseholdWhatsAppRecipients,
} from '../services/messagingOrchestrator';
import {
  computeWeddingCateringSummary,
  recomputeHouseholdRsvpStatusFromMembers,
  resolveCountryIso2,
  syncHouseholdRecipientsToContacts,
} from '../services/householdImportExportService';
import { cacheDel } from '../../core/resilience/redisClient';

const liveControlRouter = Router({ mergeParams: true });

async function loadScopedWeddingAndCeremonies(req: Request) {
  const wedding = await getWeddingModelDef().findOne({
    _id: req.params.weddingId,
    agencyId: req.weddingUser!.agencyId,
  });
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }
  await assertWeddingVisibleForRole(wedding, 'planner');
  const ceremonies = await getCeremonyModel().find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();
  return { wedding, ceremonies };
}

function formatVenueLocalTime(dateVal: Date | string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      timeZone: timeZone || 'Asia/Kolkata',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(dateVal));
  } catch {
    return new Date(dateVal).toLocaleString('en-IN');
  }
}

function formatWeddingCoupleNames(wedding: any): string {
  const cn = wedding?.coupleNames;
  if (typeof cn === 'string' && cn.trim()) return cn.trim();
  if (cn && typeof cn === 'object') {
    const joined = [cn.partner1, cn.partner2]
      .map((s: any) => String(s || '').trim())
      .filter(Boolean)
      .join(' & ');
    if (joined) return joined;
  }
  return String(wedding?.title || 'the couple').trim() || 'the couple';
}

function renderTemplateIntroForHousehold(templateBody: string, wedding: any, hh: any): string {
  const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
  const coupleNamesLabel = formatWeddingCoupleNames(wedding);
  return String(templateBody || '')
    .replace(/\{\{salutation\}\}/gi, hh.salutation || 'Dear')
    .replace(/\{\{household_name\}\}/gi, hh.householdName || 'Guest Family')
    .replace(/\{\{guest_name\}\}/gi, hh.members?.[0]?.fullName || hh.householdName || 'Guest')
    .replace(/\{\{wedding_title\}\}/gi, wedding.title || 'Wedding Celebration')
    .replace(/\{\{couple_names\}\}/gi, coupleNamesLabel)
    .replace(/\{\{portal_link\}\}/gi, portalLink)
    .trim();
}

async function resolveChainedAudienceHouseholds(params: {
  agencyId: string;
  weddingId: string;
  ceremonyIds: string[];
  groupIds?: string[];
  customTags?: string[];
  householdIds?: string[];
  excludeHouseholdIds?: string[];
  includeDeclined?: boolean;
}) {
  const Household = getHouseholdModel();
  const excludedSet = new Set((params.excludeHouseholdIds || []).map((id) => String(id)));

  const hasGroupIds = Array.isArray(params.groupIds) && params.groupIds.length > 0;
  const hasCustomTags = Array.isArray(params.customTags) && params.customTags.length > 0;
  const hasExplicitHh = Array.isArray(params.householdIds) && params.householdIds.length > 0;

  let candidateMap = new Map<string, any>();

  if (!hasGroupIds && !hasCustomTags && !hasExplicitHh) {
    const allHh = await Household.find({ weddingId: params.weddingId }).lean();
    for (const hh of allHh) candidateMap.set(String(hh._id), hh);
  } else {
    if (hasGroupIds) {
      for (const gid of params.groupIds!) {
        if (!Types.ObjectId.isValid(String(gid))) continue;
        const groupHh = await resolveGroupHouseholds({
          weddingId: params.weddingId,
          groupId: String(gid),
        });
        for (const hh of groupHh) candidateMap.set(String(hh._id), hh);
      }
    }
    if (hasCustomTags) {
      const cleanTags = params.customTags!.map((t) => String(t).trim()).filter(Boolean);
      if (cleanTags.length > 0) {
        const taggedHh = await Household.find({
          weddingId: params.weddingId,
          customTags: { $in: cleanTags },
        }).lean();
        for (const hh of taggedHh) candidateMap.set(String(hh._id), hh);
      }
    }
    if (hasExplicitHh) {
      const validIds = params.householdIds!
        .filter((id) => Types.ObjectId.isValid(String(id)))
        .map((id) => new Types.ObjectId(String(id)));
      if (validIds.length > 0) {
        const explicitHh = await Household.find({
          weddingId: params.weddingId,
          _id: { $in: validIds },
        }).lean();
        for (const hh of explicitHh) candidateMap.set(String(hh._id), hh);
      }
    }
  }

  return Array.from(candidateMap.values()).filter((hh) => {
    if (excludedSet.has(String(hh._id))) return false;
    if (!params.includeDeclined && hh.rsvpStatus === 'declined' && !hasExplicitHh) return false;
    return true;
  });
}

/**
 * Chained Multi-Event Consolidated Send (`POST /weddings/:weddingId/live/chained-send`).
 * Guarantees 1 single consolidated WhatsApp message per unique phone across 1–N selected ceremonies.
 */
liveControlRouter.post('/chained-send', async (req: Request, res: Response) => {
  try {
    const { wedding, ceremonies } = await loadScopedWeddingAndCeremonies(req);
    const rawCeremonyIds: string[] = Array.isArray(req.body?.ceremonyIds)
      ? req.body.ceremonyIds.map((id: any) => String(id).trim()).filter(Boolean)
      : [];

    const ceremonyMap = new Map(ceremonies.map((c: any) => [String(c._id), c]));
    const selectedCeremonies = rawCeremonyIds
      .map((cid) => ceremonyMap.get(cid))
      .filter(Boolean)
      .sort((a: any, b: any) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

    if (selectedCeremonies.length === 0) {
      return res.status(400).json({ error: 'Select at least one ceremony for Chained Send.' });
    }

    const dryRun = Boolean(req.body?.dryRun);
    const templateId = req.body?.templateId ? String(req.body.templateId).trim() : '';
    let customMessage = typeof req.body?.customMessage === 'string' ? req.body.customMessage.trim() : '';
    let resolvedTemplateName = 'tharo_wedding_live_update_v1';

    if (templateId && Types.ObjectId.isValid(templateId)) {
      const tpl = await getWeddingTemplateModel()
        .findOne({ _id: templateId, agencyId: wedding.agencyId })
        .lean();
      if (tpl) {
        resolvedTemplateName = tpl.name || resolvedTemplateName;
        if (!customMessage) customMessage = tpl.body || '';
      }
    }

    const candidateHouseholds = await resolveChainedAudienceHouseholds({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      ceremonyIds: selectedCeremonies.map((c: any) => String(c._id)),
      groupIds: Array.isArray(req.body?.groupIds) ? req.body.groupIds : undefined,
      customTags: Array.isArray(req.body?.customTags) ? req.body.customTags : undefined,
      householdIds: Array.isArray(req.body?.householdIds) ? req.body.householdIds : undefined,
      excludeHouseholdIds: Array.isArray(req.body?.excludeHouseholdIds) ? req.body.excludeHouseholdIds : undefined,
    });

    const tz = wedding.venueTimezone || 'Asia/Kolkata';
    const InboundReply = getInboundReplyModel();
    const last24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recentReplies = await InboundReply.find({
      weddingId: wedding._id,
      receivedAt: { $gte: last24h },
    })
      .select('fromPhoneE164')
      .lean();
    const recentPhoneSet = new Set(recentReplies.map((r: any) => String(r.fromPhoneE164)));

    const defaultCountry = resolveCountryIso2(wedding.venueCountry);
    const matchedHouseholdIds = new Set<string>();
    const targetsByPhone = new Map<
      string,
      {
        phoneE164: string;
        householdId: any;
        householdName: string;
        memberId?: any;
        firstEligibleCeremonyId: any;
        recipientName: string;
        portalLink: string;
        isWithin24hWindow: boolean;
        ceremonyCount: number;
        renderedMessage: string;
      }
    >();

    for (const hh of candidateHouseholds) {
      if (hh.whatsappOptOut) continue;
      const invitedSet = new Set<string>();
      for (const m of hh.members || []) {
        for (const cid of m.invitedCeremonyIds || []) invitedSet.add(String(cid));
      }
      const hasExplicitInvites = invitedSet.size > 0;
      const visibleSelected = selectedCeremonies.filter((c: any) => {
        if (c.isPrivate) return invitedSet.has(String(c._id));
        return hasExplicitInvites ? invitedSet.has(String(c._id)) : true;
      });
      if (visibleSelected.length === 0) continue;

      const recipients = resolveHouseholdWhatsAppRecipients(hh, { maxRecipients: 8, defaultCountry });
      if (recipients.length === 0) continue;

      matchedHouseholdIds.add(String(hh._id));
      const portalLink = buildGuestPortalUrl(wedding, hh.accessToken);
      const introLine = customMessage
        ? renderTemplateIntroForHousehold(customMessage, wedding, hh)
        : `Namaste ${hh.salutation || 'Dear'} ${hh.householdName}, here is your live update for ${wedding.title}:`;

      const eventLines = visibleSelected.map((c: any) => {
        const effTime = new Date(new Date(c.startTime).getTime() + (c.delayMinutes || 0) * 60000);
        const timeStr = formatVenueLocalTime(effTime, tz);
        const venue = c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
        const delayTag = c.delayMinutes > 0 ? ` (+${c.delayMinutes}m update)` : '';
        return `• ${c.title}: ${timeStr}${delayTag} at ${venue}`;
      });
      const renderedMessage = [
        introLine,
        ...eventLines,
        introLine.includes(portalLink) ? '' : `Live Pass: ${portalLink}`,
      ]
        .filter(Boolean)
        .join('\n');

      for (const rec of recipients) {
        if (targetsByPhone.has(rec.phoneE164)) continue;
        targetsByPhone.set(rec.phoneE164, {
          phoneE164: rec.phoneE164,
          householdId: hh._id,
          householdName: hh.householdName,
          memberId: rec.memberId,
          firstEligibleCeremonyId: visibleSelected[0]._id,
          recipientName: rec.isPrimary ? hh.householdName : `${rec.recipientName} (${hh.householdName})`,
          portalLink,
          isWithin24hWindow: recentPhoneSet.has(rec.phoneE164),
          ceremonyCount: visibleSelected.length,
          renderedMessage,
        });
      }
    }

    const targets = Array.from(targetsByPhone.values());
    const ceremonyTitles = selectedCeremonies.map((c: any) => c.title);

    if (dryRun) {
      return res.json({
        dryRun: true,
        householdCount: matchedHouseholdIds.size,
        billablePhoneCount: targets.length,
        consolidatedMessageCount: targets.length,
        ceremonyIds: selectedCeremonies.map((c: any) => String(c._id)),
        ceremonyTitles,
        sampleMessage: targets[0]?.renderedMessage || '',
        recipients: targets.slice(0, 50).map((t) => ({
          phoneE164: t.phoneE164,
          recipientName: t.recipientName,
          householdId: String(t.householdId),
          householdName: t.householdName,
          ceremonyCount: t.ceremonyCount,
          isWithin24hWindow: t.isWithin24hWindow,
        })),
      });
    }

    const batchToken = `ch_${generateUrlToken(8)}`;
    const MessageJob = getMessageJobModel();
    const now = new Date();
    let queuedCount = 0;

    if (targets.length > 0) {
      const jobsToInsert = targets.map((t) => ({
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
        campaignId: batchToken,
        householdId: t.householdId,
        ...(t.memberId ? { memberId: t.memberId } : {}),
        ceremonyId: t.firstEligibleCeremonyId,
        recipientPhoneE164: t.phoneE164,
        recipientName: t.recipientName,
        idempotencyKey: `live_chained:${String(wedding._id)}:${batchToken}:${t.phoneE164}`,
        triggerType: 'manual_custom',
        autoStage: 'live_chained_update',
        templateCategory: t.isWithin24hWindow ? 'service_24h' : 'utility_template',
        templateName: t.isWithin24hWindow ? undefined : resolvedTemplateName,
        resolvedBody: t.renderedMessage,
        templateVariables: [wedding.title, ceremonyTitles.join(', '), t.portalLink],
        portalLink: t.portalLink,
        scheduledFor: now,
        priority: 1,
        status: 'queued',
        isDemoSimulated: Boolean(wedding.isDemo),
      }));

      try {
        const inserted = await MessageJob.insertMany(jobsToInsert, { ordered: false });
        queuedCount = inserted.length;
      } catch (err: any) {
        if (err?.code === 11000 || Array.isArray(err?.writeErrors)) {
          const writeErrors = Array.isArray(err?.writeErrors) ? err.writeErrors : [];
          const nonDup = writeErrors.find((we: any) => we?.code !== 11000);
          if (nonDup) throw err;
          queuedCount = Number(err?.result?.insertedCount ?? Math.max(0, jobsToInsert.length - writeErrors.length));
        } else {
          throw err;
        }
      }
    }

    if (queuedCount > 0) {
      await dispatchDueWeddingMessageJobs(200, String(wedding._id)).catch(() => null);
    }

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'live.chained_send',
      audience: 'planner',
      data: {
        batchToken,
        ceremonyIds: selectedCeremonies.map((c: any) => String(c._id)),
        householdCount: matchedHouseholdIds.size,
        billablePhoneCount: targets.length,
        queuedCount,
      },
    }).catch(() => null);

    return res.json({
      ok: true,
      batchToken,
      queuedCount,
      householdCount: matchedHouseholdIds.size,
      billablePhoneCount: targets.length,
      consolidatedMessageCount: targets.length,
      ceremonyTitles,
      sampleMessage: targets[0]?.renderedMessage || '',
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

async function handleLiveResponseOverview(req: Request, res: Response) {
  try {
    const { wedding, ceremonies } = await loadScopedWeddingAndCeremonies(req);
    const parseCsv = (val: unknown) =>
      String(val || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

    const ceremonyIds = parseCsv(req.query.ceremonyIds);
    const groupIds = parseCsv(req.query.groupIds);
    const customTags = parseCsv(req.query.customTags);

    const selectedCeremonies =
      ceremonyIds.length > 0
        ? ceremonies.filter((c: any) => ceremonyIds.includes(String(c._id)))
        : ceremonies;
    const selectedSet = new Set(selectedCeremonies.map((c: any) => String(c._id)));

    const households = await resolveChainedAudienceHouseholds({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      ceremonyIds: selectedCeremonies.map((c: any) => String(c._id)),
      groupIds: groupIds.length > 0 ? groupIds : undefined,
      customTags: customTags.length > 0 ? customTags : undefined,
      includeDeclined: true,
    });

    const hhIds = households.map((h: any) => h._id);
    const sentJobs = await getMessageJobModel()
      .find({
        weddingId: wedding._id,
        householdId: { $in: hhIds },
        status: { $in: ['sent', 'simulated'] },
      })
      .select('householdId')
      .lean();
    const contactedHhSet = new Set(sentJobs.map((j: any) => String(j.householdId)));

    let confirmed = 0;
    let maybe = 0;
    let pending = 0;
    let noReply = 0;
    let declined = 0;
    let totalMembers = 0;
    let totalAttendingPax = 0;
    let totalMaybePax = 0;

    const byCeremonyMap = new Map<
      string,
      { ceremonyId: string; title: string; confirmed: number; maybe: number; pending: number; declined: number }
    >();
    for (const c of selectedCeremonies) {
      byCeremonyMap.set(String(c._id), {
        ceremonyId: String(c._id),
        title: c.title,
        confirmed: 0,
        maybe: 0,
        pending: 0,
        declined: 0,
      });
    }

    const defaultCountry = resolveCountryIso2(wedding.venueCountry);
    const hasCeremonyFilter = ceremonyIds.length > 0;
    const hhRows: Array<{
      _id: string;
      householdName: string;
      side: string;
      vipTier: string;
      customTags: string[];
      rsvpStatus: string;
      responseBucket: 'confirmed' | 'maybe' | 'declined' | 'no_reply' | 'pending';
      billablePhoneCount: number;
      memberCount: number;
      attendingCount: number;
      maybeCount: number;
      pendingCount: number;
    }> = [];

    for (const hh of households) {
      const members = Array.isArray(hh.members) ? hh.members : [];
      const hhInvitedSet = new Set<string>(
        members.flatMap((m: any) => (m.invitedCeremonyIds || []).map((id: any) => String(id)))
      );
      const hhHasExplicitInvites = hhInvitedSet.size > 0;

      let hhAtt = 0;
      let hhMaybe = 0;
      let hhPending = 0;
      let hhDeclined = 0;
      let hhRelevantMembers = 0;

      for (const m of members) {
        const relevant = (m.ceremonyRsvps || []).filter((r: any) =>
          selectedSet.size === 0 ? true : selectedSet.has(String(r.ceremonyId))
        );
        const memberInvitedSet = new Set<string>((m.invitedCeremonyIds || []).map((id: any) => String(id)));
        const memberInvitedSelected =
          !hasCeremonyFilter ||
          relevant.length > 0 ||
          selectedCeremonies.some((c: any) => {
            const cid = String(c._id);
            if (c.isPrivate) return memberInvitedSet.has(cid);
            return hhHasExplicitInvites ? memberInvitedSet.has(cid) : true;
          });

        if (hasCeremonyFilter && !memberInvitedSelected) {
          continue;
        }

        hhRelevantMembers += 1;
        totalMembers += 1;
        const statuses = relevant.map((r: any) => r.status);
        const expectedInvitedCount = hasCeremonyFilter
          ? selectedCeremonies.filter((c: any) => {
              const cid = String(c._id);
              if (c.isPrivate) return memberInvitedSet.has(cid);
              return hhHasExplicitInvites ? memberInvitedSet.has(cid) : true;
            }).length
          : 0;
        const hasMissingRsvpEntries = hasCeremonyFilter && expectedInvitedCount > relevant.length;

        if (statuses.includes('attending')) {
          hhAtt += 1;
          totalAttendingPax += 1;
        } else if (statuses.includes('maybe')) {
          hhMaybe += 1;
          totalMaybePax += 1;
        } else if (statuses.length > 0 && !hasMissingRsvpEntries && statuses.every((s: string) => s === 'declined')) {
          hhDeclined += 1;
        } else {
          hhPending += 1;
        }

        for (const r of relevant) {
          const entry = byCeremonyMap.get(String(r.ceremonyId));
          if (!entry) continue;
          if (r.status === 'attending') entry.confirmed += 1;
          else if (r.status === 'maybe') entry.maybe += 1;
          else if (r.status === 'declined') entry.declined += 1;
          else entry.pending += 1;
        }
      }

      if (hasCeremonyFilter && hhRelevantMembers === 0) {
        continue;
      }

      let bucket: 'confirmed' | 'maybe' | 'declined' | 'no_reply' | 'pending' = 'pending';
      const hasAnyMemberStatus = hhAtt + hhMaybe + hhDeclined + hhPending > 0;
      if (
        hhAtt > 0 ||
        (!hasCeremonyFilter && !hasAnyMemberStatus && (hh.rsvpStatus === 'confirmed' || hh.rsvpStatus === 'partial'))
      ) {
        confirmed += 1;
        bucket = 'confirmed';
      } else if (hhMaybe > 0 || (!hasCeremonyFilter && !hasAnyMemberStatus && hh.rsvpStatus === 'maybe')) {
        maybe += 1;
        bucket = 'maybe';
      } else if (hhRelevantMembers > 0 && hhDeclined === hhRelevantMembers) {
        declined += 1;
        bucket = 'declined';
      } else if (!hasCeremonyFilter && !hasAnyMemberStatus && hh.rsvpStatus === 'declined') {
        declined += 1;
        bucket = 'declined';
      } else if (contactedHhSet.has(String(hh._id))) {
        noReply += 1;
        bucket = 'no_reply';
      } else {
        pending += 1;
        bucket = 'pending';
      }

      const phones = resolveHouseholdWhatsAppRecipients(hh, { maxRecipients: 8, defaultCountry });
      hhRows.push({
        _id: String(hh._id),
        householdName: hh.householdName,
        side: hh.side,
        vipTier: hh.vipTier,
        customTags: hh.customTags || [],
        rsvpStatus: hh.rsvpStatus,
        responseBucket: bucket,
        billablePhoneCount: phones.length,
        memberCount: hasCeremonyFilter ? hhRelevantMembers : members.length,
        attendingCount: hhAtt,
        maybeCount: hhMaybe,
        pendingCount: hhPending,
      });
    }

    return res.json({
      totalHouseholds: hhRows.length,
      totalMembers,
      confirmed,
      maybe,
      pending,
      noReply,
      declined,
      totalAttendingPax,
      totalMaybePax,
      byCeremony: Array.from(byCeremonyMap.values()),
      households: hhRows,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
}

liveControlRouter.get('/response-overview', handleLiveResponseOverview);
liveControlRouter.get('/live-response-overview', handleLiveResponseOverview);

/**
 * Atomic Quick Walk-In / On-Spot +1 Entry (`POST /weddings/:weddingId/live/walk-in`).
 */
liveControlRouter.post('/walk-in', async (req: Request, res: Response) => {
  try {
    const { wedding, ceremonies } = await loadScopedWeddingAndCeremonies(req);
    const Household = getHouseholdModel();
    const mode = req.body?.mode === 'add_plus_one' ? 'add_plus_one' : 'new_walk_in';
    const fullName = String(req.body?.fullName || req.body?.householdName || '').trim();
    if (!fullName) {
      return res.status(400).json({ error: 'Guest name is required for Quick Walk-In.' });
    }

    const countryIso = resolveCountryIso2(wedding.venueCountry);
    const rawPhone = String(req.body?.phoneE164 || '').trim();
    let phoneE164 = '';
    if (rawPhone) {
      const normalized = normalizeToE164(rawPhone, countryIso);
      if (!normalized) {
        return res.status(400).json({ error: 'Invalid WhatsApp phone number.' });
      }
      phoneE164 = normalized;
    }

    const validCeremonySet = new Set(ceremonies.map((c: any) => String(c._id)));
    const reqCeremonyIds: Types.ObjectId[] = Array.isArray(req.body?.ceremonyIds)
      ? req.body.ceremonyIds
          .map((id: any) => String(id))
          .filter((id: string) => validCeremonySet.has(id))
          .map((id: string) => new Types.ObjectId(id))
      : [];
    const targetCeremonyIds =
      reqCeremonyIds.length > 0
        ? reqCeremonyIds
        : wedding.activeCeremonyId && validCeremonySet.has(String(wedding.activeCeremonyId))
        ? [new Types.ObjectId(String(wedding.activeCeremonyId))]
        : ceremonies.map((c: any) => c._id);

    const dietaryTags = Array.isArray(req.body?.dietaryTags)
      ? req.body.dietaryTags.map((d: any) => String(d).trim()).filter(Boolean)
      : ['Vegetarian'];
    const relationLabel = String(req.body?.relationLabel || 'Walk-In +1').trim().slice(0, 60);
    const parsedAge =
      req.body?.age !== undefined && req.body?.age !== '' && Number.isFinite(Number(req.body.age))
        ? Math.max(0, Math.min(120, Math.round(Number(req.body.age))))
        : undefined;
    const ageGroup: 'adult' | 'child' | 'elder' =
      ['adult', 'child', 'elder'].includes(String(req.body?.ageGroup || ''))
        ? req.body.ageGroup
        : parsedAge !== undefined && parsedAge <= 12
        ? 'child'
        : parsedAge !== undefined && parsedAge >= 60
        ? 'elder'
        : 'adult';

    let savedHh: any;

    if (mode === 'add_plus_one') {
      const householdId = String(req.body?.householdId || '').trim();
      if (!Types.ObjectId.isValid(householdId)) {
        return res.status(400).json({ error: 'Valid householdId is required to add on-spot +1.' });
      }
      const hh = await Household.findOne({ _id: householdId, weddingId: wedding._id });
      if (!hh) return res.status(404).json({ error: 'Household not found.' });
      if (hh.members.length >= 30) {
        return res.status(400).json({ error: 'Maximum 30 members per household reached.' });
      }

      const baseInvites =
        hh.members[0]?.invitedCeremonyIds?.length ? hh.members[0].invitedCeremonyIds : targetCeremonyIds;
      const targetSet = new Set(targetCeremonyIds.map((id) => String(id)));
      const mergedInvites = Array.from(
        new Map<string, Types.ObjectId>(
          [...baseInvites, ...targetCeremonyIds].map((id) => [String(id), id])
        ).values()
      );

      hh.members.push({
        _id: new Types.ObjectId(),
        fullName,
        salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
        relationLabel,
        age: parsedAge,
        ageGroup,
        ...(phoneE164 ? { phoneE164 } : {}),
        whatsappRecipient: Boolean(phoneE164),
        isPrimary: false,
        isPlusOne: true,
        invitedCeremonyIds: mergedInvites,
        ceremonyRsvps: mergedInvites.map((cid) => ({
          ceremonyId: cid,
          status: targetSet.has(String(cid)) ? 'attending' : 'pending',
        })),
        dietaryTags,
        accessibilityNeeds: [],
        travelLegs: [],
      } as any);

      if (hh.members.length > (hh.invitedSeatCap || 1)) {
        hh.invitedSeatCap = Math.min(30, hh.members.length);
        hh.maxMembersCap = hh.invitedSeatCap;
        if (
          (hh.inviteScope === 'individual' && hh.invitedSeatCap > 1) ||
          (hh.inviteScope === 'couple' && hh.invitedSeatCap > 2)
        ) {
          hh.inviteScope = 'named_only';
        }
      }
      hh.elderlyFlag = hh.members.some((m: any) => m.ageGroup === 'elder');
      recomputeHouseholdRsvpStatusFromMembers(hh);
      await hh.save();
      savedHh = hh;
    } else {
      if (phoneE164) {
        const dup = await Household.findOne({ weddingId: wedding._id, primaryPhoneE164: phoneE164 })
          .select('_id householdName')
          .lean();
        if (dup) {
          return res.status(409).json({
            error: `A household (${dup.householdName}) already uses this phone. Use "+1 to Existing Family" mode instead.`,
          });
        }
      }
      const cleanHouseholdName = String(req.body?.householdName || fullName).trim();
      const customTags = Array.from(
        new Set([
          'walk_in',
          ...(Array.isArray(req.body?.customTags)
            ? req.body.customTags.map((t: any) => String(t).trim()).filter(Boolean)
            : []),
        ])
      ).slice(0, 12);

      let familyInviteCode = generateFamilyInviteCode(cleanHouseholdName);
      for (let i = 0; i < 6; i++) {
        const exists = await Household.findOne({ weddingId: wedding._id, familyInviteCode })
          .select('_id')
          .lean();
        if (!exists) break;
        familyInviteCode = generateFamilyInviteCode(cleanHouseholdName);
      }

      const tokenBase = cleanHouseholdName.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 10) || 'walkin';
      savedHh = await Household.create({
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
        householdName: cleanHouseholdName,
        isIndividualGuest: true,
        salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
        accessToken: `${tokenBase}-${generateUrlToken(8).toLowerCase()}`,
        familyInviteCode,
        momentsViewerCode: generateMomentsViewerCode(cleanHouseholdName),
        inviteScope: 'individual',
        invitedSeatCap: 1,
        maxMembersCap: 1,
        customTags,
        side: ['bride', 'groom', 'both', 'vip'].includes(String(req.body?.side || ''))
          ? req.body.side
          : 'both',
        vipTier: 'standard',
        guestOrigin: ['local', 'outstation', 'nri'].includes(String(req.body?.guestOrigin || ''))
          ? req.body.guestOrigin
          : 'local',
        primaryPhoneE164: phoneE164,
        rsvpStatus: 'confirmed',
        inviteStatus: 'opened',
        members: [
          {
            fullName,
            salutation: String(req.body?.salutation || 'Ji').trim() || 'Ji',
            relationLabel: 'Walk-In Guest',
            age: parsedAge,
            ageGroup,
            ...(phoneE164 ? { phoneE164 } : {}),
            whatsappRecipient: Boolean(phoneE164),
            isPrimary: true,
            isPlusOne: false,
            invitedCeremonyIds: targetCeremonyIds,
            ceremonyRsvps: targetCeremonyIds.map((cid) => ({
              ceremonyId: cid,
              status: 'attending',
            })),
            dietaryTags,
            accessibilityNeeds: [],
            travelLegs: [],
          },
        ],
        elderlyFlag: ageGroup === 'elder',
      });
    }

    await syncHouseholdRecipientsToContacts(
      {
        _id: wedding._id,
        agencyId: wedding.agencyId,
        title: wedding.title,
        isDemo: wedding.isDemo,
        venueCountry: wedding.venueCountry,
      },
      savedHh.toObject()
    ).catch(() => null);

    const catering = await computeWeddingCateringSummary(String(wedding._id));

    await emitWeddingDomainEvent({
      agencyId: String(wedding.agencyId),
      weddingId: String(wedding._id),
      eventName: 'household.updated',
      audience: 'all',
      householdId: String(savedHh._id),
      data: { householdId: String(savedHh._id), action: `walk_in_${mode}` },
      activity: {
        actorRole: 'planner',
        actorId: req.weddingUser!.userId,
        actorName: req.weddingUser!.name,
        summary: `Added walk-in guest "${fullName}" to "${savedHh.householdName}"`,
        entityType: 'household',
        entityId: String(savedHh._id),
        hostVisible: true,
      },
    }).catch(() => null);

    return res.status(201).json({ household: savedHh, catering });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

/**
 * Enable, Rotate, or Disable Shareable Read-Only Caterer Link (`POST /weddings/:weddingId/live/caterer-link`).
 */
liveControlRouter.post('/caterer-link', async (req: Request, res: Response) => {
  try {
    const { wedding } = await loadScopedWeddingAndCeremonies(req);
    if (typeof req.body?.enabled === 'boolean') {
      wedding.catererLinkEnabled = req.body.enabled;
    } else if (!wedding.catererLinkEnabled) {
      wedding.catererLinkEnabled = true;
    }
    if (req.body?.rotateToken === true || !wedding.catererLinkToken) {
      wedding.catererLinkToken = generateUrlToken(24);
    }
    await wedding.save();
    await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

    return res.json({
      enabled: Boolean(wedding.catererLinkEnabled),
      token: wedding.catererLinkToken,
      sharePath: `/weds/${wedding.subdomainSlug}/caterer?t=${encodeURIComponent(
        wedding.catererLinkToken || ''
      )}`,
    });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

export default liveControlRouter;
