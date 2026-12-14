import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  requireAuth,
  requireRole,
  invalidateAuthStatusCache,
} from './authMiddleware';
import { enforceTenantScope, resolveScopedTenantId } from './enforceTenantScope';
import { getRefreshCookieOptions } from './authRouter';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  hashRefreshToken,
  verifyAccessToken,
} from './authService';
import User from './User';
import UserSession from './UserSession';
import Membership, {
  MembershipRole,
  mapMembershipRoleToLegacyRole,
  upsertMembershipWithSafeUserSync,
} from './Membership';
import Invite, {
  createOrReplacePendingInvite,
  hashInviteToken,
  normalizeInviteEmail,
} from './Invite';
import Tenant, { invalidateTenantCache, isCoexConnectionMode } from '../tenant/Tenant';
import { resolveVerticalAppUrl } from '../tenant/verticalConfig';
import { terminateUserTenantStreams } from '../events/realtimeEventHub';
import { systemLogService } from '../logging';

const ALLOWED_INVITE_ROLES: MembershipRole[] = [
  'owner',
  'super_admin',
  'manager',
  'sales_rep',
  'event_host',
  'agent',
  'viewer',
];

function extractIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

async function assertSeatQuotaAvailable(tenant: any, emailToInvite?: string): Promise<void> {
  const maxSeats = Math.max(1, Number(tenant?.entitlements?.maxAgentSeats || 5));
  const [activeMemberCount, pendingInvites] = await Promise.all([
    Membership.countDocuments({ tenantId: tenant._id, status: 'active' }),
    Invite.find({
      tenantId: tenant._id,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    })
      .select('email')
      .lean(),
  ]);

  const cleanTargetEmail = emailToInvite ? normalizeInviteEmail(emailToInvite) : '';
  const pendingOtherCount = cleanTargetEmail
    ? pendingInvites.filter((i: any) => i.email !== cleanTargetEmail).length
    : pendingInvites.length;

  if (activeMemberCount + pendingOtherCount >= maxSeats) {
    const err = new Error(
      `Team seat quota reached (${activeMemberCount} active, ${pendingOtherCount} pending of ${maxSeats} maxAgentSeats). Upgrade plan to add more members.`
    ) as Error & { status?: number; code?: string };
    err.status = 403;
    err.code = 'SEAT_QUOTA_EXCEEDED';
    throw err;
  }
}

