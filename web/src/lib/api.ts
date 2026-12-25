import { resolveVerticalFromHostname } from './verticalHostConfig';

let cachedToken: string | null = null;
let cachedTenantId: string | null = null;
let inFlightRefreshPromise: Promise<{ accessToken: string; authRejected: boolean }> | null = null;
let lastRefreshAuthRejected = false;
const inFlightGetRequests = new Map<string, Promise<unknown>>();
let verifiedSessionRole: string | null = null;

export function didLastRefreshRejectAuth(): boolean {
  return lastRefreshAuthRejected;
}
let hasVerifiedSessionRole = false;
let inFlightRolePromise: Promise<string> | null = null;

function normalizeSessionRole(role: unknown): string | null {
  if (typeof role !== 'string') return null;
  const trimmed = role.trim().toUpperCase();
  return trimmed || null;
}

/**
 * Returns the server-verified user role held in memory (defaults to least-privilege VIEWER).
 * Never trusts mutable localStorage['tharo_user_role'].
 */
export function getVerifiedUserRole(): string {
  return verifiedSessionRole || 'VIEWER';
}

export function setVerifiedUserRole(role: unknown, fromServer = true): void {
  const normalized = normalizeSessionRole(role);
  const prev = verifiedSessionRole;
  verifiedSessionRole = normalized;
  if (fromServer && normalized) {
    hasVerifiedSessionRole = true;
  }
  if (typeof window !== 'undefined' && prev !== verifiedSessionRole) {
    const detail = { role: verifiedSessionRole || 'VIEWER' };
    window.dispatchEvent(new CustomEvent('tharo:role_verified', { detail }));
    window.dispatchEvent(new CustomEvent('tharo:auth_changed', { detail }));
  }
}

export async function fetchVerifiedUserRole(force = false): Promise<string> {
  if (!force && hasVerifiedSessionRole && verifiedSessionRole) {
    return verifiedSessionRole;
  }
  if (!force && inFlightRolePromise) {
    return inFlightRolePromise;
  }
  inFlightRolePromise = (async () => {
    try {
      const ws = await apiClient<{ user?: { role?: string } }>('/api/auth/workspaces');
      const resolved = normalizeSessionRole(ws?.user?.role);
      if (resolved) {
        setVerifiedUserRole(resolved, true);
        return resolved;
      }
    } catch {
      // Fall back to least-privilege VIEWER if workspace session verification fails
    }
    if (!verifiedSessionRole) {
      hasVerifiedSessionRole = true;
      setVerifiedUserRole('VIEWER', true);
    }
    return getVerifiedUserRole();
  })().finally(() => {
    inFlightRolePromise = null;
  });
  return inFlightRolePromise;
}

const PUBLIC_UNAUTH_PREFIXES = [
  '/login',
  '/accept-invite',
  '/book',
  '/pay',
  '/consent',
  '/forms',
  '/p/',
  '/weds',
  '/privacy',
  '/terms',
  '/data-deletion',
  '/status',
];

export function getDirectApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
}

export function clearStoredAuth(): void {
  cachedToken = null;
  cachedTenantId = null;
  verifiedSessionRole = null;
  hasVerifiedSessionRole = false;
  inFlightRolePromise = null;
  if (typeof window !== 'undefined') {
    localStorage.removeItem('tharo_jwt_token');
    localStorage.removeItem('tharo_tenant_id');
    localStorage.removeItem('tharo_user_role');
    localStorage.removeItem('tharo_user_id');
    localStorage.removeItem('tharo_user_email');
    localStorage.removeItem('tharo_user_name');
    localStorage.removeItem('tharo_active_branch_id');
    try {
      for (const key of Object.keys(localStorage)) {
        if (
          key.startsWith('tharo_branches_') ||
          key.startsWith('tharo_staff_') ||
          key.startsWith('tharo_roles_') ||
          key.startsWith('tharo_demo_')
        ) {
          localStorage.removeItem(key);
        }
      }
    } catch {}
    window.dispatchEvent(new CustomEvent('tharo:role_verified', { detail: { role: 'VIEWER' } }));
    window.dispatchEvent(new CustomEvent('tharo:auth_changed', { detail: { user: null } }));
  }
}

