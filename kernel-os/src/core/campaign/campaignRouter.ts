import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth, requireRole, requireTenantAccess, requireActiveBilling } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import { loadSalonTenantCapabilities } from '../salon/salonTierAndRoleGuards';
import {
  createCampaign,
  approveCampaign,
  rejectCampaign,
  getCampaignProgress,
  cancelCampaign,
  pauseCampaign,
  resumeCampaign,
  getCampaignAudit,
  resolveAudience,
  countOptedOutForSegment,
  previewCsvAudience,
  normalizeCampaignVertical,
  getCampaignRetargetSegments,
  estimateCampaignCost,
  RetargetSegmentKey,
  listBroadcastGroups,
  getBroadcastGroupById,
  createBroadcastGroup,
  updateBroadcastGroup,
  deleteBroadcastGroup,
  addBroadcastGroupMembers,
  removeBroadcastGroupMembers,
  updateBroadcastGroupAccess,
} from './broadcastService';
import crypto from 'crypto';
import BroadcastCampaign from './BroadcastCampaign';
import ScheduledMessage from '../queue/ScheduledMessage';
import ShortLink from './ShortLink';
import Customer from '../messaging/Customer';
import Tenant from '../tenant/Tenant';
import User from '../auth/User';
import { canUserViewCustomer, resolvePodUserIds } from '../messaging/leadRoutingService';
import { isSafeExternalWebhookUrl } from '../automation/workflowValidator';
import { assertSafeOutboundUrlSyntax } from '../security/safeHttpClient';
import {
  enqueueBroadcastJobsBulk,
  isBullMqActive,
  removeBullMqJobsByScheduledIds,
} from '../queue/bullmqQueues';

const router = Router();

// All campaign routes require auth + tenant scoping + active billing
router.use(requireAuth, enforceTenantScope, requireActiveBilling);

// ── Validation Schema ───────────────────────────────────────────────────────
const CsvRecipientSchema = z
  .object({
    phone: z.string().trim().min(1),
    name: z.string().optional(),
    extraFields: z.record(z.string(), z.string()).optional(),
  })
  .passthrough();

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

const CreateCampaignSchema = z
  .object({
    tenantId: z.string().min(1),
    name: z.string().min(2).max(200),
    description: z.string().max(500).optional(),
    templateName: z.string().optional(),
    templateLanguage: z.string().default('en'),
    templateCategory: z
      .string()
      .transform((v) => v.trim().toUpperCase())
      .pipe(z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']))
      .optional(),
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
    broadcastGroupId: z.string().optional(),
    segmentFilters: z.object({
      broadcastGroupId: z.string().optional(),
      customerIds: z.array(z.string()).optional(),
      tags: z.array(z.string()).optional(),
      leadStages: z.array(z.string()).optional(),
      chatStatus: z.array(z.string()).optional(),
      excludeOptedOut: z.boolean().default(true).transform(() => true),
      lastInteractionBeforeDays: z.number().min(1).optional(),
      lastInteractionAfterDays: z.number().min(1).optional(),
      channelLabel: z.string().optional(),
      dynamicRules: z.record(z.any()).optional()
    }).default({ excludeOptedOut: true }),
    csvRecipients: z.array(CsvRecipientSchema).max(10000, 'Maximum 10,000 CSV recipients per campaign').optional(),
    scheduledAt: z.string().datetime({ message: 'scheduledAt must be a valid ISO 8601 datetime' })
      .refine(d => new Date(d) > new Date(), 'scheduledAt must be in the future'),
    timezone: z.string().default('Asia/Kolkata'),
    channelMode: z.enum(['whatsapp', 'ai_voice_broadcast']).optional().default('whatsapp'),
    voiceScript: z.string().max(1500).optional(),
    frequencyCapHours: z.number().min(0).max(720).optional(),
    csvVariableMap: z.record(z.string()).optional(),
    abTest: z.object({
      enabled: z.boolean().default(false),
      splitPercent: z.number().min(10).max(90).default(50),
      variantBTemplateName: z.string().optional(),
      variantBTemplateParams: z.array(z.string()).optional(),
      metric: z.enum(['read_rate', 'reply_rate', 'click_rate']).optional().default('reply_rate')
    }).optional(),
    retargetFromCampaignId: z.string().optional(),
    retargetSegment: z.string().optional()
  })
  .superRefine((data, ctx) => {
    if (data.mediaHeaderUrl && data.mediaHeaderUrl.trim()) {
      try {
        assertSafeOutboundUrlSyntax(data.mediaHeaderUrl.trim(), {
          allowHttp: process.env.NODE_ENV !== 'production',
        });
      } catch (err: any) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['mediaHeaderUrl'],
          message: err?.message || 'mediaHeaderUrl must be a safe public https:// URL',
        });
      }
    }
    const trimmedTemplate = String(data.templateName || '').trim();
    if (data.channelMode === 'ai_voice_broadcast') {
      if (!data.voiceScript || !data.voiceScript.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['voiceScript'],
          message: 'voiceScript is required when channelMode is ai_voice_broadcast',
        });
      }
      if (trimmedTemplate && !/^[a-z0-9_]+$/.test(trimmedTemplate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['templateName'],
          message: 'Template name must be lowercase alphanumeric with underscores',
        });
      }
    } else {
      if (!trimmedTemplate || !/^[a-z0-9_]+$/.test(trimmedTemplate)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['templateName'],
          message: 'Template name must be lowercase alphanumeric with underscores',
        });
      }
    }
  });

