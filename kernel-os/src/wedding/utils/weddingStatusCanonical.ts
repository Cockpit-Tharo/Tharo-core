/**
 * Single Source of Truth for Event Planner OS Canonical Statuses & Domain Helpers (Backend).
 * Enforces strict bounded contexts across RSVP, Wedding Portfolio, Ceremonies, Rooms,
 * Welcome Hampers, Dietary/Food & Drinks, Pickups, Guest Issues, Templates/Broadcasts,
 * Inbox, Contacts, and Automate/Workflows.
 */

export type CanonicalRsvpStatus = 'confirmed' | 'declined' | 'pending';
export type CanonicalMemberRsvpStatus = 'attending' | 'declined' | 'pending';
export type CanonicalCeremonyState = 'scheduled' | 'live' | 'delayed' | 'completed';
export type CanonicalRoomVisibility =
  | 'available'
  | 'draft_assigned'
  | 'published'
  | 'checked_in'
  | 'maintenance';
export type CanonicalNeedsRoom = 'unknown' | 'yes' | 'own_stay' | 'not_needed';
export type CanonicalNeedsPickup = 'unknown' | 'yes' | 'self_arranged' | 'not_needed';
export type CanonicalHamperStatus =
  | 'not_needed'
  | 'pending'
  | 'packed'
  | 'placed_in_room'
  | 'handed_over';
export type CanonicalTravelBatchStatus = 'scheduled' | 'en_route' | 'picked_up' | 'dropped';
export type CanonicalIssueStatus = 'open' | 'in_progress' | 'resolved';
export type CanonicalIssueCategory =
  | 'room_housekeeping'
  | 'airport_delay'
  | 'dietary_meal'
  | 'elder_medical'
  | 'rsvp_pass'
  | 'other';
export type CanonicalHouseholdSide = 'bride' | 'groom' | 'both';
export type CanonicalInboundReviewStatus = 'unreviewed' | 'applied' | 'dismissed';
export type CanonicalCampaignStatus =
  | 'failed'
  | 'paused'
  | 'queued'
  | 'sending'
  | 'sent'
  | 'cancelled'
  | 'demo';

export const RSVP_STATUS_LABELS: Record<CanonicalRsvpStatus, string> = {
  confirmed: 'Confirmed',
  declined: 'Declined',
  pending: 'Pending',
};

export const CEREMONY_STATE_LABELS: Record<CanonicalCeremonyState, string> = {
  scheduled: 'Upcoming',
  live: 'Live',
  delayed: 'Delayed',
  completed: 'Completed',
};

export const ROOM_VISIBILITY_LABELS: Record<CanonicalRoomVisibility, string> = {
  available: 'Available',
  draft_assigned: 'Assigned',
  published: 'Assigned',
  checked_in: 'Checked In',
  maintenance: 'Maintenance',
};

export const NEEDS_ROOM_LABELS: Record<CanonicalNeedsRoom, string> = {
  unknown: 'Not Set',
  yes: 'Needs Room',
  own_stay: 'Own Stay',
  not_needed: 'No Room',
};

export const NEEDS_PICKUP_LABELS: Record<CanonicalNeedsPickup, string> = {
  unknown: 'Not Set',
  yes: 'Needs Pickup',
  self_arranged: 'Self-Arranged',
  not_needed: 'No Pickup',
};

export const HAMPER_STATUS_ORDER: CanonicalHamperStatus[] = [
  'not_needed',
  'pending',
  'packed',
  'placed_in_room',
  'handed_over',
];

export const HAMPER_STATUS_LABELS: Record<CanonicalHamperStatus, string> = {
  not_needed: 'Not Needed',
  pending: 'Pending',
  packed: 'Packed',
  placed_in_room: 'In Room',
  handed_over: 'Delivered',
};

export const TRAVEL_BATCH_STATUS_LABELS: Record<CanonicalTravelBatchStatus, string> = {
  scheduled: 'Scheduled',
  en_route: 'En Route',
  picked_up: 'Picked Up',
  dropped: 'Dropped Off',
};

export const ISSUE_STATUS_LABELS: Record<CanonicalIssueStatus, string> = {
  open: 'Open',
  in_progress: 'In Progress',
  resolved: 'Resolved',
};

