import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRole, requireTenantAccess, requireActiveBilling } from '../auth/authMiddleware';
import { createCampaign, getCampaignProgress, cancelCampaign, resolveAudience } from './broadcastService';
import BroadcastCampaign from './BroadcastCampaign';

const router = Router();

// All campaign routes require auth + active billing
router.use(requireAuth, requireActiveBilling);

// ── Validation Schema ───────────────────────────────────────────────────────
const CreateCampaignSchema = z.object({
  tenantId: z.string().min(1),
  name: z.string().min(2).max(200),
  description: z.string().max(500).optional(),
  templateName: z.string().regex(/^[a-z0-9_]+$/, 'Template name must be lowercase alphanumeric with underscores'),
  templateLanguage: z.string().default('en'),
  templateParams: z.array(z.string()).default([]),
  channelPhoneNumberId: z.string().optional(),
  segmentFilters: z.object({
    customerIds: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
    leadStages: z.array(z.string()).optional(),
    chatStatus: z.array(z.string()).optional(),
    excludeOptedOut: z.boolean().default(true),
    lastInteractionBeforeDays: z.number().min(1).optional(),
    lastInteractionAfterDays: z.number().min(1).optional(),
    channelLabel: z.string().optional()
  }),
  scheduledAt: z.string().datetime({ message: 'scheduledAt must be a valid ISO 8601 datetime' })
    .refine(d => new Date(d) > new Date(), 'scheduledAt must be in the future'),
  timezone: z.string().default('Asia/Kolkata')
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
    })
  });

  const parse = schema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  // Verify tenant access
  if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== parse.data.tenantId) {
    return res.status(403).json({ error: 'Access denied to this tenant.' });
  }

  try {
    const audience = await resolveAudience(parse.data.tenantId, parse.data.segmentFilters);
    const estimatedCost = audience.length * 0.85;

    return res.status(200).json({
      audienceSize: audience.length,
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
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  // Tenant isolation
  if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== parse.data.tenantId) {
    return res.status(403).json({ error: 'Access denied to this tenant.' });
  }

  try {
    const campaign = await createCampaign({
      ...parse.data,
      scheduledAt: new Date(parse.data.scheduledAt),
      createdBy: req.user!.userId
    });

    return res.status(201).json({
      message: 'Campaign scheduled successfully.',
      campaign: {
        id: campaign._id,
        name: campaign.name,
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
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const skip = (page - 1) * limit;

    const query: any = {};
    if (req.user!.role !== 'SUPER_ADMIN') {
      query.tenantId = tenantId;
    } else if (req.query.tenantId) {
      query.tenantId = req.query.tenantId;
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
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : req.user!.tenantId!;
    const progress = await getCampaignProgress(req.params.id, tenantId as string);
    return res.status(200).json(progress);
  } catch (err: any) {
    return res.status(404).json({ error: err.message });
  }
});

// ── POST /api/campaigns/:id/cancel ───────────────────────────────────────
router.post('/:id/cancel', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : req.user!.tenantId!;
    await cancelCampaign(req.params.id, tenantId as string);
    return res.status(200).json({ message: 'Campaign cancelled successfully.' });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

export default router;
