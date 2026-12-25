import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { verifyAccessToken, IJwtPayload } from './authService';
import User from './User';
import UserSession from './UserSession';
import Tenant from '../tenant/Tenant';
import { enforceJitSupportControls } from '../hq/supportImpersonationMiddleware';
import {
  getCachedUserAuthStatus,
  setCachedUserAuthStatus,
  getCachedTenantAuthMeta,
  setCachedTenantAuthMeta,
  getCachedSessionAuthStatus,
  setCachedSessionAuthStatus,
  invalidateAuthStatusCache,
} from './authStatusCache';

export { invalidateAuthStatusCache };

function normalizeClientIp(raw: string): string {
  const first = String(raw || '').split(',')[0].trim();
  if (first.startsWith('::ffff:')) return first.slice(7);
  return first;
}

function parseIpv4Int(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let acc = 0;
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return null;
    const n = Number(p);
    if (n < 0 || n > 255) return null;
    acc = (acc << 8) | n;
  }
  return acc >>> 0;
}

/**
 * Evaluates whether clientIp matches any entry in allowedCidrs (IPv4 CIDR or exact IP).
 * Always allows loopback addresses (127.0.0.1, ::1, localhost) and returns true if allowlist is empty.
 */
export function isIpAllowedByCidrs(clientIp: string, allowedCidrs: string[]): boolean {
  if (!Array.isArray(allowedCidrs) || allowedCidrs.length === 0) return true;
  const cleanIp = normalizeClientIp(clientIp);
  if (!cleanIp) return false;
  if (process.env.NODE_ENV !== 'production' && (cleanIp === '127.0.0.1' || cleanIp === '::1')) {
    return true;
  }

  const clientInt = parseIpv4Int(cleanIp);
  for (const rawRule of allowedCidrs) {
    const rule = normalizeClientIp(String(rawRule || ''));
    if (!rule) continue;
    if (rule === cleanIp) return true;
    if (rule.includes('/') && clientInt !== null) {
      const [netStr, prefixStr] = rule.split('/');
      const netInt = parseIpv4Int(netStr);
      const prefix = Number(prefixStr);
      if (netInt !== null && Number.isInteger(prefix) && prefix >= 0 && prefix <= 32) {
        const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
        if ((clientInt & mask) === (netInt & mask)) return true;
      }
    }
  }
  return false;
}

export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'MANAGER' | 'AGENT' | 'VIEWER';

// Augment Express Request to carry JWT payload
declare global {
  namespace Express {
    interface Request {
      user?: IJwtPayload;
    }
  }
}

/**
 * requireAuth: Validates Bearer JWT on every protected route.
 * Attaches decoded payload to req.user.
 */
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Provide Bearer token.' });
  }

  const token = authHeader.slice(7);
  let payload: IJwtPayload;
  try {
    payload = verifyAccessToken(token);
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Access token expired. Please refresh.' });
    }
    return res.status(401).json({ error: 'Invalid access token.' });
  }

  try {
    if (payload.sid) {
      let cachedSess = getCachedSessionAuthStatus(payload.sid);
      if (!cachedSess && mongoose.connection.readyState === 1) {
        const sess = await UserSession.findOne({ sid: payload.sid }).select('revokedAt').lean();
        const revoked = Boolean(sess?.revokedAt);
        setCachedSessionAuthStatus(payload.sid, revoked, payload.userId);
        cachedSess = { userId: payload.userId, revoked, expiresAt: Date.now() + 45_000 };
      }
      if (cachedSess?.revoked) {
        invalidateAuthStatusCache({ sid: payload.sid });
        return res.status(401).json({
          error: 'Session has been revoked. Please sign in again.',
          code: 'SESSION_REVOKED',
        });
      }
    }

    // Lightweight short-TTL (45s) check for User.isActive
    if (payload.userId && mongoose.Types.ObjectId.isValid(payload.userId) && mongoose.connection.readyState === 1) {
      let cachedUser = getCachedUserAuthStatus(payload.userId);
      if (!cachedUser) {
        const u = await User.findById(payload.userId).select('isActive').lean();
        const exists = Boolean(u);
        const isActive = u ? (u as any).isActive !== false : true;
        setCachedUserAuthStatus(payload.userId, exists, isActive);
        cachedUser = { exists, isActive, expiresAt: Date.now() + 45_000 };
      }
      if ((cachedUser.exists && !cachedUser.isActive) || (!cachedUser.exists && process.env.NODE_ENV === 'production')) {
        return res.status(401).json({
          error: 'User account is inactive or disabled.',
          code: 'USER_INACTIVE',
        });
      }
    }

    // Lightweight short-TTL (45s) check for Tenant.active + IP allowlist
    if (payload.tenantId && mongoose.Types.ObjectId.isValid(payload.tenantId) && mongoose.connection.readyState === 1) {
      let cachedTenant = getCachedTenantAuthMeta(payload.tenantId);
      if (!cachedTenant) {
        const t = await Tenant.findById(payload.tenantId).select('active securityPolicy').lean();
        const exists = Boolean(t);
        const active = t ? (t as any).active !== false : true;
        const securityPolicy = (t as any)?.securityPolicy;
        setCachedTenantAuthMeta(payload.tenantId, exists, active, securityPolicy);
        cachedTenant = { exists, active, securityPolicy, expiresAt: Date.now() + 45_000 };
      }
      if ((cachedTenant.exists && !cachedTenant.active) || (!cachedTenant.exists && process.env.NODE_ENV === 'production')) {
        return res.status(403).json({
          error: 'Workspace / tenant account is inactive.',
          code: 'TENANT_INACTIVE',
        });
      }
      const policy = cachedTenant.securityPolicy;
      if (
        payload.role !== 'SUPER_ADMIN' &&
        policy?.enforceIpAllowlist &&
        Array.isArray(policy.allowedCidrs) &&
        policy.allowedCidrs.length > 0
      ) {
        const rawIp = req.ip || req.socket?.remoteAddress || '';
        if (!isIpAllowedByCidrs(rawIp, policy.allowedCidrs)) {
          return res.status(403).json({
            error: 'Access denied from this IP address.',
            code: 'IP_NOT_ALLOWED',
          });
        }
      }
    }

    req.user = payload;
    if (payload.supportSessionId && payload.impersonatingTenantId) {
      await enforceJitSupportControls(req, res, next);
      return;
    }
    next();
  } catch (err: any) {
    console.error('[AuthMiddleware] Verification check failed (fail-closed):', err?.message || err);
    return res.status(503).json({
      error: 'Authentication verification temporarily unavailable. Please retry.',
      code: 'AUTH_VERIFICATION_UNAVAILABLE',
    });
  }
};