async function issueWorkspaceAuthResponse(params: {
  req: Request;
  res: Response;
  user: any;
  tenant: any;
  membershipRole: MembershipRole;
  branchId?: string | null;
}) {
  const { req, res, user, tenant, membershipRole, branchId } = params;
  const legacyRole = user.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : mapMembershipRoleToLegacyRole(membershipRole);
  const sid = crypto.randomUUID();
  const payload = {
    userId: user._id.toString(),
    tenantId: String(tenant._id),
    role: legacyRole,
    email: user.email,
    assignedQueues: user.assignedQueues || [],
    sid,
  };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);
  user.refreshTokenHash = hashRefreshToken(refreshToken);
  user.lastLogin = new Date();
  await user.save();

  await UserSession.create({
    sid,
    userId: user._id,
    tenantId: tenant._id,
    ipAddress: extractIp(req),
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300),
    deviceLabel: 'Workspace Onboarding',
    lastActiveAt: new Date(),
  }).catch(() => {});

  res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));
  invalidateAuthStatusCache({ userId: user._id.toString(), tenantId: String(tenant._id) });

  return {
    accessToken,
    sid,
    tenantId: String(tenant._id),
    bypassPayment: true,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: legacyRole,
      tenantId: String(tenant._id),
      assignedBranchId: branchId || null,
    },
    workspace: {
      tenantId: String(tenant._id),
      name: tenant.name,
      slug: tenant.slug,
      vertical: tenant.vertical || 'general',
      role: membershipRole,
      legacyRole,
      hostUrl: resolveVerticalAppUrl(tenant.vertical, '/'),
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// SMART-MATCH INVITES ROUTER (/api/invites)
// ═══════════════════════════════════════════════════════════════════════════════
export const smartMatchInvitesRouter = Router();
smartMatchInvitesRouter.use(requireAuth);

/**
 * GET /api/invites/pending
 * Smart Matching: surfaces all pending invites matching the signed-in User's verified email.
 */
smartMatchInvitesRouter.get('/pending', async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.user!.userId).select('email').lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const cleanEmail = normalizeInviteEmail(user.email);

    const invites = await Invite.find({
      email: cleanEmail,
      status: 'pending',
      expiresAt: { $gt: new Date() },
    })
      .populate('tenantId', 'name slug vertical active')
      .sort({ createdAt: -1 })
      .lean();

    const validInvites = (invites as any[])
      .filter((inv) => inv.tenantId && inv.tenantId.active !== false)
      .map((inv) => ({
        id: String(inv._id),
        tenantId: String(inv.tenantId._id),
        workspaceName: inv.tenantId.name,
        slug: inv.tenantId.slug,
        vertical: inv.tenantId.vertical || 'general',
        role: inv.role,
        branchId: inv.branchId || null,
        subEntityId: inv.subEntityId || null,
        expiresAt: inv.expiresAt,
        hostUrl: resolveVerticalAppUrl(inv.tenantId.vertical, '/'),
      }));

    return res.status(200).json({ invites: validInvites });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/invites/:id/accept-authenticated
 * Accepts a Smart-Matched pending Invite for the currently authenticated User without paywall.
 */
smartMatchInvitesRouter.post('/:id/accept-authenticated', async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ error: 'Invite not found.' });
    }
    const user = await User.findById(req.user!.userId);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User account not active.' });
    }
    const cleanEmail = normalizeInviteEmail(user.email);

    const invite = await Invite.findById(req.params.id);
    if (!invite) return res.status(404).json({ error: 'Invite not found.' });
    if (invite.email !== cleanEmail) {
      return res.status(403).json({
        error: 'This invitation belongs to a different email address.',
        code: 'INVITE_EMAIL_MISMATCH',
      });
    }
    if (invite.status !== 'pending') {
      return res.status(400).json({ error: `Invite has already been ${invite.status}.` });
    }
    if (invite.expiresAt.getTime() < Date.now()) {
      invite.status = 'expired';
      await invite.save();
      return res.status(410).json({ error: 'This invitation has expired.' });
    }

    const tenant: any = await Tenant.findById(invite.tenantId);
    if (!tenant || tenant.active === false) {
      return res.status(404).json({ error: 'Workspace not found or inactive.' });
    }

    // Seat check (skip if user already holds an active membership in this tenant)
    const alreadyMember = await Membership.exists({
      userId: user._id,
      tenantId: tenant._id,
      status: 'active',
    });
    if (!alreadyMember) {
      await assertSeatQuotaAvailable(tenant, cleanEmail);
    }

    const membership = await upsertMembershipWithSafeUserSync({
      userId: user._id,
      tenantId: tenant._id,
      role: invite.role,
      branchId: invite.branchId,
      subEntityId: invite.subEntityId,
      syncUserPointerMode: 'only_if_empty',
    });

    invite.status = 'accepted';
    invite.acceptedByUserId = user._id;
    invite.acceptedAt = new Date();
    await invite.save();

    const authBody = await issueWorkspaceAuthResponse({
      req,
      res,
      user,
      tenant,
      membershipRole: membership.role,
      branchId: invite.branchId,
    });

    return res.status(200).json({
      success: true,
      membership,
      ...authBody,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// TEAM INVITES & REP OFFBOARDING ROUTER (/api/team)
// ═══════════════════════════════════════════════════════════════════════════════
export const teamRouter = Router();

/**
 * GET /api/team/invites/token/:token
 * Public pre-onboarding check validating an email invite link across all verticals.
 */
teamRouter.get('/invites/token/:token', async (req: Request, res: Response) => {
  try {
    const rawToken = String(req.params.token || '').trim();
    if (!rawToken) {
      return res.status(400).json({ valid: false, error: 'Invitation token is required.' });
    }

    const tokenHash = hashInviteToken(rawToken);
    const invite = await Invite.findOne({ tokenHash }).populate('tenantId', 'name slug vertical active').lean();
    if (!invite) {
      return res.status(404).json({ valid: false, error: 'Invitation link is invalid or not found.' });
    }
    if (invite.status !== 'pending') {
      return res.status(400).json({ valid: false, error: `This invitation has already been ${invite.status}.` });
    }
    if (new Date(invite.expiresAt).getTime() < Date.now()) {
      await Invite.updateOne({ _id: invite._id }, { $set: { status: 'expired' } }).catch(() => {});
      return res.status(410).json({ valid: false, error: 'This invitation has expired.' });
    }

    const tenant: any = invite.tenantId;
    if (!tenant || tenant.active === false) {
      return res.status(404).json({ valid: false, error: 'Workspace is no longer active.' });
    }

    const existingUser = await User.findOne({ email: invite.email }).select('_id name').lean();

    return res.status(200).json({
      valid: true,
      existingUser: Boolean(existingUser),
      bypassPayment: true,
      invite: {
        id: String(invite._id),
        email: invite.email,
        name: invite.name || (existingUser as any)?.name || '',
        role: invite.role,
        tenantId: String(tenant._id),
        workspaceName: tenant.name,
        slug: tenant.slug,
        vertical: tenant.vertical || 'general',
        branchId: invite.branchId || null,
        subEntityId: invite.subEntityId || null,
        expiresAt: invite.expiresAt,
        hostUrl: resolveVerticalAppUrl(tenant.vertical, '/'),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ valid: false, error: err.message });
  }
});

const AcceptTokenInviteSchema = z.object({
  token: z.string().trim().min(8),
  password: z.string().min(8).max(128).optional(),
  name: z.string().trim().min(2).max(100).optional(),
});

/**
 * POST /api/team/invites/accept
 * Generalized team invite acceptance across all 5 verticals (Journey B payment bypass).
 */
teamRouter.post('/invites/accept', async (req: Request, res: Response) => {
  const parse = AcceptTokenInviteSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const tokenHash = hashInviteToken(parse.data.token);
    const invite = await Invite.findOne({ tokenHash });
    if (!invite) {
      return res.status(404).json({ error: 'Invitation token is invalid.' });
    }
    if (invite.status !== 'pending') {
      return res.status(400).json({ error: `This invitation has already been ${invite.status}.` });
    }
    if (invite.expiresAt.getTime() < Date.now()) {
      invite.status = 'expired';
      await invite.save();
      return res.status(410).json({ error: 'This invitation has expired.' });
    }

    const tenant: any = await Tenant.findById(invite.tenantId);
    if (!tenant || tenant.active === false) {
      return res.status(404).json({ error: 'Workspace is no longer active.' });
    }

    const cleanEmail = normalizeInviteEmail(invite.email);
    let user = await User.findOne({ email: cleanEmail });

    if (!user) {
      if (!parse.data.password) {
        return res.status(400).json({ error: 'Password is required to create your account.' });
      }
      const passwordHash = await hashPassword(parse.data.password);
      user = await User.create({
        name: parse.data.name || invite.name || cleanEmail.split('@')[0],
        email: cleanEmail,
        passwordHash,
        tenantId: tenant._id,
        role: mapMembershipRoleToLegacyRole(invite.role),
        isActive: true,
      });
    } else {
      // Existing account: must either carry matching Bearer session OR provide existing password
      const authHeader = req.headers.authorization;
      let bearerMatches = false;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const decoded = verifyAccessToken(authHeader.slice(7).trim());
          if (decoded.userId === user._id.toString()) {
            bearerMatches = true;
          }
        } catch {
          bearerMatches = false;
        }
      }
      if (!bearerMatches) {
        if (!parse.data.password) {
          return res.status(401).json({
            error: 'Existing account detected. Enter your account password or sign in first to accept.',
            code: 'EXISTING_ACCOUNT_VERIFICATION_REQUIRED',
          });
        }
        const okPass = await verifyPassword(parse.data.password, user.passwordHash);
        if (!okPass) {
          return res.status(401).json({
            error: 'Password does not match your existing account.',
            code: 'INVALID_EXISTING_PASSWORD',
          });
        }
      }
      if (!user.isActive) {
        return res.status(403).json({
          error: 'Your user account is disabled. Please contact workspace support.',
          code: 'USER_INACTIVE',
        });
      }
    }

    const alreadyMember = await Membership.exists({
      userId: user._id,
      tenantId: tenant._id,
      status: 'active',
    });
    if (!alreadyMember) {
      await assertSeatQuotaAvailable(tenant, cleanEmail);
    }

    const membership = await upsertMembershipWithSafeUserSync({
      userId: user._id,
      tenantId: tenant._id,
      role: invite.role,
      branchId: invite.branchId,
      subEntityId: invite.subEntityId,
      syncUserPointerMode: 'only_if_empty',
    });

    invite.status = 'accepted';
    invite.acceptedByUserId = user._id;
    invite.acceptedAt = new Date();
    await invite.save();

    const authBody = await issueWorkspaceAuthResponse({
      req,
      res,
      user,
      tenant,
      membershipRole: membership.role,
      branchId: invite.branchId,
    });

    return res.status(200).json({
      success: true,
      membership,
      ...authBody,
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

// ── Authenticated Admin Team Management Routes ──────────────────────────────
teamRouter.use(requireAuth);
teamRouter.use(enforceTenantScope);

teamRouter.get('/invites', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = resolveScopedTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });
    const invites = await Invite.find({ tenantId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    return res.status(200).json({ invites });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

const CreateTeamInviteSchema = z.object({
  email: z.string().trim().email('Valid email required'),
  name: z.string().trim().min(1).max(100).optional(),
  role: z.enum(['owner', 'super_admin', 'manager', 'sales_rep', 'event_host', 'agent', 'viewer']).default('agent'),
  branchId: z.string().trim().optional(),
  subEntityId: z.string().trim().optional(),
  expiresInHours: z.number().int().min(1).max(24 * 30).optional(),
});

teamRouter.post('/invites', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  const parse = CreateTeamInviteSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const tenantId = resolveScopedTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const tenant: any = await Tenant.findById(tenantId);
    if (!tenant || tenant.active === false) {
      return res.status(404).json({ error: 'Workspace not found.' });
    }

    const cleanEmail = normalizeInviteEmail(parse.data.email);
    const existingMemberUser = await User.findOne({ email: cleanEmail }).select('_id').lean();
    if (existingMemberUser) {
      const activeMembership = await Membership.findOne({
        userId: existingMemberUser._id,
        tenantId: tenant._id,
        status: 'active',
      }).lean();
      if (activeMembership) {
        return res.status(409).json({
          error: 'This user is already an active member of this workspace.',
          code: 'ALREADY_WORKSPACE_MEMBER',
        });
      }
    }

    await assertSeatQuotaAvailable(tenant, cleanEmail);

    const { invite, rawToken, replacedCount } = await createOrReplacePendingInvite({
      tenantId: tenant._id,
      email: cleanEmail,
      name: parse.data.name,
      role: ALLOWED_INVITE_ROLES.includes(parse.data.role) ? parse.data.role : 'agent',
      branchId: parse.data.branchId,
      subEntityId: parse.data.subEntityId,
      invitedBy: req.user!.userId,
      expiresInHours: parse.data.expiresInHours,
    });

    const inviteUrl = resolveVerticalAppUrl(
      tenant.vertical,
      `/accept-invite?token=${encodeURIComponent(rawToken)}`
    );

    return res.status(201).json({
      success: true,
      invite,
      inviteUrl,
      replacedCount,
      smartMatchedExistingUser: Boolean(existingMemberUser),
    });
  } catch (err: any) {
    return res.status(err.status || 500).json({ error: err.message, code: err.code });
  }
});

teamRouter.delete('/invites/:id', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = resolveScopedTenantId(req);
    if (!tenantId || !mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ error: 'Valid tenant and invite ID required.' });
    }
    const updated = await Invite.findOneAndUpdate(
      { _id: req.params.id, tenantId, status: 'pending' },
      { $set: { status: 'revoked', revokedAt: new Date() } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Pending invite not found.' });
    return res.status(200).json({ success: true, invite: updated });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

teamRouter.get('/members', requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId = resolveScopedTenantId(req);
    if (!tenantId) return res.status(400).json({ error: 'Tenant context required.' });

    const [memberships, tenant] = await Promise.all([
      Membership.find({ tenantId })
        .populate('userId', 'name email role isActive lastLogin primaryMobile')
        .sort({ status: 1, joinedAt: 1 })
        .lean(),
      Tenant.findById(tenantId).select('channels').lean(),
    ]);

    const channelsByAgent = new Map<string, any[]>();
    for (const ch of (tenant as any)?.channels || []) {
      if (ch.assignedAgentId) {
        const aid = String(ch.assignedAgentId);
        const list = channelsByAgent.get(aid) || [];
        list.push({
          channelId: ch.channelId,
          label: ch.label,
          phoneNumberId: ch.phoneNumberId,
          displayPhoneNumber: ch.displayPhoneNumber,
          connectionMode: ch.connectionMode,
          isCoex: isCoexConnectionMode(ch.connectionMode),
        });
        channelsByAgent.set(aid, list);
      }
    }

    const members = (memberships as any[]).map((m) => ({
      membershipId: String(m._id),
      userId: m.userId?._id ? String(m.userId._id) : String(m.userId),
      name: m.userId?.name || 'Member',
      email: m.userId?.email || '',
      role: m.role,
      status: m.status,
      isActive: m.userId?.isActive !== false,
      branchId: m.branchId || null,
      subEntityId: m.subEntityId || null,
      joinedAt: m.joinedAt,
      revokedAt: m.revokedAt || null,
      assignedChannels: channelsByAgent.get(m.userId?._id ? String(m.userId._id) : String(m.userId)) || [],
    }));

    return res.status(200).json({ members });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/team/members/:userId/revoke
 * Immediate Rep Offboarding:
 * 1) Revokes Membership in this tenant.
 * 2) Revokes all UserSessions for (userId, tenantId) + forces SSE teardown.
 * 3) Marks User.isActive = false if user has zero other active Memberships.
 * 4) Preserves ALL historical Customer & Message chat logs.
 * 5) Unbinds/reassigns assigned WhatsAppChannels without EVER calling Meta `/deregister` on Coex lines.
 */
teamRouter.post(
  '/members/:userId/revoke',
  requireRole('TENANT_ADMIN', 'SUPER_ADMIN'),
  async (req: Request, res: Response) => {
    try {
      const tenantId = resolveScopedTenantId(req);
      const targetUserId = String(req.params.userId || '').trim();
      const reassignToUserId =
        typeof req.body?.reassignToUserId === 'string' && mongoose.Types.ObjectId.isValid(req.body.reassignToUserId)
          ? req.body.reassignToUserId.trim()
          : null;

      if (!tenantId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
        return res.status(400).json({ error: 'Valid tenantId and userId required.' });
      }

      const targetMembership = await Membership.findOne({ userId: targetUserId, tenantId });
      if (!targetMembership) {
        return res.status(404).json({ error: 'Membership not found in this workspace.' });
      }

      if (targetMembership.role === 'owner') {
        const otherOwnerCount = await Membership.countDocuments({
          tenantId,
          role: 'owner',
          status: 'active',
          userId: { $ne: targetUserId },
        });
        if (otherOwnerCount === 0 && targetUserId === req.user!.userId) {
          return res.status(400).json({
            error: 'Cannot revoke the sole workspace owner. Transfer ownership first.',
          });
        }
      }

      targetMembership.status = 'revoked';
      targetMembership.revokedAt = new Date();
      targetMembership.revokedBy = new mongoose.Types.ObjectId(req.user!.userId);
      await targetMembership.save();

      // Revoke all sessions in this workspace & terminate active SSE streams
      const sessRes = await UserSession.updateMany(
        { userId: targetUserId, tenantId, revokedAt: null },
        { $set: { revokedAt: new Date() } }
      );
      const closedStreams = terminateUserTenantStreams(tenantId, targetUserId);

      // Update global User status / primary tenant pointer safely
      const remainingMemberships = await Membership.find({
        userId: targetUserId,
        status: 'active',
      })
        .select('tenantId role')
        .lean();

      const targetUser = await User.findById(targetUserId);
      if (targetUser) {
        if (remainingMemberships.length === 0 && targetUser.role !== 'SUPER_ADMIN') {
          targetUser.isActive = false;
          targetUser.refreshTokenHash = undefined;
        } else if (targetUser.tenantId && String(targetUser.tenantId) === String(tenantId)) {
          const fallbackMem: any = remainingMemberships[0];
          targetUser.tenantId = fallbackMem ? fallbackMem.tenantId : null;
          if (fallbackMem && targetUser.role !== 'SUPER_ADMIN') {
            targetUser.role = mapMembershipRoleToLegacyRole(fallbackMem.role);
          }
        }
        await targetUser.save();
      }
      invalidateAuthStatusCache({ userId: targetUserId, tenantId });

      // Handle assigned WhatsAppChannels: unbind/reassign, NEVER call Meta /deregister on Coex channels
      const tenant: any = await Tenant.findById(tenantId);
      const affectedChannels: Array<{
        channelId: string;
        displayPhoneNumber: string;
        connectionMode: string;
        isCoex: boolean;
        action: 'unbound' | 'reassigned';
      }> = [];
      let coexDisconnectInstructions: string | null = null;

      if (tenant && Array.isArray(tenant.channels)) {
        if (reassignToUserId) {
          const validReplacement = await Membership.exists({
            userId: reassignToUserId,
            tenantId,
            status: 'active',
          });
          if (!validReplacement) {
            return res.status(400).json({ error: 'reassignToUserId must be an active member of this workspace.' });
          }
        }

        let mutatedChannels = false;
        for (const ch of tenant.channels) {
          if (ch.assignedAgentId && String(ch.assignedAgentId) === targetUserId) {
            if (reassignToUserId) {
              ch.assignedAgentId = new mongoose.Types.ObjectId(reassignToUserId);
            } else {
              ch.assignedAgentId = undefined;
            }
            mutatedChannels = true;
            const coex = isCoexConnectionMode(ch.connectionMode);
            if (coex) {
              coexDisconnectInstructions =
                'Coexistence WhatsApp numbers were unbound from the revoked member without calling Meta /deregister. To unlink the phone number from Tharo OS completely, open WhatsApp Business App > Settings > Account > Business Platform > Disconnect Account on the mobile device.';
            }
            affectedChannels.push({
              channelId: ch.channelId,
              displayPhoneNumber: ch.displayPhoneNumber,
              connectionMode: ch.connectionMode || 'cloud_api',
              isCoex: coex,
              action: reassignToUserId ? 'reassigned' : 'unbound',
            });
          }
        }
        if (mutatedChannels) {
          await tenant.save();
          await invalidateTenantCache(tenant).catch(() => {});
        }
      }

      systemLogService.logMajorEvent({
        level: 'SECURITY',
        category: 'AUTH',
        action: 'MEMBER_OFFBOARDED',
        summary: `Member ${targetUser?.email || targetUserId} was offboarded from workspace.`,
        tenantId,
        req,
        details: {
          revokedSessions: sessRes.modifiedCount,
          closedStreams,
          affectedChannelsCount: affectedChannels.length,
          chatLogsPreserved: true,
        },
      });

      return res.status(200).json({
        success: true,
        userId: targetUserId,
        revokedSessions: sessRes.modifiedCount,
        closedStreams,
        userDeactivatedGlobally: Boolean(targetUser && targetUser.isActive === false),
        chatLogsPreserved: true,
        affectedChannels,
        coexDisconnectInstructions,
      });
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  }
);
