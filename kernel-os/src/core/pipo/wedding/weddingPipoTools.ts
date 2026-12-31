import { Types } from 'mongoose';
import getWeddingModelDef from '../../../wedding/models/Wedding';
import getCeremonyModel from '../../../wedding/models/Ceremony';
import getHouseholdModel from '../../../wedding/models/Household';
import getRoomModel from '../../../wedding/models/Room';
import getTravelBatchModel from '../../../wedding/models/TravelBatch';
import getMessageJobModel from '../../../wedding/models/MessageJob';
import getActivityLogModel from '../../../wedding/models/ActivityLog';
import { computeWeddingCateringSummary } from '../../../wedding/services/householdImportExportService';
import { ensureWeddingAutomationRulesSeeded } from '../../../wedding/services/weddingAutomationService';
import {
  dispatchDueWeddingMessageJobs,
  queueCustomGroupDispatch,
  resolveHouseholdWhatsAppRecipients,
} from '../../../wedding/services/messagingOrchestrator';
import { assignHouseholdsToTravelBatch } from '../../../wedding/services/pickupClusterService';
import { doesHouseholdNeedRoom } from '../../../wedding/services/roomAllocatorService';
import { emitWeddingDomainEvent } from '../../../wedding/adapters/events/WeddingEventBus';
import { generateUrlToken } from '../../../wedding/utils/cryptoUtils';
import {
  findWeddingFunctionGroupById,
  readHouseholdFunctionGroupId,
  readWeddingFunctionGroups,
} from '../../../wedding/utils/functionGroups';
import {
  acquireLock,
  cacheDel,
  cacheGet,
  cacheSet,
  releaseLock,
} from '../../resilience/redisClient';

export interface WeddingPipoActorScope {
  agencyId: string;
  weddingId: string;
  actorUserId: string;
  actorName?: string;
  actorRole: 'planner' | 'host';
  canEdit: boolean;
  viewerHostSide?: 'bride' | 'groom' | null;
}

export type WeddingPipoDraftActionType =
  | 'targeted_reminder'
  | 'household_note'
  | 'pickup_assignment';

export interface StagedWeddingPipoAction {
  confirmToken: string;
  actionType: WeddingPipoDraftActionType;
  agencyId: string;
  weddingId: string;
  actorUserId: string;
  actorRole: 'planner' | 'host';
  title: string;
  summary: string;
  targetCount?: number;
  previewText?: string;
  expiresAtMs: number;
  payload: Record<string, any>;
}

const STAGED_ACTION_TTL_SECONDS = 15 * 60;
const MEMORY_STAGED_ACTIONS = new Map<string, StagedWeddingPipoAction>();

function sweepExpiredStagedActions(now = Date.now()) {
  if (MEMORY_STAGED_ACTIONS.size < 200) return;
  for (const [key, item] of MEMORY_STAGED_ACTIONS.entries()) {
    if (item.expiresAtMs <= now) {
      MEMORY_STAGED_ACTIONS.delete(key);
    }
  }
}

