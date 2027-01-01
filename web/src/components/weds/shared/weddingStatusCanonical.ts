/**
 * Single Source of Truth for Event Planner OS Canonical Statuses & Domain Helpers (Frontend).
 * Mirrors `kernel-os/src/wedding/utils/weddingStatusCanonical.ts` with zero drift across
 * Planner OS, Host View, Guest Portal, Caterer Sheet, Hotel Desk, Chats, Broadcast, Automate & Pipo.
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
export type CanonicalCampaignStatus =
  | 'failed'
  | 'paused'
  | 'queued'
  | 'sending'
  | 'sent'
  | 'cancelled'
  | 'demo';

export const CANONICAL_RSVP_OPTIONS = [
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'pending', label: 'Pending' },
  { value: 'declined', label: 'Declined' },
] as const;

export const CANONICAL_MEMBER_RSVP_OPTIONS = [
  { value: 'attending', label: 'Confirmed' },
  { value: 'pending', label: 'Pending' },
  { value: 'declined', label: 'Declined' },
] as const;

export const CANONICAL_ROOM_VISIBILITY_LABELS: Record<CanonicalRoomVisibility, string> = {
  available: 'Available',
  draft_assigned: 'Assigned',
  published: 'Assigned',
  checked_in: 'Checked In',
  maintenance: 'Maintenance',
};

export const CANONICAL_NEEDS_ROOM_LABELS: Record<CanonicalNeedsRoom, string> = {
  unknown: 'Not Set',
  yes: 'Needs Room',
  own_stay: 'Own Stay',
  not_needed: 'No Room',
};

export const CANONICAL_NEEDS_PICKUP_LABELS: Record<CanonicalNeedsPickup, string> = {
  unknown: 'Not Set',
  yes: 'Needs Pickup',
  self_arranged: 'Self-Arranged',
  not_needed: 'No Pickup',
};

export const CANONICAL_HAMPER_LABELS: Record<CanonicalHamperStatus, string> = {
  not_needed: 'Not Needed',
  pending: 'Pending',
  packed: 'Packed',
  placed_in_room: 'In Room',
  handed_over: 'Delivered',
};

export const CANONICAL_PICKUP_BATCH_LABELS: Record<CanonicalTravelBatchStatus, string> = {
  scheduled: 'Scheduled',
  en_route: 'En Route',
  picked_up: 'Picked Up',
  dropped: 'Dropped Off',
};

export const CANONICAL_CEREMONY_LABELS: Record<CanonicalCeremonyState, string> = {
  scheduled: 'Upcoming',
  live: 'Live',
  delayed: 'Delayed',
  completed: 'Completed',
};

export const CANONICAL_CAMPAIGN_LABELS: Record<CanonicalCampaignStatus, string> = {
  failed: 'Failed',
  paused: 'Paused',
  queued: 'Queued',
  sending: 'Sending',
  sent: 'Sent',
  cancelled: 'Cancelled',
  demo: 'Demo',
};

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
    default:
      return 'pending';
  }
}

export function getHouseholdRsvpSummary(hh: any): {
  status: CanonicalRsvpStatus;
  totalMembers: number;
  repliedMembers: number;
  attendingMembers: number;
  declinedMembers: number;
  badgeText: string;
  inlineCountSuffix: string;
} {
  const members: any[] = Array.isArray(hh?.members) ? hh.members : [];
  let attendingMembers = 0;
  let declinedMembers = 0;
  let repliedMembers = 0;
  let anyPending = false;
  let anyDeclined = false;

  for (const m of members) {
    const rsvps: any[] = Array.isArray(m?.ceremonyRsvps) ? m.ceremonyRsvps : [];
    const invitedIds: any[] = Array.isArray(m?.invitedCeremonyIds) ? m.invitedCeremonyIds : [];
    const rsvpByCid = new Map<string, CanonicalMemberRsvpStatus>();
    let mGoing = false;
    let mDeclined = false;
    let mPending = false;
    for (const r of rsvps) {
      if (!r?.ceremonyId) continue;
      const st = normalizeMemberRsvpStatus(r?.status);
      rsvpByCid.set(String(r.ceremonyId), st);
      if (st === 'attending') mGoing = true;
      else if (st === 'declined') mDeclined = true;
      else mPending = true;
    }
    const missingInvited = invitedIds.some((cid) => !rsvpByCid.has(String(cid)));
    if (missingInvited) mPending = true;

    if (mGoing) {
      attendingMembers += 1;
      repliedMembers += 1;
    } else if (mDeclined && !mPending) {
      declinedMembers += 1;
      repliedMembers += 1;
      anyDeclined = true;
    } else {
      anyPending = true;
      if (mDeclined) anyDeclined = true;
    }
  }

  let status: CanonicalRsvpStatus;
  if (attendingMembers > 0) status = 'confirmed';
  else if (members.length > 0 && anyDeclined && !anyPending) status = 'declined';
  else status = normalizeRsvpStatus(hh?.rsvpStatus);

  const badgeText =
    status === 'confirmed' ? 'Confirmed' : status === 'declined' ? 'Declined' : 'Pending';
  const showSuffix =
    status === 'confirmed' && members.length > 1 && repliedMembers < members.length;
  const inlineCountSuffix = showSuffix ? `${repliedMembers}/${members.length}` : '';

  return {
    status,
    totalMembers: members.length,
    repliedMembers,
    attendingMembers,
    declinedMembers,
    badgeText,
    inlineCountSuffix,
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

export function formatGuestSide(raw?: string | null): 'Bride Side' | 'Groom Side' | 'Both Sides' {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'bride':
      return 'Bride Side';
    case 'groom':
      return 'Groom Side';
    case 'both':
    case 'common':
    default:
      return 'Both Sides';
  }
}

export function formatGuestOrigin(raw?: string | null): 'Native' | 'Domestic' | 'NRI' {
  switch (String(raw || '').trim().toLowerCase()) {
    case 'local':
    case 'native':
      return 'Native';
    case 'nri':
    case 'international':
      return 'NRI';
    case 'outstation':
    case 'domestic':
    default:
      return 'Domestic';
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

export function doesHouseholdNeedRoom(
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

export function doesHouseholdNeedPickup(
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
    default:
      return 'scheduled';
  }
}

export function isPickupBatchCompleted(raw?: string | null): boolean {
  const st = normalizeTravelBatchStatus(raw);
  return st === 'picked_up' || st === 'dropped';
}

export function normalizeTemplateStatusLabel(raw?: string | null): string {
  switch (String(raw || '').trim().toUpperCase()) {
    case 'APPROVED':
      return 'Approved';
    case 'PENDING_META':
      return 'Pending Meta';
    case 'REJECTED':
      return 'Rejected';
    case 'DRAFT':
    default:
      return 'Draft';
  }
}

export function normalizeCampaignStatusLabel(
  raw?: string | null,
  isDemo?: boolean
): { status: CanonicalCampaignStatus; label: string } {
  if (isDemo && (!raw || raw === 'demo' || raw === 'simulated')) {
    return { status: 'demo', label: 'Demo' };
  }
  switch (String(raw || '').trim().toLowerCase()) {
    case 'failed':
      return { status: 'failed', label: 'Failed' };
    case 'paused':
    case 'paused_sender_offboarded':
      return { status: 'paused', label: 'Paused' };
    case 'sending':
    case 'processing':
      return { status: 'sending', label: 'Sending' };
    case 'sent':
    case 'dispatched':
    case 'completed':
    case 'delivered':
    case 'read':
      return { status: 'sent', label: 'Sent' };
    case 'cancelled':
      return { status: 'cancelled', label: 'Cancelled' };
    case 'demo':
    case 'simulated':
      return { status: 'demo', label: 'Demo' };
    default:
      return { status: 'queued', label: 'Queued' };
  }
}
