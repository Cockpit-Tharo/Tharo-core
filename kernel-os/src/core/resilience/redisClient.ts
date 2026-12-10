import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import { systemLogService } from '../logging';

let redisInstance: Redis | null = null;
let isRedisReady = false;

/**
 * Initialize Redis connection with resilient error handling and non-blocking retry.
 * If Redis is offline or not installed, the application continues to run seamlessly
 * with the in-memory fallback engine.
 */
export function initRedis(): Redis | null {
  if (redisInstance) return redisInstance;

  const configuredUrl = (process.env.REDIS_URL || '').trim();
  if (!configuredUrl && process.env.NODE_ENV === 'production') {
    console.log('ℹ️ [Redis Info] REDIS_URL not set in production; running in in-memory fallback mode.');
    isRedisReady = false;
    return null;
  }

  const targetUrl = configuredUrl || 'redis://127.0.0.1:6379';
  const maskedUrl = targetUrl.replace(/:\/\/[^@]*@/, '://***@');

  try {
    const isTls = targetUrl.startsWith('rediss://');
    const client = new Redis(targetUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      connectTimeout: 5000,
      commandTimeout: 3000,
      ...(isTls
        ? {
            tls: {
              rejectUnauthorized: process.env.REDIS_TLS_REJECT_UNAUTHORIZED !== 'false',
            },
          }
        : {}),
      retryStrategy: (times: number) => {
        // Backoff retry: 500ms, 1s, 2s up to 10s maximum
        if (times > 5) {
          // Cease aggressive reconnect attempts after 5 tries, retry every 30s
          return 30000;
        }
        return Math.min(times * 500, 10000);
      }
    });

    client.on('connect', () => {
      console.log(`⚡ [Redis Engine] Socket connected to Redis at ${maskedUrl}`);
    });

    client.on('ready', () => {
      isRedisReady = true;
    });

    client.on('error', (err: any) => {
      if (isRedisReady) {
        systemLogService.logWarn(
          'RESILIENCE',
          'REDIS_DISRUPTED',
          `Redis connection disrupted: ${err.message}. Engaging in-memory fallback cache.`,
          {
            error: err,
            details: { redisUrl: maskedUrl }
          }
        );
        console.warn(`[Redis Warning] Redis connection disrupted: ${err.message}. Engaging in-memory fallback.`);
      }
      isRedisReady = false;
    });

    client.on('close', () => {
      isRedisReady = false;
    });

    client.on('end', () => {
      isRedisReady = false;
    });

    // Attempt initial connect asynchronously without blocking server boot
    client.connect().catch((err: any) => {
      isRedisReady = false;
      console.log(`ℹ️ [Redis Info] Local/Remote Redis not reachable (${err.message}). Defaulting to in-memory cache & pacer.`);
    });

    redisInstance = client;
    return client;
  } catch (error: any) {
    console.warn(`⚠️ [Redis Initialization Error] ${error.message}. Running in pure in-memory mode.`);
    isRedisReady = false;
    return null;
  }
}

export async function disconnectRedis(): Promise<void> {
  const client = redisInstance;
  redisInstance = null;
  isRedisReady = false;
  if (!client) return;
  try {
    await client.quit();
  } catch {
    try {
      client.disconnect();
    } catch {
      // ignore during shutdown
    }
  }
}

/**
 * Returns whether Redis is currently reachable and responding.
 */
export function isRedisAvailable(): boolean {
  return isRedisReady && redisInstance !== null && redisInstance.status === 'ready';
}

/**
 * Returns the raw ioredis instance if connected, or null.
 */
export function getRedisClient(): Redis | null {
  return isRedisAvailable() ? redisInstance : null;
}

// ── DISTRIBUTED CACHING HELPERS ──────────────────────────────────────────────

/**
 * Retrieve parsed JSON value from Redis.
 */
export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const raw = await client.get(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch (err) {
    return null;
  }
}

/**
 * Store value as JSON in Redis with optional TTL in seconds.
 */
export async function cacheSet(key: string, value: any, ttlSeconds?: number): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;

  try {
    const serialized = JSON.stringify(value);
    // Always enforce a bounded TTL (default 3600s, max 86400s) so volatile Free-Tier Redis never accumulates eternal keys
    const effectiveTtl =
      typeof ttlSeconds === 'number' && Number.isFinite(ttlSeconds) && ttlSeconds > 0
        ? Math.min(Math.floor(ttlSeconds), 86400)
        : 3600;
    await client.set(key, serialized, 'EX', effectiveTtl);
    return true;
  } catch (err) {
    return false;
  }
}

/**
 * Delete a key from Redis.
 */
export async function cacheDel(key: string): Promise<boolean> {
  const client = getRedisClient();
  if (!client) return false;

  try {
    await client.del(key);
    return true;
  } catch (err) {
    return false;
  }
}

// ── DISTRIBUTED ATOMIC SLIDING WINDOW RATE LIMITER ───────────────────────────

export const DISTRIBUTED_INCR_LUA = `
local current = redis.call('INCR', KEYS[1])
local window = tonumber(ARGV[1]) or 60
if window <= 0 then window = 60 end
if current == 1 then
  redis.call('EXPIRE', KEYS[1], window)
end
local ttl = redis.call('TTL', KEYS[1])
if ttl == -1 then
  redis.call('EXPIRE', KEYS[1], window)
  ttl = window
end
return { current, ttl }
`;

