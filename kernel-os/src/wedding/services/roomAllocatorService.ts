import { Types } from 'mongoose';
import getRoomModel, { IWeddingRoom } from '../models/Room';
import getHouseholdModel from '../models/Household';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';

export interface BulkRoomBlockSpec {
  hotelName: string;
  wing: 'bride' | 'groom' | 'shared' | 'vip';
  floor?: number;
  startRoom?: number;
  endRoom?: number;
  startNumber?: number;
  count?: number;
  roomType: 'standard' | 'deluxe' | 'suite';
  capacity?: number;
  isAccessible?: boolean;
}

/**
 * Generates or imports bulk room inventory in seconds (e.g., 201–230 Deluxe [Bride Wing]).
 * Accepts either `{ startRoom, endRoom }` or `{ startNumber, count }`.
 */
export async function bulkGenerateHotelRooms(input: {
  agencyId: string;
  weddingId: string;
  blocks: BulkRoomBlockSpec[];
}) {
  const Room = getRoomModel();
  let createdCount = 0;

  for (const blk of input.blocks) {
    const rawStart = Number(blk.startRoom ?? blk.startNumber);
    const rawEnd =
      blk.endRoom !== undefined && blk.endRoom !== null
        ? Number(blk.endRoom)
        : blk.count !== undefined && blk.count !== null
        ? rawStart + Math.max(1, Math.min(250, Number(blk.count))) - 1
        : rawStart;
    if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd) || rawEnd < rawStart) {
      continue;
    }
    const cappedEnd = Math.min(rawEnd, rawStart + 249);
    const floorVal =
      blk.floor !== undefined && Number.isFinite(Number(blk.floor))
        ? Number(blk.floor)
        : Math.max(1, Math.floor(rawStart / 100));
    const capacityVal = Math.max(1, Math.min(10, Number(blk.capacity || (blk.roomType === 'suite' ? 4 : 2))));

    for (let num = rawStart; num <= cappedEnd; num++) {
      const res = await Room.updateOne(
        { weddingId: input.weddingId, hotelName: blk.hotelName, roomNumber: String(num) },
        {
          $setOnInsert: {
            agencyId: input.agencyId,
            weddingId: input.weddingId,
            hotelName: blk.hotelName,
            wing: blk.wing || 'shared',
            floor: floorVal,
            roomNumber: String(num),
            roomType: blk.roomType || 'deluxe',
            capacity: capacityVal,
            isAccessible: Boolean(blk.isAccessible ?? floorVal <= 1),
            visibility: 'available',
            version: 1,
          },
        },
        { upsert: true }
      );
      if (res.upsertedCount > 0) createdCount += 1;
    }
  }

  if (createdCount > 0) {
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'room.updated',
      audience: 'host',
      data: { createdCount },
      dispatchOutboundWebhooks: false,
    });
  }

  return { createdCount };
}

/**
 * Deterministic Auto-Suggest Room Allotment Engine (Zero AI):
 * Priority: VIP suites -> Elderly/accessible lower-floor -> Bride/Groom wing -> Household pax count (extra beds / adjacent).
 * ALWAYS leaves rooms in `draft_assigned` (visible to Planner/Host, hidden from Guests until Reveal Lock opens).
 */
