/**
 * Centralized calm status pill tokens across Event Planner OS Operations modules.
 * Uses only neutral slate, teal, emerald, amber, and rose tones — zero ad-hoc blue,
 * purple, or indigo status badges (Apple HIG Color > Best practices: one color means
 * one semantic state across light and dark appearances).
 */

export { formatGuestOrigin, formatGuestSide } from '../shared/weddingStatusCanonical';

export const WEDDING_STATUS_PILL_BASE =
  'inline-flex items-center gap-1 rounded-[7px] px-2 py-0.5 text-[10.5px] font-semibold leading-tight border whitespace-nowrap shadow-[inset_0_1px_0_rgba(255,255,255,0.68),0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_1px_2px_rgba(0,0,0,0.22)]';

export type WeddingStatusTone =
  | 'neutral'
  | 'teal'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'sky'
  | 'violet';

export const WEDDING_STATUS_TONE_CLASSES: Record<WeddingStatusTone, string> = {
  neutral:
    'bg-[linear-gradient(125deg,rgba(226,232,240,0.78)_0%,rgba(248,250,252,0.58)_52%,rgba(203,213,225,0.74)_100%)] text-slate-700 border-slate-300/85 dark:bg-[linear-gradient(125deg,rgba(148,163,184,0.22)_0%,rgba(100,116,139,0.11)_52%,rgba(148,163,184,0.22)_100%)] dark:text-zinc-200 dark:border-white/18',
  teal:
    'bg-[linear-gradient(125deg,rgba(20,184,166,0.28)_0%,rgba(45,212,191,0.11)_52%,rgba(6,182,212,0.30)_100%)] text-teal-900 border-teal-500/40 dark:bg-[linear-gradient(125deg,rgba(45,212,191,0.30)_0%,rgba(56,189,248,0.14)_52%,rgba(20,184,166,0.30)_100%)] dark:text-teal-100 dark:border-teal-400/42',
  emerald:
    'bg-[linear-gradient(125deg,rgba(16,185,129,0.28)_0%,rgba(52,211,153,0.11)_52%,rgba(20,184,166,0.30)_100%)] text-emerald-900 border-emerald-500/40 dark:bg-[linear-gradient(125deg,rgba(16,185,129,0.30)_0%,rgba(52,211,153,0.14)_52%,rgba(45,212,191,0.30)_100%)] dark:text-emerald-100 dark:border-emerald-400/42',
  amber:
    'bg-[linear-gradient(125deg,rgba(245,158,11,0.30)_0%,rgba(253,224,71,0.14)_52%,rgba(249,115,22,0.30)_100%)] text-amber-950 border-amber-500/42 dark:bg-[linear-gradient(125deg,rgba(251,191,36,0.30)_0%,rgba(245,158,11,0.14)_52%,rgba(251,146,60,0.30)_100%)] dark:text-amber-100 dark:border-amber-400/42',
  rose:
    'bg-[linear-gradient(125deg,rgba(244,63,94,0.27)_0%,rgba(251,113,133,0.12)_52%,rgba(239,68,68,0.29)_100%)] text-rose-900 border-rose-500/40 dark:bg-[linear-gradient(125deg,rgba(251,113,133,0.30)_0%,rgba(244,63,94,0.14)_52%,rgba(248,113,113,0.30)_100%)] dark:text-rose-100 dark:border-rose-400/42',
  sky:
    'bg-[linear-gradient(125deg,rgba(14,165,233,0.26)_0%,rgba(56,189,248,0.11)_52%,rgba(37,99,235,0.28)_100%)] text-sky-900 border-sky-500/40 dark:bg-[linear-gradient(125deg,rgba(56,189,248,0.28)_0%,rgba(96,165,250,0.14)_52%,rgba(14,165,233,0.30)_100%)] dark:text-sky-100 dark:border-sky-400/42',
  violet:
    'bg-[linear-gradient(125deg,rgba(139,92,246,0.26)_0%,rgba(167,139,250,0.11)_52%,rgba(99,102,241,0.28)_100%)] text-violet-900 border-violet-500/40 dark:bg-[linear-gradient(125deg,rgba(167,139,250,0.28)_0%,rgba(196,181,253,0.14)_52%,rgba(129,140,248,0.30)_100%)] dark:text-violet-100 dark:border-violet-400/42',
};

export function getWeddingStatusClass(tone: WeddingStatusTone): string {
  return `${WEDDING_STATUS_PILL_BASE} ${WEDDING_STATUS_TONE_CLASSES[tone]}`;
}

// Ceremonies
export function getCeremonyStatusTone(status?: string | null): WeddingStatusTone {
  switch (String(status || '').toLowerCase()) {
    case 'live':
    case 'ongoing':
    case 'in_progress':
      return 'emerald';
    case 'delayed':
    case 'venue_changed':
    case 'backup_venue':
      return 'amber';
    case 'completed':
    case 'ended':
      return 'neutral';
    default:
      return 'teal';
  }
}

export function getCeremonyStatusLabel(status?: string | null): string {
  switch (String(status || '').toLowerCase()) {
    case 'live':
    case 'ongoing':
    case 'in_progress':
      return 'Live';
    case 'delayed':
      return 'Delayed';
    case 'venue_changed':
    case 'backup_venue':
      return 'Backup Venue';
    case 'completed':
    case 'ended':
      return 'Completed';
    default:
      return 'Upcoming';
  }
}

