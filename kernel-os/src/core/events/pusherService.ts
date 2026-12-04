import Pusher from 'pusher';
import { emitTenantEvent } from './realtimeEventHub';
import { dispatchOutboundWebhooksForEvent } from '../webhook/outboundWebhookService';

const PUSHER_APP_ID = process.env.PUSHER_APP_ID || '';
const PUSHER_KEY = process.env.PUSHER_KEY || '';
const PUSHER_SECRET = process.env.PUSHER_SECRET || '';
const PUSHER_CLUSTER = process.env.PUSHER_CLUSTER || 'ap2';

let pusherInstance: Pusher | null = null;

if (PUSHER_APP_ID && PUSHER_KEY && PUSHER_SECRET) {
  pusherInstance = new Pusher({
    appId: PUSHER_APP_ID,
    key: PUSHER_KEY,
    secret: PUSHER_SECRET,
    cluster: PUSHER_CLUSTER,
    useTLS: true
  });
}

/**
 * Broadcasts real-time events to the frontend dashboard.
 * Eliminates 3-second unindexed polling, saving CPU and DB load.
 * Free tier provides 200,000 events per day.
 */
export async function broadcastRealtimeEvent(tenantId: string, eventName: string, data: any) {
  // Always fan out immediately to local SSE subscribers (works zero-config locally & in single-node prod)
  emitTenantEvent(tenantId, eventName, data);

  // Non-blocking outbound webhook fan-out for external CRM/ERP subscribers
  void dispatchOutboundWebhooksForEvent(tenantId, eventName, data).catch((err) => {
    console.warn(`[Outbound Webhook Dispatch Error] ${eventName}:`, err?.message || err);
  });

  if (!pusherInstance) {
    // If running in development without Pusher keys, log and pass gracefully
    console.log(`[Pusher Dev Mock] Channel: tenant-${tenantId} | Event: ${eventName}`);
    return;
  }

  try {
    const channelName = `tenant-${tenantId}`;
    await pusherInstance.trigger(channelName, eventName, data);
  } catch (err: any) {
    console.error(`[Pusher Error] Failed to trigger event ${eventName}:`, err.message);
  }
}
