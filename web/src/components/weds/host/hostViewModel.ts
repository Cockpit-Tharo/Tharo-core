'use client';

import {
  buildHospitalityEntries,
  formatCeremonyTimeRange,
  formatOriginLabel,
  formatShortVenueTime,
  formatUnitLabel,
  groupCeremoniesByDay,
  isLocalGuestOrigin,
} from '../shared/consumerHelpers';

export type HostPillTone =
  | 'positive'
  | 'positive-rich'
  | 'waiting'
  | 'alert'
  | 'neutral'
  | 'bronze';

export type HostGuestStatusFilter = 'all' | 'confirmed' | 'pending' | 'declined';
export type HostArrivalState =
  | 'arrived'
  | 'picked_up'
  | 'driver_assigned'
  | 'awaiting_driver'
  | 'details_pending';
export type HostArrivalFilter =
  | 'all'
  | 'arrived_or_picked_up'
  | 'driver_assigned'
  | 'awaiting_driver'
  | 'details_pending';
export type HostStayState =
  | 'checked_in'
  | 'room_allotted'
  | 'pending_allotment'
  | 'own_stay';
export type HostStayFilter =
  | 'all'
  | 'room_allotted'
  | 'pending_allotment'
  | 'checked_in'
  | 'own_stay';

export interface AnnotatedTravelLeg {
  id: string;
  direction: 'arrival' | 'departure';
  mode: string;
  carrierCode?: string;
  arrivalTime?: string;
  departureTime?: string;
  originCity?: string;
  destinationCity?: string;
  terminalOrStation?: string;
  pnrOrBookingRef?: string;
  bookingStatus?: string;
  pickupStatus?: string;
  hasTicket: boolean;
  memberId: string;
  memberName: string;
  matchedBatch?: any;
}

export interface HouseholdArrivalRecord {
  household: any;
  householdId: string;
  memberCount: number;
  originLabel: string;
  state: HostArrivalState;
  pillLabel: string;
  pillTone: HostPillTone;
  arrivalLegs: AnnotatedTravelLeg[];
  departureLegs: AnnotatedTravelLeg[];
  primaryArrivalLeg: AnnotatedTravelLeg | null;
  primaryDepartureLeg: AnnotatedTravelLeg | null;
  matchedBatches: any[];
  hasAnyTicket: boolean;
  earliestArrivalMs: number;
  earliestDepartureMs: number;
}

export interface HouseholdStayRecord {
  household: any;
  householdId: string;
  memberCount: number;
  originLabel: string;
  assignedRooms: any[];
  isStayNeeded: boolean;
  isOwnStay: boolean;
  allCheckedIn: boolean;
  anyCheckedIn: boolean;
  state: HostStayState;
  pillLabel: string;
  pillTone: HostPillTone;
  hotels: string[];
  summaryLine: string;
}

export interface CeremonyGuestStats {
  invitedFamilies: number;
  invitedGuests: number;
  confirmedGuests: number;
  pendingGuests: number;
  declinedGuests: number;
  readinessPct: number;
}

export interface HostMetrics {
  attendingGuestsCount: number;
  repliedFamiliesCount: number;
  confirmedFamiliesCount: number;
  pendingFamiliesCount: number;
  maybeFamiliesCount: number;
  declinedFamiliesCount: number;
  totalFamiliesCount: number;
  allottedFamiliesCount: number;
  stayNeededFamiliesCount: number;
  ownStayFamiliesCount: number;
  arrivedFamiliesCount: number;
  arrivalTrackedFamiliesCount: number;
  pendingArrivalFamiliesCount: number;
  travelDetailsReceivedCount: number;
  guestIdsCollectedCount: number;
  nonDeclinedMembersCount: number;
  checkedInRoomsCount: number;
  totalAssignedRoomsCount: number;
}

export function formatHostStageLabel(
  startDate?: string | Date | null,
  endDate?: string | Date | null,
  status?: string,
  timeZone = 'Asia/Kolkata'
): string {
  if (status === 'post_wedding' || status === 'archived') return 'Completed';
  if (!startDate) return 'Upcoming';
  const start = new Date(startDate);
  const end = endDate ? new Date(endDate) : start;
  if (Number.isNaN(start.getTime())) return 'Upcoming';

  const toDayNumber = (dt: Date) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt);
    const y = Number(parts.find((p) => p.type === 'year')?.value || 0);
    const m = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const d = Number(parts.find((p) => p.type === 'day')?.value || 1);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };

  const todayNum = toDayNumber(new Date());
  const startNum = toDayNumber(start);
  const endNum = toDayNumber(end);

  if (todayNum < startNum) {
    const diff = startNum - todayNum;
    return diff === 1 ? 'Tomorrow' : `${diff} Days to Go`;
  }
  if (todayNum <= endNum) {
    return 'Live Today';
  }
  return 'Completed';
}

