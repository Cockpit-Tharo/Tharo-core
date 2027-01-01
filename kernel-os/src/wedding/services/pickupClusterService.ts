import { Types } from 'mongoose';
import ExcelJS from 'exceljs';
import { parse as parseCsvSync } from 'csv-parse/sync';
import getHouseholdModel from '../models/Household';
import getTravelBatchModel, { TravelVehicleType } from '../models/TravelBatch';
import getCrewPassModel, { CrewRole } from '../models/CrewPass';
import getCrewSyncReceiptModel from '../models/CrewSyncReceipt';
import getRoomModel from '../models/Room';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import getMessageJobModel from '../models/MessageJob';
import { generateUrlToken, hashWeddingSecret, verifyWeddingSecret } from '../utils/cryptoUtils';
import { normalizeToE164, resolveCountryIso2 } from '../utils/phoneUtils';
import { normalizeNeedsPickup, normalizeRsvpStatus } from '../utils/weddingStatusCanonical';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import {
  dispatchDueWeddingMessageJobs,
  resolveHouseholdWhatsAppRecipients,
  syncHouseholdPrepReminders,
} from './messagingOrchestrator';

/**
 * Computes the two Slice 2.4 Pickup Queues (`readyToCluster` vs `flightDetailsPending`)
 * strictly from `needsPickup === 'yes'` households (and legacy non-local households with travel legs).
 */
export async function getPickupQueuesForWedding(input: {
  agencyId: string;
  weddingId: string;
  direction?: 'arrival' | 'departure';
}) {
  const direction: 'arrival' | 'departure' = input.direction === 'departure' ? 'departure' : 'arrival';
  const households = await getHouseholdModel()
    .find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      rsvpStatus: { $in: ['confirmed', 'partial', 'pending', 'maybe'] },
    })
    .select(
      'householdName salutation primaryPhoneE164 side guestOrigin rsvpStatus needsPickup whatsappOptOut members'
    )
    .lean();

  const readyToCluster: Array<{
    householdId: string;
    householdName: string;
    primaryPhoneE164: string;
    side: string;
    guestOrigin: string;
    memberCount: number;
    memberId: string;
    memberName: string;
    travelLegId: string;
    mode: string;
    carrierCode?: string;
    scheduledTime: string;
    terminalOrStation?: string;
    originCity?: string;
  }> = [];

  const flightDetailsPending: Array<{
    householdId: string;
    householdName: string;
    primaryPhoneE164: string;
    side: string;
    guestOrigin: string;
    memberCount: number;
    rsvpStatus: string;
    whatsappOptOut: boolean;
  }> = [];

  for (const hh of households) {
    if (hh.needsPickup === 'self_arranged' || hh.needsPickup === 'not_needed') continue;
    let hasAnyLegForDirection = false;
    let hasUnbatchedTimestamp = false;
    const seenLegSignatures = new Set<string>();
    for (const m of hh.members || []) {
      for (const leg of m.travelLegs || []) {
        if (leg.direction !== direction) continue;
        const targetTime =
          direction === 'departure'
            ? leg.departureTime || leg.arrivalTime
            : leg.arrivalTime || leg.departureTime;
        if (targetTime) {
          hasAnyLegForDirection = true;
          if (!leg.batchId) {
            hasUnbatchedTimestamp = true;
            const iso = new Date(targetTime).toISOString();
            const sig = `${leg.mode || 'flight'}:${String(leg.carrierCode || '').trim().toLowerCase()}:${iso.slice(0, 16)}`;
            if (seenLegSignatures.has(sig)) continue;
            seenLegSignatures.add(sig);
            readyToCluster.push({
              householdId: String(hh._id),
              householdName: hh.householdName,
              primaryPhoneE164: hh.primaryPhoneE164,
              side: hh.side,
              guestOrigin: hh.guestOrigin || 'outstation',
              memberCount: (hh.members || []).length || 1,
              memberId: String(m._id),
              memberName: m.fullName,
              travelLegId: String(leg._id),
              mode: leg.mode || 'flight',
              carrierCode: leg.carrierCode,
              scheduledTime: iso,
              terminalOrStation: leg.terminalOrStation,
              originCity: leg.originCity,
            });
          }
        }
      }
    }

    if (hh.needsPickup === 'yes' && !hasAnyLegForDirection && !hasUnbatchedTimestamp) {
      flightDetailsPending.push({
        householdId: String(hh._id),
        householdName: hh.householdName,
        primaryPhoneE164: hh.primaryPhoneE164,
        side: hh.side,
        guestOrigin: hh.guestOrigin || 'outstation',
        memberCount: (hh.members || []).length || 1,
        rsvpStatus: hh.rsvpStatus,
        whatsappOptOut: Boolean(hh.whatsappOptOut),
      });
    }
  }

  readyToCluster.sort((a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime());
  return { direction, readyToCluster, flightDetailsPending };
}

/**
 * Full Vehicle & Driver CRUD (`POST /pickups` or `/pickup-batches`).
 */
export async function createManualTravelBatch(input: {
  agencyId: string;
  weddingId: string;
  batchLabel?: string;
  direction?: 'arrival' | 'departure';
  mode?: 'flight' | 'train' | 'bus' | 'road';
  vehicleType?: TravelVehicleType;
  vehicleLabel: string;
  vehiclePlate?: string;
  capacity?: number;
  driverName?: string;
  driverPhoneE164?: string;
  pickupGate?: string;
  notes?: string;
  windowStart?: string | Date;
  windowEnd?: string | Date;
  householdIds?: string[];
  actorName: string;
}) {
  const TravelBatch = getTravelBatchModel();
  const Household = getHouseholdModel();
  const direction: 'arrival' | 'departure' = input.direction === 'departure' ? 'departure' : 'arrival';
  const mode: 'flight' | 'train' | 'bus' | 'road' =
    input.mode === 'train' || input.mode === 'bus' || input.mode === 'road' ? input.mode : 'flight';
  const vehicleType: TravelVehicleType = [
    'sedan',
    'suv',
    'tempo_traveller',
    'bus',
    'coach',
    'other',
  ].includes(String(input.vehicleType || ''))
    ? (input.vehicleType as TravelVehicleType)
    : 'suv';
  let defaultStart = new Date();
  if (!input.windowStart) {
    const wed = await getWeddingModelDef()
      .findById(input.weddingId)
      .select('startDate')
      .lean();
    if (wed?.startDate && !Number.isNaN(new Date(wed.startDate).getTime())) {
      defaultStart = new Date(wed.startDate);
    }
  }
  const start = input.windowStart ? new Date(input.windowStart) : defaultStart;
  const end = input.windowEnd ? new Date(input.windowEnd) : new Date(start.getTime() + 45 * 60 * 1000);
  const driverPhoneClean = input.driverPhoneE164
    ? normalizeToE164(String(input.driverPhoneE164), 'IN') || String(input.driverPhoneE164).trim()
    : '';
  const vehicleLabel = String(input.vehicleLabel || '').trim() || 'Wedding Cab';

  const batch = await TravelBatch.create({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    batchLabel: String(input.batchLabel || '').trim() || `${vehicleLabel} · ${direction === 'departure' ? 'Drop-Off' : 'Pickup'}`,
    direction,
    mode,
    vehicleType,
    vehicleLabel,
    vehiclePlate: input.vehiclePlate ? String(input.vehiclePlate).trim().toUpperCase() : undefined,
    capacity: Math.max(
      1,
      Math.min(
        100,
        Number(
          input.capacity ||
            (vehicleType === 'tempo_traveller'
              ? 12
              : vehicleType === 'bus'
              ? 32
              : vehicleType === 'coach'
              ? 40
              : vehicleType === 'suv' || vehicleType === 'other'
              ? 6
              : 4)
        )
      )
    ),
    driverName: String(input.driverName || '').trim() || 'Unassigned Driver',
    driverPhoneE164: driverPhoneClean,
    pickupGate: String(input.pickupGate || '').trim() || (direction === 'departure' ? 'Hotel Main Porch' : 'Airport Arrival Gate'),
    notes: input.notes ? String(input.notes).trim().slice(0, 300) : undefined,
    windowStart: start,
    windowEnd: end,
    memberStops: [],
    status: 'scheduled',
  });

  let finalBatch: any = batch;
  if (Array.isArray(input.householdIds) && input.householdIds.length > 0) {
    await assignHouseholdsToTravelBatch({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      batchId: String(batch._id),
      addHouseholdIds: input.householdIds,
      actorName: input.actorName,
      skipVersionIncrement: true,
    });
    const refreshed = await TravelBatch.findById(batch._id);
    if (refreshed) finalBatch = refreshed;
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'pickup.updated',
    audience: 'all',
    data: { batchId: String(batch._id), action: 'created', direction },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: `Added vehicle "${batch.vehicleLabel}" (${batch.driverName})`,
      entityType: 'travel_batch',
      entityId: String(batch._id),
      hostVisible: true,
    },
  });

  return { batch: finalBatch };
}

/**
 * Updates vehicle/driver metadata and/or assigns/removes households cleanly on a TravelBatch.
 */
