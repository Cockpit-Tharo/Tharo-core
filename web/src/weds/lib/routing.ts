const WEDDING_PATH_HOSTS = new Set([
  'weds.tharo.tech',
  'weds.localhost',
  'weds.127.0.0.1',
]);

function normalizeHost(host?: string | null): string {
  if (!host) return '';
  return host.toLowerCase().split(':')[0].trim();
}

function isDirectWedsPathHost(cleanHost: string): boolean {
  if (!cleanHost) return true;
  if (
    cleanHost === 'localhost' ||
    cleanHost === '127.0.0.1' ||
    cleanHost.endsWith('.vercel.app') ||
    cleanHost.endsWith('.trycloudflare.com') ||
    cleanHost.endsWith('.ngrok-free.app') ||
    cleanHost.endsWith('.local') ||
    cleanHost === 'app.tharo.tech'
  ) {
    return true;
  }
  // Private LAN / IPv4 addresses (e.g. 192.168.0.152) accessed via /weds/<slug>
  return /^\d{1,3}(\.\d{1,3}){3}$/.test(cleanHost);
}

/**
 * Resolves the clean base path for any Wedding OS link or redirect:
 * - On `weds.tharo.tech` / `weds.localhost`: returns `/${slug}` (e.g., `/priyawedsarjun`)
 * - On an agency white-label custom domain (e.g. `priyawedsarjun.royalweddings.in`): returns `''`
 * - On `localhost:3000`, LAN IP (`192.168.x.x:3000`), or tunnel URL: returns `/weds/${slug}`
 */
export function getWeddingBasePath(host: string | null | undefined, slug: string): string {
  const cleanHost = normalizeHost(host);
  const cleanSlug = String(slug || '').replace(/^\/+|\/+$/g, '');

  if (WEDDING_PATH_HOSTS.has(cleanHost)) {
    return cleanSlug ? `/${cleanSlug}` : '';
  }

  if (isDirectWedsPathHost(cleanHost)) {
    return cleanSlug ? `/weds/${cleanSlug}` : '/weds';
  }

  // Dedicated agency white-label CNAME domain maps root directly to that wedding
  return '';
}

export function isWeddingSubdomainHost(host?: string | null): boolean {
  return WEDDING_PATH_HOSTS.has(normalizeHost(host));
}

export function getPlannerBasePath(host?: string | null): string {
  const cleanHost = normalizeHost(host);
  if (WEDDING_PATH_HOSTS.has(cleanHost)) {
    return '/';
  }
  return '/?vertical=wedding_os';
}

export function buildWeddingPlannerHref(
  host?: string | null,
  slug?: string | null
): string {
  const cleanHost = normalizeHost(host);
  const cleanSlug = String(slug || '').replace(/^\/+|\/+$/g, '');
  if (WEDDING_PATH_HOSTS.has(cleanHost)) {
    return cleanSlug ? `/${cleanSlug}/planner` : '/';
  }
  return cleanSlug
    ? `/?vertical=wedding_os&wedding=${encodeURIComponent(cleanSlug)}`
    : '/?vertical=wedding_os';
}

export function buildWeddingHref(
  host: string | null | undefined,
  slug: string,
  subpath = ''
): string {
  const cleanSub = subpath.replace(/^\/+/, '');
  if (cleanSub === 'planner' || cleanSub === 'planner-live') {
    return buildWeddingPlannerHref(host, slug);
  }
  const base = getWeddingBasePath(host, slug);
  const formattedSub = !cleanSub
    ? ''
    : cleanSub.startsWith('?') || cleanSub.startsWith('#')
    ? cleanSub
    : `/${cleanSub}`;
  return `${base}${formattedSub}` || '/';
}

/**
 * Builds an environment-aware absolute Wedding URL:
 * - On local browser (`localhost:3000`, `192.168.x.x:3000`, `*.trycloudflare.com`, `*.ngrok-free.app`)
 *   uses the active origin so shared QR / WhatsApp / Invite links open locally & on mobile LAN.
 * - On production (`weds.tharo.tech` / CNAME) or SSR fallback builds `https://<host>/...`.
 */
export function buildWeddingAbsoluteUrl(
  slug: string,
  subpath = '',
  hostOverride?: string | null
): string {
  if (typeof window !== 'undefined') {
    const activeHost = hostOverride || window.location.host;
    const href = buildWeddingHref(activeHost, slug, subpath);
    return `${window.location.origin}${href}`;
  }
  const cleanHost = (hostOverride || 'weds.tharo.tech').replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const lowerHostOnly = cleanHost.split(':')[0].toLowerCase();
  const proto =
    lowerHostOnly === 'localhost' ||
    lowerHostOnly.endsWith('.localhost') ||
    lowerHostOnly === '127.0.0.1' ||
    lowerHostOnly === 'weds.127.0.0.1' ||
    /^\d{1,3}(\.\d{1,3}){3}$/.test(lowerHostOnly)
      ? 'http'
      : 'https';
  const href = buildWeddingHref(cleanHost, slug, subpath);
  return `${proto}://${cleanHost}${href}`;
}

/**
 * Copies text reliably across both HTTPS production and HTTP mobile LAN (`192.168.x.x`) browsers.
 */
export async function copyTextSafe(text: string): Promise<boolean> {
  if (!text || typeof window === 'undefined') return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback for HTTP LAN browsers
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}
