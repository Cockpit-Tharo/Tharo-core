import { Types } from 'mongoose';
import getWeddingModelDef, { IWedding } from '../models/Wedding';
import { cacheDel } from '../../core/resilience/redisClient';
import getCeremonyModel, { ICeremony } from '../models/Ceremony';
import getMessageJobModel from '../models/MessageJob';
import getHouseholdModel, { IHousehold } from '../models/Household';
import { IThemeTokens } from '../models/ThemePreset';
import { computeCanonicalHash } from '../utils/cryptoUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import {
  dispatchDueWeddingMessageJobs,
  queueCeremonyLiveAlert,
  syncWeddingAutomatedReminders,
} from './messagingOrchestrator';

export function resolveValidTimeZone(rawTimeZone?: string): string {
  const candidate = String(rawTimeZone || '').trim() || 'Asia/Kolkata';
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: candidate });
    return candidate;
  } catch {
    return 'Asia/Kolkata';
  }
}

function getTimeZoneOffsetMs(utcDate: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = dtf.formatToParts(utcDate);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const hour = map.hour === 24 ? 0 : map.hour;
  const asUtcMs = Date.UTC(map.year, map.month - 1, map.day, hour, map.minute, map.second);
  const baseMs = utcDate.getTime() - (utcDate.getTime() % 1000);
  return asUtcMs - baseMs;
}

/**
 * Computes `23:59:59.999` of `anchorDate`'s local calendar day inside `rawTimeZone`,
 * returned as a UTC `Date` (DST-safe via 2-pass offset convergence).
 */
export function getEndOfCalendarDayUtcInTimeZone(anchorDate: Date, rawTimeZone?: string): Date {
  const tz = resolveValidTimeZone(rawTimeZone);
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = dtf.formatToParts(anchorDate);
  const map: Record<string, number> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = Number(p.value);
  }
  const nextDayWallUtcMs = Date.UTC(map.year, map.month - 1, map.day + 1, 0, 0, 0, 0);
  const off1 = getTimeZoneOffsetMs(new Date(nextDayWallUtcMs), tz);
  const guess1 = nextDayWallUtcMs - off1;
  const off2 = getTimeZoneOffsetMs(new Date(guess1), tz);
  const nextMidnightUtcMs = nextDayWallUtcMs - off2;
  return new Date(nextMidnightUtcMs - 1);
}

/**
 * Resolves a wall-clock time (`hour:minute`) on `baseCalendarDate + dayOffset` inside `rawTimeZone`
 * into an exact UTC `Date` (DST-safe via 2-pass offset convergence, never browser/server-shifted).
 */
export function buildUtcDateFromVenueWallClock(
  anchorDateOrIso: string | Date,
  dayOffset: number,
  hour: number,
  minute: number,
  rawTimeZone?: string
): Date {
  const tz = resolveValidTimeZone(rawTimeZone);
  const rawStr = typeof anchorDateOrIso === 'string' ? anchorDateOrIso.trim() : '';
  const isoMidnightMatch = rawStr.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:$|T00:00:00(?:\.000)?Z$)/
  );
  let year: number;
  let month: number;
  let day: number;
  if (isoMidnightMatch) {
    year = Number(isoMidnightMatch[1]);
    month = Number(isoMidnightMatch[2]);
    day = Number(isoMidnightMatch[3]);
  } else {
    const d = anchorDateOrIso instanceof Date ? anchorDateOrIso : new Date(anchorDateOrIso);
    const safeDate = Number.isNaN(d.getTime()) ? new Date() : d;
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const map: Record<string, number> = {};
    for (const p of dtf.formatToParts(safeDate)) {
      if (p.type !== 'literal') map[p.type] = Number(p.value);
    }
    year = map.year;
    month = map.month;
    day = map.day;
  }
  const wallUtcMs = Date.UTC(year, month - 1, day + dayOffset, hour, minute, 0, 0);
  const off1 = getTimeZoneOffsetMs(new Date(wallUtcMs), tz);
  const guess1 = wallUtcMs - off1;
  const off2 = getTimeZoneOffsetMs(new Date(guess1), tz);
  return new Date(wallUtcMs - off2);
}