export async function logoutAndRedirect(redirectTo?: string): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // Clear client session state even if network request fails
  }
  clearStoredAuth();
  if (typeof window !== 'undefined') {
    const dest = redirectTo ?? (process.env.NODE_ENV === 'production' ? '/login' : '/');
    window.location.assign(dest);
  }
}

export function storeAuthSession(params: {
  accessToken: string;
  user?: { id?: string; _id?: string; role?: string; email?: string; name?: string; tenantId?: string | null } | null;
  tenant?: { id?: string; _id?: string } | null;
}): void {
  cachedToken = params.accessToken;
  const resolvedTenantId =
    params.tenant?.id ||
    params.tenant?._id ||
    (typeof params.user?.tenantId === 'string' ? params.user.tenantId : null);
  if (resolvedTenantId) {
    cachedTenantId = String(resolvedTenantId);
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem('tharo_jwt_token', params.accessToken);
    if (resolvedTenantId) {
      localStorage.setItem('tharo_tenant_id', String(resolvedTenantId));
    }
    if (params.user?.role) {
      setVerifiedUserRole(params.user.role, true);
    }
    if (params.user?.id || params.user?._id) {
      localStorage.setItem('tharo_user_id', String(params.user.id || params.user._id));
    }
    if (params.user?.email) localStorage.setItem('tharo_user_email', String(params.user.email));
    if (params.user?.name) localStorage.setItem('tharo_user_name', String(params.user.name));
    window.dispatchEvent(new CustomEvent('tharo:auth_changed', { detail: { user: params.user || null } }));
  }
}

function redirectToLoginIfProtected(): void {
  if (typeof window === 'undefined' || process.env.NODE_ENV !== 'production') return;
  const currentPath = window.location.pathname || '/';
  if (PUBLIC_UNAUTH_PREFIXES.some((prefix) => currentPath.startsWith(prefix))) {
    return;
  }
  window.location.replace('/login');
}

async function tryRefreshAccessTokenDetailed(): Promise<{ accessToken: string; authRejected: boolean }> {
  if (inFlightRefreshPromise) return inFlightRefreshPromise;
  inFlightRefreshPromise = (async () => {
    const retryDelaysMs = [800, 2000, 4500];
    for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
      try {
        const res = await fetch('/api/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        });
        if (res.status === 401 || res.status === 403) {
          lastRefreshAuthRejected = true;
          clearStoredAuth();
          return { accessToken: '', authRejected: true };
        }
        if (!res.ok) {
          if (attempt < retryDelaysMs.length && (res.status >= 500 || res.status === 429)) {
            await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
            continue;
          }
          lastRefreshAuthRejected = false;
          return { accessToken: '', authRejected: false };
        }
        const data = await res.json().catch(() => ({}));
        if (typeof data?.accessToken === 'string' && data.accessToken) {
          lastRefreshAuthRejected = false;
          cachedToken = data.accessToken;
          if (typeof window !== 'undefined') {
            localStorage.setItem('tharo_jwt_token', data.accessToken);
          }
          return { accessToken: data.accessToken, authRejected: false };
        }
        lastRefreshAuthRejected = false;
        return { accessToken: '', authRejected: false };
      } catch {
        if (attempt < retryDelaysMs.length) {
          await new Promise((r) => setTimeout(r, retryDelaysMs[attempt]));
          continue;
        }
        lastRefreshAuthRejected = false;
        return { accessToken: '', authRejected: false };
      }
    }
    return { accessToken: '', authRejected: false };
  })().finally(() => {
    inFlightRefreshPromise = null;
  });
  return inFlightRefreshPromise;
}

export async function tryRefreshAccessToken(): Promise<string> {
  const result = await tryRefreshAccessTokenDetailed();
  return result.accessToken;
}