export const ISSUE_CATEGORY_LABELS: Record<CanonicalIssueCategory, string> = {
  room_housekeeping: 'Room / Housekeeping',
  airport_delay: 'Airport / Delay',
  dietary_meal: 'Dietary / Meal',
  elder_medical: 'Elder / Medical',
  rsvp_pass: 'RSVP / Pass',
  other: 'Other',
};

export const BEVERAGE_INTENT_REGEX = /\b(bar|alcohol|cocktail|spirits|wine|beer|mocktail|soft)\b/i;

export function normalizeRsvpStatus(raw?: string | null): CanonicalRsvpStatus {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'confirmed':
    case 'attending':
    case 'partial':
    case 'partially_attending':
    case 'going':
      return 'confirmed';
    case 'declined':
    case 'cancelled':
    case 'rejected':
    case 'not_attending':
    case 'unable':
      return 'declined';
    case 'pending':
    case 'maybe':
    case 'unconfirmed':
    case 'not_responded':
    default:
      return 'pending';
  }
}

export function getRsvpStatusLabel(raw?: string | null): string {
  return RSVP_STATUS_LABELS[normalizeRsvpStatus(raw)];
}

export function normalizeMemberRsvpStatus(raw?: string | null): CanonicalMemberRsvpStatus {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'attending':
    case 'confirmed':
    case 'going':
      return 'attending';
    case 'declined':
    case 'cancelled':
    case 'rejected':
    case 'not_attending':
    case 'unable':
      return 'declined';
    case 'pending':
    case 'maybe':
    case 'unconfirmed':
    case 'not_responded':
    default:
      return 'pending';
  }
}

/**
 * Option A Household Rollup (zero `'partial'`, zero `'maybe'`):
 * - `'confirmed'` if >= 1 member is confirmed/attending for >= 1 ceremony.
 * - `'declined'` if zero attending and >= 1 declined with zero pending responses left.
 * - `'pending'` otherwise.
 */
export function computeCanonicalHouseholdRsvpStatus(
  hh: any,
  skipRsvpCeremonyIds?: Set<string>
): CanonicalRsvpStatus {
  let anyAttending = false;
  let anyDeclined = false;
  let anyPending = false;
  let anyNonSkipFound = false;

  for (const m of hh?.members || []) {
    const rsvps = Array.isArray(m?.ceremonyRsvps) ? m.ceremonyRsvps : [];
    const rsvpByCid = new Map<string, CanonicalMemberRsvpStatus>();
    for (const r of rsvps) {
      if (!r?.ceremonyId) continue;
      const cid = String(r.ceremonyId);
      const st = normalizeMemberRsvpStatus(r.status);
      rsvpByCid.set(cid, st);
      if (skipRsvpCeremonyIds && skipRsvpCeremonyIds.has(cid)) {
        if (st === 'attending') anyAttending = true;
        continue;
      }
      anyNonSkipFound = true;
      if (st === 'attending') anyAttending = true;
      else if (st === 'declined') anyDeclined = true;
      else anyPending = true;
    }
    const invitedIds = Array.isArray(m?.invitedCeremonyIds) ? m.invitedCeremonyIds : [];
    for (const cidRaw of invitedIds) {
      const cid = String(cidRaw);
      if (skipRsvpCeremonyIds && skipRsvpCeremonyIds.has(cid)) continue;
      anyNonSkipFound = true;
      if (!rsvpByCid.has(cid)) {
        anyPending = true;
      }
    }
  }

  if (anyAttending) return 'confirmed';
  if (anyDeclined && !anyPending) return 'declined';
  if (!anyNonSkipFound && hh?.rsvpStatus === 'declined') return 'declined';
  return 'pending';
}

