import Tenant, { IWhatsAppChannel, invalidateTenantCache } from '../tenant/Tenant';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { systemLogService } from '../logging';
import { acquireLock, getRedisClient, releaseLock } from './redisClient';

export interface ICircuitBreakerCheckResult {
  canProceed: boolean;
  reason?: string;
  isHalfOpenProbe?: boolean;
}

export interface ITierUsageResult {
  tierLimit: number;
  currentUsage: number;
  isNearCapacity: boolean;
  isCapacityExceeded: boolean;
}

export const TIER_LIMITS: Record<string, number> = {
  TIER_250: 250,
  TIER_1K: 1000,
  TIER_2K: 2000,
  TIER_10K: 10000,
  TIER_100K: 100000,
  UNLIMITED: Infinity,
  TIER_UNLIMITED: Infinity
};

export function resolveTierLimit(tier?: string): number {
  const normalized = String(tier || 'TIER_1K').trim().toUpperCase();
  return TIER_LIMITS[normalized] ?? 1000;
}

const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes cooldown before allowing half-open probe
const HALF_OPEN_PROBE_TTL_SECONDS = 15;

export async function acquireCircuitBreakerProbe(
  tenantId: string,
  phoneNumberId: string
): Promise<string | null> {
  return acquireLock(`cb:probe:${tenantId}:${phoneNumberId}`, HALF_OPEN_PROBE_TTL_SECONDS);
}

export async function releaseCircuitBreakerProbe(
  tenantId: string,
  phoneNumberId: string,
  token: string
): Promise<boolean> {
  return releaseLock(`cb:probe:${tenantId}:${phoneNumberId}`, token);
}

/**
 * Checks channel circuit breaker status.
 * Implements Martin Fowler Circuit Breaker: CLOSED -> OPEN -> HALF-OPEN
 */
export function checkChannelCircuitBreaker(channel: IWhatsAppChannel): ICircuitBreakerCheckResult {
  if (channel.status === 'offboarded_reconnecting' || channel.status === 'OFFBOARDED_RECONNECTING') {
    return {
      canProceed: false,
      reason: channel.circuitBreakerReason || 'WhatsApp Business number was offboarded and is awaiting reconnection.',
    };
  }
  if (!channel.circuitBreakerOpen) {
    return { canProceed: true };
  }

  // If tripped, check if cooldown window has expired for a half-open probe test
  const trippedAt = channel.circuitBreakerTrippedAt ? new Date(channel.circuitBreakerTrippedAt).getTime() : 0;
  const timeSinceTrip = Date.now() - trippedAt;

  if (timeSinceTrip > COOLDOWN_MS) {
    console.log(`[Circuit Breaker] Half-open probe permitted for channel ${channel.displayPhoneNumber}`);
    return { canProceed: true, isHalfOpenProbe: true };
  }

  return {
    canProceed: false,
    reason: channel.circuitBreakerReason || 'Channel circuit breaker is OPEN due to Meta account restriction or payment block.'
  };
}

/**
 * Trips circuit breaker on critical Meta failure (131031 WABA maintenance/restricted, 131042 payment failure).
 */
export async function tripCircuitBreaker(
  tenantId: string,
  phoneNumberId: string,
  reason: string,
  status: 'PAYMENT_ISSUE' | 'RESTRICTED' | 'RATE_LIMITED' | 'OFFBOARDED_RECONNECTING' | 'offboarded_reconnecting' = 'PAYMENT_ISSUE'
): Promise<void> {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) return;

  const channel = tenant.channels.find(c => c.phoneNumberId === phoneNumberId);
  if (!channel) return;

  channel.circuitBreakerOpen = true;
  channel.circuitBreakerTrippedAt = new Date();
  channel.circuitBreakerReason = reason;
  channel.status = status;

  await tenant.save();
  await invalidateTenantCache(tenant).catch(() => {});

  systemLogService.logError(
    'RESILIENCE',
    'CIRCUIT_BREAKER_TRIPPED',
    `WhatsApp channel ${channel.displayPhoneNumber} tripped: ${reason}`,
    new Error(reason),
    {
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      details: {
        phoneNumberId,
        displayPhoneNumber: channel.displayPhoneNumber,
        status,
        reason
      },
      target: {
        type: 'channel',
        id: phoneNumberId,
        name: channel.displayPhoneNumber
      }
    }
  );

  console.warn(`[Circuit Breaker TRIPPED] Channel ${channel.displayPhoneNumber} tripped: ${reason}`);

  await broadcastRealtimeEvent(tenantId, 'channel:circuit_breaker_tripped', {
    channelId: channel.channelId,
    phoneNumberId: channel.phoneNumberId,
    displayPhoneNumber: channel.displayPhoneNumber,
    status,
    reason,
    trippedAt: channel.circuitBreakerTrippedAt
  });
}

