import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { requireAuth } from '../auth/authMiddleware';
import Workflow, { IWorkflow } from './Workflow';
import Tenant from '../tenant/Tenant';

const router = Router();

/**
 * Default seeded workflow matching Image 2 ("Bot Studio • CTWA Lead Bot")
 */
function getDefaultSeededWorkflow(tenantId: string) {
  return {
    tenantId: new mongoose.Types.ObjectId(tenantId),
    name: 'CTWA Lead Bot',
    description: 'Instant response automation for Click-to-WhatsApp Ads with multi-step follow up & payment collection.',
    enabled: true,
    triggerType: 'ctwa_lead',
    nodes: [
      {
        id: 'node-trigger-1',
        type: 'trigger_ctwa',
        label: 'On Lead from CTWA',
        category: 'trigger',
        x: 80,
        y: 120,
        config: {
          connectedAccount: 'Acme Inc',
          adSet: 'All Ad Sets',
          campaign: 'Summer Offers'
        }
      },
      {
        id: 'node-action-1',
        type: 'send_template',
        label: 'Send Template',
        category: 'messaging',
        x: 480,
        y: 200,
        config: {
          templateName: 'summer_offer_carousel',
          templateTitle: 'Summer offer carousel',
          language: 'en'
        }
      },
      {
        id: 'node-delay-1',
        type: 'delay',
        label: 'Time Delay',
        category: 'logic',
        x: 840,
        y: 200,
        config: {
          duration: 15,
          unit: 'minutes'
        }
      },
      {
        id: 'node-condition-1',
        type: 'condition',
        label: 'Check Advance Payment',
        category: 'logic',
        x: 1140,
        y: 200,
        config: {
          field: 'paymentStatus',
          operator: 'equals',
          value: 'paid'
        }
      },
      {
        id: 'node-payment-1',
        type: 'payment_link',
        label: 'Generate Razorpay Link',
        category: 'connectors',
        x: 1460,
        y: 100,
        config: {
          gateway: 'razorpay',
          amount: 1500,
          description: 'Consultation & Advance Booking'
        }
      },
      {
        id: 'node-capi-1',
        type: 'capi_event',
        label: 'Send Meta CAPI Event',
        category: 'connectors',
        x: 1460,
        y: 320,
        config: {
          eventName: 'QualifiedLead',
          value: 3500
        }
      }
    ],
    edges: [
      { id: 'edge-1', source: 'node-trigger-1', target: 'node-action-1', label: 'Inbound CTWA' },
      { id: 'edge-2', source: 'node-action-1', target: 'node-delay-1', label: 'Template Delivered' },
      { id: 'edge-3', source: 'node-delay-1', target: 'node-condition-1', label: 'After 15 mins' },
      { id: 'edge-4', source: 'node-condition-1', target: 'node-payment-1', label: 'If Unpaid' },
      { id: 'edge-5', source: 'node-condition-1', target: 'node-capi-1', label: 'If Paid' }
    ],
    executionStats: {
      totalRuns: 42,
      successfulRuns: 41,
      failedRuns: 1,
      lastRunAt: new Date()
    }
  };
}

/**
 * GET /api/workflows
 * Returns all workflows for active tenant. Auto-seeds default if empty.
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    let workflows = await Workflow.find({ tenantId: new mongoose.Types.ObjectId(tenantId) }).sort({ updatedAt: -1 });

    if (workflows.length === 0) {
      const seeded = await Workflow.create(getDefaultSeededWorkflow(tenantId));
      workflows = [seeded];
    }

    return res.json({
      success: true,
      workflows
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/workflows/:id
 */
router.get('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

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
 * POST /api/workflows
 */
router.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const { name, description, triggerType, nodes, edges } = req.body;
    if (!name) return res.status(400).json({ error: 'Workflow name is required.' });

    const workflow = await Workflow.create({
      tenantId: new mongoose.Types.ObjectId(tenantId),
      name,
      description: description || '',
      enabled: true,
      triggerType: triggerType || 'ctwa_lead',
      nodes: nodes || [],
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
router.put('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const { name, description, enabled, nodes, edges } = req.body;

    const workflow = await Workflow.findOneAndUpdate(
      { _id: req.params.id, tenantId: new mongoose.Types.ObjectId(tenantId) },
      {
        $set: {
          ...(name && { name }),
          ...(description !== undefined && { description }),
          ...(enabled !== undefined && { enabled }),
          ...(nodes && { nodes }),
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
 * DELETE /api/workflows/:id
 */
router.delete('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    await Workflow.findOneAndDelete({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });
    return res.json({ success: true, message: 'Workflow deleted.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/workflows/:id/simulate
 * Simulates workflow graph step-by-step
 */
router.post('/:id/simulate', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const workflow = await Workflow.findOne({
      _id: req.params.id,
      tenantId: new mongoose.Types.ObjectId(tenantId)
    });

    if (!workflow) return res.status(404).json({ error: 'Workflow not found.' });

    // Step-by-step execution simulation
    const steps: any[] = [];
    for (const node of workflow.nodes) {
      steps.push({
        nodeId: node.id,
        nodeLabel: node.label,
        category: node.category,
        type: node.type,
        status: 'executed',
        timestamp: new Date().toISOString(),
        output: {
          message: `Executed node: ${node.label}`,
          configSnapshot: node.config
        }
      });
    }

    workflow.executionStats.totalRuns += 1;
    workflow.executionStats.successfulRuns += 1;
    workflow.executionStats.lastRunAt = new Date();
    await workflow.save();

    return res.json({
      success: true,
      workflowId: workflow._id,
      totalSteps: steps.length,
      steps
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
