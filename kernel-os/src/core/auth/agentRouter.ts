import { Router, Request, Response } from 'express';
import { z } from 'zod';
import User from './User';
import { requireAuth, requireRole } from './authMiddleware';
import { broadcastRealtimeEvent } from '../events/pusherService';

const router = Router();
router.use(requireAuth);

// Helper: Resolve tenantId
function getTenantId(req: Request): string | null {
  if (req.user!.role === 'SUPER_ADMIN') {
    return (req.query.tenantId as string) || req.user!.tenantId;
  }
  return req.user!.tenantId;
}

// ── 1. GET /api/agents :  List Agents for Tenant ──────────────────────────────
router.get('/', async (req: Request, res: Response) => {
  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const agents = await User.find({
      tenantId,
      isActive: true,
      role: { $in: ['TENANT_ADMIN', 'AGENT', 'VIEWER'] }
    })
      .select('name email role assignedQueues isOnline lastLogin createdAt')
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({ agents, count: agents.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 2. PUT /api/agents/status :  Toggle Self Online Status ────────────────────
const StatusSchema = z.object({
  isOnline: z.boolean()
});

router.put('/status', async (req: Request, res: Response) => {
  const parse = StatusSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const user = await User.findByIdAndUpdate(
      req.user!.userId,
      { isOnline: parse.data.isOnline },
      { new: true }
    ).select('name email role isOnline');

    if (!user) return res.status(404).json({ error: 'User not found.' });

    if (req.user!.tenantId) {
      await broadcastRealtimeEvent(req.user!.tenantId, 'agent:status_changed', {
        agentId: user._id,
        name: user.name,
        isOnline: user.isOnline
      });
    }

    return res.status(200).json({ message: 'Online status updated.', user });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 3. PUT /api/agents/:id/queues :  Update Assigned Queues ──────────────────
const QueuesSchema = z.object({
  assignedQueues: z.array(z.string())
});

router.put('/:id/queues', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  const parse = QueuesSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const agent = await User.findOne({
      _id: req.params.id,
      tenantId,
      isActive: true
    });

    if (!agent) return res.status(404).json({ error: 'Agent not found for this tenant.' });

    agent.assignedQueues = parse.data.assignedQueues;
    await agent.save();

    return res.status(200).json({ message: 'Agent queues updated.', agent: { id: agent._id, name: agent.name, queues: agent.assignedQueues } });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