/**
 * Resets circuit breaker to healthy CLOSED state after successful probe or manual unblock.
 */
export async function resetCircuitBreaker(tenantId: string, phoneNumberId: string): Promise<void> {
  const tenant = await Tenant.findById(tenantId);
  if (!tenant) return;

  const channel = tenant.channels.find(c => c.phoneNumberId === phoneNumberId);
  if (!channel || !channel.circuitBreakerOpen) return;

  channel.circuitBreakerOpen = false;
  channel.circuitBreakerReason = undefined;
  channel.offboardedAt = undefined;
  channel.status = 'CONNECTED';

  await tenant.save();
  await invalidateTenantCache(tenant).catch(() => {});

  systemLogService.logInfo(
    'RESILIENCE',
    'CIRCUIT_BREAKER_RESET',
    `WhatsApp channel ${channel.displayPhoneNumber} circuit breaker reset to healthy CONNECTED state.`,
    {
      tenantId: tenant._id,
      tenantSlug: tenant.slug,
      details: {
        phoneNumberId,
        displayPhoneNumber: channel.displayPhoneNumber
      },
      target: {
        type: 'channel',
        id: phoneNumberId,
        name: channel.displayPhoneNumber
      }
    }
  );

  console.log(`[Circuit Breaker RESET] Channel ${channel.displayPhoneNumber} restored to healthy CLOSED state.`);

  await broadcastRealtimeEvent(tenantId, 'channel:circuit_breaker_reset', {
    channelId: channel.channelId,
    phoneNumberId: channel.phoneNumberId,
    displayPhoneNumber: channel.displayPhoneNumber
  });
}

