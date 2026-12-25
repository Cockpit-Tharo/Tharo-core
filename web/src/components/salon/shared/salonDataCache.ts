'use client';

import { apiClient } from '@/lib/api';

interface SalonCacheEntry<T = unknown> {
  data: T;
  updatedAt: number;
}

const MEMORY_CACHE = new Map<string, SalonCacheEntry<unknown>>();
const PREFETCH_COOLDOWN_MS = 60_000;
const LAST_PREFETCH_BY_SCOPE = new Map<string, number>();
const LOCAL_STORAGE_PREFIX = 'tharo_salon_swr_v1:';
const MAX_LOCAL_ENTRY_CHARS = 180_000;

let authClearListenerAttached = false;

function ensureAuthClearListener(): void {
  if (authClearListenerAttached || typeof window === 'undefined') return;
  authClearListenerAttached = true;
  window.addEventListener('tharo:auth_changed', (ev: Event) => {
    const detail = (ev as CustomEvent<{ user?: unknown | null }>).detail;
    if (detail && detail.user === null) {
      clearAllSalonCache();
    }
  });
}

function getActiveBranchKey(branchIdOverride?: string | null): string {
  if (branchIdOverride && branchIdOverride.trim()) return branchIdOverride.trim();
  if (typeof window !== 'undefined') {
    const stored = window.localStorage.getItem('tharo_active_branch_id');
    if (stored && stored.trim()) return stored.trim();
  }
  return 'main';
}

export function buildSalonCacheKey(
  tenantId: string | undefined | null,
  endpoint: string,
  branchIdOverride?: string | null
): string {
  const safeTenant = (tenantId || 'default').trim() || 'default';
  const safeBranch = getActiveBranchKey(branchIdOverride);
  return `${safeTenant}:${safeBranch}:${endpoint}`;
}

export function getSalonCached<T>(key: string, maxAgeMs?: number): T | null {
  ensureAuthClearListener();
  const mem = MEMORY_CACHE.get(key);
  if (mem) {
    if (maxAgeMs !== undefined && Date.now() - mem.updatedAt > maxAgeMs) {
      return null;
    }
    return mem.data as T;
  }

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SalonCacheEntry<T>;
    if (!parsed || typeof parsed.updatedAt !== 'number') return null;
    if (maxAgeMs !== undefined && Date.now() - parsed.updatedAt > maxAgeMs) {
      return null;
    }
    MEMORY_CACHE.set(key, parsed);
    return parsed.data;
  } catch {
    return null;
  }
}

