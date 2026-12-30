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

function sleepWithSignal(ms: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function weddingApiFetch<T = any>(
  path: string,
  init?: RequestInit & { noRetry?: boolean }
): Promise<T> {
  const normalizedPath = path.startsWith('/api/wedding')
    ? path
    : `/api/wedding${path.startsWith('/') ? path : `/${path}`}`;
  const isFormData = typeof FormData !== 'undefined' && init?.body instanceof FormData;
  const method = String(init?.method || 'GET').toUpperCase();
  const canRetryIdempotent =
    !init?.noRetry && (method === 'GET' || method === 'HEAD');
  const retryDelaysMs = [450, 1200];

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
  const maxAttempts = canRetryIdempotent ? retryDelaysMs.length + 1 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let res: Response;
    try {
      res = await fetch(normalizedPath, {
        ...init,
        credentials: 'include',
        headers,
      });
    } catch (networkErr: any) {
      if (
        canRetryIdempotent &&
        attempt < retryDelaysMs.length &&
        networkErr?.name !== 'AbortError' &&
        !init?.signal?.aborted
      ) {
        await sleepWithSignal(retryDelaysMs[attempt], init?.signal);
        continue;
      }
      throw networkErr;
    }

    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }

    if (!res.ok) {
      const isProxyOrWarmup5xx =
        res.status >= 502 && res.status <= 504
          ? true
          : res.status === 500 && (!json || typeof json.error !== 'string');
      if (
        canRetryIdempotent &&
        isProxyOrWarmup5xx &&
        attempt < retryDelaysMs.length &&
        !init?.signal?.aborted
      ) {
        await sleepWithSignal(retryDelaysMs[attempt], init?.signal);
        continue;
      }

      const fallbackMsg =
        res.status === 500 && (!json || typeof json.error !== 'string')
          ? 'Wedding Studio server is still starting or temporarily unreachable (HTTP 500).'
          : `Request failed (${res.status})`;
      throw new WeddingApiError(
        json?.error && typeof json.error === 'string' ? json.error : fallbackMsg,
        res.status,
        json?.code
      );
    }

    return json as T;
  }

  throw new WeddingApiError('Request failed after retries.', 500);
}

/**
 * Authenticated binary file download helper for Wedding OS exports (.xlsx / .csv).
 * Uses `credentials: 'include'` (`wed_planner_sid` HttpOnly cookie), extracts filename
 * from Content-Disposition when present, and avoids opening blank error browser tabs.
 */
export async function weddingApiDownload(
  path: string,
  fallbackFileName: string
): Promise<{ fileName: string }> {
  const normalizedPath = path.startsWith('/api/wedding')
    ? path
    : `/api/wedding${path.startsWith('/') ? path : `/${path}`}`;

  const res = await fetch(normalizedPath, {
    method: 'GET',
    credentials: 'include',
  });

  if (!res.ok) {
    let errorMessage = `Download failed (${res.status})`;
    try {
      const json = await res.json();
      if (json?.error && typeof json.error === 'string') {
        errorMessage = json.error;
      }
    } catch {
      // Non-JSON error body
    }
    throw new WeddingApiError(errorMessage, res.status);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(disposition);
  const plainMatch = /filename="?([^";\n]+)"?/i.exec(disposition);
  let resolvedName = fallbackFileName;
  if (utf8Match?.[1]) {
    try {
      resolvedName = decodeURIComponent(utf8Match[1].trim());
    } catch {
      resolvedName = fallbackFileName;
    }
  } else if (plainMatch?.[1]) {
    resolvedName = plainMatch[1].trim();
  }

  const blob = await res.blob();
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const objectUrl = window.URL.createObjectURL(blob);
    try {
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = resolvedName;
      anchor.rel = 'noopener noreferrer';
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    } finally {
      window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1000);
    }
  }

  return { fileName: resolvedName };
}
