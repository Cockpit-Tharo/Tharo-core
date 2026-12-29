import { Router, Request, Response, CookieOptions } from 'express';
import crypto from 'node:crypto';
import axios from 'axios';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import User from './User';
import UserSession from './UserSession';
import OtpChallenge from './OtpChallenge';
import {
  formatMaskedPhone,
  generateNumericOtp,
  getPlatformWhatsAppOtpConfig,
  hashOtpCode,
  isValidOtpPhoneDigits,
  normalizeOtpPhoneDigits,
  sendPlatformWhatsAppOtp,
  verifyOtpHashConstantTime,
} from './whatsappOtpService';
import Membership, { mapMembershipRoleToLegacyRole, upsertMembershipWithSafeUserSync } from './Membership';
import Invite, { normalizeInviteEmail } from './Invite';
import Tenant, { invalidateTenantCache } from '../tenant/Tenant';
import { resolveVerticalAppUrl } from '../tenant/verticalConfig';
import { registerLimiter, authRefreshLimiter } from '../resilience/rateLimiter';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashRefreshToken
} from './authService';
import { requireAuth, requireRole, invalidateAuthStatusCache } from './authMiddleware';
import { systemLogService } from '../logging';
import { isSafeExternalWebhookUrl } from '../automation/workflowValidator';
import DentalStaff from '../../models/dental/DentalStaff';
import SalonStaff from '../../models/salon/SalonStaff';
import { isDemoTenantId } from '../salon/salonHelpers';
import { buildOtpAuthUri, generateTotpSecret, verifyTotpCode } from '../hq/totpService';
import { decryptSecret, encryptSecret } from '../security/secretCrypto';

export function getRefreshCookieOptions(includeMaxAge = true): CookieOptions {
  const isProd = process.env.NODE_ENV === 'production';
  const cookieDomain = (process.env.COOKIE_DOMAIN || (isProd ? '.tharo.tech' : '')).trim();
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    ...(cookieDomain ? { domain: cookieDomain } : {}),
    ...(includeMaxAge ? { maxAge: 7 * 24 * 60 * 60 * 1000 } : {}),
  };
}

function extractClientIp(req: Request): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return raw.startsWith('::ffff:') ? raw.slice(7) : raw;
}

function summarizeDeviceLabel(userAgent: string): string {
  const ua = userAgent || '';
  const browser = ua.includes('Edg')
    ? 'Edge'
    : ua.includes('Chrome')
    ? 'Chrome'
    : ua.includes('Firefox')
    ? 'Firefox'
    : ua.includes('Safari')
    ? 'Safari'
    : 'Browser';
  const os = ua.includes('Mac')
    ? 'macOS'
    : ua.includes('Windows')
    ? 'Windows'
    : ua.includes('Linux')
    ? 'Linux'
    : ua.includes('iPhone') || ua.includes('iPad')
    ? 'iOS'
    : ua.includes('Android')
    ? 'Android'
    : 'Web';
  return `${browser} on ${os}`;
}

const router = Router();

async function resolveUserBranchBinding(user: any): Promise<{ assignedBranchId: string | null; assignedBranchName: string | null }> {
  if (!user || String(user.role || '').toUpperCase() === 'SUPER_ADMIN') {
    return { assignedBranchId: null, assignedBranchName: null };
  }
  const tenantIdStr = user.tenantId?._id
    ? String(user.tenantId._id)
    : user.tenantId
      ? String(user.tenantId)
      : '';
  const emailLower = String(user.email || '').trim().toLowerCase();
  try {
    const dStaff: any = await DentalStaff.findOne({
      ...(tenantIdStr ? { tenantId: tenantIdStr } : {}),
      accountStatus: { $ne: 'Deactivated' },
      $or: [{ userId: String(user._id) }, ...(emailLower ? [{ email: emailLower }] : [])],
    }).select('branchId branchName').lean();
    if (dStaff?.branchId && dStaff.branchId !== 'all') {
      return {
        assignedBranchId: String(dStaff.branchId),
        assignedBranchName: dStaff.branchName ? String(dStaff.branchName) : null,
      };
    }
    if (emailLower) {
      let salonTenantFilter: any = undefined;
      if (tenantIdStr) {
        const isDemo = await isDemoTenantId(tenantIdStr);
        salonTenantFilter = isDemo ? { $in: Array.from(new Set([tenantIdStr, 'tharo-demo'])) } : tenantIdStr;
      }
      const sStaff: any = await SalonStaff.findOne({
        ...(salonTenantFilter ? { tenantId: salonTenantFilter } : {}),
        email: emailLower,
        isActive: true,
      }).select('branchId').lean();
      if (sStaff?.branchId && sStaff.branchId !== 'all') {
        return { assignedBranchId: String(sStaff.branchId), assignedBranchName: null };
      }
    }
  } catch {}
  return { assignedBranchId: null, assignedBranchName: null };
}

// ── Validation Schemas ──────────────────────────────────────────────────────
const LoginSchema = z.object({
  email: z.string().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  totpCode: z.string().optional(),
  code: z.string().optional(),
});

const RegisterSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  tenantId: z.string().optional(),
  role: z.enum(['TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER']).optional()
});

export async function buildUserWorkspaceContext(user: any): Promise<{
  activeWorkspaces: Array<{
    tenantId: string;
    name: string;
    slug: string;
    vertical: string;
    role: string;
    legacyRole: string;
    hostUrl: string;
    branchId?: string | null;
    subEntityId?: string | null;
    subscriptionStatus?: string;
    billingStatus?: string;
  }>;
  pendingInvites: Array<{
    id: string;
    tenantId: string;
    workspaceName: string;
    vertical: string;
    role: string;
    expiresAt: Date;
    hostUrl: string;
  }>;
}> {
  const emailLower = normalizeInviteEmail(user?.email || '');
  const memberships = await Membership.find({ userId: user._id, status: 'active' })
    .populate('tenantId', 'name slug vertical active billingStatus subscriptionStatus')
    .lean();

  const seenTenantIds = new Set<string>();
  const activeWorkspaces: any[] = [];

  for (const m of memberships as any[]) {
    const t = m.tenantId;
    if (!t || !t._id || t.active === false) continue;
    const tidStr = String(t._id);
    if (seenTenantIds.has(tidStr)) continue;
    seenTenantIds.add(tidStr);
    activeWorkspaces.push({
      tenantId: tidStr,
      name: t.name,
      slug: t.slug,
      vertical: t.vertical || 'general',
      role: m.role,
      legacyRole: mapMembershipRoleToLegacyRole(m.role),
      hostUrl: resolveVerticalAppUrl(t.vertical, '/'),
      branchId: m.branchId || null,
      subEntityId: m.subEntityId || null,
      subscriptionStatus: t.subscriptionStatus || 'active',
      billingStatus: t.billingStatus || 'active',
    });
  }

  // Fallback for legacy users created in tests without startup backfill
  const legacyTenantId = user?.tenantId?._id ? String(user.tenantId._id) : user?.tenantId ? String(user.tenantId) : '';
  if (legacyTenantId && !seenTenantIds.has(legacyTenantId)) {
    const t: any = await Tenant.findById(legacyTenantId)
      .select('name slug vertical active billingStatus subscriptionStatus')
      .lean();
    if (t && t.active !== false) {
      activeWorkspaces.push({
        tenantId: legacyTenantId,
        name: t.name,
        slug: t.slug,
        vertical: t.vertical || 'general',
        role:
          user.role === 'SUPER_ADMIN'
            ? 'owner'
            : user.role === 'TENANT_ADMIN'
            ? 'super_admin'
            : user.role === 'MANAGER'
            ? 'manager'
            : user.role === 'VIEWER'
            ? 'viewer'
            : 'agent',
        legacyRole: user.role,
        hostUrl: resolveVerticalAppUrl(t.vertical, '/'),
        subscriptionStatus: t.subscriptionStatus || 'active',
        billingStatus: t.billingStatus || 'active',
      });
    }
  }

  const rawInvites = emailLower
    ? await Invite.find({
        email: emailLower,
        status: 'pending',
        expiresAt: { $gt: new Date() },
      })
        .populate('tenantId', 'name slug vertical active')
        .lean()
    : [];

  const pendingInvites = (rawInvites as any[])
    .filter((inv) => inv.tenantId && inv.tenantId.active !== false)
    .map((inv) => ({
      id: String(inv._id),
      tenantId: String(inv.tenantId._id),
      workspaceName: inv.tenantId.name,
      vertical: inv.tenantId.vertical || 'general',
      role: inv.role,
      expiresAt: inv.expiresAt,
      hostUrl: resolveVerticalAppUrl(inv.tenantId.vertical, '/'),
    }));

  return { activeWorkspaces, pendingInvites };
}

const PublicRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email format'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

// ── POST /api/auth/register (Public Self-Serve Signup -> Zero-Access Holding / Smart Match) ──
router.post('/register', registerLimiter, async (req: Request, res: Response) => {
  const parse = PublicRegisterSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const normalizedEmail = normalizeInviteEmail(parse.data.email);
  try {
    const existing = await User.findOne({ email: normalizedEmail }).select('_id').lean();
    if (existing) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in to continue.',
        code: 'EMAIL_ALREADY_REGISTERED',
      });
    }

    const passwordHash = await hashPassword(parse.data.password);
    const user = await User.create({
      name: parse.data.name,
      email: normalizedEmail,
      passwordHash,
      tenantId: null,
      role: 'AGENT',
      isActive: true,
    });

    const sid = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const ipAddress = extractClientIp(req);
    const payload = {
      userId: user._id.toString(),
      tenantId: null,
      role: user.role,
      email: user.email,
      assignedQueues: [] as string[],
      sid,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    const refreshHash = hashRefreshToken(refreshToken);
    user.lastLogin = new Date();
    await user.save();

    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: null,
      ipAddress,
      userAgent,
      deviceLabel: summarizeDeviceLabel(userAgent),
      refreshTokenHash: refreshHash,
      lastActiveAt: new Date(),
    }).catch(() => {});

    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));
    const { activeWorkspaces, pendingInvites } = await buildUserWorkspaceContext(user);

    return res.status(201).json({
      accessToken,
      sid,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        tenantId: null,
      },
      activeWorkspaces,
      pendingInvites,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in to continue.',
        code: 'EMAIL_ALREADY_REGISTERED',
      });
    }
    return res.status(500).json({ error: err?.message || 'Registration failed.' });
  }
});

// ── POST /api/auth/login ───────────────────────────────────────────────────
router.post('/login', async (req: Request, res: Response) => {
  const parseResult = LoginSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.flatten().fieldErrors });
  }

  const email = normalizeInviteEmail(parseResult.data.email);
  const { password } = parseResult.data;

  try {
    // Include passwordHash (selected: false by default via mongoose is NOT set here :  it's required: true)
    const user = await User.findOne({ email, isActive: true }).select('+totpSecretEnc');
    if (!user) {
      // Constant-time response to prevent email enumeration
      await bcryptDelay();
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.twoFactorEnabled && user.totpSecretEnc) {
      const providedTotp = String(parseResult.data.totpCode || parseResult.data.code || req.body?.code || '')
        .replace(/\s+/g, '')
        .trim();
      if (!providedTotp) {
        return res.status(401).json({
          error: 'Two-factor authentication code is required.',
          code: 'TOTP_REQUIRED',
          requires2FA: true,
        });
      }
      const decryptedSecret = decryptSecret(user.totpSecretEnc);
      if (!decryptedSecret || !verifyTotpCode(decryptedSecret, providedTotp)) {
        return res.status(401).json({
          error: 'Invalid two-factor authentication code.',
          code: 'INVALID_TOTP',
        });
      }
    }

    const { activeWorkspaces, pendingInvites } = await buildUserWorkspaceContext(user);
    let effectiveTenantId: string | null = user.tenantId?.toString() || null;
    let effectiveRole = user.role;

    if (user.role !== 'SUPER_ADMIN') {
      if (effectiveTenantId) {
        const matched = activeWorkspaces.find((w) => w.tenantId === effectiveTenantId);
        if (matched) {
          effectiveRole = matched.legacyRole as any;
        } else if (activeWorkspaces.length > 0) {
          effectiveTenantId = activeWorkspaces[0].tenantId;
          effectiveRole = activeWorkspaces[0].legacyRole as any;
        } else {
          effectiveTenantId = null;
        }
      } else if (activeWorkspaces.length > 0) {
        effectiveTenantId = activeWorkspaces[0].tenantId;
        effectiveRole = activeWorkspaces[0].legacyRole as any;
      }
    }

    const sid = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const ipAddress = extractClientIp(req);

    const payload = {
      userId: user._id.toString(),
      tenantId: effectiveTenantId,
      role: effectiveRole,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    const refreshHash = hashRefreshToken(refreshToken);

    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: effectiveTenantId,
      ipAddress,
      userAgent,
      deviceLabel: summarizeDeviceLabel(userAgent),
      refreshTokenHash: refreshHash,
      lastActiveAt: new Date(),
    }).catch(() => {});

    user.lastLogin = new Date();
    await user.save();

    // Set refresh token in httpOnly cookie (not accessible by JS)
    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));

    if (user.role === 'SUPER_ADMIN') {
      systemLogService.logSecurity('AUTH', 'SUPERADMIN_LOGIN', `Super Admin "${user.name}" (${user.email}) authenticated into platform.`, {
        actor: {
          userId: user._id,
          name: user.name,
          email: user.email,
          role: user.role
        },
        req
      });
    }

    const branchBinding = await resolveUserBranchBinding(user);

    return res.status(200).json({
      accessToken,
      sid,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        tenantId: effectiveTenantId,
        assignedBranchId: branchBinding.assignedBranchId,
        assignedBranchName: branchBinding.assignedBranchName,
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
      },
      activeWorkspaces,
      pendingInvites,
    });
  } catch (err: any) {
    console.error('[Auth] Login error:', err.message);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// ── POST /api/auth/refresh ─────────────────────────────────────────────────
router.post('/refresh', authRefreshLimiter, async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    return res.status(401).json({ error: 'No refresh token provided.' });
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const user = await User.findById(payload.userId).select(
      '+refreshTokenHash +previousRefreshTokenHash +previousRefreshTokenValidUntil'
    );
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User not found or inactive.' });
    }

    const incomingHash = hashRefreshToken(refreshToken);
    const REFRESH_GRACE_WINDOW_MS = 60_000;
    const session = payload.sid
      ? await UserSession.findOne({ sid: payload.sid }).select(
          '+refreshTokenHash +previousRefreshTokenHash +previousRefreshTokenValidUntil'
        )
      : null;

    if (session?.revokedAt) {
      invalidateAuthStatusCache({ sid: session.sid });
      return res.status(401).json({ error: 'Session revoked. Please login again.', code: 'SESSION_REVOKED' });
    }

    if (session && (session.refreshTokenHash || session.previousRefreshTokenHash)) {
      const isCurrentMatch = session.refreshTokenHash === incomingHash;
      const isGraceMatch =
        Boolean(session.previousRefreshTokenHash) &&
        session.previousRefreshTokenHash === incomingHash &&
        Boolean(session.previousRefreshTokenValidUntil) &&
        (session.previousRefreshTokenValidUntil as Date).getTime() > Date.now();

      if (!isCurrentMatch && !isGraceMatch) {
        // Possible replay on this specific device session: revoke only this sid
        session.revokedAt = new Date();
        session.refreshTokenHash = null;
        session.previousRefreshTokenHash = null;
        session.previousRefreshTokenValidUntil = null;
        await session.save();
        invalidateAuthStatusCache({ sid: session.sid });
        return res.status(401).json({ error: 'Refresh token compromised. Please login again.' });
      }
    } else {
      // One-time migration fallback for legacy pre-per-session tokens stored on User
      const isLegacyCurrentMatch = Boolean(user.refreshTokenHash) && user.refreshTokenHash === incomingHash;
      const isLegacyGraceMatch =
        Boolean(user.previousRefreshTokenHash) &&
        user.previousRefreshTokenHash === incomingHash &&
        Boolean(user.previousRefreshTokenValidUntil) &&
        (user.previousRefreshTokenValidUntil as Date).getTime() > Date.now();

      if (!isLegacyCurrentMatch && !isLegacyGraceMatch) {
        return res.status(401).json({ error: 'Refresh token compromised. Please login again.' });
      }
    }

    const sid = payload.sid || crypto.randomUUID();
    const targetTenantId = payload.tenantId ?? user.tenantId?.toString() ?? null;
    let effectiveRole = user.role;

    if (targetTenantId && user.role !== 'SUPER_ADMIN') {
      const mem = await Membership.findOne({ userId: user._id, tenantId: targetTenantId }).lean();
      if (mem) {
        if (mem.status === 'revoked') {
          return res.status(403).json({
            error: 'Workspace membership has been revoked.',
            code: 'MEMBERSHIP_REVOKED',
          });
        }
        effectiveRole = mapMembershipRoleToLegacyRole(mem.role);
      } else if (user.tenantId?.toString() !== targetTenantId) {
        return res.status(403).json({
          error: 'No active membership for this workspace.',
          code: 'MEMBERSHIP_REVOKED',
        });
      }
    }

    const newPayload = {
      userId: user._id.toString(),
      tenantId: targetTenantId,
      role: effectiveRole,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };
    const newAccessToken = signAccessToken(newPayload);
    const newRefreshToken = signRefreshToken(newPayload);
    const newRefreshHash = hashRefreshToken(newRefreshToken);
    const graceUntil = new Date(Date.now() + REFRESH_GRACE_WINDOW_MS);

    if (session) {
      session.previousRefreshTokenHash = session.refreshTokenHash || incomingHash;
      session.previousRefreshTokenValidUntil = graceUntil;
      session.refreshTokenHash = newRefreshHash;
      session.lastActiveAt = new Date();
      session.ipAddress = extractClientIp(req);
      await session.save();
    } else {
      const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
      await UserSession.create({
        sid,
        userId: user._id,
        tenantId: targetTenantId,
        ipAddress: extractClientIp(req),
        userAgent,
        deviceLabel: summarizeDeviceLabel(userAgent),
        refreshTokenHash: newRefreshHash,
        previousRefreshTokenHash: incomingHash,
        previousRefreshTokenValidUntil: graceUntil,
        lastActiveAt: new Date(),
      }).catch(() => {});
    }

    res.cookie('refreshToken', newRefreshToken, getRefreshCookieOptions(true));

    return res.status(200).json({ accessToken: newAccessToken });
  } catch (err: any) {
    return res.status(401).json({ error: 'Invalid or expired refresh token.' });
  }
});

