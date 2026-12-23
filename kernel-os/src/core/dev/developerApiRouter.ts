import { Router, Request, Response, NextFunction } from 'express';
import axios from 'axios';
import crypto from 'crypto';
import mongoose from 'mongoose';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant, { invalidateTenantCache, IWhatsAppChannel, isCoexConnectionMode } from '../tenant/Tenant';
import { getSubscriptionLapseReason, isWorkspaceBillingActive } from '../billing/subscriptionGuard';
import Customer from '../messaging/Customer';
import Message from '../messaging/Message';
import WhatsAppGroup from '../messaging/WhatsAppGroup';
import WhatsAppFlow from '../messaging/WhatsAppFlow';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { resolveChannelAccessToken } from '../security/secretCrypto';
import {
  dispatchWhatsAppTypingIndicator,
  uploadWhatsAppMedia,
  validateLocationPayload,
} from '../messaging/mediaAndTypingHelper';
import { fireCustomEvent } from '../automation/workflowEngine';
import { createTenantCustomEvent, listTenantCustomEvents } from '../automation/workflowRouter';
import {
  addBroadcastGroupMembers,
  createBroadcastGroup,
  deleteBroadcastGroup,
  getBroadcastGroupById,
  listBroadcastGroups,
  removeBroadcastGroupMembers,
  updateBroadcastGroup,
  updateBroadcastGroupAccess,
} from '../campaign/broadcastService';
import { generateGroupAiSummary } from '../messaging/groupRouter';
import { generateChatAiSummary } from '../ai/aiCopilotService';
import { CreditExhaustedError } from '../wallet/walletService';
import { SystemEventLog, systemLogService } from '../logging';
import {
  DeveloperApiKey,
  DeveloperApiScope,
  OutboundWebhook,
} from './DeveloperCredential';
import {
  SUBSCRIBABLE_WEBHOOK_EVENTS,
  MAX_ACTIVE_WEBHOOKS_PER_EVENT,
  invalidateOutboundWebhookCache,
  normalizeWebhookMethod,
  normalizeWebhookPayloadFormat,
  sanitizeStringRecord,
  sendTestWebhook,
} from '../webhook/outboundWebhookService';
import { runSlaBreachScan } from '../queue/dispatchEngine';

function resolveTenantId(req: Request): string {
  if (req.user?.role === 'SUPER_ADMIN') {
    const requested =
      (req.query?.tenantId as string) ||
      (req.body?.tenantId as string) ||
      (req.headers?.['x-tenant-id'] as string);
    if (requested && mongoose.Types.ObjectId.isValid(requested)) return requested;
  }
  return req.user?.tenantId || '';
}