/**
 * Atomic counter for sliding window rate limits across load-balanced Node.js instances.
 */
export async function distributedIncr(key: string, windowSeconds: number): Promise<{ count: number; ttl: number } | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const safeWindow = Math.max(1, Math.floor(windowSeconds || 60));
    const result = (await client.eval(DISTRIBUTED_INCR_LUA, 1, key, safeWindow)) as [number, number];
    if (!Array.isArray(result) || result.length < 2) return null;

    return {
      count: Number(result[0]) || 1,
      ttl: Number(result[1]) || safeWindow,
    };
  } catch (err) {
    return null;
  }
}

// ── DISTRIBUTED ATOMIC LEAKY BUCKET PACER (LUA SCRIPT) ────────────────────────

export const LEAKY_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1]) or 1
local leakRate = tonumber(ARGV[2]) or 1
local cost = tonumber(ARGV[3]) or 1

if leakRate <= 0 then
  leakRate = 1
end
if capacity <= 0 then
  capacity = 1
end

local timeArr = redis.call('TIME')
local now = (tonumber(timeArr[1]) * 1000) + math.floor(tonumber(timeArr[2]) / 1000)

local data = redis.call('HMGET', key, 'water', 'last')
local water = tonumber(data[1]) or 0
local last = tonumber(data[2]) or now

local elapsed = (now - last) / 1000.0
if elapsed < 0 then elapsed = 0 end
water = math.max(0, water - (elapsed * leakRate))

local delayMs = 0
local newWater = water + cost
if newWater > capacity then
  local excess = newWater - capacity
  delayMs = math.ceil((excess / leakRate) * 1000)
end

-- Atomic virtual-queue reservation: increment water even when queued so concurrent workers stagger cleanly
redis.call('HSET', key, 'water', newWater, 'last', now)
redis.call('EXPIRE', key, 3600)

return { delayMs, math.floor(newWater) }
`;

/**
 * Execute distributed Leaky Bucket token acquisition via atomic Redis Lua script.
 * Returns { delayMs } to pace outgoing requests smoothly across cluster nodes.
 */
export async function redisLeakyBucketAcquire(
  channelId: string,
  capacity: number,
  leakRatePerSec: number
): Promise<{ delayMs: number; water: number } | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const key = `pacer:bucket:${channelId}`;
    const safeCapacity = Math.max(1, Number(capacity) || 1);
    const safeLeakRate = Math.max(0.01, Number(leakRatePerSec) || 1);
    const result = (await client.eval(
      LEAKY_BUCKET_LUA,
      1,
      key,
      safeCapacity,
      safeLeakRate,
      1
    )) as [number, number];

    const delayMs = result[0] || 0;
    const water = result[1] || 0;

    return { delayMs, water };
  } catch (err) {
    return null;
  }
}

// ── DISTRIBUTED MUTEX / LEASE LOCKING (REDIS SET NX EX + LUA RELEASE) ────────

const RELEASE_LOCK_LUA = `
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
`;

// In-memory mutex fallback when Redis is offline or not installed
const memoryLocks = new Map<string, { token: string; expiresAt: number }>();

function sweepExpiredMemoryLocks(now: number): void {
  for (const [k, entry] of memoryLocks.entries()) {
    if (entry.expiresAt <= now) {
      memoryLocks.delete(k);
    }
  }
}

export function getMemoryLockCountForTest(): number {
  return memoryLocks.size;
}

/**
 * Acquire a distributed mutex lock with TTL (e.g., for appointment holds or live agent collision shield).
 * Returns unique token string if acquired, or null if lock is currently held by another worker.
 */
export async function acquireLock(lockKey: string, ttlSeconds: number = 10): Promise<string | null> {
  const token = `lock_${randomUUID()}`;
  const client = getRedisClient();

  if (client) {
    try {
      const res = await client.set(lockKey, token, 'EX', ttlSeconds, 'NX');
      return res === 'OK' ? token : null;
    } catch {
      // Gracefully fall back to in-memory lock
    }
  }

  // Memory fallback
  const now = Date.now();
  if (memoryLocks.size > 500) {
    sweepExpiredMemoryLocks(now);
  }
  const existing = memoryLocks.get(lockKey);
  if (existing && existing.expiresAt > now) {
    return null; // Lock is currently held
  }

  memoryLocks.set(lockKey, { token, expiresAt: now + ttlSeconds * 1000 });
  return token;
}

/**
 * Safely releases a distributed mutex lock using atomic Lua comparison.
 * Guarantees a worker only releases the lock if it still holds the valid token.
 */
export async function releaseLock(lockKey: string, token: string): Promise<boolean> {
  const client = getRedisClient();

  if (client) {
    try {
      const res = (await client.eval(RELEASE_LOCK_LUA, 1, lockKey, token)) as number;
      return res === 1;
    } catch {
      // Fallback
    }
  }

  const existing = memoryLocks.get(lockKey);
  if (existing && existing.token === token) {
    memoryLocks.delete(lockKey);
    return true;
  }
  return false;
}


