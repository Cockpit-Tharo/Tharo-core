export type CanonicalVerticalKey =
  | 'salon'
  | 'dental'
  | 'clinic'
  | 'developer_os'
  | 'broker_os'
  | 'real_estate'
  | 'wedding'
  | 'retail'
  | 'general';

export const CANONICAL_VERTICAL_KEYS: readonly CanonicalVerticalKey[] = [
  'salon',
  'dental',
  'clinic',
  'developer_os',
  'broker_os',
  'real_estate',
  'wedding',
  'retail',
  'general',
] as const;

/**
 * Normalizes any incoming vertical key into a brand-agnostic canonical vertical key.
 * Never maps product/subdomain brand names onto business logic; unknown keys fall back to `'general'`.
 */
export function normalizeVerticalKey(raw?: string | null): CanonicalVerticalKey {
  const v = String(raw || '').trim().toLowerCase();
  if ((CANONICAL_VERTICAL_KEYS as readonly string[]).includes(v)) {
    return v as CanonicalVerticalKey;
  }
  if (v === 'events' || v === 'weds') return 'wedding';
  return 'general';
}

export function getDefaultAppBaseUrl(): string {
  const raw = (process.env.APP_BASE_URL || 'https://app.tharo.tech').trim();
  return raw.replace(/\/+$/, '') || 'https://app.tharo.tech';
}

/**
 * Reads optional JSON mapping `VERTICAL_SUBDOMAIN_MAP` from env, e.g.:
 *   {"salon":"https://app.tharo.tech","wedding":"https://weds.tharo.tech"}
 * Supports either full `https://...` origins or bare hostnames.
 * All unmapped verticals default safely to `APP_BASE_URL` (`https://app.tharo.tech`)
 * with ZERO hardcoded branded product subdomains.
 */
export function getVerticalSubdomainMap(): Record<string, string> {
  const raw = (process.env.VERTICAL_SUBDOMAIN_MAP || '').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, val] of Object.entries(parsed)) {
      if (typeof val !== 'string' || !val.trim()) continue;
      const trimmed = val.trim().replace(/\/+$/, '');
      out[k.trim().toLowerCase()] = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * Resolves the target origin (and optional path) for a given vertical dynamically from env config.
 */
export function resolveVerticalAppUrl(vertical?: string | null, subPath = ''): string {
  const defaultBase = getDefaultAppBaseUrl();
  const key = normalizeVerticalKey(vertical);
  const map = getVerticalSubdomainMap();
  const base = map[key] || map.default || defaultBase;
  if (!subPath) return base;
  const cleanPath = subPath.startsWith('/') ? subPath : `/${subPath}`;
  return `${base}${cleanPath}`;
}
