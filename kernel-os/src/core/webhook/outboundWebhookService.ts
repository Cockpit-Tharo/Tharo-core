import { safeAxiosRequest } from '../security/safeHttpClient';
import { decryptSecret } from '../security/secretCrypto';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { OutboundWebhook } from '../dev/DeveloperCredential';
import Tenant, { WebhookHttpMethod, WebhookPayloadFormat } from '../tenant/Tenant';
import { isSafeExternalWebhookUrl, assertSafeWebhookDns } from '../automation/workflowValidator';

export const SUBSCRIBABLE_WEBHOOK_EVENTS = [
  'message:new',
  'message:status_updated',
  'message:reaction',
  'customer:created',
  'customer:updated',
  'customer:assigned',
  'customer:sla_breached',
  'flow:submitted',
  'group:created',
  'group:updated',
  'group:deleted',
  'group:message',
  'campaign:completed',
  'template:status_updated',
  'template:category_updated',
  'channel:quality_updated',
  'agent:status_changed',
  'sla:reassigned',
  'cx:risk_flagged',
  'call:completed',
  'CALL_ENDED',
  'CALL_TRANSCRIPTION',
  'CONVERSATION_COST_DEDUCTED',
  'ADD_TAG',
  'REMOVE_TAG',
  'UPDATE_CUSTOMER_CUSTOM_FIELD',
  'note:created',
  'note:updated',
  'note:deleted',
  'GROUP_PARTICIPANT_JOINED',
  'GROUP_PARTICIPANT_LEFT',
  'CUSTOM_EVENT_FIRED',
] as const;

export const MAX_ACTIVE_WEBHOOKS_PER_EVENT = 5;
const MAX_DELIVERY_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 250;

export interface NormalizedWebhookTarget {
  _id: string;
  url: string;
  secret: string;
  events: string[];
  enabled: boolean;
  httpMethod: WebhookHttpMethod;
  payloadFormat: WebhookPayloadFormat;
  customHeaders: Record<string, string>;
  queryParams: Record<string, string>;
}

interface CachedWebhookList {
  expiresAt: number;
  items: NormalizedWebhookTarget[];
}

const webhookCache = new Map<string, CachedWebhookList>();
const CACHE_TTL_MS = 15_000;

export function invalidateOutboundWebhookCache(tenantId: string) {
  webhookCache.delete(tenantId);
}

export function isSafeWebhookUrl(rawUrl: string): boolean {
  return isSafeExternalWebhookUrl(rawUrl);
}

export function normalizeWebhookMethod(raw: unknown): WebhookHttpMethod {
  const upper = String(raw || 'POST').trim().toUpperCase();
  if (upper === 'GET' || upper === 'PUT' || upper === 'PATCH' || upper === 'DELETE') {
    return upper;
  }
  return 'POST';
}

export function normalizeWebhookPayloadFormat(raw: unknown): WebhookPayloadFormat {
  const upper = String(raw || 'JSON').trim().toUpperCase();
  return upper === 'FORM_DATA' ? 'FORM_DATA' : 'JSON';
}

