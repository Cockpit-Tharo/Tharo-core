import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import axios from 'axios';
import Pusher from 'pusher';
import type Redis from 'ioredis';
import { WeddingDomainEventPayload } from '../interfaces';
import getActivityLogModel from '../../models/ActivityLog';
import getWebhookSubscriptionModel from '../../models/WebhookSubscription';
import { signHmacSha256 } from '../../utils/cryptoUtils';
import { getRedisClient } from '../../../core/resilience/redisClient';

const weddingEmitter = new EventEmitter();
weddingEmitter.setMaxListeners(1000);

const WEDDING_SSE_REDIS_CHANNEL = 'wed:sse:pubsub';
const REPLAY_BUFFER_MAX = 100;
const MAX_REPLAY_CHANNELS = 500;
const REPLAY_TTL_SECONDS = 300;
const memoryReplayBuffers = new Map<string, WeddingDomainEventPayload[]>();
let eventSeq = 0;
let redisSubscriber: Redis | null = null;
let redisSubInitialized = false;

function nextWeddingEventId(): string {
  eventSeq = (eventSeq + 1) % 1000000;
  return `${Date.now()}-${String(eventSeq).padStart(6, '0')}-${crypto.randomBytes(2).toString('hex')}`;
}

function appendMemoryReplay(channelKey: string, payload: WeddingDomainEventPayload): void {
  const existing = memoryReplayBuffers.get(channelKey);
  const buf = existing || [];
  buf.push(payload);
  if (buf.length > REPLAY_BUFFER_MAX) {
    buf.splice(0, buf.length - REPLAY_BUFFER_MAX);
  }
  if (existing) {
    memoryReplayBuffers.delete(channelKey);
  } else if (memoryReplayBuffers.size >= MAX_REPLAY_CHANNELS) {
    const oldestKey = memoryReplayBuffers.keys().next().value;
    if (oldestKey !== undefined) {
      memoryReplayBuffers.delete(oldestKey);
    }
  }
  memoryReplayBuffers.set(channelKey, buf);
}

function ensureRedisPubSubInitialized(): void {
  if (redisSubInitialized) return;
  const client = getRedisClient();
  if (!client || client.status !== 'ready') return;
  redisSubInitialized = true;
  try {
    redisSubscriber = client.duplicate({ lazyConnect: false });
    redisSubscriber.on('error', () => {});
    redisSubscriber.subscribe(WEDDING_SSE_REDIS_CHANNEL).catch(() => {});
    redisSubscriber.on('message', (channel, raw) => {
      if (channel !== WEDDING_SSE_REDIS_CHANNEL) return;
      try {
        const parsed = JSON.parse(raw) as {
          channelKey?: string;
          payload?: WeddingDomainEventPayload;
        };
        if (parsed?.channelKey && parsed?.payload) {
          weddingEmitter.emit(parsed.channelKey, parsed.payload);
        }
      } catch {
        // Ignore malformed pubsub frame
      }
    });
  } catch {
    redisSubInitialized = false;
    redisSubscriber = null;
  }
}

async function publishChannelEvent(
  channelKey: string,
  payload: WeddingDomainEventPayload
): Promise<void> {
  appendMemoryReplay(channelKey, payload);
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    ensureRedisPubSubInitialized();
    try {
      const replayKey = `wed:sse:replay:${channelKey}`;
      await Promise.all([
        client.rpush(replayKey, JSON.stringify(payload)),
        client.ltrim(replayKey, -REPLAY_BUFFER_MAX, -1),
        client.expire(replayKey, REPLAY_TTL_SECONDS),
        client.publish(WEDDING_SSE_REDIS_CHANNEL, JSON.stringify({ channelKey, payload })),
      ]);
      if (redisSubscriber && redisSubInitialized) {
        // Redis subscriber fan-out will emit locally across all instances including this one
        return;
      }
    } catch {
      // Fall through to local EventEmitter
    }
  }
  weddingEmitter.emit(channelKey, payload);
}

