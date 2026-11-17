import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import Workflow from './Workflow';
import WorkflowRun from './WorkflowRun';
import Tenant from '../tenant/Tenant';
import {
  enrollContactsInWorkflow,
  simulateWorkflowGraph
} from './workflowEngine';

const router = Router();
router.use(requireAuth);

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

    let workflows = await Workflow.find({ tenantId: new mongoose.Types.ObjectId(tenantId) })
      .sort({ updatedAt: -1 });

    if (workflows.length === 0) {
      const seeded = await Workflow.create(getDefaultSeededWorkflow(tenantId));
      workflows = [seeded];
    }

    return res.json({ success: true, workflows });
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
router.post('/', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const { name, description, triggerType, nodes, edges, enabled } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Workflow name is required.' });
    }

    const sanitizedNodes = normalizeIncomingNodes(nodes);
    const inferredTrigger =
      triggerType ||
      sanitizedNodes.find((n: any) => n.category === 'trigger')?.type ||
      'ctwa_lead';

    const workflow = await Workflow.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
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
router.put('/:id', async (req: Request, res: Response) => {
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
router.post('/:id/duplicate', async (req: Request, res: Response) => {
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

    const clone = await Workflow.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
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
router.delete('/:id', async (req: Request, res: Response) => {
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
 */
router.get('/:id/runs', async (req: Request, res: Response) => {
  try {
    const tenantId = await resolveTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.json({ success: true, runs: [] });
    }

    const runs = await WorkflowRun.find({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      workflowId: new mongoose.Types.ObjectId(req.params.id)
    })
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
router.post('/:id/enroll', async (req: Request, res: Response) => {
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
      buttonIndex: req.body?.buttonIndex
    });

    return res.json({
      success: true,
      workflowId: req.params.id,
      totalSteps: simulation.steps.length,
      steps: simulation.steps,
      chatPreview: simulation.chatPreview
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
