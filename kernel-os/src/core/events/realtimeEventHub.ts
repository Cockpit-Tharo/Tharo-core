import { EventEmitter } from 'node:events';
import { randomBytes } from 'node:crypto';
import { Router, Request, Response } from 'express';
import Redis from 'ioredis';
import { verifyAccessToken } from '../auth/authService';
import { requireAuth } from '../auth/authMiddleware';
import UserSession from '../auth/UserSession';
import User from '../auth/User';
import Membership from '../auth/Membership';
import Tenant from '../tenant/Tenant';
import { applyCustomerPrivacyMask } from '../messaging/leadRoutingService';
import { getRedisClient, isRedisAvailable } from '../resilience/redisClient';

export interface TenantRealtimePayload {
  eventName: string;
  data: any;
  timestamp: string;
}

const emitter = new EventEmitter();
emitter.setMaxListeners(500);

const SSE_CHANNEL_PREFIX = 'tharo:sse:tenant:';
const SSE_TICKET_PREFIX = 'sse:ticket:';
const SSE_TICKET_TTL_SECONDS = 60;
const MAX_SSE_PER_TENANT = Number(process.env.SSE_MAX_PER_TENANT || 25);
const MAX_SSE_TOTAL = Number(process.env.SSE_MAX_TOTAL || 200);
const SSE_BACKPRESSURE_HIGH_WATER_BYTES = 64 * 1024;

let pubSubSubscriber: Redis | null = null;
let pubSubInitialized = false;

interface ISseVisibilityScope {
  userId?: string;
  isAdmin: boolean;
  mode: 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
  boundPhoneIds: string[];
  allowedUserIds: string[];
  assignedQueues: string[];
  maskPhoneNumbers?: boolean;
  maskPiiFields?: boolean;
}

interface ISseTicketRecord {
  tenantId: string;
  userId: string;
  sid?: string;
  role: string;
  sseScope?: ISseVisibilityScope;
  expiresAt: number;
}