export function formatWeddingDateRange(
  startDate?: string | Date | null,
  endDate?: string | Date | null,
  timeZone = 'Asia/Kolkata'
): string {
  if (!startDate) return '';
  const s = new Date(startDate);
  if (Number.isNaN(s.getTime())) return '';
  const e = endDate ? new Date(endDate) : s;
  const validEnd = !Number.isNaN(e.getTime()) ? e : s;

  const getParts = (dt: Date) => {
    const parts = new Intl.DateTimeFormat('en-IN', {
      timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).formatToParts(dt);
    return {
      day: parts.find((p) => p.type === 'day')?.value || '',
      month: parts.find((p) => p.type === 'month')?.value || '',
      year: parts.find((p) => p.type === 'year')?.value || '',
    };
  };

  const sp = getParts(s);
  const ep = getParts(validEnd);
  if (sp.year === ep.year && sp.month === ep.month && sp.day === ep.day) {
    return `${sp.day} ${sp.month} ${sp.year}`;
  }
  if (sp.year === ep.year && sp.month === ep.month) {
    return `${sp.day} – ${ep.day} ${ep.month} ${ep.year}`;
  }
  if (sp.year === ep.year) {
    return `${sp.day} ${sp.month} – ${ep.day} ${ep.month} ${ep.year}`;
  }
  return `${sp.day} ${sp.month} ${sp.year} – ${ep.day} ${ep.month} ${ep.year}`;
}

export function formatSideLabel(side?: string | null): string {
  const s = String(side || '').toLowerCase();
  if (s === 'bride') return 'Bride Side';
  if (s === 'groom') return 'Groom Side';
  if (s === 'vip') return 'VIP';
  return 'Common';
}

export function formatViewerRoleScope(
  viewer?: { role?: string; hostSide?: string } | null,
  wedding?: { viewerHostSide?: string } | null,
  isPlannerPreview = false
): string {
  if (isPlannerPreview) return 'Planner Preview · Full Access';
  const side = String(viewer?.hostSide || wedding?.viewerHostSide || 'both').toLowerCase();
  if (side === 'bride') return "Bride's Family Host";
  if (side === 'groom') return "Groom's Family Host";
  return 'Full Wedding Host';
}

export function isRoomCheckedIn(room: any): boolean {
  return Boolean(room?.keyHandedOver || room?.visibility === 'checked_in');
}

export function buildRoomsByHouseholdMap(
  rooms: any[],
  households: any[]
): {
  roomsById: Map<string, any>;
  roomsByHouseholdId: Map<string, any[]>;
} {
  const roomsById = new Map<string, any>();
  const roomsByHouseholdId = new Map<string, any[]>();

  const pushRoom = (hhId: string, room: any) => {
    const cleanHhId = String(hhId || '').trim();
    if (!cleanHhId || !room?._id) return;
    const list = roomsByHouseholdId.get(cleanHhId) || [];
    const rid = String(room._id);
    if (!list.some((existing) => String(existing._id) === rid)) {
      list.push(room);
      roomsByHouseholdId.set(cleanHhId, list);
    }
  };

  for (const room of rooms || []) {
    if (room?._id) {
      roomsById.set(String(room._id), room);
    }
    if (room?.assignedHouseholdId) {
      pushRoom(String(room.assignedHouseholdId), room);
    }
  }

  for (const hh of households || []) {
    const hhId = String(hh?._id || '');
    for (const rid of hh?.roomIds || []) {
      const room = roomsById.get(String(rid));
      if (room) pushRoom(hhId, room);
    }
  }

  return { roomsById, roomsByHouseholdId };
}

export function isStayNeededHousehold(hh: any, assignedRooms: any[]): boolean {
  if (String(hh?.rsvpStatus || '').toLowerCase() === 'declined') return false;
  if (assignedRooms.length > 0) return true;
  if (hh?.needsRoom === 'yes') return true;
  if (hh?.needsRoom === 'own_stay' || hh?.needsRoom === 'not_needed') return false;
  return !isLocalGuestOrigin(hh);
}

export function isOwnStayHousehold(hh: any, assignedRooms: any[]): boolean {
  if (String(hh?.rsvpStatus || '').toLowerCase() === 'declined') return false;
  return hh?.needsRoom === 'own_stay' && assignedRooms.length === 0;
}

export function getHouseholdRsvpBucket(hh: any): 'confirmed' | 'pending' | 'declined' {
  const status = String(hh?.rsvpStatus || 'pending').toLowerCase();
  if (status === 'confirmed' || status === 'partial') return 'confirmed';
  if (status === 'declined') return 'declined';
  return 'pending';
}

export function getHouseholdStatusPill(hh: any): { label: string; tone: HostPillTone } {
  const status = String(hh?.rsvpStatus || 'pending').toLowerCase();
  if (status === 'confirmed' || status === 'partial') {
    return { label: 'Confirmed', tone: 'positive' };
  }
  if (status === 'maybe') {
    return { label: 'Maybe', tone: 'waiting' };
  }
  if (status === 'declined') {
    return { label: 'Declined', tone: 'alert' };
  }
  return { label: 'Pending', tone: 'waiting' };
}

export function isMemberInvitedToCeremony(member: any, ceremony: any): boolean {
  const cid = String(ceremony?._id || '');
  if (!cid) return false;
  const invitedIds = Array.isArray(member?.invitedCeremonyIds)
    ? member.invitedCeremonyIds.map((x: any) => String(x))
    : [];
  const rsvpIds = Array.isArray(member?.ceremonyRsvps)
    ? member.ceremonyRsvps.map((r: any) => String(r?.ceremonyId || ''))
    : [];

  if (invitedIds.length > 0) {
    return invitedIds.includes(cid) || rsvpIds.includes(cid);
  }
  return !ceremony?.isPrivate || rsvpIds.includes(cid);
}

export function getMemberCeremonyStatus(
  member: any,
  household: any,
  ceremonyId: string
): 'attending' | 'maybe' | 'declined' | 'pending' {
  const cid = String(ceremonyId || '');
  const entry = Array.isArray(member?.ceremonyRsvps)
    ? member.ceremonyRsvps.find((r: any) => String(r?.ceremonyId || '') === cid)
    : undefined;
  if (entry?.status) {
    const s = String(entry.status).toLowerCase();
    if (s === 'attending' || s === 'maybe' || s === 'declined' || s === 'pending') {
      return s;
    }
  }
  const hhStatus = String(household?.rsvpStatus || 'pending').toLowerCase();
  if (hhStatus === 'confirmed') return 'attending';
  if (hhStatus === 'declined') return 'declined';
  if (hhStatus === 'maybe') return 'maybe';
  return 'pending';
}

export function isHouseholdInvitedToCeremony(hh: any, ceremony: any): boolean {
  return (hh?.members || []).some((m: any) => isMemberInvitedToCeremony(m, ceremony));
}

export function isHouseholdInvitedToAllEvents(hh: any, ceremonies: any[]): boolean {
  if (!Array.isArray(ceremonies) || ceremonies.length === 0) return false;
  return ceremonies.every((c) => isHouseholdInvitedToCeremony(hh, c));
}

export function getCeremonyGuestStats(
  ceremony: any,
  households: any[]
): CeremonyGuestStats {
  const cid = String(ceremony?._id || '');
  let invitedFamilies = 0;
  let invitedGuests = 0;
  let confirmedGuests = 0;
  let pendingGuests = 0;
  let declinedGuests = 0;

  for (const hh of households || []) {
    let hhInvited = false;
    for (const m of hh?.members || []) {
      if (!isMemberInvitedToCeremony(m, ceremony)) continue;
      hhInvited = true;
      invitedGuests += 1;
      const st = getMemberCeremonyStatus(m, hh, cid);
      if (st === 'attending') confirmedGuests += 1;
      else if (st === 'declined') declinedGuests += 1;
      else pendingGuests += 1;
    }
    if (hhInvited) invitedFamilies += 1;
  }

  const readinessPct =
    invitedGuests > 0 ? Math.round((confirmedGuests / invitedGuests) * 100) : 0;

  return {
    invitedFamilies,
    invitedGuests,
    confirmedGuests,
    pendingGuests,
    declinedGuests,
    readinessPct,
  };
}

function hasBatchDriverOrVehicle(batch: any): boolean {
  if (!batch) return false;
  const driver = String(batch.driverName || '').trim();
  const hasRealDriver = Boolean(driver) && driver !== 'Unassigned Driver';
  const hasVehicle = Boolean(String(batch.vehicleLabel || '').trim());
  return hasRealDriver || hasVehicle;
}

export function buildTravelLookup(batches: any[]) {
  const batchesById = new Map<string, any>();
  const batchesByLegId = new Map<string, any>();
  const batchesByHouseholdId = new Map<string, any[]>();

  for (const batch of batches || []) {
    if (batch?._id) {
      batchesById.set(String(batch._id), batch);
    }
    const seenHhForBatch = new Set<string>();
    for (const stop of batch?.memberStops || []) {
      if (stop?.travelLegId) {
        batchesByLegId.set(String(stop.travelLegId), batch);
      }
      const hhId = String(stop?.householdId || '').trim();
      if (hhId && !seenHhForBatch.has(hhId)) {
        seenHhForBatch.add(hhId);
        const arr = batchesByHouseholdId.get(hhId) || [];
        arr.push(batch);
        batchesByHouseholdId.set(hhId, arr);
      }
    }
  }

  return { batchesById, batchesByLegId, batchesByHouseholdId };
}

export function formatTravelModeLabel(mode?: string | null): string {
  const m = String(mode || '').toLowerCase();
  if (m === 'flight') return 'Flight';
  if (m === 'train') return 'Train';
  if (m === 'bus') return 'Bus';
  if (m === 'road') return 'Car / Road';
  return 'Travel';
}

export function buildHouseholdArrivalRecords(
  households: any[],
  batches: any[],
  roomsByHouseholdId: Map<string, any[]>
): {
  records: HouseholdArrivalRecord[];
  hasAnyDepartureLegs: boolean;
} {
  const { batchesById, batchesByLegId, batchesByHouseholdId } = buildTravelLookup(batches);
  const records: HouseholdArrivalRecord[] = [];
  let hasAnyDepartureLegs = false;

  for (const hh of households || []) {
    if (String(hh?.rsvpStatus || '').toLowerCase() === 'declined') continue;
    const hhId = String(hh?._id || '');
    const hhBatches = batchesByHouseholdId.get(hhId) || [];
    const arrivalLegs: AnnotatedTravelLeg[] = [];
    const departureLegs: AnnotatedTravelLeg[] = [];

    for (const member of hh?.members || []) {
      for (const leg of member?.travelLegs || []) {
        if (!leg) continue;
        const legId = String(leg._id || '');
        const dir: 'arrival' | 'departure' =
          leg.direction === 'departure' ? 'departure' : 'arrival';
        const directBatch =
          (leg.batchId ? batchesById.get(String(leg.batchId)) : undefined) ||
          (legId ? batchesByLegId.get(legId) : undefined) ||
          hhBatches.find((b) => (b.direction || 'arrival') === dir);

        const item: AnnotatedTravelLeg = {
          id: legId || `${hhId}-${String(member._id || member.fullName)}-${dir}-${arrivalLegs.length + departureLegs.length}`,
          direction: dir,
          mode: String(leg.mode || 'flight'),
          carrierCode: leg.carrierCode || undefined,
          arrivalTime: leg.arrivalTime || undefined,
          departureTime: leg.departureTime || undefined,
          originCity: leg.originCity || undefined,
          destinationCity: leg.destinationCity || undefined,
          terminalOrStation: leg.terminalOrStation || undefined,
          pnrOrBookingRef: leg.pnrOrBookingRef || undefined,
          bookingStatus: leg.bookingStatus || undefined,
          pickupStatus: leg.pickupStatus || 'pending',
          hasTicket: Boolean(leg.hasTicket),
          memberId: String(member._id || ''),
          memberName: String(member.fullName || 'Guest'),
          matchedBatch: directBatch,
        };

        if (dir === 'departure') {
          departureLegs.push(item);
          hasAnyDepartureLegs = true;
        } else {
          arrivalLegs.push(item);
        }
      }
    }

    const arrivalBatches = hhBatches.filter((b) => (b.direction || 'arrival') !== 'departure');
    const isTracked =
      !isLocalGuestOrigin(hh) || arrivalLegs.length > 0 || arrivalBatches.length > 0;
    if (!isTracked) continue;

    const assignedRooms = roomsByHouseholdId.get(hhId) || [];
    const matchedBatchSet = new Map<string, any>();
    for (const b of arrivalBatches) {
      if (b?._id) matchedBatchSet.set(String(b._id), b);
    }
    for (const l of arrivalLegs) {
      if (l.matchedBatch?._id) matchedBatchSet.set(String(l.matchedBatch._id), l.matchedBatch);
    }
    const matchedBatches = Array.from(matchedBatchSet.values());

    const anyArrived =
      arrivalLegs.some((l) => l.pickupStatus === 'dropped') ||
      matchedBatches.some((b) => b.status === 'dropped') ||
      Boolean(hh?.gateCheckedInAt) ||
      assignedRooms.some(isRoomCheckedIn);

    const anyPickedUp =
      arrivalLegs.some((l) => l.pickupStatus === 'picked_up') ||
      matchedBatches.some((b) => b.status === 'picked_up');

    const hasArrivalDetails = arrivalLegs.some((l) =>
      Boolean(l.arrivalTime || l.carrierCode || l.originCity || l.terminalOrStation)
    );

    const hasDriverAssigned = matchedBatches.some(hasBatchDriverOrVehicle);

    let state: HostArrivalState;
    let pillLabel: string;
    let pillTone: HostPillTone;

    if (anyArrived) {
      state = 'arrived';
      pillLabel = 'Arrived';
      pillTone = 'positive-rich';
    } else if (anyPickedUp) {
      state = 'picked_up';
      pillLabel = 'Picked Up';
      pillTone = 'positive-rich';
    } else if (!hasArrivalDetails) {
      state = 'details_pending';
      pillLabel = 'Details Pending';
      pillTone = 'neutral';
    } else if (hasDriverAssigned) {
      state = 'driver_assigned';
      pillLabel = 'Driver Assigned';
      pillTone = 'positive';
    } else {
      state = 'awaiting_driver';
      pillLabel = 'Awaiting Driver';
      pillTone = 'waiting';
    }

    arrivalLegs.sort(
      (a, b) =>
        new Date(a.arrivalTime || '2099-01-01').getTime() -
        new Date(b.arrivalTime || '2099-01-01').getTime()
    );
    departureLegs.sort(
      (a, b) =>
        new Date(a.departureTime || a.arrivalTime || '2099-01-01').getTime() -
        new Date(b.departureTime || b.arrivalTime || '2099-01-01').getTime()
    );

    const firstArr = arrivalLegs[0] || null;
    const firstDep = departureLegs[0] || null;
    const earliestArrivalMs = firstArr?.arrivalTime
      ? new Date(firstArr.arrivalTime).getTime()
      : Number.MAX_SAFE_INTEGER;
    const earliestDepartureMs =
      firstDep?.departureTime || firstDep?.arrivalTime
        ? new Date(firstDep.departureTime || firstDep.arrivalTime || '').getTime()
        : Number.MAX_SAFE_INTEGER;

    const hasAnyTicket =
      (Array.isArray(hh?.ticketAttachments) && hh.ticketAttachments.length > 0) ||
      arrivalLegs.some((l) => l.hasTicket) ||
      departureLegs.some((l) => l.hasTicket);

    records.push({
      household: hh,
      householdId: hhId,
      memberCount: (hh?.members || []).length || 1,
      originLabel: formatOriginLabel(hh?.guestOrigin),
      state,
      pillLabel,
      pillTone,
      arrivalLegs,
      departureLegs,
      primaryArrivalLeg: firstArr,
      primaryDepartureLeg: firstDep,
      matchedBatches,
      hasAnyTicket,
      earliestArrivalMs: Number.isNaN(earliestArrivalMs) ? Number.MAX_SAFE_INTEGER : earliestArrivalMs,
      earliestDepartureMs: Number.isNaN(earliestDepartureMs)
        ? Number.MAX_SAFE_INTEGER
        : earliestDepartureMs,
    });
  }

  records.sort((a, b) => {
    if (a.earliestArrivalMs !== b.earliestArrivalMs) {
      return a.earliestArrivalMs - b.earliestArrivalMs;
    }
    return String(a.household?.householdName || '').localeCompare(
      String(b.household?.householdName || '')
    );
  });

  return { records, hasAnyDepartureLegs };
}

export function buildHouseholdStayRecords(
  households: any[],
  roomsByHouseholdId: Map<string, any[]>
): {
  records: HouseholdStayRecord[];
  uniqueHotels: string[];
} {
  const records: HouseholdStayRecord[] = [];
  const hotelSet = new Set<string>();

  for (const hh of households || []) {
    const hhId = String(hh?._id || '');
    const assignedRooms = roomsByHouseholdId.get(hhId) || [];
    const stayNeeded = isStayNeededHousehold(hh, assignedRooms);
    const ownStay = isOwnStayHousehold(hh, assignedRooms);
    if (!stayNeeded && !ownStay) continue;

    for (const r of assignedRooms) {
      const hName = String(r?.hotelName || '').trim();
      if (hName) hotelSet.add(hName);
    }

    const anyCheckedIn = assignedRooms.some(isRoomCheckedIn);
    const allCheckedIn = assignedRooms.length > 0 && assignedRooms.every(isRoomCheckedIn);

    let state: HostStayState;
    let pillLabel: string;
    let pillTone: HostPillTone;

    if (anyCheckedIn) {
      state = 'checked_in';
      pillLabel = 'Checked In';
      pillTone = 'positive-rich';
    } else if (assignedRooms.length > 0) {
      state = 'room_allotted';
      pillLabel = 'Room Allotted';
      pillTone = 'positive';
    } else if (ownStay) {
      state = 'own_stay';
      pillLabel = 'Own Stay';
      pillTone = 'neutral';
    } else {
      state = 'pending_allotment';
      pillLabel = 'Pending Allotment';
      pillTone = 'waiting';
    }

    let summaryLine = 'Room not allotted yet';
    if (assignedRooms.length === 1) {
      const r = assignedRooms[0];
      summaryLine = [formatUnitLabel(r), r.wing || r.hotelName].filter(Boolean).join(' · ');
    } else if (assignedRooms.length > 1) {
      const nums = assignedRooms.map((r) => r.roomNumber).filter(Boolean).join(', ');
      summaryLine = nums
        ? `Rooms ${nums}${assignedRooms[0]?.hotelName ? ` · ${assignedRooms[0].hotelName}` : ''}`
        : `${assignedRooms.length} rooms allotted`;
    } else if (ownStay) {
      summaryLine = 'Own stay arranged';
    }

    const hotels = Array.from(
      new Set(assignedRooms.map((r) => String(r?.hotelName || '').trim()).filter(Boolean))
    );

    records.push({
      household: hh,
      householdId: hhId,
      memberCount: (hh?.members || []).length || 1,
      originLabel: formatOriginLabel(hh?.guestOrigin),
      assignedRooms,
      isStayNeeded: stayNeeded,
      isOwnStay: ownStay,
      allCheckedIn,
      anyCheckedIn,
      state,
      pillLabel,
      pillTone,
      hotels,
      summaryLine,
    });
  }

  return {
    records,
    uniqueHotels: Array.from(hotelSet).sort((a, b) => a.localeCompare(b)),
  };
}

export function buildHostMetrics(
  households: any[],
  arrivalRecords: HouseholdArrivalRecord[],
  stayRecords: HouseholdStayRecord[],
  roomsByHouseholdId: Map<string, any[]>
): HostMetrics {
  let attendingGuestsCount = 0;
  let repliedFamiliesCount = 0;
  let confirmedFamiliesCount = 0;
  let pendingFamiliesCount = 0;
  let maybeFamiliesCount = 0;
  let declinedFamiliesCount = 0;
  let guestIdsCollectedCount = 0;
  let nonDeclinedMembersCount = 0;

  for (const hh of households || []) {
    const status = String(hh?.rsvpStatus || 'pending').toLowerCase();
    if (status !== 'pending') repliedFamiliesCount += 1;
    if (status === 'confirmed' || status === 'partial') confirmedFamiliesCount += 1;
    else if (status === 'declined') declinedFamiliesCount += 1;
    else {
      pendingFamiliesCount += 1;
      if (status === 'maybe') maybeFamiliesCount += 1;
    }

    const members = Array.isArray(hh?.members) ? hh.members : [];
    for (const m of members) {
      const rsvps = Array.isArray(m?.ceremonyRsvps) ? m.ceremonyRsvps : [];
      const memberAttending =
        rsvps.length > 0
          ? rsvps.some((r: any) => String(r?.status || '').toLowerCase() === 'attending')
          : status === 'confirmed';
      if (memberAttending) attendingGuestsCount += 1;

      if (status !== 'declined') {
        nonDeclinedMembersCount += 1;
        if (m?.hasIdDoc) guestIdsCollectedCount += 1;
      }
    }
  }

  const stayNeeded = stayRecords.filter((r) => r.isStayNeeded);
  const allottedFamiliesCount = stayNeeded.filter((r) => r.assignedRooms.length > 0).length;
  const ownStayFamiliesCount = stayRecords.filter((r) => r.isOwnStay).length;

  const arrivedFamiliesCount = arrivalRecords.filter(
    (r) => r.state === 'arrived' || r.state === 'picked_up'
  ).length;
  const arrivalTrackedFamiliesCount = arrivalRecords.length;
  const pendingArrivalFamiliesCount = Math.max(
    0,
    arrivalTrackedFamiliesCount - arrivedFamiliesCount
  );
  const travelDetailsReceivedCount = arrivalRecords.filter(
    (r) => r.state !== 'details_pending'
  ).length;

  // Deduplicated assigned rooms across visible households (matches hostSideIsolation)
  const seenRoomIds = new Set<string>();
  let totalAssignedRoomsCount = 0;
  let checkedInRoomsCount = 0;
  for (const hh of households || []) {
    for (const room of roomsByHouseholdId.get(String(hh?._id || '')) || []) {
      const rid = String(room?._id || '');
      if (!rid || seenRoomIds.has(rid)) continue;
      seenRoomIds.add(rid);
      totalAssignedRoomsCount += 1;
      if (isRoomCheckedIn(room)) checkedInRoomsCount += 1;
    }
  }

  return {
    attendingGuestsCount,
    repliedFamiliesCount,
    confirmedFamiliesCount,
    pendingFamiliesCount,
    maybeFamiliesCount,
    declinedFamiliesCount,
    totalFamiliesCount: (households || []).length,
    allottedFamiliesCount,
    stayNeededFamiliesCount: stayNeeded.length,
    ownStayFamiliesCount,
    arrivedFamiliesCount,
    arrivalTrackedFamiliesCount,
    pendingArrivalFamiliesCount,
    travelDetailsReceivedCount,
    guestIdsCollectedCount,
    nonDeclinedMembersCount,
    checkedInRoomsCount,
    totalAssignedRoomsCount,
  };
}

export function getLiveDisruptions(ceremonies: any[]): any[] {
  return (ceremonies || []).filter(
    (c) =>
      c?.state !== 'completed' &&
      (c?.state === 'delayed' || (Number(c?.delayMinutes) || 0) > 0 || Boolean(c?.usingBackupVenue))
  );
}

export function getCeremonyEffectiveBounds(ceremony: any) {
  const startMs = new Date(ceremony?.startTime || 0).getTime();
  const baseEndMs = new Date(ceremony?.endTime || ceremony?.startTime || 0).getTime();
  const delayMs = (Number(ceremony?.delayMinutes) || 0) * 60000;
  return {
    startMs: Number.isNaN(startMs) ? 0 : startMs,
    effectiveStartMs: Number.isNaN(startMs) ? 0 : startMs + delayMs,
    effectiveEndMs: Number.isNaN(baseEndMs) ? 0 : baseEndMs + delayMs,
    delayMinutes: Number(ceremony?.delayMinutes) || 0,
  };
}

export function resolvePriorityCeremony(ceremonies: any[], nowMs = Date.now()): any | null {
  if (!Array.isArray(ceremonies) || ceremonies.length === 0) return null;

  const liveByState = ceremonies.find((c) => c?.state === 'live');
  if (liveByState) return liveByState;

  const liveByWindow = ceremonies.find((c) => {
    if (c?.state === 'completed') return false;
    const { startMs, effectiveEndMs } = getCeremonyEffectiveBounds(c);
    return startMs > 0 && startMs <= nowMs && nowMs <= effectiveEndMs;
  });
  if (liveByWindow) return liveByWindow;

  const delayedOrPre = ceremonies.find(
    (c) => c?.state === 'delayed' || c?.state === 'pre_event'
  );
  if (delayedOrPre) return delayedOrPre;

  const upcoming = ceremonies.find((c) => {
    if (c?.state === 'completed') return false;
    const { effectiveStartMs } = getCeremonyEffectiveBounds(c);
    return effectiveStartMs >= nowMs;
  });
  if (upcoming) return upcoming;

  return ceremonies[ceremonies.length - 1] || ceremonies[0];
}

export function getCeremonyStatusPill(
  ceremony: any,
  nowMs = Date.now(),
  timeZone = 'Asia/Kolkata'
): { label: string; tone: HostPillTone } {
  const { effectiveStartMs, effectiveEndMs, delayMinutes } = getCeremonyEffectiveBounds(ceremony);
  const st = String(ceremony?.state || 'scheduled').toLowerCase();

  if (st === 'completed') return { label: 'Completed', tone: 'neutral' };
  if (st === 'live') return { label: 'Live Now', tone: 'positive-rich' };
  if (st === 'delayed' || delayMinutes > 0) {
    return { label: delayMinutes > 0 ? `Delayed +${delayMinutes}m` : 'Delayed', tone: 'alert' };
  }
  if (effectiveStartMs > 0 && effectiveStartMs <= nowMs && nowMs <= effectiveEndMs) {
    return { label: 'Live Now', tone: 'positive-rich' };
  }
  if (effectiveEndMs > 0 && nowMs > effectiveEndMs) {
    return { label: 'Completed', tone: 'neutral' };
  }
  if (st === 'pre_event') {
    return { label: 'Up Next · Today', tone: 'waiting' };
  }
  if (effectiveStartMs > 0) {
    const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(effectiveStartMs));
    const todayKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(nowMs));
    if (dayKey === todayKey) return { label: 'Today', tone: 'bronze' };
  }
  return { label: 'Upcoming', tone: 'neutral' };
}