function hashApiKey(rawKey: string): string {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

const VALID_WEBHOOK_METHODS = ['POST', 'GET', 'PUT', 'PATCH', 'DELETE'] as const;
const VALID_WEBHOOK_FORMATS = ['JSON', 'FORM_DATA'] as const;

const META_GRAPH_VERSION = (process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0';
const VALID_WA_PROFILE_VERTICALS = [
  'UNDEFINED',
  'OTHER',
  'AUTO',
  'BEAUTY',
  'APPAREL',
  'EDU',
  'ENTERTAIN',
  'EVENT_PLAN',
  'FINANCE',
  'GROCERY',
  'GOVT',
  'HOTEL',
  'HEALTH',
  'NONPROFIT',
  'PROF_SERVICES',
  'RETAIL',
  'TRAVEL',
  'RESTAURANT',
  'NOT_A_BIZ',
  'REAL_ESTATE',
] as const;

const UpdateOrgBusinessProfileSchema = z.object({
  about: z.string().max(139).optional(),
  address: z.string().max(256).optional(),
  description: z.string().max(512).optional(),
  email: z.union([z.string().email().max(128), z.literal('')]).optional(),
  vertical: z.string().max(40).optional(),
  websites: z.array(z.string().max(256)).max(2).optional(),
  profilePictureUrl: z.union([z.string().url().max(512), z.literal('')]).optional(),
  profilePictureHandle: z.string().max(512).optional(),
});

function isLiveMetaToken(token?: string): boolean {
  const t = String(token || '').trim();
  return Boolean(
    t &&
      t.length > 15 &&
      !t.startsWith('mock_') &&
      !t.startsWith('sandbox_') &&
      !t.startsWith('demo_') &&
      t !== 'mock_channel_token'
  );
}

async function fetchMetaChannelBusinessProfile(channel: IWhatsAppChannel): Promise<{
  profile: NonNullable<IWhatsAppChannel['businessProfile']>;
  syncedFromMeta: boolean;
}> {
  const cached = {
    about: channel.businessProfile?.about || '',
    address: channel.businessProfile?.address || '',
    description: channel.businessProfile?.description || '',
    email: channel.businessProfile?.email || '',
    vertical: channel.businessProfile?.vertical || 'OTHER',
    websites: Array.isArray(channel.businessProfile?.websites) ? channel.businessProfile!.websites : [],
    profilePictureUrl: channel.businessProfile?.profilePictureUrl || '',
    updatedAt: channel.businessProfile?.updatedAt,
  };

  const chToken = resolveChannelAccessToken(channel);
  if (!isLiveMetaToken(chToken) || !channel.phoneNumberId) {
    return { profile: cached, syncedFromMeta: false };
  }

  try {
    const graphRes = await axios.get(
      `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(channel.phoneNumberId)}/whatsapp_business_profile`,
      {
        params: { fields: 'about,address,description,email,profile_picture_url,websites,vertical' },
        headers: { Authorization: `Bearer ${chToken}` },
        timeout: 8000,
      }
    );
    const metaData = graphRes.data?.data?.[0];
    if (metaData) {
      return {
        syncedFromMeta: true,
        profile: {
          about: metaData.about ?? cached.about,
          address: metaData.address ?? cached.address,
          description: metaData.description ?? cached.description,
          email: metaData.email ?? cached.email,
          vertical: metaData.vertical ?? cached.vertical,
          websites: Array.isArray(metaData.websites) ? metaData.websites : cached.websites,
          profilePictureUrl: metaData.profile_picture_url ?? cached.profilePictureUrl,
          updatedAt: new Date(),
        },
      };
    }
  } catch (err: any) {
    console.warn(`[Org Channel Profile] Meta fetch fallback for ${channel.channelId}:`, err?.response?.data?.error?.message || err.message);
  }

  return { profile: cached, syncedFromMeta: false };
}

import { assertSafeOutboundUrlSyntax } from '../security/safeHttpClient';
import { decryptSecret, encryptSecret } from '../security/secretCrypto';

function maskWebhookSecret(storedOrPlain?: string | null): string {
  const plain = decryptSecret(storedOrPlain);
  if (!plain) return '';
  if (plain.length <= 6) return '••••••';
  return `${plain.slice(0, 6)}••••${plain.slice(-4)}`;
}

function validateWebhookUrl(rawUrl: string): string | null {
  try {
    assertSafeOutboundUrlSyntax(rawUrl, {
      allowHttp: process.env.NODE_ENV !== 'production',
    });
    return null;
  } catch (err: any) {
    return err?.message || 'Please enter a valid public webhook URL.';
  }
}

async function listMergedTenantWebhooks(tenantId: string) {
  const tId = new mongoose.Types.ObjectId(tenantId);
  const [outboundDocs, tenantDoc] = await Promise.all([
    OutboundWebhook.find({ tenantId: tId }).sort({ createdAt: -1 }).lean(),
    Tenant.findById(tId).select('webhookEndpoints').lean(),
  ]);

  const tenantEpById = new Map<string, any>();
  for (const ep of ((tenantDoc as any)?.webhookEndpoints || []) as any[]) {
    if (ep?.id) tenantEpById.set(String(ep.id), ep);
  }

  const seenIds = new Set<string>();
  const merged: any[] = [];

  for (const doc of outboundDocs as any[]) {
    const id = String(doc._id);
    seenIds.add(id);
    const ep = tenantEpById.get(id);
    const maskedSecret = maskWebhookSecret(doc.secret);
    merged.push({
      ...doc,
      id,
      secret: maskedSecret,
      secretMasked: maskedSecret,
      hasSecret: Boolean(decryptSecret(doc.secret)),
      httpMethod: normalizeWebhookMethod(ep?.httpMethod),
      payloadFormat: normalizeWebhookPayloadFormat(ep?.payloadFormat),
      customHeaders: sanitizeStringRecord(ep?.customHeaders),
      queryParams: sanitizeStringRecord(ep?.queryParams),
      enabled: ep ? ep.enabled !== false : doc.enabled !== false,
    });
  }

  for (const ep of ((tenantDoc as any)?.webhookEndpoints || []) as any[]) {
    const id = String(ep?.id || '');
    if (!id || seenIds.has(id)) continue;
    const maskedSecret = maskWebhookSecret(ep.secret);
    merged.push({
      _id: id,
      id,
      tenantId,
      name: ep.name,
      url: ep.url,
      secret: maskedSecret,
      secretMasked: maskedSecret,
      hasSecret: Boolean(decryptSecret(ep.secret)),
      events: Array.isArray(ep.events) ? ep.events : [],
      enabled: ep.enabled !== false,
      httpMethod: normalizeWebhookMethod(ep.httpMethod),
      payloadFormat: normalizeWebhookPayloadFormat(ep.payloadFormat),
      customHeaders: sanitizeStringRecord(ep.customHeaders),
      queryParams: sanitizeStringRecord(ep.queryParams),
      lastStatusCode: ep.lastStatusCode,
      lastTriggeredAt: ep.lastTriggeredAt,
      lastError: ep.lastError,
      failureCount: ep.failureCount || 0,
      deliveries: [],
      createdAt: ep.createdAt,
      updatedAt: ep.updatedAt,
    });
  }

  return merged;
}

async function checkActiveWebhookLimit(
  tenantId: string,
  events: string[],
  enabled: boolean,
  excludeHookId?: string
): Promise<string | null> {
  if (!enabled) return null;
  const existing = await listMergedTenantWebhooks(tenantId);
  const activeHooks = existing.filter(
    (h) => h.enabled !== false && (!excludeHookId || String(h._id || h.id) !== String(excludeHookId))
  );

  const countMatching = (ev: string) =>
    activeHooks.filter((h) => Array.isArray(h.events) && (h.events.includes('*') || h.events.includes(ev))).length;

  if (events.includes('*')) {
    const allKnownEvents = new Set<string>([...SUBSCRIBABLE_WEBHOOK_EVENTS]);
    for (const h of activeHooks) {
      for (const e of h.events || []) {
        if (e !== '*') allKnownEvents.add(String(e));
      }
    }
    for (const ev of allKnownEvents) {
      if (countMatching(ev) >= MAX_ACTIVE_WEBHOOKS_PER_EVENT) {
        return `Maximum ${MAX_ACTIVE_WEBHOOKS_PER_EVENT} active webhook URLs allowed per event rule (${ev}).`;
      }
    }
    return null;
  }

  for (const ev of events) {
    if (countMatching(ev) >= MAX_ACTIVE_WEBHOOKS_PER_EVENT) {
      return `Maximum ${MAX_ACTIVE_WEBHOOKS_PER_EVENT} active webhook URLs allowed per event rule (${ev}).`;
    }
  }
  return null;
}

function parseWebhookConfigOptions(body: any, isCreate: boolean): {
  error?: string;
  httpMethod?: 'POST' | 'GET' | 'PUT' | 'PATCH' | 'DELETE';
  payloadFormat?: 'JSON' | 'FORM_DATA';
  customHeaders?: Record<string, string>;
  queryParams?: Record<string, string>;
} {
  let httpMethod: 'POST' | 'GET' | 'PUT' | 'PATCH' | 'DELETE' | undefined;
  if (body?.httpMethod !== undefined) {
    const upper = String(body.httpMethod).trim().toUpperCase();
    if (!VALID_WEBHOOK_METHODS.includes(upper as any)) {
      return { error: `Invalid httpMethod "${body.httpMethod}". Allowed: ${VALID_WEBHOOK_METHODS.join(', ')}.` };
    }
    httpMethod = upper as any;
  } else if (isCreate) {
    httpMethod = 'POST';
  }

  let payloadFormat: 'JSON' | 'FORM_DATA' | undefined;
  if (body?.payloadFormat !== undefined) {
    const upper = String(body.payloadFormat).trim().toUpperCase();
    if (!VALID_WEBHOOK_FORMATS.includes(upper as any)) {
      return { error: `Invalid payloadFormat "${body.payloadFormat}". Allowed: JSON, FORM_DATA.` };
    }
    payloadFormat = upper as any;
  } else if (isCreate) {
    payloadFormat = 'JSON';
  }

  let customHeaders: Record<string, string> | undefined;
  if (body?.customHeaders !== undefined) {
    if (typeof body.customHeaders !== 'object' || Array.isArray(body.customHeaders) || body.customHeaders === null) {
      return { error: 'customHeaders must be a key-value object.' };
    }
    customHeaders = sanitizeStringRecord(body.customHeaders);
  } else if (isCreate) {
    customHeaders = {};
  }

  let queryParams: Record<string, string> | undefined;
  if (body?.queryParams !== undefined) {
    if (typeof body.queryParams !== 'object' || Array.isArray(body.queryParams) || body.queryParams === null) {
      return { error: 'queryParams must be a key-value object.' };
    }
    queryParams = sanitizeStringRecord(body.queryParams);
  } else if (isCreate) {
    queryParams = {};
  }

  return { httpMethod, payloadFormat, customHeaders, queryParams };
}

async function createTenantWebhookHandler(tenantId: string, body: any) {
  const name = String(body?.name || '').trim().slice(0, 100);
  const url = String(body?.url || '').trim().slice(0, 500);
  if (!name || !url) {
    return { status: 400, payload: { error: 'Webhook name and target URL are required.' } };
  }
  const urlErr = validateWebhookUrl(url);
  if (urlErr) {
    return { status: 400, payload: { error: urlErr } };
  }

  const parsedOpts = parseWebhookConfigOptions(body, true);
  if (parsedOpts.error) {
    return { status: 400, payload: { error: parsedOpts.error } };
  }

  const events: string[] = Array.isArray(body?.events) && body.events.length > 0
    ? body.events.map((e: any) => String(e).trim()).filter(Boolean)
    : [...SUBSCRIBABLE_WEBHOOK_EVENTS];
  const enabled = body?.enabled !== false;

  const limitErr = await checkActiveWebhookLimit(tenantId, events, enabled);
  if (limitErr) {
    return { status: 400, payload: { error: limitErr } };
  }

  const secret = String(body?.secret || '').trim() || `whsec_${crypto.randomBytes(20).toString('hex')}`;
  const encryptedSecret = encryptSecret(secret);
  const tId = new mongoose.Types.ObjectId(tenantId);

  const hook = await OutboundWebhook.create({
    tenantId: tId,
    name,
    url,
    secret: encryptedSecret,
    events,
    enabled,
  });

  const now = new Date();
  const endpointConfig = {
    id: String(hook._id),
    name,
    url,
    secret: encryptedSecret,
    events,
    enabled,
    httpMethod: parsedOpts.httpMethod!,
    payloadFormat: parsedOpts.payloadFormat!,
    customHeaders: parsedOpts.customHeaders || {},
    queryParams: parsedOpts.queryParams || {},
    failureCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  await Tenant.updateOne(
    { _id: tId },
    { $push: { webhookEndpoints: endpointConfig } }
  );

  invalidateOutboundWebhookCache(tenantId);
  const hookObj = typeof (hook as any).toObject === 'function' ? (hook as any).toObject() : hook;
  return {
    status: 201,
    payload: {
      webhook: {
        ...hookObj,
        id: String(hook._id),
        secret,
        secretMasked: maskWebhookSecret(secret),
        hasSecret: true,
        httpMethod: endpointConfig.httpMethod,
        payloadFormat: endpointConfig.payloadFormat,
        customHeaders: endpointConfig.customHeaders,
        queryParams: endpointConfig.queryParams,
      },
    },
  };
}

async function updateTenantWebhookHandler(tenantId: string, webhookId: string, body: any) {
  const tId = new mongoose.Types.ObjectId(tenantId);
  const existingList = await listMergedTenantWebhooks(tenantId);
  const existing = existingList.find((h) => String(h._id || h.id) === String(webhookId));
  if (!existing) {
    return { status: 404, payload: { error: 'Webhook not found.' } };
  }

  const parsedOpts = parseWebhookConfigOptions(body, false);
  if (parsedOpts.error) {
    return { status: 400, payload: { error: parsedOpts.error } };
  }

  const patch: Record<string, any> = {};
  if (typeof body?.enabled === 'boolean') patch.enabled = body.enabled;
  if (typeof body?.name === 'string' && body.name.trim()) patch.name = body.name.trim().slice(0, 100);
  if (typeof body?.url === 'string' && body.url.trim()) {
    const nextUrl = body.url.trim().slice(0, 500);
    const urlErr = validateWebhookUrl(nextUrl);
    if (urlErr) return { status: 400, payload: { error: urlErr } };
    patch.url = nextUrl;
  }
  if (typeof body?.secret === 'string' && body.secret.trim()) patch.secret = body.secret.trim();
  if (Array.isArray(body?.events)) {
    const cleanedEvents = body.events.map((e: any) => String(e).trim()).filter(Boolean);
    if (cleanedEvents.length === 0) {
      return { status: 400, payload: { error: 'events array cannot be empty.' } };
    }
    patch.events = cleanedEvents;
  }

  const nextEnabled = patch.enabled !== undefined ? patch.enabled : existing.enabled !== false;
  const nextEvents = patch.events !== undefined ? patch.events : existing.events || [];
  const limitErr = await checkActiveWebhookLimit(tenantId, nextEvents, nextEnabled, String(webhookId));
  if (limitErr) {
    return { status: 400, payload: { error: limitErr } };
  }

  if (mongoose.Types.ObjectId.isValid(webhookId) && Object.keys(patch).length > 0) {
    await OutboundWebhook.updateOne(
      { _id: new mongoose.Types.ObjectId(webhookId), tenantId: tId },
      { $set: patch }
    );
  }

  const nextEndpoint = {
    id: String(webhookId),
    name: patch.name ?? existing.name,
    url: patch.url ?? existing.url,
    secret: patch.secret ?? existing.secret,
    events: nextEvents,
    enabled: nextEnabled,
    httpMethod: parsedOpts.httpMethod ?? existing.httpMethod ?? 'POST',
    payloadFormat: parsedOpts.payloadFormat ?? existing.payloadFormat ?? 'JSON',
    customHeaders: parsedOpts.customHeaders ?? existing.customHeaders ?? {},
    queryParams: parsedOpts.queryParams ?? existing.queryParams ?? {},
    lastStatusCode: existing.lastStatusCode,
    lastTriggeredAt: existing.lastTriggeredAt,
    lastError: existing.lastError,
    failureCount: existing.failureCount || 0,
    createdAt: existing.createdAt || new Date(),
    updatedAt: new Date(),
  };

  const epUpdateRes = await Tenant.updateOne(
    { _id: tId, 'webhookEndpoints.id': String(webhookId) },
    { $set: { 'webhookEndpoints.$': nextEndpoint } }
  );
  if ((epUpdateRes.matchedCount || 0) === 0) {
    await Tenant.updateOne(
      { _id: tId },
      { $push: { webhookEndpoints: nextEndpoint } }
    );
  }

  invalidateOutboundWebhookCache(tenantId);
  const refreshed = (await listMergedTenantWebhooks(tenantId)).find(
    (h) => String(h._id || h.id) === String(webhookId)
  );
  return { status: 200, payload: { webhook: refreshed || nextEndpoint } };
}

async function deleteTenantWebhookHandler(tenantId: string, webhookId: string) {
  const tId = new mongoose.Types.ObjectId(tenantId);
  const [deletedDoc, pullRes] = await Promise.all([
    mongoose.Types.ObjectId.isValid(webhookId)
      ? OutboundWebhook.findOneAndDelete({
          _id: new mongoose.Types.ObjectId(webhookId),
          tenantId: tId,
        })
      : Promise.resolve(null),
    Tenant.updateOne(
      { _id: tId },
      { $pull: { webhookEndpoints: { id: String(webhookId) } } }
    ),
  ]);

  if (!deletedDoc && (pullRes.modifiedCount || 0) === 0) {
    return { status: 404, payload: { error: 'Webhook not found.' } };
  }

  invalidateOutboundWebhookCache(tenantId);
  return { status: 200, payload: { success: true } };
}

// ═══════════════════════════════════════════════════════════════════════════════
// PART 1: INTERNAL PORTAL MANAGEMENT ROUTER (/api/developer)
// ═══════════════════════════════════════════════════════════════════════════════
export const developerPortalRouter = Router();
developerPortalRouter.use(requireAuth);
developerPortalRouter.use(enforceTenantScope);

// ── API Keys Management ─────────────────────────────────────────────────────
developerPortalRouter.get('/keys', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const keys = await DeveloperApiKey.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      isRevoked: { $ne: true },
    })
      .select('-keyHash')
      .sort({ createdAt: -1 })
      .lean();
    return res.status(200).json({ keys });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list API keys.' });
  }
});

