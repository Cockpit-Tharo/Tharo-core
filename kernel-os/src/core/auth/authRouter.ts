import { Router, Request, Response, CookieOptions } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import User from './User';
import UserSession from './UserSession';
import Tenant, { invalidateTenantCache } from '../tenant/Tenant';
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
      const sStaff: any = await SalonStaff.findOne({
        ...(tenantIdStr ? { tenantId: { $in: Array.from(new Set([tenantIdStr, 'tharo-demo'])) } } : {}),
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
  password: z.string().min(8, 'Password must be at least 8 characters')
});

const RegisterSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  tenantId: z.string().optional(),
  role: z.enum(['TENANT_ADMIN', 'AGENT', 'VIEWER']).optional()
});

// ── POST /api/auth/login ───────────────────────────────────────────────────
router.post('/login', async (req: Request, res: Response) => {
  const parseResult = LoginSchema.safeParse(req.body);
  if (!parseResult.success) {
    return res.status(400).json({ error: parseResult.error.flatten().fieldErrors });
  }

  const { email, password } = parseResult.data;

  try {
    // Include passwordHash (selected: false by default via mongoose is NOT set here :  it's required: true)
    const user = await User.findOne({ email, isActive: true });
    if (!user) {
      // Constant-time response to prevent email enumeration
      await bcryptDelay();
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const sid = crypto.randomUUID();
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);
    const ipAddress = extractClientIp(req);

    const payload = {
      userId: user._id.toString(),
      tenantId: user.tenantId?.toString() || null,
      role: user.role,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };

    const accessToken = signAccessToken(payload);
    const refreshToken = signRefreshToken(payload);

    await UserSession.create({
      sid,
      userId: user._id,
      tenantId: user.tenantId || null,
      ipAddress,
      userAgent,
      deviceLabel: summarizeDeviceLabel(userAgent),
      lastActiveAt: new Date(),
    }).catch(() => {});

    // Store hashed refresh token (rotation on next use)
    user.refreshTokenHash = hashRefreshToken(refreshToken);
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
        role: user.role,
        tenantId: user.tenantId,
        assignedBranchId: branchBinding.assignedBranchId,
        assignedBranchName: branchBinding.assignedBranchName,
      }
    });
  } catch (err: any) {
    console.error('[Auth] Login error:', err.message);
    return res.status(500).json({ error: 'Login failed. Please try again.' });
  }
});

// ── POST /api/auth/refresh ─────────────────────────────────────────────────
router.post('/refresh', async (req: Request, res: Response) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) {
    return res.status(401).json({ error: 'No refresh token provided.' });
  }

  try {
    const payload = verifyRefreshToken(refreshToken);
    const user = await User.findById(payload.userId).select('+refreshTokenHash');
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'User not found or inactive.' });
    }

    // Verify stored hash matches incoming token (rotation security)
    const incomingHash = hashRefreshToken(refreshToken);
    if (user.refreshTokenHash !== incomingHash) {
      // Possible token theft :  invalidate all sessions
      user.refreshTokenHash = undefined;
      await user.save();
      return res.status(401).json({ error: 'Refresh token compromised. Please login again.' });
    }

    // Issue new token pair
    if (payload.sid) {
      const existingSess = await UserSession.findOne({ sid: payload.sid }).select('revokedAt').lean();
      if (existingSess?.revokedAt) {
        return res.status(401).json({ error: 'Session revoked. Please login again.', code: 'SESSION_REVOKED' });
      }
      await UserSession.updateOne(
        { sid: payload.sid },
        { $set: { lastActiveAt: new Date(), ipAddress: extractClientIp(req) } }
      ).catch(() => {});
    }
    const sid = payload.sid || crypto.randomUUID();
    const newPayload = {
      userId: user._id.toString(),
      tenantId: user.tenantId?.toString() || null,
      role: user.role,
      email: user.email,
      assignedQueues: user.assignedQueues || [],
      sid,
    };
    const newAccessToken = signAccessToken(newPayload);
    const newRefreshToken = signRefreshToken(newPayload);

    user.refreshTokenHash = hashRefreshToken(newRefreshToken);
    await user.save();

    res.cookie('refreshToken', newRefreshToken, getRefreshCookieOptions(true));

    return res.status(200).json({ accessToken: newAccessToken });
  } catch (err: any) {
    return res.status(401).json({ error: 'Invalid or expired refresh token.' });
  }
});

// ── POST /api/auth/logout ──────────────────────────────────────────────────
router.post('/logout', requireAuth, async (req: Request, res: Response) => {
  try {
    await User.findByIdAndUpdate(req.user!.userId, { refreshTokenHash: null });
    invalidateAuthStatusCache({ userId: req.user!.userId });
    if (req.user?.sid) {
      await UserSession.updateOne({ sid: req.user.sid }, { $set: { revokedAt: new Date() } }).catch(() => {});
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

    const branchBinding = await resolveUserBranchBinding(user);

    return res.status(200).json({
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      tenantId: user.tenantId,
      assignedQueues: user.assignedQueues,
      assignedBranchId: branchBinding.assignedBranchId,
      assignedBranchName: branchBinding.assignedBranchName,
      lastLogin: user.lastLogin
    });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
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
    await user.save();

    // Revoke all active access sessions immediately on password change
    await UserSession.updateMany(
      { userId: user._id, revokedAt: null },
      { $set: { revokedAt: new Date() } }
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
    await session.save();
    invalidateAuthStatusCache({
      userId: session.userId.toString(),
      tenantId: session.tenantId ? session.tenantId.toString() : undefined,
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

// Helper: constant-time delay to prevent timing attacks on email enumeration
async function bcryptDelay() {
  await new Promise(r => setTimeout(r, 200 + Math.random() * 100));
}

export default router;