function escapeRegExp(raw: string): string {
  return String(raw || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildSideFilter(viewerHostSide?: 'bride' | 'groom' | null): Record<string, any> {
  if (viewerHostSide === 'bride' || viewerHostSide === 'groom') {
    return { side: { $in: [viewerHostSide, 'both'] } };
  }
  return {};
}

function formatCoupleNames(wedding: any): string {
  const cn = wedding?.coupleNames;
  if (cn && typeof cn === 'object') {
    const joined = [cn.partner1, cn.partner2]
      .filter((v) => typeof v === 'string' && v.trim())
      .join(' & ');
    if (joined) return joined;
  }
  if (typeof cn === 'string' && cn.trim()) return cn.trim();
  return wedding?.title || 'Wedding Celebration';
}

function assertEditablePlannerScope(scope: WeddingPipoActorScope): void {
  if (!scope.canEdit || scope.actorRole === 'host') {
    const err: any = new Error(
      'Read-only access: modifying drafts or sending WhatsApp messages requires Planner edit permission.'
    );
    err.status = 403;
    throw err;
  }
}

async function saveStagedAction(action: StagedWeddingPipoAction): Promise<void> {
  sweepExpiredStagedActions();
  MEMORY_STAGED_ACTIONS.set(action.confirmToken, action);
  await cacheSet(`wed_pipo_staged:${action.confirmToken}`, action, STAGED_ACTION_TTL_SECONDS).catch(
    () => false
  );
}

/**
 * Tool 1 (Read): Live RSVP, Dietary & Catering Summary scoped to wedding (and host side).
 */
export async function toolGetRsvpAndCateringSummary(scope: WeddingPipoActorScope) {
  const sideFilter = buildSideFilter(scope.viewerHostSide);
  const [wedding, summary, householdsForGroups] = await Promise.all([
    getWeddingModelDef()
      .findOne({ _id: scope.weddingId, agencyId: scope.agencyId })
      .select('title coupleNames venueCity venueTimezone status startDate pipoConfig functionGroups inviteTiers')
      .lean(),
    computeWeddingCateringSummary(
      scope.weddingId,
      scope.viewerHostSide ? { viewerHostSide: scope.viewerHostSide } : undefined
    ),
    getHouseholdModel()
      .find({ agencyId: scope.agencyId, weddingId: scope.weddingId, ...sideFilter })
      .select('functionGroupId inviteTierId')
      .lean(),
  ]);
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const functionGroups = readWeddingFunctionGroups(wedding);
  const groupCountMap = new Map<string, number>();
  let unassignedGroupCount = 0;
  for (const hh of householdsForGroups as any[]) {
    const fgId = readHouseholdFunctionGroupId(hh);
    if (!fgId) {
      unassignedGroupCount += 1;
    } else {
      groupCountMap.set(fgId, (groupCountMap.get(fgId) || 0) + 1);
    }
  }
  const functionGroupBreakdown = [
    ...functionGroups.map((g) => ({
      groupId: g.groupId,
      label: g.label,
      householdCount: groupCountMap.get(g.groupId) || 0,
    })),
    ...(unassignedGroupCount > 0
      ? [{ groupId: '__unassigned__', label: 'Custom / Unassigned', householdCount: unassignedGroupCount }]
      : []),
  ];

  return {
    weddingTitle: wedding.title,
    coupleNames: formatCoupleNames(wedding),
    venueCity: wedding.venueCity,
    venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
    status: wedding.status,
    hostSideScoped: scope.viewerHostSide || 'all',
    householdsTotal: summary.householdsTotal,
    confirmedHouseholds: summary.confirmedHouseholds,
    maybeHouseholds: summary.maybeHouseholds,
    declinedHouseholds: summary.declinedHouseholds,
    pendingHouseholds: summary.pendingHouseholds,
    totalAttendingPax: summary.totalAttendingPax,
    totalMaybePax: summary.totalMaybePax,
    vegCount: summary.vegCount,
    jainCount: summary.jainCount,
    chauviharCount: summary.chauviharCount,
    nonVegCount: summary.nonVegCount,
    kidsCount: summary.kidsCount,
    barGuestsCount: summary.barGuestsCount,
    dietaryTotals: summary.dietaryTotals,
    beverageTotals: summary.beverageTotals || {},
    allergyCount: Array.isArray(summary.allergySummary) ? summary.allergySummary.length : 0,
    allergySummary: summary.allergySummary || [],
    ageTotals: summary.ageTotals,
    functionGroups: functionGroupBreakdown,
    perCeremony: summary.perCeremony.map((c) => ({
      ceremonyId: c.ceremonyId,
      title: c.title,
      state: c.state,
      isPrivate: c.isPrivate,
      attendingCount: c.attendingCount,
      maybeCount: c.maybeCount,
      pendingCount: c.pendingCount,
      jainCount: c.jainCount,
      vegCount: c.vegCount,
      chauviharCount: c.chauviharCount,
    })),
  };
}

/**
 * Tool 2 (Read): Pending / partial RSVP households scoped cleanly.
 */
export async function toolListPendingHouseholds(
  scope: WeddingPipoActorScope,
  opts?: { side?: 'bride' | 'groom'; functionGroupId?: string; limit?: number }
) {
  const wedding = await getWeddingModelDef()
    .findOne({ _id: scope.weddingId, agencyId: scope.agencyId })
    .select('functionGroups inviteTiers')
    .lean();
  const weddingGroups = readWeddingFunctionGroups(wedding);
  const groupLabelMap = new Map(weddingGroups.map((g) => [g.groupId, g.label]));

  const filter: Record<string, any> = {
    agencyId: scope.agencyId,
    weddingId: scope.weddingId,
    rsvpStatus: { $in: ['pending', 'maybe'] },
    ...buildSideFilter(scope.viewerHostSide),
  };
  if (!scope.viewerHostSide && opts?.side && ['bride', 'groom'].includes(opts.side)) {
    filter.side = { $in: [opts.side, 'both'] };
  }
  const rawFgFilter = String(opts?.functionGroupId || '').trim();
  if (rawFgFilter) {
    if (rawFgFilter === '__unassigned__' || rawFgFilter.toLowerCase() === 'unassigned') {
      filter.$and = [
        { $or: [{ functionGroupId: { $exists: false } }, { functionGroupId: null }, { functionGroupId: '' }] },
        { $or: [{ inviteTierId: { $exists: false } }, { inviteTierId: null }, { inviteTierId: '' }] },
      ];
    } else {
      const byLabel = weddingGroups.find(
        (g) => g.groupId === rawFgFilter || g.label.toLowerCase().includes(rawFgFilter.toLowerCase())
      );
      const targetFgId = byLabel ? byLabel.groupId : rawFgFilter;
      filter.$and = [
        {
          $or: [
            { functionGroupId: targetFgId },
            { functionGroupId: { $in: [null, ''] }, inviteTierId: targetFgId },
            { functionGroupId: { $exists: false }, inviteTierId: targetFgId },
          ],
        },
      ];
    }
  }

  const limit = Math.max(1, Math.min(30, Number(opts?.limit || 15)));
  const rows = await getHouseholdModel()
    .find(filter)
    .sort({ updatedAt: -1 })
    .limit(limit)
    .select(
      'householdName salutation primaryPhoneE164 side rsvpStatus functionGroupId inviteTierId whatsappOptOut notifyAllMemberPhones members pipoChatMode lastInboundAt'
    )
    .lean();

  const items = rows.map((hh: any) => {
    const phones = resolveHouseholdWhatsAppRecipients(hh);
    const fgId = readHouseholdFunctionGroupId(hh);
    return {
      householdId: String(hh._id),
      householdName: `${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}`.trim(),
      side: hh.side,
      rsvpStatus: hh.rsvpStatus,
      functionGroupId: fgId || null,
      functionGroupLabel: fgId ? groupLabelMap.get(fgId) || fgId : null,
      memberCount: Array.isArray(hh.members) ? hh.members.length : 0,
      billablePhoneCount: hh.whatsappOptOut ? 0 : phones.length,
      whatsappOptOut: Boolean(hh.whatsappOptOut),
      pipoChatMode: hh.pipoChatMode || 'pipo',
    };
  });

  const totalPendingCount = await getHouseholdModel().countDocuments(filter);

  return {
    totalCount: totalPendingCount,
    showingCount: items.length,
    households: items,
  };
}

/**
 * Tool 3 (Read): Unassigned arriving guest legs + available arrival pickup batches.
 */
export async function toolListUnassignedArrivals(
  scope: WeddingPipoActorScope,
  opts?: { limit?: number }
) {
  const sideFilter = buildSideFilter(scope.viewerHostSide);
  const [households, batches] = await Promise.all([
    getHouseholdModel()
      .find({
        agencyId: scope.agencyId,
        weddingId: scope.weddingId,
        needsPickup: { $nin: ['not_needed', 'self_arranged'] },
        rsvpStatus: { $ne: 'declined' },
        ...sideFilter,
      })
      .select('householdName side needsPickup members')
      .lean(),
    getTravelBatchModel()
      .find({
        agencyId: scope.agencyId,
        weddingId: scope.weddingId,
        direction: 'arrival',
      })
      .sort({ windowStart: 1 })
      .lean(),
  ]);

  const assignedLegKeys = new Set<string>();
  const assignedHhOnly = new Set<string>();
  for (const b of batches) {
    for (const s of b.memberStops || []) {
      const hhId = String(s.householdId || '');
      const legId = s.travelLegId ? String(s.travelLegId) : '';
      if (hhId && legId) assignedLegKeys.add(`${hhId}:${legId}`);
      else if (hhId) assignedHhOnly.add(hhId);
    }
  }

  const unassignedArrivals: Array<{
    householdId: string;
    householdName: string;
    memberId: string;
    memberName: string;
    side: string;
    mode: string;
    carrierCode?: string;
    originCity?: string;
    arrivalTime?: string | null;
    missingLegDetails?: boolean;
  }> = [];

  for (const hh of households as any[]) {
    const hhId = String(hh._id);
    let foundArrivalLeg = false;
    for (const m of hh.members || []) {
      for (const leg of m.travelLegs || []) {
        if (leg.direction !== 'arrival') continue;
        foundArrivalLeg = true;
        const legId = String(leg._id || '');
        const alreadyBatched =
          Boolean(leg.batchId) ||
          assignedLegKeys.has(`${hhId}:${legId}`) ||
          assignedHhOnly.has(hhId);
        if (!alreadyBatched) {
          unassignedArrivals.push({
            householdId: hhId,
            householdName: hh.householdName,
            memberId: String(m._id),
            memberName: m.fullName,
            side: hh.side,
            mode: leg.mode || 'flight',
            carrierCode: leg.carrierCode || '',
            originCity: leg.originCity || '',
            arrivalTime: leg.arrivalTime ? new Date(leg.arrivalTime).toISOString() : null,
          });
        }
      }
    }
    if (!foundArrivalLeg && hh.needsPickup === 'yes' && !assignedHhOnly.has(hhId)) {
      const primary = (hh.members || [])[0];
      unassignedArrivals.push({
        householdId: hhId,
        householdName: hh.householdName,
        memberId: primary?._id ? String(primary._id) : '',
        memberName: primary?.fullName || hh.householdName,
        side: hh.side,
        mode: 'flight',
        arrivalTime: null,
        missingLegDetails: true,
      });
    }
  }

  const limit = Math.max(1, Math.min(30, Number(opts?.limit || 15)));
  const availableBatches = batches.map((b: any) => {
    const usedPax = (b.memberStops || []).reduce(
      (sum: number, s: any) => sum + Math.max(1, Number(s.paxCount || 1)),
      0
    );
    const capacity = Math.max(1, Number(b.capacity || 4));
    return {
      batchId: String(b._id),
      batchLabel: b.batchLabel,
      vehicleLabel: b.vehicleLabel,
      driverName: b.driverName,
      windowStart: b.windowStart ? new Date(b.windowStart).toISOString() : null,
      capacity,
      usedPax,
      remainingCapacity: Math.max(0, capacity - usedPax),
      status: b.status,
    };
  });

  return {
    unassignedCount: unassignedArrivals.length,
    unassignedArrivals: unassignedArrivals.slice(0, limit),
    availableBatches,
  };
}

/**
 * Tool 4 (Read): Households needing rooms without assigned room + inventory stats.
 */
export async function toolListUnassignedRooms(
  scope: WeddingPipoActorScope,
  opts?: { limit?: number }
) {
  const sideFilter = buildSideFilter(scope.viewerHostSide);
  const [households, rooms] = await Promise.all([
    getHouseholdModel()
      .find({
        agencyId: scope.agencyId,
        weddingId: scope.weddingId,
        rsvpStatus: { $ne: 'declined' },
        ...sideFilter,
      })
      .select(
        'householdName side needsRoom guestOrigin rsvpStatus roomIds earlyArrivalRequested lateCheckoutRequested members'
      )
      .lean(),
    getRoomModel()
      .find({
        agencyId: scope.agencyId,
        weddingId: scope.weddingId,
      })
      .select('hotelName wing floor roomNumber roomType capacity visibility assignedHouseholdId')
      .lean(),
  ]);

  const assignedHhIds = new Set<string>();
  let availableCount = 0;
  let draftAssignedCount = 0;
  let publishedCount = 0;
  let checkedInCount = 0;
  let maintenanceCount = 0;
  const availableSample: Array<{
    roomId: string;
    hotelName: string;
    roomNumber: string;
    roomType: string;
    capacity: number;
  }> = [];

  for (const r of rooms as any[]) {
    if (r.assignedHouseholdId) assignedHhIds.add(String(r.assignedHouseholdId));
    if (r.visibility === 'available') {
      availableCount += 1;
      if (availableSample.length < 8) {
        availableSample.push({
          roomId: String(r._id),
          hotelName: r.hotelName,
          roomNumber: r.roomNumber,
          roomType: r.roomType,
          capacity: r.capacity || 2,
        });
      }
    } else if (r.visibility === 'published' || r.visibility === 'draft_assigned') {
      publishedCount += 1;
    } else if (r.visibility === 'checked_in') {
      checkedInCount += 1;
    } else if (r.visibility === 'maintenance') {
      maintenanceCount += 1;
    }
  }

  const unassignedHouseholds = (households as any[])
    .filter((hh) => {
      if (!doesHouseholdNeedRoom(hh)) return false;
      const hasRoomRef = Array.isArray(hh.roomIds) && hh.roomIds.length > 0;
      return !hasRoomRef && !assignedHhIds.has(String(hh._id));
    })
    .map((hh) => ({
      householdId: String(hh._id),
      householdName: hh.householdName,
      side: hh.side,
      memberCount: Array.isArray(hh.members) ? hh.members.length : 1,
      earlyArrivalRequested: Boolean(hh.earlyArrivalRequested),
      lateCheckoutRequested: Boolean(hh.lateCheckoutRequested),
    }));

  const limit = Math.max(1, Math.min(30, Number(opts?.limit || 15)));
  return {
    unassignedHouseholdsCount: unassignedHouseholds.length,
    unassignedHouseholds: unassignedHouseholds.slice(0, limit),
    inventory: {
      totalRooms: rooms.length,
      availableCount,
      draftAssignedCount,
      publishedCount,
      checkedInCount,
      maintenanceCount,
      availableSample,
    },
  };
}

/**
 * Tool 5 (Read): Ceremony schedule & live states in venue timezone.
 */
export async function toolGetCeremonySchedule(scope: WeddingPipoActorScope) {
  const [wedding, ceremonies] = await Promise.all([
    getWeddingModelDef()
      .findOne({ _id: scope.weddingId, agencyId: scope.agencyId })
      .select('title venueTimezone venueName status')
      .lean(),
    getCeremonyModel()
      .find({ agencyId: scope.agencyId, weddingId: scope.weddingId })
      .sort({ sortOrder: 1, startTime: 1 })
      .select(
        'title phaseKey startTime endTime delayMinutes state isPrivate isSolemnRitual venueName backupVenueName usingBackupVenue dressCode'
      )
      .lean(),
  ]);
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  return {
    venueTimezone: wedding.venueTimezone || 'Asia/Kolkata',
    ceremonyCount: ceremonies.length,
    ceremonies: ceremonies.map((c: any) => ({
      ceremonyId: String(c._id),
      title: c.title,
      phaseKey: c.phaseKey,
      state: c.state,
      isPrivate: Boolean(c.isPrivate),
      startTime: c.startTime ? new Date(c.startTime).toISOString() : null,
      endTime: c.endTime ? new Date(c.endTime).toISOString() : null,
      delayMinutes: Number(c.delayMinutes || 0),
      effectiveVenue: c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName,
      usingBackupVenue: Boolean(c.usingBackupVenue),
      dressCode: c.dressCode || '',
    })),
  };
}

/**
 * Tool 6 (Read): Wedding Automation rules health & upcoming run times.
 */
export async function toolGetAutomationsStatus(scope: WeddingPipoActorScope) {
  const rules = await ensureWeddingAutomationRulesSeeded(scope.agencyId, scope.weddingId);
  const enabledRules = rules.filter((r: any) => r.enabled);
  return {
    totalRules: rules.length,
    enabledCount: enabledRules.length,
    pausedCount: rules.length - enabledRules.length,
    rules: rules.map((r: any) => ({
      ruleKey: r.ruleKey,
      name: r.name,
      category: r.category,
      enabled: Boolean(r.enabled),
      nextRunAt: r.nextRunAt ? new Date(r.nextRunAt).toISOString() : null,
      lastRunAt: r.lastRunAt ? new Date(r.lastRunAt).toISOString() : null,
      sentCount: Number(r.sentCount || 0),
      skippedCount: Number(r.skippedCount || 0),
      quietHoursEnabled: Boolean(r.quietHours?.enabled),
    })),
  };
}

/**
 * Tool 7 (Read): Scoped Household lookup by ID, name, or phone digits.
 */
export async function toolGetHouseholdDetails(
  scope: WeddingPipoActorScope,
  input: { householdId?: string; queryText?: string }
) {
  const Household = getHouseholdModel();
  const baseFilter: Record<string, any> = {
    agencyId: scope.agencyId,
    weddingId: scope.weddingId,
    ...buildSideFilter(scope.viewerHostSide),
  };

  let hh: any = null;
  if (input.householdId && Types.ObjectId.isValid(input.householdId)) {
    hh = await Household.findOne({ ...baseFilter, _id: input.householdId }).lean();
  } else if (input.queryText && input.queryText.trim()) {
    const clean = input.queryText.trim();
    const safeRegex = new RegExp(escapeRegExp(clean), 'i');
    const digitsOnly = clean.replace(/[^\d]/g, '');
    const last10 = digitsOnly.length >= 4 ? digitsOnly.slice(-10) : '';
    hh = await Household.findOne({
      ...baseFilter,
      $or: [
        { householdName: safeRegex },
        { 'members.fullName': safeRegex },
        ...(last10 ? [{ primaryPhoneE164: { $regex: `${escapeRegExp(last10)}$` } }] : []),
      ],
    }).lean();
  }

  if (!hh) {
    return { found: false, household: null };
  }

  const [rooms, wedding] = await Promise.all([
    getRoomModel()
      .find({
        agencyId: scope.agencyId,
        weddingId: scope.weddingId,
        assignedHouseholdId: hh._id,
      })
      .select('hotelName roomNumber visibility')
      .lean(),
    getWeddingModelDef()
      .findOne({ _id: scope.weddingId, agencyId: scope.agencyId })
      .select('functionGroups inviteTiers')
      .lean(),
  ]);

  const fgId = readHouseholdFunctionGroupId(hh);
  const fgObj = fgId ? findWeddingFunctionGroupById(wedding, fgId) : undefined;
  const recipients = resolveHouseholdWhatsAppRecipients(hh);
  return {
    found: true,
    household: {
      householdId: String(hh._id),
      householdName: hh.householdName,
      salutation: hh.salutation,
      side: hh.side,
      rsvpStatus: hh.rsvpStatus,
      functionGroupId: fgId || null,
      functionGroupLabel: fgObj?.label || (fgId || null),
      needsRoom: hh.needsRoom,
      needsPickup: hh.needsPickup,
      whatsappOptOut: Boolean(hh.whatsappOptOut),
      pipoChatMode: hh.pipoChatMode || 'pipo',
      pipoHandedOffReason: hh.pipoHandedOffReason || null,
      chatDeskTag: hh.chatDeskTag || '',
      billablePhoneCount: hh.whatsappOptOut ? 0 : recipients.length,
      internalNotes: scope.actorRole === 'planner' ? hh.internalNotes || '' : '',
      rooms: rooms.map((r: any) => ({
        hotelName: r.hotelName,
        roomNumber: r.roomNumber,
        visibility: r.visibility,
      })),
      members: (hh.members || []).map((m: any) => ({
        memberId: String(m._id),
        fullName: m.fullName,
        ageGroup: m.ageGroup || 'adult',
        dietaryTags: m.dietaryTags || [],
        arrivalCount: (m.travelLegs || []).filter((l: any) => l.direction === 'arrival').length,
      })),
    },
  };
}

/**
 * Preview-Only Write Tool 1: Draft a targeted WhatsApp RSVP/logistics reminder.
 * NEVER queues or sends without explicit confirmWeddingPipoAction(confirmToken).
 */
export async function toolDraftTargetedReminder(
  scope: WeddingPipoActorScope,
  input: {
    householdIds?: string[];
    rsvpStatusFilter?: 'pending' | 'maybe' | 'all';
    ceremonyId?: string;
    functionGroupId?: string;
    side?: 'bride' | 'groom';
    messageTemplate?: string;
    reasonSummary?: string;
  }
) {
  assertEditablePlannerScope(scope);

  const wedding = await getWeddingModelDef()
    .findOne({ _id: scope.weddingId, agencyId: scope.agencyId })
    .select('title coupleNames isDemo functionGroups inviteTiers')
    .lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const weddingGroups = readWeddingFunctionGroups(wedding);
  const rawFg = String(input.functionGroupId || '').trim();
  let resolvedFgId: string | undefined;
  let resolvedFgLabel: string | undefined;
  if (rawFg) {
    if (rawFg === '__unassigned__' || rawFg.toLowerCase() === 'unassigned') {
      resolvedFgId = '__unassigned__';
      resolvedFgLabel = 'Custom / Unassigned';
    } else {
      const matched = weddingGroups.find(
        (g) => g.groupId === rawFg || g.label.toLowerCase().includes(rawFg.toLowerCase())
      );
      resolvedFgId = matched ? matched.groupId : rawFg;
      resolvedFgLabel = matched?.label || rawFg;
    }
  }

  const filter: Record<string, any> = {
    agencyId: scope.agencyId,
    weddingId: scope.weddingId,
    whatsappOptOut: { $ne: true },
    ...buildSideFilter(scope.viewerHostSide),
  };
  if (Array.isArray(input.householdIds) && input.householdIds.length > 0) {
    filter._id = { $in: input.householdIds.filter((id) => Types.ObjectId.isValid(id)) };
  } else if (input.rsvpStatusFilter === 'all') {
    filter.rsvpStatus = { $ne: 'declined' };
  } else {
    filter.rsvpStatus = { $in: ['pending', 'maybe'] };
  }
  if (!scope.viewerHostSide && input.side && ['bride', 'groom'].includes(input.side)) {
    filter.side = { $in: [input.side, 'both'] };
  }
  if (resolvedFgId === '__unassigned__') {
    filter.$and = [
      { $or: [{ functionGroupId: { $exists: false } }, { functionGroupId: null }, { functionGroupId: '' }] },
      { $or: [{ inviteTierId: { $exists: false } }, { inviteTierId: null }, { inviteTierId: '' }] },
    ];
  } else if (resolvedFgId) {
    filter.$and = [
      {
        $or: [
          { functionGroupId: resolvedFgId },
          { functionGroupId: { $in: [null, ''] }, inviteTierId: resolvedFgId },
          { functionGroupId: { $exists: false }, inviteTierId: resolvedFgId },
        ],
      },
    ];
  }

  const households = await getHouseholdModel()
    .find(filter)
    .select('householdName salutation primaryPhoneE164 notifyAllMemberPhones whatsappOptOut members lastInboundAt rsvpStatus')
    .lean();

  const cutoff24h = Date.now() - 24 * 60 * 60 * 1000;
  let billablePhoneCount = 0;
  let free24hCount = 0;
  let utilityTemplateCount = 0;
  const matchedHouseholdIds: string[] = [];
  const sampleFamilies: string[] = [];

  for (const hh of households as any[]) {
    const recipients = resolveHouseholdWhatsAppRecipients(hh);
    if (recipients.length === 0) continue;
    matchedHouseholdIds.push(String(hh._id));
    if (sampleFamilies.length < 5) sampleFamilies.push(hh.householdName);
    const within24h = Boolean(hh.lastInboundAt && new Date(hh.lastInboundAt).getTime() >= cutoff24h);
    billablePhoneCount += recipients.length;
    if (within24h) free24hCount += recipients.length;
    else utilityTemplateCount += recipients.length;
  }

  const coupleName = formatCoupleNames(wedding);
  const messageTemplate =
    String(input.messageTemplate || '').trim() ||
    `Namaste {{salutation}} {{household_name}}! A gentle reminder from ${coupleName}'s hospitality team to confirm your attendance & travel details on your personal invite: {{portal_link}}`;

  const confirmToken = `wedact_${generateUrlToken(16)}`;
  const expiresAtMs = Date.now() + STAGED_ACTION_TTL_SECONDS * 1000;

  const staged: StagedWeddingPipoAction = {
    confirmToken,
    actionType: 'targeted_reminder',
    agencyId: scope.agencyId,
    weddingId: scope.weddingId,
    actorUserId: scope.actorUserId,
    actorRole: scope.actorRole,
    title: `Send WhatsApp reminder to ${matchedHouseholdIds.length} family(ies)`,
    summary:
      input.reasonSummary ||
      `${matchedHouseholdIds.length} households${resolvedFgLabel ? ` (${resolvedFgLabel})` : ''} (${billablePhoneCount} WhatsApp phones: ${free24hCount} free 24h, ${utilityTemplateCount} utility template)`,
    targetCount: billablePhoneCount,
    previewText: messageTemplate,
    expiresAtMs,
    payload: {
      householdIds: matchedHouseholdIds,
      ...(resolvedFgId ? { functionGroupId: resolvedFgId } : {}),
      ceremonyId:
        input.ceremonyId && Types.ObjectId.isValid(input.ceremonyId) ? input.ceremonyId : undefined,
      messageTemplate,
      billablePhoneCount,
      free24hCount,
      utilityTemplateCount,
      sampleFamilies,
    },
  };

  await saveStagedAction(staged);

  return {
    staged: true,
    confirmToken,
    actionType: staged.actionType,
    title: staged.title,
    summary: staged.summary,
    targetCount: billablePhoneCount,
    householdCount: matchedHouseholdIds.length,
    free24hCount,
    utilityTemplateCount,
    sampleFamilies,
    previewText: messageTemplate,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

/**
 * Preview-Only Write Tool 2: Draft appending an internal note / desk tag on a Household.
 */
export async function toolDraftHouseholdNoteUpdate(
  scope: WeddingPipoActorScope,
  input: { householdId?: string; householdQuery?: string; noteToAppend: string; deskTag?: string }
) {
  assertEditablePlannerScope(scope);

  const cleanNote = String(input.noteToAppend || '').trim().slice(0, 400);
  if (!cleanNote) {
    const err: any = new Error('Please provide the note text to save on the household.');
    err.status = 400;
    throw err;
  }

  const lookup = await toolGetHouseholdDetails(scope, {
    householdId: input.householdId,
    queryText: input.householdQuery,
  });
  if (!lookup.found || !lookup.household) {
    const err: any = new Error(
      'Could not find a matching household in this wedding. Specify the exact family name.'
    );
    err.status = 404;
    throw err;
  }

  const confirmToken = `wedact_${generateUrlToken(16)}`;
  const expiresAtMs = Date.now() + STAGED_ACTION_TTL_SECONDS * 1000;
  const cleanDeskTag = input.deskTag ? String(input.deskTag).trim().slice(0, 40) : undefined;

  const staged: StagedWeddingPipoAction = {
    confirmToken,
    actionType: 'household_note',
    agencyId: scope.agencyId,
    weddingId: scope.weddingId,
    actorUserId: scope.actorUserId,
    actorRole: scope.actorRole,
    title: `Save dossier note on ${lookup.household.householdName}`,
    summary: cleanDeskTag
      ? `Append note & tag "${cleanDeskTag}" on ${lookup.household.householdName}`
      : `Append internal note on ${lookup.household.householdName}`,
    targetCount: 1,
    previewText: cleanNote,
    expiresAtMs,
    payload: {
      householdId: lookup.household.householdId,
      householdName: lookup.household.householdName,
      noteToAppend: cleanNote,
      ...(cleanDeskTag ? { deskTag: cleanDeskTag } : {}),
    },
  };

  await saveStagedAction(staged);

  return {
    staged: true,
    confirmToken,
    actionType: staged.actionType,
    title: staged.title,
    summary: staged.summary,
    householdId: lookup.household.householdId,
    householdName: lookup.household.householdName,
    previewText: cleanNote,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

/**
 * Preview-Only Write Tool 3: Draft assigning an unassigned arriving household to a pickup batch.
 */
export async function toolDraftPickupAssignmentSuggestion(
  scope: WeddingPipoActorScope,
  input: { householdId?: string; householdQuery?: string; batchId?: string }
) {
  assertEditablePlannerScope(scope);

  const arrivalsData = await toolListUnassignedArrivals(scope, { limit: 30 });
  if (arrivalsData.unassignedArrivals.length === 0) {
    const err: any = new Error('All arriving guests needing pickup are already assigned to batches.');
    err.status = 400;
    throw err;
  }
  if (arrivalsData.availableBatches.length === 0) {
    const err: any = new Error('No arrival pickup vehicles/batches exist yet. Create a batch first.');
    err.status = 400;
    throw err;
  }

  let chosenArrival = arrivalsData.unassignedArrivals[0];
  if (input.householdId) {
    const match = arrivalsData.unassignedArrivals.find((a) => a.householdId === input.householdId);
    if (match) chosenArrival = match;
  } else if (input.householdQuery) {
    const q = input.householdQuery.trim().toLowerCase();
    const match = arrivalsData.unassignedArrivals.find(
      (a) =>
        a.householdName.toLowerCase().includes(q) || a.memberName.toLowerCase().includes(q)
    );
    if (match) chosenArrival = match;
  }

  let chosenBatch =
    (input.batchId
      ? arrivalsData.availableBatches.find((b) => b.batchId === input.batchId)
      : undefined) ||
    arrivalsData.availableBatches.find((b) => b.remainingCapacity >= 1) ||
    arrivalsData.availableBatches[0];

  const confirmToken = `wedact_${generateUrlToken(16)}`;
  const expiresAtMs = Date.now() + STAGED_ACTION_TTL_SECONDS * 1000;

  const staged: StagedWeddingPipoAction = {
    confirmToken,
    actionType: 'pickup_assignment',
    agencyId: scope.agencyId,
    weddingId: scope.weddingId,
    actorUserId: scope.actorUserId,
    actorRole: scope.actorRole,
    title: `Assign ${chosenArrival.householdName} to ${chosenBatch.batchLabel}`,
    summary: `${chosenArrival.memberName} (${chosenArrival.carrierCode || chosenArrival.mode}) -> ${chosenBatch.vehicleLabel} (${chosenBatch.driverName})`,
    targetCount: 1,
    previewText: `Add ${chosenArrival.householdName} (${chosenArrival.memberName}) into pickup batch "${chosenBatch.batchLabel}" (${chosenBatch.vehicleLabel}).`,
    expiresAtMs,
    payload: {
      householdId: chosenArrival.householdId,
      householdName: chosenArrival.householdName,
      memberName: chosenArrival.memberName,
      batchId: chosenBatch.batchId,
      batchLabel: chosenBatch.batchLabel,
      vehicleLabel: chosenBatch.vehicleLabel,
      driverName: chosenBatch.driverName,
    },
  };

  await saveStagedAction(staged);

  return {
    staged: true,
    confirmToken,
    actionType: staged.actionType,
    title: staged.title,
    summary: staged.summary,
    householdId: chosenArrival.householdId,
    batchId: chosenBatch.batchId,
    previewText: staged.previewText,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

/**
 * Atomically verifies & executes a single-use staged Pipo action token.
 * Rejects replayed tokens, expired tokens, cross-wedding/cross-agency tokens, and read-only actors.
 */
export async function confirmWeddingPipoAction(
  scope: WeddingPipoActorScope,
  confirmToken: string
): Promise<{
  success: boolean;
  actionType: WeddingPipoDraftActionType;
  message: string;
  result: Record<string, any>;
}> {
  assertEditablePlannerScope(scope);

  const cleanToken = String(confirmToken || '').trim();
  if (!cleanToken) {
    const err: any = new Error('Confirmation token is required.');
    err.status = 400;
    throw err;
  }

  const lockKey = `wed_pipo_confirm_lock:${cleanToken}`;
  const lockToken = await acquireLock(lockKey, 15);
  if (!lockToken) {
    const err: any = new Error('Action confirmation already in progress.');
    err.status = 409;
    throw err;
  }

  let staged: StagedWeddingPipoAction | null = null;
  try {
    const redisHit = await cacheGet<StagedWeddingPipoAction>(`wed_pipo_staged:${cleanToken}`).catch(
      () => null
    );
    staged = redisHit || MEMORY_STAGED_ACTIONS.get(cleanToken) || null;

    if (!staged) {
      const err: any = new Error('Confirmation token is invalid, expired, or already used.');
      err.status = 404;
      throw err;
    }

    if (
      staged.agencyId !== scope.agencyId ||
      staged.weddingId !== scope.weddingId ||
      staged.actorUserId !== scope.actorUserId
    ) {
      const err: any = new Error(
        'Forbidden: staged Pipo action does not belong to this wedding or user session.'
      );
      err.status = 403;
      throw err;
    }

    // Consume immediately inside lock before running mutations so double-confirm or replay fails cleanly
    MEMORY_STAGED_ACTIONS.delete(cleanToken);
    await cacheDel(`wed_pipo_staged:${cleanToken}`).catch(() => false);

    if (staged.expiresAtMs <= Date.now()) {
      const err: any = new Error('Confirmation token has expired. Ask Pipo to draft a fresh action.');
      err.status = 410;
      throw err;
    }
  } finally {
    await releaseLock(lockKey, lockToken).catch(() => false);
  }

  if (staged.actionType === 'targeted_reminder') {
    const householdIds: string[] = Array.isArray(staged.payload.householdIds)
      ? staged.payload.householdIds
      : [];
    if (householdIds.length === 0) {
      return {
        success: true,
        actionType: 'targeted_reminder',
        message: 'No eligible WhatsApp recipients remained (all opted out or unlinked).',
        result: { queuedCount: 0, sentCount: 0, simulatedCount: 0 },
      };
    }

    const campaignId = `pipo_${Date.now()}_${generateUrlToken(4)}`;
    const queued = await queueCustomGroupDispatch({
      agencyId: scope.agencyId,
      weddingId: scope.weddingId,
      campaignId,
      campaignTitle: staged.title,
      audienceMode: 'household',
      messageTemplate: staged.payload.messageTemplate,
      householdIds,
      ceremonyId: staged.payload.ceremonyId,
    });

    const dispatched = await dispatchDueWeddingMessageJobs(
      Math.min(100, Math.max(20, householdIds.length * 2)),
      scope.weddingId
    );

    await getActivityLogModel().create({
      agencyId: scope.agencyId,
      weddingId: scope.weddingId,
      actorRole: 'planner',
      actorId: scope.actorUserId,
      actorName: scope.actorName || 'Planner (via Pipo)',
      action: 'pipo.targeted_reminder_sent',
      summary: `Confirmed Pipo reminder: queued ${queued.queuedCount} messages (${dispatched.sentCount} live, ${dispatched.simulatedCount} demo)`,
      entityType: 'campaign',
      entityId: campaignId,
      hostVisible: false,
    }).catch(() => null);

    return {
      success: true,
      actionType: 'targeted_reminder',
      message: `Dispatched reminder to ${queued.queuedCount} target phone(s) (${dispatched.sentCount} sent, ${dispatched.simulatedCount} simulated).`,
      result: { ...queued, ...dispatched, campaignId },
    };
  }

  if (staged.actionType === 'household_note') {
    const Household = getHouseholdModel();
    const hh = await Household.findOne({
      _id: staged.payload.householdId,
      agencyId: scope.agencyId,
      weddingId: scope.weddingId,
    });
    if (!hh) {
      const err: any = new Error('Target household not found.');
      err.status = 404;
      throw err;
    }

    const noteText = String(staged.payload.noteToAppend || '').trim();
    const existingNotes = hh.internalNotes ? String(hh.internalNotes).trim() : '';
    hh.internalNotes = existingNotes ? `${existingNotes}\n${noteText}` : noteText;
    hh.internalChatNotes = hh.internalChatNotes || [];
    hh.internalChatNotes.push({
      _id: new Types.ObjectId(),
      text: noteText,
      authorName: scope.actorName ? `${scope.actorName} (Pipo)` : 'Planner (Pipo)',
      createdAt: new Date(),
    });
    if (staged.payload.deskTag) {
      hh.chatDeskTag = staged.payload.deskTag;
    }
    await hh.save();

    await emitWeddingDomainEvent({
      agencyId: scope.agencyId,
      weddingId: scope.weddingId,
      eventName: 'chat.message_updated',
      audience: 'planner',
      data: { householdId: String(hh._id), source: 'pipo_note' },
      activity: {
        actorRole: 'planner',
        actorId: scope.actorUserId,
        actorName: scope.actorName || 'Planner (via Pipo)',
        summary: `Saved note on ${hh.householdName} via Pipo`,
        entityType: 'household',
        entityId: String(hh._id),
        hostVisible: false,
      },
    }).catch(() => null);

    return {
      success: true,
      actionType: 'household_note',
      message: `Saved note on ${hh.householdName}${staged.payload.deskTag ? ` (desk: ${staged.payload.deskTag})` : ''}.`,
      result: {
        householdId: String(hh._id),
        householdName: hh.householdName,
        internalNotes: hh.internalNotes,
        chatDeskTag: hh.chatDeskTag || '',
      },
    };
  }

  if (staged.actionType === 'pickup_assignment') {
    const out = await assignHouseholdsToTravelBatch({
      agencyId: scope.agencyId,
      weddingId: scope.weddingId,
      batchId: staged.payload.batchId,
      addHouseholdIds: [staged.payload.householdId],
      actorName: scope.actorName || 'Planner (via Pipo)',
    });

    return {
      success: true,
      actionType: 'pickup_assignment',
      message: `Assigned ${staged.payload.householdName} to ${staged.payload.batchLabel} (${staged.payload.vehicleLabel}).`,
      result: {
        batchId: String(out.batch._id),
        batchLabel: out.batch.batchLabel,
        stopCount: out.batch.memberStops?.length || 0,
        ...(out.capacityWarning ? { capacityWarning: out.capacityWarning } : {}),
      },
    };
  }

  const err: any = new Error(`Unsupported staged Pipo action: ${staged.actionType}`);
  err.status = 400;
  throw err;
}
