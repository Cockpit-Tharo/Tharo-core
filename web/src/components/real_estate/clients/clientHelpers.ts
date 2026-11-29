'use client';

export const PRESET_SEGMENTS = [
  'Hot Prospect',
  'Site Visit Ready',
  'High Budget',
  'NRI Buyer',
  'Investor',
  'Callback Requested',
  'Loan Needed',
  'End User',
  'Expo Database'
];

export const CLIENT_STAGES = [
  'New',
  'Contacted',
  'Site Visit Scheduled',
  'Visited',
  'Negotiation',
  'Booked',
  'Lost'
] as const;

export const CLIENT_SOURCES = [
  'Meta Ads',
  'Google Ads',
  'Walk-in',
  'Referral',
  'Channel Partner',
  'Website',
  'Dynamic Micro-Listing',
  'Database Import',
  'CSV Import',
  '99acres',
  'MagicBricks',
  'Housing.com',
  'PropertyFinder',
  'Bayut'
] as const;

export const CALL_OUTCOMES = [
  'Connected',
  'Callback Requested',
  'Site Visit Booked',
  'Interested',
  'No Answer',
  'Busy',
  'Not Interested',
  'Voicemail',
  'Wrong Number'
] as const;

export function formatCallDuration(seconds?: number): string {
  const s = Math.max(0, Math.round(Number(seconds || 0)));
  if (s === 0) return '0s';
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  if (mins === 0) return `${rem}s`;
  return rem > 0 ? `${mins}m ${rem}s` : `${mins}m`;
}

export function formatSentimentLabel(sentiment?: string): string {
  switch (sentiment) {
    case 'HIGH_BUYING_INTENT':
      return 'High Buying Intent';
    case 'POSITIVE':
      return 'Positive';
    case 'FRUSTRATED':
      return 'Frustrated';
    case 'URGENT_ESCALATION':
      return 'Urgent';
    case 'NEUTRAL':
    default:
      return 'Neutral';
  }
}

export function getSentimentToneClass(sentiment?: string): string {
  switch (sentiment) {
    case 'HIGH_BUYING_INTENT':
    case 'POSITIVE':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'FRUSTRATED':
    case 'URGENT_ESCALATION':
      return 'text-rose-600 dark:text-rose-400';
    case 'NEUTRAL':
    default:
      return 'text-slate-600 dark:text-zinc-400';
  }
}

export function getStageToneClass(stage?: string): string {
  switch (stage) {
    case 'Booked':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'Negotiation':
    case 'Site Visit Scheduled':
    case 'Visited':
      return 'text-sky-700 dark:text-sky-400';
    case 'Contacted':
      return 'text-amber-700 dark:text-amber-400';
    case 'Lost':
      return 'text-rose-600 dark:text-rose-400';
    default:
      return 'text-slate-700 dark:text-zinc-300';
  }
}

export function getRatingToneClass(rating?: string): string {
  if (rating === 'Hot') return 'text-rose-600 dark:text-rose-400';
  if (rating === 'Cold') return 'text-slate-500 dark:text-zinc-400';
  return 'text-amber-700 dark:text-amber-400';
}

export function formatShortDateTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Lightweight RFC-4180 aware CSV parser for client-side mapping preview.
 */
export function parseCsvPreview(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, '');

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];
    if (ch === '"') {
      if (inQuotes && next === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      row.push(cell.trim());
      cell = '';
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) lines.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) lines.push(row);

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0].map((h, idx) => h || `Column ${idx + 1}`);
  const rows = lines.slice(1).map((cols) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? '';
    });
    return obj;
  });
  return { headers, rows };
}

export const FIELD_LABEL_CLASS = 'block text-xs font-medium text-slate-600 dark:text-zinc-400 mb-1.5';
export const CLEAN_INPUT_CLASS =
  'w-full px-3 py-2 rounded-xl bg-white/82 focus:bg-white border border-slate-200/85 text-slate-900 placeholder:text-slate-400 text-xs font-medium outline-none transition-colors focus:ring-1 focus:ring-slate-400/55 dark:bg-white/[0.06] dark:focus:bg-white/[0.1] dark:border-white/10 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:ring-white/25';
export const CLEAN_SURFACE_CLASS =
  'rounded-2xl bg-white border border-slate-200/80 dark:bg-[#14161c]/95 dark:border-white/[0.08]';
export const CLEAN_BTN_PRIMARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer';
export const CLEAN_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 sm:h-8 px-3.5 rounded-xl bg-white/85 hover:bg-white border border-slate-200/85 text-slate-700 text-xs font-semibold transition-colors dark:bg-white/[0.06] dark:hover:bg-white/[0.12] dark:border-white/12 dark:text-zinc-200 disabled:opacity-50 cursor-pointer';
