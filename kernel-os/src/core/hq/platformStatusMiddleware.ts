import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import { verifyAccessToken } from '../auth/authService';
import { verifyHqToken } from './hqAuthMiddleware';
import {
  CachedPlatformRuntimeSnapshot,
  getPlatformRuntimeConfig,
  normalizePlatformVerticalKey,
  PlatformDowntimeMode,
} from './PlatformRuntimeConfig';

const EXEMPT_PREFIXES = [
  '/health',
  '/api/platform/status',
  '/api/hq',
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/auth/logout',
  '/api/auth/register',
  '/api/auth/2fa',
  '/api/auth/workspaces',
  '/api/auth/switch-workspace',
  '/api/webhook',
  '/api/webhooks',
  '/api/wedding/webhooks/whatsapp',
  '/api/wedding/webhooks/cashfree',
  '/api/meta',
  '/api/saas/webhooks',
  '/api/cron',
];

const TENANT_CONTEXT_CACHE_TTL_MS = 10_000;
const tenantContextCache = new Map<
  string,
  { vertical: string; disabledPages: string[]; readOnlyPages: string[]; expiresAt: number }
>();

export function invalidatePlatformTenantContextCache(tenantId?: string): void {
  if (tenantId) {
    tenantContextCache.delete(String(tenantId));
  } else {
    tenantContextCache.clear();
  }
}

async function resolveTenantContext(tenantId?: string): Promise<{
  vertical: string;
  disabledPages: string[];
  readOnlyPages: string[];
} | null> {
  if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) return null;
  const cached = tenantContextCache.get(tenantId);
  if (cached && Date.now() < cached.expiresAt) {
    return {
      vertical: cached.vertical,
      disabledPages: cached.disabledPages,
      readOnlyPages: cached.readOnlyPages,
    };
  }
  if (mongoose.connection.readyState !== 1) return null;

  try {
    const t = await Tenant.findById(tenantId)
      .select('vertical entitlements.disabledPages entitlements.readOnlyPages')
      .lean();
    if (!t) return null;
    const entry = {
      vertical: normalizePlatformVerticalKey(t.vertical),
      disabledPages: Array.isArray((t as any).entitlements?.disabledPages)
        ? (t as any).entitlements.disabledPages.map(String)
        : [],
      readOnlyPages: Array.isArray((t as any).entitlements?.readOnlyPages)
        ? (t as any).entitlements.readOnlyPages.map(String)
        : [],
      expiresAt: Date.now() + TENANT_CONTEXT_CACHE_TTL_MS,
    };
    tenantContextCache.set(tenantId, entry);
    return entry;
  } catch {
    return null;
  }
}

function resolveOptionalCallerContext(req: Request): {
  isFounder: boolean;
  tenantId?: string;
} {
  let isFounder = false;
  let tenantId: string | undefined;

  const hqCookie = req.cookies?.hq_sid;
  if (typeof hqCookie === 'string' && hqCookie.trim()) {
    try {
      const decodedHq = verifyHqToken(hqCookie.trim());
      if (decodedHq?.role === 'PLATFORM_OWNER') {
        isFounder = true;
      }
    } catch {
      // Invalid or expired HQ cookie ignored cleanly
    }
  }

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (bearer) {
    try {
      const payload = verifyAccessToken(bearer);
      if (payload?.role === 'SUPER_ADMIN') {
        isFounder = true;
      }
      if (payload?.tenantId) {
        tenantId = String(payload.tenantId);
      }
    } catch {
      // Expired or invalid access token is handled by route auth middleware
    }
  }

  if (!tenantId && typeof req.headers['x-tenant-id'] === 'string') {
    const hdr = req.headers['x-tenant-id'].trim();
    if (mongoose.Types.ObjectId.isValid(hdr)) tenantId = hdr;
  }

  return { isFounder, tenantId };
}

export function isDowntimeWindowCurrentlyActive(
  config: CachedPlatformRuntimeSnapshot,
  nowMs = Date.now()
): boolean {
  const { mode, startsAt, endsAt } = config.downtime;
  if (!mode || mode === 'operational') return false;
  if (startsAt && nowMs < new Date(startsAt).getTime()) return false;
  if (endsAt && nowMs > new Date(endsAt).getTime()) return false;
  return true;
}