export function buildHostLogisticsSnapshot(
  hh: any,
  assignedRooms: any[],
  arrivalRecord: HouseholdArrivalRecord | undefined,
  venueTz: string
): string {
  const roomPart =
    assignedRooms.length > 0
      ? `Room: ${assignedRooms.map((r) => formatUnitLabel(r)).join(', ')}`
      : hh?.needsRoom === 'own_stay'
      ? 'Room: Own Stay'
      : isLocalGuestOrigin(hh)
      ? 'Room: Local'
      : 'Room: Pending';

  let travelPart = 'Travel: Local';
  if (!isLocalGuestOrigin(hh) || (arrivalRecord && arrivalRecord.arrivalLegs.length > 0)) {
    const leg = arrivalRecord?.primaryArrivalLeg;
    if (leg && (leg.carrierCode || leg.arrivalTime)) {
      const timeTxt = leg.arrivalTime ? ` · ${formatShortVenueTime(leg.arrivalTime, venueTz)}` : '';
      travelPart = `Travel: ${formatTravelModeLabel(leg.mode)}${leg.carrierCode ? ` ${leg.carrierCode}` : ''}${timeTxt}`;
    } else {
      travelPart = 'Travel: Details Pending';
    }
  }

  const members = Array.isArray(hh?.members) ? hh.members : [];
  const uploadedCount = members.filter((m: any) => Boolean(m?.hasIdDoc)).length;
  const idPart =
    members.length > 0 && uploadedCount === members.length
      ? 'ID: Uploaded'
      : uploadedCount > 0
      ? `ID: ${uploadedCount}/${members.length} Uploaded`
      : 'ID: Pending';

  return `${roomPart} · ${travelPart} · ${idPart}`;
}