export function getHouseholdRsvpCounts(hh: any): {
  status: CanonicalRsvpStatus;
  totalMembers: number;
  repliedMembers: number;
  attendingMembers: number;
  declinedMembers: number;
} {
  const members: any[] = Array.isArray(hh?.members) ? hh.members : [];
  let attendingMembers = 0;
  let declinedMembers = 0;
  let repliedMembers = 0;
  for (const m of members) {
    const rsvps: any[] = Array.isArray(m?.ceremonyRsvps) ? m.ceremonyRsvps : [];
    const invitedIds: any[] = Array.isArray(m?.invitedCeremonyIds) ? m.invitedCeremonyIds : [];
    const normalized = rsvps.map((r) => normalizeMemberRsvpStatus(r?.status));
    const hasGoing = normalized.includes('attending');
    const hasDeclined = normalized.includes('declined');
    const hasPendingEntry = normalized.includes('pending');
    const rsvpCids = new Set(rsvps.filter((r) => r?.ceremonyId).map((r) => String(r.ceremonyId)));
    const hasMissingInvited = invitedIds.some((cid) => !rsvpCids.has(String(cid)));
    if (hasGoing) {
      attendingMembers += 1;
      repliedMembers += 1;
    } else if (hasDeclined && !hasPendingEntry && !hasMissingInvited) {
      declinedMembers += 1;
      repliedMembers += 1;
    }
  }
  const status =
    members.length > 0 && members.some((m) => (m?.ceremonyRsvps?.length || 0) > 0 || (m?.invitedCeremonyIds?.length || 0) > 0)
      ? computeCanonicalHouseholdRsvpStatus(hh)
      : normalizeRsvpStatus(hh?.rsvpStatus);
  return {
    status,
    totalMembers: members.length,
    repliedMembers,
    attendingMembers,
    declinedMembers,
  };
}

export function normalizeCeremonyState(raw?: string | null): CanonicalCeremonyState {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'live':
    case 'ongoing':
    case 'in_progress':
      return 'live';
    case 'delayed':
      return 'delayed';
    case 'completed':
    case 'ended':
      return 'completed';
    case 'scheduled':
    case 'pre_event':
    case 'upcoming':
    default:
      return 'scheduled';
  }
}

export function isCeremonyCompleted(raw?: string | null): boolean {
  return normalizeCeremonyState(raw) === 'completed';
}

export function normalizeRoomVisibility(
  raw?: string | null,
  opts?: { keyHandedOver?: boolean | null }
): CanonicalRoomVisibility {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'maintenance') return 'maintenance';
  if (opts?.keyHandedOver || s === 'checked_in') return 'checked_in';
  if (s === 'published' || s === 'draft_assigned' || s === 'allocated') return 'published';
  return 'available';
}

export function normalizeNeedsRoom(raw?: string | null): CanonicalNeedsRoom {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'yes':
    case 'hotel_room':
      return 'yes';
    case 'own_stay':
      return 'own_stay';
    case 'not_needed':
    case 'no':
      return 'not_needed';
    default:
      return 'unknown';
  }
}

export function normalizeNeedsPickup(raw?: string | null): CanonicalNeedsPickup {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'yes':
      return 'yes';
    case 'self_arranged':
      return 'self_arranged';
    case 'not_needed':
    case 'no':
      return 'not_needed';
    default:
      return 'unknown';
  }
}

/**
 * Single shared rule for whether a household needs a hotel room.
 * Strictly isolated from hamper / pickup / dietary domains.
 */
export function doesHouseholdNeedRoomCanonical(
  hh: any,
  opts?: { onlyConfirmed?: boolean }
): boolean {
  const rsvp = normalizeRsvpStatus(hh?.rsvpStatus);
  if (rsvp === 'declined') return false;
  if (opts?.onlyConfirmed && rsvp !== 'confirmed') return false;

  const explicit = normalizeNeedsRoom(hh?.needsRoom);
  if (explicit === 'yes') return true;
  if (explicit === 'own_stay' || explicit === 'not_needed') return false;

  const stayLegacy = normalizeNeedsRoom(hh?.stayNeeded);
  if (stayLegacy === 'yes') return true;
  if (stayLegacy === 'own_stay' || stayLegacy === 'not_needed') return false;

  return String(hh?.guestOrigin || 'outstation').toLowerCase() !== 'local';
}

export function doesHouseholdNeedPickupCanonical(
  hh: any,
  opts?: { onlyConfirmed?: boolean; includeDeclined?: boolean }
): boolean {
  const rsvp = normalizeRsvpStatus(hh?.rsvpStatus);
  if (!opts?.includeDeclined && rsvp === 'declined') return false;
  if (opts?.onlyConfirmed && rsvp !== 'confirmed') return false;

  const explicit = normalizeNeedsPickup(hh?.needsPickup);
  if (explicit === 'yes') return true;
  if (explicit === 'self_arranged' || explicit === 'not_needed') return false;

  return String(hh?.guestOrigin || 'outstation').toLowerCase() !== 'local';
}