export function resolveEffectiveDowntimeForTarget(
  config: CachedPlatformRuntimeSnapshot,
  params: { vertical?: string | null; tenantId?: string | null; isFounder?: boolean }
): {
  effectiveMode: PlatformDowntimeMode;
  bypassed: boolean;
  title: string;
  message: string;
  etaText: string;
  endsAt: string | null;
} {
  const vertical = params.vertical ? normalizePlatformVerticalKey(params.vertical) : '';
  const verticalCfg = vertical ? config.verticalControls[vertical] : undefined;

  // Check if entire vertical is switched off or marked maintenance
  if (verticalCfg && (!verticalCfg.enabled || verticalCfg.status === 'maintenance')) {
    const bypassed = Boolean(params.isFounder && config.downtime.allowFounderBypass);
    if (!bypassed) {
      return {
        effectiveMode: 'maintenance',
        bypassed: false,
        title: `${vertical.replace('_', ' ').toUpperCase()} Maintenance`,
        message:
          verticalCfg.maintenanceMessage ||
          'This module workspace is currently undergoing scheduled maintenance.',
        etaText: config.downtime.etaText || '',
        endsAt: config.downtime.endsAt ? new Date(config.downtime.endsAt).toISOString() : null,
      };
    }
  }

  const windowActive = isDowntimeWindowCurrentlyActive(config);
  if (!windowActive) {
    return {
      effectiveMode: 'operational',
      bypassed: false,
      title: '',
      message: '',
      etaText: '',
      endsAt: null,
    };
  }

  const { scope, targetVerticals, targetTenantIds, mode, title, message, etaText, endsAt } =
    config.downtime;

  let matchesScope = scope === 'global';
  if (scope === 'verticals') {
    matchesScope = Boolean(vertical && targetVerticals.includes(vertical));
  } else if (scope === 'tenants') {
    matchesScope = Boolean(params.tenantId && targetTenantIds.includes(String(params.tenantId)));
  }

  if (!matchesScope) {
    return {
      effectiveMode: 'operational',
      bypassed: false,
      title: '',
      message: '',
      etaText: '',
      endsAt: null,
    };
  }

  const bypassed = Boolean(params.isFounder && config.downtime.allowFounderBypass);
  return {
    effectiveMode: bypassed ? 'operational' : mode,
    bypassed,
    title,
    message,
    etaText,
    endsAt: endsAt ? new Date(endsAt).toISOString() : null,
  };
}

function resolvePageKeyFromPath(path: string, method: string): string | null {
  if (path.startsWith('/api/salon/public/book')) return 'public_booking';
  if (path.startsWith('/api/salon/public/forms')) return 'public_forms';
  if (path.startsWith('/api/salon/reports')) return 'reports';
  if (path.startsWith('/api/salon/waitlist')) return 'waitlist';
  if (path.startsWith('/api/salon/loyalty') || path.startsWith('/api/salon/packages')) return 'loyalty';
  if (path.startsWith('/api/salon/forms')) return 'forms';
  if (path.startsWith('/api/salon/services')) return 'services';
  if (path.startsWith('/api/salon/expenses')) return 'expenses';
  if (path.startsWith('/api/salon/payroll') || path.startsWith('/api/salon/staff/commissions')) return 'payroll';
  if (path.startsWith('/api/salon/staff')) return 'staff';
  if (path.startsWith('/api/salon/inventory')) return 'inventory';
  if (path.startsWith('/api/salon/invoices') && method.toUpperCase() === 'POST') return 'pos';
  if (path.startsWith('/api/salon/invoices')) return 'invoices';
  if (path.startsWith('/api/salon/appointments')) return 'schedule';
  if (path.startsWith('/api/salon/clients')) return 'clients';
  if (path.startsWith('/api/campaigns') || path.startsWith('/api/broadcast-groups')) return 'broadcast';
  if (path.startsWith('/api/pipo')) return 'pipo_ai';
  if (path.startsWith('/api/wedding/')) {
    if (
      path.includes('/live-control') ||
      path.includes('/ceremonies/override') ||
      path.includes('/chained-send') ||
      path.includes('/walk-in') ||
      path.includes('/live/')
    ) {
      return 'live_control';
    }
    if (path.includes('/ceremonies')) return 'ceremonies';
    if (
      path.includes('/households') ||
      path.includes('/contacts') ||
      path.includes('/guest-requests')
    ) {
      return 'households';
    }
    if (path.includes('/rooms')) return 'rooms';
    if (
      path.includes('/pickups') ||
      path.includes('/travel-batches') ||
      path.startsWith('/api/wedding/crew') ||
      path.includes('/crew')
    ) {
      return 'pickups';
    }
    if (
      path.includes('/retention') ||
      path.includes('/archive') ||
      path.includes('/media') ||
      path.includes('/memories') ||
      path.includes('/table-qr') ||
      path.includes('/blessings') ||
      path.includes('/games') ||
      path.startsWith('/api/wedding/guest')
    ) {
      return 'retention';
    }
    if (
      path.includes('/dashboard') ||
      path.includes('/overview') ||
      path.includes('/widgets-telemetry')
    ) {
      return 'dashboard';
    }
    if (path.startsWith('/api/wedding/planner/weddings')) return 'weddings';
  }
  return null;
}

/**
 * Public lightweight runtime status endpoint (`GET /api/platform/status`).
 * Powers global announcement bars, maintenance screens, and page visibility without exposing tenant PII.
 */