export async function assignHouseholdsToTravelBatch(input: {
  agencyId: string;
  weddingId: string;
  batchId: string;
  direction?: 'arrival' | 'departure';
  batchLabel?: string;
  vehicleType?: TravelVehicleType;
  vehicleLabel?: string;
  vehiclePlate?: string;
  capacity?: number;
  driverName?: string;
  driverPhoneE164?: string;
  pickupGate?: string;
  notes?: string;
  windowStart?: string | Date;
  windowEnd?: string | Date;
  status?: 'scheduled' | 'en_route' | 'picked_up' | 'dropped';
  addHouseholdIds?: string[];
  targetMemberId?: string;
  removeHouseholdIds?: string[];
  actorName: string;
  skipVersionIncrement?: boolean;
}) {
  const TravelBatch = getTravelBatchModel();
  const Household = getHouseholdModel();
  const batch = await TravelBatch.findOne({
    _id: input.batchId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  });
  if (!batch) {
    const err: any = new Error('Vehicle / pickup batch not found.');
    err.status = 404;
    throw err;
  }

  const prevBatchDirection = batch.direction;
  if (input.direction && (input.direction === 'arrival' || input.direction === 'departure')) {
    batch.direction = input.direction;
  }
  const directionChanged = input.direction !== undefined && batch.direction !== prevBatchDirection;
  if (directionChanged) {
    // Clear leg batchId pointers in old direction and reset stops to match new direction cleanly
    const stopHhIds = Array.from(
      new Set((batch.memberStops || []).map((s) => s.householdId).filter(Boolean))
    );
    if (stopHhIds.length > 0) {
      await Household.updateMany(
        { _id: { $in: stopHhIds }, agencyId: input.agencyId, weddingId: input.weddingId },
        { $set: { 'members.$[].travelLegs.$[leg].batchId': null } },
        { arrayFilters: [{ 'leg.batchId': batch._id }] }
      );
      batch.memberStops = [];
      if (!Array.isArray(input.addHouseholdIds) || input.addHouseholdIds.length === 0) {
        input.addHouseholdIds = stopHhIds.map(String);
      }
    }
  }
  if (input.batchLabel !== undefined && String(input.batchLabel).trim()) batch.batchLabel = String(input.batchLabel).trim();
  if (input.vehicleType && ['sedan', 'suv', 'tempo_traveller', 'bus', 'coach', 'other'].includes(input.vehicleType)) {
    batch.vehicleType = input.vehicleType;
  }
  if (input.vehicleLabel !== undefined && String(input.vehicleLabel).trim()) batch.vehicleLabel = String(input.vehicleLabel).trim();
  if (input.vehiclePlate !== undefined) batch.vehiclePlate = String(input.vehiclePlate).trim().toUpperCase() || undefined;
  if (input.capacity !== undefined && Number.isFinite(Number(input.capacity))) {
    batch.capacity = Math.max(1, Math.min(100, Number(input.capacity)));
  }
  if (input.driverName !== undefined) batch.driverName = String(input.driverName).trim() || 'Unassigned Driver';
  if (input.driverPhoneE164 !== undefined) {
    batch.driverPhoneE164 = input.driverPhoneE164
      ? normalizeToE164(String(input.driverPhoneE164), 'IN') || String(input.driverPhoneE164).trim()
      : '';
  }
  if (input.pickupGate !== undefined) batch.pickupGate = String(input.pickupGate).trim();
  if (input.notes !== undefined) batch.notes = String(input.notes).trim().slice(0, 300) || undefined;
  if (input.windowStart) batch.windowStart = new Date(input.windowStart);
  if (input.windowEnd) batch.windowEnd = new Date(input.windowEnd);
  if (input.status && ['scheduled', 'en_route', 'picked_up', 'dropped'].includes(input.status)) {
    batch.status = input.status;
  }

  // Remove households
  if (Array.isArray(input.removeHouseholdIds) && input.removeHouseholdIds.length > 0) {
    const removeSet = new Set(input.removeHouseholdIds.map(String));
    batch.memberStops = (batch.memberStops || []).filter((s) => !removeSet.has(String(s.householdId)));
    await Household.updateMany(
      {
        _id: { $in: input.removeHouseholdIds.filter((id) => Types.ObjectId.isValid(id)) },
        agencyId: input.agencyId,
        weddingId: input.weddingId,
      },
      { $set: { 'members.$[].travelLegs.$[leg].batchId': null } },
      { arrayFilters: [{ 'leg.batchId': batch._id }] }
    );
  }

  // Add households (atomically pull from any prior same-direction batch so double-booking is impossible)
  if (Array.isArray(input.addHouseholdIds) && input.addHouseholdIds.length > 0) {
    const validIds = input.addHouseholdIds.filter((id) => Types.ObjectId.isValid(id));
    const hhs = await Household.find({
      _id: { $in: validIds },
      agencyId: input.agencyId,
      weddingId: input.weddingId,
    });
    for (const hh of hhs) {
      const members = Array.isArray(hh.members) ? hh.members : [];
      if (members.length === 0) continue;

      const scopedMemberId =
        input.targetMemberId && members.some((m) => String(m._id) === String(input.targetMemberId))
          ? String(input.targetMemberId)
          : null;

      // Remove prior same-direction batch assignments for this household (or target member) first
      const priorBatches = await TravelBatch.find({
        _id: { $ne: batch._id },
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        direction: batch.direction,
        'memberStops.householdId': hh._id,
      });
      for (const priorBatch of priorBatches) {
        const beforeCount = (priorBatch.memberStops || []).length;
        priorBatch.memberStops = (priorBatch.memberStops || []).filter((s) => {
          if (String(s.householdId) !== String(hh._id)) return true;
          if (scopedMemberId) return String(s.memberId) !== scopedMemberId;
          return false;
        });
        if (priorBatch.memberStops.length !== beforeCount) {
          priorBatch.version += 1;
          await priorBatch.save();
        }
      }

      let clearedOtherLegs = false;
      for (const m of members) {
        if (scopedMemberId && String(m._id) !== scopedMemberId) continue;
        for (const l of m.travelLegs || []) {
          if (
            l.direction === batch.direction &&
            l.batchId &&
            String(l.batchId) !== String(batch._id)
          ) {
            l.batchId = null;
            clearedOtherLegs = true;
          }
        }
      }

      const memberLegsToBind: Array<{ member: any; leg: any; paxCount: number }> = [];
      for (const m of members) {
        if (scopedMemberId && String(m._id) !== scopedMemberId) continue;
        const matchingUnbatched = (m.travelLegs || []).filter(
          (l: any) => l.direction === batch.direction && !l.batchId
        );
        for (const l of matchingUnbatched) {
          memberLegsToBind.push({ member: m, leg: l, paxCount: 1 });
        }
      }

      if (memberLegsToBind.length > 0) {
        let modifiedHh = clearedOtherLegs;
        for (const item of memberLegsToBind) {
          const stopExists = (batch.memberStops || []).some(
            (s) =>
              String(s.householdId) === String(hh._id) &&
              String(s.travelLegId) === String(item.leg._id)
          );
          if (stopExists) continue;
          item.leg.batchId = batch._id as Types.ObjectId;
          modifiedHh = true;
          batch.memberStops.push({
            householdId: hh._id as Types.ObjectId,
            memberId: item.member._id as Types.ObjectId,
            travelLegId: item.leg._id as Types.ObjectId,
            memberName: item.member.fullName,
            householdName: hh.householdName,
            paxCount:
              !scopedMemberId && memberLegsToBind.length === 1 ? Math.max(1, members.length) : 1,
            arrivalTime: item.leg.arrivalTime || item.leg.departureTime || batch.windowStart,
          });
        }
        if (modifiedHh) await hh.save();
        continue;
      }

      const existingStop = (batch.memberStops || []).some((s) =>
        scopedMemberId
          ? String(s.householdId) === String(hh._id) && String(s.memberId) === scopedMemberId
          : String(s.householdId) === String(hh._id)
      );
      if (existingStop) {
        if (clearedOtherLegs) await hh.save();
        continue;
      }
      const primaryMember =
        (scopedMemberId ? members.find((m) => String(m._id) === scopedMemberId) : null) || members[0];
      let matchingLeg = (primaryMember.travelLegs || []).find((l) => l.direction === batch.direction);
      if (!matchingLeg) {
        const newLegId = new Types.ObjectId();
        primaryMember.travelLegs.push({
          _id: newLegId,
          direction: batch.direction,
          mode: batch.mode || 'flight',
          ...(batch.direction === 'departure'
            ? { departureTime: batch.windowStart }
            : { arrivalTime: batch.windowStart }),
          batchId: batch._id as Types.ObjectId,
          pickupStatus: 'pending',
        });
        matchingLeg = primaryMember.travelLegs[primaryMember.travelLegs.length - 1];
      } else {
        matchingLeg.batchId = batch._id as Types.ObjectId;
      }
      await hh.save();
      batch.memberStops.push({
        householdId: hh._id as Types.ObjectId,
        memberId: primaryMember._id as Types.ObjectId,
        travelLegId: matchingLeg._id as Types.ObjectId,
        memberName: primaryMember.fullName,
        householdName: hh.householdName,
        paxCount: scopedMemberId ? 1 : Math.max(1, members.length),
        arrivalTime: matchingLeg.arrivalTime || matchingLeg.departureTime || batch.windowStart,
      });
    }
  }

  if (!input.skipVersionIncrement) {
    batch.version += 1;
  }
  await batch.save();

  const totalPax = (batch.memberStops || []).reduce(
    (sum, s) => sum + Math.max(1, Number(s.paxCount || 1)),
    0
  );
  const fallbackCap = batch.vehicleType === 'sedan' ? 4 : 6;
  const capacityWarning =
    totalPax > (batch.capacity || fallbackCap)
      ? `Assigned ${totalPax} passengers exceeds vehicle capacity (${batch.capacity || fallbackCap}).`
      : undefined;

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'pickup.updated',
    audience: 'all',
    data: { batchId: String(batch._id), status: batch.status, direction: batch.direction },
    dispatchOutboundWebhooks: false,
  });

  return { batch, ...(capacityWarning ? { capacityWarning } : {}) };
}

/**
 * Deletes a TravelBatch cleanly and releases any linked travel legs back to `batchId: null`.
 */
export async function deleteTravelBatch(input: {
  agencyId: string;
  weddingId: string;
  batchId: string;
  actorName: string;
}) {
  const TravelBatch = getTravelBatchModel();
  const batch = await TravelBatch.findOneAndDelete({
    _id: input.batchId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  });
  if (!batch) {
    const err: any = new Error('Vehicle / pickup batch not found.');
    err.status = 404;
    throw err;
  }

  await getHouseholdModel().updateMany(
    { agencyId: input.agencyId, weddingId: input.weddingId },
    { $set: { 'members.$[].travelLegs.$[leg].batchId': null } },
    { arrayFilters: [{ 'leg.batchId': batch._id }] }
  );

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'pickup.updated',
    audience: 'all',
    data: { batchId: String(batch._id), action: 'deleted', direction: batch.direction },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: `Removed vehicle "${batch.vehicleLabel}"`,
      entityType: 'travel_batch',
      entityId: String(batch._id),
      hostVisible: true,
    },
  });

  return { deleted: true, batchId: String(batch._id) };
}

/**
 * Planner manual status update for a pickup or departure shuttle batch.
 */