export function buildHostSpecialCareLines(hh: any, assignedRooms: any[]): string[] {
  const lines: string[] = [];
  if (hh?.elderlyFlag) lines.push('Elder Care');
  for (const tag of hh?.accessibilityNeeds || []) {
    const clean = String(tag || '').trim();
    if (clean && !lines.includes(clean)) lines.push(clean);
  }
  for (const m of hh?.members || []) {
    for (const tag of m?.accessibilityTags || []) {
      const clean = String(tag || '').trim();
      if (clean && !lines.includes(clean)) lines.push(clean);
    }
  }
  if (hh?.earlyArrivalRequested || assignedRooms.some((r) => Boolean(r?.earlyArrivalReserved))) {
    lines.push('Early Check-In Requested');
  }
  if (hh?.lateCheckoutRequested || assignedRooms.some((r) => Boolean(r?.lateCheckoutReserved))) {
    lines.push('Late Checkout Requested');
  }
  if (assignedRooms.some((r) => Boolean(r?.elderFriendly || r?.isAccessible))) {
    lines.push('Lift / Accessible Room');
  }
  for (const r of assignedRooms) {
    const note = String(r?.hostPreferenceNote || '').trim();
    if (note && !lines.includes(note)) lines.push(note);
  }
  return lines;
}

