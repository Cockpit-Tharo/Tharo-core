import { weddingApiFetch } from './apiClient';
import { buildWeddingHref } from './routing';

export type WeddingLifecycleStage = 'live' | 'active' | 'upcoming' | 'draft' | 'completed';
export type WeddingPortfolioFilterStage = 'all' | 'live' | 'upcoming' | 'completed';

export interface WeddingLifecycleMeta {
  stage: WeddingLifecycleStage;
  label: string;
  description: string;
  badgeClass: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deterministic wedding lifecycle resolver used across `All Weddings`, Dashboard, and headers:
 * - `live`: status === 'live' OR event dates currently active (startDate - 24h <= now <= endDate + 24h)
 * - `completed`: status === 'post_wedding' | 'archived' OR lifecycleStatus === 'completed' OR endDate < now - 24h
 * - `draft`: status === 'draft' (mapped cleanly into `Upcoming` portfolio filter)
 * - `active` / `upcoming`: scheduled ahead (unified visually as `Upcoming` in portfolio filters & cards)
 */
export function resolveWeddingLifecycleStage(wedding: any, nowMs = Date.now()): WeddingLifecycleStage {
  if (String(wedding?.lifecycleStatus || '').toLowerCase() === 'completed') {
    return 'completed';
  }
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

export function resolvePortfolioStageBucket(
  wedding: any,
  nowMs = Date.now()
): Exclude<WeddingPortfolioFilterStage, 'all'> {
  const raw = resolveWeddingLifecycleStage(wedding, nowMs);
  if (raw === 'live') return 'live';
  if (raw === 'completed') return 'completed';
  return 'upcoming';
}

export function matchesPortfolioLifecycleFilter(
  wedding: any,
  filter: WeddingPortfolioFilterStage,
  nowMs = Date.now()
): boolean {
  if (filter === 'all') return true;
  return resolvePortfolioStageBucket(wedding, nowMs) === filter;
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
    label: 'Upcoming',
    description: 'Pre-event preparation',
    badgeClass: 'bg-teal-500/12 text-teal-800 dark:text-teal-200 border border-teal-500/25',
  },
  upcoming: {
    stage: 'upcoming',
    label: 'Upcoming',
    description: 'Scheduled ahead',
    badgeClass: 'bg-teal-500/12 text-teal-800 dark:text-teal-200 border border-teal-500/25',
  },
  draft: {
    stage: 'draft',
    label: 'Upcoming',
    description: 'Setup in progress',
    badgeClass: 'bg-teal-500/12 text-teal-800 dark:text-teal-200 border border-teal-500/25',
  },
  completed: {
    stage: 'completed',
    label: 'Completed',
    description: 'Post-wedding archive & retention',
    badgeClass: 'bg-slate-100 text-slate-700 dark:bg-[#1f2128] dark:text-zinc-200 border border-slate-200/90 dark:border-white/12',
  },
};

export const WEDDING_PORTFOLIO_STAGE_META: Record<
  Exclude<WeddingPortfolioFilterStage, 'all'>,
  WeddingLifecycleMeta
> = {
  live: WEDDING_LIFECYCLE_META.live,
  upcoming: WEDDING_LIFECYCLE_META.upcoming,
  completed: WEDDING_LIFECYCLE_META.completed,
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

  // Open tab synchronously WITHOUT `noopener` so browsers return a live Window handle
  // (`noopener` forces window.open to return `null`, stranding the tab on `about:blank`).
  // Immediately sever `popup.opener = null` for tabnabbing safety before redirecting.
  const popup = window.open('', '_blank');
  if (popup) {
    try {
      popup.opener = null;
      popup.document.title = target === 'host' ? 'Opening Host Lounge...' : 'Opening Guest Preview...';
      popup.document.body.innerHTML =
        '<div style="font-family:system-ui,-apple-system,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;color:#475569;font-size:14px;">Opening wedding preview…</div>';
    } catch {
      // Ignore cross-context access issues
    }
  }

  let targetUrl = fallbackHref;
  try {
    if (wedding._id) {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(String(wedding._id))}/preview-link`
      );
      const token = typeof res?.previewToken === 'string' ? res.previewToken : '';
      if (token) {
        const baseHref = buildWeddingHref(host, slug, target === 'host' ? 'host' : '');
        const sep = baseHref.includes('?') ? '&' : '?';
        targetUrl = `${baseHref}${sep}preview=${encodeURIComponent(token)}`;
      }
    }
  } catch {
    // Fall back to direct URL if preview-link endpoint fails (non-demo public weddings still render)
  }

  if (popup && !popup.closed) {
    popup.location.replace(targetUrl);
  } else {
    window.location.assign(targetUrl);
  }
}