export type WeddingThemeContext = Pick<
  IWedding,
  'status' | 'baseThemeTokens' | 'postWeddingThemeTokens' | 'liveOverride' | 'title' | 'coupleNames'
>;

export type CeremonyRecordView = Pick<
  ICeremony,
  | '_id'
  | 'title'
  | 'phaseKey'
  | 'sortOrder'
  | 'startTime'
  | 'endTime'
  | 'preEventLeadMinutes'
  | 'customPrepLeadMinutes'
  | 'strictStartTime'
  | 'delayMinutes'
  | 'state'
  | 'isPrivate'
  | 'isSolemnRitual'
  | 'venueName'
  | 'venueMode'
  | 'wayfindingNote'
  | 'venueMapUrl'
  | 'backupVenueName'
  | 'backupVenueMapUrl'
  | 'usingBackupVenue'
  | 'contingencies'
  | 'activeContingencyId'
  | 'activeNoticeReason'
  | 'activeChangeNote'
  | 'icsSequence'
  | 'dressCode'
  | 'dressColorSwatches'
  | 'programNotes'
  | 'mealTimings'
  | 'poeticSubtitle'
  | 'fullAddress'
  | 'subRituals'
  | 'hostContact'
  | 'mediaKeys'
  | 'layoutStyle'
  | 'rsvpOverrides'
  | 'themeTokens'
>;

export type HouseholdCeremonyView = Pick<IHousehold, 'members' | 'rsvpStatus'>;

export interface ActivePortalCeremonyView {
  phaseMode: 'pre_wedding' | 'live_days' | 'post_wedding';
  activeThemeTokens: IThemeTokens;
  ongoingCeremony: CeremonyRecordView | null;
  upNextCeremony: CeremonyRecordView | null;
  visibleCeremonies: CeremonyRecordView[];
  delayBannerMinutes: number;
  ceremonyPrivacyApplied: boolean;
}

/**
 * Deterministic Ceremony State + Gate 1 Privacy Resolver.
 * Guarantees private ceremonies NEVER leak theme skins or alerts to uninvited households.
 */
