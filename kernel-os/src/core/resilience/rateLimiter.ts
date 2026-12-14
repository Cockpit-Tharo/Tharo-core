import { Request } from 'express';
import rateLimit, { Store, IncrementResponse, Options } from 'express-rate-limit';
import { isRedisAvailable, redisLeakyBucketAcquire, distributedIncr } from './redisClient';
import { verifyAccessToken, IJwtPayload } from '../auth/authService';

// ── 1. LEAKY BUCKET PACER FOR OUTBOUND WHATSAPP DISPATCHES ───────────────────

interface ILeakyBucket {
  capacity: number;         // Maximum water capacity of bucket (e.g. 160)
  leakRatePerSec: number;   // Water leak rate per second (e.g. 80 msg/sec)
  currentWater: number;     // Current water level (units of messages)
  lastLeakTimestamp: number;// Millisecond epoch of last leak calculation
}

export const TIER_LEAK_RATES: Record<string, { leakRate: number; capacity: number }> = {
  TIER_250: { leakRate: 5, capacity: 15 },
  TIER_1K: { leakRate: 20, capacity: 50 },
  TIER_10K: { leakRate: 80, capacity: 160 },   // Safe Meta Tier 10K ceiling
  TIER_100K: { leakRate: 250, capacity: 500 },
  UNLIMITED: { leakRate: 500, capacity: 1000 },
  TIER_UNLIMITED: { leakRate: 500, capacity: 1000 },
};

class LeakyBucketPacerManager {
  private buckets: Map<string, ILeakyBucket> = new Map();

  private getOrCreateBucket(channelId: string, tier: string = 'TIER_10K', maxMps?: number): ILeakyBucket {
    let bucket = this.buckets.get(channelId);
    const normalizedTier = String(tier || 'TIER_10K').trim().toUpperCase();
    const baseConfig = TIER_LEAK_RATES[normalizedTier] || TIER_LEAK_RATES.TIER_10K;
    const effectiveRate =
      typeof maxMps === 'number' && Number.isFinite(maxMps) && maxMps > 0
        ? Math.min(baseConfig.leakRate, Math.floor(maxMps))
        : baseConfig.leakRate;
    const effectiveCap =
      typeof maxMps === 'number' && Number.isFinite(maxMps) && maxMps > 0
        ? Math.min(baseConfig.capacity, Math.max(effectiveRate, effectiveRate * 2))
        : baseConfig.capacity;

    if (!bucket) {
      if (this.buckets.size > 5000) {
        const now = Date.now();
        for (const [k, b] of this.buckets.entries()) {
          if (b.currentWater <= 0 && now - b.lastLeakTimestamp > 10 * 60 * 1000) {
            this.buckets.delete(k);
          }
        }
      }
      bucket = {
        capacity: effectiveCap,
        leakRatePerSec: effectiveRate,
        currentWater: 0,
        lastLeakTimestamp: Date.now()
      };
      this.buckets.set(channelId, bucket);
    } else {
      bucket.leakRatePerSec = effectiveRate;
      bucket.capacity = effectiveCap;
    }
    return bucket;
  }

  /**
   * Leak water based on elapsed time since last calculation.
   */
  private leak(bucket: ILeakyBucket): void {
    const now = Date.now();
    const elapsedSeconds = (now - bucket.lastLeakTimestamp) / 1000;
    const leakedWater = elapsedSeconds * bucket.leakRatePerSec;
    
    bucket.currentWater = Math.max(0, bucket.currentWater - leakedWater);
    bucket.lastLeakTimestamp = now;
  }

  /**
   * Acquire a dispatch token before sending to Meta Graph API.
   * If the bucket is approaching capacity, returns the required delay in ms.
   * If the bucket is completely full, pauses execution to smooth the traffic wave.
   */
  public async acquireToken(channelId: string, tier: string = 'TIER_10K', maxMps?: number): Promise<{ delayMs: number }> {
    const normalizedTier = String(tier || 'TIER_10K').trim().toUpperCase();
    const baseConfig = TIER_LEAK_RATES[normalizedTier] || TIER_LEAK_RATES.TIER_10K;
    const effectiveRate =
      typeof maxMps === 'number' && Number.isFinite(maxMps) && maxMps > 0
        ? Math.min(baseConfig.leakRate, Math.floor(maxMps))
        : baseConfig.leakRate;
    const effectiveCap =
      typeof maxMps === 'number' && Number.isFinite(maxMps) && maxMps > 0
        ? Math.min(baseConfig.capacity, Math.max(effectiveRate, effectiveRate * 2))
        : baseConfig.capacity;

    // 1. Try Distributed Redis Leaky Bucket (Shared across all load-balanced instances)
    if (isRedisAvailable()) {
      const redisResult = await redisLeakyBucketAcquire(channelId, effectiveCap, effectiveRate);
      if (redisResult) {
        if (redisResult.delayMs > 0) {
          // Smooth out peak burst by delaying up to 2 seconds
          await new Promise(resolve => setTimeout(resolve, Math.min(redisResult.delayMs, 2000)));
        }
        return { delayMs: redisResult.delayMs };
      }
    }

    // 2. Resilient In-Memory Fallback if Redis is offline
    const bucket = this.getOrCreateBucket(channelId, tier, maxMps);
    this.leak(bucket);

    let delayMs = 0;

    if (bucket.currentWater + 1 > bucket.capacity) {
      // Bucket is overflowing: calculate time needed for 1 message to leak out
      const excess = (bucket.currentWater + 1) - bucket.capacity;
      delayMs = Math.ceil((excess / bucket.leakRatePerSec) * 1000);
      
      // Auto-throttle: sleep the calculated delay to smooth burst into constant flow
      await new Promise(resolve => setTimeout(resolve, Math.min(delayMs, 2000)));
      this.leak(bucket);
    }

    // Add 1 message to bucket water
    bucket.currentWater += 1;
    return { delayMs };
  }