export async function replayWeddingSseEvents(
  channelKey: string,
  lastEventId?: string | null
): Promise<WeddingDomainEventPayload[]> {
  const cleanId = typeof lastEventId === 'string' ? lastEventId.trim() : '';
  if (!cleanId) return [];

  let items: WeddingDomainEventPayload[] = [];
  const client = getRedisClient();
  if (client && client.status === 'ready') {
    try {
      const raw = await client.lrange(`wed:sse:replay:${channelKey}`, 0, -1);
      if (Array.isArray(raw) && raw.length > 0) {
        items = raw
          .map((s) => {
            try {
              return JSON.parse(s) as WeddingDomainEventPayload;
            } catch {
              return null;
            }
          })
          .filter((x): x is WeddingDomainEventPayload => Boolean(x?.eventId));
      }
    } catch {
      // Fallback to memory buffer
    }
  }

  if (items.length === 0) {
    items = memoryReplayBuffers.get(channelKey) || [];
  }

  const idx = items.findIndex((p) => p.eventId === cleanId);
  if (idx >= 0) {
    return items.slice(idx + 1);
  }
  const tsPart = cleanId.split('-')[0];
  const lastTs = /^\d+$/.test(tsPart) ? Number(tsPart) : NaN;
  if (Number.isFinite(lastTs) && lastTs >= 0) {
    return items.filter((p) => Number(String(p.eventId || '').split('-')[0]) > lastTs);
  }
  return [];
}

let weddingPusher: Pusher | null = null;
if (process.env.PUSHER_APP_ID && process.env.PUSHER_KEY && process.env.PUSHER_SECRET) {
  weddingPusher = new Pusher({
    appId: process.env.PUSHER_APP_ID,
    key: process.env.PUSHER_KEY,
    secret: process.env.PUSHER_SECRET,
    cluster: process.env.PUSHER_CLUSTER || 'ap2',
    useTLS: true,
  });
}

export function buildWeddingPusherChannels(input: {
  weddingId: string;
  audience: 'planner' | 'host' | 'all' | 'household' | 'crew';
  householdId?: string;
  householdIds?: string[];
}): string[] {
  const channels: string[] = [`private-wedding-${input.weddingId}-planner`];
  if (input.audience === 'host' || input.audience === 'all' || input.audience === 'household') {
    channels.push(`private-wedding-${input.weddingId}-host`);
  }
  if (input.audience === 'crew' || input.audience === 'all') {
    channels.push(`private-wedding-${input.weddingId}-crew`);
  }
  if (input.audience === 'all') {
    channels.push(`private-wedding-${input.weddingId}-guests`);
  } else if (input.audience === 'household') {
    const uniqueHhIds = Array.from(
      new Set(
        [input.householdId, ...(input.householdIds || [])]
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    );
    for (const hid of uniqueHhIds) {
      channels.push(`private-wedding-${input.weddingId}-hh-${hid}`);
    }
  }
  return channels.slice(0, 10);
}

export function authorizeWeddingPusherChannel(
  socketId: string,
  channelName: string
): ReturnType<Pusher['authorizeChannel']> | null {
  if (!weddingPusher) return null;
  return weddingPusher.authorizeChannel(socketId, channelName);
}

function isDisallowedIpAddress(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase();
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true; // Multicast & reserved
    return false;
  }
  if (net.isIPv6(ip)) {
    if (ip === '::' || ip === '::1') return true;
    if (ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb')) {
      return true;
    }
    if (ip.startsWith('::ffff:')) {
      return isDisallowedIpAddress(ip.slice(7));
    }
    if (ip.startsWith('ff')) return true; // Multicast
    return false;
  }
  return true;
}

export async function isSafeOutboundWebhookUrl(rawUrl: string): Promise<boolean> {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    if (net.isIP(host)) {
      return !isDisallowedIpAddress(host);
    }
    const records = await dns.lookup(host, { all: true, verbatim: true }).catch(() => []);
    if (!Array.isArray(records) || records.length === 0) return false;
    return records.every((rec) => !isDisallowedIpAddress(rec.address));
  } catch {
    return false;
  }
}

export function subscribeWeddingSse(
  channelKey: string,
  listener: (payload: WeddingDomainEventPayload) => void
): () => void {
  ensureRedisPubSubInitialized();
  weddingEmitter.on(channelKey, listener);
  return () => {
    weddingEmitter.off(channelKey, listener);
  };
}

export interface EmitWeddingEventInput {
  agencyId: string;
  weddingId: string;
  eventName: string;
  audience: 'planner' | 'host' | 'all' | 'household' | 'crew';
  householdId?: string;
  householdIds?: string[];
  side?: 'bride' | 'groom' | 'both';
  data: Record<string, any>;
  activity?: {
    actorRole: 'planner' | 'host' | 'guest' | 'crew' | 'system';
    actorId?: string;
    actorName: string;
    summary: string;
    entityType: string;
    entityId?: string;
    hostVisible?: boolean;
  };
  dispatchOutboundWebhooks?: boolean;
}

/**
 * Single real-time ripple bus syncing Planner, Host, and Guest views simultaneously
 * through strict role-scoped channels + activity logs + signed outbound custom webhooks.
 */