export async function resolvePortalCeremonyStateForHousehold(
  wedding: WeddingThemeContext,
  ceremonies: CeremonyRecordView[],
  household: HouseholdCeremonyView,
  now = new Date()
): Promise<ActivePortalCeremonyView> {
  const invitedSet = new Set<string>();
  for (const m of household.members || []) {
    for (const cid of m.invitedCeremonyIds || []) {
      invitedSet.add(String(cid));
    }
  }

  const sortedCeremonies = [...ceremonies].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );

  // Tier + Gate 1 Privacy Gate: When household members carry explicit ceremony invitations,
  // strictly show only those ceremonies; always hide isPrivate ceremonies unless invited.
  const hasExplicitTierInvites = invitedSet.size > 0;
  const visibleCeremonies = sortedCeremonies.filter((c) => {
    const isInvited = invitedSet.has(String(c._id));
    if (c.isPrivate) return isInvited;
    return hasExplicitTierInvites ? isInvited : true;
  });

  if (wedding.status === 'post_wedding' || wedding.status === 'archived') {
    return {
      phaseMode: 'post_wedding',
      activeThemeTokens: wedding.postWeddingThemeTokens || wedding.baseThemeTokens,
      ongoingCeremony: null,
      upNextCeremony: null,
      visibleCeremonies,
      delayBannerMinutes: 0,
      ceremonyPrivacyApplied: false,
    };
  }

  // Check Planner 1-Tap Override first
  let globalActive: CeremonyRecordView | null = null;
  if (
    (wedding.liveOverride?.mode === 'pinned' || wedding.liveOverride?.mode === 'delayed') &&
    wedding.liveOverride.pinnedCeremonyId
  ) {
    globalActive =
      sortedCeremonies.find((c) => String(c._id) === String(wedding.liveOverride.pinnedCeremonyId)) || null;
  }

  // Fallback to auto time window (T-2h pre_event_lead -> endTime + delayMinutes)
  if (!globalActive) {
    globalActive =
      sortedCeremonies.find((c) => {
        if (c.state === 'completed') return false;
        if (c.state === 'live' || c.state === 'pre_event' || c.state === 'delayed') return true;
        const leadMs = (c.customPrepLeadMinutes ?? c.preEventLeadMinutes ?? 120) * 60 * 1000;
        const delayMs = (c.delayMinutes || 0) * 60 * 1000;
        const windowStart = new Date(c.startTime).getTime() - leadMs;
        const windowEnd = new Date(c.endTime).getTime() + delayMs;
        return now.getTime() >= windowStart && now.getTime() <= windowEnd;
      }) || null;
  }

  const upcomingForHousehold =
    visibleCeremonies.find((c) => {
      const delayMs = (c.delayMinutes || 0) * 60 * 1000;
      const isSameAsActive = globalActive && String(c._id) === String(globalActive._id);
      return !isSameAsActive && c.state !== 'completed' && new Date(c.endTime).getTime() + delayMs >= now.getTime();
    }) || null;

  // Enforce Tier & Gate 1 Ceremony Privacy on active theme & hero!
  if (
    globalActive &&
    ((globalActive.isPrivate && !invitedSet.has(String(globalActive._id))) ||
      (hasExplicitTierInvites && !invitedSet.has(String(globalActive._id))))
  ) {
    return {
      phaseMode: 'pre_wedding',
      activeThemeTokens: wedding.baseThemeTokens,
      ongoingCeremony: null,
      upNextCeremony: upcomingForHousehold,
      visibleCeremonies,
      delayBannerMinutes: 0,
      ceremonyPrivacyApplied: true,
    };
  }

  const phaseMode =
    globalActive || wedding.status === 'live' ? 'live_days' : 'pre_wedding';

  return {
    phaseMode,
    activeThemeTokens: globalActive ? globalActive.themeTokens : wedding.baseThemeTokens,
    ongoingCeremony: globalActive,
    upNextCeremony:
      upcomingForHousehold && (!globalActive || String(upcomingForHousehold._id) !== String(globalActive._id))
        ? upcomingForHousehold
        : null,
    visibleCeremonies,
    delayBannerMinutes: globalActive?.delayMinutes || 0,
    ceremonyPrivacyApplied: false,
  };
}

/**
 * Planner Live Control Override (`live_now` | `mark_ended` | `delay` | `venue_swap` | `restore_primary`).
 * Note: Legacy `auto` & `pin` modes are permanently removed; automatic chronological "Up Next" runs when nothing is live.
 * Cascade later ceremonies is opt-in only (`shiftLaterCeremonies` / `cascade` defaults strictly to false).
 */
