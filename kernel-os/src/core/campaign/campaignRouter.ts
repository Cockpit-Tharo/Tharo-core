import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, requireTenantAccess, requireActiveBilling } from '../auth/authMiddleware';
import {
  createCampaign,
  getCampaignProgress,
  cancelCampaign,
  pauseCampaign,
  resumeCampaign,
  getCampaignAudit,
  resolveAudience,
  previewCsvAudience,
  normalizeCampaignVertical,
  getCampaignRetargetSegments,
  RetargetSegmentKey
} from './broadcastService';
import BroadcastCampaign from './BroadcastCampaign';
import ScheduledMessage from '../queue/ScheduledMessage';

const router = Router();

// All campaign routes require auth + active billing
router.use(requireAuth, requireActiveBilling);

// ── Validation Schema ───────────────────────────────────────────────────────
const CsvRecipientSchema = z.object({
  phone: z.string().trim().min(1),
  name: z.string().optional()
});

function formatZodValidationError(error: z.ZodError): {
  error: string;
  fieldErrors: Record<string, string[] | undefined>;
} {
  const flattened = error.flatten();
  const fieldErrors = flattened.fieldErrors;
  const parts: string[] = [];
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (Array.isArray(messages) && messages.length > 0) {
      parts.push(`${field}: ${messages.join(', ')}`);
    }
  }
  if (flattened.formErrors && flattened.formErrors.length > 0) {
    parts.push(...flattened.formErrors);
  }
  return {
    error: parts.length > 0 ? parts.join(' | ') : 'Invalid campaign request payload.',
    fieldErrors
  };
}

const CreateCampaignSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().min(2).max(200),
  description: z.string().max(500).optional(),
  templateName: z.string().regex(/^[a-z0-9_]+$/, 'Template name must be lowercase alphanumeric with underscores'),
  templateLanguage: z.string().default('en'),
  templateParams: z.array(z.string()).default([]),
  channelPhoneNumberId: z.string().optional(),
  senderMode: z.enum(['single_channel', 'assigned_agent_channel', 'contact_last_channel']).optional().default('single_channel'),
  mediaHeaderUrl: z.string().optional(),
  domainContext: z.object({
    industry: z.string().optional(),
    filters: z.record(z.any()).optional()
  }).optional(),
  pacing: z.object({
    ratePerSecond: z.number().min(1).max(200).optional(),
    quietHoursEnabled: z.boolean().optional()
  }).optional(),
  segmentFilters: z.object({
    customerIds: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
    leadStages: z.array(z.string()).optional(),
    chatStatus: z.array(z.string()).optional(),
    excludeOptedOut: z.boolean().default(true),
    lastInteractionBeforeDays: z.number().min(1).optional(),
    lastInteractionAfterDays: z.number().min(1).optional(),
    channelLabel: z.string().optional()
  }).default({ excludeOptedOut: true }),
  csvRecipients: z.array(CsvRecipientSchema).optional(),
  scheduledAt: z.string().datetime({ message: 'scheduledAt must be a valid ISO 8601 datetime' })
    .refine(d => new Date(d) > new Date(), 'scheduledAt must be in the future'),
  timezone: z.string().default('Asia/Kolkata'),
  retargetFromCampaignId: z.string().optional(),
  retargetSegment: z.string().optional()
});