async function resolveSseVisibilityScope(
  userId: string,
  tenantId: string,
  jwtRole?: string
): Promise<ISseVisibilityScope> {
  const effectiveRole = String(jwtRole || '').toUpperCase();
  if (effectiveRole === 'SUPER_ADMIN' || effectiveRole === 'TENANT_ADMIN') {
    return {
      userId,
      isAdmin: true,
      mode: 'all_team',
      boundPhoneIds: [],
      allowedUserIds: [],
      assignedQueues: [],
      maskPhoneNumbers: false,
      maskPiiFields: false,
    };
  }
  if (!userId || !tenantId) {
    return {
      userId,
      isAdmin: false,
      mode: 'assigned_and_collaborating',
      boundPhoneIds: [],
      allowedUserIds: [],
      assignedQueues: [],
      maskPhoneNumbers: true,
      maskPiiFields: false,
    };
  }
  try {
    const [tenant, dbUser, membership] = await Promise.all([
      Tenant.findById(tenantId).select('channels settings').lean(),
      User.findById(userId)
        .select('_id role assignedChannelId chatVisibilityOverride assignedQueues maskPhoneNumbers maskPiiFields')
        .lean(),
      Membership.findOne({ userId, tenantId, status: 'active' })
        .select('role assignedChannelIds')
        .lean(),
    ]);
    const finalRole = String(jwtRole || dbUser?.role || '').toUpperCase();
    if (finalRole === 'SUPER_ADMIN' || finalRole === 'TENANT_ADMIN') {
      return {
        userId,
        isAdmin: true,
        mode: 'all_team',
        boundPhoneIds: [],
        allowedUserIds: [],
        assignedQueues: [],
        maskPhoneNumbers: false,
        maskPiiFields: false,
      };
    }

    const explicitIds = new Set<string>(
      [
        dbUser?.assignedChannelId,
        ...(Array.isArray((membership as any)?.assignedChannelIds) ? (membership as any).assignedChannelIds : []),
      ].filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    );
    const boundPhoneIds: string[] = [];
    for (const ch of (tenant?.channels || []) as any[]) {
      if (!ch?.phoneNumberId) continue;
      if (
        explicitIds.has(ch.channelId) ||
        explicitIds.has(ch.phoneNumberId) ||
        (ch.assignedAgentId && String(ch.assignedAgentId) === String(userId))
      ) {
        boundPhoneIds.push(String(ch.phoneNumberId));
      }
    }

    const override = dbUser?.chatVisibilityOverride;
    const mRole = (membership as any)?.role;
    const baseMode = tenant?.settings?.chatVisibilityMode || 'all_team';
    let mode: ISseVisibilityScope['mode'] = baseMode;
    if (override && override !== 'inherit') {
      mode = override;
    } else if (mRole === 'sales_rep' || mRole === 'event_host' || (baseMode === 'all_team' && boundPhoneIds.length > 0)) {
      mode = baseMode === 'assigned_and_collaborating' ? 'assigned_and_collaborating' : 'channel_only';
    }

    // Collect self + any direct reports inside tenantId
    const allowedUserIds = new Set<string>([String(userId)]);
    const visited = new Set<string>([String(userId)]);
    let frontier: string[] = [String(userId)];
    for (let depth = 0; depth < 10 && frontier.length > 0; depth++) {
      const reports = await User.find({ tenantId, managerId: { $in: frontier }, isActive: true })
        .select('_id')
        .lean();
      const next: string[] = [];
      for (const r of reports) {
        const rid = String(r._id);
        if (!visited.has(rid)) {
          visited.add(rid);
          allowedUserIds.add(rid);
          next.push(rid);
        }
      }
      frontier = next;
    }

    return {
      userId: String(userId),
      isAdmin: false,
      mode,
      boundPhoneIds: Array.from(new Set(boundPhoneIds)),
      allowedUserIds: Array.from(allowedUserIds),
      assignedQueues: Array.isArray(dbUser?.assignedQueues) ? dbUser!.assignedQueues : [],
      maskPhoneNumbers: dbUser ? (dbUser as any).maskPhoneNumbers !== false : true,
      maskPiiFields: Boolean((dbUser as any)?.maskPiiFields),
    };
  } catch {
    return {
      userId: String(userId || ''),
      isAdmin: false,
      mode: 'assigned_and_collaborating',
      boundPhoneIds: [],
      allowedUserIds: userId ? [String(userId)] : [],
      assignedQueues: [],
      maskPhoneNumbers: true,
      maskPiiFields: false,
    };
  }
}

const WORKSPACE_SYSTEM_SSE_EVENTS = new Set([
  'channel:health_updated',
  'channel:quality_updated',
  'channel:circuit_breaker_tripped',
  'channel:circuit_breaker_reset',
  'channel:tier_capacity_warning',
  'template:status_updated',
  'template:category_updated',
  'campaign:completed',
  'agent:status_changed',
  'appointment:created',
  'clients:updated',
]);