export interface HostPermissionsView {
  showGuestsTab: boolean;
  allowHostCallPrimaryContact: boolean;
  showGuestDietary: boolean;
  showGuestTierAndTags: boolean;
  showGuestArrivalRoomBadges: boolean;
  showSojournArrivals: boolean;
  showSojournRooms: boolean;
  showSojournDriverCall: boolean;
  showSojournCheckInKey: boolean;
  showSojournHamper: boolean;
  showEventsTab: boolean;
  showEventsHeadcount: boolean;
  showEventsDressCodeWayfinding: boolean;
  showSupportTab: boolean;
  showSupportGuestIssues: boolean;
  allowHostLogIssue: boolean;
  showDashboardRsvpKpis: boolean;
  showDashboardRoomsKpi: boolean;
  showDashboardArrivalsKpi: boolean;
  showDashboardLiveCeremony: boolean;
  showDashboardRecentUpdates: boolean;
}

export function normalizeHostPermissions(raw?: Record<string, any> | null): HostPermissionsView {
  const p = raw || {};
  return {
    showGuestsTab: p.showGuestsTab !== false,
    allowHostCallPrimaryContact: p.allowHostCallPrimaryContact !== false,
    showGuestDietary: p.showGuestDietary !== false,
    showGuestTierAndTags: p.showGuestTierAndTags !== false,
    showGuestArrivalRoomBadges: p.showGuestArrivalRoomBadges !== false,
    showSojournArrivals: p.showSojournArrivals !== false,
    showSojournRooms: p.showSojournRooms !== false,
    showSojournDriverCall: p.showSojournDriverCall !== false,
    showSojournCheckInKey: p.showSojournCheckInKey !== false,
    showSojournHamper: p.showSojournHamper !== false,
    showEventsTab: p.showEventsTab !== false,
    showEventsHeadcount: p.showEventsHeadcount !== false,
    showEventsDressCodeWayfinding: p.showEventsDressCodeWayfinding !== false,
    showSupportTab: p.showSupportTab !== false,
    showSupportGuestIssues: p.showSupportGuestIssues !== false,
    allowHostLogIssue: Boolean(p.allowHostLogIssue),
    showDashboardRsvpKpis: p.showDashboardRsvpKpis !== false,
    showDashboardRoomsKpi: p.showDashboardRoomsKpi !== false,
    showDashboardArrivalsKpi: p.showDashboardArrivalsKpi !== false,
    showDashboardLiveCeremony: p.showDashboardLiveCeremony !== false,
    showDashboardRecentUpdates: p.showDashboardRecentUpdates !== false,
  };
}

