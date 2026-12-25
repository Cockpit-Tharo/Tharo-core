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

interface CachedSessionAuthStatus {
  userId?: string;
  revoked: boolean;
  expiresAt: number;
}

const AUTH_STATUS_TTL_MS = 45_000;
const MAX_CACHE_SIZE = 2000;
const MAX_SESSION_CACHE_SIZE = 4000;

const userStatusCache = new Map<string, CachedUserStatus>();
const tenantAuthMetaCache = new Map<string, CachedTenantAuthMeta>();
const sessionStatusCache = new Map<string, CachedSessionAuthStatus>();

function trimIfOversized<K, V>(map: Map<K, V>, maxSize = MAX_CACHE_SIZE) {
  if (map.size >= maxSize) {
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

export function getCachedSessionAuthStatus(sid: string): CachedSessionAuthStatus | null {
  const entry = sessionStatusCache.get(sid);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sessionStatusCache.delete(sid);
    return null;
  }
  return entry;
}

export function setCachedSessionAuthStatus(sid: string, revoked: boolean, userId?: string): void {
  trimIfOversized(sessionStatusCache, MAX_SESSION_CACHE_SIZE);
  sessionStatusCache.set(sid, {
    userId,
    revoked,
    expiresAt: Date.now() + AUTH_STATUS_TTL_MS,
  });
}

export function invalidateAuthStatusCache(target: {
  userId?: string | null;
  tenantId?: string | null;
  sid?: string | null;
}): void {
  if (target.sid) {
    sessionStatusCache.delete(String(target.sid));
  }
  if (target.userId) {
    const uid = String(target.userId);
    userStatusCache.delete(uid);
    for (const [sidKey, entry] of sessionStatusCache.entries()) {
      if (entry.userId === uid) {
        sessionStatusCache.delete(sidKey);
      }
    }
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

export function clearSessionAuthStatusCache(): void {
  sessionStatusCache.clear();
}
