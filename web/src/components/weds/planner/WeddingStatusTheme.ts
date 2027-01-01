/**
 * Centralized calm status pill tokens across Event Planner OS Operations modules.
 * Uses only neutral slate, teal, emerald, amber, and rose tones — zero ad-hoc blue,
 * purple, or indigo status badges (Apple HIG Color > Best practices: one color means
 * one semantic state across light and dark appearances).
 */

export { formatGuestOrigin, formatGuestSide } from '../shared/weddingStatusCanonical';

export const WEDDING_STATUS_PILL_BASE =
  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold leading-tight border whitespace-nowrap';

export type WeddingStatusTone = 'neutral' | 'teal' | 'emerald' | 'amber' | 'rose';

export const WEDDING_STATUS_TONE_CLASSES: Record<WeddingStatusTone, string> = {
  neutral:
    'bg-slate-100 text-slate-700 border-slate-200/90 dark:bg-[#1f2128] dark:text-zinc-200 dark:border-white/12',
  teal:
    'bg-teal-500/12 text-teal-800 border-teal-500/25 dark:bg-teal-500/18 dark:text-teal-200 dark:border-teal-400/30',
  emerald:
    'bg-emerald-500/12 text-emerald-800 border-emerald-500/25 dark:bg-emerald-500/18 dark:text-emerald-200 dark:border-emerald-400/30',
  amber:
    'bg-amber-500/14 text-amber-900 border-amber-500/28 dark:bg-amber-500/18 dark:text-amber-200 dark:border-amber-400/30',
  rose:
    'bg-rose-500/12 text-rose-800 border-rose-500/25 dark:bg-rose-500/18 dark:text-rose-200 dark:border-rose-400/30',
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