export function formatHostHamperLabel(
  status?: string | null,
  placedFallback?: boolean
): { label: string; tone: HostPillTone; key: string } | null {
  const normalized = String(status || (placedFallback ? 'placed_in_room' : '')).toLowerCase();
  if (!normalized || normalized === 'not_needed') return null;
  if (normalized === 'handed_over') {
    return { label: 'Hamper Delivered', tone: 'positive-rich', key: 'host_hamper_delivered' };
  }
  if (normalized === 'placed_in_room') {
    return { label: 'Hamper In Room', tone: 'positive', key: 'host_hamper_placed' };
  }
  if (normalized === 'packed') {
    return { label: 'Hamper Packed', tone: 'bronze', key: 'host_hamper_packed' };
  }
  return { label: 'Hamper Pending', tone: 'waiting', key: 'host_hamper_pending' };
}

export function formatIssueCategoryLabel(category?: string | null): string {
  switch (String(category || '').toLowerCase()) {
    case 'room_housekeeping':
      return 'Room & Housekeeping';
    case 'airport_delay':
      return 'Airport & Transfer';
    case 'dietary_meal':
      return 'Meals & Dietary';
    case 'elder_medical':
      return 'Elder & Medical Care';
    case 'rsvp_pass':
      return 'Invite & RSVP Pass';
    default:
      return 'Hospitality';
  }
}

