/**
 * Same-origin first-party API client for Wedding OS (`/api/wedding/*`).
 * Always sends `credentials: 'include'` so `wed_sid_<weddingId>` and `wed_planner_sid`
 * HttpOnly cookies persist cleanly on iOS Safari, Android Chrome, and desktop browsers.
 */

export const WEDDING_API_BASE = '/api/wedding';

export class WeddingApiError extends Error {
  public readonly status: number;
  public readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function weddingApiFetch<T = any>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const normalizedPath = path.startsWith('/api/wedding')
    ? path
    : `/api/wedding${path.startsWith('/') ? path : `/${path}`}`;
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init?.headers as Record<string, string>) || {}),
  };

  // Forward signed short-lived planner preview token (when opened via Preview as Guest / Preview as Host)
  if (typeof window !== 'undefined' && !headers['x-wedding-preview-token']) {
    try {
      const previewParam = new URLSearchParams(window.location.search).get('preview');
      if (previewParam && previewParam.trim()) {
        headers['x-wedding-preview-token'] = previewParam.trim();
      }
    } catch {
      // Ignore URL parsing errors
    }
  }

  // Strict OS Auth Isolation: Wedding OS relies exclusively on its own HttpOnly cookies
  // (`wed_planner_sid`, `wed_sid_<weddingId>`) via `credentials: 'include'` and NEVER reads
  // Salon/Core `tharo_jwt_token` or `accessToken`.
  const res = await fetch(normalizedPath, {
    ...init,
    credentials: 'include',
    headers,
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    throw new WeddingApiError(
      json?.error && typeof json.error === 'string' ? json.error : `Request failed (${res.status})`,
      res.status,
      json?.code
    );
  }

  return json as T;
}
