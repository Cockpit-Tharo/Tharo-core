import { weddingApiFetch } from './apiClient';
import { buildWeddingHref } from './routing';

export type WeddingLifecycleStage = 'live' | 'active' | 'upcoming' | 'draft' | 'completed';

export interface WeddingLifecycleMeta {
  stage: WeddingLifecycleStage;
  label: string;
  description: string;
  badgeClass: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deterministic 5-state wedding lifecycle resolver used across `All Weddings`, Dashboard, and headers:
 * - `live`: status === 'live' OR event dates currently active (startDate - 24h <= now <= endDate + 24h)
 * - `completed`: status === 'post_wedding' | 'archived' OR endDate < now - 24h
 * - `draft`: status === 'draft' (setup incomplete)
 * - `active`: 2–30 days out from startDate (active daily prep)
 * - `upcoming`: 30+ days out from startDate
 */
export function resolveWeddingLifecycleStage(wedding: any, nowMs = Date.now()): WeddingLifecycleStage {
  const rawStatus = String(wedding?.status || 'active').toLowerCase();
  const startMs = wedding?.startDate ? new Date(wedding.startDate).getTime() : NaN;
  const endMs = wedding?.endDate ? new Date(wedding.endDate).getTime() : startMs;

  if (rawStatus === 'post_wedding' || rawStatus === 'archived') {
    return 'completed';
  }
  if (rawStatus === 'live') {
    return 'live';
  }
  if (Number.isFinite(endMs) && endMs < nowMs - DAY_MS) {
    return 'completed';
  }
  if (Number.isFinite(startMs) && startMs - DAY_MS <= nowMs && (!Number.isFinite(endMs) || nowMs <= endMs + DAY_MS)) {
    return 'live';
  }
  if (rawStatus === 'draft') {
    return 'draft';
  }
  if (Number.isFinite(startMs)) {
    const daysAway = (startMs - nowMs) / DAY_MS;
    if (daysAway > 30) return 'upcoming';
    return 'active';
  }
  return 'active';
}

export const WEDDING_LIFECYCLE_META: Record<WeddingLifecycleStage, WeddingLifecycleMeta> = {
  live: {
    stage: 'live',
    label: 'Live',
    description: 'Event days active right now',
    badgeClass:
      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30',
  },
  active: {
    stage: 'active',
    label: 'Active',
    description: 'Daily prep (2–30 days out)',
    badgeClass: 'bg-teal-500/14 text-teal-700 dark:text-teal-300 border border-teal-500/25',
  },
  upcoming: {
    stage: 'upcoming',
    label: 'Upcoming',
    description: 'Scheduled 30+ days ahead',
    badgeClass: 'bg-sky-500/14 text-sky-700 dark:text-sky-300 border border-sky-500/25',
  },
  draft: {
    stage: 'draft',
    label: 'Draft',
    description: 'Initial setup in progress',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30',
  },
  completed: {
    stage: 'completed',
    label: 'Completed',
    description: 'Post-wedding archive & retention',
    badgeClass: 'bg-slate-500/14 text-slate-600 dark:text-zinc-300 border border-slate-400/25',
  },
};

/**
 * Opens Guest or Host preview in a new tab with a fresh short-lived signed planner preview token
 * (and refreshed `wed_planner_sid` cookie) so Demo previews never 404 in Next.js SSR.
 */
export async function openWeddingPreviewTab(
  wedding: { _id?: string; subdomainSlug?: string; isDemo?: boolean } | null | undefined,
  host: string,
  target: 'guest' | 'host'
): Promise<void> {
  if (!wedding?.subdomainSlug || typeof window === 'undefined') return;
  const slug = String(wedding.subdomainSlug);
  const fallbackHref = buildWeddingHref(host, slug, target === 'host' ? 'host' : '');

  // Open tab synchronously on user click to prevent mobile/Safari popup blockers, then hydrate URL.
  const popup = window.open('about:blank', '_blank', 'noopener,noreferrer');
  try {
    if (wedding._id) {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(String(wedding._id))}/preview-link`
      );
      const token = typeof res?.previewToken === 'string' ? res.previewToken : '';
      if (token) {
        const baseHref = buildWeddingHref(host, slug, target === 'host' ? 'host' : '');
        const sep = baseHref.includes('?') ? '&' : '?';
        const targetUrl = `${baseHref}${sep}preview=${encodeURIComponent(token)}`;
        if (popup) {
          popup.location.replace(targetUrl);
          return;
        }
        window.open(targetUrl, '_blank', 'noopener,noreferrer');
        return;
      }
    }
  } catch {
    // Fall back to direct URL if preview-link endpoint fails (non-demo public weddings still render)
  }

  if (popup) {
    popup.location.replace(fallbackHref);
  } else {
    window.open(fallbackHref, '_blank', 'noopener,noreferrer');
  }
}
