import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Customer from '../messaging/Customer';

function normalizeE164Phone(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}
import { requireAuth, requireRole } from '../auth/authMiddleware';
import { enforceTenantScope } from '../auth/enforceTenantScope';
import Workflow from './Workflow';
import WorkflowRun from './WorkflowRun';
import CustomEvent from './CustomEvent';
import Tenant, { isSmallSeedMode } from '../tenant/Tenant';
import {
  enrollContactsInWorkflow,
  fireCustomEvent,
  retryFailedWorkflowRun,
  simulateWorkflowGraph
} from './workflowEngine';
import { validateWorkflowGraph } from './workflowValidator';
import { loadSalonTenantCapabilities } from '../salon/salonTierAndRoleGuards';

async function assertSalonAutomationAllowed(tenantId: string | undefined, res: Response): Promise<boolean> {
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
      error: 'Automated WhatsApp workflows require Salon Pro or higher.',
    });
    return false;
  }
  return true;
}

async function assertSalonWorkflowCreationQuota(
  tenantId: string | undefined,
  vertical: string | undefined,
  res: Response
): Promise<boolean> {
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
      error: 'Automated WhatsApp workflows require Salon Pro or higher.',
    });
    return false;
  }
  if (caps.maxAutomationWorkflows > 0 && caps.maxAutomationWorkflows < 9000) {
    const query: any = { tenantId: new mongoose.Types.ObjectId(tenantId) };
    if (vertical) query.vertical = vertical;
    const currentCount = await Workflow.countDocuments(query);
    if (currentCount >= caps.maxAutomationWorkflows) {
      const nextTier = caps.id === 'basic' ? 'Pro' : 'Ultra';
      const nextCapLabel = caps.id === 'basic' ? 'up to 15 automation workflows' : 'unlimited automation workflows';
      res.status(403).json({
        success: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        feature: 'maxAutomationWorkflows',
        currentTier: caps.id,
        requiredTier: caps.id === 'basic' ? 'pro' : 'ultra',
        currentWorkflows: currentCount,
        maxAutomationWorkflows: caps.maxAutomationWorkflows,
        error: `Your ${caps.label} plan includes up to ${caps.maxAutomationWorkflows} automation workflows. Upgrade to Salon ${nextTier} for ${nextCapLabel}.`,
      });
      return false;
    }
  }
  return true;
}

const router = Router();

/**
 * PUBLIC INBOUND WEBHOOK TRIGGER (Authenticated per-workflow via constant-time hookSecret)
 * Must be registered BEFORE router.use(requireAuth).
 */
