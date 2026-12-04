import axios from 'axios';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { OutboundWebhook, IOutboundWebhook } from '../dev/DeveloperCredential';

export const SUBSCRIBABLE_WEBHOOK_EVENTS = [
  'message:new',
  'message:status_updated',
  'customer:sla_breached',
  'customer:updated',
  'flow:submitted',
  'group:created',
  'group:message',
  'campaign:completed',
] as const;

interface CachedWebhookList {
  expiresAt: number;
  items: Array<Pick<IOutboundWebhook, '_id' | 'url' | 'secret' | 'events'>>;
}

const webhookCache = new Map<string, CachedWebhookList>();
const CACHE_TTL_MS = 15_000;

export function invalidateOutboundWebhookCache(tenantId: string) {
  webhookCache.delete(tenantId);
}

function isSafeWebhookUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    return true;
  } catch {
    return false;
  }
}

async function deliverSingleWebhook(
  hook: Pick<IOutboundWebhook, '_id' | 'url' | 'secret'>,
  tenantId: string,
  eventName: string,
  data: any
): Promise<{ ok: boolean; statusCode?: number; durationMs: number; error?: string }> {
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  const payload = {
    id: `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    event: eventName,
    tenantId,
    timestamp,
    data,
  };
  const bodyStr = JSON.stringify(payload);
  const sig = crypto.createHmac('sha256', hook.secret).update(bodyStr).digest('hex');

  try {
    const res = await axios.post(hook.url, bodyStr, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Tharo-OS-Webhooks/1.0',
        'X-Tharo-Event': eventName,
        'X-Tharo-Timestamp': timestamp,
        'X-Tharo-Signature': `sha256=${sig}`,
      },
      timeout: 5000,
      validateStatus: () => true,
    });
    const durationMs = Date.now() - startedAt;
    const ok = res.status >= 200 && res.status < 300;
    const error = ok ? undefined : `HTTP ${res.status}`;

    await OutboundWebhook.updateOne(
      { _id: hook._id },
      {
        $set: {
          lastStatusCode: res.status,
          lastTriggeredAt: new Date(),
          lastError: error || '',
          ...(ok ? { failureCount: 0 } : {}),
        },
        ...(ok ? {} : { $inc: { failureCount: 1 } }),
        $push: {
          deliveries: {
            $each: [{ eventName, statusCode: res.status, ok, durationMs, error, deliveredAt: new Date() }],
            $slice: -20,
          },
        },
      }
    ).catch(() => {});

    return { ok, statusCode: res.status, durationMs, error };
  } catch (err: any) {
    const durationMs = Date.now() - startedAt;
    const error = err?.message || 'Webhook delivery failed';

    await OutboundWebhook.updateOne(
      { _id: hook._id },
      {
        $set: {
          lastTriggeredAt: new Date(),
          lastError: error,
        },
        $inc: { failureCount: 1 },
        $push: {
          deliveries: {
            $each: [{ eventName, ok: false, durationMs, error, deliveredAt: new Date() }],
            $slice: -20,
          },
        },
      }
    ).catch(() => {});

    return { ok: false, durationMs, error };
  }
}

export async function dispatchOutboundWebhooksForEvent(
  tenantId: string,
  eventName: string,
  data: any
): Promise<void> {
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) return;
  if (mongoose.connection.readyState !== 1) return;

  const now = Date.now();
  let cached = webhookCache.get(tenantId);
  if (!cached || cached.expiresAt <= now) {
    const docs = await OutboundWebhook.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      enabled: true,
    })
      .select('_id url secret events')
      .lean();
    cached = {
      expiresAt: now + CACHE_TTL_MS,
      items: docs as any,
    };
    webhookCache.set(tenantId, cached);
  }

  if (cached.items.length === 0) return;

  const matching = cached.items.filter(
    (h) => Array.isArray(h.events) && (h.events.includes('*') || h.events.includes(eventName))
  );
  if (matching.length === 0) return;

  await Promise.all(
    matching
      .filter((h) => isSafeWebhookUrl(h.url))
      .map((h) => deliverSingleWebhook(h, tenantId, eventName, data))
  );
}

export async function sendTestWebhook(webhookId: string, tenantId: string) {
  const hook = await OutboundWebhook.findOne({
    _id: new mongoose.Types.ObjectId(webhookId),
    tenantId: new mongoose.Types.ObjectId(tenantId),
  }).lean();
  if (!hook) throw new Error('Outbound webhook not found.');
  if (!isSafeWebhookUrl((hook as any).url)) {
    throw new Error('Webhook URL must use http:// or https://.');
  }

  return deliverSingleWebhook(hook as any, tenantId, 'webhook:test', {
    message: 'Tharo OS outbound webhook verification ping',
    webhookId,
  });
}
