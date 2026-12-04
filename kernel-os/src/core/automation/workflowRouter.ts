import { Router, Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { requireAuth, requireRole } from '../auth/authMiddleware';
import Workflow from './Workflow';
import WorkflowRun from './WorkflowRun';
import Tenant, { isSmallSeedMode } from '../tenant/Tenant';
import {
  enrollContactsInWorkflow,
  retryFailedWorkflowRun,
  simulateWorkflowGraph
} from './workflowEngine';
import { validateWorkflowGraph } from './workflowValidator';

const router = Router();
router.use(requireAuth);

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
 * POST /api/workflows/runs/:runId/retry
 * Retries a failed workflow run from the exact step that failed.
 */
router.post('/runs/:runId/retry', blockViewer, async (req: Request, res: Response) => {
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
router.post('/runs/:runId/cancel', blockViewer, async (req: Request, res: Response) => {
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
      { 'payload.workflowRunId': run._id.toString(), status: 'pending' },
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

    const { name, description, triggerType, nodes, edges, enabled } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Workflow name is required.' });
    }

    const vertical = resolveActiveVertical(req);
    const sanitizedNodes = normalizeIncomingNodes(nodes);
    const inferredTrigger =
      triggerType ||
      sanitizedNodes.find((n: any) => n.category === 'trigger')?.type ||
      'ctwa_lead';

    const workflow = await Workflow.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      ...(vertical ? { vertical } : {}),
      name: String(name).trim(),
      description: description || '',
      enabled: enabled !== undefined ? Boolean(enabled) : true,
      triggerType: inferredTrigger,
      nodes: sanitizedNodes,
      edges: edges || [],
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
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const { name, description, enabled, triggerType, nodes, edges } = req.body;
    const sanitizedNodes = Array.isArray(nodes) ? normalizeIncomingNodes(nodes) : undefined;
    const inferredTrigger =
      triggerType ||
      sanitizedNodes?.find((n: any) => n.category === 'trigger')?.type;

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
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Workflow not found.' });
    }

    const source = await Workflow.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    }).lean();

    if (!source) return res.status(404).json({ error: 'Workflow not found.' });

    const vertical = source.vertical || resolveActiveVertical(req);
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