function isSalonVerticalActive(): boolean {
  if (typeof window === 'undefined') return false;
  const urlVert = new URLSearchParams(window.location.search).get('vertical')?.trim().toLowerCase();
  if (urlVert) return urlVert === 'salon';
  if (window.location.hostname.toLowerCase().startsWith('salon.')) return true;
  const storedVert = localStorage.getItem('tharo_active_vertical')?.trim().toLowerCase();
  return !storedVert || storedVert === 'salon';
}

export async function getAuthToken(
  forceRefresh = false,
  options?: { allowDevDemoToken?: boolean }
): Promise<string> {
  if (!forceRefresh && cachedToken) return cachedToken;
  if (!forceRefresh && typeof window !== 'undefined') {
    const stored = localStorage.getItem('tharo_jwt_token');
    if (stored) {
      cachedToken = stored;
      return stored;
    }
  }

  // 1. Attempt single-flight HttpOnly refresh cookie rotation with transient network retry
  const refreshResult = await tryRefreshAccessTokenDetailed();
  if (refreshResult.accessToken) {
    return refreshResult.accessToken;
  }
  if (forceRefresh && !refreshResult.authRejected) {
    // Transient offline/timeout drop: keep existing cached token so we don't prematurely log out mobile users
    return cachedToken || (typeof window !== 'undefined' ? localStorage.getItem('tharo_jwt_token') || '' : '');
  }

  // 2. Non-Salon verticals in development keep tharo-demo auto-token behavior untouched; Salon requires explicit sign-in
  const allowDevDemo = options?.allowDevDemoToken ?? !isSalonVerticalActive();
  if (process.env.NODE_ENV !== 'production' && allowDevDemo) {
    try {
      const res = await fetch('/api/dev/demo-token');
      if (res.ok) {
        const data = await res.json();
        if (data.token) {
          storeAuthSession({
            accessToken: data.token,
            user: data.user || null,
            tenant: data.tenant || null,
          });
          return data.token;
        }
      }
    } catch (err) {
      console.warn('Could not auto-fetch demo token:', err);
    }
  }

  return '';
}

export function setStoredTenantId(tenantId: string) {
  cachedTenantId = tenantId;
  if (typeof window !== 'undefined') {
    localStorage.setItem('tharo_tenant_id', tenantId);
  }
}

export function getStoredTenantId(): string | null {
  if (cachedTenantId) return cachedTenantId;
  if (typeof window !== 'undefined') {
    const stored = localStorage.getItem('tharo_tenant_id');
    if (stored) {
      cachedTenantId = stored;
      return stored;
    }
  }
  return null;
}

