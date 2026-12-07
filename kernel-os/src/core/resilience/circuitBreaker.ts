import Tenant, { IWhatsAppChannel } from '../tenant/Tenant';
import { broadcastRealtimeEvent } from '../events/pusherService';
import { systemLogService } from '../logging';
import { getRedisClient } from './redisClient';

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
  TIER_10K: 10000,
  TIER_100K: 100000,
  UNLIMITED: Infinity
};

const COOLDOWN_MS = 5 * 60 * 1000; // 5 minutes cooldown before allowing half-open probe

/**
 * Checks channel circuit breaker status.
 * Implements Martin Fowler Circuit Breaker: CLOSED -> OPEN -> HALF-OPEN
 */
export function checkChannelCircuitBreaker(channel: IWhatsAppChannel): ICircuitBreakerCheckResult {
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
  status: 'PAYMENT_ISSUE' | 'RESTRICTED' | 'RATE_LIMITED' = 'PAYMENT_ISSUE'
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
  channel.status = 'CONNECTED';

  await tenant.save();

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

/**
 * Jittered Exponential Backoff Executor for Meta 429/130429 Throughput Throttling.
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
      const statusCode = err.response?.status;
      const errorCode = err.response?.data?.error?.code;

      const isRateLimit = statusCode === 429 || errorCode === 130429 || errorCode === 131048;
      if (!isRateLimit || attempt > maxRetries) {
        throw err;
      }

      // Jittered backoff: baseDelay * 2^attempt + random(0..300ms)
      const jitter = Math.floor(Math.random() * 300);
      const delay = baseDelayMs * Math.pow(2, attempt - 1) + jitter;
      console.warn(`[Rate Limit Guard] Meta Cloud API throughput throttled (code ${errorCode || statusCode}). Retrying attempt ${attempt}/${maxRetries} in ${delay}ms...`);
      await new Promise(resolve => setTimeout(resolve, delay));
    }
  }
}

const uniqueRecipientFallbackMap = new Map<string, { resetAt: number; phones: Set<string> }>();

/**
 * Tracks 24-hour rolling messaging tier capacity using unique recipient phones when provided.
 * Warns when tenant approaches 95% of Meta daily Tier limit.
 */
export async function trackTierCapacity(
  tenantId: string,
  phoneNumberId: string,
  recipientPhone?: string
): Promise<ITierUsageResult> {
  const tenant = await Tenant.findById(tenantId);
  const channel = tenant?.channels?.find(c => c.phoneNumberId === phoneNumberId);

  const tier = channel?.messagingLimitTier || 'TIER_1K';
  const tierLimit = TIER_LIMITS[tier] || 1000;

  if (!tenant || !channel) {
    return { tierLimit, currentUsage: 0, isNearCapacity: false, isCapacityExceeded: false };
  }

  const now = new Date();
  const resetTime = channel.dailyUniqueContactsResetAt ? new Date(channel.dailyUniqueContactsResetAt).getTime() : 0;
  const is24hExpired = Date.now() - resetTime > 24 * 60 * 60 * 1000;
  const normalizedPhone = recipientPhone ? String(recipientPhone).replace(/[^0-9]/g, '') : '';

  let nextCount: number | null = null;
  if (normalizedPhone) {
    const windowDate = is24hExpired
      ? now.toISOString().slice(0, 10)
      : new Date(resetTime || Date.now()).toISOString().slice(0, 10);
    const redisKey = `tier_unique:${tenantId}:${phoneNumberId}:${windowDate}`;
    try {
      const redis = getRedisClient();
      if (redis && redis.status === 'ready') {
        await redis.sadd(redisKey, normalizedPhone);
        await redis.expire(redisKey, 86400);
        nextCount = await redis.scard(redisKey);
      }
    } catch {
      // Fallback to in-memory set
    }
    if (nextCount === null) {
      let bucket = uniqueRecipientFallbackMap.get(redisKey);
      if (!bucket || is24hExpired) {
        bucket = { resetAt: now.getTime(), phones: new Set() };
        uniqueRecipientFallbackMap.set(redisKey, bucket);
      }
      bucket.phones.add(normalizedPhone);
      nextCount = bucket.phones.size;
    }
  }

  if (nextCount !== null) {
    channel.dailyUniqueContacts24h = nextCount;
    if (is24hExpired) {
      channel.dailyUniqueContactsResetAt = now;
    }
  } else if (is24hExpired) {
    channel.dailyUniqueContacts24h = 1;
    channel.dailyUniqueContactsResetAt = now;
  } else {
    channel.dailyUniqueContacts24h = (channel.dailyUniqueContacts24h || 0) + 1;
  }

  await tenant.save();

  const currentUsage = channel.dailyUniqueContacts24h;
  const isNearCapacity = tierLimit !== Infinity && currentUsage >= Math.floor(tierLimit * 0.95);
  const isCapacityExceeded = tierLimit !== Infinity && currentUsage >= tierLimit;

  if (isNearCapacity) {
    console.warn(`[Tier Capacity Alert] Channel ${channel.displayPhoneNumber} has reached ${currentUsage}/${tierLimit} 24h contacts limit (${tier})`);
    await broadcastRealtimeEvent(tenantId, 'channel:tier_capacity_warning', {
      channelId: channel.channelId,
      displayPhoneNumber: channel.displayPhoneNumber,
      tier,
      tierLimit,
      currentUsage,
      isCapacityExceeded
    });
  }

  return { tierLimit, currentUsage, isNearCapacity, isCapacityExceeded };
}
