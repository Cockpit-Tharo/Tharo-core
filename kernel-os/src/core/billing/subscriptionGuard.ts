import { Request, Response, NextFunction } from 'express';
import Tenant, { ITenant } from '../tenant/Tenant';

const INACTIVE_SUBSCRIPTION_STATES = new Set([
  'past_due',
  'cancelled',
  'canceled',
  'paused',
  'suspended',
  'expired',
  'inactive',
]);

const ACTIVE_SUBSCRIPTION_STATES = new Set(['active', 'trialing']);

export type BillingLapseTenantLike =
  | (Partial<Pick<ITenant, 'slug' | 'active' | 'billingStatus' | 'subscriptionStatus' | 'name'>>)
  | null
  | undefined;

/**
 * Global SaaS Subscription Lapse Gate:
 * - Permits `active`, `trialing`, `tharo-demo`, and existing seeded workspaces whose `billingStatus` is `'active'`
 *   when `active !== false`.
 * - Rejects `active === false` or any workspace whose `subscriptionStatus` / `billingStatus` is
 *   `past_due`, `cancelled`, `paused`, or `suspended`.
 */
export function isWorkspaceBillingActive(tenant: BillingLapseTenantLike): boolean {
  if (!tenant) return false;
  if (tenant.active === false) return false;

  const sub = String(tenant.subscriptionStatus || '').trim().toLowerCase();
  const bill = String(tenant.billingStatus || '').trim().toLowerCase();

  if (INACTIVE_SUBSCRIPTION_STATES.has(sub) || INACTIVE_SUBSCRIPTION_STATES.has(bill)) {
    return false;
  }

  if (tenant.slug === 'tharo-demo') {
    return true;
  }

  if (!sub && !bill) {
    return true;
  }

  return ACTIVE_SUBSCRIPTION_STATES.has(sub) || ACTIVE_SUBSCRIPTION_STATES.has(bill);
}

export function getSubscriptionLapseReason(tenant: BillingLapseTenantLike): string {
  if (!tenant) return 'Workspace not found.';
  if (tenant.active === false) {
    return 'Workspace is deactivated. Reactivate workspace billing to resume outbound messaging.';
  }
  const state = tenant.subscriptionStatus || tenant.billingStatus || 'past_due';
  return `Workspace subscription is ${state}. Update billing to resume outbound messaging and automations.`;
}

export function assertWorkspaceBillingActive(tenant: BillingLapseTenantLike): void {
  if (!isWorkspaceBillingActive(tenant)) {
    const err = new Error(getSubscriptionLapseReason(tenant)) as Error & {
      status?: number;
      code?: string;
    };
    err.status = 402;
    err.code = 'SUBSCRIPTION_LAPSED';
    throw err;
  }
}

export function requireActiveWorkspaceBilling() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const tenantId = req.user?.tenantId || (req as any).apiTenantId;
    if (!tenantId) {
      return res.status(400).json({ error: 'Tenant context required.' });
    }
    try {
      const tenant = await Tenant.findById(tenantId)
        .select('name slug active billingStatus subscriptionStatus')
        .lean();
      if (!isWorkspaceBillingActive(tenant as any)) {
        return res.status(402).json({
          error: getSubscriptionLapseReason(tenant as any),
          code: 'SUBSCRIPTION_LAPSED',
        });
      }
      return next();
    } catch (err: any) {
      return res.status(503).json({ error: err?.message || 'Unable to verify billing state.' });
    }
  };
}