export function normalizeHamperStatus(
  raw?: string | null,
  legacyHamperPlaced?: boolean | null
): CanonicalHamperStatus {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'handed_over') return 'handed_over';
  if (s === 'placed_in_room') return 'placed_in_room';
  if (s === 'packed') return 'packed';
  if (s === 'pending') return 'pending';
  if (legacyHamperPlaced) return 'placed_in_room';
  return 'not_needed';
}

export function isHamperPlacedFromStatus(status: CanonicalHamperStatus): boolean {
  return status === 'placed_in_room' || status === 'handed_over';
}

const HAMPER_PROGRESS_RANK: Record<CanonicalHamperStatus, number> = {
  not_needed: 0,
  pending: 1,
  packed: 2,
  placed_in_room: 3,
  handed_over: 4,
};

/**
 * Resolves a household's effective hamper state without truthy `'not_needed'` shadowing.
 * `Room.hamperStatus` (plus legacy `hamperPlaced`) is authoritative when rooms are assigned.
 */
export function resolveEffectiveHouseholdHamperStatus(
  hh: any,
  assignedRooms: any[]
): CanonicalHamperStatus {
  if (Array.isArray(assignedRooms) && assignedRooms.length > 0) {
    let best: CanonicalHamperStatus = 'not_needed';
    for (const r of assignedRooms) {
      const candidate = normalizeHamperStatus(r?.hamperStatus, r?.hamperPlaced);
      if (HAMPER_PROGRESS_RANK[candidate] > HAMPER_PROGRESS_RANK[best]) {
        best = candidate;
      }
    }
    return best;
  }
  return normalizeHamperStatus(hh?.hamperStatus);
}

export function normalizeTravelBatchStatus(raw?: string | null): CanonicalTravelBatchStatus {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'dropped':
    case 'reached_hotel':
    case 'arrived':
    case 'completed':
      return 'dropped';
    case 'picked_up':
      return 'picked_up';
    case 'en_route':
    case 'dispatched':
      return 'en_route';
    case 'scheduled':
    default:
      return 'scheduled';
  }
}

export function isPickupBatchActiveOrComplete(raw?: string | null): boolean {
  const st = normalizeTravelBatchStatus(raw);
  return st === 'picked_up' || st === 'dropped';
}

export function normalizeInboundReviewStatus(raw?: string | null): CanonicalInboundReviewStatus {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'applied':
    case 'reviewed':
      return 'applied';
    case 'dismissed':
      return 'dismissed';
    default:
      return 'unreviewed';
  }
}

export function normalizeHouseholdSide(raw?: string | null): CanonicalHouseholdSide {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'bride':
      return 'bride';
    case 'groom':
      return 'groom';
    case 'both':
    case 'common':
    default:
      return 'both';
  }
}

/**
 * Broadcast campaign status precedence:
 * Failed > Paused > Queued > Sending > Sent > Cancelled > Demo
 */
export function computeCanonicalCampaignStatus(counts: {
  isDemo?: boolean;
  failedCount?: number;
  pausedCount?: number;
  queuedCount?: number;
  processingCount?: number;
  sentCount?: number;
  cancelledCount?: number;
  simulatedCount?: number;
}): CanonicalCampaignStatus {
  if ((counts.failedCount || 0) > 0) return 'failed';
  if ((counts.pausedCount || 0) > 0) return 'paused';
  if ((counts.queuedCount || 0) > 0) return 'queued';
  if ((counts.processingCount || 0) > 0) return 'sending';
  if ((counts.sentCount || 0) > 0) return 'sent';
  if ((counts.cancelledCount || 0) > 0) return 'cancelled';
  if (counts.isDemo || (counts.simulatedCount || 0) > 0) return 'demo';
  return 'queued';
}

export function hasHouseholdAttendedCeremony(hh: any, ceremonyId: string): boolean {
  const cid = String(ceremonyId || '');
  if (!cid) return false;
  for (const m of hh?.members || []) {
    for (const r of m?.ceremonyRsvps || []) {
      if (String(r?.ceremonyId) === cid && normalizeMemberRsvpStatus(r?.status) === 'attending') {
        return true;
      }
    }
  }
  return false;
}
