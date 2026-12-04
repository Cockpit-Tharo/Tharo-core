import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Tenant from '../tenant/Tenant';
import Customer from '../messaging/Customer';
import WhatsAppGroup from '../messaging/WhatsAppGroup';
import WhatsAppFlow from '../messaging/WhatsAppFlow';
import BroadcastCampaign from '../campaign/BroadcastCampaign';
import { sendWhatsAppSmartMessage } from '../messaging/smartInterceptor';
import { generateGroupAiSummary } from '../messaging/groupRouter';
import { SystemEventLog } from '../logging';
import {
  DeveloperApiKey,
  DeveloperApiScope,
  OutboundWebhook,
} from './DeveloperCredential';
import {
  SUBSCRIBABLE_WEBHOOK_EVENTS,
  invalidateOutboundWebhookCache,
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
    const webhooks = await OutboundWebhook.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
    })
      .sort({ createdAt: -1 })
      .lean();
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
    const name = String(req.body?.name || '').trim().slice(0, 100);
    const url = String(req.body?.url || '').trim().slice(0, 500);
    if (!name || !url) {
      return res.status(400).json({ error: 'Webhook name and target URL are required.' });
    }
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return res.status(400).json({ error: 'Webhook URL must begin with https:// or http://.' });
      }
    } catch {
      return res.status(400).json({ error: 'Please enter a valid webhook URL.' });
    }

    const events = Array.isArray(req.body?.events) && req.body.events.length > 0
      ? req.body.events.map((e: any) => String(e).trim()).filter(Boolean)
      : [...SUBSCRIBABLE_WEBHOOK_EVENTS];
    const secret = String(req.body?.secret || '').trim() || `whsec_${crypto.randomBytes(20).toString('hex')}`;

    const hook = await OutboundWebhook.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      name,
      url,
      secret,
      events,
      enabled: req.body?.enabled !== false,
    });

    invalidateOutboundWebhookCache(tenantId);
    return res.status(201).json({ webhook: hook });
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
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid webhook ID.' });
    }
    const patch: Record<string, any> = {};
    if (typeof req.body?.enabled === 'boolean') patch.enabled = req.body.enabled;
    if (typeof req.body?.name === 'string' && req.body.name.trim()) patch.name = req.body.name.trim().slice(0, 100);
    if (typeof req.body?.url === 'string' && req.body.url.trim()) patch.url = req.body.url.trim().slice(0, 500);
    if (Array.isArray(req.body?.events)) patch.events = req.body.events;

    const updated = await OutboundWebhook.findOneAndUpdate(
      { _id: new mongoose.Types.ObjectId(req.params.id), tenantId: new mongoose.Types.ObjectId(tenantId) },
      { $set: patch },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ error: 'Webhook not found.' });

    invalidateOutboundWebhookCache(tenantId);
    return res.status(200).json({ webhook: updated });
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
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid webhook ID.' });
    }
    const deleted = await OutboundWebhook.findOneAndDelete({
      _id: new mongoose.Types.ObjectId(req.params.id),
      tenantId: new mongoose.Types.ObjectId(tenantId),
    });
    if (!deleted) return res.status(404).json({ error: 'Webhook not found.' });

    invalidateOutboundWebhookCache(tenantId);
    return res.status(200).json({ success: true });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to delete webhook.' });
  }
});

developerPortalRouter.post('/webhooks/:id/test', async (req: Request, res: Response) => {
  try {
    const tenantId = resolveTenantId(req);
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Invalid webhook ID.' });
    }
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

publicV1Router.post('/messages/send', requireScope('messages:send'), async (req: ApiKeyRequest, res: Response) => {
  try {
    const tenantId = req.apiTenantId!;
    const tId = new mongoose.Types.ObjectId(tenantId);
    const { customerId, phone, text, templateName, templateLanguage, templateParams, channelId } = req.body || {};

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
    if (!text && !templateName) {
      return res.status(400).json({ error: 'Provide text or templateName.' });
    }

    const result = await sendWhatsAppSmartMessage({
      tenantId,
      customerId: String(targetCustomerId),
      channelId,
      customText: text,
      templateName,
      templateLanguage: templateLanguage || 'en',
      templateParams: Array.isArray(templateParams) ? templateParams : undefined,
      senderRole: 'agent',
    });

    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to dispatch message.' });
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