export function shouldDeliverRealtimeEvent(scope: ISseVisibilityScope | undefined, payload: TenantRealtimePayload): boolean {
  if (!scope || scope.isAdmin) return true;

  const ev = payload.eventName;
  if (ev === 'notification:mention') {
    const targetId = payload.data?.targetUserId ? String(payload.data.targetUserId) : '';
    return Boolean(targetId && scope.userId && targetId === String(scope.userId));
  }

  if (WORKSPACE_SYSTEM_SSE_EVENTS.has(ev)) {
    return true;
  }

  if (ev === 'group:updated' || ev === 'group:message') {
    if (scope.mode === 'channel_only') {
      const grpPhoneId = String(
        payload.data?.group?.phoneNumberId ||
          payload.data?.phoneNumberId ||
          payload.data?.message?.phoneNumberId ||
          ''
      ).trim();
      return Boolean(grpPhoneId && scope.boundPhoneIds.includes(grpPhoneId));
    }
    return scope.mode === 'all_team';
  }

  if (scope.mode === 'all_team') {
    return true;
  }

  const c = payload.data?.customer || payload.data;
  if (!c || typeof c !== 'object') return false;

  const assignedCandidates = [
    typeof c.assignedTo === 'object' ? c.assignedTo?._id || c.assignedTo?.id : c.assignedTo,
    payload.data?.assignedTo,
    payload.data?.newAgentId,
    payload.data?.previousAgentId,
  ]
    .filter(Boolean)
    .map(String);

  const isAssigned = assignedCandidates.some((id) => scope.allowedUserIds.includes(id));
  const collabs = Array.isArray(c.collaborators)
    ? c.collaborators
    : Array.isArray(payload.data?.collaborators)
      ? payload.data.collaborators
      : [];
  const isCollab = collabs.some((x: any) => scope.allowedUserIds.includes(String(x?._id || x?.id || x)));

  const queueName = c.chatQueue || payload.data?.chatQueue;
  if (scope.assignedQueues.length > 0 && !isAssigned && !isCollab && queueName) {
    if (!scope.assignedQueues.includes(String(queueName))) {
      return false;
    }
  }

  if (isAssigned || isCollab) return true;

  if (scope.mode === 'assigned_and_unassigned') {
    const hasScopeMeta =
      assignedCandidates.length > 0 ||
      'assignedTo' in c ||
      'lastChannelPhoneNumberId' in c ||
      Boolean(payload.data?.lastChannelPhoneNumberId || payload.data?.phoneNumberId);
    return hasScopeMeta && assignedCandidates.length === 0;
  }

  if (scope.mode === 'channel_only') {
    const phoneId = String(
      c.lastChannelPhoneNumberId ||
        payload.data?.lastChannelPhoneNumberId ||
        payload.data?.message?.phoneNumberId ||
        payload.data?.phoneNumberId ||
        ''
    ).trim();
    return Boolean(phoneId && scope.boundPhoneIds.includes(phoneId));
  }

  return false;
}

export function maskRealtimePayloadForScope(
  scope: ISseVisibilityScope | undefined,
  payload: TenantRealtimePayload
): TenantRealtimePayload {
  if (!scope || scope.isAdmin || (!scope.maskPhoneNumbers && !scope.maskPiiFields)) {
    return payload;
  }
  const maskActor = {
    role: 'AGENT' as const,
    maskPhoneNumbers: Boolean(scope.maskPhoneNumbers),
    maskPiiFields: Boolean(scope.maskPiiFields),
  };
  const d = payload.data;
  if (!d || typeof d !== 'object') return payload;

  const clonedData: Record<string, any> = { ...d };
  if (clonedData.customer && typeof clonedData.customer === 'object') {
    clonedData.customer = applyCustomerPrivacyMask(clonedData.customer, maskActor);
  }
  if (
    typeof clonedData.phone === 'string' ||
    typeof clonedData.email === 'string' ||
    typeof clonedData.customerPhone === 'string'
  ) {
    const maskedTop: Record<string, any> = applyCustomerPrivacyMask(
      {
        ...clonedData,
        phone: clonedData.phone ?? clonedData.customerPhone,
      } as Record<string, any>,
      maskActor
    );
    if (clonedData.phone !== undefined && maskedTop.phone !== undefined) clonedData.phone = maskedTop.phone;
    if (clonedData.customerPhone !== undefined) {
      const maskedCustomerPhone: Record<string, any> = applyCustomerPrivacyMask(
        { phone: clonedData.customerPhone } as Record<string, any>,
        maskActor
      );
      if (maskedCustomerPhone.phone !== undefined) clonedData.customerPhone = maskedCustomerPhone.phone;
    }
    if (maskedTop.email !== undefined) clonedData.email = maskedTop.email;
    if (maskedTop.isPhoneMasked) clonedData.isPhoneMasked = true;
  }
  return { ...payload, data: clonedData };
}

const memorySseTickets = new Map<string, ISseTicketRecord>();
const activeConnectionsByTenant = new Map<string, number>();
const activeUserStreams = new Map<string, Set<() => void>>();
let activeConnectionsTotal = 0;