export async function applyPlannerCeremonyOverride(input: {
  agencyId: string;
  weddingId: string;
  ceremonyId?: string;
  action:
    | 'delay'
    | 'rain_venue_swap'
    | 'rain_swap'
    | 'venue_swap'
    | 'contingency'
    | 'restore_primary'
    | 'live'
    | 'live_now'
    | 'completed'
    | 'mark_ended';
  delayMinutes?: number;
  cascade?: boolean;
  shiftLaterCeremonies?: boolean;
  reason?: string;
  contingencyPlanId?: string;
  customVenueName?: string;
  customVenueMapUrl?: string;
  customReason?: string;
  customNote?: string;
  notifyAttendingGuests?: boolean;
  includePendingForVenueAlert?: boolean;
  customWhatsappMessage?: string;
  actorRole?: 'planner' | 'host';
  actorUserId: string;
  actorName: string;
}) {
  const rawAction = String((input as any).action || '').trim();
  if (rawAction === 'auto' || rawAction === 'pin') {
    const err: any = new Error(
      'Auto and Pin modes have been removed; use Start Live, Mark Ended, Delay, or Switch Venue.'
    );
    err.status = 400;
    throw err;
  }

  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const MessageJob = getMessageJobModel();

  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

  if (!input.ceremonyId) throw new Error('ceremonyId is required for ceremony override.');
  const ceremony = await Ceremony.findOne({ _id: input.ceremonyId, weddingId: wedding._id });
  if (!ceremony) throw new Error('Ceremony not found.');

  const shiftedCeremonyIds: string[] = [];
  let rescheduledJobs = 0;
  let queuedAlerts = 0;
  let alertMessageTemplate = input.customWhatsappMessage;

  if (input.action === 'live' || input.action === 'live_now') {
    ceremony.state = 'live';
    await ceremony.save();

    wedding.status = 'live';
    wedding.activeCeremonyId = ceremony._id;
    wedding.liveOverride = {
      mode: 'pinned',
      pinnedCeremonyId: ceremony._id,
      delayMinutes: ceremony.delayMinutes || 0,
      cascadeApplied: false,
      updatedAt: new Date(),
    };
    await wedding.save();
  } else if (input.action === 'completed' || input.action === 'mark_ended') {
    ceremony.state = 'completed';
    await ceremony.save();
    if (String(wedding.activeCeremonyId) === String(ceremony._id)) {
      wedding.activeCeremonyId = null;
      wedding.liveOverride.mode = 'auto';
      wedding.liveOverride.pinnedCeremonyId = null;
      await wedding.save();
    }
  } else if (input.action === 'restore_primary') {
    ceremony.usingBackupVenue = false;
    ceremony.activeContingencyId = undefined;
    ceremony.activeNoticeReason = input.customReason || undefined;
    ceremony.activeChangeNote = input.customNote || undefined;
    ceremony.icsSequence = (ceremony.icsSequence || 0) + 1;
    await ceremony.save();
  } else if (
    input.action === 'rain_venue_swap' ||
    input.action === 'rain_swap' ||
    input.action === 'venue_swap' ||
    input.action === 'contingency'
  ) {
    const matchedPlan = input.contingencyPlanId
      ? (ceremony.contingencies || []).find((p) => p.planId === input.contingencyPlanId)
      : undefined;

    if (
      (input.action === 'rain_venue_swap' || input.action === 'rain_swap') &&
      !input.customVenueName &&
      !matchedPlan
    ) {
      ceremony.usingBackupVenue = !ceremony.usingBackupVenue;
      ceremony.activeNoticeReason = ceremony.usingBackupVenue
        ? input.customReason || input.reason || 'Updated Ceremony Venue'
        : undefined;
      ceremony.activeChangeNote = ceremony.usingBackupVenue ? input.customNote : undefined;
      if (!ceremony.usingBackupVenue) ceremony.activeContingencyId = undefined;
    } else {
      const targetVenue = (
        input.customVenueName ||
        matchedPlan?.venueName ||
        ceremony.backupVenueName ||
        ''
      ).trim();
      if (targetVenue) {
        ceremony.backupVenueName = targetVenue;
        if (input.customVenueMapUrl || matchedPlan?.venueMapUrl) {
          ceremony.backupVenueMapUrl = (input.customVenueMapUrl || matchedPlan?.venueMapUrl || '').trim();
        }
        ceremony.usingBackupVenue = true;
      }
      ceremony.activeContingencyId = matchedPlan?.planId || input.contingencyPlanId || 'custom_live';
      ceremony.activeNoticeReason = (
        input.customReason ||
        matchedPlan?.label ||
        input.reason ||
        'Updated Venue / Schedule'
      ).trim();
      if (input.customNote !== undefined) {
        ceremony.activeChangeNote = input.customNote.trim() || undefined;
      }
      const planDelay = Number(input.delayMinutes ?? matchedPlan?.delayMinutes ?? 0);
      if (planDelay > 0) {
        ceremony.delayMinutes += planDelay;
        ceremony.state = 'delayed';
      }
      if (!alertMessageTemplate && matchedPlan?.guestNoticeTemplate) {
        alertMessageTemplate = matchedPlan.guestNoticeTemplate;
      }
    }

    ceremony.icsSequence = (ceremony.icsSequence || 0) + 1;
    await ceremony.save();
  } else if (input.action === 'delay') {
    const deltaMinutes = input.delayMinutes || 30;
    const deltaMs = deltaMinutes * 60 * 1000;

    ceremony.delayMinutes += deltaMinutes;
    ceremony.state = 'delayed';
    ceremony.icsSequence = (ceremony.icsSequence || 0) + 1;
    if (input.customReason || input.reason) {
      ceremony.activeNoticeReason = (input.customReason || input.reason || '').trim();
    }
    if (input.customNote !== undefined) {
      ceremony.activeChangeNote = input.customNote.trim() || undefined;
    }
    await ceremony.save();
    shiftedCeremonyIds.push(String(ceremony._id));

    // Shift queued T-2h prep reminders for this ceremony cleanly
    const prepUpdate = await MessageJob.updateMany(
      {
        weddingId: wedding._id,
        ceremonyId: ceremony._id,
        autoStage: { $in: ['prep_t2h'] },
        status: 'queued',
      },
      [
        {
          $set: {
            scheduledFor: { $add: ['$scheduledFor', deltaMs] },
          },
        },
      ]
    );
    rescheduledJobs += prepUpdate.modifiedCount;

    const shouldCascade = Boolean(input.shiftLaterCeremonies ?? input.cascade ?? false);
    if (shouldCascade) {
      const endOfVenueDayUtc = getEndOfCalendarDayUtcInTimeZone(
        new Date(ceremony.startTime),
        wedding.venueTimezone
      );
      const subsequent = await Ceremony.find({
        weddingId: wedding._id,
        startTime: { $gt: ceremony.startTime, $lte: endOfVenueDayUtc },
        state: { $ne: 'completed' },
      });

      for (const sub of subsequent) {
        // Shift startTime/endTime directly WITHOUT also adding to sub.delayMinutes (prevents 2x double-shift
        // in effectiveStart = startTime + delayMinutes calculations).
        sub.startTime = new Date(new Date(sub.startTime).getTime() + deltaMs);
        sub.endTime = new Date(new Date(sub.endTime).getTime() + deltaMs);
        sub.icsSequence = (sub.icsSequence || 0) + 1;
        await sub.save();
        shiftedCeremonyIds.push(String(sub._id));

        const subJobs = await MessageJob.updateMany(
          {
            weddingId: wedding._id,
            ceremonyId: sub._id,
            autoStage: { $in: ['prep_t2h'] },
            status: 'queued',
          },
          [
            {
              $set: {
                scheduledFor: { $add: ['$scheduledFor', deltaMs] },
              },
            },
          ]
        );
        rescheduledJobs += subJobs.modifiedCount;
      }
    }

    wedding.status = 'live';
    wedding.activeCeremonyId = ceremony._id;
    wedding.liveOverride = {
      mode: 'delayed',
      pinnedCeremonyId: ceremony._id,
      delayMinutes: ceremony.delayMinutes,
      cascadeApplied: shouldCascade,
      reason: input.customReason || input.reason,
      updatedAt: new Date(),
    };
    await wedding.save();
  }

  // Re-evaluate Gate-3 travel-aware prep reminders after delay/venue/restore so previously skipped
  // guests who can now make the delayed ceremony automatically re-activate to `queued`!
  let reactivatedPrepJobs = 0;
  if (
    input.action === 'delay' ||
    input.action === 'contingency' ||
    input.action === 'rain_swap' ||
    input.action === 'venue_swap' ||
    input.action === 'restore_primary'
  ) {
    try {
      const syncRes = await syncWeddingAutomatedReminders({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
      });
      reactivatedPrepJobs = syncRes.prepReactivated || 0;
    } catch {
      // Non-blocking Gate-3 re-sync
    }
  }

  if (input.notifyAttendingGuests) {
    const isVenueSwitchAction = [
      'rain_venue_swap',
      'rain_swap',
      'venue_swap',
      'contingency',
      'restore_primary',
    ].includes(input.action);
    const isDelayAction = input.action === 'delay';
    if (isVenueSwitchAction || isDelayAction) {
      const alertRes = await queueCeremonyLiveAlert({
        agencyId: input.agencyId,
        wedding,
        ceremony,
        autoStage: isVenueSwitchAction ? 'venue_swap' : 'delay_alert',
        includePending: Boolean(isVenueSwitchAction && input.includePendingForVenueAlert),
        reasonLabel: ceremony.activeNoticeReason || input.customReason || input.reason,
        customWhatsappMessage: alertMessageTemplate,
      });
      queuedAlerts = alertRes.queuedAlerts;
      if (queuedAlerts > 0) {
        await dispatchDueWeddingMessageJobs(200, String(wedding._id)).catch(() => null);
      }
    }
  }

  const actorRole = input.actorRole || 'planner';

  // Emit scoped event: if private ceremony, audience = 'host' + only invited households; otherwise 'all'
  if (ceremony.isPrivate) {
    const invitedHouseholds = await getHouseholdModel()
      .find({ weddingId: wedding._id, 'members.invitedCeremonyIds': ceremony._id })
      .select('_id')
      .lean();
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'ceremony.status_changed',
      audience: 'host',
      data: {
        ceremonyId: String(ceremony._id),
        action: input.action,
        state: ceremony.state,
        delayMinutes: ceremony.delayMinutes,
        usingBackupVenue: ceremony.usingBackupVenue,
        activeNoticeReason: ceremony.activeNoticeReason,
        shiftedCeremonyIds,
        queuedAlerts,
      },
      activity: {
        actorRole,
        actorId: input.actorUserId,
        actorName: input.actorName,
        summary: `Updated "${ceremony.title}" (${ceremony.activeNoticeReason || input.action}${
          input.delayMinutes ? ` +${input.delayMinutes}m` : ''
        })`,
        entityType: 'ceremony',
        entityId: String(ceremony._id),
        hostVisible: true,
      },
    });
    for (const hh of invitedHouseholds) {
      await emitWeddingDomainEvent({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        eventName: 'ceremony.status_changed',
        audience: 'household',
        householdId: String(hh._id),
        data: {
          ceremonyId: String(ceremony._id),
          action: input.action,
          state: ceremony.state,
          delayMinutes: ceremony.delayMinutes,
          usingBackupVenue: ceremony.usingBackupVenue,
          activeNoticeReason: ceremony.activeNoticeReason,
        },
        dispatchOutboundWebhooks: false,
      });
    }
  } else {
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'ceremony.status_changed',
      audience: 'all',
      data: {
        ceremonyId: String(ceremony._id),
        action: input.action,
        state: ceremony.state,
        delayMinutes: ceremony.delayMinutes,
        usingBackupVenue: ceremony.usingBackupVenue,
        activeNoticeReason: ceremony.activeNoticeReason,
        shiftedCeremonyIds,
        queuedAlerts,
      },
      activity: {
        actorRole,
        actorId: input.actorUserId,
        actorName: input.actorName,
        summary: `Updated "${ceremony.title}" (${ceremony.activeNoticeReason || input.action}${
          input.delayMinutes ? ` +${input.delayMinutes}m` : ''
        })`,
        entityType: 'ceremony',
        entityId: String(ceremony._id),
        hostVisible: true,
      },
    });
  }

  await cacheDel(`wed:slug:${wedding.subdomainSlug}`).catch(() => {});

  return { wedding, ceremony, shiftedCeremonyIds, rescheduledJobs, reactivatedPrepJobs, queuedAlerts };
}

