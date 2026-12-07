let cachedToken: string | null = null;
let cachedTenantId: string | null = null;

export async function getAuthToken(forceRefresh = false): Promise<string> {
  if (forceRefresh) {
    cachedToken = null;
    cachedTenantId = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('tharo_jwt_token');
      localStorage.removeItem('tharo_tenant_id');
      localStorage.removeItem('tharo_user_role');
      localStorage.removeItem('tharo_user_id');
      localStorage.removeItem('tharo_user_email');
      localStorage.removeItem('tharo_user_name');
    }
  }

  if (!forceRefresh && cachedToken) return cachedToken;
  if (!forceRefresh && typeof window !== 'undefined') {
    const stored = localStorage.getItem('tharo_jwt_token');
    if (stored) {
      cachedToken = stored;
      return stored;
    }
  }

  try {
    const res = await fetch('/api/dev/demo-token');
    const data = await res.json();
    if (data.token) {
      cachedToken = data.token;
      if (typeof window !== 'undefined') {
        localStorage.setItem('tharo_jwt_token', data.token);
      }
      if (data.tenant?.id) {
        cachedTenantId = data.tenant.id;
        if (typeof window !== 'undefined') {
          localStorage.setItem('tharo_tenant_id', data.tenant.id);
        }
      }
      if (typeof window !== 'undefined') {
        if (data.user?.role) localStorage.setItem('tharo_user_role', data.user.role);
        if (data.user?.id || data.user?._id) localStorage.setItem('tharo_user_id', String(data.user.id || data.user._id));
        if (data.user?.email) localStorage.setItem('tharo_user_email', String(data.user.email));
        if (data.user?.name) localStorage.setItem('tharo_user_name', String(data.user.name));
        window.dispatchEvent(new CustomEvent('tharo:auth_changed', { detail: { user: data.user || null } }));
      }
      return data.token;
    }
  } catch (err) {
    console.warn('Could not auto-fetch demo token:', err);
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

export async function apiClient<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  let token = await getAuthToken();
  const tenantId = getStoredTenantId();

  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;

  const buildHeaders = (authToken: string): Record<string, string> => {
    const activeVertical =
      typeof window !== 'undefined'
        ? localStorage.getItem('tharo_active_vertical') || 'dental'
        : 'dental';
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
      'x-active-vertical': activeVertical,
      ...(activeBranchId ? { 'x-branch-id': activeBranchId } : {}),
      ...(personaRole ? { 'x-persona-role': personaRole } : {}),
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
      ...((options.headers as Record<string, string>) || {}),
    };
  };

  let res = await fetch(path, { ...options, headers: buildHeaders(token) });

  // Auto-refresh on 401 (expired token), 403 on metadata (tenant boundary mismatch on dev server reboot), or bootstrap 404
  if (
    res.status === 401 ||
    (res.status === 403 && path.includes('/metadata')) ||
    (res.status === 404 && path.includes('/metadata'))
  ) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('tharo_jwt_token');
      localStorage.removeItem('tharo_tenant_id');
      localStorage.removeItem('tharo_user_role');
      localStorage.removeItem('tharo_user_id');
      localStorage.removeItem('tharo_user_email');
      localStorage.removeItem('tharo_user_name');
    }
    cachedToken = null;
    cachedTenantId = null;
    token = await getAuthToken(true);
    res = await fetch(path, { ...options, headers: buildHeaders(token) });
  }

  const contentType = res.headers.get('content-type') || '';
  let data: any;
  if (contentType.includes('text/csv') || contentType.includes('text/plain')) {
    data = await res.text().catch(() => '');
  } else {
    data = await res.json().catch(() => ({}));
  }

  if (!res.ok) {
    const isProxyOrServerDown = res.status === 500 && (!data || !data.error);
    const fallbackMsg = isProxyOrServerDown
      ? 'Backend service is starting up or temporarily unreachable (HTTP 500). Please retry in a moment.'
      : `HTTP error ${res.status}`;
    const rawError = typeof data === 'object' && data !== null ? (data.error ?? data.message) : data;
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
    throw err;
  }

  return data as T;
}