/**
 * requireRole: Gate route to specific roles (after requireAuth).
 * SUPER_ADMIN always passes.
 */
export const requireRole = (...roles: UserRole[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }
    if (req.user.role === 'SUPER_ADMIN') {
      return next(); // Super admin bypasses all role checks
    }
    if (!roles.includes(req.user.role as UserRole)) {
      return res.status(403).json({ 
        error: `Access denied. Required roles: [${roles.join(', ')}]. Your role: ${req.user.role}` 
      });
    }
    next();
  };
};

/**
 * requireTenantAccess: Validates that the requesting user belongs to the target tenant.
 * Compares JWT tenantId against the tenantId in request params, body, or query.
 * SUPER_ADMIN always bypasses this check.
 * 
 * @param tenantIdSource - Where to extract the target tenantId from the request
 */
export const requireTenantAccess = (
  tenantIdSource: 'params' | 'body' | 'query' = 'body',
  tenantIdKey = 'tenantId'
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated.' });
    }

    // SUPER_ADMIN can access all tenants
    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    const requestedTenantId = (req as any)[tenantIdSource]?.[tenantIdKey];

    if (!requestedTenantId) {
      return res.status(400).json({ error: `Missing ${tenantIdKey} in request ${tenantIdSource}.` });
    }

    if (req.user.tenantId !== requestedTenantId) {
      // Log potential tenant data breach attempt
      console.error(
        `[SECURITY ALERT] Tenant isolation violation! ` +
        `User ${req.user.userId} (tenantId: ${req.user.tenantId}) ` +
        `attempted to access tenantId: ${requestedTenantId}`
      );
      return res.status(403).json({ error: 'Access denied. You cannot access data from another tenant.' });
    }

    next();
  };
};

/**
 * requireActiveTenant: Validates the requesting user's tenant is in 'active' billing status.
 * Prevents suspended tenants from sending messages or running campaigns.
 */
export const requireActiveBilling = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user || req.user.role === 'SUPER_ADMIN') return next();
  
  if (!req.user.tenantId) {
    return res.status(403).json({ error: 'No tenant associated with this account.' });
  }

  try {
    // Dynamic import to avoid circular dependencies
    const Tenant = (await import('../tenant/Tenant')).default;
    const tenant = await Tenant.findById(req.user.tenantId).select('billingStatus active');
    
    if (!tenant || !tenant.active) {
      return res.status(403).json({ error: 'Tenant account is inactive.' });
    }
    if (tenant.billingStatus !== 'active') {
      return res.status(402).json({ 
        error: `Tenant billing status is "${tenant.billingStatus}". Please update payment details.` 
      });
    }
    next();
  } catch (err: any) {
    return res.status(500).json({ error: 'Failed to verify tenant billing status.' });
  }
};

export type TenantEntitlementFlag =
  | 'hasCustomDomainAdapter'
  | 'hasVoiceTranscription'
  | 'hasMultiBranchRouting';

/**
 * requireTenantEntitlement: Enforces Tenant.entitlements flags (e.g. hasCustomDomainAdapter,
 * hasVoiceTranscription, hasMultiBranchRouting) on protected vertical/voice routes.
 * SUPER_ADMIN bypasses entitlement gating.
 */
export const requireTenantEntitlement = (
  flag: TenantEntitlementFlag,
  options?: { requireEnterpriseForFalse?: boolean }
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    if (!req.user || req.user.role === 'SUPER_ADMIN' || !req.user.tenantId) {
      return next();
    }
    try {
      const tenant = await Tenant.findById(req.user.tenantId)
        .select('entitlements planTier active')
        .lean();
      if (!tenant || tenant.active === false) {
        return res.status(403).json({ error: 'Tenant account is inactive.' });
      }
      const ent: any = (tenant as any).entitlements || {};
      const isEnterprise = (tenant as any).planTier === 'enterprise';
      const allowed =
        flag === 'hasMultiBranchRouting'
          ? Boolean(ent.hasMultiBranchRouting || isEnterprise)
          : ent[flag] !== false;

      if (!allowed && (!options?.requireEnterpriseForFalse || !isEnterprise)) {
        return res.status(403).json({
          error: `Your current plan does not include "${flag}". Upgrade your subscription to unlock this feature.`,
          code: 'ENTITLEMENT_REQUIRED',
          entitlement: flag,
        });
      }
      return next();
    } catch {
      return res.status(503).json({ error: 'Unable to verify tenant entitlements.' });
    }
  };
};

export { enforceTenantScope, extractTenantCandidates } from './enforceTenantScope';

