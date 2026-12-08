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
  const url = path.startsWith('/api/wedding') ? path : `/api/wedding${path.startsWith('/') ? path : `/${path}`}`;
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;

  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...((init?.headers as Record<string, string>) || {}),
  };

  const res = await fetch(url, {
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