developerPortalRouter.post('/keys', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot generate API keys.' });
  }
  try {
    const tenantId = resolveTenantId(req);
    const name = String(req.body?.name || '').trim().slice(0, 100);
    if (!name) return res.status(400).json({ error: 'API key name is required.' });

    const rawSecret = `tharo_live_${crypto.randomBytes(24).toString('hex')}`;
    const keyPrefix = rawSecret.slice(0, 18);
    const keyHash = hashApiKey(rawSecret);

    const allowedScopes: DeveloperApiScope[] = [
      'messages:send',
      'customers:read',
      'customers:write',
      'campaigns:read',
      'campaigns:write',
      'groups:read',
      'groups:write',
      'flows:read',
      'flows:send',
    ];
    const requestedScopes: DeveloperApiScope[] = Array.isArray(req.body?.scopes)
      ? req.body.scopes.filter((s: any) => allowedScopes.includes(s))
      : allowedScopes;

    const doc = await DeveloperApiKey.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      name,
      keyPrefix,
      keyHash,
      scopes: requestedScopes.length > 0 ? requestedScopes : allowedScopes,
      createdBy: req.user?.userId ? new mongoose.Types.ObjectId(req.user.userId) : undefined,
    });

    return res.status(201).json({
      apiKey: rawSecret,
      keyRecord: {
        _id: doc._id,
        name: doc.name,
        keyPrefix: doc.keyPrefix,
        scopes: doc.scopes,
        createdAt: doc.createdAt,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to create API key.' });
  }
});

