import { Router, Request, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import User from './User';
import Membership, { mapMembershipRoleToLegacyRole } from './Membership';
import { requireAuth, requireRole } from './authMiddleware';
import { enforceTenantScope } from './enforceTenantScope';
import { broadcastRealtimeEvent } from '../events/pusherService';
import DentalStaff from '../../models/dental/DentalStaff';
import SalonStaff from '../../models/salon/SalonStaff';
import { isDemoTenantId } from '../salon/salonHelpers';

const router = Router();
router.use(requireAuth);
router.use(enforceTenantScope);

async function resolveAssignedBranchForUser(params: {
  userId?: string;
  tenantId?: string | null;
  email?: string;
  role?: string;
}): Promise<{ assignedBranchId: string | null; assignedBranchName: string | null }> {
  const roleUpper = String(params.role || '').toUpperCase();
  if (roleUpper === 'SUPER_ADMIN') {
    return { assignedBranchId: null, assignedBranchName: null };
  }
  const emailLower = String(params.email || '').trim().toLowerCase();
  const tenantIdStr = params.tenantId ? String(params.tenantId) : '';
  try {
    const dentalOr: any[] = [];
    if (params.userId) dentalOr.push({ userId: String(params.userId) });
    if (emailLower) dentalOr.push({ email: emailLower });
    if (dentalOr.length > 0) {
      const dentalQuery: any = {
        accountStatus: { $ne: 'Deactivated' },
        $or: dentalOr,
      };
      if (tenantIdStr) dentalQuery.tenantId = tenantIdStr;
      const dStaff: any = await DentalStaff.findOne(dentalQuery).select('branchId branchName').lean();
      if (dStaff?.branchId && dStaff.branchId !== 'all') {
        return {
          assignedBranchId: String(dStaff.branchId),
          assignedBranchName: dStaff.branchName ? String(dStaff.branchName) : null,
        };
      }
    }
    if (emailLower) {
      const salonQuery: any = { email: emailLower, isActive: true };
      if (tenantIdStr) {
        const isDemo = await isDemoTenantId(tenantIdStr);
        salonQuery.tenantId = isDemo ? { $in: Array.from(new Set([tenantIdStr, 'tharo-demo'])) } : tenantIdStr;
      }
      const sStaff: any = await SalonStaff.findOne(salonQuery).select('branchId').lean();
      if (sStaff?.branchId && sStaff.branchId !== 'all') {
        return {
          assignedBranchId: String(sStaff.branchId),
          assignedBranchName: null,
        };
      }
    }
  } catch {
    // Non-fatal fallback
  }
  return { assignedBranchId: null, assignedBranchName: null };
}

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
    const [legacyUsers, memberships] = await Promise.all([
      User.find({
        tenantId,
        isActive: true,
        role: { $in: ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER'] },
      })
        .select('name email role assignedQueues assignedChannelId chatVisibilityOverride managerId maskPhoneNumbers maskPiiFields canExportCsv isOnline presenceStatus avatarBadge lastLogin createdAt')
        .sort({ name: 1 })
        .lean(),
      Membership.find({ tenantId, status: 'active' })
        .populate(
          'userId',
          'name email role isActive assignedQueues assignedChannelId chatVisibilityOverride managerId maskPhoneNumbers maskPiiFields canExportCsv isOnline presenceStatus avatarBadge lastLogin createdAt'
        )
        .lean(),
    ]);

    const merged = new Map<string, any>();
    for (const u of legacyUsers as any[]) {
      merged.set(String(u._id), u);
    }
    for (const m of memberships as any[]) {
      const u = m.userId;
      if (!u || !u._id || u.isActive === false) continue;
      const uid = String(u._id);
      const effectiveRole =
        u.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : mapMembershipRoleToLegacyRole(m.role);
      const prev = merged.get(uid) || u;
      merged.set(uid, {
        ...prev,
        role: effectiveRole,
        membershipRole: m.role,
        assignedChannelIds: Array.isArray(m.assignedChannelIds) ? m.assignedChannelIds : [],
      });
    }

    const agents = Array.from(merged.values()).sort((a, b) =>
      String(a.name || '').localeCompare(String(b.name || ''))
    );

    return res.status(200).json({ agents, count: agents.length });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 2. PUT /api/agents/status :  Toggle Self Online / Presence Status ─────────
const StatusSchema = z.object({
  isOnline: z.boolean().optional(),
  presenceStatus: z.enum(['online', 'inclinic', 'away', 'offline']).optional()
});

router.put('/status', async (req: Request, res: Response) => {
  const parse = StatusSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const updatePayload: Record<string, any> = {};
    if (parse.data.isOnline !== undefined) {
      updatePayload.isOnline = parse.data.isOnline;
    }
    if (parse.data.presenceStatus) {
      updatePayload.presenceStatus = parse.data.presenceStatus;
      // Also sync isOnline boolean
      updatePayload.isOnline = parse.data.presenceStatus !== 'offline';
    }

    const user = await User.findByIdAndUpdate(
      req.user!.userId,
      updatePayload,
      { new: true }
    ).select('name email role isOnline presenceStatus displayName avatarUrl avatarEmoji');

    if (!user) return res.status(404).json({ error: 'User not found.' });

    if (req.user!.tenantId) {
      await broadcastRealtimeEvent(req.user!.tenantId, 'agent:status_changed', {
        agentId: user._id,
        name: user.name,
        isOnline: user.isOnline,
        presenceStatus: user.presenceStatus
      });
    }

    return res.status(200).json({ message: 'Presence status updated.', user });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 2B. GET /api/agents/me : Current Authenticated Operator Profile ─────────
router.get('/me', async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.user!.userId)
      .select('name email role tenantId assignedQueues assignedChannelId chatVisibilityOverride managerId maskPhoneNumbers maskPiiFields canExportCsv isOnline presenceStatus displayName primaryMobile alternateEmail alternateMobile avatarUrl avatarEmoji avatarBadge avatarGradientIndex lastLogin createdAt')
      .lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const scopedTenantId = req.user?.tenantId || (user.tenantId ? String(user.tenantId) : undefined);
    const [branchBinding, membership] = await Promise.all([
      resolveAssignedBranchForUser({
        userId: String(user._id),
        tenantId: scopedTenantId,
        email: user.email,
        role: user.role,
      }),
      scopedTenantId
        ? Membership.findOne({ userId: user._id, tenantId: scopedTenantId, status: 'active' })
            .select('role assignedChannelIds')
            .lean()
        : Promise.resolve(null),
    ]);
    return res.status(200).json({
      user: {
        ...user,
        role: req.user!.role || user.role,
        membershipRole: (membership as any)?.role || null,
        assignedChannelIds: Array.isArray((membership as any)?.assignedChannelIds)
          ? (membership as any).assignedChannelIds
          : [],
        assignedBranchId: branchBinding.assignedBranchId,
        assignedBranchName: branchBinding.assignedBranchName,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── 2C. PUT /api/agents/me : Update Profile Identity & Preferences ──────────
const ProfileUpdateSchema = z.object({
  displayName: z.string().optional(),
  name: z.string().optional(),
  primaryMobile: z.string().optional(),
  alternateEmail: z.string().email().optional().or(z.literal('')),
  alternateMobile: z.string().optional(),
  avatarUrl: z.string().optional(),
  avatarEmoji: z.string().optional(),
  avatarBadge: z.string().max(16).optional(),
  avatarGradientIndex: z.number().int().min(0).max(10).optional(),
  presenceStatus: z.enum(['online', 'inclinic', 'away', 'offline']).optional()
});

router.put('/me', async (req: Request, res: Response) => {
  const parse = ProfileUpdateSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const user = await User.findByIdAndUpdate(
      req.user!.userId,
      { $set: parse.data },
      { new: true }
    ).select('name email role isOnline presenceStatus displayName primaryMobile alternateEmail alternateMobile avatarUrl avatarEmoji avatarBadge avatarGradientIndex lastLogin updatedAt');

    if (!user) return res.status(404).json({ error: 'User not found.' });
    return res.status(200).json({ message: 'Profile updated successfully.', user });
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

// ── 4. PATCH /api/agents/:id/routing : Update Channel Binding & Visibility ────
const AgentRoutingSchema = z.object({
  assignedChannelId: z.string().nullable().optional(),
  assignedQueues: z.array(z.string()).optional(),
  chatVisibilityOverride: z
    .enum(['inherit', 'all_team', 'assigned_and_collaborating', 'assigned_and_unassigned', 'channel_only'])
    .optional(),
  managerId: z.string().nullable().optional(),
  maskPhoneNumbers: z.boolean().optional(),
  maskPiiFields: z.boolean().optional(),
  canExportCsv: z.boolean().optional(),
});

router.patch('/:id/routing', requireRole('SUPER_ADMIN', 'TENANT_ADMIN'), async (req: Request, res: Response) => {
  const parse = AgentRoutingSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const tenantId = getTenantId(req);
  if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

  try {
    const agent = await User.findOne({ _id: req.params.id, tenantId, isActive: true });
    if (!agent) return res.status(404).json({ error: 'Agent not found for this tenant.' });

    if (parse.data.assignedChannelId !== undefined) {
      agent.assignedChannelId = parse.data.assignedChannelId || undefined;
    }
    if (parse.data.assignedQueues !== undefined) {
      agent.assignedQueues = parse.data.assignedQueues;
    }
    if (parse.data.chatVisibilityOverride !== undefined) {
      agent.chatVisibilityOverride = parse.data.chatVisibilityOverride;
    }
    if (parse.data.managerId !== undefined) {
      if (parse.data.managerId) {
        if (!mongoose.Types.ObjectId.isValid(parse.data.managerId)) {
          return res.status(400).json({ error: 'Invalid managerId.' });
        }
        if (parse.data.managerId === String(agent._id)) {
          return res.status(400).json({ error: 'A team member cannot report to themselves.' });
        }
        const manager = await User.findOne({ _id: parse.data.managerId, tenantId, isActive: true }).select('_id managerId');
        if (!manager) return res.status(404).json({ error: 'Reporting manager not found for this tenant.' });
        if (manager.managerId && String(manager.managerId) === String(agent._id)) {
          return res.status(400).json({ error: 'Circular reporting structure is not allowed.' });
        }
        agent.managerId = manager._id as mongoose.Types.ObjectId;
      } else {
        agent.managerId = null;
      }
    }
    if (parse.data.maskPhoneNumbers !== undefined) agent.maskPhoneNumbers = parse.data.maskPhoneNumbers;
    if (parse.data.maskPiiFields !== undefined) agent.maskPiiFields = parse.data.maskPiiFields;
    if (parse.data.canExportCsv !== undefined) agent.canExportCsv = parse.data.canExportCsv;
    await agent.save();

    return res.status(200).json({
      message: 'Agent routing settings updated.',
      agent: {
        _id: agent._id,
        name: agent.name,
        email: agent.email,
        role: agent.role,
        assignedChannelId: agent.assignedChannelId || null,
        assignedQueues: agent.assignedQueues,
        chatVisibilityOverride: agent.chatVisibilityOverride || 'inherit',
        managerId: agent.managerId ? String(agent.managerId) : null,
        maskPhoneNumbers: Boolean(agent.maskPhoneNumbers),
        maskPiiFields: Boolean(agent.maskPiiFields),
        canExportCsv:
          agent.role === 'SUPER_ADMIN' || agent.role === 'TENANT_ADMIN'
            ? agent.canExportCsv !== false
            : Boolean(agent.canExportCsv),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