function registerUserStream(tenantId: string, userId: string | undefined, closeFn: () => void): void {
  if (!tenantId || !userId) return;
  const key = `${tenantId}:${userId}`;
  let set = activeUserStreams.get(key);
  if (!set) {
    set = new Set();
    activeUserStreams.set(key, set);
  }
  set.add(closeFn);
}

function unregisterUserStream(tenantId: string, userId: string | undefined, closeFn: () => void): void {
  if (!tenantId || !userId) return;
  const key = `${tenantId}:${userId}`;
  const set = activeUserStreams.get(key);
  if (!set) return;
  set.delete(closeFn);
  if (set.size === 0) activeUserStreams.delete(key);
}

/**
 * Immediately terminates all active SSE streams for a revoked/offboarded `(tenantId, userId)`
 * and pushes a Redis pub/sub force-disconnect signal for multi-instance compatibility.
 */
export function terminateUserTenantStreams(tenantId: string, userId: string): number {
  const key = `${tenantId}:${userId}`;
  const set = activeUserStreams.get(key);
  let closed = 0;
  if (set) {
    for (const closeFn of Array.from(set)) {
      closed += 1;
      try {
        closeFn();
      } catch {
        // ignore stream close errors
      }
    }
    activeUserStreams.delete(key);
  }
  const client = isRedisAvailable() ? getRedisClient() : null;
  if (client) {
    void client
      .publish(
        `${SSE_CHANNEL_PREFIX}${tenantId}`,
        JSON.stringify({
          eventName: 'session:revoked',
          data: { userId, tenantId, reason: 'membership_revoked' },
          timestamp: new Date().toISOString(),
        })
      )
      .catch(() => {});
  }
  return closed;
}

const CONSUME_TICKET_LUA = `
local val = redis.call('GET', KEYS[1])
if val then
  redis.call('DEL', KEYS[1])
end
return val
`;

function teardownPubSubSubscriber(): void {
  const stale = pubSubSubscriber;
  pubSubSubscriber = null;
  pubSubInitialized = false;
  if (stale) {
    try {
      stale.disconnect();
    } catch {
      // ignore disconnect errors on failed subscriber setup
    }
  }
}

