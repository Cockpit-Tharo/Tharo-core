let cachedToken: string | null = null;
let cachedTenantId: string | null = null;

export async function getAuthToken(): Promise<string> {
  if (cachedToken) return cachedToken;
  if (typeof window !== 'undefined') {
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
  const token = await getAuthToken();
  const tenantId = getStoredTenantId();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || `HTTP error ${res.status}`);
  }

  return data as T;
}