export function sanitizeStringRecord(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = raw instanceof Map ? Array.from(raw.entries()) : Object.entries(raw);
  const out: Record<string, string> = {};
  for (const [k, v] of entries) {
    const key = String(k || '').trim();
    if (!key || v === undefined || v === null) continue;
    out[key.slice(0, 128)] = String(v).slice(0, 1024);
  }
  return out;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function buildWebhookUrl(
  rawUrl: string,
  queryParams: Record<string, string>,
  extraGetParams?: Record<string, string>
): string {
  const parsed = new URL(rawUrl);
  for (const [k, v] of Object.entries(queryParams)) {
    parsed.searchParams.set(k, v);
  }
  if (extraGetParams) {
    for (const [k, v] of Object.entries(extraGetParams)) {
      if (!parsed.searchParams.has(k)) {
        parsed.searchParams.set(k, v);
      }
    }
  }
  return parsed.toString();
}

async function persistWebhookDeliveryStats(
  hookId: string,
  tenantId: string,
  eventName: string,
  stats: { ok: boolean; statusCode?: number; durationMs: number; error?: string }
): Promise<void> {
  const now = new Date();
  const tasks: Promise<any>[] = [];

  if (mongoose.Types.ObjectId.isValid(hookId)) {
    tasks.push(
      OutboundWebhook.updateOne(
        { _id: new mongoose.Types.ObjectId(hookId) },
        {
          $set: {
            ...(stats.statusCode !== undefined ? { lastStatusCode: stats.statusCode } : {}),
            lastTriggeredAt: now,
            lastError: stats.error || '',
            ...(stats.ok ? { failureCount: 0 } : {}),
          },
          ...(stats.ok ? {} : { $inc: { failureCount: 1 } }),
          $push: {
            deliveries: {
              $each: [
                {
                  eventName,
                  ...(stats.statusCode !== undefined ? { statusCode: stats.statusCode } : {}),
                  ok: stats.ok,
                  durationMs: stats.durationMs,
                  error: stats.error,
                  deliveredAt: now,
                },
              ],
              $slice: -20,
            },
          },
        }
      ).catch(() => {})
    );
  }

  if (mongoose.Types.ObjectId.isValid(tenantId)) {
    tasks.push(
      Tenant.updateOne(
        { _id: new mongoose.Types.ObjectId(tenantId), 'webhookEndpoints.id': hookId },
        {
          $set: {
            ...(stats.statusCode !== undefined
              ? { 'webhookEndpoints.$.lastStatusCode': stats.statusCode }
              : {}),
            'webhookEndpoints.$.lastTriggeredAt': now,
            'webhookEndpoints.$.lastError': stats.error || '',
            ...(stats.ok ? { 'webhookEndpoints.$.failureCount': 0 } : {}),
          },
          ...(stats.ok ? {} : { $inc: { 'webhookEndpoints.$.failureCount': 1 } }),
        }
      ).catch(() => {})
    );
  }

  await Promise.all(tasks);
}

async function deliverSingleWebhook(
  hook: NormalizedWebhookTarget,
  tenantId: string,
  eventName: string,
  data: any
): Promise<{ ok: boolean; statusCode?: number; durationMs: number; error?: string; attempts: number }> {
  const startedAt = Date.now();
  const timestamp = new Date().toISOString();
  const payload = {
    id: `evt_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    event: eventName,
    tenantId,
    timestamp,
    data,
  };

  const method = normalizeWebhookMethod(hook.httpMethod);
  const payloadFormat = normalizeWebhookPayloadFormat(hook.payloadFormat);
  const customHeaders = sanitizeStringRecord(hook.customHeaders);
  const queryParams = sanitizeStringRecord(hook.queryParams);

  const jsonBodyStr = JSON.stringify(payload);
  let requestData: string | undefined;
  let signatureBody = jsonBodyStr;
  let defaultContentType = 'application/json';

  if (method === 'GET') {
    requestData = undefined;
  } else if (payloadFormat === 'FORM_DATA') {
    const formParams = new URLSearchParams({
      id: payload.id,
      event: eventName,
      tenantId,
      timestamp,
      data: JSON.stringify(data ?? {}),
    });
    requestData = formParams.toString();
    signatureBody = requestData;
    defaultContentType = 'application/x-www-form-urlencoded';
  } else {
    requestData = jsonBodyStr;
  }

  const targetUrl = buildWebhookUrl(
    hook.url,
    queryParams,
    method === 'GET'
      ? {
          id: payload.id,
          event: eventName,
          tenantId,
          timestamp,
          ...(payloadFormat === 'FORM_DATA' ? { data: JSON.stringify(data ?? {}) } : {}),
        }
      : undefined
  );

  const sig = crypto.createHmac('sha256', decryptSecret(hook.secret) || '').update(signatureBody).digest('hex');
  const headers: Record<string, string> = {
    ...customHeaders,
    ...(method !== 'GET' && !Object.keys(customHeaders).some((k) => k.toLowerCase() === 'content-type')
      ? { 'Content-Type': defaultContentType }
      : {}),
    'User-Agent': 'Tharo-OS-Webhooks/1.0',
    'X-Tharo-Event': eventName,
    'X-Tharo-Timestamp': timestamp,
    'X-Tharo-Signature': `sha256=${sig}`,
  };

  let lastStatusCode: number | undefined;
  let lastError: string | undefined;
  let ok = false;
  let attempts = 0;

  if (!isSafeWebhookUrl(targetUrl)) {
    const errMsg = 'Blocked unsafe or private webhook URL.';
    await persistWebhookDeliveryStats(hook._id, tenantId, eventName, {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: errMsg,
    });
    return { ok: false, durationMs: Date.now() - startedAt, error: errMsg, attempts: 0 };
  }

  try {
    await assertSafeWebhookDns(targetUrl);
  } catch (dnsErr: any) {
    const errMsg = dnsErr?.message || 'Blocked unsafe webhook destination host.';
    await persistWebhookDeliveryStats(hook._id, tenantId, eventName, {
      ok: false,
      durationMs: Date.now() - startedAt,
      error: errMsg,
    });
    return { ok: false, durationMs: Date.now() - startedAt, error: errMsg, attempts: 0 };
  }

  for (let attempt = 1; attempt <= MAX_DELIVERY_ATTEMPTS; attempt++) {
    attempts = attempt;
    try {
      const res = await safeAxiosRequest(targetUrl, {
        method,
        ...(requestData !== undefined ? { data: requestData } : {}),
        headers,
        timeout: 8000,
        allowHttp: process.env.NODE_ENV !== 'production',
        validateStatus: () => true,
      });

      lastStatusCode = res.status;
      if (res.status >= 200 && res.status < 300) {
        ok = true;
        lastError = undefined;
        break;
      }

      lastError = `HTTP ${res.status}`;
      // Retry only on 5xx server failures; do not retry 4xx client errors
      if (res.status < 500) {
        break;
      }
    } catch (err: any) {
      lastError = err?.message || 'Webhook delivery failed';
    }

    if (attempt < MAX_DELIVERY_ATTEMPTS) {
      const backoffMs = BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1);
      await sleep(backoffMs);
    }
  }

  const durationMs = Date.now() - startedAt;
  await persistWebhookDeliveryStats(hook._id, tenantId, eventName, {
    ok,
    statusCode: lastStatusCode,
    durationMs,
    error: lastError,
  });

  return { ok, statusCode: lastStatusCode, durationMs, error: lastError, attempts };
}

function mergeNormalizedWebhooks(
  outboundDocs: any[],
  tenantEndpoints: any[]
): NormalizedWebhookTarget[] {
  const byId = new Map<string, NormalizedWebhookTarget>();

  for (const doc of outboundDocs) {
    const id = String(doc._id);
    byId.set(id, {
      _id: id,
      url: String(doc.url || ''),
      secret: String(doc.secret || ''),
      events: Array.isArray(doc.events) ? doc.events.map(String) : [],
      enabled: doc.enabled !== false,
      httpMethod: 'POST',
      payloadFormat: 'JSON',
      customHeaders: {},
      queryParams: {},
    });
  }

  for (const ep of tenantEndpoints) {
    if (!ep || !ep.url) continue;
    const id = String(ep.id || ep._id || '');
    if (!id) continue;
    const prev = byId.get(id);
    byId.set(id, {
      _id: id,
      url: String(ep.url || prev?.url || ''),
      secret: String(ep.secret || prev?.secret || ''),
      events: Array.isArray(ep.events) ? ep.events.map(String) : prev?.events || [],
      enabled: ep.enabled !== false,
      httpMethod: normalizeWebhookMethod(ep.httpMethod || prev?.httpMethod),
      payloadFormat: normalizeWebhookPayloadFormat(ep.payloadFormat || prev?.payloadFormat),
      customHeaders: sanitizeStringRecord(ep.customHeaders ?? prev?.customHeaders),
      queryParams: sanitizeStringRecord(ep.queryParams ?? prev?.queryParams),
    });
  }

  return Array.from(byId.values()).filter((h) => h.enabled);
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
    const tId = new mongoose.Types.ObjectId(tenantId);
    const [docs, tenantDoc] = await Promise.all([
      OutboundWebhook.find({
        tenantId: tId,
        enabled: true,
      })
        .select('_id url secret events enabled')
        .lean(),
      Tenant.findById(tId).select('webhookEndpoints').lean(),
    ]);
    const items = mergeNormalizedWebhooks(docs, (tenantDoc as any)?.webhookEndpoints || []);
    cached = {
      expiresAt: now + CACHE_TTL_MS,
      items,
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

/**
 * Backward-compatible alias for dispatching outbound webhooks for a tenant event.
 */
export async function dispatchOutboundWebhook(
  tenantId: string,
  eventName: string,
  payload: any
): Promise<void> {
  return dispatchOutboundWebhooksForEvent(tenantId, eventName, payload);
}

export async function sendTestWebhook(webhookId: string, tenantId: string) {
  const tId = new mongoose.Types.ObjectId(tenantId);
  const [hookDoc, tenantDoc] = await Promise.all([
    mongoose.Types.ObjectId.isValid(webhookId)
      ? OutboundWebhook.findOne({
          _id: new mongoose.Types.ObjectId(webhookId),
          tenantId: tId,
        }).lean()
      : Promise.resolve(null),
    Tenant.findById(tId).select('webhookEndpoints').lean(),
  ]);

  const tenantEp = ((tenantDoc as any)?.webhookEndpoints || []).find(
    (ep: any) => String(ep.id) === String(webhookId)
  );

  if (!hookDoc && !tenantEp) throw new Error('Outbound webhook not found.');

  const merged: NormalizedWebhookTarget = {
    _id: String((hookDoc as any)?._id || tenantEp?.id || webhookId),
    url: String(tenantEp?.url || (hookDoc as any)?.url || ''),
    secret: String(tenantEp?.secret || (hookDoc as any)?.secret || ''),
    events: Array.isArray(tenantEp?.events)
      ? tenantEp.events.map(String)
      : Array.isArray((hookDoc as any)?.events)
      ? (hookDoc as any).events.map(String)
      : [],
    enabled: tenantEp ? tenantEp.enabled !== false : (hookDoc as any)?.enabled !== false,
    httpMethod: normalizeWebhookMethod(tenantEp?.httpMethod),
    payloadFormat: normalizeWebhookPayloadFormat(tenantEp?.payloadFormat),
    customHeaders: sanitizeStringRecord(tenantEp?.customHeaders),
    queryParams: sanitizeStringRecord(tenantEp?.queryParams),
  };

  if (!isSafeWebhookUrl(merged.url)) {
    throw new Error('Blocked unsafe or private webhook URL. Only public http:// or https:// endpoints are permitted.');
  }
  await assertSafeWebhookDns(merged.url);

  return deliverSingleWebhook(merged, tenantId, 'webhook:test', {
    message: 'Tharo OS outbound webhook verification ping',
    webhookId,
  });
}