function ensureRedisPubSubSubscriber(): void {
  if (pubSubInitialized || !isRedisAvailable()) return;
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
    pubSubSubscriber.on('end', () => {
      pubSubSubscriber = null;
      pubSubInitialized = false;
    });
    pubSubSubscriber
      .connect()
      .then(() => pubSubSubscriber?.psubscribe(`${SSE_CHANNEL_PREFIX}*`))
      .catch(() => {
        teardownPubSubSubscriber();
      });
  } catch {
    teardownPubSubSubscriber();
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

  const publisher = isRedisAvailable() ? getRedisClient() : null;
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

function sweepExpiredSseTickets(now: number): void {
  for (const [k, v] of memorySseTickets.entries()) {
    if (v.expiresAt <= now) {
      memorySseTickets.delete(k);
    }
  }
}

async function storeSseTicket(ticket: string, record: ISseTicketRecord): Promise<void> {
  const client = isRedisAvailable() ? getRedisClient() : null;
  if (client) {
    try {
      await client.set(`${SSE_TICKET_PREFIX}${ticket}`, JSON.stringify(record), 'EX', SSE_TICKET_TTL_SECONDS);
      return;
    } catch {
      // Fall back to bounded in-memory map
    }
  }
  const now = Date.now();
  if (memorySseTickets.size > 1000) {
    sweepExpiredSseTickets(now);
  }
  memorySseTickets.set(ticket, record);
}

async function consumeSseTicket(ticket: string): Promise<ISseTicketRecord | null> {
  const client = isRedisAvailable() ? getRedisClient() : null;
  if (client) {
    try {
      const raw = (await client.eval(CONSUME_TICKET_LUA, 1, `${SSE_TICKET_PREFIX}${ticket}`)) as string | null;
      if (raw) {
        const parsed = JSON.parse(raw) as ISseTicketRecord;
        return parsed.expiresAt > Date.now() ? parsed : null;
      }
    } catch {
      // Fall back to memory check
    }
  }
  const entry = memorySseTickets.get(ticket);
  if (!entry) return null;
  memorySseTickets.delete(ticket);
  return entry.expiresAt > Date.now() ? entry : null;
}

export function getSseConnectionStats(): { total: number; byTenant: Record<string, number> } {
  return {
    total: activeConnectionsTotal,
    byTenant: Object.fromEntries(activeConnectionsByTenant.entries()),
  };
}

/**
 * POST /api/events/ticket
 * Mints a 60-second single-use opaque SSE connection ticket so EventSource/fetch clients
 * never place long-lived JWTs in URL query parameters.
 */
router.post('/ticket', (req: Request, res: Response, next) => requireAuth(req, res, next), async (req: Request, res: Response) => {
  const user = req.user!;
  const requestedTenant =
    typeof req.body?.tenantId === 'string'
      ? req.body.tenantId.trim()
      : typeof req.query.tenantId === 'string'
      ? req.query.tenantId.trim()
      : '';

  const tenantId =
    user.role === 'SUPER_ADMIN' && requestedTenant ? requestedTenant : user.tenantId || '';

  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant context required to issue realtime ticket.' });
  }

  const sseScope = await resolveSseVisibilityScope(user.userId, tenantId, user.role);
  const ticket = randomBytes(24).toString('hex');
  await storeSseTicket(ticket, {
    tenantId,
    userId: user.userId,
    sid: user.sid,
    role: user.role,
    sseScope,
    expiresAt: Date.now() + SSE_TICKET_TTL_SECONDS * 1000,
  });

  return res.json({ ticket, expiresInSeconds: SSE_TICKET_TTL_SECONDS });
});

/**
 * GET /api/events/stream
 * Authenticated Server-Sent Events stream for real-time tenant updates
 * (call:completed, message:new, customer:updated, etc.).
 * Accepts Authorization: Bearer <jwt> header OR single-use ?ticket=<opaque>.
 * Never accepts ?token=<jwt> query parameters.
 */
