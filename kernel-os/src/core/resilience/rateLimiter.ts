import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { isRedisAvailable, redisLeakyBucketAcquire, distributedIncr } from './redisClient';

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
};

class LeakyBucketPacerManager {
  private buckets: Map<string, ILeakyBucket> = new Map();

  private getOrCreateBucket(channelId: string, tier: string = 'TIER_10K'): ILeakyBucket {
    let bucket = this.buckets.get(channelId);
    if (!bucket) {
      if (this.buckets.size > 5000) {
        const now = Date.now();
        for (const [k, b] of this.buckets.entries()) {
          if (b.currentWater <= 0 && now - b.lastLeakTimestamp > 10 * 60 * 1000) {
            this.buckets.delete(k);
          }
        }
      }
      const config = TIER_LEAK_RATES[tier] || TIER_LEAK_RATES.TIER_10K;
      bucket = {
        capacity: config.capacity,
        leakRatePerSec: config.leakRate,
        currentWater: 0,
        lastLeakTimestamp: Date.now()
      };
      this.buckets.set(channelId, bucket);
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
  public async acquireToken(channelId: string, tier: string = 'TIER_10K'): Promise<{ delayMs: number }> {
    const config = TIER_LEAK_RATES[tier] || TIER_LEAK_RATES.TIER_10K;

    // 1. Try Distributed Redis Leaky Bucket (Shared across all load-balanced instances)
    if (isRedisAvailable()) {
      const redisResult = await redisLeakyBucketAcquire(channelId, config.capacity, config.leakRate);
      if (redisResult) {
        if (redisResult.delayMs > 0) {
          // Smooth out peak burst by delaying up to 2 seconds
          await new Promise(resolve => setTimeout(resolve, Math.min(redisResult.delayMs, 2000)));
        }
        return { delayMs: redisResult.delayMs };
      }
    }

    // 2. Resilient In-Memory Fallback if Redis is offline
    const bucket = this.getOrCreateBucket(channelId, tier);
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

/**
 * Tenant-Aware API Limiter Middleware.
 * Keys on `req.user?.tenantId` so that multiple agents in one clinic office
 * sharing a single public IP never lock each other out.
 */
export const tenantApiLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute sliding window
  max: (req: Request) => {
    const userRole = (req as any).user?.role;
    if (userRole === 'SUPER_ADMIN') return 10000;
    
    // Enterprise tier allows up to 3000 req/min; dev/demo avoids spurious 429s during rapid multi-tab navigation
    return process.env.NODE_ENV === 'production' ? 600 : 3000;
  },
  keyGenerator: (req: Request) => {
    const tenantId = (req as any).user?.tenantId || req.ip || 'anon';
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
 * Protects Razorpay / Stripe payment link generation from card-testing bot attacks.
 * Limit: 15 payment links per minute per agent/conversation.
 */
export const paymentLinkLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 15,
  keyGenerator: (req: Request) => {
    const userId = (req as any).user?.userId || req.ip;
    return `payment_link:${userId}`;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Payment link creation rate limit exceeded. Max 15 per minute.',
    code: 'PAYMENT_RATE_LIMIT'
  }
});

// ── 4. AUDIO / GROQ WHISPER TRANSCRIPTION RATE GUARD ────────────────────────

interface IAudioCounter {
  count: number;
  resetAt: number;
}

const audioUsageTracker = new Map<string, IAudioCounter>();

/**
 * Protects Groq Whisper GPU / LLM transcription API quotas from voice note spam.
 * Limit: 6 voice notes per minute per customer phone number.
 * Uses distributed Redis sliding-window counter when Redis is online,
 * with graceful in-memory fallback.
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

  // 2. Resilient In-Memory Fallback
  const now = Date.now();
  const windowMs = windowSec * 1000;

  if (audioUsageTracker.size > 5000) {
    for (const [key, entry] of audioUsageTracker.entries()) {
      if (now > entry.resetAt) audioUsageTracker.delete(key);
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

