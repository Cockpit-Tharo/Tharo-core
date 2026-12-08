import { EventEmitter } from 'node:events';
import axios from 'axios';
import Pusher from 'pusher';
import { WeddingDomainEventPayload } from '../interfaces';
import getActivityLogModel from '../../models/ActivityLog';
import getWebhookSubscriptionModel from '../../models/WebhookSubscription';
import { signHmacSha256 } from '../../utils/cryptoUtils';

const weddingEmitter = new EventEmitter();
weddingEmitter.setMaxListeners(1000);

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
  weddingEmitter.on(channelKey, listener);
  return () => {
    weddingEmitter.off(channelKey, listener);
  };
}

export interface EmitWeddingEventInput {
  agencyId: string;
  weddingId: string;
  eventName: string;
  audience: 'planner' | 'host' | 'all' | 'household';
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
  weddingEmitter.emit(`wed:${input.weddingId}:planner`, payload);
  if (input.audience === 'host' || input.audience === 'all') {
    weddingEmitter.emit(`wed:${input.weddingId}:host`, payload);
  }
  if (input.audience === 'all') {
    weddingEmitter.emit(`wed:${input.weddingId}:guests_public`, payload);
  } else if (input.audience === 'household' && input.householdId) {
    weddingEmitter.emit(`wed:${input.weddingId}:household:${input.householdId}`, payload);
  }

  // 3. Optional Pusher fan-out when configured
  if (weddingPusher) {
    try {
      const channels: string[] = [`wedding-${input.weddingId}-planner`];
      if (input.audience === 'host' || input.audience === 'all') {
        channels.push(`wedding-${input.weddingId}-host`);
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