export function doesHostSideAllowEvent(
  payload: Pick<WeddingDomainEventPayload, 'data' | 'eventName'> & { side?: string },
  viewerHostSide?: string | null,
  isolateSide?: boolean
): boolean {
  if (!isolateSide) return true;
  if (!viewerHostSide || viewerHostSide === 'both') return true;
  const rawSide = String(payload?.side || payload?.data?.side || '').toLowerCase().trim();
  if (!rawSide || rawSide === 'both') return true;
  return rawSide === viewerHostSide;
}

export async function emitWeddingDomainEvent(input: EmitWeddingEventInput): Promise<void> {
  const enrichedData =
    input.side && !input.data?.side ? { ...input.data, side: input.side } : input.data;
  const payload: WeddingDomainEventPayload = {
    eventId: nextWeddingEventId(),
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: input.eventName,
    audience: input.audience,
    householdId: input.householdId,
    data: enrichedData,
    timestamp: new Date().toISOString(),
  };

  // 1. Append-only Activity Log if provided
  if (input.activity) {
    try {
      const ActivityLog = getActivityLogModel();
      await ActivityLog.create({
        agencyId: input.agencyId,
        weddingId: input.weddingId,
        actorRole: input.activity.actorRole,
        actorId: input.activity.actorId,
        actorName: input.activity.actorName,
        action: input.eventName,
        summary: input.activity.summary,
        entityType: input.activity.entityType,
        entityId: input.activity.entityId,
        metadata: input.data,
        hostVisible: input.activity.hostVisible ?? input.audience !== 'planner',
      });
    } catch (err: any) {
      console.warn('[Wedding ActivityLog Error]', err.message);
    }
  }

  // 2. Role-scoped SSE emit (Strict Role Isolation: Guest never receives Planner/Host private events)
  const targetChannels: string[] = [`wed:${input.weddingId}:planner`];
  if (input.audience === 'host' || input.audience === 'all' || input.audience === 'household') {
    targetChannels.push(`wed:${input.weddingId}:host`);
  }
  if (input.audience === 'crew' || input.audience === 'all') {
    targetChannels.push(`wed:${input.weddingId}:crew`);
  }
  if (input.audience === 'all') {
    targetChannels.push(`wed:${input.weddingId}:guests_public`);
  } else if (input.audience === 'household') {
    const uniqueHhIds = Array.from(
      new Set(
        [input.householdId, ...(input.householdIds || [])]
          .map((id) => String(id || '').trim())
          .filter(Boolean)
      )
    );
    for (const hid of uniqueHhIds) {
      targetChannels.push(`wed:${input.weddingId}:household:${hid}`);
    }
  }
  await Promise.all(targetChannels.map((ch) => publishChannelEvent(ch, payload)));

  // 3. Optional Pusher fan-out when configured (private- channels enforced)
  if (weddingPusher) {
    try {
      const channels = buildWeddingPusherChannels({
        weddingId: input.weddingId,
        audience: input.audience,
        householdId: input.householdId,
        householdIds: input.householdIds,
      });
      await weddingPusher.trigger(channels, input.eventName, payload);
    } catch {
      // Non-fatal in real-time fanout
    }
  }

  // 4. Outbound webhook subscriptions for future custom backends (best-effort async)
  if (input.dispatchOutboundWebhooks !== false) {
    dispatchOutboundSubscriptions(input.agencyId, input.eventName, payload).catch(() => {});
  }
}

async function dispatchOutboundSubscriptions(
  agencyId: string,
  eventName: string,
  payload: WeddingDomainEventPayload
): Promise<void> {
  const WebhookSub = getWebhookSubscriptionModel();
  const subs = await WebhookSub.find({
    agencyId,
    isActive: true,
    $or: [{ events: '*' }, { events: eventName }],
  }).lean();

  if (subs.length === 0) return;

  const bodyStr = JSON.stringify(payload);
  await Promise.allSettled(
    subs.map(async (sub) => {
      if (!(await isSafeOutboundWebhookUrl(sub.targetUrl))) {
        await WebhookSub.updateOne({ _id: sub._id }, { $inc: { failureCount: 1 } });
        return;
      }
      const signature = signHmacSha256(bodyStr, sub.hmacSecret);
      try {
        await axios.post(sub.targetUrl, payload, {
          headers: {
            'Content-Type': 'application/json',
            'X-Tharo-Wedding-Signature': `sha256=${signature}`,
            'X-Tharo-Wedding-Event': eventName,
          },
          timeout: 4000,
          maxRedirects: 0,
        });
        await WebhookSub.updateOne(
          { _id: sub._id },
          { $set: { lastDeliveredAt: new Date(), failureCount: 0 } }
        );
      } catch {
        await WebhookSub.updateOne({ _id: sub._id }, { $inc: { failureCount: 1 } });
      }
    })
  );
}
