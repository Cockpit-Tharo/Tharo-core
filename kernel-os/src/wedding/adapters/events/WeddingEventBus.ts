import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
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
  const buf = memoryReplayBuffers.get(channelKey) || [];
  buf.push(payload);
  if (buf.length > REPLAY_BUFFER_MAX) {
    buf.splice(0, buf.length - REPLAY_BUFFER_MAX);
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
export async function emitWeddingDomainEvent(input: EmitWeddingEventInput): Promise<void> {
  const payload: WeddingDomainEventPayload = {
    eventId: nextWeddingEventId(),
    agencyId: input.agencyId,
    weddingId: input.weddingId,
    eventName: input.eventName,
    audience: input.audience,
    householdId: input.householdId,
    data: input.data,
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
  if (input.audience === 'host' || input.audience === 'all') {
    targetChannels.push(`wed:${input.weddingId}:host`);
  }
  if (input.audience === 'crew' || input.audience === 'all') {
    targetChannels.push(`wed:${input.weddingId}:crew`);
  }
  if (input.audience === 'all') {
    targetChannels.push(`wed:${input.weddingId}:guests_public`);
  } else if (input.audience === 'household' && input.householdId) {
    targetChannels.push(`wed:${input.weddingId}:household:${input.householdId}`);
  }
  await Promise.all(targetChannels.map((ch) => publishChannelEvent(ch, payload)));

  // 3. Optional Pusher fan-out when configured
  if (weddingPusher) {
    try {
      const channels: string[] = [`wedding-${input.weddingId}-planner`];
      if (input.audience === 'host' || input.audience === 'all') {
        channels.push(`wedding-${input.weddingId}-host`);
      }
      if (input.audience === 'crew' || input.audience === 'all') {
        channels.push(`wedding-${input.weddingId}-crew`);
      }
      if (input.audience === 'all') {
        channels.push(`wedding-${input.weddingId}-guests`);
      } else if (input.audience === 'household' && input.householdId) {
        channels.push(`wedding-${input.weddingId}-hh-${input.householdId}`);
      }
      await weddingPusher.trigger(channels.slice(0, 10), input.eventName, payload);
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
      const signature = signHmacSha256(bodyStr, sub.hmacSecret);
      try {
        await axios.post(sub.targetUrl, payload, {
          headers: {
            'Content-Type': 'application/json',
            'X-Tharo-Wedding-Signature': `sha256=${signature}`,
            'X-Tharo-Wedding-Event': eventName,
          },
          timeout: 4000,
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