  /**
   * Inspect current bucket water level and telemetry
   */
  public getBucketStats(channelId: string) {
    const bucket = this.buckets.get(channelId);
    if (!bucket) return null;
    this.leak(bucket);
    return {
      currentWater: Math.round(bucket.currentWater),
      capacity: bucket.capacity,
      leakRatePerSec: bucket.leakRatePerSec,
      utilizationPct: Number(((bucket.currentWater / bucket.capacity) * 100).toFixed(1))
    };
  }
}

export const leakyBucketPacer = new LeakyBucketPacerManager();

// ── 2. TENANT-AWARE SLIDING WINDOW API LIMITER ───────────────────────────────

export function normalizeRateLimitIp(rawIp?: string): string {
  const ip = String(rawIp || '').split(',')[0].trim();
  if (!ip) return 'unknown';
  if (ip.startsWith('::ffff:')) return ip.slice(7);
  // Mask IPv6 addresses to /64 prefix to prevent trivial per-address rotation bypass
  if (ip.includes(':')) {
    const parts = ip.split(':').slice(0, 4);
    return `${parts.join(':')}::/64`;
  }
  return ip;
}

function extractRateLimitUser(req: Request): IJwtPayload | null {
  if ((req as any).user?.tenantId || (req as any).user?.userId) {
    return (req as any).user as IJwtPayload;
  }
  const authHeader = req.headers?.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      return verifyAccessToken(authHeader.slice(7).trim());
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Lightweight Redis-backed express-rate-limit Store using our shared ioredis socket
 * (distributedIncr Lua) with automatic pass-on-error fallback to a bounded local Map.
 */
class HybridRedisRateLimitStore implements Store {
  private windowMs = 60_000;
  public prefix: string;
  private localHits = new Map<string, { count: number; resetAt: number }>();

  constructor(prefix: string) {
    this.prefix = prefix;
  }

  init(options: Options): void {
    this.windowMs = options.windowMs || 60_000;
  }

  async increment(key: string): Promise<IncrementResponse> {
    const windowSec = Math.max(1, Math.ceil(this.windowMs / 1000));
    if (isRedisAvailable()) {
      try {
        const res = await distributedIncr(`rl:${this.prefix}:${key}`, windowSec);
        if (res) {
          return {
            totalHits: res.count,
            resetTime: new Date(Date.now() + Math.max(1, res.ttl) * 1000),
          };
        }
      } catch {
        // passOnStoreError -> fall back to local counter
      }
    }

    const now = Date.now();
    if (this.localHits.size > 2000) {
      for (const [k, v] of this.localHits.entries()) {
        if (v.resetAt <= now) this.localHits.delete(k);
      }
      while (this.localHits.size > 2000) {
        const oldest = this.localHits.keys().next().value;
        if (!oldest) break;
        this.localHits.delete(oldest);
      }
    }

    let rec = this.localHits.get(key);
    if (!rec || rec.resetAt <= now) {
      rec = { count: 1, resetAt: now + this.windowMs };
      this.localHits.set(key, rec);
    } else {
      rec.count += 1;
    }

    return {
      totalHits: rec.count,
      resetTime: new Date(rec.resetAt),
    };
  }

  async decrement(key: string): Promise<void> {
    const rec = this.localHits.get(key);
    if (rec && rec.count > 0) rec.count -= 1;
  }

  async resetKey(key: string): Promise<void> {
    this.localHits.delete(key);
  }
}

/**
 * Tenant-Aware API Limiter Middleware.
 * Keys on `req.user?.tenantId` (or verified Bearer JWT tenantId) so that multiple agents
 * in one office sharing a single public IP never lock each other out.
 */
export const tenantApiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute sliding window
  store: new HybridRedisRateLimitStore('tenant_api'),
  max: (req: Request) => {
    const userRole = extractRateLimitUser(req)?.role;
    if (userRole === 'SUPER_ADMIN') return 10000;

    // Enterprise tier allows up to 600 req/min in prod; dev/demo avoids spurious 429s during multi-tab navigation
    return process.env.NODE_ENV === 'production' ? 600 : 3000;
  },
  keyGenerator: (req: Request) => {
    const user = extractRateLimitUser(req);
    const tenantId = user?.tenantId || normalizeRateLimitIp(req.ip);
    return `tenant:${tenantId}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Tenant API rate limit exceeded. Please throttle concurrent requests.',
    code: 'RATE_LIMIT_EXCEEDED'
  }
});

// ── 3. PAYMENT LINK GENERATION RATE LIMITER ─────────────────────────────────

/**
 * Protects Razorpay / Cashfree payment link generation from card-testing bot attacks.
 * Limit: 15 payment links per minute per agent/conversation.
 */
export const paymentLinkLimiter = rateLimit({
  windowMs: 60 * 1000,
  store: new HybridRedisRateLimitStore('payment_link'),
  max: 15,
  keyGenerator: (req: Request) => {
    const user = extractRateLimitUser(req);
    const userId = user?.userId || normalizeRateLimitIp(req.ip);
    return `payment_link:${userId}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Payment link creation rate limit exceeded. Max 15 per minute.',
    code: 'PAYMENT_RATE_LIMIT'
  }
});