// ── POST /api/auth/logout ──────────────────────────────────────────────────
router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  try {
    if (req.user?.sid) {
      await UserSession.updateOne(
        { sid: req.user.sid },
        {
          $set: {
            revokedAt: new Date(),
            refreshTokenHash: null,
            previousRefreshTokenHash: null,
            previousRefreshTokenValidUntil: null,
          },
        }
      ).catch(() => {});
      invalidateAuthStatusCache({ sid: req.user.sid });
    } else {
      await User.findByIdAndUpdate(req.user!.userId, {
        refreshTokenHash: null,
        previousRefreshTokenHash: null,
        previousRefreshTokenValidUntil: null,
      });
      invalidateAuthStatusCache({ userId: req.user!.userId });
    }
    res.clearCookie('refreshToken', getRefreshCookieOptions(false));
    return res.status(200).json({ message: 'Logged out successfully.' });
  } catch (err: any) {
    return res.status(500).json({ error: 'Logout failed.' });
  }
});

// ── GET /api/auth/me ───────────────────────────────────────────────────────
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.user!.userId).populate('tenantId', 'name slug vertical');
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const [branchBinding, workspaceCtx] = await Promise.all([
      resolveUserBranchBinding(user),
      buildUserWorkspaceContext(user),
    ]);

    return res.status(200).json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: req.user!.role || user.role,
      tenantId: req.user!.tenantId || user.tenantId,
      assignedQueues: user.assignedQueues,
      assignedBranchId: branchBinding.assignedBranchId,
      assignedBranchName: branchBinding.assignedBranchName,
      lastLogin: user.lastLogin,
      activeWorkspaces: workspaceCtx.activeWorkspaces,
      pendingInvites: workspaceCtx.pendingInvites,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/auth/workspaces ───────────────────────────────────────────────
router.get('/workspaces', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.user!.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });
    const ctx = await buildUserWorkspaceContext(user);
    return res.status(200).json({
      activeTenantId: req.user!.tenantId || null,
      currentTenantId: req.user!.tenantId || null,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: req.user!.role || user.role,
        tenantId: req.user!.tenantId || null,
      },
      activeWorkspaces: ctx.activeWorkspaces,
      pendingInvites: ctx.pendingInvites,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── POST /api/auth/switch-workspace ────────────────────────────────────────
router.post('/switch-workspace', requireAuth, async (req: Request, res: Response) => {
  try {
    const requestedTenantId = typeof req.body?.tenantId === 'string' ? req.body.tenantId.trim() : '';
    const requestedSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
    if (!requestedTenantId && !requestedSlug) {
      return res.status(400).json({ error: 'tenantId or slug is required.' });
    }

    const user = await User.findById(req.user!.userId);
    if (!user || !user.isActive) return res.status(401).json({ error: 'User not found or inactive.' });

    const tenant: any = requestedTenantId
      ? await Tenant.findById(requestedTenantId).lean()
      : await Tenant.findOne({ slug: requestedSlug }).lean();
    if (!tenant || tenant.active === false) {
      return res.status(404).json({ error: 'Workspace not found or inactive.' });
    }

    let membership: any = await Membership.findOne({
      userId: user._id,
      tenantId: tenant._id,
      status: 'active',
    }).lean();

    if (!membership && user.role === 'SUPER_ADMIN') {
      membership = await upsertMembershipWithSafeUserSync({
        userId: user._id,
        tenantId: tenant._id,
        role: 'owner',
        syncUserPointerMode: 'force_switch',
      });
    } else if (!membership) {
      return res.status(403).json({
        error: 'Access denied: No active membership in target workspace.',
        code: 'MEMBERSHIP_REVOKED',
      });
    } else {
      await upsertMembershipWithSafeUserSync({
        userId: user._id,
        tenantId: tenant._id,
        role: membership.role,
        branchId: membership.branchId,
        subEntityId: membership.subEntityId,
        assignedChannelIds: membership.assignedChannelIds,
        syncUserPointerMode: 'force_switch',
      });
    }

    const effectiveRole =
      user.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : mapMembershipRoleToLegacyRole(membership.role);
    const sid = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const ipAddress = extractClientIp(req);

    const nextPayload = {
      userId: user._id.toString(),
      tenantId: String(tenant._id),
      role: effectiveRole,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };

    const accessToken = signAccessToken(nextPayload);
    const refreshToken = signRefreshToken(nextPayload);
    const refreshHash = hashRefreshToken(refreshToken);

    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: tenant._id,
      ipAddress,
      userAgent,
      deviceLabel: summarizeDeviceLabel(userAgent),
      refreshTokenHash: refreshHash,
      lastActiveAt: new Date(),
    }).catch(() => {});

    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));
    invalidateAuthStatusCache({ userId: user._id.toString(), tenantId: String(tenant._id) });

    return res.status(200).json({
      accessToken,
      sid,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        tenantId: String(tenant._id),
      },
      workspace: {
        tenantId: String(tenant._id),
        name: tenant.name,
        slug: tenant.slug,
        vertical: tenant.vertical || 'general',
        role: membership.role,
        legacyRole: effectiveRole,
        hostUrl: resolveVerticalAppUrl(tenant.vertical, '/'),
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Workspace switch failed.' });
  }
});

