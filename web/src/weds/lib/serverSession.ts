import { cookies, headers } from 'next/headers';
import type { PublicInviteCoverData } from '@/components/weds/themes/types';

const KERNEL_API_URL = (
  process.env.KERNEL_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NODE_ENV === 'production' ? 'https://api.tharo.tech' : 'http://localhost:5000')
).replace(/\/+$/, '');

export interface WeddingServerSession {
  authenticated: boolean;
  role: 'PLANNER' | 'HOST' | 'CREW' | 'GUEST' | 'MOMENTS_VIEWER' | null;
  isDemoPlannerPreview?: boolean;
  hasPlannerAccess?: boolean;
  weddingId?: string;
  slug?: string;
  linkedHouseholdId?: string | null;
  defaultRoute?: string;
  allowedRoutes?: string[];
  sampleGuestToken?: string | null;
}

async function buildForwardCookieHeader(): Promise<string> {
  const cookieStore = await cookies();
  return cookieStore
    .getAll()
    .map((c) => `${c.name}=${c.value}`)
    .join('; ');
}

export async function getWeddingRequestHost(): Promise<string> {
  const hdrs = await headers();
  return hdrs.get('x-wedding-host') || hdrs.get('host') || 'localhost';
}

export async function getWeddingPreviewTokenHeader(): Promise<string | null> {
  const hdrs = await headers();
  const tok = hdrs.get('x-wedding-preview-token')?.trim();
  return tok || null;
}

export async function fetchPublicInviteServer(
  slug: string,
  explicitPreviewToken?: string | null
): Promise<PublicInviteCoverData | null> {
  try {
    const [cookieHeader, headerPreviewToken] = await Promise.all([
      buildForwardCookieHeader(),
      explicitPreviewToken ? Promise.resolve(explicitPreviewToken) : getWeddingPreviewTokenHeader(),
    ]);
    const reqHeaders: Record<string, string> = {};
    if (cookieHeader) reqHeaders.Cookie = cookieHeader;
    if (headerPreviewToken) reqHeaders['x-wedding-preview-token'] = headerPreviewToken;
    const res = await fetch(`${KERNEL_API_URL}/api/wedding/${encodeURIComponent(slug)}/public-invite`, {
      method: 'GET',
      headers: reqHeaders,
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as PublicInviteCoverData;
  } catch {
    return null;
  }
}

export async function fetchWeddingSessionServer(
  slug: string,
  explicitPreviewToken?: string | null
): Promise<WeddingServerSession | null> {
  try {
    const [cookieHeader, headerPreviewToken] = await Promise.all([
      buildForwardCookieHeader(),
      explicitPreviewToken ? Promise.resolve(explicitPreviewToken) : getWeddingPreviewTokenHeader(),
    ]);
    const reqHeaders: Record<string, string> = {};
    if (cookieHeader) reqHeaders.Cookie = cookieHeader;
    if (headerPreviewToken) reqHeaders['x-wedding-preview-token'] = headerPreviewToken;
    const res = await fetch(`${KERNEL_API_URL}/api/wedding/${encodeURIComponent(slug)}/session`, {
      method: 'GET',
      headers: reqHeaders,
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    return (await res.json()) as WeddingServerSession;
  } catch {
    return null;
  }
}

export async function fetchTokenPortalServer(
  slug: string,
  accessToken: string,
  memberId?: string
): Promise<any | null> {
  try {
    const cookieHeader = await buildForwardCookieHeader();
    const cleanMemberId = String(memberId || '').trim();
    const qs = cleanMemberId ? `?m=${encodeURIComponent(cleanMemberId)}` : '';
    const res = await fetch(
      `${KERNEL_API_URL}/api/wedding/guest/portal/${encodeURIComponent(slug)}/g/${encodeURIComponent(accessToken)}${qs}`,
      {
        method: 'GET',
        headers: cookieHeader ? { Cookie: cookieHeader } : {},
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function resolveTokenSlugServer(
  accessToken: string
): Promise<{ slug: string; weddingId: string; householdId: string } | null> {
  try {
    const cookieHeader = await buildForwardCookieHeader();
    const res = await fetch(
      `${KERNEL_API_URL}/api/wedding/guest/portal/resolve-token/${encodeURIComponent(accessToken)}`,
      {
        method: 'GET',
        headers: cookieHeader ? { Cookie: cookieHeader } : {},
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}