export function formatIssueStatusPill(
  status?: string | null,
  priority?: string | null
): { label: string; tone: HostPillTone } {
  const s = String(status || 'open').toLowerCase();
  if (s === 'resolved') return { label: 'Resolved', tone: 'positive' };
  if (s === 'in_progress') return { label: 'In Progress', tone: 'bronze' };
  if (String(priority || '').toLowerCase() === 'urgent') {
    return { label: 'Urgent · Open', tone: 'alert' };
  }
  return { label: 'Open', tone: 'waiting' };
}

/**
 * Formats live-feed attribution without duplicating parenthetical roles such as
 * `"Riya Kapoor (Lead Planner) (Planner)"`.
 */
export function formatHostFeedActor(actorName?: string | null, actorRole?: string | null): string {
  const roleRaw = String(actorRole || 'planner').toLowerCase();
  const roleLabel =
    roleRaw === 'planner'
      ? 'Planner'
      : roleRaw === 'crew'
      ? 'Ground Crew'
      : roleRaw === 'guest'
      ? 'Guest'
      : roleRaw === 'host'
      ? 'Host'
      : 'System';
  const rawName = String(actorName || '').trim();
  if (!rawName) return roleLabel;
  if (rawName.toLowerCase().includes(roleLabel.toLowerCase()) || /\([^)]+\)\s*$/.test(rawName)) {
    return rawName;
  }
  return `${rawName} (${roleLabel})`;
}

export {
  buildHospitalityEntries,
  formatCeremonyTimeRange,
  formatOriginLabel,
  formatShortVenueTime,
  formatUnitLabel,
  groupCeremoniesByDay,
  isLocalGuestOrigin,
};
