import { Types } from 'mongoose';
import ExcelJS from 'exceljs';
import { parse } from 'csv-parse/sync';
import getRoomModel, { IWeddingRoom, RoomPreferredSide, RoomUnitType, RoomVisibility } from '../models/Room';
import getHouseholdModel from '../models/Household';
import getWeddingModelDef from '../models/Wedding';
import { emitWeddingDomainEvent } from '../adapters/events/WeddingEventBus';

export interface BulkRoomBlockSpec {
  hotelName: string;
  wing?: string;
  floor?: string | number;
  unitType?: RoomUnitType;
  startRoom?: number;
  endRoom?: number;
  startNumber?: number;
  count?: number;
  roomListText?: string;
  roomType?: 'standard' | 'deluxe' | 'suite';
  capacity?: number;
  isAccessible?: boolean;
  elderFriendly?: boolean;
  preferredSide?: RoomPreferredSide;
  earlyArrivalReserved?: boolean;
  lateCheckoutReserved?: boolean;
}

export function parseFloorRank(floor?: string | number | null): number {
  if (floor === undefined || floor === null) return 9;
  if (typeof floor === 'number' && Number.isFinite(floor)) return floor;
  const raw = String(floor).trim().toLowerCase();
  if (!raw) return 9;
  if (
    raw === 'g' ||
    raw === 'gf' ||
    raw.includes('ground') ||
    raw.includes('garden') ||
    raw.includes('pool') ||
    raw.includes('lawn')
  ) {
    return 0;
  }
  const m = raw.match(/\d+/);
  return m ? Number(m[0]) : 5;
}

