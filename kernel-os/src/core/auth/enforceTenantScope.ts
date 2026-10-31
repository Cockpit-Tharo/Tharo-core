import { Request, Response, NextFunction } from 'express';

/**
 * Utility: Extract all tenant ID candidates passed across query, body, and headers.
 * Flattens array inputs and filters empty/whitespace strings.
 */
export function extractTenantCandidates(req: Request): string[] {
  const candidates: string[] = [];
  const pushVal = (val: any) => {
    if (!val) return;
    if (Array.isArray(val)) {
      for (const item of val) {
        if (typeof item === 'string' && item.trim()) {
          candidates.push(item.trim());
        }
      }
    } else if (typeof val === 'string' && val.trim()) {
      candidates.push(val.trim());
    }
  };

  pushVal(req.query?.tenantId);
  pushVal(req.body?.tenantId);
  pushVal(req.headers?.['x-tenant-id']);
  pushVal(req.headers?.['tenant-id']);
  pushVal(req.headers?.['tenantid']);
  if ((req.params as any)?.tenantId) {
    pushVal((req.params as any).tenantId);
  }

  return Array.from(new Set(candidates));
}

/**
 * enforceTenantScope: Zero-Trust Multi-Tenant Isolation Middleware.
 * Enforces that non-SUPER_ADMIN users cannot access resources outside their tenant scope.
 * If an agent or tenant manager supplies any conflicting tenantId in query, body, or headers,
 * the request is strictly rejected with HTTP 403 TENANT_ACCESS_DENIED.
 */
export function enforceTenantScope(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }

  // SUPER_ADMIN has global multi-tenant visibility
  if (req.user.role === 'SUPER_ADMIN') {
    return next();
  }

  // Non-superadmin must have an assigned tenantId
  if (!req.user.tenantId) {
    res.status(403).json({
      error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
      code: 'TENANT_ACCESS_DENIED'
    });
    return;
  }

  const candidates = extractTenantCandidates(req);
  for (const candidate of candidates) {
    if (candidate !== req.user.tenantId) {
      res.status(403).json({
        error: 'Access denied: You cannot access or modify resources belonging to another tenant.',
        code: 'TENANT_ACCESS_DENIED'
      });
      return;
    }
  }

  next();
}

export default enforceTenantScope;