router.post('/hook/:workflowId/:hookSecret', async (req: Request, res: Response) => {
  try {
    const { workflowId, hookSecret } = req.params;
    if (!mongoose.Types.ObjectId.isValid(workflowId) || !hookSecret) {
      return res.status(404).json({ error: 'Webhook endpoint not found.' });
    }

    const wf = await Workflow.findOne({ _id: workflowId }, null, { controlPlaneBypass: true } as any);
    if (!wf || !wf.enabled) {
      return res.status(404).json({ error: 'Workflow not found or disabled.' });
    }

    const expectedSecret = String(
      wf.triggerConfig?.hookSecret ||
        wf.nodes.find((n) => n.type === 'trigger_inbound_webhook')?.config?.hookSecret ||
        ''
    );
    if (!expectedSecret) {
      return res.status(403).json({ error: 'Inbound webhook secret not configured.' });
    }

    const a = Buffer.from(expectedSecret, 'utf8');
    const b = Buffer.from(String(hookSecret), 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid webhook secret.' });
    }

    const rawPhone = String(req.body?.phone || req.body?.mobile || req.body?.to || '').trim();
    const cleanPhone = rawPhone ? normalizeE164Phone(rawPhone) || rawPhone : '';
    let customer = cleanPhone
      ? await Customer.findOne({ tenantId: wf.tenantId, phone: cleanPhone, isDeleted: { $ne: true } })
      : null;

    if (!customer && cleanPhone) {
      customer = await Customer.create({
        tenantId: wf.tenantId,
        phone: cleanPhone,
        name: String(req.body?.name || req.body?.customerName || 'Webhook Lead').trim(),
        email: req.body?.email ? String(req.body.email).trim() : undefined,
        optInStatus: 'opted_in',
        sourceChannel: 'api_webhook',
      });
    }

    if (!customer) {
      return res.status(400).json({ error: 'Provide a phone field in webhook JSON payload to enroll contact.' });
    }

    const enrollResult = await enrollContactsInWorkflow(
      wf.tenantId.toString(),
      wf._id.toString(),
      [customer._id.toString()],
      {
        triggerEvent: 'inbound_webhook',
        variables: {
          webhookBody: req.body || {},
          webhookHeaders: { contentType: req.headers['content-type'] || '' },
        },
      }
    );

    return res.status(200).json({
      success: true,
      workflowId: wf._id.toString(),
      enrolledCount: enrollResult.enrolledCount,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Inbound webhook trigger failed.' });
  }
});

router.use(requireAuth);
router.use(enforceTenantScope);

const VALID_VERTICALS = ['dental', 'salon', 'developer_os', 'broker_os'] as const;
type ActiveVertical = (typeof VALID_VERTICALS)[number];

function resolveActiveVertical(req: Request): ActiveVertical | undefined {
  const rawVert = (req.body?.vertical || req.query.vertical || req.headers['x-active-vertical']) as
    | string
    | undefined;
  if (!rawVert || typeof rawVert !== 'string') return undefined;
  const normalized = rawVert.trim().toLowerCase();
  return (VALID_VERTICALS as readonly string[]).includes(normalized)
    ? (normalized as ActiveVertical)
    : undefined;
}

const blockViewer = (req: Request, res: Response, next: NextFunction) => {
  if (req.user?.role === 'VIEWER') {
    return res.status(403).json({
      error: 'Access denied. Viewers are not permitted to execute or modify workflow runs.'
    });
  }
  return next();
};

async function resolveTenantId(req: Request): Promise<string | null> {
  if (req.user?.tenantId) return req.user.tenantId;
  if (req.user?.role === 'SUPER_ADMIN') {
    const requested = req.query.tenantId || req.body?.tenantId;
    if (requested) return String(requested);
    const demo = (await Tenant.findOne({ slug: 'tharo-demo' })) || (await Tenant.findOne({}));
    if (demo) return demo._id.toString();
  }
  return null;
}

function getDefaultSeededWorkflow(tenantId: string) {
  return {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    name: 'CTWA Ad Lead Bot',
    description: 'Instant WhatsApp welcome for Click-to-WhatsApp ads with timed follow-up and payment recovery.',
    enabled: true,
    triggerType: 'ctwa_lead',
    nodes: [
      {
        id: 'node-trigger-1',
        type: 'trigger_ctwa',
        label: 'On Lead from CTWA Ad',
        category: 'trigger',
        x: 60,
        y: 140,
        config: { campaign: 'All Campaigns' }
      },
      {
        id: 'node-send-text-1',
        type: 'send_text',
        label: 'Send Welcome Reply',
        category: 'messaging',
        x: 420,
        y: 140,
        config: {
          message: 'Hello {{first_name}}, thanks for contacting us. Reply BOOK to reserve your slot or ask any question.'
        }
      },
      {
        id: 'node-delay-1',
        type: 'time_delay',
        label: 'Wait 15 Minutes',
        category: 'logic',
        x: 780,
        y: 140,
        config: { duration: 15, unit: 'minutes' }
      },
      {
        id: 'node-condition-1',
        type: 'condition',
        label: 'Check Advance Payment',
        category: 'logic',
        x: 1120,
        y: 140,
        config: { conditionRule: 'advance_paid', operator: 'equals', value: 'paid' }
      },
      {
        id: 'node-capi-1',
        type: 'capi_milestone',
        label: 'Dispatch Meta CAPI Purchase',
        category: 'connectors',
        x: 1500,
        y: 60,
        config: { eventName: 'Purchase', value: 1500 }
      },
      {
        id: 'node-payment-1',
        type: 'payment_razorpay',
        label: 'Send Razorpay Payment Link',
        category: 'connectors',
        x: 1500,
        y: 260,
        config: { amount: 1500, description: 'Priority Slot Advance' }
      }
    ],
    edges: [
      { id: 'edge-1', source: 'node-trigger-1', target: 'node-send-text-1' },
      { id: 'edge-2', source: 'node-send-text-1', target: 'node-delay-1' },
      { id: 'edge-3', source: 'node-delay-1', target: 'node-condition-1' },
      { id: 'edge-4', source: 'node-condition-1', sourceHandle: 'true', target: 'node-capi-1', label: 'Paid' },
      { id: 'edge-5', source: 'node-condition-1', sourceHandle: 'false', target: 'node-payment-1', label: 'Unpaid' }
    ],
    executionStats: {
      totalRuns: 0,
      successfulRuns: 0,
      failedRuns: 0
    }
  };
}

/**
 * GET /api/workflows
 * Returns all workflows for active tenant. Seeds 1 starter if empty.
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const vertical = resolveActiveVertical(req);

    const query: any = { tenantId: new mongoose.Types.ObjectId(tenantId) };
    if (vertical === 'dental') {
      query.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else if (vertical) {
      query.vertical = vertical;
    }

    let workflows = await Workflow.find(query).sort({ updatedAt: -1 });

    if (workflows.length === 0 && !(await isSmallSeedMode(tenantId, vertical || 'dental'))) {
      const seededDoc: any = getDefaultSeededWorkflow(tenantId);
      if (vertical) seededDoc.vertical = vertical;
      const seeded = await Workflow.create(seededDoc);
      workflows = [seeded];
    }

    return res.json({ success: true, workflows });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/workflows/health
 * Aggregates recent 24h failures, waiting/stuck runs, and static validator errors across all workflows
 * in a single lightweight payload for Suggestions Hub and Automation Studio.
 */
router.get('/health', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const tenantObjId = new mongoose.Types.ObjectId(tenantId);
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const vertical = resolveActiveVertical(req);
    const wfQuery: any = { tenantId: tenantObjId };
    if (vertical === 'dental') {
      wfQuery.$or = [{ vertical: 'dental' }, { vertical: { $exists: false } }];
    } else if (vertical) {
      wfQuery.vertical = vertical;
    }

    const workflows = await Workflow.find(wfQuery).sort({ updatedAt: -1 }).lean();
    const workflowIds = workflows.map((wf) => wf._id);

    const [recentFailures, activeRuns] =
      workflowIds.length === 0
        ? [[], []]
        : await Promise.all([
            WorkflowRun.find({
              tenantId: tenantObjId,
              workflowId: { $in: workflowIds },
              status: 'failed',
              $or: [{ completedAt: { $gte: since24h } }, { createdAt: { $gte: since24h } }]
            })
              .sort({ createdAt: -1 })
              .limit(50)
              .lean(),
            WorkflowRun.find({
              tenantId: tenantObjId,
              workflowId: { $in: workflowIds },
              status: { $in: ['running', 'waiting_reply', 'scheduled_delay'] }
            })
              .sort({ updatedAt: 1 })
              .limit(100)
              .lean()
          ]);

    const failureMap = new Map<string, typeof recentFailures>();
    for (const run of recentFailures) {
      const wfKey = String(run.workflowId);
      const bucket = failureMap.get(wfKey) || [];
      bucket.push(run);
      failureMap.set(wfKey, bucket);
    }

    const activeMap = new Map<string, { total: number; stuck24h: number }>();
    for (const run of activeRuns) {
      const wfKey = String(run.workflowId);
      const curr = activeMap.get(wfKey) || { total: 0, stuck24h: 0 };
      curr.total += 1;
      const updatedTime = run.updatedAt ? new Date(run.updatedAt).getTime() : 0;
      if (updatedTime > 0 && updatedTime < since24h.getTime()) {
        curr.stuck24h += 1;
      }
      activeMap.set(wfKey, curr);
    }

    const workflowHealth = workflows.map((wf) => {
      const wfId = String(wf._id);
      const validation = validateWorkflowGraph(wf.nodes || [], wf.edges || []);
      const wfFailures = failureMap.get(wfId) || [];
      const latestFailure = wfFailures[0];
      const latestFailedStep = (latestFailure?.steps || [])
        .slice()
        .reverse()
        .find((s: { status?: string; nodeId?: string; nodeLabel?: string }) => s.status === 'failed');
      const activeStats = activeMap.get(wfId) || { total: 0, stuck24h: 0 };

      return {
        _id: wfId,
        name: wf.name,
        enabled: Boolean(wf.enabled),
        triggerType: wf.triggerType,
        failedLast24h: wfFailures.length,
        lastFailedRunId: latestFailure ? String(latestFailure._id) : null,
        lastFailedAt: latestFailure?.completedAt || latestFailure?.createdAt || null,
        lastFailedNodeId: latestFailedStep?.nodeId || null,
        lastFailedNodeLabel: latestFailedStep?.nodeLabel || null,
        lastFailedMessage: latestFailure?.errorMessage || null,
        activeWaitingRuns: activeStats.total,
        stuckWaitingRuns: activeStats.stuck24h,
        validatorErrorCount: validation.errors.length,
        validatorFirstErrorNodeId: validation.errors[0]?.nodeId || null,
        validatorFirstErrorMessage: validation.errors[0]?.message || null
      };
    });

    return res.json({
      success: true,
      summary: {
        totalWorkflows: workflows.length,
        activeWorkflows: workflows.filter((w) => w.enabled).length,
        pausedWorkflows: workflows.filter((w) => !w.enabled).length,
        failedLast24hTotal: recentFailures.length,
        activeWaitingTotal: activeRuns.length,
        stuckWaitingTotal: workflowHealth.reduce((acc, w) => acc + w.stuckWaitingRuns, 0),
        validatorErrorWorkflows: workflowHealth.filter((w) => w.validatorErrorCount > 0).length
      },
      workflows: workflowHealth
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/workflows/runs/customer/:customerId
 * Must appear before GET /:id so "runs" is not parsed as an ID.
 */
router.get('/runs/customer/:customerId', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.customerId)) {
      return res.json({ success: true, runs: [] });
    }

    const runs = await WorkflowRun.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      customerId: new mongoose.Types.ObjectId(req.params.customerId)
    })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean();

    return res.json({ success: true, runs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/workflows/:id/funnel
 * Aggregates WorkflowRun stepLogs/steps per nodeId for step-level drop-off & latency analytics.
 */
router.get('/:id/funnel', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const tId = new mongoose.Types.ObjectId(tenantId);
    const wfId = new mongoose.Types.ObjectId(req.params.id);

    const [workflow, totalRuns, aggregated] = await Promise.all([
      Workflow.findOne({ _id: wfId, tenantId: tId }).select('name nodes executionStats').lean(),
      WorkflowRun.countDocuments({ tenantId: tId, workflowId: wfId }),
      WorkflowRun.aggregate([
        { $match: { tenantId: tId, workflowId: wfId } },
        {
          $project: {
            runId: '$_id',
            entries: { $ifNull: ['$steps', '$stepLogs'] }
          }
        },
        { $unwind: '$entries' },
        {
          $group: {
            _id: '$entries.nodeId',
            nodeLabel: { $last: '$entries.nodeLabel' },
            nodeType: { $last: '$entries.nodeType' },
            enteredRuns: { $addToSet: '$runId' },
            completedCount: {
              $sum: { $cond: [{ $eq: ['$entries.status', 'executed'] }, 1, 0] }
            },
            failedCount: {
              $sum: { $cond: [{ $eq: ['$entries.status', 'failed'] }, 1, 0] }
            },
            waitingCount: {
              $sum: {
                $cond: [{ $in: ['$entries.status', ['waiting', 'scheduled']] }, 1, 0]
              }
            },
            durationSamples: {
              $push: {
                $cond: [
                  { $gte: ['$entries.durationMs', 0] },
                  '$entries.durationMs',
                  '$$REMOVE'
                ]
              }
            }
          }
        },
        {
          $project: {
            _id: 0,
            nodeId: '$_id',
            nodeLabel: 1,
            nodeType: 1,
            enteredCount: { $size: '$enteredRuns' },
            completedCount: 1,
            failedCount: 1,
            waitingCount: 1,
            avgDurationMs: {
              $cond: [
                { $gt: [{ $size: '$durationSamples' }, 0] },
                { $round: [{ $avg: '$durationSamples' }, 1] },
                0
              ]
            }
          }
        }
      ])
    ]);

    if (!workflow) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const statsByNode = new Map<string, any>();
    for (const row of aggregated) {
      statsByNode.set(String(row.nodeId), row);
    }

    const seen = new Set<string>();
    const funnel: any[] = [];

    for (const node of workflow.nodes || []) {
      seen.add(node.id);
      const stat = statsByNode.get(node.id);
      const enteredCount = stat?.enteredCount || 0;
      const completedCount = stat?.completedCount || 0;
      const failedCount = stat?.failedCount || 0;
      const waitingCount = stat?.waitingCount || 0;
      const dropOffCount = Math.max(0, enteredCount - completedCount);
      const dropOffRate =
        enteredCount > 0 ? Number(((dropOffCount / enteredCount) * 100).toFixed(2)) : 0;
      funnel.push({
        nodeId: node.id,
        nodeLabel: node.label || stat?.nodeLabel || node.id,
        nodeType: node.type || stat?.nodeType || 'unknown',
        enteredCount,
        completedCount,
        failedCount,
        waitingCount,
        dropOffRate,
        avgDurationMs: stat?.avgDurationMs || 0
      });
    }

    for (const row of aggregated) {
      const id = String(row.nodeId);
      if (seen.has(id)) continue;
      const enteredCount = row.enteredCount || 0;
      const completedCount = row.completedCount || 0;
      const dropOffCount = Math.max(0, enteredCount - completedCount);
      funnel.push({
        nodeId: id,
        nodeLabel: row.nodeLabel || id,
        nodeType: row.nodeType || 'unknown',
        enteredCount,
        completedCount,
        failedCount: row.failedCount || 0,
        waitingCount: row.waitingCount || 0,
        dropOffRate:
          enteredCount > 0 ? Number(((dropOffCount / enteredCount) * 100).toFixed(2)) : 0,
        avgDurationMs: row.avgDurationMs || 0
      });
    }

    return res.json({
      success: true,
      workflowId: req.params.id,
      workflowName: workflow.name,
      totalRuns,
      funnel
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/workflows/runs/:runId/retry
 * Retries a failed workflow run from the exact step that failed.
 */
router.post('/runs/:runId/retry', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.runId)) {
      return res.status(404).json({ error: 'Workflow run not found.' });
    }

    const updatedRun = await retryFailedWorkflowRun(tenantId, req.params.runId);
    return res.json({ success: true, run: updatedRun });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/**
 * POST /api/workflows/runs/:runId/cancel
 * Cancels an active waiting/scheduled workflow run and its pending timer jobs.
 */
router.post('/runs/:runId/cancel', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.runId)) {
      return res.status(404).json({ error: 'Workflow run not found.' });
    }

    const run = await WorkflowRun.findOneAndUpdate(
      {
        _id: req.params.runId,
        tenantId: new mongoose.Types.ObjectId(tenantId),
        status: { $in: ['running', 'waiting_reply', 'scheduled_delay'] }
      },
      {
        $set: {
          status: 'cancelled',
          errorMessage: 'Cancelled manually from Automation Studio',
          completedAt: new Date()
        }
      },
      { new: true }
    );

    if (!run) {
      return res.status(404).json({ error: 'Active workflow run not found.' });
    }

    const ScheduledMessage = (await import('../queue/ScheduledMessage')).default;
    await ScheduledMessage.updateMany(
      { tenantId: run.tenantId, 'payload.workflowRunId': run._id.toString(), status: 'pending' },
      { $set: { status: 'cancelled' } }
    );

    return res.json({ success: true, run });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/workflows/:id
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const workflow = await Workflow.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });

    if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
    return res.json({ success: true, workflow });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * Normalize incoming frontend workflow nodes so either flat { x, y }
 * or nested { position: { x, y } } coordinates persist cleanly in MongoDB.
 */
function normalizeIncomingNodes(rawNodes: unknown): any[] {
  if (!Array.isArray(rawNodes)) return [];
  return rawNodes.map((n: any, idx: number) => ({
    id: String(n.id || `node_${idx}`),
    type: String(n.type || 'send_text'),
    label: String(n.label || 'Workflow Step'),
    category: ['trigger', 'messaging', 'connectors', 'logic', 'crm'].includes(n.category)
      ? n.category
      : 'crm',
    x: typeof n.x === 'number' ? n.x : Number(n.position?.x ?? 80 + idx * 320),
    y: typeof n.y === 'number' ? n.y : Number(n.position?.y ?? 180),
    config: n.config && typeof n.config === 'object' ? n.config : {}
  }));
}

/**
 * POST /api/workflows
 */
router.post('/', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const vertical = resolveActiveVertical(req);
    if (!(await assertSalonWorkflowCreationQuota(tenantId, vertical || undefined, res))) return;

    const { name, description, triggerType, triggerConfig, nodes, edges, enabled } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Workflow name is required.' });
    }

    const sanitizedNodes = normalizeIncomingNodes(nodes);
    const sanitizedEdges = Array.isArray(edges) ? edges : [];
    const shouldEnable = enabled !== undefined ? Boolean(enabled) : true;
    if (shouldEnable) {
      const validation = validateWorkflowGraph(sanitizedNodes, sanitizedEdges);
      if (!validation.valid) {
        return res.status(400).json({
          error: validation.errors[0]?.message || 'Fix workflow configuration errors before activating.',
          validation
        });
      }
    }
    const triggerNode = sanitizedNodes.find((n: any) => n.category === 'trigger');
    const inferredTrigger =
      triggerType ||
      triggerNode?.type ||
      'ctwa_lead';
    const resolvedTriggerConfig =
      triggerConfig && typeof triggerConfig === 'object'
        ? { ...triggerConfig }
        : triggerNode?.config && typeof triggerNode.config === 'object'
        ? { ...triggerNode.config }
        : {};
    if (inferredTrigger === 'trigger_inbound_webhook' && !resolvedTriggerConfig.hookSecret) {
      resolvedTriggerConfig.hookSecret = crypto.randomBytes(16).toString('hex');
    }

    const workflow = await Workflow.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      ...(vertical ? { vertical } : {}),
      name: String(name).trim(),
      description: description || '',
      enabled: shouldEnable,
      triggerType: inferredTrigger,
      ...(resolvedTriggerConfig ? { triggerConfig: resolvedTriggerConfig } : {}),
      nodes: sanitizedNodes,
      edges: sanitizedEdges,
      executionStats: { totalRuns: 0, successfulRuns: 0, failedRuns: 0 }
    });

    return res.status(201).json({ success: true, workflow });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * PUT /api/workflows/:id
 */
router.put('/:id', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!(await assertSalonAutomationAllowed(tenantId, res))) return;
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const { name, description, enabled, triggerType, triggerConfig, nodes, edges } = req.body;
    const sanitizedNodes = Array.isArray(nodes) ? normalizeIncomingNodes(nodes) : undefined;
    const triggerNode = sanitizedNodes?.find((n: any) => n.category === 'trigger');
    const inferredTrigger =
      triggerType ||
      triggerNode?.type;
    const resolvedTriggerConfig =
      triggerConfig && typeof triggerConfig === 'object'
        ? { ...triggerConfig }
        : triggerNode?.config && typeof triggerNode.config === 'object'
        ? { ...triggerNode.config }
        : {};
    if (inferredTrigger === 'trigger_inbound_webhook' && !resolvedTriggerConfig.hookSecret) {
      resolvedTriggerConfig.hookSecret = crypto.randomBytes(16).toString('hex');
    }

    if (enabled === true) {
      const existing = await Workflow.findOne({
        _id: req.params.id,
        tenantId: new mongoose.Types.ObjectId(tenantId)
      }).lean();
      if (!existing) return res.status(404).json({ error: 'Workflow not found.' });
      const checkNodes = sanitizedNodes || existing.nodes || [];
      const checkEdges = Array.isArray(edges) ? edges : existing.edges || [];
      const validation = validateWorkflowGraph(checkNodes, checkEdges);
      if (!validation.valid) {
        return res.status(400).json({
          error: validation.errors[0]?.message || 'Fix workflow configuration errors before activating.',
          validation
        });
      }
    }

    const workflow = await Workflow.findOneAndUpdate(
      { _id: req.params.id, tenantId: new mongoose.Types.ObjectId(tenantId) },
      {
        $set: {
          ...(name && { name: String(name).trim() }),
          ...(description !== undefined && { description }),
          ...(enabled !== undefined && { enabled: Boolean(enabled) }),
          ...(inferredTrigger && { triggerType: inferredTrigger }),
          ...(Object.keys(resolvedTriggerConfig).length > 0 ? { triggerConfig: resolvedTriggerConfig } : {}),
          ...(sanitizedNodes && { nodes: sanitizedNodes }),
          ...(edges && { edges })
        }
      },
      { new: true }
    );

    if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
    return res.json({ success: true, workflow });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/workflows/:id/duplicate
 */
router.post('/:id/duplicate', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!(await assertSalonAutomationAllowed(tenantId, res))) return;
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const source = await Workflow.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    }).lean();

    if (!source) return res.status(404).json({ error: 'Workflow not found.' });

    const vertical = source.vertical || resolveActiveVertical(req);
    if (!(await assertSalonWorkflowCreationQuota(tenantId, vertical || undefined, res))) return;
    const clone = await Workflow.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      ...(vertical ? { vertical } : {}),
      name: `${source.name} (Copy)`,
      description: source.description || '',
      enabled: false,
      triggerType: source.triggerType,
      nodes: source.nodes || [],
      edges: source.edges || [],
      executionStats: { totalRuns: 0, successfulRuns: 0, failedRuns: 0 }
    });

    return res.status(201).json({ success: true, workflow: clone });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/workflows/:id
 */