export async function updateTravelBatchStatus(input: {
  agencyId: string;
  weddingId: string;
  batchId: string;
  status: 'scheduled' | 'en_route' | 'picked_up' | 'dropped' | 'reached_hotel' | 'completed';
  driverName?: string;
  driverPhoneE164?: string;
  vehicleLabel?: string;
  pickupGate?: string;
  actorName: string;
}) {
  const TravelBatch = getTravelBatchModel();
  const batch = await TravelBatch.findOne({
    _id: input.batchId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!batch) {
    const err: any = new Error('Shuttle batch not found.');
    err.status = 404;
    throw err;
  }

  const normalizedBatchStatus: 'scheduled' | 'en_route' | 'picked_up' | 'dropped' =
    input.status === 'dropped' || input.status === 'reached_hotel' || input.status === 'completed'
      ? 'dropped'
      : input.status === 'picked_up'
      ? 'picked_up'
      : input.status === 'en_route'
      ? 'en_route'
      : 'scheduled';

  batch.status = normalizedBatchStatus;
  if (input.driverName !== undefined) batch.driverName = String(input.driverName).trim();
  if (input.driverPhoneE164 !== undefined) {
    batch.driverPhoneE164 = normalizeToE164(String(input.driverPhoneE164), 'IN') || batch.driverPhoneE164;
  }
  if (input.vehicleLabel !== undefined) batch.vehicleLabel = String(input.vehicleLabel).trim();
  if (input.pickupGate !== undefined) batch.pickupGate = String(input.pickupGate).trim();
  batch.version += 1;
  await batch.save();

  const Household = getHouseholdModel();
  const legStatus: 'pending' | 'picked_up' | 'dropped' =
    normalizedBatchStatus === 'dropped'
      ? 'dropped'
      : normalizedBatchStatus === 'picked_up'
      ? 'picked_up'
      : 'pending';

  for (const stop of batch.memberStops || []) {
    await Household.updateOne(
      {
        _id: stop.householdId,
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        'members._id': stop.memberId,
      },
      { $set: { 'members.$.travelLegs.$[leg].pickupStatus': legStatus } },
      { arrayFilters: [{ 'leg._id': stop.travelLegId }] }
    );
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'pickup.updated',
    audience: 'all',
    data: { batchId: String(batch._id), status: batch.status, direction: batch.direction },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: `Updated "${batch.batchLabel}" status to ${batch.status.replace(/_/g, ' ')}`,
      entityType: 'travel_batch',
      entityId: String(batch._id),
      hostVisible: true,
    },
  });

  return { batch };
}

export interface GuestTravelManifestRow {
  rowKey: string;
  householdId: string;
  householdName: string;
  salutation: string;
  primaryPhoneE164: string;
  side: string;
  guestOrigin: string;
  rsvpStatus: 'confirmed' | 'pending' | 'declined';
  needsPickup: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  pickupBucket: 'confirmed' | 'pending' | 'declined';
  bucketReason:
    | 'assigned'
    | 'ready_to_assign'
    | 'flight_details_pending'
    | 'pickup_intent_pending'
    | 'rsvp_pending'
    | 'self_arranged'
    | 'not_needed'
    | 'rsvp_declined';
  direction: 'arrival' | 'departure';
  partyCount: number;
  memberId?: string;
  memberName?: string;
  isSplitMemberLeg: boolean;
  travelLegId?: string;
  hasTravelTiming: boolean;
  mode?: string;
  carrierCode?: string;
  scheduledTime?: string;
  originCity?: string;
  destinationCity?: string;
  terminalOrStation?: string;
  pnrOrBookingRef?: string;
  pickupStatus?: string;
  assignedBatchId?: string | null;
  assignedVehicleLabel?: string | null;
  assignedDriverName?: string | null;
  assignedDriverPhoneE164?: string | null;
  assignedBatchStatus?: string | null;
  ticketAttachmentsCount: number;
  ocrPendingCount: number;
  whatsappOptOut: boolean;
  oppositeDirectionSummary?: {
    hasTiming: boolean;
    carrierCode?: string;
    scheduledTime?: string;
  };
  members: Array<{ _id: string; fullName: string }>;
  allLegs: Array<{
    _id: string;
    memberId: string;
    memberName: string;
    direction: 'arrival' | 'departure';
    mode: string;
    carrierCode?: string;
    arrivalTime?: string;
    departureTime?: string;
    originCity?: string;
    destinationCity?: string;
    terminalOrStation?: string;
    batchId?: string | null;
    pickupStatus?: string;
  }>;
}

/**
 * Unified Guest Travel Manifest for `Pickups & Vehicles -> Guest Travel Details`.
 * Surfaces ALL families (travel updated + timing pending + self-arranged + declined)
 * in normalized 3-state RSVP + 3-bucket Pickup readiness, ordered earliest arrival/departure first.
 */
export async function getUnifiedGuestTravelManifest(input: {
  agencyId: string;
  weddingId: string;
  direction?: 'arrival' | 'departure';
}): Promise<{
  direction: 'arrival' | 'departure';
  rows: GuestTravelManifestRow[];
  counts: {
    total: number;
    confirmed: number;
    pending: number;
    declined: number;
    readyToAssign: number;
    assigned: number;
    detailsMissing: number;
  };
}> {
  const direction: 'arrival' | 'departure' = input.direction === 'departure' ? 'departure' : 'arrival';
  const oppositeDir: 'arrival' | 'departure' = direction === 'departure' ? 'arrival' : 'departure';

  const [households, batches] = await Promise.all([
    getHouseholdModel()
      .find({ agencyId: input.agencyId, weddingId: input.weddingId })
      .select(
        'householdName salutation primaryPhoneE164 side guestOrigin rsvpStatus needsPickup whatsappOptOut ticketAttachments ocrReviewQueue members'
      )
      .lean(),
    getTravelBatchModel()
      .find({ agencyId: input.agencyId, weddingId: input.weddingId, direction })
      .select('_id vehicleLabel batchLabel driverName driverPhoneE164 status')
      .lean(),
  ]);

  const batchById = new Map<string, any>(batches.map((b: any) => [String(b._id), b]));
  const rows: GuestTravelManifestRow[] = [];

  for (const hh of households as any[]) {
    const rsvpStatus = normalizeRsvpStatus(hh.rsvpStatus);
    const needsPickup = normalizeNeedsPickup(hh.needsPickup);
    const members = Array.isArray(hh.members) ? hh.members : [];
    const partyCount = Math.max(1, members.length);
    const ticketAttachmentsCount = Array.isArray(hh.ticketAttachments) ? hh.ticketAttachments.length : 0;
    const ocrPendingCount = Array.isArray(hh.ocrReviewQueue)
      ? hh.ocrReviewQueue.filter((q: any) => q?.kind === 'travel_ticket' && q?.status === 'needs_review').length
      : 0;

    const allLegs: GuestTravelManifestRow['allLegs'] = [];
    const dirLegs: Array<{ member: any; leg: any; targetTime?: string }> = [];
    let oppLegSummary: { hasTiming: boolean; carrierCode?: string; scheduledTime?: string } | undefined;

    for (const m of members) {
      for (const leg of m.travelLegs || []) {
        const legDir = leg.direction === 'departure' ? 'departure' : 'arrival';
        const arrIso = leg.arrivalTime && !Number.isNaN(new Date(leg.arrivalTime).getTime())
          ? new Date(leg.arrivalTime).toISOString()
          : undefined;
        const depIso = leg.departureTime && !Number.isNaN(new Date(leg.departureTime).getTime())
          ? new Date(leg.departureTime).toISOString()
          : undefined;
        allLegs.push({
          _id: String(leg._id),
          memberId: String(m._id),
          memberName: m.fullName,
          direction: legDir,
          mode: leg.mode || 'flight',
          carrierCode: leg.carrierCode || undefined,
          arrivalTime: arrIso,
          departureTime: depIso,
          originCity: leg.originCity || undefined,
          destinationCity: leg.destinationCity || undefined,
          terminalOrStation: leg.terminalOrStation || undefined,
          batchId: leg.batchId ? String(leg.batchId) : null,
          pickupStatus: leg.pickupStatus || 'pending',
        });
        const targetIso = legDir === 'departure' ? depIso || arrIso : arrIso || depIso;
        if (legDir === direction && (targetIso || leg.batchId || leg.carrierCode)) {
          dirLegs.push({ member: m, leg, targetTime: targetIso });
        } else if (legDir === oppositeDir && !oppLegSummary && (targetIso || leg.carrierCode)) {
          oppLegSummary = {
            hasTiming: Boolean(targetIso),
            carrierCode: leg.carrierCode || undefined,
            scheduledTime: targetIso,
          };
        }
      }
    }

    // Deduplicate identical shared family flights; emit split sub-rows only for genuinely different member legs
    const uniqueDirEntries: Array<{ member: any; leg: any; targetTime?: string; countInGroup: number }> = [];
    const sigIdx = new Map<string, number>();
    for (const entry of dirLegs) {
      const sig = `${entry.leg.mode || 'flight'}:${String(entry.leg.carrierCode || '').trim().toLowerCase()}:${String(entry.targetTime || '').slice(0, 16)}:${String(entry.leg.batchId || '')}`;
      const existingPos = sigIdx.get(sig);
      if (existingPos === undefined) {
        sigIdx.set(sig, uniqueDirEntries.length);
        uniqueDirEntries.push({ ...entry, countInGroup: 1 });
      } else {
        uniqueDirEntries[existingPos].countInGroup += 1;
      }
    }

    const resolveBucket = (
      hasTiming: boolean,
      hasAssignedBatch: boolean
    ): {
      pickupBucket: GuestTravelManifestRow['pickupBucket'];
      bucketReason: GuestTravelManifestRow['bucketReason'];
    } => {
      if (rsvpStatus === 'declined') {
        return { pickupBucket: 'declined', bucketReason: 'rsvp_declined' };
      }
      if (needsPickup === 'self_arranged') {
        return { pickupBucket: 'declined', bucketReason: 'self_arranged' };
      }
      if (needsPickup === 'not_needed') {
        return { pickupBucket: 'declined', bucketReason: 'not_needed' };
      }
      if (hasAssignedBatch) {
        return { pickupBucket: 'confirmed', bucketReason: 'assigned' };
      }
      if (rsvpStatus === 'confirmed' && hasTiming) {
        return { pickupBucket: 'confirmed', bucketReason: 'ready_to_assign' };
      }
      if (needsPickup === 'yes') {
        return { pickupBucket: 'pending', bucketReason: 'flight_details_pending' };
      }
      if (rsvpStatus === 'pending') {
        return { pickupBucket: 'pending', bucketReason: 'rsvp_pending' };
      }
      return { pickupBucket: 'pending', bucketReason: 'pickup_intent_pending' };
    };

    const baseRow = {
      householdId: String(hh._id),
      householdName: hh.householdName,
      salutation: hh.salutation || '',
      primaryPhoneE164: hh.primaryPhoneE164 || '',
      side: hh.side || 'common',
      guestOrigin: hh.guestOrigin || 'outstation',
      rsvpStatus,
      needsPickup,
      direction,
      ticketAttachmentsCount,
      ocrPendingCount,
      whatsappOptOut: Boolean(hh.whatsappOptOut),
      oppositeDirectionSummary: oppLegSummary,
      members: members.map((m: any) => ({ _id: String(m._id), fullName: m.fullName })),
      allLegs,
    };

    if (uniqueDirEntries.length === 0) {
      const statusPair = resolveBucket(false, false);
      rows.push({
        ...baseRow,
        ...statusPair,
        rowKey: String(hh._id),
        partyCount,
        isSplitMemberLeg: false,
        hasTravelTiming: false,
        assignedBatchId: null,
      });
    } else {
      const isSplit = uniqueDirEntries.length > 1;
      uniqueDirEntries.forEach((entry, idx) => {
        const leg = entry.leg;
        const batch = leg.batchId ? batchById.get(String(leg.batchId)) : null;
        const hasTiming = Boolean(entry.targetTime);
        const hasAssigned = Boolean(batch);
        const statusPair = resolveBucket(hasTiming, hasAssigned);
        rows.push({
          ...baseRow,
          ...statusPair,
          rowKey: isSplit ? `${String(hh._id)}:${String(leg._id)}` : String(hh._id),
          partyCount: isSplit ? entry.countInGroup : partyCount,
          memberId: isSplit ? String(entry.member._id) : undefined,
          memberName: isSplit ? entry.member.fullName : undefined,
          isSplitMemberLeg: isSplit,
          travelLegId: String(leg._id),
          hasTravelTiming: hasTiming,
          mode: leg.mode || 'flight',
          carrierCode: leg.carrierCode || undefined,
          scheduledTime: entry.targetTime,
          originCity: leg.originCity || undefined,
          destinationCity: leg.destinationCity || undefined,
          terminalOrStation: leg.terminalOrStation || undefined,
          pnrOrBookingRef: leg.pnrOrBookingRef || undefined,
          pickupStatus: leg.pickupStatus || 'pending',
          assignedBatchId: batch ? String(batch._id) : null,
          assignedVehicleLabel: batch ? batch.vehicleLabel || batch.batchLabel : null,
          assignedDriverName: batch ? batch.driverName : null,
          assignedDriverPhoneE164: batch ? batch.driverPhoneE164 : null,
          assignedBatchStatus: batch ? batch.status : null,
        });
      });
    }
  }

  const bucketRank: Record<GuestTravelManifestRow['pickupBucket'], number> = {
    confirmed: 0,
    pending: 1,
    declined: 2,
  };
  rows.sort((a, b) => {
    if (a.hasTravelTiming && b.hasTravelTiming && a.scheduledTime && b.scheduledTime) {
      const diff = new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime();
      if (diff !== 0) return diff;
    } else if (a.hasTravelTiming !== b.hasTravelTiming) {
      return a.hasTravelTiming ? -1 : 1;
    }
    const br = bucketRank[a.pickupBucket] - bucketRank[b.pickupBucket];
    if (br !== 0) return br;
    return a.householdName.localeCompare(b.householdName);
  });

  const counts = {
    total: rows.length,
    confirmed: rows.filter((r) => r.pickupBucket === 'confirmed').length,
    pending: rows.filter((r) => r.pickupBucket === 'pending').length,
    declined: rows.filter((r) => r.pickupBucket === 'declined').length,
    readyToAssign: rows.filter((r) => r.bucketReason === 'ready_to_assign').length,
    assigned: rows.filter((r) => r.bucketReason === 'assigned').length,
    detailsMissing: rows.filter((r) => r.pickupBucket === 'pending' && r.rsvpStatus !== 'declined').length,
  };

  return { direction, rows, counts };
}

