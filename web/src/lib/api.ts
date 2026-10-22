let cachedToken: string | null = null;
let cachedTenantId: string | null = null;

export async function getAuthToken(forceRefresh = false): Promise<string> {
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

  const buildHeaders = (authToken: string): Record<string, string> => ({
    'Content-Type': 'application/json',
    ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
    ...((options.headers as Record<string, string>) || {}),
  });

  let res = await fetch(path, { ...options, headers: buildHeaders(token) });
  let data = await res.json().catch(() => ({}));

  // Auto-refresh on expired/stale token or missing tenant and retry once
  if (
    res.status === 401 ||
    res.status === 403 ||
    (res.status === 404 && data.error === 'Tenant not found')
  ) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('tharo_jwt_token');
      localStorage.removeItem('tharo_tenant_id');
    }
    cachedToken = null;
    cachedTenantId = null;
    token = await getAuthToken(true);
    res = await fetch(path, { ...options, headers: buildHeaders(token) });
    data = await res.json().catch(() => ({}));
  }

  if (!res.ok) {
    throw new Error(data.error || `HTTP error ${res.status}`);
  }

  return data as T;
}