function parseMixedRoomTokens(rawText: string): string[] {
  return Array.from(
    new Set(
      String(rawText || '')
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  ).slice(0, 250);
}

/**
 * Generates or imports bulk room inventory cleanly across multi-hotel properties & free-text wings.
 * Supports `{ startRoom, endRoom }`, `{ startNumber, count }`, OR mixed comma/newline `roomListText`.
 */
export async function bulkGenerateHotelRooms(input: {
  agencyId: string;
  weddingId: string;
  blocks: BulkRoomBlockSpec[];
}) {
  const Room = getRoomModel();
  let createdCount = 0;

  for (const blk of input.blocks) {
    const hotelName = String(blk.hotelName || '').trim() || 'Main Resort';
    const wing = String(blk.wing || '').trim() || 'Main Wing';
    const unitType: RoomUnitType = ['room', 'villa', 'cottage', 'suite', 'tent'].includes(
      String(blk.unitType || '').toLowerCase()
    )
      ? (String(blk.unitType).toLowerCase() as RoomUnitType)
      : blk.roomType === 'suite'
      ? 'suite'
      : 'room';
    const roomType = blk.roomType || (unitType === 'suite' || unitType === 'villa' ? 'suite' : 'deluxe');
    const capacityVal = Math.max(1, Math.min(10, Number(blk.capacity || (roomType === 'suite' ? 4 : 2))));
    const preferredSide: RoomPreferredSide = ['any', 'bride', 'groom', 'vip'].includes(
      String(blk.preferredSide || '').toLowerCase()
    )
      ? (String(blk.preferredSide).toLowerCase() as RoomPreferredSide)
      : 'any';

    let roomEntries: Array<{ roomNumber: string; floorLabel: string }> = [];

    if (blk.roomListText && blk.roomListText.trim()) {
      const tokens = parseMixedRoomTokens(blk.roomListText);
      const fallbackFloor = blk.floor !== undefined && String(blk.floor).trim() ? String(blk.floor).trim() : '1';
      roomEntries = tokens.map((tok) => {
        const numMatch = tok.match(/\d+/);
        const inferredFloor =
          blk.floor !== undefined && String(blk.floor).trim()
            ? fallbackFloor
            : numMatch && Number(numMatch[0]) >= 100
            ? String(Math.floor(Number(numMatch[0]) / 100))
            : fallbackFloor;
        return { roomNumber: tok, floorLabel: inferredFloor };
      });
    } else {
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
      const inferredFloor =
        blk.floor !== undefined && String(blk.floor).trim()
          ? String(blk.floor).trim()
          : String(Math.max(1, Math.floor(rawStart / 100)));
      for (let num = rawStart; num <= cappedEnd; num++) {
        roomEntries.push({ roomNumber: String(num), floorLabel: inferredFloor });
      }
    }

    for (const entry of roomEntries) {
      const floorRank = parseFloorRank(entry.floorLabel);
      const isAcc = Boolean(blk.isAccessible ?? floorRank <= 1);
      const isElder = Boolean(blk.elderFriendly ?? isAcc);
      const res = await Room.updateOne(
        { weddingId: input.weddingId, hotelName, roomNumber: entry.roomNumber },
        {
          $setOnInsert: {
            agencyId: input.agencyId,
            weddingId: input.weddingId,
            hotelName,
            wing,
            floor: entry.floorLabel,
            unitType,
            roomNumber: entry.roomNumber,
            roomType,
            capacity: capacityVal,
            isAccessible: isAcc,
            elderFriendly: isElder,
            preferredSide,
            earlyArrivalReserved: Boolean(blk.earlyArrivalReserved),
            lateCheckoutReserved: Boolean(blk.lateCheckoutReserved),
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
 * Imports mixed hotel rooms cleanly from uploaded CSV text (`hotelName,wing,floor,unitType,roomNumber,roomType,capacity,preferredSide,elderFriendly`).
 */
export async function importRoomsFromCsv(input: {
  agencyId: string;
  weddingId: string;
  csvText: string;
  defaultHotelName?: string;
}) {
  const rows = parse(input.csvText || '', {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  }) as Record<string, string>[];

  const blocks: BulkRoomBlockSpec[] = [];
  for (const row of rows.slice(0, 400)) {
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const hit = Object.keys(row).find((rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === k.toLowerCase().replace(/[^a-z0-9]/g, ''));
        if (hit && row[hit]) return String(row[hit]).trim();
      }
      return '';
    };
    const roomNumber = pick('roomNumber', 'room', 'unit', 'roomNo', 'number');
    if (!roomNumber) continue;
    blocks.push({
      hotelName: pick('hotelName', 'hotel', 'property') || input.defaultHotelName || 'Main Resort',
      wing: pick('wing', 'block', 'zone') || 'Main Wing',
      floor: pick('floor', 'level') || '1',
      unitType: (pick('unitType', 'kind') || 'room').toLowerCase() as RoomUnitType,
      roomListText: roomNumber,
      roomType: (pick('roomType', 'category') || 'deluxe').toLowerCase() as 'standard' | 'deluxe' | 'suite',
      capacity: Number(pick('capacity', 'pax')) || 2,
      preferredSide: (pick('preferredSide', 'side') || 'any').toLowerCase() as RoomPreferredSide,
      elderFriendly: ['1', 'true', 'yes', 'y'].includes(pick('elderFriendly', 'elder', 'accessible').toLowerCase()),
      earlyArrivalReserved: ['1', 'true', 'yes', 'y'].includes(pick('earlyArrivalReserved', 'earlyArrival').toLowerCase()),
    });
  }

  const out = await bulkGenerateHotelRooms({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    blocks,
  });

  return { parsedRows: rows.length, createdCount: out.createdCount };
}

/**
 * Imports mixed hotel rooms cleanly from an uploaded `.xlsx` or `.csv` file buffer.
 */
export async function importRoomsFromFileBuffer(input: {
  agencyId: string;
  weddingId: string;
  fileBuffer: Buffer;
  fileName: string;
  defaultHotelName?: string;
}) {
  const lower = String(input.fileName || '').toLowerCase();
  let rows: Record<string, string>[] = [];
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(input.fileBuffer as any);
    const sheet = wb.worksheets[0];
    if (sheet) {
      const headers: string[] = [];
      sheet.eachRow((row, rowNum) => {
        const vals = row.values as any[];
        if (rowNum === 1) {
          for (let i = 1; i < vals.length; i++) {
            headers[i] = String(vals[i] ?? '').trim();
          }
        } else {
          const obj: Record<string, string> = {};
          for (let i = 1; i < headers.length; i++) {
            if (headers[i]) obj[headers[i]] = String(vals[i] ?? '').trim();
          }
          if (Object.values(obj).some((v) => v !== '')) rows.push(obj);
        }
      });
    }
  } else {
    const text = input.fileBuffer.toString('utf8').replace(/^\uFEFF/, '');
    return importRoomsFromCsv({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      csvText: text,
      defaultHotelName: input.defaultHotelName,
    });
  }

  const blocks: BulkRoomBlockSpec[] = [];
  for (const row of rows.slice(0, 400)) {
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const hit = Object.keys(row).find(
          (rk) => rk.toLowerCase().replace(/[^a-z0-9]/g, '') === k.toLowerCase().replace(/[^a-z0-9]/g, '')
        );
        if (hit && row[hit]) return String(row[hit]).trim();
      }
      return '';
    };
    const roomNumber = pick('roomNumber', 'room', 'unit', 'roomNo', 'number');
    if (!roomNumber) continue;
    blocks.push({
      hotelName: pick('hotelName', 'hotel', 'property') || input.defaultHotelName || 'Main Resort',
      wing: pick('wing', 'block', 'zone') || 'Main Wing',
      floor: pick('floor', 'level') || '1',
      unitType: (pick('unitType', 'kind') || 'room').toLowerCase() as RoomUnitType,
      roomListText: roomNumber,
      roomType: (pick('roomType', 'category') || 'deluxe').toLowerCase() as 'standard' | 'deluxe' | 'suite',
      capacity: Number(pick('capacity', 'pax')) || 2,
      preferredSide: (pick('preferredSide', 'side') || 'any').toLowerCase() as RoomPreferredSide,
      elderFriendly: ['1', 'true', 'yes', 'y'].includes(pick('elderFriendly', 'elder', 'accessible').toLowerCase()),
      earlyArrivalReserved: ['1', 'true', 'yes', 'y'].includes(
        pick('earlyArrivalReserved', 'earlyArrival').toLowerCase()
      ),
    });
  }

  const out = await bulkGenerateHotelRooms({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    blocks,
  });
  return { parsedRows: rows.length, createdCount: out.createdCount };
}

/**
 * Single source of truth for whether a Household belongs in the Rooms "Needs Room" queue
 * and is eligible for deterministic Auto-Suggest Rooms.
 * - Explicitly `needsRoom === 'yes'` -> ELIGIBLE
 * - Explicitly `needsRoom === 'own_stay' | 'not_needed'` -> EXCLUDED
 * - Legacy/unknown (`'unknown'` or unset) -> eligible ONLY when `guestOrigin !== 'local'`
 */
export function doesHouseholdNeedRoom(hh: {
  needsRoom?: string;
  stayNeeded?: string;
  guestOrigin?: string;
  rsvpStatus?: string;
}): boolean {
  const { doesHouseholdNeedRoomCanonical } = require('../utils/weddingStatusCanonical');
  return doesHouseholdNeedRoomCanonical(hh);
}

/**
 * Deterministic Auto-Suggest Room Allotment Engine (Zero AI):
 * - Manual assignment by default: runs ONLY when planner explicitly triggers Auto-Assign.
 * - Strictly excludes Early-Arrival / Late-Checkout households and rooms so Early Arrival remains 100% manual.
 * - Honors hostPreferenceNote, elderFriendly, preferredSide, VIP tier, and property/wing/floor proximity clustering.
 * - ALWAYS saves as `draft_assigned` (Reveal Lock stays closed until published).
 */
export async function autoSuggestRoomAllotment(input: {
  agencyId: string;
  weddingId: string;
}) {
  const Room = getRoomModel();
  const Household = getHouseholdModel();
  const Wedding = getWeddingModelDef();

  const [availableRooms, households, wedding] = await Promise.all([
    Room.find({
      weddingId: input.weddingId,
      agencyId: input.agencyId,
      assignedHouseholdId: null,
      visibility: 'available',
      earlyArrivalReserved: { $ne: true },
      lateCheckoutReserved: { $ne: true },
    })
      .sort({ hotelName: 1, wing: 1, floor: 1, roomNumber: 1 })
      .lean(),
    Household.find({
      weddingId: input.weddingId,
      agencyId: input.agencyId,
      rsvpStatus: { $in: ['confirmed', 'partial'] },
    }).lean(),
    Wedding.findOne({ _id: input.weddingId, agencyId: input.agencyId })
      .select('startDate rsvpConfig')
      .lean(),
  ]);

  const checkInThresholdMs = wedding?.startDate
    ? new Date(wedding.startDate).getTime() - 12 * 3600 * 1000
    : null;

  const isEarlyOrLateHousehold = (hh: any): boolean => {
    if (hh.earlyArrivalRequested || hh.lateCheckoutRequested) return true;
    if (!checkInThresholdMs) return false;
    return (hh.members || []).some((m: any) =>
      (m.travelLegs || []).some(
        (leg: any) =>
          leg.direction === 'arrival' &&
          leg.arrivalTime &&
          new Date(leg.arrivalTime).getTime() < checkInThresholdMs
      )
    );
  };

  let skippedEarlyArrivalCount = 0;
  let skippedNotNeedingRoomCount = 0;
  const unassignedHouseholds = households.filter((hh) => {
    if (hh.roomIds && hh.roomIds.length > 0) return false;
    if (!doesHouseholdNeedRoom(hh as any)) {
      skippedNotNeedingRoomCount += 1;
      return false;
    }
    if (isEarlyOrLateHousehold(hh)) {
      skippedEarlyArrivalCount += 1;
      return false;
    }
    return true;
  });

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
    | '_id'
    | 'hotelName'
    | 'wing'
    | 'floor'
    | 'unitType'
    | 'roomNumber'
    | 'roomType'
    | 'capacity'
    | 'isAccessible'
    | 'elderFriendly'
    | 'preferredSide'
    | 'hostPreferenceNote'
  >;
  const pool: LeanRoomCandidate[] = [...(availableRooms as unknown as LeanRoomCandidate[])];
  const assignedPropertyBySide = new Map<string, { hotelName: string; wing: string }>();
  const assignments: Array<{ householdId: string; roomIds: string[]; extraBeds: number }> = [];

  for (const hh of unassignedHouseholds) {
    const pax = Math.max(1, hh.members?.length || 1);
    const sideAnchor = assignedPropertyBySide.get(String(hh.side || 'bride'));

    const scoreRoom = (r: LeanRoomCandidate): number => {
      let score = 0;
      const floorRank = parseFloorRank(r.floor);
      const note = String(r.hostPreferenceNote || '').toLowerCase();
      const isElderRoom = Boolean(r.elderFriendly || r.isAccessible || floorRank <= 1);
      const isVipRoom = r.roomType === 'suite' || r.unitType === 'suite' || r.unitType === 'villa' || r.preferredSide === 'vip';

      if ((hh.vipTier === 'vvip' || hh.vipTier === 'vip') && isVipRoom) score += 50;
      if (hh.elderlyFlag && isElderRoom) score += 45;
      if (r.preferredSide && r.preferredSide === hh.side) score += 30;
      if (String(r.wing || '').toLowerCase().includes(String(hh.side || '').toLowerCase())) score += 20;
      if (note && (hh.elderlyFlag && /elder|lift|ground|wheelchair|dada|nana|senior/.test(note))) score += 35;
      if (note && ((hh.vipTier === 'vvip' || hh.vipTier === 'vip') && /vip|parent|suite|family|couple/.test(note))) score += 35;
      if (sideAnchor && r.hotelName === sideAnchor.hotelName && r.wing === sideAnchor.wing) score += 18;
      if (r.capacity >= pax) score += 15;
      return score;
    };

    if (pool.length === 0) break;
    pool.sort(
      (a, b) =>
        scoreRoom(b) - scoreRoom(a) || parseFloorRank(a.floor) - parseFloorRank(b.floor)
    );

    const chosen = pool.shift()!;
    if (!sideAnchor && hh.side) {
      assignedPropertyBySide.set(String(hh.side), {
        hotelName: chosen.hotelName,
        wing: chosen.wing,
      });
    }

    const assignedRoomIds = [chosen._id];
    let remainingPax = pax - Math.max(1, Number(chosen.capacity || 2));
    let extraBeds = 0;

    while (remainingPax > 0) {
      if (remainingPax === 1 && (extraBeds === 0 && (assignedRoomIds.length === 1 || pool.length === 0))) {
        extraBeds = 1;
        remainingPax = 0;
        break;
      }
      if (pool.length === 0) break;

      let adjIdx = pool.findIndex(
        (r) => r.hotelName === chosen.hotelName && r.wing === chosen.wing && r.floor === chosen.floor
      );
      if (adjIdx < 0) {
        adjIdx = pool.findIndex((r) => r.hotelName === chosen.hotelName && r.wing === chosen.wing);
      }
      if (adjIdx < 0) {
        adjIdx = pool.findIndex((r) => r.hotelName === chosen.hotelName);
      }
      const nextRoom = adjIdx >= 0 ? pool.splice(adjIdx, 1)[0] : pool.shift()!;
      assignedRoomIds.push(nextRoom._id);
      remainingPax -= Math.max(1, Number(nextRoom.capacity || 2));
    }

    await Room.updateMany(
      { _id: { $in: assignedRoomIds }, agencyId: input.agencyId, weddingId: input.weddingId },
      {
        $set: {
          assignedHouseholdId: hh._id,
          visibility: 'draft_assigned',
        },
        $inc: { version: 1 },
      }
    );
    if (extraBeds > 0) {
      await Room.updateOne(
        { _id: chosen._id, agencyId: input.agencyId, weddingId: input.weddingId },
        { $set: { extraBedCount: extraBeds } }
      );
    }

    await Household.updateOne(
      { _id: hh._id, agencyId: input.agencyId, weddingId: input.weddingId },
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
    skippedEarlyArrivalCount,
    skippedNotNeedingRoomCount,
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
  assignedHouseholdId?: string | null;
  visibility?: RoomVisibility;
  expectedVersion?: number;
  keyHandedOver?: boolean;
  hamperPlaced?: boolean;
  hamperStatus?: 'not_needed' | 'pending' | 'packed' | 'placed_in_room' | 'handed_over';
  hamperTier?: string;
  hamperNotes?: string;
  hotelName?: string;
  wing?: string;
  floor?: string | number;
  unitType?: RoomUnitType;
  roomType?: 'standard' | 'deluxe' | 'suite';
  capacity?: number;
  extraBedCount?: number;
  isAccessible?: boolean;
  elderFriendly?: boolean;
  preferredSide?: RoomPreferredSide;
  earlyArrivalReserved?: boolean;
  lateCheckoutReserved?: boolean;
  hostPreferenceNote?: string;
  actorName: string;
}) {
  const Room = getRoomModel();
  const Household = getHouseholdModel();

  const currentRoom = await Room.findOne({
    _id: input.roomId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
  }).lean();
  if (!currentRoom) {
    const err: any = new Error('Room not found.');
    err.status = 404;
    throw err;
  }

  if (
    input.expectedVersion !== undefined &&
    Number.isFinite(Number(input.expectedVersion)) &&
    currentRoom.version !== Number(input.expectedVersion)
  ) {
    const err: any = new Error('Another planner just updated this room. Please refresh and try again.');
    err.status = 409;
    err.code = 'ROOM_VERSION_CONFLICT';
    throw err;
  }

  const prevHouseholdId = currentRoom.assignedHouseholdId ? String(currentRoom.assignedHouseholdId) : null;
  const hasAssignChange = input.assignedHouseholdId !== undefined;
  const nextHouseholdId = hasAssignChange
    ? input.assignedHouseholdId
      ? String(input.assignedHouseholdId).trim()
      : null
    : prevHouseholdId;

  const updateFields: Record<string, any> = {};
  let effectiveAssignedId: any = currentRoom.assignedHouseholdId || null;
  let effectiveVisibility: RoomVisibility = currentRoom.visibility;

  if (hasAssignChange) {
    if (nextHouseholdId) {
      const targetHh = await Household.findOne({ _id: nextHouseholdId, weddingId: input.weddingId })
        .select('_id')
        .lean();
      if (!targetHh) {
        const err: any = new Error('Selected household not found.');
        err.status = 404;
        throw err;
      }
      effectiveAssignedId = new Types.ObjectId(nextHouseholdId);
      effectiveVisibility =
        input.visibility && input.visibility !== 'available'
          ? input.visibility
          : currentRoom.visibility === 'published'
          ? 'published'
          : 'draft_assigned';
      updateFields.assignedHouseholdId = effectiveAssignedId;
      updateFields.visibility = effectiveVisibility;
    } else {
      effectiveAssignedId = null;
      effectiveVisibility = 'available';
      updateFields.assignedHouseholdId = null;
      updateFields.visibility = 'available';
    }
  } else if (input.visibility) {
    effectiveVisibility = input.visibility;
    updateFields.visibility = input.visibility;
  }

  if (input.hotelName !== undefined && String(input.hotelName).trim()) {
    updateFields.hotelName = String(input.hotelName).trim();
  }
  if (input.wing !== undefined && String(input.wing).trim()) {
    updateFields.wing = String(input.wing).trim();
  }
  if (input.floor !== undefined && String(input.floor).trim()) {
    updateFields.floor = String(input.floor).trim();
  }
  if (input.unitType && ['room', 'villa', 'cottage', 'suite', 'tent'].includes(input.unitType)) {
    updateFields.unitType = input.unitType;
  }
  if (input.roomType && ['standard', 'deluxe', 'suite'].includes(input.roomType)) {
    updateFields.roomType = input.roomType;
  }
  if (input.capacity !== undefined && Number.isFinite(Number(input.capacity))) {
    updateFields.capacity = Math.max(1, Math.min(10, Number(input.capacity)));
  }
  if (input.extraBedCount !== undefined && Number.isFinite(Number(input.extraBedCount))) {
    updateFields.extraBedCount = Math.max(0, Math.min(5, Number(input.extraBedCount)));
  }
  if (input.isAccessible !== undefined) updateFields.isAccessible = Boolean(input.isAccessible);
  if (input.elderFriendly !== undefined) updateFields.elderFriendly = Boolean(input.elderFriendly);
  if (input.preferredSide && ['any', 'bride', 'groom', 'vip'].includes(input.preferredSide)) {
    updateFields.preferredSide = input.preferredSide;
  }
  if (input.earlyArrivalReserved !== undefined) {
    updateFields.earlyArrivalReserved = Boolean(input.earlyArrivalReserved);
  }
  if (input.lateCheckoutReserved !== undefined) {
    updateFields.lateCheckoutReserved = Boolean(input.lateCheckoutReserved);
  }
  if (input.hostPreferenceNote !== undefined) {
    updateFields.hostPreferenceNote = String(input.hostPreferenceNote).trim().slice(0, 240);
  }
  const validHamperStatuses = new Set(['not_needed', 'pending', 'packed', 'placed_in_room', 'handed_over']);
  if (input.hamperStatus && validHamperStatuses.has(input.hamperStatus)) {
    updateFields.hamperStatus = input.hamperStatus;
    updateFields.hamperPlaced =
      input.hamperStatus === 'placed_in_room' || input.hamperStatus === 'handed_over';
    updateFields.hamperUpdatedBy = input.actorName || 'Planner';
    updateFields.hamperUpdatedAt = new Date();
  } else if (input.hamperPlaced !== undefined) {
    updateFields.hamperPlaced = Boolean(input.hamperPlaced);
    if (input.hamperPlaced) {
      updateFields.hamperStatus = 'placed_in_room';
    } else if (
      currentRoom.hamperStatus === 'placed_in_room' ||
      currentRoom.hamperStatus === 'handed_over'
    ) {
      updateFields.hamperStatus = 'packed';
    }
    updateFields.hamperUpdatedBy = input.actorName || 'Planner';
    updateFields.hamperUpdatedAt = new Date();
  }
  if (input.hamperTier !== undefined) {
    updateFields.hamperTier = String(input.hamperTier || '').trim().slice(0, 60);
    updateFields.hamperUpdatedBy = input.actorName || 'Planner';
    updateFields.hamperUpdatedAt = new Date();
  }
  if (input.hamperNotes !== undefined) {
    updateFields.hamperNotes = String(input.hamperNotes || '').trim().slice(0, 400);
    updateFields.hamperUpdatedBy = input.actorName || 'Planner';
    updateFields.hamperUpdatedAt = new Date();
  }
  if (!effectiveAssignedId && currentRoom.assignedHouseholdId) {
    updateFields.keyHandedOver = false;
    updateFields.keyHandedOverAt = null;
    if (input.hamperStatus === undefined && input.hamperPlaced === undefined) {
      updateFields.hamperPlaced = false;
      updateFields.hamperStatus = 'not_needed';
      updateFields.hamperTier = '';
      updateFields.hamperNotes = '';
    }
  }
  if (input.keyHandedOver !== undefined) {
    const keyHandedOver = Boolean(input.keyHandedOver);
    updateFields.keyHandedOver = keyHandedOver;
    updateFields.keyHandedOverAt = keyHandedOver ? new Date() : null;
    if (keyHandedOver && effectiveAssignedId && effectiveVisibility !== 'maintenance') {
      updateFields.visibility = 'checked_in';
    } else if (!keyHandedOver && effectiveVisibility === 'checked_in' && effectiveAssignedId) {
      updateFields.visibility = 'published';
    }
  }

  const casFilter: Record<string, any> = {
    _id: input.roomId,
    weddingId: input.weddingId,
    agencyId: input.agencyId,
    version:
      input.expectedVersion !== undefined && Number.isFinite(Number(input.expectedVersion))
        ? Number(input.expectedVersion)
        : currentRoom.version,
  };
  const room = await Room.findOneAndUpdate(
    casFilter,
    { $set: updateFields, $inc: { version: 1 } },
    { new: true }
  );
  if (!room) {
    const err: any = new Error('Another planner just updated this room. Please refresh and try again.');
    err.status = 409;
    err.code = 'ROOM_VERSION_CONFLICT';
    throw err;
  }

  if (hasAssignChange && prevHouseholdId && prevHouseholdId !== nextHouseholdId) {
    const prevRooms = await Room.find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      assignedHouseholdId: prevHouseholdId,
    })
      .select('_id')
      .lean();
    await Household.updateOne(
      { _id: prevHouseholdId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { roomIds: prevRooms.map((r) => r._id) } }
    );
  }
  if (hasAssignChange && nextHouseholdId) {
    const nextRooms = await Room.find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      assignedHouseholdId: nextHouseholdId,
    })
      .select('_id')
      .lean();
    await Household.updateOne(
      { _id: nextHouseholdId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { roomIds: nextRooms.map((r) => r._id) } }
    );
  }

  const sseAudience =
    room.visibility === 'published' || room.visibility === 'checked_in' ? 'household' : 'host';
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'room.updated',
    audience: sseAudience,
    householdId: sseAudience === 'household' ? nextHouseholdId || prevHouseholdId || undefined : undefined,
    data: {
      roomId: String(room._id),
      roomNumber: room.roomNumber,
      assignedHouseholdId: nextHouseholdId,
      visibility: room.visibility,
    },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: hasAssignChange
        ? nextHouseholdId
          ? `Assigned Room ${room.roomNumber} (${room.visibility})`
          : `Cleared assignment on Room ${room.roomNumber}`
        : `Updated Room ${room.roomNumber} details`,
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

  const [rawA, rawB] = await Promise.all([
    Room.findOne({ _id: input.roomIdA, weddingId: input.weddingId, agencyId: input.agencyId }).lean(),
    Room.findOne({ _id: input.roomIdB, weddingId: input.weddingId, agencyId: input.agencyId }).lean(),
  ]);
  if (!rawA || !rawB) throw new Error('One or both rooms not found.');

  const hhA = rawA.assignedHouseholdId ? new Types.ObjectId(rawA.assignedHouseholdId) : null;
  const hhB = rawB.assignedHouseholdId ? new Types.ObjectId(rawB.assignedHouseholdId) : null;
  const nextVisA = hhB ? (rawA.visibility === 'available' ? 'draft_assigned' : rawA.visibility) : 'available';
  const nextVisB = hhA ? (rawB.visibility === 'available' ? 'draft_assigned' : rawB.visibility) : 'available';

  const roomA = await Room.findOneAndUpdate(
    { _id: rawA._id, weddingId: input.weddingId, agencyId: input.agencyId, version: rawA.version },
    { $set: { assignedHouseholdId: hhB, visibility: nextVisA }, $inc: { version: 1 } },
    { new: true }
  );
  if (!roomA) {
    const err: any = new Error('Another planner just updated one of these rooms. Please refresh and try again.');
    err.status = 409;
    err.code = 'ROOM_VERSION_CONFLICT';
    throw err;
  }

  const roomB = await Room.findOneAndUpdate(
    { _id: rawB._id, weddingId: input.weddingId, agencyId: input.agencyId, version: rawB.version },
    { $set: { assignedHouseholdId: hhA, visibility: nextVisB }, $inc: { version: 1 } },
    { new: true }
  );
  if (!roomB) {
    await Room.updateOne(
      { _id: rawA._id, weddingId: input.weddingId, agencyId: input.agencyId },
      { $set: { assignedHouseholdId: hhA, visibility: rawA.visibility }, $inc: { version: 1 } }
    );
    const err: any = new Error('Another planner just updated one of these rooms. Please refresh and try again.');
    err.status = 409;
    err.code = 'ROOM_VERSION_CONFLICT';
    throw err;
  }

  if (hhA) {
    const roomsA = await Room.find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      assignedHouseholdId: hhA,
    })
      .select('_id')
      .lean();
    await Household.updateOne(
      { _id: hhA, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { roomIds: roomsA.map((r) => r._id) } }
    );
  }
  if (hhB) {
    const roomsB = await Room.find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      assignedHouseholdId: hhB,
    })
      .select('_id')
      .lean();
    await Household.updateOne(
      { _id: hhB, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { roomIds: roomsB.map((r) => r._id) } }
    );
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
    {
      _id: { $in: targetRooms.map((r) => r._id) },
      agencyId: input.agencyId,
      weddingId: input.weddingId,
    },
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
