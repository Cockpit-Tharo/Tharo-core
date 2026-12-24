export type FrontendVerticalId = 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'wedding_os' | 'real_estate';

function normalizeHostName(raw?: string | null): string {
  if (!raw) return '';
  return raw.toLowerCase().replace(/^https?:\/\//, '').split('/')[0].split(':')[0].trim();
}

export function isLocalDevHostname(hostname?: string | null): boolean {
  const clean = normalizeHostName(hostname);
  if (!clean) return false;
  return (
    clean === 'localhost' ||
    clean.endsWith('.localhost') ||
    clean === '127.0.0.1' ||
    clean.endsWith('.127.0.0.1')
  );
}

export function normalizeFrontendVertical(raw?: string | null): FrontendVerticalId | null {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'salon') return 'salon';
  if (v === 'dental' || v === 'clinic') return 'dental';
  if (v === 'developer_os') return 'developer_os';
  if (v === 'broker_os' || v === 'real_estate') return 'broker_os';
  if (v === 'wedding' || v === 'wedding_os' || v === 'weds' || v === 'events') return 'wedding_os';
  return null;
}

/**
 * Parses `NEXT_PUBLIC_VERTICAL_HOSTS` JSON env map, e.g.:
 *   {"salon":"app.tharo.tech","wedding":"weds.tharo.tech"}
 * Never hardcodes temporary branded product subdomains; all unmapped verticals default
 * to `app.tharo.tech` (or `NEXT_PUBLIC_APP_BASE_URL`).
 */
export function getConfiguredVerticalHostMap(): Record<string, string> {
  const raw = (process.env.NEXT_PUBLIC_VERTICAL_HOSTS || '').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (typeof val !== 'string' || !val.trim()) continue;
      out[key.trim().toLowerCase()] = normalizeHostName(val);
    }
    return out;
  } catch {
    return {};
  }
}

export function resolveVerticalFromHostname(hostname?: string | null): FrontendVerticalId | null {
  const cleanHost = normalizeHostName(hostname);
  if (!cleanHost) return null;
  if (cleanHost === 'weds.tharo.tech' || cleanHost === 'weds.localhost' || cleanHost === 'weds.127.0.0.1') {
    return 'wedding_os';
  }
  const map = getConfiguredVerticalHostMap();
  for (const [k, host] of Object.entries(map)) {
    if (host && host === cleanHost) {
      return normalizeFrontendVertical(k);
    }
  }
  if (cleanHost === 'salon.tharo.tech' || cleanHost === 'salon.localhost' || cleanHost === 'salon.127.0.0.1') {
    return 'salon';
  }
  if (cleanHost === 'clinic.tharo.tech' || cleanHost === 'clinic.localhost' || cleanHost === 'clinic.127.0.0.1') {
    return 'dental';
  }
  if (cleanHost === 'realty.tharo.tech' || cleanHost === 'realty.localhost' || cleanHost === 'realty.127.0.0.1') {
    return 'broker_os';
  }
  return null;
}

export function resolveVerticalOriginUrl(vertical?: string | null): string {
  const fallbackOrigin =
    (process.env.NEXT_PUBLIC_APP_BASE_URL || 'https://app.tharo.tech').trim().replace(/\/+$/, '') ||
    'https://app.tharo.tech';
  const norm = normalizeFrontendVertical(vertical);
  if (!norm) return fallbackOrigin;
  const map = getConfiguredVerticalHostMap();
  const host =
    map[norm] ||
    (norm === 'wedding_os' ? map.wedding : undefined) ||
    (norm === 'dental' ? map.clinic : undefined);
  if (!host) return fallbackOrigin;
  return `https://${host}`;
}