/**
 * Planner manual travel edit (`PATCH /pickups` or `/households/:householdId/travel`).
 * Preserves assigned `batchId` when updating an existing leg cleanly.
 */
export async function updateHouseholdTravelByPlanner(input: {
  agencyId: string;
  weddingId: string;
  householdId: string;
  needsPickup?: 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
  arrivalLeg?: {
    mode?: 'flight' | 'train' | 'bus' | 'road';
    carrierCode?: string;
    arrivalTime?: string | null;
    originCity?: string;
    terminalOrStation?: string;
  } | null;
  departureLeg?: {
    mode?: 'flight' | 'train' | 'bus' | 'road';
    carrierCode?: string;
    departureTime?: string | null;
    destinationCity?: string;
    terminalOrStation?: string;
  } | null;
  actorName: string;
}) {
  const Household = getHouseholdModel();
  const hh = await Household.findOne({
    _id: input.householdId,
    agencyId: input.agencyId,
    weddingId: input.weddingId,
  });
  if (!hh) {
    const err: any = new Error('Household not found.');
    err.status = 404;
    throw err;
  }

  if (input.needsPickup && ['unknown', 'yes', 'self_arranged', 'not_needed'].includes(input.needsPickup)) {
    hh.needsPickup = input.needsPickup;
  }

  const members = Array.isArray(hh.members) ? hh.members : [];
  if (members.length > 0) {
    const primary = members.find((m: any) => m.isPrimary) || members[0];
    if (!Array.isArray(primary.travelLegs)) primary.travelLegs = [];

    const parseDateOpt = (raw?: string | null): Date | undefined => {
      if (!raw) return undefined;
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? undefined : d;
    };

    if (input.arrivalLeg !== undefined) {
      if (input.arrivalLeg === null) {
        for (const m of members) {
          m.travelLegs = (m.travelLegs || []).filter((l: any) => l.direction !== 'arrival');
        }
        const orphanBatches = await getTravelBatchModel().find({
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          direction: 'arrival',
          'memberStops.householdId': hh._id,
        });
        for (const ob of orphanBatches) {
          const prevLen = (ob.memberStops || []).length;
          ob.memberStops = (ob.memberStops || []).filter(
            (s: any) => String(s.householdId) !== String(hh._id)
          );
          if (ob.memberStops.length !== prevLen) {
            ob.version += 1;
            await ob.save();
          }
        }
      } else {
        const existingArr = primary.travelLegs.find((l: any) => l.direction === 'arrival');
        const nextMode = (['flight', 'train', 'bus', 'road'].includes(String(input.arrivalLeg.mode || ''))
          ? input.arrivalLeg.mode
          : existingArr?.mode || 'flight') as 'flight' | 'train' | 'bus' | 'road';
        const nextTime = parseDateOpt(input.arrivalLeg.arrivalTime);
        if (existingArr) {
          existingArr.mode = nextMode;
          existingArr.carrierCode = input.arrivalLeg.carrierCode?.trim() || undefined;
          existingArr.arrivalTime = nextTime;
          existingArr.originCity = input.arrivalLeg.originCity?.trim() || undefined;
          existingArr.terminalOrStation = input.arrivalLeg.terminalOrStation?.trim() || undefined;
          if (existingArr.batchId) {
            const linkedBatch = await getTravelBatchModel()
              .findOne({ _id: existingArr.batchId, agencyId: input.agencyId, weddingId: input.weddingId })
              .select('windowStart')
              .lean();
            await getTravelBatchModel().updateOne(
              { _id: existingArr.batchId, agencyId: input.agencyId, weddingId: input.weddingId },
              {
                $set: { 'memberStops.$[s].arrivalTime': nextTime || linkedBatch?.windowStart || null },
                $inc: { version: 1 },
              },
              { arrayFilters: [{ 's.householdId': hh._id }] }
            );
          }
        } else {
          primary.travelLegs.push({
            _id: new Types.ObjectId(),
            direction: 'arrival',
            mode: nextMode,
            carrierCode: input.arrivalLeg.carrierCode?.trim() || undefined,
            arrivalTime: nextTime,
            originCity: input.arrivalLeg.originCity?.trim() || undefined,
            terminalOrStation: input.arrivalLeg.terminalOrStation?.trim() || undefined,
            pickupStatus: 'pending',
          });
        }
      }
    }

    if (input.departureLeg !== undefined) {
      if (input.departureLeg === null) {
        for (const m of members) {
          m.travelLegs = (m.travelLegs || []).filter((l: any) => l.direction !== 'departure');
        }
        const orphanBatches = await getTravelBatchModel().find({
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          direction: 'departure',
          'memberStops.householdId': hh._id,
        });
        for (const ob of orphanBatches) {
          const prevLen = (ob.memberStops || []).length;
          ob.memberStops = (ob.memberStops || []).filter(
            (s: any) => String(s.householdId) !== String(hh._id)
          );
          if (ob.memberStops.length !== prevLen) {
            ob.version += 1;
            await ob.save();
          }
        }
      } else {
        const existingDep = primary.travelLegs.find((l: any) => l.direction === 'departure');
        const nextMode = (['flight', 'train', 'bus', 'road'].includes(String(input.departureLeg.mode || ''))
          ? input.departureLeg.mode
          : existingDep?.mode || 'flight') as 'flight' | 'train' | 'bus' | 'road';
        const nextTime = parseDateOpt(input.departureLeg.departureTime);
        if (existingDep) {
          existingDep.mode = nextMode;
          existingDep.carrierCode = input.departureLeg.carrierCode?.trim() || undefined;
          existingDep.departureTime = nextTime;
          existingDep.destinationCity = input.departureLeg.destinationCity?.trim() || undefined;
          existingDep.terminalOrStation = input.departureLeg.terminalOrStation?.trim() || undefined;
          if (existingDep.batchId) {
            const linkedBatch = await getTravelBatchModel()
              .findOne({ _id: existingDep.batchId, agencyId: input.agencyId, weddingId: input.weddingId })
              .select('windowStart')
              .lean();
            await getTravelBatchModel().updateOne(
              { _id: existingDep.batchId, agencyId: input.agencyId, weddingId: input.weddingId },
              {
                $set: { 'memberStops.$[s].arrivalTime': nextTime || linkedBatch?.windowStart || null },
                $inc: { version: 1 },
              },
              { arrayFilters: [{ 's.householdId': hh._id }] }
            );
          }
        } else {
          primary.travelLegs.push({
            _id: new Types.ObjectId(),
            direction: 'departure',
            mode: nextMode,
            carrierCode: input.departureLeg.carrierCode?.trim() || undefined,
            departureTime: nextTime,
            destinationCity: input.departureLeg.destinationCity?.trim() || undefined,
            terminalOrStation: input.departureLeg.terminalOrStation?.trim() || undefined,
            pickupStatus: 'pending',
          });
        }
      }
    }
    hh.markModified('members');
  }

  await hh.save();
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'pickup.updated',
    audience: 'all',
    data: { householdId: String(hh._id), action: 'manual_travel_updated' },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: `Updated travel & pickup preferences for ${hh.householdName}`,
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: true,
    },
  }).catch(() => null);

  return { household: hh };
}