/**
 * Host 1-Tap Pre-Broadcast E-Sign Proof Approval:
 * Freezes an immutable canonical hash snapshot of theme, toneCopy, ceremonies & invite media.
 */
export async function approveHostESignProof(input: {
  agencyId: string;
  weddingId: string;
  hostUserId: string;
  hostName: string;
}) {
  const Wedding = getWeddingModelDef();
  const Ceremony = getCeremonyModel();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId });
  if (!wedding) throw new Error('Wedding not found.');

  const ceremonies = await Ceremony.find({ weddingId: wedding._id }).sort({ sortOrder: 1 }).lean();

  const snapshot = {
    title: wedding.title,
    coupleNames: wedding.coupleNames,
    themePresetKey: wedding.themePresetKey,
    toneCopy: wedding.toneCopy,
    customInviteMedia: wedding.customInviteMedia,
    ceremonies: ceremonies.map((c) => ({
      id: String(c._id),
      title: c.title,
      startTime: c.startTime,
      venueName: c.venueName,
      dressCode: c.dressCode,
      isPrivate: c.isPrivate,
    })),
  };

  const snapshotHash = computeCanonicalHash(snapshot);
  wedding.eSignApproval = {
    approved: true,
    approvedAt: new Date(),
    approvedByUserId: Types.ObjectId.isValid(input.hostUserId)
      ? new Types.ObjectId(input.hostUserId)
      : wedding.agencyId,
    approvedByName: input.hostName,
    snapshotHash,
    snapshot,
  };
  await wedding.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'wedding.esign_approved',
    audience: 'all',
    data: { snapshotHash, approvedByName: input.hostName },
    activity: {
      actorRole: 'host',
      actorId: input.hostUserId,
      actorName: input.hostName,
      summary: `Host "${input.hostName}" E-Signed & approved invite proof (${snapshotHash.slice(0, 8)})`,
      entityType: 'wedding',
      entityId: String(wedding._id),
      hostVisible: true,
    },
  });

  return { snapshotHash, approvedAt: wedding.eSignApproval.approvedAt };
}