/**
 * Strict per-IP rate limiter for public self-serve user signup (`POST /api/auth/register`).
 */
export const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  store: new HybridRedisRateLimitStore('auth_register'),
  max: () => (process.env.NODE_ENV === 'production' ? 20 : 120),
  keyGenerator: (req: Request) => `register:${normalizeRateLimitIp(req.ip)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many signup attempts from this IP. Please try again later.',
    code: 'REGISTER_RATE_LIMIT',
  },
});

/**
 * Rate limiter for refresh token rotation (`POST /api/auth/refresh`).
 */
export const authRefreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  store: new HybridRedisRateLimitStore('auth_refresh'),
  max: () => (process.env.NODE_ENV === 'production' ? 30 : 300),
  keyGenerator: (req: Request) => `refresh:${normalizeRateLimitIp(req.ip)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many token refresh attempts. Please sign in again later.',
    code: 'AUTH_REFRESH_RATE_LIMIT',
  },
});

/**
 * Rate limiter for public unauthenticated endpoints (storefront, widget config/embed, short links).
 */
export const publicEndpointLimiter = rateLimit({
  windowMs: 60 * 1000,
  store: new HybridRedisRateLimitStore('public_endpoint'),
  max: () => (process.env.NODE_ENV === 'production' ? 60 : 600),
  keyGenerator: (req: Request) => `public:${normalizeRateLimitIp(req.ip)}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many public requests. Please try again shortly.',
    code: 'PUBLIC_RATE_LIMIT',
  },
});

// ── 4. AUDIO / GROQ WHISPER TRANSCRIPTION RATE GUARD ────────────────────────

interface IAudioCounter {
  count: number;
  resetAt: number;
}

const AUDIO_TRACKER_SWEEP_THRESHOLD = 250;
const AUDIO_TRACKER_MAX_ENTRIES = 2000;
const audioUsageTracker = new Map<string, IAudioCounter>();

export function getAudioUsageTrackerSizeForTest(): number {
  return audioUsageTracker.size;
}

/**
 * Protects Groq Whisper GPU / LLM transcription API quotas from voice note spam.
 * Limit: 6 voice notes per minute per customer phone number.
 * Uses distributed Redis sliding-window counter when Redis is online,
 * with bounded LRU in-memory fallback.
 */
export async function checkAudioTranscriptionRate(customerPhone: string): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const windowSec = 60;
  const MAX_AUDIO_PER_MIN = 6;

  // 1. Try Distributed Redis Atomic Counter
  if (isRedisAvailable()) {
    try {
      const key = `ratelimit:audio:${customerPhone}`;
      const res = await distributedIncr(key, windowSec);
      if (res && res.count > MAX_AUDIO_PER_MIN) {
        return { allowed: false, retryAfterSec: res.ttl > 0 ? res.ttl : windowSec };
      }
      if (res) {
        return { allowed: true };
      }
    } catch (err) {
      // Fall through to in-memory on unexpected Redis error
    }
  }

  // 2. Resilient Bounded In-Memory Fallback
  const now = Date.now();
  const windowMs = windowSec * 1000;

  if (audioUsageTracker.size > AUDIO_TRACKER_SWEEP_THRESHOLD) {
    for (const [key, entry] of audioUsageTracker.entries()) {
      if (now > entry.resetAt) audioUsageTracker.delete(key);
    }
    while (audioUsageTracker.size >= AUDIO_TRACKER_MAX_ENTRIES) {
      const oldest = audioUsageTracker.keys().next().value;
      if (!oldest) break;
      audioUsageTracker.delete(oldest);
    }
  }

  let record = audioUsageTracker.get(customerPhone);
  if (!record || now > record.resetAt) {
    record = { count: 1, resetAt: now + windowMs };
    audioUsageTracker.set(customerPhone, record);
    return { allowed: true };
  }

  if (record.count >= MAX_AUDIO_PER_MIN) {
    const retryAfterSec = Math.ceil((record.resetAt - now) / 1000);
    return { allowed: false, retryAfterSec };
  }

  record.count += 1;
  return { allowed: true };
}