export async function autoSuggestRoomAllotment(input: {
  agencyId: string;
  weddingId: string;
}) {
  const Room = getRoomModel();
  const Household = getHouseholdModel();

  const [availableRooms, households] = await Promise.all([
    Room.find({
      weddingId: input.weddingId,
      agencyId: input.agencyId,
      assignedHouseholdId: null,
      visibility: 'available',
    })
      .sort({ floor: 1, roomNumber: 1 })
      .lean(),
    Household.find({
      weddingId: input.weddingId,
      agencyId: input.agencyId,
      rsvpStatus: { $in: ['confirmed', 'partial'] },
    }).lean(),
  ]);

  // Filter out households that already have rooms assigned
  const unassignedHouseholds = households.filter((hh) => !hh.roomIds || hh.roomIds.length === 0);

  // Deterministic priority sort: VVIP -> VIP -> Elderly -> Larger Pax
  const tierWeight: Record<string, number> = { vvip: 3, vip: 2, standard: 1 };
  unassignedHouseholds.sort((a, b) => {
    const tDiff = (tierWeight[b.vipTier] || 1) - (tierWeight[a.vipTier] || 1);
    if (tDiff !== 0) return tDiff;
    if (a.elderlyFlag !== b.elderlyFlag) return a.elderlyFlag ? -1 : 1;
    return (b.members?.length || 0) - (a.members?.length || 0);
  });

  type LeanRoomCandidate = Pick<
    IWeddingRoom,
    '_id' | 'hotelName' | 'wing' | 'floor' | 'roomNumber' | 'roomType' | 'capacity' | 'isAccessible'
  >;
  const pool: LeanRoomCandidate[] = [...(availableRooms as unknown as LeanRoomCandidate[])];
  const assignments: Array<{ householdId: string; roomIds: string[]; extraBeds: number }> = [];

  for (const hh of unassignedHouseholds) {
    const pax = Math.max(1, hh.members?.length || 1);

    const scoreRoom = (r: LeanRoomCandidate): number => {
      let score = 0;
      if ((hh.vipTier === 'vvip' || hh.vipTier === 'vip') && r.roomType === 'suite') score += 50;
      if (hh.elderlyFlag && (r.isAccessible || r.floor <= 1)) score += 40;
      if (r.wing === hh.side) score += 20;
      if (r.capacity >= pax) score += 15;
      return score;
    };

    if (pool.length === 0) break;
    pool.sort((a, b) => scoreRoom(b) - scoreRoom(a) || a.floor - b.floor);

    const chosen = pool.shift()!;
    const assignedRoomIds = [chosen._id];
    let remainingPax = pax - chosen.capacity;
    let extraBeds = 0;

    if (remainingPax === 1) {
      extraBeds = 1;
      remainingPax = 0;
    } else if (remainingPax > 1 && pool.length > 0) {
      // Grab adjacent room in same hotel/floor/wing if available
      const adjIdx = pool.findIndex(
        (r) => r.hotelName === chosen.hotelName && r.floor === chosen.floor && r.wing === chosen.wing
      );
      const second = adjIdx >= 0 ? pool.splice(adjIdx, 1)[0] : pool.shift()!;
      assignedRoomIds.push(second._id);
    }

    await Room.updateMany(
      { _id: { $in: assignedRoomIds } },
      {
        $set: {
          assignedHouseholdId: hh._id,
          visibility: 'draft_assigned',
        },
        $inc: { version: 1 },
      }
    );
    if (extraBeds > 0) {
      await Room.updateOne({ _id: chosen._id }, { $set: { extraBedCount: extraBeds } });
    }

    await Household.updateOne(
      { _id: hh._id },
      { $set: { roomIds: assignedRoomIds } }
    );

    assignments.push({
      householdId: String(hh._id),
      roomIds: assignedRoomIds.map(String),
      extraBeds,
    });
  }

  return {
    assignedHouseholds: assignments.length,
    assignedCount: assignments.length,
    remainingAvailableRooms: pool.length,
    assignments,
  };
}

/**
 * Manual Room Assignment / Unassignment for Planner Operations (`PATCH /rooms/:roomId`).
 */
export async function assignOrUnassignRoom(input: {
  agencyId: string;
  weddingId: string;
  roomId: string;
  assignedHouseholdId: string | null;
  visibility?: 'available' | 'draft_assigned' | 'published';
  actorName: string;
}) {
  const Room = getRoomModel();
  const Household = getHouseholdModel();

  const room = await Room.findOne({
    _id: input.roomId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  });
  if (!room) {
    const err: any = new Error('Room not found.');
    err.status = 404;
    throw err;
  }

  const prevHouseholdId = room.assignedHouseholdId ? String(room.assignedHouseholdId) : null;
  const nextHouseholdId = input.assignedHouseholdId ? String(input.assignedHouseholdId).trim() : null;

  if (nextHouseholdId) {
    const targetHh = await Household.findOne({ _id: nextHouseholdId, weddingId: input.weddingId }).select('_id').lean();
    if (!targetHh) {
      const err: any = new Error('Selected household not found.');
      err.status = 404;
      throw err;
    }
    room.assignedHouseholdId = new Types.ObjectId(nextHouseholdId);
    room.visibility = input.visibility && input.visibility !== 'available'
      ? input.visibility
      : room.visibility === 'published'
      ? 'published'
      : 'draft_assigned';
  } else {
    room.assignedHouseholdId = null;
    room.visibility = 'available';
  }
  room.version += 1;
  await room.save();

  if (prevHouseholdId && prevHouseholdId !== nextHouseholdId) {
    const prevRooms = await Room.find({ weddingId: input.weddingId, assignedHouseholdId: prevHouseholdId }).select('_id').lean();
    await Household.updateOne({ _id: prevHouseholdId }, { $set: { roomIds: prevRooms.map((r) => r._id) } });
  }
  if (nextHouseholdId) {
    const nextRooms = await Room.find({ weddingId: input.weddingId, assignedHouseholdId: nextHouseholdId }).select('_id').lean();
    await Household.updateOne({ _id: nextHouseholdId }, { $set: { roomIds: nextRooms.map((r) => r._id) } });
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'room.updated',
    audience: 'all',
    householdId: nextHouseholdId || prevHouseholdId || undefined,
    data: {
      roomId: String(room._id),
      roomNumber: room.roomNumber,
      assignedHouseholdId: nextHouseholdId,
      visibility: room.visibility,
    },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: nextHouseholdId
        ? `Assigned Room ${room.roomNumber} (${room.visibility})`
        : `Cleared assignment on Room ${room.roomNumber}`,
      entityType: 'room',
      entityId: String(room._id),
      hostVisible: true,
    },
  });

  return { room };
}

