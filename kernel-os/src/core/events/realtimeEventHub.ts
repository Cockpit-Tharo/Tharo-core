import { EventEmitter } from 'node:events';
import { Router, Request, Response } from 'express';
import Redis from 'ioredis';
import { verifyAccessToken } from '../auth/authService';
import { getRedisClient } from '../resilience/redisClient';

export interface TenantRealtimePayload {
  eventName: string;
  data: any;
  timestamp: string;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(500);

const SSE_CHANNEL_PREFIX = 'tharo:sse:tenant:';
let pubSubSubscriber: Redis | null = null;
let pubSubInitialized = false;

function ensureRedisPubSubSubscriber(): void {
  if (pubSubInitialized) return;
  const baseClient = getRedisClient();
  if (!baseClient) return;

  pubSubInitialized = true;
  try {
    pubSubSubscriber = baseClient.duplicate({ lazyConnect: true, enableOfflineQueue: false });
    pubSubSubscriber.on('pmessage', (_pattern: string, channel: string, rawMsg: string) => {
      if (!channel.startsWith(SSE_CHANNEL_PREFIX)) return;
      const tenantId = channel.slice(SSE_CHANNEL_PREFIX.length);
      if (!tenantId) return;
      try {
        const payload = JSON.parse(rawMsg) as TenantRealtimePayload;
        emitter.emit(`tenant:${tenantId}`, payload);
      } catch {
        // Ignore malformed pubsub payload
      }
    });
    pubSubSubscriber.on('error', () => {});
    pubSubSubscriber
      .connect()
      .then(() => pubSubSubscriber?.psubscribe(`${SSE_CHANNEL_PREFIX}*`))
      .catch(() => {
        pubSubInitialized = false;
      });
  } catch {
    pubSubInitialized = false;
  }
}

/**
 * Emits a real-time event to all connected SSE clients for a tenant
 * (uses Redis Pub/Sub across horizontal instances when Redis is active,
 * with zero-config local EventEmitter fallback).
 */
export function emitTenantEvent(tenantId: string, eventName: string, data: any): void {
  if (!tenantId) return;
  const payload: TenantRealtimePayload = {
    eventName,
    data,
    timestamp: new Date().toISOString()
  };

  const publisher = getRedisClient();
  if (publisher) {
    ensureRedisPubSubSubscriber();
    if (pubSubSubscriber && pubSubSubscriber.status === 'ready') {
      void publisher.publish(`${SSE_CHANNEL_PREFIX}${tenantId}`, JSON.stringify(payload)).catch(() => {
        emitter.emit(`tenant:${tenantId}`, payload);
      });
      return;
    }
  }

  emitter.emit(`tenant:${tenantId}`, payload);
}

/**
 * Subscribe to real-time tenant events in-process (wired with Redis Pub/Sub when enabled).
 * Returns an unsubscribe callback.
 */
export function subscribeTenantEvents(
  tenantId: string,
  handler: (payload: TenantRealtimePayload) => void
): () => void {
  if (!tenantId) return () => {};
  ensureRedisPubSubSubscriber();
  const channelKey = `tenant:${tenantId}`;
  emitter.on(channelKey, handler);
  return () => {
    emitter.off(channelKey, handler);
  };
}

const router = Router();

/**
 * GET /api/events/stream
 * Authenticated Server-Sent Events stream for real-time tenant updates
 * (call:completed, message:new, customer:updated, etc.).
 * Supports Authorization: Bearer <token> header (fetch reader) or ?token=<jwt> fallback.
 */
router.get('/stream', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : typeof req.query.token === 'string'
      ? req.query.token.trim()
      : '';

  if (!bearerToken) {
    return res.status(401).json({ error: 'Authentication required for realtime stream.' });
  }

  let tenantId = '';
  try {
    const user = verifyAccessToken(bearerToken);
    if (user.role === 'SUPER_ADMIN' && typeof req.query.tenantId === 'string' && req.query.tenantId) {
      tenantId = req.query.tenantId;
    } else {
      tenantId = user.tenantId || '';
    }
  } catch {
    return res.status(401).json({ error: 'Invalid or expired access token.' });
  }

  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant context required for realtime stream.' });
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({ tenantId, timestamp: new Date().toISOString() })}\n\n`
  );

  const channelKey = `tenant:${tenantId}`;
  const onEvent = (payload: TenantRealtimePayload) => {
    try {
      res.write(`event: ${payload.eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
    } catch {
      // Socket closed mid-write; cleanup runs on close
    }
  };

  emitter.on(channelKey, onEvent);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    emitter.off(channelKey, onEvent);
  });
});

export default router;