export async function getPublicPlatformStatusHandler(req: Request, res: Response) {
  try {
    const config = await getPlatformRuntimeConfig();
    const { isFounder, tenantId } = resolveOptionalCallerContext(req);
    const tenantCtx = await resolveTenantContext(tenantId);
    const queryVertical =
      typeof req.query?.vertical === 'string' && req.query.vertical.trim()
        ? normalizePlatformVerticalKey(req.query.vertical)
        : tenantCtx?.vertical;

    const effective = resolveEffectiveDowntimeForTarget(config, {
      vertical: queryVertical,
      tenantId,
      isFounder,
    });

    const verticalCfg = queryVertical ? config.verticalControls[queryVertical] : undefined;
    const disabledPages = Array.from(
      new Set([
        ...config.globalDisabledPages,
        ...(verticalCfg?.disabledPages || []),
        ...(tenantCtx?.disabledPages || []),
      ])
    );
    const readOnlyPages = Array.from(
      new Set([
        ...config.globalReadOnlyPages,
        ...(verticalCfg?.readOnlyPages || []),
        ...(tenantCtx?.readOnlyPages || []),
      ])
    );

    return res.status(200).json({
      mode: effective.effectiveMode,
      rawMode: config.downtime.mode,
      bypassed: effective.bypassed,
      downtime: {
        active: effective.effectiveMode !== 'operational',
        mode: effective.effectiveMode,
        scope: config.downtime.scope,
        title: effective.title || config.downtime.title,
        message: effective.message || config.downtime.message,
        etaText: effective.etaText || config.downtime.etaText,
        endsAt: effective.endsAt,
      },
      announcement: config.announcement,
      verticalControls: config.verticalControls,
      disabledPages: effective.bypassed ? [] : disabledPages,
      readOnlyPages: effective.bypassed ? [] : readOnlyPages,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return res.status(200).json({
      mode: 'operational',
      downtime: { active: false, mode: 'operational' },
      announcement: { enabled: false },
      disabledPages: [],
      readOnlyPages: [],
    });
  }
}

/**
 * Runtime enforcement middleware for downtime/read-only windows and page/vertical kill-switches.
 */
export async function enforcePlatformRuntimeStatus(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const path = req.originalUrl || req.url || '';
  if (!path.startsWith('/api/')) return next();
  if (EXEMPT_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    return next();
  }

  try {
    const config = await getPlatformRuntimeConfig();
    const { isFounder, tenantId } = resolveOptionalCallerContext(req);
    const tenantCtx = await resolveTenantContext(tenantId);
    const vertical =
      tenantCtx?.vertical ||
      (path.startsWith('/api/salon')
        ? 'salon'
        : path.startsWith('/api/dental')
          ? 'dental'
          : path.startsWith('/api/wedding')
            ? 'wedding'
            : path.startsWith('/api/real-estate')
              ? 'broker_os'
              : undefined);

    const effective = resolveEffectiveDowntimeForTarget(config, {
      vertical,
      tenantId,
      isFounder,
    });

    if (effective.bypassed) {
      res.setHeader('x-tharo-maintenance-bypass', 'true');
      return next();
    }

    if (effective.effectiveMode === 'maintenance') {
      res.setHeader('Retry-After', '300');
      return res.status(503).json({
        error: effective.message || 'Service temporarily unavailable due to scheduled maintenance.',
        code: 'MAINTENANCE_MODE',
        title: effective.title || 'Scheduled Maintenance',
        etaText: effective.etaText || undefined,
        endsAt: effective.endsAt || undefined,
      });
    }

    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (effective.effectiveMode === 'read_only' && isMutation) {
      res.setHeader('Retry-After', '180');
      return res.status(503).json({
        error:
          effective.message ||
          'Platform is temporarily in read-only mode during upgrades. Writes are paused briefly.',
        code: 'MAINTENANCE_READ_ONLY',
        title: effective.title || 'Read-Only Maintenance Window',
        etaText: effective.etaText || undefined,
        endsAt: effective.endsAt || undefined,
      });
    }

    const pageKey = resolvePageKeyFromPath(path, req.method);
    if (pageKey) {
      const verticalCfg = vertical ? config.verticalControls[vertical] : undefined;
      const disabledSet = new Set([
        ...config.globalDisabledPages,
        ...(verticalCfg?.disabledPages || []),
        ...(tenantCtx?.disabledPages || []),
      ]);
      if (disabledSet.has(pageKey)) {
        return res.status(503).json({
          error: `The "${pageKey}" module is temporarily paused by platform operations.`,
          code: 'FEATURE_DISABLED',
          pageKey,
        });
      }

      const readOnlySet = new Set([
        ...config.globalReadOnlyPages,
        ...(verticalCfg?.readOnlyPages || []),
        ...(tenantCtx?.readOnlyPages || []),
      ]);
      if (isMutation && readOnlySet.has(pageKey)) {
        return res.status(503).json({
          error: `The "${pageKey}" module is temporarily in read-only mode.`,
          code: 'FEATURE_READ_ONLY',
          pageKey,
        });
      }
    }

    return next();
  } catch {
    return next();
  }
}