/**
 * Deterministic privacy-scoped ICS calendar download containing ONLY invited ceremonies.
 */
export function buildHouseholdIcsCalendar(
  wedding: Pick<IWedding, 'title' | 'coupleNames'>,
  ceremonies: CeremonyRecordView[],
  options?: {
    household?: HouseholdCeremonyView;
    attendingOnly?: boolean;
    hidePrivateVenueDetails?: boolean;
  }
): string {
  const formatIcsUtc = (d: Date) =>
    d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const escapeIcs = (s: string) =>
    String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

  let exportCeremonies = ceremonies;
  if (options?.attendingOnly && options?.household?.members?.length) {
    const attendingSet = new Set<string>();
    const declinedSet = new Set<string>();
    for (const m of options.household.members) {
      for (const r of m.ceremonyRsvps || []) {
        if (r.status === 'attending') attendingSet.add(String(r.ceremonyId));
        else if (r.status === 'declined') declinedSet.add(String(r.ceremonyId));
      }
    }
    if (attendingSet.size > 0) {
      exportCeremonies = ceremonies.filter((c) => attendingSet.has(String(c._id)));
    } else if (declinedSet.size > 0 && options.household.rsvpStatus === 'declined') {
      exportCeremonies = [];
    }
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Tharo Wedding OS//Ceremony Calendar//EN',
    `X-WR-CALNAME:${escapeIcs(wedding.title)}`,
    'X-PUBLISHED-TTL:PT15M',
  ];

  const nowUtc = formatIcsUtc(new Date());
  for (const c of exportCeremonies) {
    const delayMs = (c.delayMinutes || 0) * 60 * 1000;
    const start = new Date(new Date(c.startTime).getTime() + delayMs);
    const end = new Date(new Date(c.endTime).getTime() + delayMs);
    const rawVenue = c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
    const venue = options?.hidePrivateVenueDetails
      ? 'Private Wedding Venue — Sign in to invite portal'
      : rawVenue;
    const reasonBit = c.activeNoticeReason ? `Update: ${c.activeNoticeReason} | ` : '';
    const noteBit = c.activeChangeNote ? ` | Note: ${c.activeChangeNote}` : '';
    const desc = `${reasonBit}Dress Code: ${c.dressCode || 'Festive Traditional'}${noteBit}`;
    const summaryTitle = `${wedding.coupleNames.partner1} & ${wedding.coupleNames.partner2} — ${c.title}`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:ceremony-${String(c._id)}@tharo.tech`,
      `SEQUENCE:${Number(c.icsSequence || 0)}`,
      `DTSTAMP:${nowUtc}`,
      `LAST-MODIFIED:${nowUtc}`,
      `DTSTART:${formatIcsUtc(start)}`,
      `DTEND:${formatIcsUtc(end)}`,
      `SUMMARY:${escapeIcs(summaryTitle)}`,
      `LOCATION:${escapeIcs(venue)}`,
      `DESCRIPTION:${escapeIcs(desc)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`${c.title} starts in 1 hour (${venue})`)}`,
      'TRIGGER:-PT60M',
      'END:VALARM',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`${c.title} starts in 15 minutes (${venue})`)}`,
      'TRIGGER:-PT15M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function formatYmdInTimezone(date: Date, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function addDaysToYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Automatically locks non-demo, non-archived weddings as `lifecycleStatus: 'completed'`
 * once `now` is at least 2 calendar days past `wedding.endDate` in `venueTimezone`,
 * cancelling any remaining queued automated reminder `MessageJob`s.
 */
export async function runWeddingEventCompletedAutoLockSweep(now: Date = new Date()): Promise<{
  scannedWeddings: number;
  completedCount: number;
  cancelledJobsCount: number;
}> {
  const Wedding = getWeddingModelDef();
  const MessageJob = (await import('../models/MessageJob')).default();
  const ActivityLog = (await import('../models/ActivityLog')).default();

  const candidates = await Wedding.find({
    isDemo: { $ne: true },
    status: { $ne: 'archived' },
    lifecycleStatus: { $ne: 'completed' },
    endDate: { $exists: true, $ne: null },
  })
    .select('_id agencyId title endDate venueTimezone lifecycleStatus')
    .lean();

  let completedCount = 0;
  let cancelledJobsCount = 0;

  for (const w of candidates) {
    if (!w.endDate) continue;
    const tz = w.venueTimezone || 'Asia/Kolkata';
    const todayYmd = formatYmdInTimezone(now, tz);
    const endYmd = formatYmdInTimezone(new Date(w.endDate), tz);
    const lockYmd = addDaysToYmd(endYmd, 2);
    if (todayYmd < lockYmd) continue;

    const updated = await Wedding.findOneAndUpdate(
      { _id: w._id, lifecycleStatus: { $ne: 'completed' } },
      { $set: { lifecycleStatus: 'completed', completedAt: now } },
      { new: true }
    ).lean();
    if (!updated) continue;

    const cancelRes = await MessageJob.updateMany(
      { weddingId: w._id, status: 'queued' },
      { $set: { status: 'cancelled', lastError: 'EVENT_COMPLETED_AUTO_LOCK' } }
    );
    cancelledJobsCount += Number(cancelRes.modifiedCount || 0);
    completedCount += 1;

    await ActivityLog.create({
      agencyId: w.agencyId,
      weddingId: w._id,
      action: 'event_completed_auto_lock',
      actorRole: 'system',
      actorName: 'Event Lifecycle Guard',
      summary: `Event auto-locked as Completed (2 days post-endDate ${endYmd} in ${tz}).`,
      entityType: 'wedding',
      entityId: String(w._id),
      hostVisible: true,
    }).catch(() => {});
  }

  return {
    scannedWeddings: candidates.length,
    completedCount,
    cancelledJobsCount,
  };
}
