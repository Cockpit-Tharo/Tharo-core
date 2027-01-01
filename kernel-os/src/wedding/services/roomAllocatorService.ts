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
    const preferredSide: RoomPreferredSide = ['any', 'bride', 'groom'].includes(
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
 * Single source of truth for whether a Household belongs in the Rooms "Needs Room" queue.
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
      const requestedVis =
        input.visibility === 'draft_assigned' ? 'published' : input.visibility;
      if (
        requestedVis === 'maintenance' ||
        (!requestedVis && currentRoom.visibility === 'maintenance')
      ) {
        if (requestedVis === 'maintenance' && nextHouseholdId === prevHouseholdId) {
          // Switching an occupied room to maintenance unassigns its occupant cleanly
          effectiveAssignedId = null;
          effectiveVisibility = 'maintenance';
          updateFields.assignedHouseholdId = null;
          updateFields.visibility = 'maintenance';
        } else {
          const err: any = new Error('Cannot assign a household while room is set to maintenance.');
          err.status = 400;
          err.code = 'ROOM_MAINTENANCE_CANNOT_ASSIGN';
          throw err;
        }
      } else {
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
          requestedVis && requestedVis !== 'available'
            ? requestedVis
            : currentRoom.visibility === 'checked_in'
            ? 'checked_in'
            : 'published';
        updateFields.assignedHouseholdId = effectiveAssignedId;
        updateFields.visibility = effectiveVisibility;
      }
    } else {
      effectiveAssignedId = null;
      effectiveVisibility = input.visibility === 'maintenance' ? 'maintenance' : 'available';
      updateFields.assignedHouseholdId = null;
      updateFields.visibility = effectiveVisibility;
    }
  } else if (input.visibility) {
    effectiveVisibility =
      input.visibility === 'draft_assigned' ? 'published' : input.visibility;
    updateFields.visibility = effectiveVisibility;
    if (effectiveVisibility === 'maintenance' && effectiveAssignedId) {
      effectiveAssignedId = null;
      updateFields.assignedHouseholdId = null;
    } else if (effectiveVisibility === 'available' && effectiveAssignedId) {
      effectiveAssignedId = null;
      updateFields.assignedHouseholdId = null;
    }
  }

  // Keep keyHandedOver strictly synchronized with visibility changes unless explicitly toggled
  if (input.keyHandedOver === undefined) {
    if (effectiveVisibility === 'checked_in' && effectiveAssignedId) {
      updateFields.keyHandedOver = true;
      updateFields.keyHandedOverAt = currentRoom.keyHandedOverAt || new Date();
    } else if (input.visibility && effectiveVisibility !== 'checked_in') {
      updateFields.keyHandedOver = false;
      updateFields.keyHandedOverAt = null;
    }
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
  if (input.preferredSide && ['any', 'bride', 'groom'].includes(input.preferredSide)) {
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
  } else if ((currentRoom.hamperStatus || 'not_needed') === 'not_needed' && currentRoom.hamperPlaced) {
    updateFields.hamperPlaced = false;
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
  if (!effectiveAssignedId || effectiveVisibility === 'maintenance') {
    updateFields.keyHandedOver = false;
    updateFields.keyHandedOverAt = null;
  } else if (input.keyHandedOver !== undefined) {
    const keyHandedOver = Boolean(input.keyHandedOver);
    updateFields.keyHandedOver = keyHandedOver;
    updateFields.keyHandedOverAt = keyHandedOver ? new Date() : null;
    if (keyHandedOver && effectiveAssignedId) {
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

  const finalNextHouseholdId = effectiveAssignedId ? String(effectiveAssignedId) : null;
  const assignModified = prevHouseholdId !== finalNextHouseholdId;

  if (assignModified && prevHouseholdId && prevHouseholdId !== finalNextHouseholdId) {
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
  if (assignModified && finalNextHouseholdId) {
    const nextRooms = await Room.find({
      agencyId: input.agencyId,
      weddingId: input.weddingId,
      assignedHouseholdId: finalNextHouseholdId,
    })
      .select('_id')
      .lean();
    await Household.updateOne(
      { _id: finalNextHouseholdId, agencyId: input.agencyId, weddingId: input.weddingId },
      { $set: { roomIds: nextRooms.map((r) => r._id) } }
    );
  }

  const affectedHouseholdIds = Array.from(
    new Set(
      [prevHouseholdId, finalNextHouseholdId].filter((x): x is string => Boolean(x))
    )
  );
  const wasOrIsGuestVisible =
    room.visibility === 'published' ||
    room.visibility === 'checked_in' ||
    currentRoom.visibility === 'published' ||
    currentRoom.visibility === 'checked_in';
  const sseAudience = wasOrIsGuestVisible && affectedHouseholdIds.length > 0 ? 'household' : 'host';
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'room.updated',
    audience: sseAudience,
    householdId: sseAudience === 'household' ? finalNextHouseholdId || prevHouseholdId || undefined : undefined,
    householdIds: sseAudience === 'household' ? affectedHouseholdIds : undefined,
    data: {
      roomId: String(room._id),
      roomNumber: room.roomNumber,
      assignedHouseholdId: finalNextHouseholdId,
      prevHouseholdId,
      visibility: room.visibility,
    },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: assignModified
        ? finalNextHouseholdId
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
  if (rawA.visibility === 'maintenance' || rawB.visibility === 'maintenance') {
    const err: any = new Error('Maintenance rooms cannot be swapped.');
    err.status = 400;
    err.code = 'ROOM_MAINTENANCE_CANNOT_SWAP';
    throw err;
  }

  const hhA = rawA.assignedHouseholdId ? new Types.ObjectId(rawA.assignedHouseholdId) : null;
  const hhB = rawB.assignedHouseholdId ? new Types.ObjectId(rawB.assignedHouseholdId) : null;
  const nextVisA = hhB ? 'published' : 'available';
  const nextVisB = hhA ? 'published' : 'available';

  const resetOnEmpty = (hasOccupant: boolean) => ({
    keyHandedOver: false,
    keyHandedOverAt: null,
    ...(!hasOccupant
      ? {
          hamperPlaced: false,
          hamperStatus: 'not_needed',
          hamperTier: '',
          hamperNotes: '',
        }
      : {}),
  });

  const roomA = await Room.findOneAndUpdate(
    { _id: rawA._id, weddingId: input.weddingId, agencyId: input.agencyId, version: rawA.version },
    {
      $set: { assignedHouseholdId: hhB, visibility: nextVisA, ...resetOnEmpty(Boolean(hhB)) },
      $inc: { version: 1 },
    },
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
    {
      $set: { assignedHouseholdId: hhA, visibility: nextVisB, ...resetOnEmpty(Boolean(hhA)) },
      $inc: { version: 1 },
    },
    { new: true }
  );
  if (!roomB) {
    await Room.updateOne(
      { _id: rawA._id, weddingId: input.weddingId, agencyId: input.agencyId },
      {
        $set: {
          assignedHouseholdId: hhA,
          visibility: rawA.visibility,
          keyHandedOver: rawA.keyHandedOver,
          keyHandedOverAt: rawA.keyHandedOverAt || null,
          hamperPlaced: rawA.hamperPlaced,
          hamperStatus: rawA.hamperStatus || 'not_needed',
          hamperTier: rawA.hamperTier || '',
          hamperNotes: rawA.hamperNotes || '',
        },
        $inc: { version: 1 },
      }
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

  const swapHouseholdIds = [hhA && String(hhA), hhB && String(hhB)].filter(
    (x): x is string => Boolean(x)
  );
  await emitWeddingDomainEvent({
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: 'room.updated',
    audience: swapHouseholdIds.length > 0 ? 'household' : 'host',
    householdId: swapHouseholdIds[0],
    householdIds: swapHouseholdIds,
    data: {
      swapped: true,
      roomIds: [String(roomA._id), String(roomB._id)],
      householdIds: swapHouseholdIds,
    },
    activity: {
      actorRole: 'planner',
      actorName: input.actorName,
      summary: `Swapped Room ${roomA.roomNumber} and Room ${roomB.roomNumber}`,
      entityType: 'room',
      entityId: String(roomA._id),
      hostVisible: true,
    },
  });

  return { roomA, roomB };
}