function localTimestampInZoneToDate(raw: string, tz = 'Asia/Kolkata'): Date | null {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const parsed = new Date(s);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T\s](\d{1,2}):(\d{2}))?/);
  const dmyMatch = !isoMatch
    ? s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[T\s](\d{1,2}):(\d{2}))?/)
    : null;
  let y = 0;
  let mo = 0;
  let d = 0;
  let h = 10;
  let mi = 0;
  if (isoMatch) {
    y = Number(isoMatch[1]);
    mo = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
    if (isoMatch[4] !== undefined) h = Number(isoMatch[4]);
    if (isoMatch[5] !== undefined) mi = Number(isoMatch[5]);
  } else if (dmyMatch) {
    d = Number(dmyMatch[1]);
    mo = Number(dmyMatch[2]);
    y = Number(dmyMatch[3]);
    if (dmyMatch[4] !== undefined) h = Number(dmyMatch[4]);
    if (dmyMatch[5] !== undefined) mi = Number(dmyMatch[5]);
  } else {
    const fallback = new Date(s);
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const utcGuess = Date.UTC(y, mo - 1, d, h, mi, 0);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(utcGuess));
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const tzAsUtc = Date.UTC(
      Number(map.get('year')),
      Number(map.get('month')) - 1,
      Number(map.get('day')),
      map.get('hour') === '24' ? 0 : Number(map.get('hour')),
      Number(map.get('minute')),
      Number(map.get('second'))
    );
    return new Date(utcGuess - (tzAsUtc - utcGuess));
  } catch {
    return new Date(utcGuess);
  }
}

export function generateTravelBatchSampleCsv(): string {
  return [
    'direction,vehicleType,vehicleLabel,vehiclePlate,capacity,driverName,driverPhone,pickupGate,scheduledTime,notes',
    'arrival,suv,Innova Crysta #1,RJ-27-TA-4010,6,Mahendra Singh,+919829001100,UDR Arrival Gate 2,2027-02-10 09:30,Family VIP arrival',
    'arrival,tempo_traveller,Tempo Traveller #1,RJ-27-TA-4012,12,Kishan Lal,+919829001102,UDZ Railway Junction PF-1,2027-02-10 11:30,Luggage rack included',
    'arrival,bus,Luxury Coach #1,RJ-27-PB-9001,45,Suresh Rathore,+919829001109,UDR Airport Coach Bay,2027-02-10 14:00,Baraat group bus',
    'departure,tempo_traveller,Drop-Off Shuttle #1,RJ-27-TA-4021,12,Pratap Singh,+919829001200,Hotel Main Porch,2027-02-13 09:30,Morning airport drop',
  ].join('\n');
}

/**
 * Bulk-imports Vehicles & Drivers cleanly from `.xlsx` or `.csv`.
 */
export async function importTravelBatchesFromFileBuffer(input: {
  agencyId: string;
  weddingId: string;
  fileBuffer: Buffer;
  fileName: string;
  defaultDirection?: 'arrival' | 'departure';
  actorName: string;
}) {
  const Wedding = getWeddingModelDef();
  const wedding = await Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId })
    .select('startDate venueTimezone venueCountry')
    .lean();
  if (!wedding) {
    const err: any = new Error('Wedding not found.');
    err.status = 404;
    throw err;
  }

  const tz = (wedding as any).venueTimezone || 'Asia/Kolkata';
  const defaultCountry = resolveCountryIso2((wedding as any).venueCountry);
  const lower = String(input.fileName || '').toLowerCase();
  const rawRows: Record<string, string>[] = [];

  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(input.fileBuffer as any);
    const sheet = wb.worksheets[0];
    if (sheet) {
      const headers: string[] = [];
      sheet.eachRow((row, rowNum) => {
        const vals = row.values as any[];
        if (rowNum === 1) {
          for (let i = 1; i < vals.length; i++) headers[i] = String(vals[i] ?? '').trim();
        } else {
          const obj: Record<string, string> = {};
          for (let i = 1; i < headers.length; i++) {
            if (!headers[i]) continue;
            const cellVal = vals[i];
            obj[headers[i]] =
              cellVal instanceof Date
                ? cellVal.toISOString()
                : typeof cellVal === 'object' && cellVal !== null && 'text' in cellVal
                ? String((cellVal as any).text || '').trim()
                : String(cellVal ?? '').trim();
          }
          if (Object.values(obj).some((v) => v !== '')) rawRows.push(obj);
        }
      });
    }
  } else {
    const csvText = input.fileBuffer.toString('utf8').replace(/^\uFEFF/, '');
    const parsed = parseCsvSync(csvText, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    }) as Record<string, string>[];
    for (const r of parsed) rawRows.push(r);
  }

  const pickField = (row: Record<string, string>, ...keys: string[]) => {
    for (const k of keys) {
      const hit = Object.keys(row).find(
        (rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === k.toLowerCase().replace(/[^a-z0-9]/g, '')
      );
      if (hit && row[hit]) return String(row[hit]).trim();
    }
    return '';
  };

  const normalizeVehicleType = (rawType: string): TravelVehicleType => {
    const s = rawType.toLowerCase().trim();
    if (s.includes('sedan') || s.includes('dzire') || s.includes('etios')) return 'sedan';
    if (s.includes('tempo') || s.includes('traveller')) return 'tempo_traveller';
    if (s.includes('coach') || s.includes('volvo')) return 'coach';
    if (s.includes('bus')) return 'bus';
    if (s.includes('suv') || s.includes('innova') || s.includes('crysta') || s.includes('hycross') || s.includes('ertiga')) return 'suv';
    return s ? 'other' : 'suv';
  };

  const TravelBatch = getTravelBatchModel();
  const createdIds: string[] = [];
  const errors: Array<{ rowNumber: number; reason: string }> = [];
  const fallbackStart =
    (wedding as any).startDate && !Number.isNaN(new Date((wedding as any).startDate).getTime())
      ? new Date((wedding as any).startDate)
      : new Date();

  const docsToCreate: any[] = [];
  rawRows.slice(0, 250).forEach((row, idx) => {
    const label = pickField(row, 'vehicleLabel', 'vehicleName', 'vehicle', 'label', 'name');
    if (!label) {
      errors.push({ rowNumber: idx + 2, reason: 'Missing Vehicle Name / Label.' });
      return;
    }
    const rawDir = pickField(row, 'direction', 'tripType', 'type').toLowerCase();
    const direction: 'arrival' | 'departure' =
      rawDir.includes('dep') || rawDir.includes('drop') || rawDir.includes('return')
        ? 'departure'
        : rawDir.includes('arr') || rawDir.includes('pick')
        ? 'arrival'
        : input.defaultDirection || 'arrival';

    const vType = normalizeVehicleType(pickField(row, 'vehicleType', 'category', 'kind'));
    const defaultCap =
      vType === 'sedan' ? 4 : vType === 'suv' ? 6 : vType === 'tempo_traveller' ? 12 : vType === 'bus' ? 32 : vType === 'coach' ? 40 : 6;
    const rawCap = Number(pickField(row, 'capacity', 'seats', 'seatCapacity'));
    const capacity = Math.max(1, Math.min(100, Number.isFinite(rawCap) && rawCap > 0 ? Math.floor(rawCap) : defaultCap));

    const plate = pickField(row, 'vehiclePlate', 'plate', 'numberPlate', 'regNo').toUpperCase() || undefined;
    const driverName = pickField(row, 'driverName', 'driver', 'chauffeur') || 'Unassigned Driver';
    const rawPhone = pickField(row, 'driverPhone', 'driverPhoneE164', 'phone', 'mobile');
    const driverPhoneE164 = rawPhone
      ? normalizeToE164(rawPhone, defaultCountry) || rawPhone.slice(0, 20)
      : '';
    const pickupGate =
      pickField(row, 'pickupGate', 'gate', 'pickupPoint', 'location') ||
      (direction === 'departure' ? 'Hotel Main Porch' : 'Arrival Gate 1');
    const parsedTime = localTimestampInZoneToDate(
      pickField(row, 'scheduledTime', 'windowStart', 'time', 'dateTime'),
      tz
    );
    const windowStart = parsedTime || fallbackStart;
    const windowEnd = new Date(windowStart.getTime() + 45 * 60 * 1000);
    const notes = pickField(row, 'notes', 'note', 'luggageNote').slice(0, 300) || undefined;

    docsToCreate.push({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      batchLabel: `${label} · ${direction === 'departure' ? 'Drop-Off' : 'Pickup'}`,
      direction,
      mode: 'flight',
      vehicleType: vType,
      vehicleLabel: label.slice(0, 120),
      ...(plate ? { vehiclePlate: plate } : {}),
      capacity,
      driverName: driverName.slice(0, 100),
      driverPhoneE164,
      pickupGate: pickupGate.slice(0, 140),
      ...(notes ? { notes } : {}),
      windowStart,
      windowEnd,
      memberStops: [],
      status: 'scheduled',
    });
  });

  if (docsToCreate.length > 0) {
    const created = await TravelBatch.insertMany(docsToCreate);
    for (const doc of created) createdIds.push(String(doc._id));
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'pickup.updated',
      audience: 'all',
      data: { action: 'bulk_imported', count: created.length },
      activity: {
        actorRole: 'planner',
        actorName: input.actorName,
        summary: `Imported ${created.length} vehicles from ${input.fileName}`,
        entityType: 'travel_batch',
        hostVisible: true,
      },
    }).catch(() => null);
  }

  return {
    parsedRows: rawRows.length,
    createdCount: createdIds.length,
    skippedCount: errors.length,
    errors: errors.slice(0, 25),
  };
}

/**
 * Resets a 72h Ground Crew Pass 4-digit PIN and returns the new PIN once for Planner sharing.
 */