// ── POST /api/campaigns/preview-audience ─────────────────────────────────
// Preview how many customers match the segment BEFORE creating campaign
router.post('/preview-audience', async (req: Request, res: Response) => {
  const schema = z.object({
    tenantId: z.string(),
    segmentFilters: z.object({
      customerIds: z.array(z.string()).optional(),
      tags: z.array(z.string()).optional(),
      leadStages: z.array(z.string()).optional(),
      chatStatus: z.array(z.string()).optional(),
      excludeOptedOut: z.boolean().default(true),
      lastInteractionBeforeDays: z.number().optional(),
      lastInteractionAfterDays: z.number().optional(),
      channelLabel: z.string().optional()
    }).default({ excludeOptedOut: true }),
    csvRecipients: z.array(CsvRecipientSchema).optional()
  });

  const parse = schema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json(formatZodValidationError(parse.error));
  }

  // Verify tenant access
  if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== parse.data.tenantId) {
    return res.status(403).json({ error: 'Access denied to this tenant.' });
  }

  try {
    let audienceSize = 0;
    let optOutExcluded = 0;

    if (Array.isArray(parse.data.csvRecipients) && parse.data.csvRecipients.length > 0) {
      const csvPreview = await previewCsvAudience(
        parse.data.tenantId,
        parse.data.csvRecipients,
        parse.data.segmentFilters
      );
      audienceSize = csvPreview.recipients.length;
      optOutExcluded = csvPreview.optOutCount;
    } else {
      const audience = await resolveAudience(parse.data.tenantId, parse.data.segmentFilters);
      audienceSize = audience.length;
    }

    const estimatedCost = audienceSize * 0.85;

    return res.status(200).json({
      audienceSize,
      optOutExcluded,
      estimatedCostINR: estimatedCost,
      estimatedCostFormatted: `₹${estimatedCost.toFixed(2)}`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/campaigns ─────────────────────────────────────────────────
router.post('/', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const parse = CreateCampaignSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json(formatZodValidationError(parse.error));
  }

  // Tenant isolation
  if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== parse.data.tenantId) {
    return res.status(403).json({ error: 'Access denied to this tenant.' });
  }

  try {
    const vertical =
      normalizeCampaignVertical(req.headers['x-active-vertical']) ||
      normalizeCampaignVertical(req.body?.vertical) ||
      normalizeCampaignVertical(parse.data.domainContext?.industry);

    const campaign = await createCampaign({
      ...parse.data,
      vertical,
      scheduledAt: new Date(parse.data.scheduledAt),
      createdBy: req.user!.userId
    });

    return res.status(201).json({
      message: 'Campaign scheduled successfully.',
      campaign: {
        id: campaign._id,
        name: campaign.name,
        vertical: campaign.vertical,
        status: campaign.status,
        totalRecipients: campaign.totalRecipients,
        estimatedCostINR: campaign.estimatedCost,
        scheduledAt: campaign.scheduledAt
      }
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── GET /api/campaigns ──────────────────────────────────────────────────
router.get('/', async (req: Request, res: Response) => {
  const tenantId = req.user!.tenantId;
  if (!tenantId && req.user!.role !== 'SUPER_ADMIN') {
    return res.status(403).json({ error: 'No tenant associated with this account.' });
  }

  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 100, 100);
    const skip = (page - 1) * limit;

    const query: any = {};
    if (req.user!.role !== 'SUPER_ADMIN') {
      query.tenantId = tenantId;
    } else if (req.query.tenantId) {
      query.tenantId = req.query.tenantId;
    }

    const rawVert = (req.query.vertical || req.headers['x-active-vertical']) as string | undefined;
    const vertical = rawVert && ['dental', 'salon', 'developer_os', 'broker_os'].includes(rawVert.trim().toLowerCase())
      ? rawVert.trim().toLowerCase()
      : undefined;
    if (vertical) {
      if (vertical === 'dental') {
        query.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
      } else {
        query.vertical = vertical;
      }
    }

    const [campaigns, total] = await Promise.all([
      BroadcastCampaign.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-segmentFilters') // Omit filter details in list view
        .lean(),
      BroadcastCampaign.countDocuments(query)
    ]);

    return res.status(200).json({ campaigns, total, page, limit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/campaigns/:id/status ────────────────────────────────────────
router.get('/:id/status', async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    const progress = await getCampaignProgress(req.params.id, tenantId);
    return res.status(200).json(progress);
  } catch (err: any) {
    return res.status(404).json({ error: err.message });
  }
});

// ── POST /api/campaigns/:id/cancel ───────────────────────────────────────
router.post('/:id/cancel', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    await cancelCampaign(req.params.id, tenantId);
    return res.status(200).json({ message: 'Campaign cancelled successfully.' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── POST /api/campaigns/:id/pause ────────────────────────────────────────
router.post('/:id/pause', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    await pauseCampaign(req.params.id, tenantId);
    return res.status(200).json({ message: 'Campaign paused successfully.' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── POST /api/campaigns/:id/resume ───────────────────────────────────────
router.post('/:id/resume', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    await resumeCampaign(req.params.id, tenantId);
    return res.status(200).json({ message: 'Campaign resumed successfully.' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── GET /api/campaigns/:id/audit ─────────────────────────────────────────
router.get('/:id/audit', async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    const audit = await getCampaignAudit(req.params.id, tenantId);
    return res.status(200).json(audit);
  } catch (err: any) {
    return res.status(404).json({ error: err.message });
  }
});

// ── GET /api/campaigns/:id/retarget-segments ─────────────────────────────
router.get('/:id/retarget-segments', async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : req.user!.tenantId!;
    const data = await getCampaignRetargetSegments(req.params.id, tenantId);
    return res.status(200).json(data);
  } catch (err: any) {
    return res.status(404).json({ error: err.message || 'Unable to compute retarget segments.' });
  }
});

// ── POST /api/campaigns/:id/retarget ─────────────────────────────────────
router.post('/:id/retarget', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? (req.body?.tenantId || req.user!.tenantId!) : req.user!.tenantId!;
    const segmentKey = (req.body?.segment || 'read_not_replied') as RetargetSegmentKey;
    const retargetData = await getCampaignRetargetSegments(req.params.id, tenantId);
    const chosen = retargetData.segments.find((s) => s.key === segmentKey);
    if (!chosen || chosen.customerIds.length === 0) {
      return res.status(400).json({ error: 'Selected retarget segment has 0 eligible recipients.' });
    }

    const templateName = String(req.body?.templateName || '').trim();
    if (!templateName) {
      return res.status(200).json({
        previewOnly: true,
        segment: chosen,
        sourceCampaignName: retargetData.campaignName,
      });
    }

    const campaign = await createCampaign({
      tenantId,
      createdBy: req.user!.userId,
      name: String(req.body?.name || `Retarget (${chosen.label}): ${retargetData.campaignName}`).slice(0, 200),
      templateName,
      templateLanguage: req.body?.templateLanguage || 'en',
      templateParams: Array.isArray(req.body?.templateParams) ? req.body.templateParams : [],
      segmentFilters: {
        customerIds: chosen.customerIds,
        excludeOptedOut: true,
      },
      scheduledAt: req.body?.scheduledAt ? new Date(req.body.scheduledAt) : new Date(Date.now() + 15000),
      retargetFromCampaignId: req.params.id,
      retargetSegment: segmentKey,
    });

    return res.status(201).json({
      message: 'Retarget campaign scheduled.',
      campaign,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to schedule retarget campaign.' });
  }
});

// ── GET /api/campaigns/customer/:customerId/history ─────────────────────
router.get('/customer/:customerId/history', async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : req.user!.tenantId!;
    const query: any = { customerId: req.params.customerId, jobType: 'broadcast' };
    if (tenantId) query.tenantId = tenantId;

    const messages = await ScheduledMessage.find(query)
      .populate('campaignId', 'name templateName category status')
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const history = messages.map(m => {
      const camp: any = m.campaignId;
      return {
        id: m._id,
        campaignId: camp?._id,
        campaignName: camp?.name || 'WhatsApp Broadcast',
        templateName: camp?.templateName || m.payload?.templateName || 'Template',
        status: m.status,
        scheduledAt: m.scheduledAt,
        executedAt: m.executedAt || m.createdAt
      };
    });

    return res.status(200).json({ history });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