developerPortalRouter.delete('/keys/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot revoke API keys.' });
  }
  try {
    const tenantId = resolveTenantId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid API key ID.' });
    }
    const updated = await DeveloperApiKey.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(req.params.id),
        tenantId: new mongoose.Types.ObjectId(tenantId),
        isRevoked: { $ne: true },
      },
      { $set: { isRevoked: true, revokedAt: new Date() } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'API key not found.' });
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to revoke API key.' });
  }
});

// ── Outbound Webhooks Management ────────────────────────────────────────────
developerPortalRouter.get('/webhooks', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const webhooks = await listMergedTenantWebhooks(tenantId);
    return res.status(200).json({
      webhooks,
      availableEvents: SUBSCRIBABLE_WEBHOOK_EVENTS,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load outbound webhooks.' });
  }
});

developerPortalRouter.post('/webhooks', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot register webhooks.' });
  }
  try {
    const tenantId = resolveTenantId(req);
    const result = await createTenantWebhookHandler(tenantId, req.body);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to register outbound webhook.' });
  }
});

developerPortalRouter.patch('/webhooks/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot update webhooks.' });
  }
  try {
    const tenantId = resolveTenantId(req);
    const result = await updateTenantWebhookHandler(tenantId, req.params.id, req.body);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update webhook.' });
  }
});

developerPortalRouter.delete('/webhooks/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot delete webhooks.' });
  }
  try {
    const tenantId = resolveTenantId(req);
    const result = await deleteTenantWebhookHandler(tenantId, req.params.id);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete webhook.' });
  }
});

developerPortalRouter.post('/webhooks/:id/test', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const result = await sendTestWebhook(req.params.id, tenantId);
    return res.status(200).json({ result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Webhook test ping failed.' });
  }
});

// ── SLA Alerts Overview & On-Demand Breach Scan ─────────────────────────────
developerPortalRouter.get('/sla-alerts', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const tId = new mongoose.Types.ObjectId(tenantId);
    const [tenant, breachedCustomers, recentAlerts] = await Promise.all([
      Tenant.findById(tId).select('settings').lean(),
      Customer.find({ tenantId: tId, slaBreached: true, isDeleted: { $ne: true } })
        .select('name phone chatQueue lastMessageReceivedAt lastInteraction')
        .sort({ lastMessageReceivedAt: 1 })
        .limit(25)
        .lean(),
      SystemEventLog.find({ tenantId: tId, eventCode: 'SLA_BREACH_ALERT' })
        .sort({ createdAt: -1 })
        .limit(25)
        .lean(),
    ]);

    return res.status(200).json({
      config: {
        slaThresholdMinutes: (tenant as any)?.settings?.slaThresholdMinutes ?? 15,
        slaAlertsEnabled: (tenant as any)?.settings?.slaAlertsEnabled ?? true,
        slaEscalationPhone: (tenant as any)?.settings?.slaEscalationPhone || '',
      },
      breachedCount: breachedCustomers.length,
      breachedCustomers,
      recentAlerts,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to load SLA alerts.' });
  }
});

