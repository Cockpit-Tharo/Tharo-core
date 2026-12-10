import { Types } from 'mongoose';
import getHouseholdModel from '../models/Household';
import getTravelBatchModel from '../models/TravelBatch';
import getCrewPassModel, { CrewRole } from '../models/CrewPass';
import getCrewSyncReceiptModel from '../models/CrewSyncReceipt';
import getRoomModel from '../models/Room';
import getWeddingModelDef from '../models/Wedding';
import getCeremonyModel from '../models/Ceremony';
import { generateUrlToken, hashWeddingSecret, verifyWeddingSecret } from '../utils/cryptoUtils';
import { normalizeToE164 } from '../utils/phoneUtils';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';
import { syncHouseholdPrepReminders } from './messagingOrchestrator';

/**
 * Deterministic 30–45 minute Pickup / Departure Batch Clusterer.
 * Groups unbatched arriving or departing members sharing carrier or 45-minute windows.
 */
export async function autoClusterArrivalBatches(input: {
  agencyId: string;
  weddingId: string;
  direction?: 'arrival' | 'departure';
  windowMinutes?: number;
  defaultDriverName?: string;
  defaultDriverPhoneE164?: string;
}) {
  const direction: 'arrival' | 'departure' = input.direction === 'departure' ? 'departure' : 'arrival';
  const windowMs = (input.windowMinutes || 45) * 60 * 1000;
  const households = await getHouseholdModel()
    .find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      rsvpStatus: { $in: ['confirmed', 'partial'] },
    })
    .lean();

  interface UnbatchedLeg {
    householdId: Types.ObjectId;
    householdName: string;
    memberId: Types.ObjectId;
    memberName: string;
    travelLegId: Types.ObjectId;
    mode: 'flight' | 'train' | 'road';
    carrierCode: string;
    scheduledTime: Date;
    terminalOrStation?: string;
  }

  const unbatched: UnbatchedLeg[] = [];
  for (const hh of households) {
    for (const m of hh.members || []) {
      for (const leg of m.travelLegs || []) {
        const targetTime =
          direction === 'departure'
            ? leg.departureTime || leg.arrivalTime
            : leg.arrivalTime || leg.departureTime;
        if (leg.direction === direction && !leg.batchId && targetTime) {
          unbatched.push({
            householdId: hh._id as Types.ObjectId,
            householdName: hh.householdName,
            memberId: m._id as Types.ObjectId,
            memberName: m.fullName,
            travelLegId: leg._id as Types.ObjectId,
            mode: leg.mode || 'flight',
            carrierCode: leg.carrierCode || 'GENERIC',
            scheduledTime: new Date(targetTime),
            terminalOrStation: leg.terminalOrStation,
          });
        }
      }
    }
  }

  unbatched.sort((a, b) => a.scheduledTime.getTime() - b.scheduledTime.getTime());

  const clusters: UnbatchedLeg[][] = [];
  for (const leg of unbatched) {
    const match = clusters.find((group) => {
      if (group.length >= 4) return false; // 4 passengers max per Innova batch
      const first = group[0];
      const sameCarrier = first.carrierCode === leg.carrierCode;
      const withinWindow = Math.abs(leg.scheduledTime.getTime() - first.scheduledTime.getTime()) <= windowMs;
      return first.mode === leg.mode && (sameCarrier || withinWindow);
    });

    if (match) match.push(leg);
    else clusters.push([leg]);
  }

  const TravelBatch = getTravelBatchModel();
  const Household = getHouseholdModel();
  const createdBatches = [];

  for (let idx = 0; idx < clusters.length; idx++) {
    const group = clusters[idx];
    const start = group[0].scheduledTime;
    const end = new Date(group[group.length - 1].scheduledTime.getTime() + 15 * 60 * 1000);
    const labelPrefix = direction === 'departure' ? 'Departure Shuttle' : 'Arrival Batch';

    const batch = await TravelBatch.create({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      batchLabel: `${labelPrefix} #${idx + 1} (${group[0].carrierCode})`,
      direction,
      mode: group[0].mode,
      carrierCode: group[0].carrierCode,
      windowStart: start,
      windowEnd: end,
      vehicleLabel: `Innova #${idx + 1}`,
      driverName: input.defaultDriverName || 'Assigned Wedding Fleet',
      driverPhoneE164: input.defaultDriverPhoneE164 || '+919820000101',
      pickupGate:
        group[0].terminalOrStation ||
        (direction === 'departure' ? 'Hotel Main Porch' : 'Main Arrival Gate'),
      memberStops: group.map((g) => ({
        householdId: g.householdId,
        memberId: g.memberId,
        travelLegId: g.travelLegId,
        memberName: g.memberName,
        householdName: g.householdName,
        paxCount: 1,
        arrivalTime: g.scheduledTime,
      })),
      status: 'scheduled',
    });

    for (const g of group) {
      await Household.updateOne(
        {
          _id: g.householdId,
          agencyId: input.agencyId,
          weddingId: input.weddingId,
          'members._id': g.memberId,
        },
        { $set: { 'members.$.travelLegs.$[leg].batchId': batch._id } },
        { arrayFilters: [{ 'leg._id': g.travelLegId }] }
      );
    }
    createdBatches.push(batch);
  }

  if (createdBatches.length > 0) {
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'pickup.updated',
      audience: 'all',
      data: { direction, createdBatchesCount: createdBatches.length },
      dispatchOutboundWebhooks: false,
    });
  }

  return {
    direction,
    createdBatchesCount: createdBatches.length,
    createdBatches: createdBatches.length,
    batches: createdBatches,
  };
}