// ── POST /api/auth/change-password ────────────────────────────────────────
router.post('/change-password', requireAuth, async (req: Request, res: Response) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8).max(128)
  });

  const parse = schema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  try {
    const user = await User.findById(req.user!.userId);
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const isValid = await verifyPassword(parse.data.currentPassword, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    user.passwordHash = await hashPassword(parse.data.newPassword);
    user.refreshTokenHash = undefined; // Invalidate refresh token
    user.previousRefreshTokenHash = undefined;
    user.previousRefreshTokenValidUntil = undefined;
    await user.save();

    // Revoke all active access sessions immediately on password change
    await UserSession.updateMany(
      { userId: user._id, revokedAt: null },
      {
        $set: {
          revokedAt: new Date(),
          refreshTokenHash: null,
          previousRefreshTokenHash: null,
          previousRefreshTokenValidUntil: null,
        },
      }
    );
    invalidateAuthStatusCache({ userId: user._id.toString() });

    res.clearCookie('refreshToken', getRefreshCookieOptions(false));
    return res.status(200).json({ message: 'Password changed. Please login again.' });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET /api/auth/sessions : Active User / Tenant Sessions ───────────────────
router.get('/sessions', requireAuth, async (req: Request, res: Response) => {
  try {
    const scopeTenant =
      req.query.scope === 'tenant' &&
      (req.user?.role === 'TENANT_ADMIN' || req.user?.role === 'SUPER_ADMIN') &&
      req.user?.tenantId;

    const filter: Record<string, unknown> = scopeTenant
      ? { tenantId: req.user!.tenantId, revokedAt: null }
      : { userId: req.user!.userId, revokedAt: null };

    const docs = await UserSession.find(filter)
      .sort({ lastActiveAt: -1 })
      .limit(25)
      .populate('userId', 'name email role')
      .lean();

    const sessions = docs.map((s: any) => ({
      sid: s.sid,
      deviceLabel: s.deviceLabel || 'Browser Session',
      ipAddress: s.ipAddress || 'unknown',
      userAgent: s.userAgent || '',
      lastActiveAt: s.lastActiveAt,
      createdAt: s.createdAt,
      isCurrent: Boolean(req.user?.sid && s.sid === req.user.sid),
      user: s.userId && typeof s.userId === 'object' ? s.userId : undefined,
    }));

    return res.status(200).json({ sessions });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/auth/sessions/:sid : Revoke Active Session ───────────────────
router.delete('/sessions/:sid', requireAuth, async (req: Request, res: Response) => {
  try {
    const sid = String(req.params.sid || '').trim();
    if (!sid) return res.status(400).json({ error: 'Session ID is required.' });

    const session = await UserSession.findOne({ sid });
    if (!session) return res.status(404).json({ error: 'Session not found.' });

    const isOwner = session.userId.toString() === req.user!.userId;
    const isSameTenantAdmin =
      (req.user!.role === 'TENANT_ADMIN' || req.user!.role === 'SUPER_ADMIN') &&
      req.user!.tenantId &&
      session.tenantId?.toString() === req.user!.tenantId;

    if (!isOwner && !isSameTenantAdmin && req.user!.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Access denied to revoke this session.' });
    }

    session.revokedAt = new Date();
    session.refreshTokenHash = null;
    session.previousRefreshTokenHash = null;
    session.previousRefreshTokenValidUntil = null;
    await session.save();
    invalidateAuthStatusCache({
      userId: session.userId.toString(),
      tenantId: session.tenantId ? session.tenantId.toString() : undefined,
      sid,
    });
    return res.status(200).json({ success: true, sid, revokedAt: session.revokedAt });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── GET / PUT /api/auth/security-policy : CIDR Allowlist & SSO (OIDC/SAML) ──
router.get('/security-policy', requireAuth, async (req: Request, res: Response) => {
  try {
    const tenantId =
      req.user!.role === 'SUPER_ADMIN'
        ? ((req.query.tenantId as string) || req.user!.tenantId)
        : req.user!.tenantId;
    if (!tenantId) {
      return res.status(200).json({
        securityPolicy: {
          allowedCidrs: [],
          enforceIpAllowlist: false,
          ssoProvider: 'none',
          ssoIssuerUrl: '',
          ssoClientId: '',
          ssoEntityId: '',
          ssoEnforced: false,
        },
      });
    }
    const tenant = await Tenant.findById(tenantId).select('securityPolicy').lean();
    return res.status(200).json({
      securityPolicy: (tenant as any)?.securityPolicy || {
        allowedCidrs: [],
        enforceIpAllowlist: false,
        ssoProvider: 'none',
        ssoIssuerUrl: '',
        ssoClientId: '',
        ssoEntityId: '',
        ssoEnforced: false,
      },
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

router.put('/security-policy', requireAuth, requireRole('TENANT_ADMIN', 'SUPER_ADMIN'), async (req: Request, res: Response) => {
  try {
    const tenantId =
      req.user!.role === 'SUPER_ADMIN'
        ? ((req.body?.tenantId as string) || req.user!.tenantId)
        : req.user!.tenantId;
    if (!tenantId) return res.status(400).json({ error: 'tenantId required.' });

    const rawCidrs = Array.isArray(req.body?.allowedCidrs)
      ? req.body.allowedCidrs
      : typeof req.body?.allowedCidrs === 'string'
      ? req.body.allowedCidrs.split(/[\n,]+/)
      : [];
    const allowedCidrs = rawCidrs
      .map((s: unknown) => String(s || '').trim())
      .filter(Boolean)
      .slice(0, 50);

    const cidrRegex = /^(\d{1,3}\.){3}\d{1,3}(\/([0-9]|[12][0-9]|3[0-2]))?$/;
    for (const c of allowedCidrs) {
      if (!cidrRegex.test(c)) {
        return res.status(400).json({ error: `Invalid IPv4 / CIDR entry: ${c}` });
      }
    }

    const ssoProvider = ['none', 'oidc', 'saml'].includes(req.body?.ssoProvider)
      ? req.body.ssoProvider
      : 'none';
    const ssoIssuerUrl = String(req.body?.ssoIssuerUrl || '').trim();
    if (ssoIssuerUrl && !isSafeExternalWebhookUrl(ssoIssuerUrl)) {
      return res.status(400).json({ error: 'ssoIssuerUrl must be a safe public HTTPS URL.' });
    }

    const policy = {
      allowedCidrs,
      enforceIpAllowlist: Boolean(req.body?.enforceIpAllowlist),
      ssoProvider,
      ssoIssuerUrl,
      ssoClientId: String(req.body?.ssoClientId || '').trim(),
      ssoEntityId: String(req.body?.ssoEntityId || '').trim(),
      ssoEnforced: Boolean(req.body?.ssoEnforced),
    };

    if (policy.enforceIpAllowlist || policy.allowedCidrs.length > 0 || policy.ssoProvider !== 'none' || policy.ssoEnforced) {
      const targetTenantDoc: any = await Tenant.findById(tenantId).select('vertical').lean().catch(() => null);
      if (String(targetTenantDoc?.vertical || '').toLowerCase() === 'salon') {
        const { loadSalonTenantCapabilities } = await import('../salon/salonTierAndRoleGuards');
        const caps = await loadSalonTenantCapabilities(String(tenantId));
        if (!caps.features.whiteLabelAndIpSecurity) {
          return res.status(403).json({
            success: false,
            code: 'PLAN_UPGRADE_REQUIRED',
            feature: 'whiteLabelAndIpSecurity',
            currentTier: caps.id,
            requiredTier: 'ultra',
            error: 'IP allowlist & SSO security policies require Salon Ultra.',
          });
        }
      }
    }

    const updatedTenant = await Tenant.findByIdAndUpdate(
      tenantId,
      { $set: { securityPolicy: policy } },
      { new: true }
    );
    if (updatedTenant) {
      await invalidateTenantCache(updatedTenant);
    }
    return res.status(200).json({ success: true, securityPolicy: policy });
  } catch (err: any) {
    return res.status(400).json({ error: err.message });
  }
});

// ── POST /api/auth/2fa/enroll ────────────────────────────────────────────────
router.post('/2fa/enroll', requireAuth, async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.user!.userId).select('+totpSecretEnc');
    if (!user || !user.isActive) {
      return res.status(404).json({ error: 'User not found.' });
    }

    // BUG-98 BE: Prevent silent 2FA secret overwrite when 2FA is already active without re-authentication
    if (user.twoFactorEnabled === true && user.totpSecretEnc) {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const currentTotpCode = String(
        req.body?.currentTotpCode || req.body?.totpCode || req.body?.code || ''
      )
        .replace(/\s+/g, '')
        .trim();

      let isReauthenticated = false;
      if (currentPassword) {
        isReauthenticated = await verifyPassword(currentPassword, user.passwordHash);
      }
      if (!isReauthenticated && /^\d{6}$/.test(currentTotpCode)) {
        const existingSecret = decryptSecret(user.totpSecretEnc);
        if (existingSecret && verifyTotpCode(existingSecret, currentTotpCode)) {
          isReauthenticated = true;
        }
      }
      if (!isReauthenticated) {
        return res.status(403).json({
          error: 'Confirm your password or current authenticator code before rotating 2FA.',
          code: 'REAUTH_REQUIRED',
        });
      }
    }

    const secretBase32 = generateTotpSecret(20);
    user.totpSecretEnc = encryptSecret(secretBase32);
    // Keep twoFactorEnabled false until caller confirms a live 6-digit TOTP code via /2fa/verify
    if (!user.twoFactorEnabled) {
      user.twoFactorEnabled = false;
    }
    await user.save();

    const issuer = String(req.body?.issuer || 'Tharo OS').trim() || 'Tharo OS';
    const otpauthUrl = buildOtpAuthUri({
      secret: secretBase32,
      accountName: user.email,
      issuer,
    });

    return res.status(200).json({
      success: true,
      secretBase32,
      otpauthUrl,
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to enroll TOTP 2FA.' });
  }
});

// ── POST /api/auth/2fa/verify ────────────────────────────────────────────────
router.post('/2fa/verify', requireAuth, async (req: Request, res: Response) => {
  try {
    const code = String(req.body?.code || req.body?.totpCode || '').replace(/\s+/g, '').trim();
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'A valid 6-digit TOTP verification code is required.' });
    }

    const user = await User.findById(req.user!.userId).select('+totpSecretEnc');
    if (!user || !user.isActive) {
      return res.status(404).json({ error: 'User not found.' });
    }

    const decryptedSecret = decryptSecret(user.totpSecretEnc);
    if (!decryptedSecret) {
      return res.status(400).json({ error: '2FA enrollment not initialized. Call /api/auth/2fa/enroll first.' });
    }

    const isValid = verifyTotpCode(decryptedSecret, code);
    if (!isValid) {
      return res.status(400).json({ error: 'Invalid or expired 6-digit TOTP verification code.', code: 'INVALID_TOTP' });
    }

    user.twoFactorEnabled = true;
    await user.save();

    if (user.tenantId && (req.user?.role === 'TENANT_ADMIN' || req.user?.role === 'SUPER_ADMIN')) {
      const updatedTenant = await Tenant.findByIdAndUpdate(
        user.tenantId,
        { $set: { 'settings.twoFactorEnabled': true } },
        { new: true }
      );
      if (updatedTenant) {
        await invalidateTenantCache(updatedTenant);
      }
    }

    systemLogService.logSecurity(
      'AUTH',
      'USER_TOTP_2FA_ENABLED',
      `User ${user.email} enabled TOTP two-factor authentication.`,
      {
        tenantId: user.tenantId || null,
        actor: { userId: user._id, name: user.name, email: user.email, role: user.role },
        req,
      }
    );

    return res.status(200).json({
      success: true,
      twoFactorEnabled: true,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to verify TOTP 2FA.' });
  }
});

// ── POST /api/auth/2fa/disable ───────────────────────────────────────────────
router.post('/2fa/disable', requireAuth, async (req: Request, res: Response) => {
  try {
    const code = String(req.body?.code || req.body?.totpCode || '').replace(/\s+/g, '').trim();
    const password = String(req.body?.password || '');

    if (!code && !password) {
      return res.status(400).json({ error: 'Current 6-digit TOTP code or account password is required to disable 2FA.' });
    }

    const user = await User.findById(req.user!.userId).select('+totpSecretEnc');
    if (!user || !user.isActive) {
      return res.status(404).json({ error: 'User not found.' });
    }

    let authorized = false;
    if (code && user.totpSecretEnc) {
      const secret = decryptSecret(user.totpSecretEnc);
      if (secret && verifyTotpCode(secret, code)) {
        authorized = true;
      }
    }
    if (!authorized && password) {
      authorized = await verifyPassword(password, user.passwordHash);
    }

    if (!authorized) {
      return res.status(401).json({ error: 'Invalid TOTP code or password. Cannot disable 2FA.' });
    }

    user.twoFactorEnabled = false;
    user.totpSecretEnc = undefined;
    await user.save();

    systemLogService.logSecurity(
      'AUTH',
      'USER_TOTP_2FA_DISABLED',
      `User ${user.email} disabled TOTP two-factor authentication.`,
      {
        tenantId: user.tenantId || null,
        actor: { userId: user._id, name: user.name, email: user.email, role: user.role },
        req,
      }
    );

    return res.status(200).json({
      success: true,
      twoFactorEnabled: false,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Failed to disable TOTP 2FA.' });
  }
});

// ── PLATFORM WHATSAPP OTP AUTHENTICATION (THARO.TECH SHARED AUTH) ──────────

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_RESENDS = 3;

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 10 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP requests. Please wait before trying again.', code: 'OTP_RATE_LIMIT' },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many verification attempts. Try again later.', code: 'OTP_VERIFY_RATE_LIMIT' },
});

const RequestSignupOtpSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email format'),
  phone: z.string().trim().min(8, 'Enter a valid WhatsApp phone number').max(24),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const RequestLoginOtpSchema = z.object({
  phone: z.string().trim().min(8, 'Enter a valid WhatsApp phone number').max(24),
});

const VerifyOtpSchema = z.object({
  challengeId: z.string().trim().min(10, 'Invalid verification session'),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
  totpCode: z.string().optional(),
});

const ResendOtpSchema = z.object({
  challengeId: z.string().trim().min(10, 'Invalid verification session'),
});

async function findActiveUserByPhoneDigits(digits: string) {
  const tail10 = digits.slice(-10);
  const candidates = await User.find({
    isActive: true,
    primaryMobile: { $regex: new RegExp(`${tail10}$`) },
  }).select('+totpSecretEnc');

  return (
    candidates.find((u: any) => normalizeOtpPhoneDigits(u.primaryMobile) === digits) ||
    candidates.find((u: any) => String(u.primaryMobile || '').replace(/\D/g, '').endsWith(tail10)) ||
    null
  );
}

/**
 * GET /api/auth/otp/config
 * Public capability check for tharo.tech signup/login UI.
 */
router.get('/otp/config', (_req: Request, res: Response) => {
  const cfg = getPlatformWhatsAppOtpConfig();
  const isProd = process.env.NODE_ENV === 'production';
  return res.status(200).json({
    whatsappOtpEnabled: true,
    configured: cfg.configured || !isProd,
    mode: cfg.configured ? 'whatsapp' : isProd ? 'unconfigured' : 'dev_console',
  });
});

/**
 * POST /api/auth/otp/request-signup
 * Stores a hashed signup OTP challenge and sends a 6-digit code via Tharo's WhatsApp number.
 */
router.post('/otp/request-signup', otpSendLimiter, async (req: Request, res: Response) => {
  const parse = RequestSignupOtpSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const normalizedEmail = normalizeInviteEmail(parse.data.email);
  const phoneDigits = normalizeOtpPhoneDigits(parse.data.phone);
  if (!isValidOtpPhoneDigits(phoneDigits)) {
    return res.status(400).json({ error: 'Enter a valid WhatsApp phone number with country code.' });
  }

  try {
    const existingEmail = await User.findOne({ email: normalizedEmail }).select('_id').lean();
    if (existingEmail) {
      return res.status(409).json({
        error: 'An account with this email already exists. Please sign in to continue.',
        code: 'EMAIL_ALREADY_REGISTERED',
      });
    }

    const existingPhone = await findActiveUserByPhoneDigits(phoneDigits);
    if (existingPhone) {
      return res.status(409).json({
        error: 'An account with this WhatsApp number already exists. Sign in with OTP instead.',
        code: 'PHONE_ALREADY_REGISTERED',
      });
    }

    const recent: any = await OtpChallenge.findOne({
      phone: phoneDigits,
      purpose: 'signup',
      consumedAt: null,
      lastSentAt: { $gt: new Date(Date.now() - OTP_RESEND_COOLDOWN_MS) },
    })
      .select('lastSentAt')
      .lean();
    if (recent) {
      const waitSec = Math.max(
        1,
        Math.ceil((new Date(recent.lastSentAt).getTime() + OTP_RESEND_COOLDOWN_MS - Date.now()) / 1000)
      );
      return res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another code.`,
        code: 'OTP_COOLDOWN',
        retryAfterSeconds: waitSec,
      });
    }

    const code = generateNumericOtp();
    const passwordHash = await hashPassword(parse.data.password);
    const dispatch = await sendPlatformWhatsAppOtp({
      phoneDigits,
      code,
      purpose: 'signup',
    });

    const challenge = await OtpChallenge.create({
      phone: phoneDigits,
      purpose: 'signup',
      codeHash: hashOtpCode(phoneDigits, 'signup', code),
      pendingName: parse.data.name,
      pendingEmail: normalizedEmail,
      pendingPasswordHash: passwordHash,
      attempts: 0,
      maxAttempts: 5,
      resendCount: 0,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      consumedAt: null,
    });

    return res.status(200).json({
      success: true,
      challengeId: String(challenge._id),
      maskedPhone: formatMaskedPhone(phoneDigits),
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      retryAfterSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      channel: dispatch.channel,
      ...(dispatch.devPreviewCode ? { devPreviewCode: dispatch.devPreviewCode } : {}),
    });
  } catch (err: any) {
    return res.status(err?.statusCode || 500).json({
      error: err?.message || 'Unable to send WhatsApp verification code.',
      code: err?.code,
    });
  }
});

/**
 * POST /api/auth/otp/request-login
 * Sends a 6-digit login OTP to an existing user's verified WhatsApp number.
 */
router.post('/otp/request-login', otpSendLimiter, async (req: Request, res: Response) => {
  const parse = RequestLoginOtpSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: parse.error.flatten().fieldErrors });
  }

  const phoneDigits = normalizeOtpPhoneDigits(parse.data.phone);
  if (!isValidOtpPhoneDigits(phoneDigits)) {
    return res.status(400).json({ error: 'Enter a valid WhatsApp phone number with country code.' });
  }

  try {
    const user = await findActiveUserByPhoneDigits(phoneDigits);
    if (!user) {
      return res.status(404).json({
        error: 'No account found for this WhatsApp number. Please create an account first.',
        code: 'PHONE_NOT_REGISTERED',
      });
    }

    const recent: any = await OtpChallenge.findOne({
      phone: phoneDigits,
      purpose: 'login',
      consumedAt: null,
      lastSentAt: { $gt: new Date(Date.now() - OTP_RESEND_COOLDOWN_MS) },
    })
      .select('lastSentAt')
      .lean();
    if (recent) {
      const waitSec = Math.max(
        1,
        Math.ceil((new Date(recent.lastSentAt).getTime() + OTP_RESEND_COOLDOWN_MS - Date.now()) / 1000)
      );
      return res.status(429).json({
        error: `Please wait ${waitSec}s before requesting another code.`,
        code: 'OTP_COOLDOWN',
        retryAfterSeconds: waitSec,
      });
    }

    const code = generateNumericOtp();
    const dispatch = await sendPlatformWhatsAppOtp({
      phoneDigits,
      code,
      purpose: 'login',
    });

    const challenge = await OtpChallenge.create({
      phone: phoneDigits,
      purpose: 'login',
      codeHash: hashOtpCode(phoneDigits, 'login', code),
      userId: user._id,
      attempts: 0,
      maxAttempts: 5,
      resendCount: 0,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + OTP_TTL_MS),
      consumedAt: null,
    });

    return res.status(200).json({
      success: true,
      challengeId: String(challenge._id),
      maskedPhone: formatMaskedPhone(phoneDigits),
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      retryAfterSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      channel: dispatch.channel,
      ...(dispatch.devPreviewCode ? { devPreviewCode: dispatch.devPreviewCode } : {}),
    });
  } catch (err: any) {
    return res.status(err?.statusCode || 500).json({
      error: err?.message || 'Unable to send WhatsApp login code.',
      code: err?.code,
    });
  }
});

/**
 * POST /api/auth/otp/resend
 * Rotates to a fresh 6-digit OTP on an existing unconsumed challenge after cooldown.
 */
router.post('/otp/resend', otpSendLimiter, async (req: Request, res: Response) => {
  const parse = ResendOtpSchema.safeParse(req.body);
  if (!parse.success || !mongoose.Types.ObjectId.isValid(parse.data.challengeId)) {
    return res.status(400).json({ error: 'Invalid verification session.' });
  }

  try {
    const challenge = await OtpChallenge.findOne({
      _id: parse.data.challengeId,
      consumedAt: null,
    });
    if (!challenge) {
      return res.status(404).json({ error: 'Verification session expired. Please start again.' });
    }

    if (challenge.resendCount >= OTP_MAX_RESENDS) {
      return res.status(429).json({
        error: 'Maximum resend limit reached. Please start a new verification request.',
        code: 'OTP_RESEND_LIMIT',
      });
    }

    const elapsedMs = Date.now() - new Date(challenge.lastSentAt).getTime();
    if (elapsedMs < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000));
      return res.status(429).json({
        error: `Please wait ${waitSec}s before resending.`,
        code: 'OTP_COOLDOWN',
        retryAfterSeconds: waitSec,
      });
    }

    const nextCode = generateNumericOtp();
    const dispatch = await sendPlatformWhatsAppOtp({
      phoneDigits: challenge.phone,
      code: nextCode,
      purpose: challenge.purpose,
    });

    challenge.codeHash = hashOtpCode(challenge.phone, challenge.purpose, nextCode);
    challenge.attempts = 0;
    challenge.resendCount = Number(challenge.resendCount || 0) + 1;
    challenge.lastSentAt = new Date();
    challenge.expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await challenge.save();

    return res.status(200).json({
      success: true,
      challengeId: String(challenge._id),
      maskedPhone: formatMaskedPhone(challenge.phone),
      expiresInSeconds: Math.round(OTP_TTL_MS / 1000),
      retryAfterSeconds: Math.round(OTP_RESEND_COOLDOWN_MS / 1000),
      channel: dispatch.channel,
      ...(dispatch.devPreviewCode ? { devPreviewCode: dispatch.devPreviewCode } : {}),
    });
  } catch (err: any) {
    return res.status(err?.statusCode || 500).json({
      error: err?.message || 'Unable to resend WhatsApp code.',
      code: err?.code,
    });
  }
});

/**
 * POST /api/auth/otp/verify
 * Verifies a 6-digit WhatsApp OTP (constant-time HMAC), atomically consumes challenge,
 * creates/loads User, and issues full SSO session cookie + accessToken.
 */
router.post('/otp/verify', otpVerifyLimiter, async (req: Request, res: Response) => {
  const parse = VerifyOtpSchema.safeParse(req.body);
  if (!parse.success || !mongoose.Types.ObjectId.isValid(parse.data.challengeId)) {
    return res.status(400).json({ error: 'Enter a valid 6-digit verification code.' });
  }

  try {
    const challenge = await OtpChallenge.findById(parse.data.challengeId);
    if (!challenge || challenge.consumedAt) {
      return res.status(400).json({
        error: 'This verification code has already been used or expired.',
        code: 'OTP_EXPIRED',
      });
    }

    if (new Date(challenge.expiresAt).getTime() <= Date.now()) {
      return res.status(400).json({
        error: 'This verification code has expired. Request a new code.',
        code: 'OTP_EXPIRED',
      });
    }

    if (challenge.attempts >= challenge.maxAttempts) {
      return res.status(429).json({
        error: 'Too many invalid attempts. Request a new verification code.',
        code: 'OTP_MAX_ATTEMPTS',
      });
    }

    const candidateHash = hashOtpCode(challenge.phone, challenge.purpose, parse.data.code);
    const validCode = verifyOtpHashConstantTime(challenge.codeHash, candidateHash);
    if (!validCode) {
      challenge.attempts = Number(challenge.attempts || 0) + 1;
      await challenge.save();
      const remaining = Math.max(0, challenge.maxAttempts - challenge.attempts);
      return res.status(401).json({
        error:
          remaining > 0
            ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many invalid attempts. Request a new verification code.',
        code: remaining > 0 ? 'OTP_INVALID' : 'OTP_MAX_ATTEMPTS',
      });
    }

    // For login OTP, enforce optional TOTP 2FA BEFORE consuming challenge
    let user: any = null;
    if (challenge.purpose === 'login') {
      user = await User.findById(challenge.userId).select('+totpSecretEnc');
      if (!user || user.isActive === false) {
        return res.status(401).json({ error: 'Account is no longer active.' });
      }
      if (user.twoFactorEnabled && user.totpSecretEnc) {
        const providedTotp = String(parse.data.totpCode || '').replace(/\s+/g, '').trim();
        if (!providedTotp) {
          return res.status(401).json({
            error: 'Two-factor authenticator code is required.',
            code: 'TOTP_REQUIRED',
            requires2FA: true,
          });
        }
        const decryptedSecret = decryptSecret(user.totpSecretEnc);
        if (!decryptedSecret || !verifyTotpCode(decryptedSecret, providedTotp)) {
          return res.status(401).json({
            error: 'Invalid two-factor authentication code.',
            code: 'INVALID_TOTP',
          });
        }
      }
    }

    // Atomically consume challenge to prevent race replays
    const consumed = await OtpChallenge.findOneAndUpdate(
      { _id: challenge._id, consumedAt: null },
      { $set: { consumedAt: new Date() } },
      { new: true }
    );
    if (!consumed) {
      return res.status(409).json({
        error: 'This verification code has already been used.',
        code: 'OTP_EXPIRED',
      });
    }

    if (challenge.purpose === 'signup') {
      if (!challenge.pendingEmail || !challenge.pendingPasswordHash || !challenge.pendingName) {
        return res.status(400).json({ error: 'Signup session is incomplete. Please restart.' });
      }
      const dupEmail = await User.findOne({ email: challenge.pendingEmail }).select('_id').lean();
      if (dupEmail) {
        return res.status(409).json({
          error: 'An account with this email already exists. Please sign in.',
          code: 'EMAIL_ALREADY_REGISTERED',
        });
      }
      user = await User.create({
        name: challenge.pendingName,
        email: challenge.pendingEmail,
        passwordHash: challenge.pendingPasswordHash,
        primaryMobile: `+${challenge.phone}`,
        phoneVerified: true,
        phoneVerifiedAt: new Date(),
        tenantId: null,
        role: 'AGENT',
        isActive: true,
      });
    } else if (!user.phoneVerified) {
      user.phoneVerified = true;
      user.phoneVerifiedAt = new Date();
    }

    const { activeWorkspaces, pendingInvites } = await buildUserWorkspaceContext(user);
    let effectiveTenantId: string | null = user.tenantId?.toString() || null;
    let effectiveRole = user.role;

    if (user.role !== 'SUPER_ADMIN') {
      if (effectiveTenantId) {
        const matched = activeWorkspaces.find((w) => w.tenantId === effectiveTenantId);
        if (matched) effectiveRole = matched.legacyRole as any;
        else if (activeWorkspaces.length > 0) {
          effectiveTenantId = activeWorkspaces[0].tenantId;
          effectiveRole = activeWorkspaces[0].legacyRole as any;
        } else {
          effectiveTenantId = null;
        }
      } else if (activeWorkspaces.length > 0) {
        effectiveTenantId = activeWorkspaces[0].tenantId;
        effectiveRole = activeWorkspaces[0].legacyRole as any;
      }
    }

    const sid = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const ipAddress = extractClientIp(req);
    const payload = {
      userId: user._id.toString(),
      tenantId: effectiveTenantId,
      role: effectiveRole,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    const refreshHash = hashRefreshToken(refreshToken);

    user.lastLogin = new Date();
    await user.save();

    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: effectiveTenantId,
      ipAddress,
      userAgent,
      deviceLabel: summarizeDeviceLabel(userAgent),
      refreshTokenHash: refreshHash,
      lastActiveAt: new Date(),
    }).catch(() => {});

    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));

    return res.status(challenge.purpose === 'signup' ? 201 : 200).json({
      accessToken,
      sid,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        primaryMobile: user.primaryMobile || `+${challenge.phone}`,
        phoneVerified: true,
        role: effectiveRole,
        tenantId: effectiveTenantId,
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
      },
      activeWorkspaces,
      pendingInvites,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({
        error: 'An account with this email already exists.',
        code: 'EMAIL_ALREADY_REGISTERED',
      });
    }
    return res.status(err?.statusCode || 500).json({
      error: err?.message || 'OTP verification failed.',
      code: err?.code,
    });
  }
});

// ── Google Identity Services (ID Token) Verification & SSO ──────────────────
const GoogleAuthSchema = z.object({
  credential: z.string().min(20, 'Valid Google ID token required').max(4096),
  totpCode: z.string().optional(),
  code: z.string().optional(),
});

const googleAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many Google sign-in attempts. Please wait a few minutes.' },
});

export interface GoogleTokenInfoClaims {
  aud?: string;
  iss?: string;
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  exp?: string | number;
}

export function validateGoogleTokenInfoClaims(
  claims: GoogleTokenInfoClaims | null | undefined,
  expectedClientId: string,
  nowMs: number = Date.now()
): { ok: true; email: string; name: string; sub: string; picture?: string } | { ok: false; error: string } {
  if (!claims || typeof claims !== 'object') {
    return { ok: false, error: 'Invalid Google ID token response.' };
  }
  const aud = String(claims.aud || '').trim();
  if (!expectedClientId || aud !== expectedClientId) {
    return { ok: false, error: 'Google token audience mismatch.' };
  }
  const iss = String(claims.iss || '').trim();
  if (iss !== 'https://accounts.google.com' && iss !== 'accounts.google.com') {
    return { ok: false, error: 'Invalid Google token issuer.' };
  }
  const expSec = Number(claims.exp || 0);
  if (!Number.isFinite(expSec) || expSec * 1000 <= nowMs) {
    return { ok: false, error: 'Google ID token has expired.' };
  }
  const emailVerified = claims.email_verified === true || String(claims.email_verified).toLowerCase() === 'true';
  const email = String(claims.email || '').trim().toLowerCase();
  const sub = String(claims.sub || '').trim();
  if (!sub || !email || !email.includes('@')) {
    return { ok: false, error: 'Google token missing verified email identity.' };
  }
  if (!emailVerified) {
    return { ok: false, error: 'Please use a Google account with a verified email address.' };
  }
  const fallbackName = email.split('@')[0].replace(/[._-]+/g, ' ').trim() || 'Tharo User';
  const name = String(claims.name || fallbackName).trim().slice(0, 100);
  const picture =
    typeof claims.picture === 'string' && /^https:\/\//i.test(claims.picture)
      ? claims.picture.trim()
      : undefined;
  return { ok: true, email, name, sub, picture };
}

/**
 * GET /api/auth/google/config
 * Public check so tharo.tech & salon.tharo.tech render "Continue with Google" cleanly when configured.
 */
router.get('/google/config', (_req: Request, res: Response) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  return res.status(200).json({
    enabled: Boolean(clientId),
    clientId: clientId || null,
  });
});

/**
 * POST /api/auth/google
 * Verifies a Google Identity Services ID token server-side via Google's tokeninfo endpoint,
 * finds or creates the User by verified email, enforces TOTP 2FA if enabled on existing accounts,
 * and issues the standard Tharo JWT + `.tharo.tech` HttpOnly refresh cookie.
 */
router.post('/google', googleAuthLimiter, async (req: Request, res: Response) => {
  const expectedClientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!expectedClientId) {
    return res.status(503).json({
      error: 'Google Sign-In is not configured yet. Please use email and password.',
      code: 'GOOGLE_AUTH_UNCONFIGURED',
    });
  }

  const parse = GoogleAuthSchema.safeParse(req.body);
  if (!parse.success) {
    return res.status(400).json({ error: 'Valid Google credential token is required.' });
  }

  try {
    let tokenInfoData: GoogleTokenInfoClaims | null = null;
    try {
      const verifyRes = await axios.get<GoogleTokenInfoClaims>(
        'https://oauth2.googleapis.com/tokeninfo',
        {
          params: { id_token: parse.data.credential },
          timeout: 8000,
        }
      );
      tokenInfoData = verifyRes.data;
    } catch {
      return res.status(401).json({
        error: 'Google sign-in token could not be verified. Please try again.',
        code: 'INVALID_GOOGLE_TOKEN',
      });
    }

    const validated = validateGoogleTokenInfoClaims(tokenInfoData, expectedClientId);
    if (!validated.ok) {
      return res.status(401).json({ error: validated.error, code: 'INVALID_GOOGLE_TOKEN' });
    }

    let user = await User.findOne({ email: validated.email }).select('+totpSecretEnc');
    let isNewUser = false;

    if (user) {
      if (!user.isActive) {
        return res.status(403).json({ error: 'Account is suspended. Contact your workspace admin.' });
      }
      if (user.twoFactorEnabled) {
        const rawTotp = String(parse.data.totpCode || parse.data.code || '').replace(/\D/g, '');
        if (!rawTotp) {
          return res.status(401).json({
            error: 'Two-factor authentication code is required.',
            requires2FA: true,
            code: 'TOTP_REQUIRED',
          });
        }
        const secretBase32 = decryptSecret(user.totpSecretEnc || '');
        if (!secretBase32 || !verifyTotpCode(secretBase32, rawTotp)) {
          return res.status(401).json({
            error: 'Invalid 6-digit authenticator code.',
            requires2FA: true,
            code: 'INVALID_TOTP',
          });
        }
      }
      if (!user.avatarUrl && validated.picture) {
        user.avatarUrl = validated.picture;
      }
    } else {
      isNewUser = true;
      // Unusable random bcrypt hash satisfies required passwordHash cleanly without leaving empty secrets
      const randomPasswordHash = await hashPassword(crypto.randomBytes(32).toString('hex'));
      user = await User.create({
        name: validated.name,
        email: validated.email,
        passwordHash: randomPasswordHash,
        tenantId: null,
        role: 'AGENT',
        isActive: true,
        twoFactorEnabled: false,
        ...(validated.picture ? { avatarUrl: validated.picture } : {}),
      });
    }

    const { activeWorkspaces, pendingInvites } = await buildUserWorkspaceContext(user);

    let effectiveTenantId: string | null = user.tenantId ? user.tenantId.toString() : null;
    let effectiveRole = user.role;
    if (user.role !== 'SUPER_ADMIN' && activeWorkspaces.length > 0) {
      const matched =
        activeWorkspaces.find((w) => w.tenantId === effectiveTenantId) || activeWorkspaces[0];
      effectiveTenantId = matched.tenantId;
      effectiveRole = mapMembershipRoleToLegacyRole(matched.role);
    }

    const sid = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const ipAddress = extractClientIp(req);

    const payload = {
      userId: user._id.toString(),
      tenantId: effectiveTenantId,
      role: effectiveRole,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);
    const refreshHash = hashRefreshToken(refreshToken);

    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: effectiveTenantId,
      ipAddress,
      userAgent,
      deviceLabel: summarizeDeviceLabel(userAgent),
      refreshTokenHash: refreshHash,
      lastActiveAt: new Date(),
    }).catch(() => {});

    user.lastLogin = new Date();
    await user.save();

    res.cookie('refreshToken', refreshToken, getRefreshCookieOptions(true));

    const branchBinding = await resolveUserBranchBinding(user);

    return res.status(isNewUser ? 201 : 200).json({
      accessToken,
      sid,
      isNewUser,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: effectiveRole,
        tenantId: effectiveTenantId,
        avatarUrl: user.avatarUrl || null,
        assignedBranchId: branchBinding.assignedBranchId,
        assignedBranchName: branchBinding.assignedBranchName,
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
      },
      activeWorkspaces,
      pendingInvites,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.status(409).json({
        error: 'Account conflict while signing in with Google. Please try again.',
      });
    }
    console.error('[Auth] Google sign-in error:', err?.message || err);
    return res.status(500).json({ error: 'Google sign-in failed. Please try again.' });
  }
});

// Helper: constant-time delay to prevent timing attacks on email enumeration
async function bcryptDelay() {
  await new Promise(r => setTimeout(r, 200 + Math.random() * 100));
}

export default router;