developerPortalRouter.post('/sla-alerts/scan', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    const summary = await runSlaBreachScan(tenantId);
    return res.status(200).json({ summary });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to run SLA breach scan.' });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// PART 2: PUBLIC DEVELOPER GATEWAY (/api/v1) - API KEY AUTHENTICATED
// ═══════════════════════════════════════════════════════════════════════════════
interface ApiKeyRequest extends Request {
  apiTenantId?: string;
  apiScopes?: string[];
  apiKeyName?: string;
}

async function requireApiKey(req: ApiKeyRequest, res: Response, next: NextFunction) {
  const headerKey =
    (req.headers['x-api-key'] as string) ||
    (String(req.headers.authorization || '').startsWith('Bearer tharo_')
      ? String(req.headers.authorization).slice(7)
      : '');

  if (!headerKey) {
    return res.status(401).json({
      error: 'Missing API key. Pass X-API-Key: tharo_live_... or Authorization: Bearer tharo_live_...',
    });
  }

  try {
    const keyHash = hashApiKey(headerKey.trim());
    const keyDoc = await DeveloperApiKey.findOne({ keyHash, isRevoked: { $ne: true } });
    if (!keyDoc) {
      return res.status(401).json({ error: 'Invalid or revoked API key.' });
    }

    req.apiTenantId = keyDoc.tenantId.toString();
    req.apiScopes = keyDoc.scopes || [];
    req.apiKeyName = keyDoc.name;

    await DeveloperApiKey.updateOne({ _id: keyDoc._id }, { $set: { lastUsedAt: new Date() } }).catch(() => {});
    return next();
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'API key authentication failed.' });
  }
}

function requireScope(scope: DeveloperApiScope) {
  return (req: ApiKeyRequest, res: Response, next: NextFunction) => {
    if (req.apiScopes && req.apiScopes.length > 0 && !req.apiScopes.includes(scope)) {
      return res.status(403).json({ error: `API key missing required scope "${scope}".` });
    }
    return next();
  };
}

export const publicV1Router = Router();
publicV1Router.use(requireApiKey);
publicV1Router.use(async (req: ApiKeyRequest, res: Response, next: NextFunction) => {
  if (req.method === 'GET' || !req.apiTenantId) return next();
  try {
    const tenant = await Tenant.findById(req.apiTenantId)
      .select('name slug active billingStatus subscriptionStatus')
      .lean();
    if (!isWorkspaceBillingActive(tenant as any)) {
      return res.status(402).json({
        error: getSubscriptionLapseReason(tenant as any),
        code: 'SUBSCRIPTION_LAPSED',
      });
    }
    return next();
  } catch (err: any) {
    return res.status(503).json({ error: err?.message || 'Unable to verify billing state.' });
  }
});

publicV1Router.get('/health', (req: ApiKeyRequest, res: Response) => {
  return res.status(200).json({
    ok: true,
    tenantId: req.apiTenantId,
    keyName: req.apiKeyName,
    scopes: req.apiScopes,
    apiVersion: '2026-10-01',
  });
});