const RETRYABLE_META_ERROR_CODES = new Set([4, 17, 130429, 131048, 131056, 80007]);
const RETRYABLE_NETWORK_CODES = new Set(['ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'ECONNABORTED', 'EPIPE']);

export function isRetryableMetaError(err: any): boolean {
  const statusCode = Number(err?.response?.status);
  const errorCode = Number(err?.response?.data?.error?.code);
  const netCode = String(err?.code || '').toUpperCase();

  if (statusCode === 429 || (statusCode >= 500 && statusCode <= 599)) return true;
  if (RETRYABLE_META_ERROR_CODES.has(errorCode)) return true;
  if (RETRYABLE_NETWORK_CODES.has(netCode)) return true;
  return false;
}

export function computeMetaBackoffDelayMs(err: any, attempt: number, baseDelayMs = 1200): number {
  const retryAfterRaw = err?.response?.headers?.['retry-after'] ?? err?.response?.headers?.['Retry-After'];
  if (retryAfterRaw !== undefined && retryAfterRaw !== null) {
    const parsedSec = Number(retryAfterRaw);
    if (Number.isFinite(parsedSec) && parsedSec > 0) {
      return Math.min(15000, Math.max(250, Math.ceil(parsedSec * 1000)));
    }
  }
  const ceiling = Math.min(30000, baseDelayMs * Math.pow(2, Math.max(0, attempt - 1)));
  return Math.max(100, Math.floor(Math.random() * ceiling));
}

/**
 * Full-Jitter Exponential Backoff Executor for Meta transient throttling, 5xx & network errors.
 */
export async function executeWithMetaBackoff<T>(
  action: () => Promise<T>,
  maxRetries = 2,
  baseDelayMs = 1200
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await action();
    } catch (err: any) {
      attempt++;
      const statusCode = err?.response?.status;
      const errorCode = err?.response?.data?.error?.code;

      if (!isRetryableMetaError(err) || attempt > maxRetries) {
        throw err;
      }

      const delay = computeMetaBackoffDelayMs(err, attempt, baseDelayMs);
      console.warn(
        `[Rate Limit Guard] Meta Cloud API transient failure (code ${errorCode || err?.code || statusCode}). Retrying attempt ${attempt}/${maxRetries} in ${delay}ms...`
      );
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

interface IFallbackBucket {
  resetAt: number;
  expiresAt: number;
  seedOffset: number;
  phones: Set<string>;
}

const MAX_FALLBACK_BUCKETS = 500;
const MONGO_FLUSH_INTERVAL_MS = 5 * 60 * 1000;
const uniqueRecipientFallbackMap = new Map<string, IFallbackBucket>();
const lastMongoFlushAtMap = new Map<string, number>();
const warningDedupFallbackMap = new Map<string, number>();

const HLL_TRACK_LUA = `
redis.call('PFADD', KEYS[1], ARGV[1])
local ttl = redis.call('TTL', KEYS[1])
if ttl == -1 then
  redis.call('EXPIREAT', KEYS[1], tonumber(ARGV[2]))
end
return redis.call('PFCOUNT', KEYS[1])
`;

function evictFallbackBucketsIfNeeded(nowMs: number): void {
  for (const [k, b] of uniqueRecipientFallbackMap.entries()) {
    if (b.expiresAt <= nowMs) {
      uniqueRecipientFallbackMap.delete(k);
    }
  }
  while (uniqueRecipientFallbackMap.size >= MAX_FALLBACK_BUCKETS) {
    const oldestKey = uniqueRecipientFallbackMap.keys().next().value;
    if (!oldestKey) break;
    uniqueRecipientFallbackMap.delete(oldestKey);
  }
}

async function shouldEmitTierWarning(dedupKey: string): Promise<boolean> {
  try {
    const redis = getRedisClient();
    if (redis && redis.status === 'ready') {
      const ok = await redis.set(dedupKey, '1', 'EX', 86400, 'NX');
      return ok === 'OK';
    }
  } catch {
    // Fallback to in-memory dedup
  }
  const now = Date.now();
  if (warningDedupFallbackMap.size > 500) {
    for (const [k, exp] of warningDedupFallbackMap.entries()) {
      if (exp <= now) warningDedupFallbackMap.delete(k);
    }
  }
  const existingExp = warningDedupFallbackMap.get(dedupKey);
  if (existingExp && existingExp > now) return false;
  warningDedupFallbackMap.set(dedupKey, now + 86400 * 1000);
  return true;
}

export function getTierFallbackBucketCountForTest(): number {
  return uniqueRecipientFallbackMap.size;
}

export function resetTierTrackerForTest(): void {
  uniqueRecipientFallbackMap.clear();
  lastMongoFlushAtMap.clear();
  warningDedupFallbackMap.clear();
}

/**
 * Tracks 24-hour rolling messaging tier capacity using Redis HyperLogLog (constant ~12KB/key)
 * or bounded LRU fallback map, flushing counts periodically via atomic positional Tenant.updateOne.
 */
export async function trackTierCapacity(
  tenantId: string,
  phoneNumberId: string,
  recipientPhone?: string
): Promise<ITierUsageResult> {
  const tenant = await Tenant.findById(tenantId);
  const channel = tenant?.channels?.find(c => c.phoneNumberId === phoneNumberId);

  const tier = channel?.messagingLimitTier || 'TIER_1K';
  const tierLimit = resolveTierLimit(tier);

  if (!tenant || !channel) {
    return { tierLimit, currentUsage: 0, isNearCapacity: false, isCapacityExceeded: false };
  }

  const now = new Date();
  const nowMs = now.getTime();
  const resetTime = channel.dailyUniqueContactsResetAt ? new Date(channel.dailyUniqueContactsResetAt).getTime() : 0;
  const is24hExpired = nowMs - resetTime > 24 * 60 * 60 * 1000;
  const normalizedPhone = recipientPhone ? String(recipientPhone).replace(/[^0-9]/g, '') : '';

  const utcMidnightMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  const expireAtSec = Math.floor(utcMidnightMs / 1000);
  const windowDate = is24hExpired
    ? now.toISOString().slice(0, 10)
    : new Date(resetTime || nowMs).toISOString().slice(0, 10);

  let nextCount: number | null = null;
  if (normalizedPhone) {
    const hllKey = `tier_hll:${tenantId}:${phoneNumberId}:${windowDate}`;
    try {
      const redis = getRedisClient();
      if (redis && redis.status === 'ready') {
        const count = (await redis.eval(HLL_TRACK_LUA, 1, hllKey, normalizedPhone, expireAtSec)) as number;
        if (typeof count === 'number' && Number.isFinite(count)) {
          nextCount = count;
        }
      }
    } catch {
      // Fallback to bounded in-memory set
    }

    if (nextCount === null) {
      let bucket = uniqueRecipientFallbackMap.get(hllKey);
      if (!bucket || is24hExpired || bucket.expiresAt <= nowMs) {
        evictFallbackBucketsIfNeeded(nowMs);
        bucket = {
          resetAt: nowMs,
          expiresAt: utcMidnightMs,
          seedOffset: is24hExpired ? 0 : (channel.dailyUniqueContacts24h || 0),
          phones: new Set(),
        };
        uniqueRecipientFallbackMap.set(hllKey, bucket);
      } else {
        // Touch entry for LRU order
        uniqueRecipientFallbackMap.delete(hllKey);
        uniqueRecipientFallbackMap.set(hllKey, bucket);
      }
      if (bucket.phones.size < 20000) {
        bucket.phones.add(normalizedPhone);
      }
      nextCount = bucket.seedOffset + bucket.phones.size;
    }
  }

  let currentUsage: number;
  if (nextCount !== null) {
    currentUsage = nextCount;
  } else if (is24hExpired) {
    currentUsage = 1;
  } else {
    currentUsage = (channel.dailyUniqueContacts24h || 0) + 1;
  }

  const flushKey = `${tenantId}:${phoneNumberId}`;
  const lastFlush = lastMongoFlushAtMap.get(flushKey) || 0;
  if (is24hExpired || nowMs - lastFlush >= MONGO_FLUSH_INTERVAL_MS || !normalizedPhone) {
    lastMongoFlushAtMap.set(flushKey, nowMs);
    if (lastMongoFlushAtMap.size > 1000) {
      const firstKey = lastMongoFlushAtMap.keys().next().value;
      if (firstKey) lastMongoFlushAtMap.delete(firstKey);
    }
    const updateFields: Record<string, any> = {
      'channels.$.dailyUniqueContacts24h': currentUsage,
    };
    if (is24hExpired) {
      updateFields['channels.$.dailyUniqueContactsResetAt'] = now;
    }
    await Tenant.updateOne(
      { _id: tenant._id, 'channels.phoneNumberId': phoneNumberId },
      { $set: updateFields }
    );
  }

  const isNearCapacity = tierLimit !== Infinity && currentUsage >= Math.floor(tierLimit * 0.95);
  const isCapacityExceeded = tierLimit !== Infinity && currentUsage >= tierLimit;

  if (isNearCapacity) {
    const warnDedupKey = `tier_warn:${tenantId}:${phoneNumberId}:${windowDate}`;
    if (await shouldEmitTierWarning(warnDedupKey)) {
      console.warn(
        `[Tier Capacity Alert] Channel ${channel.displayPhoneNumber} has reached ${currentUsage}/${tierLimit} 24h contacts limit (${tier})`
      );
      await broadcastRealtimeEvent(tenantId, 'channel:tier_capacity_warning', {
        channelId: channel.channelId,
        displayPhoneNumber: channel.displayPhoneNumber,
        tier,
        tierLimit,
        currentUsage,
        isCapacityExceeded
      });
    }
  }

  return { tierLimit, currentUsage, isNearCapacity, isCapacityExceeded };
}