const PreviewAudienceSchema = z.object({
  tenantId: z.string(),
  templateName: z.string().optional(),
  templateLanguage: z.string().optional(),
  templateCategory: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .pipe(z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']))
    .optional(),
  broadcastGroupId: z.string().optional(),
  domainContext: z.object({
    industry: z.string().optional(),
    filters: z.record(z.any()).optional(),
  }).optional(),
  dynamicRules: z.record(z.any()).optional(),
  segmentFilters: z.object({
    broadcastGroupId: z.string().optional(),
    customerIds: z.array(z.string()).optional(),
    tags: z.array(z.string()).optional(),
    leadStages: z.array(z.string()).optional(),
    chatStatus: z.array(z.string()).optional(),
    excludeOptedOut: z.boolean().default(true).transform(() => true),
    lastInteractionBeforeDays: z.number().optional(),
    lastInteractionAfterDays: z.number().optional(),
    channelLabel: z.string().optional(),
    dynamicRules: z.record(z.any()).optional(),
  }).default({ excludeOptedOut: true }),
  csvRecipients: z.array(CsvRecipientSchema).max(10000, 'Maximum 10,000 CSV recipients per preview').optional(),
});

const UpdateCampaignSchema = z.object({
  name: z.string().trim().min(2).max(200).optional(),
  description: z.string().max(500).optional(),
  scheduledAt: z.string().datetime({ message: 'scheduledAt must be a valid ISO 8601 datetime' }).optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  pacing: z.object({
    ratePerSecond: z.number().min(1).max(200).optional(),
    quietHoursEnabled: z.boolean().optional(),
  }).optional(),
  frequencyCapHours: z.number().min(0).max(720).optional(),
  voiceScript: z.string().max(1500).optional(),
  templateCategory: z
    .string()
    .transform((v) => v.trim().toUpperCase())
    .pipe(z.enum(['MARKETING', 'UTILITY', 'AUTHENTICATION']))
    .optional(),
});

// ── POST /api/campaigns/preview-audience ─────────────────────────────────
// Preview how many customers match the segment BEFORE creating campaign
router.post('/preview-audience', async (req: Request, res: Response) => {
  const parse = PreviewAudienceSchema.safeParse(req.body);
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

    const effectiveSegmentFilters = {
      ...parse.data.segmentFilters,
      ...(parse.data.dynamicRules && !parse.data.segmentFilters.dynamicRules
        ? { dynamicRules: parse.data.dynamicRules }
        : {}),
    };

    const callerScope = { userId: req.user!.userId, role: req.user!.role };
    if (Array.isArray(parse.data.csvRecipients) && parse.data.csvRecipients.length > 0) {
      const csvPreview = await previewCsvAudience(
        parse.data.tenantId,
        parse.data.csvRecipients,
        effectiveSegmentFilters,
        callerScope
      );
      audienceSize = csvPreview.recipients.length;
      optOutExcluded = csvPreview.optOutCount;
    } else {
      const [audience, optedOutCount] = await Promise.all([
        resolveAudience(
          parse.data.tenantId,
          effectiveSegmentFilters,
          parse.data.broadcastGroupId,
          parse.data.domainContext,
          callerScope
        ),
        countOptedOutForSegment(
          parse.data.tenantId,
          effectiveSegmentFilters,
          parse.data.broadcastGroupId,
          parse.data.domainContext,
          callerScope
        ),
      ]);
      audienceSize = audience.length;
      optOutExcluded = optedOutCount;
    }

    const costEstimate = await estimateCampaignCost(parse.data.tenantId, audienceSize, {
      templateName: parse.data.templateName,
      templateLanguage: parse.data.templateLanguage,
      templateCategory: parse.data.templateCategory,
    });

    return res.status(200).json({
      audienceSize,
      optOutExcluded,
      optedOutCount: optOutExcluded,
      templateCategory: costEstimate.templateCategory,
      unitRateINR: costEstimate.unitRateINR,
      estimatedCostINR: costEstimate.estimatedCostINR,
      estimatedCostFormatted: `₹${costEstimate.estimatedCostINR.toFixed(2)}`
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

async function assertSalonBroadcastAllowed(tenantId: string | undefined, res: Response): Promise<boolean> {
  if (!tenantId) return true;
  const targetTenant: any = await Tenant.findById(tenantId).select('vertical').lean().catch(() => null);
  if (String(targetTenant?.vertical || '').toLowerCase() !== 'salon') return true;
  const caps = await loadSalonTenantCapabilities(String(tenantId));
  if (!caps.features.marketingBroadcastsAndAutomations) {
    res.status(403).json({
      success: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      feature: 'marketingBroadcastsAndAutomations',
      currentTier: caps.id,
      requiredTier: 'pro',
      error: 'WhatsApp marketing broadcasts & campaigns require Salon Pro or higher.',
    });
    return false;
  }
  return true;
}

// ── POST /api/campaigns ─────────────────────────────────────────────────
router.post('/', requireRole('AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const parse = CreateCampaignSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json(formatZodValidationError(parse.error));
  }

  // Tenant isolation
  if (req.user!.role !== 'SUPER_ADMIN' && req.user!.tenantId !== parse.data.tenantId) {
    return res.status(403).json({ error: 'Access denied to this tenant.' });
  }

  try {
    // Always enforce Salon broadcast tier using authoritative DB Tenant.vertical (ignores spoofed header/body)
    if (!(await assertSalonBroadcastAllowed(parse.data.tenantId, res))) return;

    const vertical =
      normalizeCampaignVertical(req.headers['x-active-vertical']) ||
      normalizeCampaignVertical(req.body?.vertical) ||
      normalizeCampaignVertical(parse.data.domainContext?.industry);

    const resolvedTemplateName =
      String(parse.data.templateName || '').trim() ||
      (parse.data.channelMode === 'ai_voice_broadcast' ? 'voice_broadcast' : '');

    const campaign = await createCampaign({
      ...parse.data,
      templateName: resolvedTemplateName,
      vertical,
      scheduledAt: new Date(parse.data.scheduledAt),
      createdBy: req.user!.userId,
      creatorRole: req.user!.role
    });

    const isPendingApproval = campaign.status === 'pending_approval';
    return res.status(201).json({
      message: isPendingApproval
        ? 'Campaign submitted for admin approval.'
        : 'Campaign scheduled successfully.',
      campaign: {
        id: campaign._id,
        name: campaign.name,
        vertical: campaign.vertical,
        status: campaign.status,
        templateName: campaign.templateName,
        templateCategory: campaign.templateCategory || 'MARKETING',
        channelMode: campaign.channelMode || 'whatsapp',
        broadcastGroupId: campaign.broadcastGroupId,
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
    const page = Math.max(1, parseInt(req.query.page as string, 10) || 1);
    const parsedLimit = parseInt(req.query.limit as string, 10);
    const limit = Math.min(Math.max(1, Number.isFinite(parsedLimit) && parsedLimit > 0 ? parsedLimit : 200), 500);
    const skip = (page - 1) * limit;

    const query: any = {};
    if (req.user!.role !== 'SUPER_ADMIN') {
      query.tenantId = tenantId;
    } else if (req.query.tenantId) {
      query.tenantId = req.query.tenantId;
    }

    if (typeof req.query.status === 'string' && req.query.status.trim()) {
      query.status = req.query.status.trim();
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

    const [rawCampaigns, total] = await Promise.all([
      BroadcastCampaign.find(query)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('-segmentFilters.customerIds -buttonClickedCustomerIds')
        .lean(),
      BroadcastCampaign.countDocuments(query)
    ]);

    const campaigns = rawCampaigns.map((c: any) => ({
      ...c,
      templateCategory: c.templateCategory || 'MARKETING',
    }));

    return res.status(200).json({ campaigns, total, page, limit });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── PATCH /api/campaigns/:id ─────────────────────────────────────────────
router.patch('/:id', requireRole('AGENT', 'MANAGER', 'TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const parse = UpdateCampaignSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json(formatZodValidationError(parse.error));
  }

  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(404).json({ error: 'Campaign not found.' });
  }

  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }

    const filter: Record<string, any> = { _id: req.params.id };
    if (tenantId) filter.tenantId = tenantId;

    const campaign = await BroadcastCampaign.findOne(filter);
    if (campaign && !(await assertSalonBroadcastAllowed(String(campaign.tenantId), res))) return;
    if (!campaign) {
      return res.status(404).json({ error: 'Campaign not found.' });
    }

    const isAdmin = req.user!.role === 'SUPER_ADMIN' || req.user!.role === 'TENANT_ADMIN';
    if (!isAdmin && String(campaign.createdBy || '') !== String(req.user!.userId || '')) {
      return res.status(403).json({ error: 'Only administrators or the campaign creator can edit this campaign.' });
    }

    if (!['draft', 'scheduled', 'pending_approval'].includes(campaign.status)) {
      return res.status(400).json({
        error: `Cannot edit a campaign in "${campaign.status}" status. Only draft, scheduled, or pending_approval campaigns can be edited.`,
      });
    }

    const data = parse.data;
    if (data.name !== undefined) campaign.name = data.name;
    if (data.description !== undefined) campaign.description = data.description;
    if (data.timezone !== undefined) campaign.timezone = data.timezone;
    if (data.frequencyCapHours !== undefined) campaign.frequencyCapHours = data.frequencyCapHours;
    if (data.templateCategory !== undefined) campaign.templateCategory = data.templateCategory;

    if (data.pacing !== undefined) {
      campaign.pacing = {
        ratePerSecond: data.pacing.ratePerSecond ?? campaign.pacing?.ratePerSecond ?? 80,
        quietHoursEnabled: data.pacing.quietHoursEnabled ?? campaign.pacing?.quietHoursEnabled ?? true,
      };
    }

    let updatedScheduledAt: Date | undefined;
    if (data.scheduledAt !== undefined) {
      const nextDate = new Date(data.scheduledAt);
      if (Number.isNaN(nextDate.getTime())) {
        return res.status(400).json({ error: 'scheduledAt must be a valid ISO 8601 datetime.' });
      }
      campaign.scheduledAt = nextDate;
      updatedScheduledAt = nextDate;
    }

    let updatedVoiceScript: string | undefined;
    if (data.voiceScript !== undefined) {
      if (campaign.channelMode === 'ai_voice_broadcast' && !data.voiceScript.trim()) {
        return res.status(400).json({ error: 'voiceScript cannot be empty for AI voice broadcasts.' });
      }
      campaign.voiceScript = data.voiceScript.trim();
      updatedVoiceScript = campaign.voiceScript;
    }

    await campaign.save();

    if (campaign.status === 'scheduled' && (updatedScheduledAt || updatedVoiceScript !== undefined)) {
      const pendingPatch: Record<string, any> = {};
      if (updatedScheduledAt) pendingPatch.scheduledAt = updatedScheduledAt;
      if (updatedVoiceScript !== undefined) pendingPatch['payload.voiceScript'] = updatedVoiceScript;
      await ScheduledMessage.updateMany(
        { tenantId: campaign.tenantId, campaignId: campaign._id, status: 'pending' },
        { $set: pendingPatch }
      );
      if (updatedScheduledAt && isBullMqActive()) {
        const delayMs = Math.max(0, updatedScheduledAt.getTime() - Date.now());
        const cursor = ScheduledMessage.find({
          tenantId: campaign.tenantId,
          campaignId: campaign._id,
          status: 'pending',
        })
          .select('_id')
          .lean()
          .cursor({ batchSize: 500 });
        const idBatch: string[] = [];
        for await (const job of cursor) {
          idBatch.push(String(job._id));
          if (idBatch.length >= 500) {
            const ids = idBatch.splice(0, 500);
            await removeBullMqJobsByScheduledIds(ids).catch(() => {});
            await enqueueBroadcastJobsBulk(ids.map((scheduledMessageId) => ({ scheduledMessageId, delayMs }))).catch(() => {});
          }
        }
        if (idBatch.length > 0) {
          await removeBullMqJobsByScheduledIds(idBatch).catch(() => {});
          await enqueueBroadcastJobsBulk(idBatch.map((scheduledMessageId) => ({ scheduledMessageId, delayMs }))).catch(() => {});
        }
      }
    }

    return res.status(200).json({
      message: 'Campaign updated successfully.',
      campaign,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to update campaign.' });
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

// ── POST /api/campaigns/:id/approve ──────────────────────────────────────
router.post('/:id/approve', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    if (tenantId && !(await assertSalonBroadcastAllowed(tenantId, res))) return;
    const campaign = await approveCampaign(req.params.id, tenantId, req.user!.userId);
    return res.status(200).json({
      message: 'Campaign approved and scheduled for dispatch.',
      campaign
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── POST /api/campaigns/:id/reject ───────────────────────────────────────
router.post('/:id/reject', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    const reason = req.body?.reason || req.body?.rejectedReason;
    const campaign = await rejectCampaign(req.params.id, tenantId, req.user!.userId, reason);
    return res.status(200).json({
      message: 'Campaign rejected.',
      campaign
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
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
    if (tenantId && !(await assertSalonBroadcastAllowed(tenantId, res))) return;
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

// ── GET /api/campaigns/:id/audit/csv ─────────────────────────────────────
router.get('/:id/audit/csv', async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : (req.user!.tenantId || undefined);
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }
    const audit = await getCampaignAudit(req.params.id, tenantId);
    const esc = (v: unknown) => {
      let s = v === null || v === undefined ? '' : String(v);
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = ['Phone', 'DeliveryStatus', 'DeliveredAt', 'ReadAt', 'RepliedAt', 'ClickedAt', 'ClickedButton', 'WAMID', 'Error'].join(',');
    const rows = (audit.recipients || []).map((r: any) =>
      [
        r.phone,
        r.deliveryStatus || r.status,
        r.deliveredAt ? new Date(r.deliveredAt).toISOString() : '',
        r.readAt ? new Date(r.readAt).toISOString() : '',
        r.repliedAt ? new Date(r.repliedAt).toISOString() : '',
        r.clickedAt ? new Date(r.clickedAt).toISOString() : '',
        r.clickedButtonText || '',
        r.wamid || '',
        r.error || '',
      ]
        .map(esc)
        .join(',')
    );
    const csv = [header, ...rows].join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="campaign-${req.params.id}-audit.csv"`);
    return res.status(200).send(csv);
  } catch (err: any) {
    return res.status(404).json({ error: err.message });
  }
});

// ── POST /api/campaigns/short-links ──────────────────────────────────────
router.post('/short-links', async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? (req.body?.tenantId || req.user!.tenantId) : req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
    const targetUrl = String(req.body?.targetUrl || '').trim();
    let safeRedirectUrl = false;
    try {
      assertSafeOutboundUrlSyntax(targetUrl, { allowHttp: true });
      safeRedirectUrl = isSafeExternalWebhookUrl(targetUrl);
    } catch {
      safeRedirectUrl = false;
    }
    if (!safeRedirectUrl) {
      return res.status(400).json({ error: 'targetUrl must be a safe public https:// or http:// URL.' });
    }
    let doc: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const shortCode = crypto.randomBytes(4).toString('hex');
      try {
        doc = await ShortLink.create({
          shortCode,
          tenantId,
          ...(req.body?.campaignId ? { campaignId: req.body.campaignId } : {}),
          ...(req.body?.customerId ? { customerId: req.body.customerId } : {}),
          targetUrl,
        });
        break;
      } catch (createErr: any) {
        if (createErr?.code === 11000 && attempt < 4) continue;
        throw createErr;
      }
    }
    if (!doc) {
      return res.status(500).json({ error: 'Unable to allocate unique short link code.' });
    }
    const baseUrl = process.env.PUBLIC_APP_URL || `${req.protocol}://${req.get('host')}`;
    return res.status(201).json({
      shortCode: doc.shortCode,
      shortUrl: `${baseUrl}/r/${doc.shortCode}`,
      targetUrl: doc.targetUrl,
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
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
    if (!(await assertSalonBroadcastAllowed(tenantId, res))) return;
    const allowedSegments: RetargetSegmentKey[] = [
      'read_not_replied',
      'delivered_not_read',
      'not_replied',
      'replied',
      'button_clicked',
      'failed',
    ];
    const requestedSegment = String(req.body?.segment || 'read_not_replied') as RetargetSegmentKey;
    if (!allowedSegments.includes(requestedSegment)) {
      return res.status(400).json({ error: `Invalid retarget segment "${requestedSegment}".` });
    }
    const segmentKey = requestedSegment;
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
    if (!/^[a-z0-9_]+$/.test(templateName)) {
      return res.status(400).json({ error: 'templateName must be lowercase alphanumeric with underscores.' });
    }

    const parsedScheduledAt = req.body?.scheduledAt
      ? new Date(req.body.scheduledAt)
      : new Date(Date.now() + 15000);
    if (Number.isNaN(parsedScheduledAt.getTime())) {
      return res.status(400).json({ error: 'scheduledAt must be a valid ISO 8601 datetime.' });
    }

    const campaign = await createCampaign({
      tenantId,
      createdBy: req.user!.userId,
      creatorRole: req.user!.role,
      name: String(req.body?.name || `Retarget (${chosen.label}): ${retargetData.campaignName}`).slice(0, 200),
      templateName,
      templateLanguage: req.body?.templateLanguage || 'en',
      templateCategory: req.body?.templateCategory,
      templateParams: Array.isArray(req.body?.templateParams) ? req.body.templateParams : [],
      segmentFilters: {
        customerIds: chosen.customerIds,
        excludeOptedOut: true,
      },
      scheduledAt: parsedScheduledAt,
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
    const customerId = String(req.params.customerId || '').trim();
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      return res.status(400).json({ error: 'Invalid customerId.' });
    }
    const tenantId = req.user!.role === 'SUPER_ADMIN' ? undefined : req.user!.tenantId!;
    if (req.user!.role !== 'SUPER_ADMIN' && !tenantId) {
      return res.status(403).json({ error: 'No tenant associated with this account.' });
    }

    const customerQuery: any = { _id: new mongoose.Types.ObjectId(customerId), isDeleted: { $ne: true } };
    if (tenantId) customerQuery.tenantId = new mongoose.Types.ObjectId(tenantId);
    const customer = await Customer.findOne(customerQuery).lean();
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found.' });
    }

    if (req.user!.role !== 'SUPER_ADMIN' && req.user!.role !== 'TENANT_ADMIN') {
      const [scopeUser, scopeTenant] = await Promise.all([
        User.findById(req.user!.userId).select('_id role assignedQueues tenantId').lean(),
        Tenant.findById(customer.tenantId).select('settings').lean(),
      ]);
      const podUserIds = scopeUser ? await resolvePodUserIds(scopeUser as any, customer.tenantId.toString()) : [];
      if (
        !scopeUser ||
        !canUserViewCustomer({
          user: scopeUser as any,
          tenant: scopeTenant as any,
          customer: customer as any,
          podUserIds,
        })
      ) {
        return res.status(403).json({ error: 'Access denied to this customer campaign history.' });
      }
    }

    const query: any = { customerId: customer._id, jobType: 'broadcast' };
    if (tenantId) query.tenantId = new mongoose.Types.ObjectId(tenantId);

    const messages = await ScheduledMessage.find(query)
      .populate('campaignId', 'name templateName templateCategory status')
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
        templateCategory: camp?.templateCategory || 'MARKETING',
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

// ═══════════════════════════════════════════════════════════════════════════════
// BROADCAST RECIPIENT GROUPS & DYNAMIC SAVED SEGMENTS ROUTER (/api/broadcast-groups)
// ═══════════════════════════════════════════════════════════════════════════════
export const broadcastGroupsRouter = Router();
broadcastGroupsRouter.use(requireAuth, enforceTenantScope, requireActiveBilling);

function resolveGroupTenantId(req: Request): string | null {
  if (req.user?.role === 'SUPER_ADMIN') {
    const candidate = (req.body?.tenantId || req.query?.tenantId || req.headers['x-tenant-id']) as string | undefined;
    if (candidate) return candidate;
  }
  return req.user?.tenantId || null;
}

broadcastGroupsRouter.get('/', async (req: Request, res: Response) => {
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const groups = await listBroadcastGroups(tenantId, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(200).json({ groups, total: groups.length });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

broadcastGroupsRouter.get('/:id', async (req: Request, res: Response) => {
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const group = await getBroadcastGroupById(tenantId, req.params.id, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

broadcastGroupsRouter.post('/', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot create broadcast groups.' });
  }
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const group = await createBroadcastGroup(tenantId, req.body, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(201).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

broadcastGroupsRouter.put('/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot update broadcast groups.' });
  }
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const group = await updateBroadcastGroup(tenantId, req.params.id, req.body, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

broadcastGroupsRouter.delete('/:id', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot delete broadcast groups.' });
  }
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const result = await deleteBroadcastGroup(tenantId, req.params.id, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(200).json(result);
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

broadcastGroupsRouter.post('/:id/members', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot modify broadcast group members.' });
  }
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const ids = req.body?.customerIds ?? req.body?.customerId;
    const group = await addBroadcastGroupMembers(tenantId, req.params.id, ids, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

broadcastGroupsRouter.delete('/:id/members', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot modify broadcast group members.' });
  }
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const ids =
      req.body?.customerIds ??
      req.body?.customerId ??
      (typeof req.query?.customerIds === 'string' ? req.query.customerIds.split(',') : req.query?.customerId);
    const group = await removeBroadcastGroupMembers(tenantId, req.params.id, ids, {
      userId: req.user!.userId,
      role: req.user!.role,
    });
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

broadcastGroupsRouter.put('/:id/access', async (req: Request, res: Response) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({ error: 'Read-only accounts cannot modify broadcast group access.' });
  }
  const tenantId = resolveGroupTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });
  try {
    const group = await updateBroadcastGroupAccess(
      tenantId,
      req.params.id,
      {
        restrictedToTeams: req.body?.restrictedToTeams,
        allowedUserIds: req.body?.allowedUserIds,
      },
      {
        userId: req.user!.userId,
        role: req.user!.role,
      }
    );
    return res.status(200).json({ group });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});
