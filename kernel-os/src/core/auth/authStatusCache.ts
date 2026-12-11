interface CachedUserStatus {
  exists: boolean;
  isActive: boolean;
  expiresAt: number;
}

interface CachedTenantAuthMeta {
  exists: boolean;
  active: boolean;
  securityPolicy?: {
    enforceIpAllowlist?: boolean;
    allowedCidrs?: string[];
  };
  expiresAt: number;
}

const AUTH_STATUS_TTL_MS = 45_000;
const MAX_CACHE_SIZE = 2000;

const userStatusCache = new Map<string, CachedUserStatus>();
const tenantAuthMetaCache = new Map<string, CachedTenantAuthMeta>();

function trimIfOversized<K, V>(map: Map<K, V>) {
  if (map.size >= MAX_CACHE_SIZE) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) {
      map.delete(firstKey);
    }
  }
}

export function getCachedUserAuthStatus(userId: string): CachedUserStatus | null {
  const entry = userStatusCache.get(userId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    userStatusCache.delete(userId);
    return null;
  }
  return entry;
}

export function setCachedUserAuthStatus(userId: string, exists: boolean, isActive: boolean): void {
  trimIfOversized(userStatusCache);
  userStatusCache.set(userId, {
    exists,
    isActive,
    expiresAt: Date.now() + AUTH_STATUS_TTL_MS,
  });
}

export function getCachedTenantAuthMeta(tenantId: string): CachedTenantAuthMeta | null {
  const entry = tenantAuthMetaCache.get(tenantId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    tenantAuthMetaCache.delete(tenantId);
    return null;
  }
  return entry;
}

export function setCachedTenantAuthMeta(
  tenantId: string,
  exists: boolean,
  active: boolean,
  securityPolicy?: { enforceIpAllowlist?: boolean; allowedCidrs?: string[] }
): void {
  trimIfOversized(tenantAuthMetaCache);
  tenantAuthMetaCache.set(tenantId, {
    exists,
    active,
    securityPolicy,
    expiresAt: Date.now() + AUTH_STATUS_TTL_MS,
  });
}

export function invalidateAuthStatusCache(target: { userId?: string | null; tenantId?: string | null }): void {
  if (target.userId) {
    userStatusCache.delete(String(target.userId));
  }
  if (target.tenantId) {
    tenantAuthMetaCache.delete(String(target.tenantId));
  }
}

export function clearUserAuthStatusCache(): void {
  userStatusCache.clear();
}

export function clearTenantAuthStatusCache(): void {
  tenantAuthMetaCache.clear();
}