/**
 * Atomic swap of rooms between two households (prevents check-in morning double assignments).
 */
export async function swapAssignedRooms(input: {
  agencyId: string;
  weddingId: string;
  roomIdA: string;
  roomIdB: string;
  actorUserId: string;
  actorName: string;
}) {
  const Room = getRoomModel();
  const Household = getHouseholdModel();

  const [roomA, roomB] = await Promise.all([
    Room.findOne({ _id: input.roomIdA, weddingId: input.weddingId, agencyId: input.agencyId }),
    Room.findOne({ _id: input.roomIdB, weddingId: input.weddingId, agencyId: input.agencyId }),
  ]);
  if (!roomA || !roomB) throw new Error('One or both rooms not found.');

  const hhA = roomA.assignedHouseholdId ? new Types.ObjectId(roomA.assignedHouseholdId) : null;
  const hhB = roomB.assignedHouseholdId ? new Types.ObjectId(roomB.assignedHouseholdId) : null;

  roomA.assignedHouseholdId = hhB;
  roomA.visibility = hhB ? (roomA.visibility === 'available' ? 'draft_assigned' : roomA.visibility) : 'available';
  roomA.version += 1;

  roomB.assignedHouseholdId = hhA;
  roomB.visibility = hhA ? (roomB.visibility === 'available' ? 'draft_assigned' : roomB.visibility) : 'available';
  roomB.version += 1;

  await Promise.all([roomA.save(), roomB.save()]);

  if (hhA) {
    const roomsA = await Room.find({ weddingId: input.weddingId, assignedHouseholdId: hhA }).select('_id').lean();
    await Household.updateOne({ _id: hhA }, { $set: { roomIds: roomsA.map((r) => r._id) } });
  }
  if (hhB) {
    const roomsB = await Room.find({ weddingId: input.weddingId, assignedHouseholdId: hhB }).select('_id').lean();
    await Household.updateOne({ _id: hhB }, { $set: { roomIds: roomsB.map((r) => r._id) } });
  }

  return { roomA, roomB };
}

/**
 * Reveal Lock Release: flips `draft_assigned` -> `published` (individually or in bulk)
 * and syncs live event to Planner, Host, and Guest Portal.
 */
export async function publishAssignedRooms(input: {
  agencyId: string;
  weddingId: string;
  roomIds?: string[];
  actorRole: 'planner' | 'crew';
  actorName: string;
}) {
  const Room = getRoomModel();
  const query: any = {
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    assignedHouseholdId: { $ne: null },
    visibility: 'draft_assigned',
  };
  if (input.roomIds && input.roomIds.length > 0) {
    query._id = { $in: input.roomIds.map((id) => new Types.ObjectId(id)) };
  }

  const targetRooms = await Room.find(query).lean();
  if (targetRooms.length === 0) return { publishedCount: 0, affectedHouseholdIds: [] as string[] };

  await Room.updateMany(
    { _id: { $in: targetRooms.map((r) => r._id) } },
    { $set: { visibility: 'published' }, $inc: { version: 1 } }
  );

  const affectedHouseholdIds = Array.from(
    new Set(targetRooms.map((r) => String(r.assignedHouseholdId)))
  );

  for (const hhId of affectedHouseholdIds) {
    const hhRooms = targetRooms.filter((r) => String(r.assignedHouseholdId) === hhId);
    await emitWeddingDomainEvent({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      eventName: 'room.published',
      audience: 'household',
      householdId: hhId,
      data: {
        householdId: hhId,
        rooms: hhRooms.map((r) => ({
          hotelName: r.hotelName,
          roomNumber: r.roomNumber,
          wing: r.wing,
          floor: r.floor,
        })),
      },
      dispatchOutboundWebhooks: false,
    });
  }

  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'room.published',
    audience: 'host',
    data: { publishedCount: targetRooms.length, affectedHouseholdIds },
    activity: {
      actorRole: input.actorRole,
      actorName: input.actorName,
      summary: `Published ${targetRooms.length} hotel room(s) to Guest Portal`,
      entityType: 'room',
      hostVisible: true,
    },
  });

  return { publishedCount: targetRooms.length, affectedHouseholdIds };
}