export async function resetCrewPassPin(input: {
  agencyId: string;
  weddingId: string;
  passId: string;
  pin?: string;
  actorName: string;
}) {
  const CrewPass = getCrewPassModel();
  const pass = await CrewPass.findOne({
    _id: input.passId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!pass) {
    const err: any = new Error('Crew pass not found.');
    err.status = 404;
    throw err;
  }
  const cleanPin =
    input.pin && /^\d{4,6}$/.test(String(input.pin).trim())
      ? String(input.pin).trim()
      : String(Math.floor(1000 + Math.random() * 9000));
  pass.pinRequired = true;
  pass.pinHash = hashWeddingSecret(cleanPin, 'crew_pin_v1');
  if (pass.revokedAt) pass.revokedAt = null as any;
  if (!pass.expiresAt || pass.expiresAt.getTime() < Date.now() + 12 * 3600 * 1000) {
    pass.expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  }
  await pass.save();

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'crew.pass_pin_reset',
    audience: 'planner',
    data: { passId: String(pass._id), label: pass.label },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: `Reset 4-digit PIN for crew pass "${pass.label}"`,
      entityType: 'crew_pass',
      entityId: String(pass._id),
      hostVisible: false,
    },
  });

  return { pass, plainPin: cleanPin, crewUrlPath: `/crew/${pass.passToken}` };
}

/**
 * Issues a time-boxed 72-hour Ground Crew PWA Pass (optional 4-digit PIN, enabled by default).
 */
export async function createCrewPass(input: {
  agencyId: string;
  weddingId: string;
  role: CrewRole;
  label: string;
  phone?: string;
  email?: string;
  pin?: string; // defaults to random or '0000' if omitted while pinRequired true
  pinRequired?: boolean;
  assignedBatchIds?: string[];
  assignedHotelNames?: string[];
  assignedRoomIds?: string[];
  assignedCeremonyIds?: string[];
  createdByRole: 'planner' | 'host';
  createdByUserId: string;
}) {
  const pinRequired = input.pinRequired ?? true;
  const plainPin = pinRequired ? (input.pin || String(Math.floor(1000 + Math.random() * 9000))) : undefined;
  const passToken = generateUrlToken(14);
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const phoneE164 = input.phone ? normalizeToE164(input.phone, 'IN') || undefined : undefined;
  const email = input.email ? input.email.trim().toLowerCase() : undefined;

  const pass = await getCrewPassModel().create({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    role: input.role,
    label: input.label.trim(),
    phoneE164,
    email,
    passToken,
    pinRequired,
    pinHash: plainPin ? hashWeddingSecret(plainPin, 'crew_pin_v1') : undefined,
    assignedBatchIds: (input.assignedBatchIds || []).map((id) => new Types.ObjectId(id)),
    assignedHotelNames: (input.assignedHotelNames || []).map((h) => String(h).trim()).filter(Boolean),
    assignedRoomIds: (input.assignedRoomIds || []).map((id) => new Types.ObjectId(id)),
    assignedCeremonyIds: (input.assignedCeremonyIds || []).map((id) => new Types.ObjectId(id)),
    createdByRole: input.createdByRole,
    createdByUserId: new Types.ObjectId(input.createdByUserId),
    expiresAt,
  });

  return {
    pass,
    plainPin, // returned ONCE at creation for sharing with driver/runner
    crewUrlPath: `/crew/${pass.passToken}`,
  };
}