router.get('/stream', async (req: Request, res: Response) => {
  if (typeof req.query.token === 'string' && req.query.token.trim()) {
    return res.status(401).json({
      error: 'JWT query parameters are not permitted on realtime stream. Use Authorization header or POST /api/events/ticket.',
    });
  }

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const ticketParam = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';

  let tenantId = '';
  let userId = '';
  let sessionId: string | undefined;
  let sseScope: ISseVisibilityScope | undefined;

  if (bearerToken) {
    try {
      const user = verifyAccessToken(bearerToken);
      userId = user.userId || '';
      sessionId = user.sid;
      if (user.role === 'SUPER_ADMIN' && typeof req.query.tenantId === 'string' && req.query.tenantId) {
        tenantId = req.query.tenantId;
      } else {
        tenantId = user.tenantId || '';
      }
      if (tenantId) {
        sseScope = await resolveSseVisibilityScope(userId, tenantId, user.role);
      }
    } catch {
      return res.status(401).json({ error: 'Invalid or expired access token.' });
    }
  } else if (ticketParam) {
    const record = await consumeSseTicket(ticketParam);
    if (!record) {
      return res.status(401).json({ error: 'Invalid or expired realtime stream ticket.' });
    }
    tenantId = record.tenantId;
    userId = record.userId || '';
    sessionId = record.sid;
    sseScope = record.sseScope;
  } else {
    return res.status(401).json({ error: 'Authentication required for realtime stream.' });
  }

  if (sessionId) {
    try {
      const sess = await UserSession.findOne({ sid: sessionId }).select('revokedAt').lean();
      if (sess?.revokedAt) {
        return res.status(401).json({
          error: 'Session has been revoked. Please sign in again.',
          code: 'SESSION_REVOKED',
        });
      }
    } catch {
      return res.status(503).json({
        error: 'Session verification temporarily unavailable. Please retry.',
        code: 'AUTH_VERIFICATION_UNAVAILABLE',
      });
    }
  }

  if (!tenantId) {
    return res.status(400).json({ error: 'Tenant context required for realtime stream.' });
  }

  const currentTenantCount = activeConnectionsByTenant.get(tenantId) || 0;
  if (activeConnectionsTotal >= MAX_SSE_TOTAL || currentTenantCount >= MAX_SSE_PER_TENANT) {
    return res.status(429).json({
      error: 'Too many active realtime stream connections.',
      code: 'SSE_CONNECTION_LIMIT',
    });
  }

  activeConnectionsTotal += 1;
  activeConnectionsByTenant.set(tenantId, currentTenantCount + 1);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  res.write(
    `event: connected\ndata: ${JSON.stringify({ tenantId, timestamp: new Date().toISOString() })}\n\n`
  );

  const channelKey = `tenant:${tenantId}`;
  let cleaned = false;
  let heartbeat: ReturnType<typeof setInterval>;

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    clearInterval(heartbeat);
    emitter.off(channelKey, onEvent);
    unregisterUserStream(tenantId, userId, forceDisconnect);
    activeConnectionsTotal = Math.max(0, activeConnectionsTotal - 1);
    const prev = activeConnectionsByTenant.get(tenantId) || 0;
    if (prev <= 1) {
      activeConnectionsByTenant.delete(tenantId);
    } else {
      activeConnectionsByTenant.set(tenantId, prev - 1);
    }
  };

  const forceDisconnect = () => {
    try {
      if (!res.destroyed && !res.writableEnded) {
        res.write(`event: session_revoked\ndata: ${JSON.stringify({ reason: 'membership_revoked', tenantId })}\n\n`);
      }
    } catch {
      // ignore write errors
    }
    cleanup();
    try {
      res.end();
    } catch {
      // ignore end errors
    }
  };

  const onEvent = (payload: TenantRealtimePayload) => {
    if (
      payload.eventName === 'session:revoked' &&
      payload.data?.userId &&
      userId &&
      String(payload.data.userId) === String(userId)
    ) {
      forceDisconnect();
      return;
    }
    if (
      res.destroyed ||
      res.writableEnded ||
      (typeof res.writableLength === 'number' && res.writableLength > SSE_BACKPRESSURE_HIGH_WATER_BYTES)
    ) {
      cleanup();
      try {
        res.end();
      } catch {
        // ignore close errors
      }
      return;
    }
    try {
      if (!shouldDeliverRealtimeEvent(sseScope, payload)) {
        return;
      }
      const safePayload = maskRealtimePayloadForScope(sseScope, payload);
      res.write(`event: ${safePayload.eventName}\ndata: ${JSON.stringify(safePayload)}\n\n`);
    } catch {
      cleanup();
    }
  };

  emitter.on(channelKey, onEvent);
  registerUserStream(tenantId, userId, forceDisconnect);

  heartbeat = setInterval(() => {
    if (
      res.destroyed ||
      res.writableEnded ||
      (typeof res.writableLength === 'number' && res.writableLength > SSE_BACKPRESSURE_HIGH_WATER_BYTES)
    ) {
      cleanup();
      try {
        res.end();
      } catch {
        // ignore close errors
      }
      return;
    }
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      cleanup();
    }
  }, 25000);
  heartbeat.unref?.();

  req.on('close', cleanup);
  res.on('close', cleanup);
});

export async function closeRealtimeEventHub(): Promise<void> {
  const subscriber = pubSubSubscriber;
  pubSubSubscriber = null;
  pubSubInitialized = false;
  emitter.removeAllListeners();
  if (!subscriber) return;
  try {
    await subscriber.quit();
  } catch {
    try {
      subscriber.disconnect();
    } catch {
      // ignore during shutdown
    }
  }
}

export default router;