export function classifyApiMutation(
  method: string,
  path: string
): { actionType: string; targetName?: string } | null {
  const m = method.toUpperCase();
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return null;

  const normalized = path.split('?')[0].toLowerCase();
  // Skip noisy background/chat/auth endpoints
  if (
    normalized.includes('/api/auth/') ||
    normalized.includes('/api/dev/') ||
    normalized.includes('/api/pipo/') ||
    normalized.includes('/api/widgets/') ||
    normalized.includes('/api/suggestions/')
  ) {
    return null;
  }

  if (normalized.startsWith('/api/salon/appointments')) {
    return {
      actionType: m === 'POST' ? 'salon_appointment_booked' : 'salon_appointment_updated',
    };
  }
  if (normalized.startsWith('/api/salon/invoices')) {
    return { actionType: 'salon_invoice_settled' };
  }
  if (normalized.startsWith('/api/salon/inventory/purchase-orders')) {
    return {
      actionType: normalized.includes('/receive') ? 'salon_po_received' : 'salon_po_created',
    };
  }
  if (normalized.startsWith('/api/salon/payroll')) {
    return { actionType: 'salon_payroll_updated' };
  }
  if (normalized.startsWith('/api/salon/forms')) {
    return { actionType: 'salon_form_submitted' };
  }
  if (normalized.startsWith('/api/salon/services')) {
    return { actionType: 'salon_service_saved' };
  }
  if (normalized.startsWith('/api/team/invites') && m === 'POST') {
    return { actionType: 'team_invite_sent' };
  }
  if (normalized.startsWith('/api/channels') && (normalized.includes('embedded-signup') || normalized.includes('connect') || m === 'POST')) {
    return { actionType: 'whatsapp_channel_linked' };
  }
  if (
    (normalized.startsWith('/api/dental/') || normalized.startsWith('/api/real-estate/')) &&
    (m === 'POST' || m === 'PUT' || m === 'PATCH')
  ) {
    return { actionType: 'vertical_record_saved' };
  }
  return null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function apiClient<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const methodUpper = (options.method || 'GET').toUpperCase();
  const isDedupableGet = methodUpper === 'GET' && !options.signal && !options.headers;
  const activeVerticalKey =
    typeof window !== 'undefined'
      ? localStorage.getItem('tharo_active_vertical') ||
        resolveVerticalFromHostname(window.location.hostname) ||
        ''
      : '';
  const activeBranchKey =
    typeof window !== 'undefined' ? localStorage.getItem('tharo_active_branch_id') || '' : '';
  const tenantIdForKey = getStoredTenantId() || '';
  const dedupKey = isDedupableGet
    ? `${tenantIdForKey}|${activeBranchKey}|${activeVerticalKey}|${path}`
    : '';

  if (dedupKey) {
    const existing = inFlightGetRequests.get(dedupKey);
    if (existing) {
      return existing as Promise<T>;
    }
  }

  const executeRequest = async (): Promise<T> => {
    let token = await getAuthToken();
    const tenantId = getStoredTenantId();

    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

    const buildHeaders = (authToken: string): Record<string, string> => {
      const activeVertical =
        typeof window !== 'undefined'
          ? localStorage.getItem('tharo_active_vertical') ||
            resolveVerticalFromHostname(window.location.hostname) ||
            ''
          : '';
      const activeBranchId =
        typeof window !== 'undefined'
          ? localStorage.getItem('tharo_active_branch_id') || ''
          : '';
      let personaRole = '';
      if (typeof window !== 'undefined') {
        try {
          const rawPersona = localStorage.getItem('tharo_demo_persona');
          if (rawPersona) {
            const parsed = JSON.parse(rawPersona);
            if (parsed?.id) personaRole = String(parsed.id);
          }
        } catch {}
      }
      return {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(activeVertical ? { 'x-active-vertical': activeVertical } : {}),
        ...(activeBranchId ? { 'x-branch-id': activeBranchId } : {}),
        ...(personaRole ? { 'x-persona-role': personaRole } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
        ...((options.headers as Record<string, string>) || {}),
      };
    };

    let res = await fetch(path, {
      ...options,
      credentials: options.credentials || 'include',
      headers: buildHeaders(token),
    });

    // Auto-refresh on 401 (expired token), or metadata mismatch in local dev
    const shouldAttemptRefresh =
      res.status === 401 ||
      (process.env.NODE_ENV !== 'production' &&
        ((res.status === 403 && path.includes('/metadata')) ||
          (res.status === 404 && path.includes('/metadata'))));

    if (shouldAttemptRefresh) {
      token = await getAuthToken(true);
      if (token && !lastRefreshAuthRejected) {
        res = await fetch(path, {
          ...options,
          credentials: options.credentials || 'include',
          headers: buildHeaders(token),
        });
      } else if (res.status === 401 && lastRefreshAuthRejected) {
        redirectToLoginIfProtected();
      }
    }

    const contentType = res.headers.get('content-type') || '';
    let data: unknown;
    if (contentType.includes('text/csv') || contentType.includes('text/plain')) {
      data = await res.text().catch(() => '');
    } else {
      data = await res.json().catch(() => ({}));
    }

    if (!res.ok) {
      if (res.status === 401 && lastRefreshAuthRejected) {
        redirectToLoginIfProtected();
      }
      const dataObj = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
      const isProxyOrServerDown = res.status === 500 && (!dataObj || !dataObj.error);
      const fallbackMsg = isProxyOrServerDown
        ? 'Backend service is starting up or temporarily unreachable (HTTP 500). Please retry in a moment.'
        : `HTTP error ${res.status}`;
      const rawError = dataObj ? (dataObj.error ?? dataObj.message) : data;
      let errorMsg = fallbackMsg;
      if (typeof rawError === 'string' && rawError.trim()) {
        errorMsg = rawError;
      } else if (rawError && typeof rawError === 'object') {
        const flattened = Object.entries(rawError as Record<string, unknown>)
          .flatMap(([field, msgs]) => {
            if (Array.isArray(msgs)) {
              return msgs.filter((m): m is string => typeof m === 'string' && m.trim().length > 0).map((m) => `${field}: ${m}`);
            }
            if (typeof msgs === 'string' && msgs.trim()) return [`${field}: ${msgs}`];
            return [];
          })
          .join('; ');
        errorMsg = flattened || fallbackMsg;
      }
      const err = new Error(errorMsg) as Error & {
        code?: string;
        status?: number;
        data?: unknown;
      };
      err.status = res.status;
      err.data = data;
      if (typeof data === 'object' && data !== null && typeof (data as { code?: unknown }).code === 'string') {
        err.code = (data as { code: string }).code;
      }

      // Dispatch sanitized mutation failure signal for smart page-friction guidance
      const methodName = (options.method || 'GET').toUpperCase();
      if (
        typeof window !== 'undefined' &&
        methodName !== 'GET' &&
        methodName !== 'HEAD' &&
        res.status >= 400 &&
        res.status < 500 &&
        res.status !== 401
      ) {
        try {
          window.dispatchEvent(
            new CustomEvent('tharo:mutation_error', {
              detail: {
                path: path.split('?')[0],
                status: res.status,
                message: errorMsg.slice(0, 180),
                timestamp: Date.now(),
              },
            })
          );
        } catch {
          // Non-blocking
        }
      }

      const errorCode =
        typeof data === 'object' && data !== null && 'code' in data
          ? String((data as { code?: unknown }).code || '')
          : '';
      if (
        typeof window !== 'undefined' &&
        res.status === 403 &&
        (errorCode === 'PLAN_UPGRADE_REQUIRED' ||
          errorCode === 'BRANCH_LIMIT_REACHED' ||
          errorCode === 'STAFF_ROSTER_LIMIT_REACHED') &&
        (options.method || 'GET').toUpperCase() !== 'GET'
      ) {
        try {
          window.dispatchEvent(
            new CustomEvent('tharo:plan-upgrade-required', {
              detail: {
                code: errorCode,
                message: errorMsg,
              },
            })
          );
        } catch {
          // Non-blocking
        }
      }

      throw err;
    }

    // Classify non-CRM / vertical mutations automatically without touching vertical UI files
    if (typeof window !== 'undefined') {
      try {
        const classified = classifyApiMutation(options.method || 'GET', path);
        if (classified) {
          window.dispatchEvent(
            new CustomEvent('tharo:action_completed', {
              detail: {
                type: classified.actionType,
                timestamp: Date.now(),
                source: 'api_client',
                detail: classified.targetName ? { targetName: classified.targetName } : undefined,
              },
            })
          );
        }
      } catch {
        // Non-blocking
      }
    }

    if (
      (!options.method || options.method.toUpperCase() === 'GET') &&
      (path === '/api/auth/workspaces' || path.startsWith('/api/auth/workspaces?')) &&
      typeof data === 'object' &&
      data !== null &&
      'user' in data
    ) {
      const wsUser = (data as { user?: { role?: unknown } }).user;
      setVerifiedUserRole(wsUser?.role || 'VIEWER', true);
    }

    return data as T;
  };

  if (!dedupKey) {
    return executeRequest();
  }

  const pending = executeRequest().finally(() => {
    inFlightGetRequests.delete(dedupKey);
  });
  inFlightGetRequests.set(dedupKey, pending);
  return pending;
}
