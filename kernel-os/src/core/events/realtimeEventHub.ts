import { EventEmitter } from 'node:events';
import { Router, Request, Response } from 'express';
import { verifyAccessToken } from '../auth/authService';

interface TenantRealtimePayload {
  eventName: string;
  data: any;
  timestamp: string;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(500);

/**
 * Emits an in-process real-time event to all connected SSE clients for a tenant.
 */
export function emitTenantEvent(tenantId: string, eventName: string, data: any): void {
  if (!tenantId) return;
  const payload: TenantRealtimePayload = {
    eventName,
    data,
    timestamp: new Date().toISOString()
  };
  emitter.emit(`tenant:${tenantId}`, payload);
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