publicV1Router.get('/customers', requireScope('customers:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const tId = new mongoose.Types.ObjectId(req.apiTenantId!);
    const query: any = { tenantId: tId, isDeleted: { $ne: true } };
    if (req.query.phone) query.phone = String(req.query.phone);
    if (req.query.tag) query.tags = String(req.query.tag);
    if (req.query.slaBreached === 'true') query.slaBreached = true;

    const limit = Math.min(Math.max(1, Number(req.query.limit) || 50), 200);
    const customers = await Customer.find(query)
      .select('name phone email tags chatStatus leadStage slaBreached optOut lastInteraction createdAt')
      .sort({ lastInteraction: -1 })
      .limit(limit)
      .lean();

    return res.status(200).json({ customers, count: customers.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

publicV1Router.post('/customers', requireScope('customers:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const tId = new mongoose.Types.ObjectId(req.apiTenantId!);
    const rawPhone = String(req.body?.phone || '').trim().replace(/[^0-9+]/g, '');
    if (!rawPhone || rawPhone.length < 8) {
      return res.status(400).json({ error: 'Valid phone number is required.' });
    }
    const phone = rawPhone.startsWith('+') ? rawPhone : `+${rawPhone}`;
    const name = String(req.body?.name || phone).trim();
    const tags = Array.isArray(req.body?.tags) ? req.body.tags.map((t: any) => String(t)) : undefined;

    const customer = await Customer.findOneAndUpdate(
      { tenantId: tId, phone },
      {
        $setOnInsert: { tenantId: tId, phone, chatStatus: 'open', leadStage: 'new_lead' },
        $set: {
          name,
          ...(req.body?.email ? { email: String(req.body.email).toLowerCase() } : {}),
          isDeleted: false,
        },
        ...(tags ? { $addToSet: { tags: { $each: tags } } } : {}),
      },
      { upsert: true, new: true }
    );

    return res.status(200).json({ customer });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const v1MediaUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 16 * 1024 * 1024 },
});

publicV1Router.post('/messages/send', requireScope('messages:send'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const tId = new mongoose.Types.ObjectId(tenantId);
    const {
      customerId,
      phone,
      text,
      templateName,
      templateLanguage,
      templateParams,
      channelId,
      location,
    } = req.body || {};

    let targetCustomerId = customerId;
    if (!targetCustomerId && phone) {
      const clean = String(phone).trim().replace(/[^0-9+]/g, '');
      const normPhone = clean.startsWith('+') ? clean : `+${clean}`;
      const existing = await Customer.findOneAndUpdate(
        { tenantId: tId, phone: normPhone },
        {
          $setOnInsert: {
            tenantId: tId,
            phone: normPhone,
            name: String(req.body?.customerName || normPhone),
            chatStatus: 'open',
            leadStage: 'new_lead',
          },
        },
        { upsert: true, new: true }
      );
      targetCustomerId = existing._id.toString();
    }

    if (!targetCustomerId) {
      return res.status(400).json({ error: 'Provide either customerId or phone.' });
    }
    if (!mongoose.Types.ObjectId.isValid(String(targetCustomerId))) {
      return res.status(400).json({ error: 'Invalid customerId format.' });
    }
    const customerBelongs = await Customer.exists({ _id: targetCustomerId, tenantId });
    if (!customerBelongs) {
      return res.status(404).json({ error: 'Customer not found in this tenant.' });
    }
    if (!text && !templateName && !location) {
      return res.status(400).json({ error: 'Provide text, templateName, or location.' });
    }

    const validatedLocation = location !== undefined ? validateLocationPayload(location) : undefined;

    const result = await sendWhatsAppSmartMessage({
      tenantId,
      customerId: String(targetCustomerId),
      channelId,
      customText: text,
      templateName,
      templateLanguage: templateLanguage || 'en',
      templateParams: Array.isArray(templateParams) ? templateParams : undefined,
      ...(validatedLocation ? { location: validatedLocation } : {}),
      senderRole: 'agent',
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Failed to dispatch message.' });
  }
});

publicV1Router.post(
  '/media/upload',
  requireScope('messages:send'),
  v1MediaUpload.any(),
  async (req: ApiKeyRequest, res: Response) => {
    try {
      const files = Array.isArray((req as any).files) ? ((req as any).files as Express.Multer.File[]) : [];
      const uploadedFile = req.file || files[0];
      if (!uploadedFile || !uploadedFile.buffer || uploadedFile.buffer.length === 0) {
        return res.status(400).json({ error: 'Multipart file ("file" or "media") is required.' });
      }
      const channelId =
        typeof req.body?.channelId === 'string'
          ? req.body.channelId
          : typeof req.query?.channelId === 'string'
          ? req.query.channelId
          : undefined;
      const result = await uploadWhatsAppMedia({
        tenantId: req.apiTenantId!,
        channelId,
        buffer: uploadedFile.buffer,
        mimeType: uploadedFile.mimetype || 'application/octet-stream',
        fileName: uploadedFile.originalname,
      });
      return res.status(200).json({
        success: true,
        ...result,
        mimeType: uploadedFile.mimetype,
        fileName: uploadedFile.originalname,
        sizeBytes: uploadedFile.size,
      });
    } catch (err: any) {
      return res.status(err.status || 400).json({ error: err.message || 'Failed to upload media to Meta.' });
    }
  }
);

publicV1Router.get('/messages/:messageId/status', requireScope('messages:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const tId = new mongoose.Types.ObjectId(req.apiTenantId!);
    const rawId = String(req.params.messageId || '').trim();
    const msg = await Message.findOne({
      tenantId: tId,
      isDeleted: { $ne: true },
      $or: [
        ...(mongoose.Types.ObjectId.isValid(rawId) ? [{ _id: new mongoose.Types.ObjectId(rawId) }] : []),
        { whatsappMessageId: rawId },
      ],
    })
      .select('status direction messageType whatsappMessageId errorCode errorDetails createdAt updatedAt')
      .lean();

    if (!msg) {
      return res.status(404).json({ error: 'Message not found.' });
    }

    return res.status(200).json({
      messageId: msg._id,
      whatsappMessageId: msg.whatsappMessageId || null,
      status: msg.status,
      direction: msg.direction,
      messageType: msg.messageType,
      errorCode: msg.errorCode ?? null,
      errorDetails: msg.errorDetails ?? null,
      createdAt: msg.createdAt,
      updatedAt: msg.updatedAt,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch message status.' });
  }
});

publicV1Router.post('/messages/typing', requireScope('messages:send'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await dispatchWhatsAppTypingIndicator({
      tenantId: req.apiTenantId!,
      customerId: req.body?.customerId ? String(req.body.customerId) : undefined,
      phone: req.body?.phone ? String(req.body.phone) : undefined,
      messageId: req.body?.messageId ? String(req.body.messageId) : undefined,
      whatsappMessageId: req.body?.whatsappMessageId ? String(req.body.whatsappMessageId) : undefined,
      channelId: req.body?.channelId ? String(req.body.channelId) : undefined,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Failed to dispatch typing indicator.' });
  }
});

publicV1Router.get('/campaigns', requireScope('campaigns:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const campaigns = await BroadcastCampaign.find({
      tenantId: new mongoose.Types.ObjectId(req.apiTenantId!),
    })
      .select('name templateName status totalRecipients sentCount deliveredCount readCount failedCount scheduledAt createdAt')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return res.status(200).json({ campaigns });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

publicV1Router.get('/groups', requireScope('groups:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const groups = await WhatsAppGroup.find({
      tenantId: new mongoose.Types.ObjectId(req.apiTenantId!),
      isDeleted: { $ne: true },
    })
      .select('subject description metaGroupId inviteLink segmentTag status maxParticipants participants lastInteraction')
      .sort({ lastInteraction: -1 })
      .limit(50)
      .lean();
    return res.status(200).json({ groups });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

publicV1Router.get('/groups/:id/ai-summary', requireScope('groups:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const days = Number(req.query.days) || 7;
    const summary = await generateGroupAiSummary(req.params.id, req.apiTenantId!, days);
    return res.status(200).json(summary);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to summarize group.' });
  }
});

publicV1Router.get('/customers/:id/ai-summary', requireScope('customers:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const summary = await generateChatAiSummary({
      tenantId: req.apiTenantId!,
      customerId: req.params.id,
    });
    return res.status(200).json(summary);
  } catch (err: any) {
    if (err instanceof CreditExhaustedError || err?.statusCode === 402) {
      return res.status(402).json({
        error: err.message,
        code: err.code || 'PIPO_CREDITS_EXHAUSTED',
        requiredCredits: err.requiredCredits,
        availableCredits: err.availableCredits,
      });
    }
    return res.status(err?.status || 400).json({ error: err.message || 'Failed to summarize customer chat.' });
  }
});

publicV1Router.get('/flows', requireScope('flows:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const flows = await WhatsAppFlow.find({
      tenantId: new mongoose.Types.ObjectId(req.apiTenantId!),
      isDeleted: { $ne: true },
    })
      .select('name vertical flowType metaFlowId ctaLabel status submissionCount fields')
      .sort({ createdAt: -1 })
      .lean();
    return res.status(200).json({ flows });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

publicV1Router.post('/flows/:id/send', requireScope('flows:send'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const tId = new mongoose.Types.ObjectId(tenantId);
    const flow = await WhatsAppFlow.findOne({
      _id: new mongoose.Types.ObjectId(req.params.id),
      tenantId: tId,
      isDeleted: { $ne: true },
    });
    if (!flow) return res.status(404).json({ error: 'Flow not found.' });

    const customerId = String(req.body?.customerId || '');
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ error: 'Valid customerId is required.' });
    }
    const flowCustomerExists = await Customer.exists({ _id: customerId, tenantId: tId });
    if (!flowCustomerExists) {
      return res.status(404).json({ error: 'Customer not found in this tenant.' });
    }

    const result = await sendWhatsAppSmartMessage({
      tenantId,
      customerId,
      senderRole: 'agent',
      interactive: {
        type: 'flow',
        headerText: flow.headerText || flow.name,
        bodyText: flow.bodyText,
        footerText: flow.footerText,
        action: {
          flowId: flow.metaFlowId,
          flowCta: flow.ctaLabel || 'Open Form',
          flowToken: `tharo_flow_${flow._id.toString()}_${customerId}_${Date.now()}`,
          flowActionPayload: { screen: flow.screenId || 'INIT' },
        },
      },
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── DoubleTick §8.15 Outbound Webhooks Public API v1 Routes ───────────────────
publicV1Router.get('/webhooks', requireScope('webhooks:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const webhooks = await listMergedTenantWebhooks(req.apiTenantId!);
    return res.status(200).json({
      webhooks,
      availableEvents: SUBSCRIBABLE_WEBHOOK_EVENTS,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list webhooks.' });
  }
});

publicV1Router.post('/webhooks/register', requireScope('webhooks:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await createTenantWebhookHandler(req.apiTenantId!, req.body);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to register outbound webhook.' });
  }
});

publicV1Router.post('/webhooks', requireScope('webhooks:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await createTenantWebhookHandler(req.apiTenantId!, req.body);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to register outbound webhook.' });
  }
});

