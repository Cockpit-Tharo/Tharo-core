const TELEMETRY_CACHE_TTL_MS = 8000;
const TELEMETRY_CACHE_MAX_ENTRIES = 500;

interface CacheEntry {
  expiresAt: number;
  payload: any;
}

const telemetryCache = new Map<string, CacheEntry>();

export function getCachedSuggestionsTelemetry(cacheKey: string, nowMs = Date.now()): any | null {
  const entry = telemetryCache.get(cacheKey);
  if (!entry) return null;
  if (entry.expiresAt <= nowMs) {
    telemetryCache.delete(cacheKey);
    return null;
  }
  return entry.payload;
}

export function setCachedSuggestionsTelemetry(cacheKey: string, payload: any, nowMs = Date.now()): void {
  if (telemetryCache.size >= TELEMETRY_CACHE_MAX_ENTRIES) {
    const oldestKey = telemetryCache.keys().next().value;
    if (oldestKey) telemetryCache.delete(oldestKey);
  }
  telemetryCache.set(cacheKey, { expiresAt: nowMs + TELEMETRY_CACHE_TTL_MS, payload });
}

export function invalidateSuggestionsTelemetryCache(tenantId?: string): void {
  if (!tenantId) {
    telemetryCache.clear();
    return;
  }
  const prefix = `${tenantId}:`;
  for (const key of telemetryCache.keys()) {
    if (key.startsWith(prefix)) {
      telemetryCache.delete(key);
    }
  }
}