export function setSalonCached<T>(key: string, data: T, persistLocal = true): void {
  ensureAuthClearListener();
  const entry: SalonCacheEntry<T> = {
    data,
    updatedAt: Date.now(),
  };
  MEMORY_CACHE.set(key, entry);

  if (!persistLocal || typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(entry);
    if (serialized.length <= MAX_LOCAL_ENTRY_CHARS) {
      window.localStorage.setItem(`${LOCAL_STORAGE_PREFIX}${key}`, serialized);
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function invalidateSalonCache(matchSubstring?: string): void {
  for (const key of Array.from(MEMORY_CACHE.keys())) {
    if (!matchSubstring || key.includes(matchSubstring)) {
      MEMORY_CACHE.delete(key);
    }
  }
  if (typeof window === 'undefined') return;
  try {
    for (const lsKey of Object.keys(window.localStorage)) {
      if (!lsKey.startsWith(LOCAL_STORAGE_PREFIX)) continue;
      const cacheKey = lsKey.slice(LOCAL_STORAGE_PREFIX.length);
      if (!matchSubstring || cacheKey.includes(matchSubstring)) {
        window.localStorage.removeItem(lsKey);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

export function clearAllSalonCache(): void {
  MEMORY_CACHE.clear();
  LAST_PREFETCH_BY_SCOPE.clear();
  if (typeof window === 'undefined') return;
  try {
    for (const lsKey of Object.keys(window.localStorage)) {
      if (lsKey.startsWith(LOCAL_STORAGE_PREFIX)) {
        window.localStorage.removeItem(lsKey);
      }
    }
  } catch {
    // Ignore storage access errors
  }
}

function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function prefetchSalonCoreData(params: {
  tenantId?: string | null;
  branchId?: string | null;
  todayIso?: string;
}): void {
  ensureAuthClearListener();
  const safeTenant = (params.tenantId || '').trim();
  if (!safeTenant || typeof window === 'undefined') return;

  const safeBranch = getActiveBranchKey(params.branchId);
  const scopeKey = `${safeTenant}:${safeBranch}`;
  const lastRun = LAST_PREFETCH_BY_SCOPE.get(scopeKey) || 0;
  if (Date.now() - lastRun < PREFETCH_COOLDOWN_MS) return;
  LAST_PREFETCH_BY_SCOPE.set(scopeKey, Date.now());

  const dateKey = params.todayIso || getTodayIsoLocal();

  const runPrefetch = () => {
    const tasks: Array<Promise<void>> = [
      apiClient<{ services?: unknown[] }>('/api/salon/services')
        .then((res) => {
          if (Array.isArray(res?.services)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/services', safeBranch), res.services);
          }
        })
        .catch(() => {}),
      apiClient<{ clients?: unknown[] }>('/api/salon/clients')
        .then((res) => {
          if (Array.isArray(res?.clients)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/clients', safeBranch), res.clients);
          }
        })
        .catch(() => {}),
      apiClient<{ staff?: unknown[] }>('/api/salon/staff')
        .then((res) => {
          if (Array.isArray(res?.staff)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/staff', safeBranch), res.staff);
          }
        })
        .catch(() => {}),
      apiClient<{ products?: unknown[] }>('/api/salon/products')
        .then((res) => {
          if (Array.isArray(res?.products)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/products', safeBranch), res.products);
          }
        })
        .catch(() => {}),
      apiClient<{ waitlist?: unknown[] }>('/api/salon/waitlist')
        .then((res) => {
          if (Array.isArray(res?.waitlist)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/waitlist', safeBranch), res.waitlist);
          }
        })
        .catch(() => {}),
      apiClient<{ invoices?: unknown[] }>('/api/salon/invoices')
        .then((res) => {
          if (Array.isArray(res?.invoices)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/invoices', safeBranch), res.invoices);
          }
        })
        .catch(() => {}),
      apiClient<{ success?: boolean; summary?: unknown }>('/api/salon/loyalty/summary')
        .then((res) => {
          if (res?.summary) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/loyalty/summary', safeBranch), res.summary);
          }
        })
        .catch(() => {}),
      apiClient<{ members?: unknown[] }>('/api/salon/loyalty/members')
        .then((res) => {
          if (Array.isArray(res?.members)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/loyalty/members', safeBranch), res.members);
          }
        })
        .catch(() => {}),
      apiClient<{ templates?: unknown[] }>('/api/salon/forms/templates')
        .then((res) => {
          if (Array.isArray(res?.templates)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/forms/templates', safeBranch), res.templates);
          }
        })
        .catch(() => {}),
      apiClient<{ submissions?: unknown[] }>('/api/salon/forms/submissions')
        .then((res) => {
          if (Array.isArray(res?.submissions)) {
            setSalonCached(buildSalonCacheKey(safeTenant, '/api/salon/forms/submissions', safeBranch), res.submissions);
          }
        })
        .catch(() => {}),
      apiClient<{ appointments?: unknown[] }>(`/api/salon/appointments?date=${encodeURIComponent(dateKey)}`)
        .then((res) => {
          if (Array.isArray(res?.appointments)) {
            setSalonCached(
              buildSalonCacheKey(safeTenant, `/api/salon/appointments?date=${dateKey}`, safeBranch),
              res.appointments
            );
          }
        })
        .catch(() => {}),
    ];
    void Promise.allSettled(tasks);
  };

  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(runPrefetch, { timeout: 600 });
  } else {
    window.setTimeout(runPrefetch, 150);
  }
}