publicV1Router.patch('/webhooks/:id', requireScope('webhooks:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await updateTenantWebhookHandler(req.apiTenantId!, req.params.id, req.body);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update webhook.' });
  }
});

publicV1Router.delete('/webhooks/:id', requireScope('webhooks:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await deleteTenantWebhookHandler(req.apiTenantId!, req.params.id);
    return res.status(result.status).json(result.payload);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete webhook.' });
  }
});

publicV1Router.post('/webhooks/:id/test', requireScope('webhooks:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await sendTestWebhook(req.params.id, req.apiTenantId!);
    return res.status(200).json({ result });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Webhook test ping failed.' });
  }
});

// ── DoubleTick §8.1 Organization Channel Profile Parity Routes ────────────────
publicV1Router.get('/organization/channel/profile', requireScope('profile:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const rawWabaFilter = req.query.wabaNumbers || req.query.wabaIds || req.query.channels;
    const filterList: string[] = Array.isArray(rawWabaFilter)
      ? rawWabaFilter.map(String).flatMap((v) => v.split(',')).map((s) => s.trim()).filter(Boolean)
      : typeof rawWabaFilter === 'string' && rawWabaFilter.trim()
      ? rawWabaFilter.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    if (filterList.length > 50) {
      return res.status(400).json({ error: 'Maximum 50 WABA numbers allowed per filter query.' });
    }

    const tenant = await Tenant.findById(req.apiTenantId!);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    let matchingChannels = tenant.channels || [];
    if (filterList.length > 0) {
      const normalizedSet = new Set(filterList.map((v) => v.replace(/[^0-9A-Za-z_]/g, '').toLowerCase()));
      matchingChannels = matchingChannels.filter((c) => {
        const wabaNorm = String(c.wabaId || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        const phoneNorm = String(c.displayPhoneNumber || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        const pidNorm = String(c.phoneNumberId || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        const cidNorm = String(c.channelId || '').replace(/[^0-9A-Za-z_]/g, '').toLowerCase();
        return (
          normalizedSet.has(wabaNorm) ||
          normalizedSet.has(phoneNorm) ||
          normalizedSet.has(pidNorm) ||
          normalizedSet.has(cidNorm)
        );
      });
    }

    const profiles = await Promise.all(
      matchingChannels.map(async (ch) => {
        const { profile, syncedFromMeta } = await fetchMetaChannelBusinessProfile(ch);
        if (syncedFromMeta) {
          ch.businessProfile = profile;
        }
        return {
          channelId: ch.channelId,
          integrationId: ch.channelId,
          label: ch.label,
          wabaId: ch.wabaId,
          phoneNumberId: ch.phoneNumberId,
          displayPhoneNumber: ch.displayPhoneNumber,
          qualityRating: ch.qualityRating || 'GREEN',
          messagingLimitTier: ch.messagingLimitTier || 'TIER_250',
          status: ch.status || 'CONNECTED',
          isDefault: Boolean(ch.isDefault),
          syncedFromMeta,
          profile,
        };
      })
    );

    if (profiles.some((p) => p.syncedFromMeta)) {
      await tenant.save().catch(() => {});
      await invalidateTenantCache(tenant).catch(() => {});
    }

    return res.status(200).json({ channels: profiles, count: profiles.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch channel profiles.' });
  }
});

publicV1Router.patch('/organization/channel/profile/:integrationId', requireScope('profile:write'), async (req: ApiKeyRequest, res: Response) => {
  const parse = UpdateOrgBusinessProfileSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({
      error: 'Invalid WhatsApp business profile fields.',
      details: parse.error.flatten().fieldErrors,
    });
  }

  try {
    const tenant = await Tenant.findById(req.apiTenantId!);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found.' });

    const integrationId = String(req.params.integrationId || '').trim();
    const ch = (tenant.channels || []).find(
      (c) => c.channelId === integrationId || c.phoneNumberId === integrationId
    );
    if (!ch) return res.status(404).json({ error: 'Channel not found.' });

    if (isCoexConnectionMode(ch.connectionMode)) {
      return res.status(403).json({
        code: 'COEX_PROFILE_MANAGED_IN_PHONE_APP',
        error:
          'Profile updates for Coexistence numbers must be made directly inside the WhatsApp Business App on the phone.',
      });
    }

    const d = parse.data;
    const cleanWebsites = Array.isArray(d.websites)
      ? d.websites.map((w) => w.trim()).filter(Boolean).slice(0, 2)
      : undefined;

    const normalizedVertical =
      d.vertical !== undefined && VALID_WA_PROFILE_VERTICALS.includes(d.vertical.trim().toUpperCase() as any)
        ? d.vertical.trim().toUpperCase()
        : d.vertical;

    let syncedWithMeta = false;
    const chToken = resolveChannelAccessToken(ch);
    if (isLiveMetaToken(chToken) && ch.phoneNumberId) {
      const metaPayload: Record<string, any> = {
        messaging_product: 'whatsapp',
      };
      if (d.about !== undefined) metaPayload.about = d.about.trim();
      if (d.address !== undefined) metaPayload.address = d.address.trim();
      if (d.description !== undefined) metaPayload.description = d.description.trim();
      if (d.email !== undefined) metaPayload.email = d.email.trim();
      if (normalizedVertical !== undefined) metaPayload.vertical = normalizedVertical;
      if (cleanWebsites !== undefined) metaPayload.websites = cleanWebsites;
      if (d.profilePictureHandle) metaPayload.profile_picture_handle = d.profilePictureHandle.trim();

      try {
        await axios.post(
          `https://graph.facebook.com/${META_GRAPH_VERSION}/${encodeURIComponent(ch.phoneNumberId)}/whatsapp_business_profile`,
          metaPayload,
          {
            headers: {
              Authorization: `Bearer ${chToken}`,
              'Content-Type': 'application/json',
            },
            timeout: 10000,
          }
        );
        syncedWithMeta = true;
      } catch (metaErr: any) {
        const msg = metaErr?.response?.data?.error?.message || metaErr.message || 'Meta profile update rejected.';
        return res.status(400).json({ error: `Meta WhatsApp Profile update failed: ${msg}` });
      }
    }

    const prev = ch.businessProfile || {};
    ch.businessProfile = {
      about: d.about !== undefined ? d.about.trim() : prev.about || '',
      address: d.address !== undefined ? d.address.trim() : prev.address || '',
      description: d.description !== undefined ? d.description.trim() : prev.description || '',
      email: d.email !== undefined ? d.email.trim() : prev.email || '',
      vertical: normalizedVertical !== undefined ? normalizedVertical : prev.vertical || 'OTHER',
      websites: cleanWebsites !== undefined ? cleanWebsites : prev.websites || [],
      profilePictureUrl:
        d.profilePictureUrl !== undefined ? d.profilePictureUrl.trim() : prev.profilePictureUrl || '',
      updatedAt: new Date(),
    };

    await tenant.save();
    await invalidateTenantCache(tenant);

    systemLogService.logInfo(
      'CHANNELS',
      'CHANNEL_PROFILE_UPDATED',
      `Updated WhatsApp Business Profile via v1 API for ${ch.label} (${ch.displayPhoneNumber})`,
      { tenantId: tenant._id, tenantSlug: tenant.slug, target: { type: 'channel', id: ch.channelId, name: ch.label } }
    );

    return res.status(200).json({
      success: true,
      syncedWithMeta,
      channelId: ch.channelId,
      integrationId: ch.channelId,
      phoneNumberId: ch.phoneNumberId,
      profile: ch.businessProfile,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to update channel business profile.' });
  }
});

// ── Custom Events & Trigger Fire Engine (/api/v1/events/fire, /api/v1/custom-events) ──
publicV1Router.get('/custom-events', requireScope('events:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const events = await listTenantCustomEvents(req.apiTenantId!);
    return res.status(200).json({ events });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to list custom events.' });
  }
});

publicV1Router.post('/custom-events', requireScope('events:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const event = await createTenantCustomEvent(req.apiTenantId!, req.body);
    return res.status(201).json({ event });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Failed to create custom event.' });
  }
});

publicV1Router.post('/events/fire', requireScope('events:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const eventKey = String(req.body?.eventKey || req.body?.key || '').trim();
    const result = await fireCustomEvent(req.apiTenantId!, eventKey, {
      customerId: req.body?.customerId ? String(req.body.customerId) : undefined,
      phone: req.body?.phone ? String(req.body.phone) : undefined,
      customerName: req.body?.customerName ? String(req.body.customerName) : undefined,
      properties: req.body?.properties,
    });
    return res.status(200).json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message || 'Failed to fire custom event.' });
  }
});

