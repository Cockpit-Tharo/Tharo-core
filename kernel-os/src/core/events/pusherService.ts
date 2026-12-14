import Pusher from 'pusher';
import { emitTenantEvent } from './realtimeEventHub';
import { invalidateSuggestionsTelemetryCache } from '../suggestions/suggestionsCache';
import { dispatchOutboundWebhooksForEvent, SUBSCRIBABLE_WEBHOOK_EVENTS } from '../webhook/outboundWebhookService';

const ALLOWED_OUTBOUND_WEBHOOK_EVENTS = new Set<string>(SUBSCRIBABLE_WEBHOOK_EVENTS);
const PUSHER_HIGH_FREQ_SKIP_EVENTS = new Set<string>([
  'campaign:progress',
  'message:status_updated',
]);
const PUSHER_MAX_PAYLOAD_BYTES = 1800;

let cachedPusherInstance: Pusher | null = null;
let cachedPusherConfigKey = '';

export function trimPusherPayload(data: any): any {
  if (data === null || data === undefined) return data;
  try {
    const serialized = JSON.stringify(data);
    if (Buffer.byteLength(serialized, 'utf8') <= PUSHER_MAX_PAYLOAD_BYTES) {
      return data;
    }
    if (typeof data === 'object' && !Array.isArray(data)) {
      const compact: Record<string, any> = { truncated: true };
      const priorityKeys = [
        '_id',
        'id',
        'customerId',
        'conversationId',
        'messageId',
        'campaignId',
        'channelId',
        'phone',
        'status',
        'type',
        'timestamp',
      ];
      for (const k of priorityKeys) {
        if (data[k] !== undefined) compact[k] = data[k];
      }
      return compact;
    }
    return { truncated: true, preview: serialized.slice(0, 400) };
  } catch {
    return { truncated: true };
  }
}

export function isAllowedOutboundWebhookEvent(eventName: string): boolean {
  return ALLOWED_OUTBOUND_WEBHOOK_EVENTS.has(eventName);
}

function getPusherInstance(): Pusher | null {
  if (process.env.PUSHER_ENABLED !== 'true') {
    return null;
  }

  const appId = (process.env.PUSHER_APP_ID || '').trim();
  const key = (process.env.PUSHER_KEY || '').trim();
  const secret = (process.env.PUSHER_SECRET || '').trim();
  const cluster = (process.env.PUSHER_CLUSTER || 'ap2').trim() || 'ap2';

  if (!appId || !key || !secret) {
    return null;
  }

  const configKey = `${appId}:${key}:${secret}:${cluster}`;
  if (!cachedPusherInstance || cachedPusherConfigKey !== configKey) {
    cachedPusherInstance = new Pusher({
      appId,
      key,
      secret,
      cluster,
      useTLS: true,
      timeout: 2500
    });
    cachedPusherConfigKey = configKey;
  }

  return cachedPusherInstance;
}

/**
 * Broadcasts real-time events to the frontend dashboard via SSE (and optionally Pusher
 * when PUSHER_ENABLED=true).
 */
export async function broadcastRealtimeEvent(tenantId: string, eventName: string, data: any) {
  if (eventName !== 'presence:viewing') {
    invalidateSuggestionsTelemetryCache(tenantId);
  }
  // Always fan out immediately to local SSE subscribers (works zero-config locally & in single-node prod)
  emitTenantEvent(tenantId, eventName, data);

  // Non-blocking outbound webhook fan-out strictly for whitelisted external webhook events
  if (isAllowedOutboundWebhookEvent(eventName)) {
    void dispatchOutboundWebhooksForEvent(tenantId, eventName, data).catch((err) => {
      console.warn(`[Outbound Webhook Dispatch Error] ${eventName}:`, err?.message || err);
    });
  }

  const pusher = getPusherInstance();
  if (!pusher) {
    if (process.env.NODE_ENV === 'development') {
      console.log(`[Pusher Dev Mock] Channel: tenant-${tenantId} | Event: ${eventName}`);
    }
    return;
  }

  if (
    PUSHER_HIGH_FREQ_SKIP_EVENTS.has(eventName) &&
    process.env.PUSHER_INCLUDE_HIGH_FREQ !== 'true'
  ) {
    return;
  }

  const channelName = `tenant-${tenantId}`;
  const trimmedData = trimPusherPayload(data);
  void pusher.trigger(channelName, eventName, trimmedData).catch((err: any) => {
    console.error(`[Pusher Error] Failed to trigger event ${eventName}:`, err?.message || err);
  });
}