router.delete('/:id', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    await Workflow.findOneAndDelete({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });
    await WorkflowRun.deleteMany({
      workflowId: new mongoose.Types.ObjectId(req.params.id),
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });

    return res.json({ success: true, message: 'Workflow deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/workflows/:id/runs
 * Optional query filters: ?status=failed|completed|waiting_reply|scheduled_delay|cancelled&since=24h|7d|<ISO>
 */
router.get('/:id/runs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.json({ success: true, runs: [] });
    }

    const query: Record<string, any> = {
      tenantId: new mongoose.Types.ObjectId(tenantId),
      workflowId: new mongoose.Types.ObjectId(req.params.id)
    };

    const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    if (
      statusParam &&
      ['running', 'waiting_reply', 'scheduled_delay', 'completed', 'failed', 'cancelled'].includes(
        statusParam
      )
    ) {
      query.status = statusParam;
    }

    const sinceParam = typeof req.query.since === 'string' ? req.query.since.trim() : '';
    if (sinceParam) {
      let sinceDate: Date | null = null;
      if (sinceParam === '24h') {
        sinceDate = new Date(Date.now() - 24 * 60 * 60 * 1000);
      } else if (sinceParam === '7d') {
        sinceDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      } else {
        const parsed = new Date(sinceParam);
        if (!Number.isNaN(parsed.getTime())) sinceDate = parsed;
      }
      if (sinceDate) {
        query.createdAt = { $gte: sinceDate };
      }
    }

    const runs = await WorkflowRun.find(query)
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.json({ success: true, runs });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/workflows/:id/enroll
 * Triggers workflow manually for one or more selected contacts (Contacts / Chats).
 */
router.post('/:id/enroll', blockViewer, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!(await assertSalonAutomationAllowed(tenantId, res))) return;

    const customerIds: string[] = Array.isArray(req.body?.customerIds)
      ? req.body.customerIds
      : req.body?.customerId
      ? [String(req.body.customerId)]
      : [];

    if (customerIds.length === 0) {
      return res.status(400).json({ error: 'At least one customerId is required.' });
    }

    const result = await enrollContactsInWorkflow(tenantId, req.params.id, customerIds);
    return res.json({
      success: true,
      ...result,
      message: `Enrolled ${result.enrolledCount} contact(s) into workflow.`
    });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

/**
 * POST /api/workflows/:id/simulate
 * Dry-run traversal across submitted or stored graph nodes & edges.
 */
router.post('/:id/simulate', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    let nodes = Array.isArray(req.body?.nodes) ? req.body.nodes : null;
    let edges = Array.isArray(req.body?.edges) ? req.body.edges : null;

    if (!nodes && mongoose.Types.ObjectId.isValid(req.params.id)) {
      const workflow = await Workflow.findOne({
        _id: req.params.id,
        tenantId: new mongoose.Types.ObjectId(tenantId)
      }).lean();
      if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });
      nodes = workflow.nodes;
      edges = workflow.edges || [];
    }

    if (!nodes || nodes.length === 0) {
      return res.status(400).json({ error: 'Workflow has no nodes to simulate.' });
    }

    const simulation = simulateWorkflowGraph(nodes, edges || [], {
      sampleName: req.body?.sampleName,
      sampleText: req.body?.sampleText,
      conditionResult: req.body?.conditionResult,
      workingHoursOpen: req.body?.workingHoursOpen,
      buttonIndex: req.body?.buttonIndex,
      startTriggerId: req.body?.startTriggerId,
      simulateWaitOutcome: req.body?.simulateWaitOutcome,
      simulatedReplyText: req.body?.simulatedReplyText
    });

    return res.json({
      success: true,
      workflowId: req.params.id,
      totalSteps: simulation.steps.length,
      steps: simulation.steps,
      chatPreview: simulation.chatPreview,
      validation: simulation.validation,
      executedNodeIds: simulation.executedNodeIds,
      failedNodeId: simulation.failedNodeId,
      finalVariables: simulation.finalVariables
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;

// ═══════════════════════════════════════════════════════════════════════════════
// CUSTOM EVENTS REGISTRY & FIRE ENGINE ROUTER (/api/custom-events)
// ═══════════════════════════════════════════════════════════════════════════════
export async function listTenantCustomEvents(tenantId: string) {
  return CustomEvent.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
    .sort({ createdAt: -1 })
    .lean();
}

export async function createTenantCustomEvent(tenantId: string, body: any) {
  const name = String(body?.name || '').trim();
  const rawKey = String(body?.key || name).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
  if (!name || !rawKey) {
    throw Object.assign(new Error('Custom event name and key are required.'), { status: 400 });
  }
  try {
    const doc = await CustomEvent.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      name: name.slice(0, 140),
      key: rawKey.slice(0, 120),
      description: String(body?.description || '').trim().slice(0, 500),
      propertiesSchema: body?.propertiesSchema ?? {},
    });
    return doc;
  } catch (err: any) {
    if (err?.code === 11000) {
      throw Object.assign(new Error(`Custom event with key "${rawKey}" already exists.`), { status: 409 });
    }
    throw err;
  }
}

export const customEventsRouter = Router();
customEventsRouter.use(requireAuth);
customEventsRouter.use(enforceTenantScope);

customEventsRouter.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const events = await listTenantCustomEvents(tenantId);
    return res.json({ success: true, events });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

customEventsRouter.post('/', blockViewer, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const event = await createTenantCustomEvent(tenantId, req.body);
    return res.status(201).json({ success: true, event });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});

customEventsRouter.put('/:id', blockViewer, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Custom event not found.' });
    }
    const patch: Record<string, any> = {};
    if (req.body?.name !== undefined) patch.name = String(req.body.name).trim().slice(0, 140);
    if (req.body?.key !== undefined) {
      const k = String(req.body.key).trim().toLowerCase().replace(/[^a-z0-9_.-]/g, '_');
      if (!k) return res.status(400).json({ error: 'Custom event key cannot be empty.' });
      patch.key = k.slice(0, 120);
    }
    if (req.body?.description !== undefined) {
      patch.description = String(req.body.description || '').trim().slice(0, 500);
    }
    if (req.body?.propertiesSchema !== undefined) {
      patch.propertiesSchema = req.body.propertiesSchema;
    }
    const event = await CustomEvent.findOneAndUpdate(
      { _id: req.params.id, tenantId: new mongoose.Types.ObjectId(tenantId) },
      { $set: patch },
      { new: true }
    );
    if (!event) return res.status(404).json({ error: 'Custom event not found.' });
    return res.json({ success: true, event });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'A custom event with this key already exists.' });
    }
    return res.status(400).json({ error: err.message });
  }
});

customEventsRouter.delete('/:id', requireRole('SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER'), async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Custom event not found.' });
    }
    const deleted = await CustomEvent.findOneAndDelete({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId),
    });
    if (!deleted) return res.status(404).json({ error: 'Custom event not found.' });
    return res.json({ success: true, message: 'Custom event deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

customEventsRouter.post('/fire', blockViewer, async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const eventKey = String(req.body?.eventKey || req.body?.key || '').trim();
    const result = await fireCustomEvent(tenantId, eventKey, {
      customerId: req.body?.customerId ? String(req.body.customerId) : undefined,
      phone: req.body?.phone ? String(req.body.phone) : undefined,
      customerName: req.body?.customerName ? String(req.body.customerName) : undefined,
      properties: req.body?.properties,
      vertical: resolveActiveVertical(req),
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(err.status || 400).json({ error: err.message });
  }
});