// ── Broadcast Recipient Groups & Dynamic Saved Segments (/api/v1/broadcast-groups) ──
publicV1Router.get('/broadcast-groups', requireScope('groups:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const groups = await listBroadcastGroups(req.apiTenantId!);
    return res.status(200).json({ groups, total: groups.length });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

publicV1Router.get('/broadcast-groups/:id', requireScope('groups:read'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const group = await getBroadcastGroupById(req.apiTenantId!, req.params.id);
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

publicV1Router.post('/broadcast-groups', requireScope('groups:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const group = await createBroadcastGroup(req.apiTenantId!, req.body);
    return res.status(201).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

publicV1Router.put('/broadcast-groups/:id', requireScope('groups:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const group = await updateBroadcastGroup(req.apiTenantId!, req.params.id, req.body);
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

publicV1Router.delete('/broadcast-groups/:id', requireScope('groups:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const result = await deleteBroadcastGroup(req.apiTenantId!, req.params.id);
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

publicV1Router.post('/broadcast-groups/:id/members', requireScope('groups:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const ids = req.body?.customerIds ?? req.body?.customerId;
    const group = await addBroadcastGroupMembers(req.apiTenantId!, req.params.id, ids);
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

publicV1Router.delete('/broadcast-groups/:id/members', requireScope('groups:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const ids =
      req.body?.customerIds ??
      req.body?.customerId ??
      (typeof req.query?.customerIds === 'string' ? req.query.customerIds.split(',') : req.query?.customerId);
    const group = await removeBroadcastGroupMembers(req.apiTenantId!, req.params.id, ids);
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

publicV1Router.put('/broadcast-groups/:id/access', requireScope('groups:write'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const group = await updateBroadcastGroupAccess(req.apiTenantId!, req.params.id, {
      restrictedToTeams: req.body?.restrictedToTeams,
      allowedUserIds: req.body?.allowedUserIds,
    });
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});