export const autoClusterTravelBatches = autoClusterArrivalBatches;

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
    assignedScopeSummary: 'VIP Transfers & Room Desk',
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
  actionType: 'pickup_picked_up' | 'pickup_dropped' | 'room_checked_in' | 'hamper_placed' | 'room_published';
  targetId: string;
  expectedVersion?: number;
  clientTimestamp: string;
}

/**
 * Processes idempotent offline PWA sync batches from Ground Crew (airport/hotel/family helpers).
 * Guarantees zero duplicate WhatsApp welcomes or corrupted room states on reconnect.
 */
export async function syncOfflineCrewActions(input: {
  passToken: string;
  pin?: string;
  actions: OfflineCrewSyncActionInput[];
}) {
  const pass = await validateCrewPassAccess(input.passToken, input.pin);
  const Receipt = getCrewSyncReceiptModel();
  const TravelBatch = getTravelBatchModel();
  const Household = getHouseholdModel();
  const Room = getRoomModel();

  const results: Array<{
    clientActionId: string;
    status: 'applied' | 'deduped' | 'conflict' | 'not_found';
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

    if (act.actionType === 'pickup_picked_up' || act.actionType === 'pickup_dropped') {
      const batch = await TravelBatch.findOne({
        _id: act.targetId,
        weddingId: pass.weddingId,
      });
      if (!batch) {
        results.push({ clientActionId: act.clientActionId, status: 'not_found' });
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
        audience: 'host',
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
    } else {
      const room = await Room.findOne({ _id: act.targetId, weddingId: pass.weddingId });
      if (!room) {
        results.push({ clientActionId: act.clientActionId, status: 'not_found' });
        continue;
      }
      if (typeof act.expectedVersion === 'number' && room.version !== act.expectedVersion) {
        results.push({
          clientActionId: act.clientActionId,
          status: 'conflict',
          serverState: { version: room.version, visibility: room.visibility, hamperPlaced: room.hamperPlaced },
        });
        continue;
      }

      if (act.actionType === 'hamper_placed') room.hamperPlaced = true;
      if (act.actionType === 'room_published') room.visibility = 'published';
      if (act.actionType === 'room_checked_in') {
        room.visibility = 'checked_in';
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