// Households / RSVP (strict 3-state canonical: Confirmed, Declined, Pending)
export function getRsvpStatusTone(status?: string | null): WeddingStatusTone {
  switch (String(status || '').toLowerCase()) {
    case 'confirmed':
    case 'attending':
    case 'partial':
    case 'partially_attending':
    case 'going':
      return 'emerald';
    case 'declined':
    case 'cancelled':
    case 'rejected':
    case 'unable':
      return 'rose';
    default:
      return 'amber';
  }
}

export function getRsvpStatusLabel(status?: string | null): string {
  switch (String(status || '').toLowerCase()) {
    case 'confirmed':
    case 'attending':
    case 'partial':
    case 'partially_attending':
    case 'going':
      return 'Confirmed';
    case 'declined':
    case 'cancelled':
    case 'rejected':
    case 'unable':
      return 'Declined';
    default:
      return 'Pending';
  }
}

// Rooms & Hampers
export function getRoomVisibilityTone(visibility?: string | null): WeddingStatusTone {
  switch (String(visibility || '').toLowerCase()) {
    case 'checked_in':
      return 'emerald';
    case 'published':
    case 'draft_assigned':
    case 'allocated':
      return 'teal';
    case 'maintenance':
      return 'rose';
    default:
      return 'neutral';
  }
}

export function getRoomVisibilityLabel(visibility?: string | null): string {
  switch (String(visibility || '').toLowerCase()) {
    case 'checked_in':
      return 'Checked In';
    case 'published':
    case 'draft_assigned':
    case 'allocated':
      return 'Assigned';
    case 'maintenance':
      return 'Maintenance';
    default:
      return 'Available';
  }
}

export const HAMPER_STATUS_OPTIONS = [
  { value: 'not_needed', label: 'Not Needed' },
  { value: 'pending', label: 'Pending' },
  { value: 'packed', label: 'Packed' },
  { value: 'placed_in_room', label: 'In Room' },
  { value: 'handed_over', label: 'Delivered' },
] as const;

export type HamperStatusValue = (typeof HAMPER_STATUS_OPTIONS)[number]['value'];

export function getHamperStatusLabel(status?: string | null): string {
  const match = HAMPER_STATUS_OPTIONS.find((o) => o.value === status);
  return match ? match.label : 'Not Needed';
}

export function getHamperStatusTone(status?: string | null): WeddingStatusTone {
  switch (status) {
    case 'handed_over':
      return 'emerald';
    case 'placed_in_room':
      return 'teal';
    case 'packed':
    case 'pending':
      return 'amber';
    case 'not_needed':
    default:
      return 'neutral';
  }
}

// Pickups (canonical 4-state batch + derived unbatched display stages)
export function getPickupStageMeta(stage?: string | null): {
  label: string;
  tone: WeddingStatusTone;
} {
  switch (String(stage || '').toLowerCase()) {
    case 'dropped':
    case 'reached_hotel':
    case 'arrived':
    case 'completed':
      return { label: 'Dropped Off', tone: 'emerald' };
    case 'picked_up':
      return { label: 'Picked Up', tone: 'amber' };
    case 'en_route':
    case 'dispatched':
      return { label: 'En Route', tone: 'teal' };
    case 'scheduled':
      return { label: 'Scheduled', tone: 'neutral' };
    case 'driver_assigned':
    case 'assigned':
      return { label: 'Driver Assigned', tone: 'teal' };
    case 'awaiting_driver':
    case 'ready':
      return { label: 'Awaiting Driver', tone: 'amber' };
    default:
      return { label: 'Details Pending', tone: 'neutral' };
  }
}

// Guest Issues
export const GUEST_ISSUE_CATEGORIES = [
  { value: 'room_housekeeping', label: 'Room / Housekeeping' },
  { value: 'airport_delay', label: 'Airport / Delay' },
  { value: 'dietary_meal', label: 'Dietary / Meal' },
  { value: 'elder_medical', label: 'Elder / Medical' },
  { value: 'rsvp_pass', label: 'RSVP / Pass' },
  { value: 'other', label: 'Other' },
] as const;

export type GuestIssueCategoryValue = (typeof GUEST_ISSUE_CATEGORIES)[number]['value'];

export function getIssueCategoryLabel(cat?: string | null): string {
  return GUEST_ISSUE_CATEGORIES.find((c) => c.value === cat)?.label || 'Other';
}

export function getIssueStatusTone(status?: string | null): WeddingStatusTone {
  switch (status) {
    case 'resolved':
      return 'emerald';
    case 'in_progress':
      return 'teal';
    default:
      return 'amber';
  }
}

export function getIssueStatusLabel(status?: string | null): string {
  switch (status) {
    case 'resolved':
      return 'Resolved';
    case 'in_progress':
      return 'In Progress';
    default:
      return 'Open';
  }
}

export function getIssuePriorityTone(priority?: string | null): WeddingStatusTone {
  return priority === 'urgent' ? 'rose' : 'neutral';
}
