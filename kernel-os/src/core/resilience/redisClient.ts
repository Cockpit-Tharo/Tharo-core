import Redis from 'ioredis';
import { systemLogService } from '../logging';

let redisInstance: Redis | null = null;
let isRedisReady = false;

const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

/**
 * Initialize Redis connection with resilient error handling and non-blocking retry.
 * If Redis is offline or not installed, the application continues to run seamlessly
 * with the in-memory fallback engine.
 */
export function initRedis(): Redis | null {
  if (redisInstance) return redisInstance;

  try {
    const client = new Redis(REDIS_URL, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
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
      isRedisReady = true;
      console.log(`⚡ [Redis Engine] Successfully connected to Redis at ${REDIS_URL.replace(/:\/\/[^@]*@/, '://***@')}`);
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
            details: { redisUrl: REDIS_URL.replace(/:\/\/[^@]*@/, '://***@') }
          }
        );
        console.warn(`[Redis Warning] Redis connection disrupted: ${err.message}. Engaging in-memory fallback.`);
      }
      isRedisReady = false;
    });

    client.on('close', () => {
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
    if (ttlSeconds && ttlSeconds > 0) {
      await client.set(key, serialized, 'EX', ttlSeconds);
    } else {
      await client.set(key, serialized);
    }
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

/**
 * Atomic counter for sliding window rate limits across load-balanced Node.js instances.
 */
export async function distributedIncr(key: string, windowSeconds: number): Promise<{ count: number; ttl: number } | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const pipeline = client.pipeline();
    pipeline.incr(key);
    pipeline.ttl(key);
    const results = await pipeline.exec();

    if (!results || results.length < 2) return null;

    const count = (results[0][1] as number) || 1;
    let ttl = (results[1][1] as number) || -1;

    // If key is freshly created without TTL, attach expiry
    if (ttl === -1) {
      await client.expire(key, windowSeconds);
      ttl = windowSeconds;
    }

    return { count, ttl };
  } catch (err) {
    return null;
  }
}

// ── DISTRIBUTED ATOMIC LEAKY BUCKET PACER (LUA SCRIPT) ────────────────────────

const LEAKY_BUCKET_LUA = `
local key = KEYS[1]
local capacity = tonumber(ARGV[1])
local leakRate = tonumber(ARGV[2])
local now = tonumber(ARGV[3])
local cost = tonumber(ARGV[4])

local data = redis.call('HMGET', key, 'water', 'last')
local water = tonumber(data[1]) or 0
local last = tonumber(data[2]) or now

local elapsed = (now - last) / 1000.0
if elapsed < 0 then elapsed = 0 end
water = math.max(0, water - (elapsed * leakRate))

local delayMs = 0
if (water + cost) > capacity then
  local excess = (water + cost) - capacity
  delayMs = math.ceil((excess / leakRate) * 1000)
else
  water = water + cost
end

redis.call('HMSET', key, 'water', water, 'last', now)
redis.call('EXPIRE', key, 3600)

return { delayMs, math.floor(water) }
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
    const now = Date.now();
    const result = (await client.eval(
      LEAKY_BUCKET_LUA,
      1,
      key,
      capacity,
      leakRatePerSec,
      now,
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

/**
 * Acquire a distributed mutex lock with TTL (e.g., for appointment holds or live agent collision shield).
 * Returns unique token string if acquired, or null if lock is currently held by another worker.
 */
export async function acquireLock(lockKey: string, ttlSeconds: number = 10): Promise<string | null> {
  const token = `lock_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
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
  const existing = memoryLocks.get(lockKey);
  const now = Date.now();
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