export async function updateCrewPass(input: {
  agencyId: string;
  weddingId: string;
  passId: string;
  role?: CrewRole;
  label?: string;
  phone?: string | null;
  email?: string | null;
  pinRequired?: boolean;
  assignedBatchIds?: string[];
  assignedHotelNames?: string[];
  assignedRoomIds?: string[];
  assignedCeremonyIds?: string[];
}) {
  if (!Types.ObjectId.isValid(input.passId)) {
    throw Object.assign(new Error('Invalid crew pass ID.'), { status: 400 });
  }
  const pass = await getCrewPassModel().findOne({
    _id: input.passId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!pass) {
    throw Object.assign(new Error('Crew pass not found.'), { status: 404 });
  }
  if (pass.revokedAt) {
    throw Object.assign(new Error('Cannot edit a revoked crew pass.'), { status: 400 });
  }

  const validRoles: CrewRole[] = [
    'airport_desk',
    'hotel_desk',
    'ceremony_runner',
    'bts_uploader',
    'family_helper',
  ];
  if (input.role !== undefined && validRoles.includes(input.role)) {
    pass.role = input.role;
  }
  if (input.label !== undefined) {
    const cleanLabel = String(input.label).trim();
    if (!cleanLabel) throw Object.assign(new Error('Crew pass label is required.'), { status: 400 });
    pass.label = cleanLabel.slice(0, 80);
  }
  if (input.phone !== undefined) {
    const raw = input.phone === null ? '' : String(input.phone).trim();
    if (!raw) {
      pass.phoneE164 = undefined;
    } else {
      const normalized = normalizeToE164(raw, 'IN');
      if (!normalized) throw Object.assign(new Error('Valid phone number is required.'), { status: 400 });
      pass.phoneE164 = normalized;
    }
  }
  if (input.email !== undefined) {
    const rawEmail = input.email === null ? '' : String(input.email).trim().toLowerCase();
    pass.email = rawEmail || undefined;
  }
  if (input.pinRequired !== undefined) {
    pass.pinRequired = Boolean(input.pinRequired);
  }
  if (Array.isArray(input.assignedBatchIds)) {
    pass.assignedBatchIds = input.assignedBatchIds
      .filter((id) => Types.ObjectId.isValid(String(id)))
      .map((id) => new Types.ObjectId(String(id)));
  }
  if (Array.isArray(input.assignedHotelNames)) {
    pass.assignedHotelNames = input.assignedHotelNames.map((h) => String(h).trim()).filter(Boolean);
  }
  if (Array.isArray(input.assignedRoomIds)) {
    pass.assignedRoomIds = input.assignedRoomIds
      .filter((id) => Types.ObjectId.isValid(String(id)))
      .map((id) => new Types.ObjectId(String(id)));
  }
  if (Array.isArray(input.assignedCeremonyIds)) {
    pass.assignedCeremonyIds = input.assignedCeremonyIds
      .filter((id) => Types.ObjectId.isValid(String(id)))
      .map((id) => new Types.ObjectId(String(id)));
  }

  await pass.save();
  return { pass };
}

/**
 * Computes scoped live task telemetry (completedTasks / totalTasks & human scope summary)
 * per CrewPass for Planner Ground Crew Roster transparency and Crew PWA headers.
 */
export function computeCrewPassTelemetryForPass(
  pass: {
    role: CrewRole;
    assignedBatchIds?: any[];
    assignedHotelNames?: string[];
    assignedRoomIds?: any[];
    assignedCeremonyIds?: any[];
  },
  context: {
    batches: Array<{ _id: any; status?: string }>;
    rooms: Array<{ _id: any; hotelName?: string; assignedHouseholdId?: any; visibility?: string; hamperPlaced?: boolean }>;
    ceremonies: Array<{ _id: any; title?: string; state?: string }>;
    publishedBtsCount?: number;
  }
) {
  const batchScope = new Set((pass.assignedBatchIds || []).map((id) => String(id)));
  const hotelScope = new Set((pass.assignedHotelNames || []).map((h) => String(h).trim().toLowerCase()).filter(Boolean));
  const roomScope = new Set((pass.assignedRoomIds || []).map((id) => String(id)));
  const ceremonyScope = new Set((pass.assignedCeremonyIds || []).map((id) => String(id)));

  if (pass.role === 'airport_desk') {
    const scoped = batchScope.size > 0
      ? context.batches.filter((b) => batchScope.has(String(b._id)))
      : context.batches;
    const completed = scoped.filter((b) => b.status === 'picked_up' || b.status === 'dropped').length;
    return {
      completedTasks: completed,
      totalTasks: scoped.length,
      assignedScopeSummary: batchScope.size > 0
        ? `${batchScope.size} assigned shuttle${batchScope.size === 1 ? '' : 's'}`
        : `All shuttles (${scoped.length})`,
    };
  }

  if (pass.role === 'hotel_desk') {
    let scoped = context.rooms.filter((r) => Boolean(r.assignedHouseholdId));
    if (roomScope.size > 0 || hotelScope.size > 0) {
      scoped = context.rooms.filter(
        (r) =>
          (roomScope.size > 0 && roomScope.has(String(r._id))) ||
          (hotelScope.size > 0 && hotelScope.has(String(r.hotelName || '').trim().toLowerCase()))
      );
    }
    const completed = scoped.filter((r) => r.visibility === 'checked_in' || Boolean(r.hamperPlaced)).length;
    return {
      completedTasks: completed,
      totalTasks: scoped.length,
      assignedScopeSummary: hotelScope.size > 0
        ? (pass.assignedHotelNames || []).join(', ')
        : roomScope.size > 0
          ? `${roomScope.size} assigned room${roomScope.size === 1 ? '' : 's'}`
          : `All allocated rooms (${scoped.length})`,
    };
  }

  if (pass.role === 'ceremony_runner') {
    const scoped = ceremonyScope.size > 0
      ? context.ceremonies.filter((c) => ceremonyScope.has(String(c._id)))
      : context.ceremonies;
    const completed = scoped.filter((c) => c.state === 'live' || c.state === 'completed').length;
    const titles = scoped.map((c) => c.title).filter(Boolean);
    return {
      completedTasks: completed,
      totalTasks: scoped.length,
      assignedScopeSummary: ceremonyScope.size > 0 && titles.length > 0
        ? `${titles.slice(0, 2).join(', ')}${titles.length > 2 ? ` +${titles.length - 2}` : ''}`
        : `All ceremonies (${scoped.length})`,
    };
  }

  if (pass.role === 'bts_uploader') {
    const total = Math.max(1, context.ceremonies.length);
    const done = Math.min(total, context.publishedBtsCount || 0);
    return {
      completedTasks: done,
      totalTasks: total,
      assignedScopeSummary: 'Moments Feed & BTS Stories',
    };
  }

  // family_helper: handles assigned shuttles + hotel rooms
  const scopedBatches = batchScope.size > 0
    ? context.batches.filter((b) => batchScope.has(String(b._id)))
    : context.batches;
  const scopedRooms = roomScope.size > 0
    ? context.rooms.filter((r) => roomScope.has(String(r._id)))
    : context.rooms.filter((r) => Boolean(r.assignedHouseholdId));
  const totalTasks = scopedBatches.length + scopedRooms.length;
  const completedTasks =
    scopedBatches.filter((b) => b.status === 'picked_up' || b.status === 'dropped').length +
    scopedRooms.filter((r) => r.visibility === 'checked_in' || Boolean(r.hamperPlaced)).length;
  return {
    completedTasks,
    totalTasks,
    assignedScopeSummary: 'Guest Transfers & Room Desk',
  };
}

/**
 * Validates crew pass token, 72h TTL, and optional 4-digit PIN.
 */
export async function validateCrewPassAccess(passToken: string, pin?: string) {
  const pass = await getCrewPassModel().findOne({ passToken });
  if (!pass || pass.revokedAt || pass.expiresAt.getTime() < Date.now()) {
    const err: any = new Error('Crew pass expired or revoked.');
    err.status = 401;
    throw err;
  }

  if (pass.pinRequired) {
    if (!pin || !pass.pinHash || !verifyWeddingSecret(String(pin).trim(), pass.pinHash, 'crew_pin_v1')) {
      const err: any = new Error('Valid 4-digit Crew PIN required.');
      err.status = 403;
      err.code = 'CREW_PIN_REQUIRED';
      throw err;
    }
  }

  return pass;
}

export interface OfflineCrewSyncActionInput {
  clientActionId: string;
  actionType:
    | 'pickup_picked_up'
    | 'pickup_dropped'
    | 'room_checked_in'
    | 'hamper_placed'
    | 'room_published'
    | 'gate_checked_in'
    | 'driver_waiting_ping';
  targetId: string;
  expectedVersion?: number;
  clientTimestamp: string;
  driverName?: string;
  vehicleLabel?: string;
  driverPhoneE164?: string;
  gateNote?: string;
}

export async function dispatchCrewDriverWaitingPing(input: {
  pass: any;
  householdId: string;
  receiptId?: string;
  driverName?: string;
  vehicleLabel?: string;
  driverPhoneE164?: string;
  gateNote?: string;
}) {
  const { pass } = input;
  if (!['airport_desk', 'hotel_desk', 'family_helper'].includes(String(pass.role || ''))) {
    const err: any = new Error('Forbidden: only arrival/hospitality crew passes can send driver waiting alerts.');
    err.status = 403;
    err.code = 'CREW_ROLE_FORBIDDEN';
    throw err;
  }
  if (!Types.ObjectId.isValid(input.householdId)) {
    const err: any = new Error('Invalid householdId.');
    err.status = 400;
    throw err;
  }

  const Household = getHouseholdModel();
  const TravelBatch = getTravelBatchModel();
  const Room = getRoomModel();
  const Receipt = getCrewSyncReceiptModel();
  const MessageJob = getMessageJobModel();
  const Wedding = getWeddingModelDef();

  const [hh, wedding, passBatches, passRooms] = await Promise.all([
    Household.findOne({ _id: input.householdId, agencyId: pass.agencyId, weddingId: pass.weddingId }).lean(),
    Wedding.findOne({ _id: pass.weddingId, agencyId: pass.agencyId })
      .select('_id agencyId title venueCountry isDemo')
      .lean(),
    TravelBatch.find({ agencyId: pass.agencyId, weddingId: pass.weddingId }).lean(),
    Room.find({ agencyId: pass.agencyId, weddingId: pass.weddingId }).lean(),
  ]);

  if (!hh || !wedding) {
    const err: any = new Error('Household not found for this wedding.');
    err.status = 404;
    throw err;
  }

  const hasBatchScope = Array.isArray(pass.assignedBatchIds) && pass.assignedBatchIds.length > 0;
  const hasRoomScope =
    (Array.isArray(pass.assignedRoomIds) && pass.assignedRoomIds.length > 0) ||
    (Array.isArray(pass.assignedHotelNames) && pass.assignedHotelNames.length > 0);

  if (pass.role === 'airport_desk' && hasBatchScope) {
    const allowedBatchSet = new Set(pass.assignedBatchIds.map(String));
    const inScope = passBatches.some(
      (b: any) =>
        allowedBatchSet.has(String(b._id)) &&
        (b.memberStops || []).some((s: any) => String(s.householdId) === String(hh._id))
    );
    if (!inScope) {
      const err: any = new Error('Forbidden: household is outside your assigned arrival batch scope.');
      err.status = 403;
      err.code = 'CREW_HOUSEHOLD_SCOPE_FORBIDDEN';
      throw err;
    }
  } else if (pass.role === 'hotel_desk' && hasRoomScope) {
    const roomSet = new Set((pass.assignedRoomIds || []).map(String));
    const hotelSet = new Set(
      (pass.assignedHotelNames || []).map((h: string) => String(h).trim().toLowerCase())
    );
    const inScope = passRooms.some(
      (r: any) =>
        String(r.assignedHouseholdId || '') === String(hh._id) &&
        (roomSet.has(String(r._id)) || hotelSet.has(String(r.hotelName || '').trim().toLowerCase()))
    );
    if (!inScope) {
      const err: any = new Error('Forbidden: household is outside your assigned hotel/room scope.');
      err.status = 403;
      err.code = 'CREW_HOUSEHOLD_SCOPE_FORBIDDEN';
      throw err;
    }
  }

  if (input.receiptId) {
    const dup = await Receipt.findOne({ crewPassId: pass._id, clientActionId: input.receiptId }).lean();
    if (dup) {
      return {
        sent: true,
        deduped: true,
        ...(dup.responseSnapshot || {}),
      };
    }
  }

  const hhBatch = passBatches.find((b: any) =>
    (b.memberStops || []).some((s: any) => String(s.householdId) === String(hh._id))
  );
  const driverName = String(input.driverName || hhBatch?.driverName || 'Your Chauffeur').trim();
  const vehicleLabel = String(
    input.vehicleLabel || hhBatch?.vehiclePlate || hhBatch?.vehicleLabel || 'Hotel Transfer Car'
  ).trim();
  const driverPhone = String(input.driverPhoneE164 || hhBatch?.driverPhoneE164 || '').trim();
  const gateNote = String(input.gateNote || hhBatch?.pickupGate || 'Arrival Exit Gate').trim();

  const messagePreview = `Namaste ${hh.salutation ? `${hh.salutation} ` : ''}${hh.householdName}! Welcome to ${wedding.title}. ${driverName} (${vehicleLabel}) is waiting at ${gateNote}.${driverPhone ? ` Chauffeur contact: ${driverPhone}` : ''}`;

  const recipients = hh.whatsappOptOut
    ? []
    : resolveHouseholdWhatsAppRecipients(hh, {
        defaultCountry: resolveCountryIso2(wedding.venueCountry),
      });

  let queuedCount = 0;
  for (const rec of recipients) {
    const idem = input.receiptId
      ? `driver_wait:${String(pass._id)}:${input.receiptId}:${rec.phoneE164}`
      : `driver_wait:${String(wedding._id)}:${String(hh._id)}:${rec.phoneE164}:${Date.now()}:${generateUrlToken(3)}`;
    try {
      await MessageJob.create({
        agencyId: wedding.agencyId,
        weddingId: wedding._id,
        householdId: hh._id,
        ...(rec.memberId && !rec.isPrimary ? { memberId: rec.memberId } : {}),
        recipientPhoneE164: rec.phoneE164,
        recipientName: rec.recipientName || hh.householdName,
        idempotencyKey: idem,
        triggerType: 'manual_custom',
        autoStage: 'crew_driver_waiting',
        templateCategory: 'utility_template',
        templateName: 'tharo_wedding_utility_v1',
        resolvedBody: messagePreview,
        templateVariables: [messagePreview],
        scheduledFor: new Date(),
        priority: 1,
        status: 'queued',
        isDemoSimulated: Boolean(wedding.isDemo),
      });
      queuedCount += 1;
    } catch (err: any) {
      if (err?.code !== 11000) throw err;
    }
  }

  if (queuedCount > 0) {
    await dispatchDueWeddingMessageJobs(10, String(wedding._id)).catch(() => null);
  }

  const snapshot = {
    householdId: String(hh._id),
    householdName: hh.householdName,
    recipientCount: queuedCount,
    driverName,
    vehicleLabel,
    driverPhone,
    gateNote,
    messagePreview,
  };

  if (input.receiptId) {
    try {
      await Receipt.create({
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
        crewPassId: pass._id,
        clientActionId: input.receiptId,
        actionType: 'driver_waiting_ping',
        targetId: hh._id,
        clientTimestamp: new Date(),
        resultStatus: 'applied',
        responseSnapshot: snapshot,
      });
    } catch (receiptErr: any) {
      if (receiptErr?.code !== 11000) throw receiptErr;
    }
  }

  await emitWeddingDomainEvent({
    agencyId: String(pass.agencyId),
    weddingId: String(pass.weddingId),
    eventName: 'crew.driver_waiting',
    audience: 'crew',
    householdId: String(hh._id),
    data: snapshot,
    activity: {
      actorRole: 'crew',
      actorId: String(pass._id),
      actorName: pass.label,
      summary: `Driver Waiting alert sent to ${hh.householdName} (${vehicleLabel} at ${gateNote})`,
      entityType: 'household',
      entityId: String(hh._id),
      hostVisible: true,
    },
  }).catch(() => null);

  return {
    sent: true,
    deduped: false,
    ...snapshot,
  };
}

/**
 * Processes idempotent offline PWA sync batches from Ground Crew (airport/hotel/family helpers).
 * Strictly enforces pass role + assigned batch/room/hotel scope on every mutation.
 */
export async function syncOfflineCrewActions(input: {
  passToken: string;
  pin?: string;
  skipPinCheck?: boolean;
  actions: OfflineCrewSyncActionInput[];
}) {
  const pass = input.skipPinCheck
    ? await getCrewPassModel().findOne({ passToken: input.passToken }).then((p) => {
        if (!p || p.revokedAt || p.expiresAt.getTime() < Date.now()) {
          const err: any = new Error('Crew pass expired or revoked.');
          err.status = 401;
          throw err;
        }
        return p;
      })
    : await validateCrewPassAccess(input.passToken, input.pin);
  const Receipt = getCrewSyncReceiptModel();
  const TravelBatch = getTravelBatchModel();
  const Household = getHouseholdModel();
  const Room = getRoomModel();

  const batchScopeSet = new Set((pass.assignedBatchIds || []).map((id) => String(id)));
  const roomScopeSet = new Set((pass.assignedRoomIds || []).map((id) => String(id)));
  const hotelScopeSet = new Set(
    (pass.assignedHotelNames || []).map((h) => String(h).trim().toLowerCase()).filter(Boolean)
  );

  const results: Array<{
    clientActionId: string;
    status: 'applied' | 'deduped' | 'conflict' | 'not_found' | 'forbidden';
    serverState?: any;
  }> = [];
  const touchedHouseholdIds = new Set<string>();

  for (const act of input.actions) {
    // 1. Check idempotency receipt
    const existingReceipt = await Receipt.findOne({
      weddingId: pass.weddingId,
      clientActionId: act.clientActionId,
    }).lean();

    if (existingReceipt) {
      results.push({
        clientActionId: act.clientActionId,
        status: 'deduped',
        serverState: existingReceipt.responseSnapshot,
      });
      continue;
    }

    if (!Types.ObjectId.isValid(String(act.targetId))) {
      results.push({ clientActionId: act.clientActionId, status: 'not_found' });
      continue;
    }

    if (act.actionType === 'pickup_picked_up' || act.actionType === 'pickup_dropped') {
      if (pass.role !== 'airport_desk' && pass.role !== 'family_helper') {
        results.push({ clientActionId: act.clientActionId, status: 'forbidden' });
        continue;
      }
      const batch = await TravelBatch.findOne({
        _id: act.targetId,
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
      });
      if (!batch) {
        results.push({ clientActionId: act.clientActionId, status: 'not_found' });
        continue;
      }
      if (batchScopeSet.size > 0 && !batchScopeSet.has(String(batch._id))) {
        results.push({ clientActionId: act.clientActionId, status: 'forbidden' });
        continue;
      }

      if (typeof act.expectedVersion === 'number' && batch.version !== act.expectedVersion) {
        results.push({
          clientActionId: act.clientActionId,
          status: 'conflict',
          serverState: { version: batch.version, status: batch.status },
        });
        continue;
      }

      const nextStatus = act.actionType === 'pickup_picked_up' ? 'picked_up' : 'dropped';
      batch.status = nextStatus;
      batch.version += 1;
      await batch.save();

      // Update each passenger leg status & mark households for Gate 3 reminder re-sync
      for (const stop of batch.memberStops) {
        await Household.updateOne(
          {
            _id: stop.householdId,
            agencyId: pass.agencyId,
            weddingId: pass.weddingId,
            'members._id': stop.memberId,
          },
          { $set: { 'members.$.travelLegs.$[leg].pickupStatus': nextStatus } },
          { arrayFilters: [{ 'leg._id': stop.travelLegId }] }
        );
        if (stop.householdId) {
          touchedHouseholdIds.add(String(stop.householdId));
        }
      }

      const snapshot = { batchId: String(batch._id), status: batch.status, version: batch.version };
      await Receipt.create({
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
        crewPassId: pass._id,
        clientActionId: act.clientActionId,
        actionType: act.actionType,
        targetId: batch._id,
        clientTimestamp: new Date(act.clientTimestamp),
        resultStatus: 'applied',
        responseSnapshot: snapshot,
      });

      await emitWeddingDomainEvent({
        agencyId: String(pass.agencyId),
        weddingId: String(pass.weddingId),
        eventName: 'pickup.updated',
        audience: 'all',
        data: {
          batchId: String(batch._id),
          batchLabel: batch.batchLabel,
          status: batch.status,
          guests: batch.memberStops.map((s) => s.memberName),
        },
        activity: {
          actorRole: 'crew',
          actorId: String(pass._id),
          actorName: pass.label,
          summary: `${batch.memberStops.map((s) => s.householdName).join(', ')} marked "${nextStatus}" (${batch.vehicleLabel})`,
          entityType: 'travelBatch',
          entityId: String(batch._id),
          hostVisible: true,
        },
      });

      results.push({ clientActionId: act.clientActionId, status: 'applied', serverState: snapshot });
    } else if (act.actionType === 'driver_waiting_ping') {
      try {
        const res = await dispatchCrewDriverWaitingPing({
          pass,
          householdId: act.targetId,
          receiptId: act.clientActionId,
          driverName: act.driverName,
          vehicleLabel: act.vehicleLabel,
          driverPhoneE164: act.driverPhoneE164,
          gateNote: act.gateNote,
        });
        results.push({
          clientActionId: act.clientActionId,
          status: res.deduped ? 'deduped' : 'applied',
          serverState: res,
        });
      } catch (pingErr: any) {
        results.push({
          clientActionId: act.clientActionId,
          status: pingErr?.status === 403 ? 'forbidden' : 'not_found',
        });
      }
    } else if (act.actionType === 'gate_checked_in') {
      if (
        pass.role !== 'ceremony_runner' &&
        pass.role !== 'hotel_desk' &&
        pass.role !== 'family_helper' &&
        pass.role !== 'airport_desk'
      ) {
        results.push({ clientActionId: act.clientActionId, status: 'forbidden' });
        continue;
      }
      const hh = await Household.findOne({
        _id: act.targetId,
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
      });
      if (!hh) {
        results.push({ clientActionId: act.clientActionId, status: 'not_found' });
        continue;
      }
      hh.gateCheckedInAt = new Date();
      hh.gateCheckedInBy = pass.label;
      await hh.save();
      touchedHouseholdIds.add(String(hh._id));

      const snapshot = {
        householdId: String(hh._id),
        householdName: hh.householdName,
        checkedIn: true,
        gateCheckedInAt: hh.gateCheckedInAt,
      };
      await Receipt.create({
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
        crewPassId: pass._id,
        clientActionId: act.clientActionId,
        actionType: act.actionType,
        targetId: hh._id,
        clientTimestamp: new Date(act.clientTimestamp),
        resultStatus: 'applied',
        responseSnapshot: snapshot,
      });
      await emitWeddingDomainEvent({
        agencyId: String(pass.agencyId),
        weddingId: String(pass.weddingId),
        eventName: 'crew.gate_checkin',
        audience: 'all',
        data: {
          householdId: String(hh._id),
          householdName: hh.householdName,
          checkedIn: true,
          verifiedBy: pass.label,
        },
        activity: {
          actorRole: 'crew',
          actorId: String(pass._id),
          actorName: pass.label,
          summary: `${hh.householdName} checked in at gate (${pass.label})`,
          entityType: 'household',
          entityId: String(hh._id),
          hostVisible: true,
        },
      });
      results.push({ clientActionId: act.clientActionId, status: 'applied', serverState: snapshot });
    } else {
      if (pass.role !== 'hotel_desk' && pass.role !== 'family_helper') {
        results.push({ clientActionId: act.clientActionId, status: 'forbidden' });
        continue;
      }
      const room = await Room.findOne({
        _id: act.targetId,
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
      });
      if (!room) {
        results.push({ clientActionId: act.clientActionId, status: 'not_found' });
        continue;
      }
      if (roomScopeSet.size > 0 || hotelScopeSet.size > 0) {
        const matchesRoom = roomScopeSet.has(String(room._id));
        const matchesHotel = hotelScopeSet.has(String(room.hotelName || '').trim().toLowerCase());
        if (!matchesRoom && !matchesHotel) {
          results.push({ clientActionId: act.clientActionId, status: 'forbidden' });
          continue;
        }
      }
      if (typeof act.expectedVersion === 'number' && room.version !== act.expectedVersion) {
        results.push({
          clientActionId: act.clientActionId,
          status: 'conflict',
          serverState: { version: room.version, visibility: room.visibility, hamperPlaced: room.hamperPlaced },
        });
        continue;
      }

      if (act.actionType === 'hamper_placed') {
        room.hamperPlaced = true;
        if (room.hamperStatus !== 'handed_over') {
          room.hamperStatus = 'placed_in_room';
        }
        room.hamperUpdatedBy = pass.label || 'Crew Desk';
        room.hamperUpdatedAt = new Date();
      }
      if (act.actionType === 'room_published' && room.visibility !== 'maintenance') {
        room.visibility = 'published';
      }
      if (act.actionType === 'room_checked_in' && room.visibility !== 'maintenance') {
        room.visibility = 'checked_in';
        room.keyHandedOver = true;
        room.keyHandedOverAt = room.keyHandedOverAt || new Date();
        if (room.assignedHouseholdId) {
          touchedHouseholdIds.add(String(room.assignedHouseholdId));
        }
      }
      room.version += 1;
      await room.save();

      const snapshot = {
        roomId: String(room._id),
        roomNumber: room.roomNumber,
        visibility: room.visibility,
        hamperPlaced: room.hamperPlaced,
        version: room.version,
      };
      await Receipt.create({
        agencyId: pass.agencyId,
        weddingId: pass.weddingId,
        crewPassId: pass._id,
        clientActionId: act.clientActionId,
        actionType: act.actionType,
        targetId: room._id,
        clientTimestamp: new Date(act.clientTimestamp),
        resultStatus: 'applied',
        responseSnapshot: snapshot,
      });

      await emitWeddingDomainEvent({
        agencyId: String(pass.agencyId),
        weddingId: String(pass.weddingId),
        eventName: act.actionType === 'room_published' ? 'room.published' : 'room.updated',
        audience: room.assignedHouseholdId ? 'all' : 'host',
        data: snapshot,
        activity: {
          actorRole: 'crew',
          actorId: String(pass._id),
          actorName: pass.label,
          summary: `Room ${room.roomNumber}: ${act.actionType.replace(/_/g, ' ')}`,
          entityType: 'room',
          entityId: String(room._id),
          hostVisible: true,
        },
      });

      results.push({ clientActionId: act.clientActionId, status: 'applied', serverState: snapshot });
    }
  }

  pass.lastSyncedAt = new Date();
  await pass.save();

  // Re-sync prep reminders for any household marked picked_up / dropped / checked_in so previously
  // Gate-3-cancelled future reminders get re-queued automatically upon physical arrival.
  if (touchedHouseholdIds.size > 0) {
    try {
      const [weddingDoc, ceremonyDocs, hhDocs] = await Promise.all([
        getWeddingModelDef().findOne({ _id: pass.weddingId, agencyId: pass.agencyId }).lean(),
        getCeremonyModel().find({ agencyId: pass.agencyId, weddingId: pass.weddingId }).lean(),
        Household.find({
          _id: { $in: Array.from(touchedHouseholdIds) },
          agencyId: pass.agencyId,
          weddingId: pass.weddingId,
        }),
      ]);
      if (weddingDoc && hhDocs.length > 0) {
        await Promise.all(
          hhDocs.map((hh) =>
            syncHouseholdPrepReminders({
              wedding: weddingDoc as any,
              ceremonies: ceremonyDocs as any[],
              household: hh,
            })
          )
        );
      }
    } catch {
      // Non-blocking Gate 3 re-sync after crew check-in
    }
  }

  return { syncedAt: pass.lastSyncedAt, results };
}
