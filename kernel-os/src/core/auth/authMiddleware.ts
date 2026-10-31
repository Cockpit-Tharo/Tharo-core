import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, IJwtPayload } from './authService';

export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'AGENT' | 'VIEWER';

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
export const requireAuth = (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required. Provide Bearer token.' });
  }

  const token = authHeader.slice(7);
  try {
    const payload = verifyAccessToken(token);
    req.user = payload;
    next();
  } catch (err: any) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ error: 'Access token expired. Please refresh.' });
    }
    return res.status(401).json({ error: 'Invalid access token.' });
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

export { enforceTenantScope, extractTenantCandidates } from './enforceTenantScope';

