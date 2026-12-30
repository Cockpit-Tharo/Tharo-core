import { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { hashWeddingSecret } from '../utils/cryptoUtils';
import getGuestSessionModel from '../models/GuestSession';
import getWeddingUserModel from '../models/WeddingUser';
import getWeddingAgencyModel from '../models/Agency';
import Tenant from '../../core/tenant/Tenant';
import {
  isWorkspaceBillingActive,
  getSubscriptionLapseReason,
} from '../../core/billing/subscriptionGuard';
import { resolveWeddingUserFromCoreToken } from '../services/coreBridgeService';

export function getWeddingJwtSecret(): string {
  const configured =
    process.env.WEDDING_JWT_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    process.env.JWT_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('WEDDING_JWT_SECRET must be configured in production.');
  }
  return 'tharo_wedding_os_dev_jwt_secret_change_me';
}

export const PLANNER_COOKIE_NAME = 'wed_planner_sid';
export const HOST_COOKIE_NAME = 'wed_host_sid';

export function getWeddingSessionCookieName(weddingId: string): string {
  return `wed_sid_${String(weddingId)}`;
}

export interface WeddingUserJwtPayload {
  userId: string;
  agencyId: string;
  role: 'planner' | 'host';
  agencyRole?: 'super_admin' | 'admin';
  hostSide?: 'bride' | 'groom' | 'both';
  allowedWeddingIds: string[];
  weddingPermissions?: Array<{
    weddingId: string;
    access: 'view' | 'edit';
    weddingRole?:
      | 'lead_planner'
      | 'co_planner'
      | 'hospitality_desk'
      | 'transport_head'
      | 'view_only'
      | 'coordinator';
    modules?: {
      idVault?: boolean;
      roomVisibility?: boolean;
      liveBroadcasts?: boolean;
      csvExport?: boolean;
      canDelete?: boolean;
    };
  }>;
  name: string;
  isPreviewSession?: boolean;
}

export function normalizeWeddingUserPayload(user: {
  _id: any;
  agencyId: any;
  role: 'planner' | 'host';
  agencyRole?: string;
  hostSide?: string;
  allowedWeddingIds?: any[];
  weddingPermissions?: Array<{
    weddingId: any;
    access?: string;
    weddingRole?: string;
    modules?: {
      idVault?: boolean;
      roomVisibility?: boolean;
      liveBroadcasts?: boolean;
      csvExport?: boolean;
      canDelete?: boolean;
    };
  }>;
  name: string;
}): WeddingUserJwtPayload {
  const validRoles = new Set([
    'lead_planner',
    'co_planner',
    'hospitality_desk',
    'transport_head',
    'view_only',
    'coordinator',
  ]);
  const perms = Array.isArray(user.weddingPermissions)
    ? user.weddingPermissions
        .filter((p) => Boolean(p?.weddingId))
        .map((p) => {
          const normalizedRole = (
            p.weddingRole && validRoles.has(p.weddingRole) ? p.weddingRole : 'co_planner'
          ) as NonNullable<WeddingUserJwtPayload['weddingPermissions']>[number]['weddingRole'];
          return {
            weddingId: String(p.weddingId),
            access: (
              normalizedRole === 'view_only' ? 'view' : p.access === 'edit' ? 'edit' : 'view'
            ) as 'view' | 'edit',
            weddingRole: normalizedRole,
            ...(p.modules
              ? {
                  modules: {
                    idVault: Boolean(p.modules.idVault),
                    roomVisibility: p.modules.roomVisibility !== false,
                    liveBroadcasts: p.modules.liveBroadcasts !== false,
                    csvExport: Boolean(p.modules.csvExport),
                    canDelete: Boolean(p.modules.canDelete),
                  },
                }
              : {}),
          };
        })
    : [];
  const allowedIds = Array.from(
    new Set([
      ...(user.allowedWeddingIds || []).map(String),
      ...perms.map((p) => p.weddingId),
    ])
  );
  return {
    userId: String(user._id),
    agencyId: String(user.agencyId),
    role: user.role,
    ...(user.role === 'planner'
      ? {
          agencyRole:
            user.agencyRole === 'admin' ||
            (!user.agencyRole && (allowedIds.length > 0 || perms.length > 0))
              ? 'admin'
              : 'super_admin',
        }
      : {}),
    ...(user.role === 'host'
      ? {
          hostSide: (
            user.hostSide === 'bride' || user.hostSide === 'groom' ? user.hostSide : 'both'
          ) as 'bride' | 'groom' | 'both',
        }
      : {}),
    allowedWeddingIds: allowedIds,
    ...(user.role === 'planner' ? { weddingPermissions: perms } : {}),
    name: user.name,
  };
}

export interface ScopedWeddingSessionContext {
  sessionId: string;
  weddingId: string;
  agencyId: string;
  role: 'PLANNER' | 'HOST' | 'CREW' | 'GUEST' | 'MOMENTS_VIEWER';
  householdId?: string;
  memberId?: string;
  verifiedIdentifier?: string;
  userId?: string;
  crewPassId?: string;
  allowedRoutes: string[];
  deviceSessionId: string;
}

export type GuestSessionContext = ScopedWeddingSessionContext;

declare global {
  namespace Express {
    interface Request {
      weddingUser?: WeddingUserJwtPayload;
      weddingGuestSession?: ScopedWeddingSessionContext | null;
    }
  }
}

export function signWeddingUserJwt(payload: WeddingUserJwtPayload): string {
  return jwt.sign(payload, getWeddingJwtSecret(), { expiresIn: '14d' });
}

export function verifyWeddingUserJwt(token: string): WeddingUserJwtPayload {
  const decoded = jwt.verify(token, getWeddingJwtSecret()) as WeddingUserJwtPayload & {
    purpose?: string;
  };
  if (decoded?.purpose === 'planner_preview') {
    throw new Error('Preview token cannot be used as an interactive session.');
  }
  return decoded;
}

function getWeddingPreviewJwtSecret(): string {
  return crypto
    .createHmac('sha256', getWeddingJwtSecret())
    .update('planner_preview_v2')
    .digest('hex');
}

export interface WeddingPreviewJwtPayload {
  purpose: 'planner_preview';
  userId: string;
  agencyId: string;
  weddingId: string;
}

export function signWeddingPreviewToken(
  payload: Omit<WeddingPreviewJwtPayload, 'purpose'>
): string {
  return jwt.sign(
    { ...payload, purpose: 'planner_preview' },
    getWeddingPreviewJwtSecret(),
    { expiresIn: '15m' }
  );
}

export function verifyWeddingPreviewToken(token: string): WeddingPreviewJwtPayload | null {
  try {
    const decoded = jwt.verify(token, getWeddingPreviewJwtSecret()) as Partial<WeddingPreviewJwtPayload>;
    if (
      decoded?.purpose !== 'planner_preview' ||
      !decoded.userId ||
      !decoded.agencyId ||
      !decoded.weddingId
    ) {
      return null;
    }
    return decoded as WeddingPreviewJwtPayload;
  } catch {
    return null;
  }
}

function resolveCookieDomainForRequest(req?: Request): string | undefined {
  const isProd = process.env.NODE_ENV === 'production';
  const configuredDomain = (
    process.env.WEDDING_COOKIE_DOMAIN ||
    process.env.COOKIE_DOMAIN ||
    ''
  ).trim().toLowerCase();

  const rawHost = req
    ? String(req.headers['x-forwarded-host'] || req.headers.host || '')
        .split(',')[0]
        .trim()
        .toLowerCase()
        .replace(/:\d+$/, '')
    : '';

  // Local development & loopback always use host-only cookies (seamless on localhost & weds.localhost)
  if (
    rawHost === 'localhost' ||
    rawHost === '127.0.0.1' ||
    rawHost.endsWith('.localhost')
  ) {
    return undefined;
  }

  // If a parent domain is configured (e.g. `.tharo.tech`), only apply it when the request host
  // actually belongs to that parent domain — custom client domains stay host-only!
  if (configuredDomain && !configuredDomain.includes('localhost')) {
    const bareConfigured = configuredDomain.replace(/^\./, '');
    if (!rawHost || rawHost === bareConfigured || rawHost.endsWith(`.${bareConfigured}`)) {
      return configuredDomain;
    }
    return undefined;
  }

  // Production default: share cookies across `*.tharo.tech` subdomains, stay host-only on custom domains
  if (isProd && rawHost && (rawHost === 'tharo.tech' || rawHost.endsWith('.tharo.tech'))) {
    return '.tharo.tech';
  }

  return undefined;
}

export function buildFirstPartyCookieOptions(expiresAt: Date, req?: Request) {
  const isProd = process.env.NODE_ENV === 'production';
  const domain = resolveCookieDomainForRequest(req);
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    expires: expiresAt,
    path: '/',
    ...(domain ? { domain } : {}),
  };
}

export function buildClearCookieOptions(req?: Request) {
  const isProd = process.env.NODE_ENV === 'production';
  const domain = resolveCookieDomainForRequest(req);
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/',
    ...(domain ? { domain } : {}),
  };
}

function extractTokenFromCookieOrBearer(req: Request, cookieName: string): string | null {
  const cookieVal = req.cookies?.[cookieName];
  if (cookieVal && typeof cookieVal === 'string') return cookieVal;

  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return null;
}

/**
 * Hard-locked localhost development bypass for Event Planner Studio routes ONLY.
 * - Unconditionally returns `false` in production (`NODE_ENV === 'production'`),
 *   regardless of any environment variable.
 * - In local development (`NODE_ENV !== 'production'`), defaults to `true` so
 *   developers can run without `.env` edits, unless explicitly disabled via
 *   `WEDDING_DEV_AUTH_BYPASS=false` or `WEDDING_REQUIRE_PLANNER_AUTH=true`.
 */
export function isLocalPlannerDevBypassEnabled(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  if (
    process.env.WEDDING_DEV_AUTH_BYPASS === 'false' ||
    process.env.WEDDING_REQUIRE_PLANNER_AUTH === 'true'
  ) {
    return false;
  }
  return true;
}

let devBypassInflight: Promise<WeddingUserJwtPayload | null> | null = null;

export async function resolveLocalDevPlannerBypassUser(): Promise<WeddingUserJwtPayload | null> {
  if (!isLocalPlannerDevBypassEnabled()) return null;

  const WeddingUser = getWeddingUserModel();
  const existing = await WeddingUser.findOne({
    role: 'planner',
    phoneE164: '+919820111222',
    isActive: { $ne: false },
  })
    .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
    .lean();
  if (existing) {
    return normalizeWeddingUserPayload(existing);
  }

  // Single-flight bootstrap on cold start so parallel initial requests never duplicate agencies
  if (!devBypassInflight) {
    devBypassInflight = (async () => {
      try {
        const { devBootstrapPlannerSession } = await import('../services/authService');
        const result = await devBootstrapPlannerSession();
        return result.user;
      } finally {
        devBypassInflight = null;
      }
    })();
  }
  return devBypassInflight;
}

/**
 * Requires an authenticated Wedding Planner (`wed_planner_sid` or Bearer).
 * In local dev (when bypass is active), ignores Salon/Core cookies completely,
 * injects the real Dev Studio `super_admin` `req.weddingUser`, and mints a real
 * `wed_planner_sid` HttpOnly cookie so SSE streams and downloads also carry it.
 */
export const requireWeddingPlanner = async (req: Request, res: Response, next: NextFunction) => {
  const token = extractTokenFromCookieOrBearer(req, PLANNER_COOKIE_NAME);
  if (token) {
    try {
      const decoded = verifyWeddingUserJwt(token) as WeddingUserJwtPayload & { tenantId?: string };
      if (decoded.role === 'host' && decoded.agencyId) {
        return res.status(403).json({ error: 'Planner role required.' });
      }
      if (decoded.role === 'planner' && decoded.agencyId) {
        const WeddingUser = getWeddingUserModel();
        const user = await WeddingUser.findById(decoded.userId)
          .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
          .lean();
        if (!user || !user.isActive) {
          if (!isLocalPlannerDevBypassEnabled()) {
            return res.status(401).json({ error: 'Planner account is inactive or missing.' });
          }
        } else {
          req.weddingUser = normalizeWeddingUserPayload(user);
          return next();
        }
      }
    } catch {
      // Ignore invalid or Salon/Core tokens; fall through to Core SSO (prod) or local dev bypass
    }
  }

  if (isLocalPlannerDevBypassEnabled()) {
    try {
      const bypassUser = await resolveLocalDevPlannerBypassUser();
      if (bypassUser) {
        req.weddingUser = bypassUser;
        if (!res.headersSent) {
          const minted = signWeddingUserJwt(bypassUser);
          const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
          res.cookie(PLANNER_COOKIE_NAME, minted, buildFirstPartyCookieOptions(expiresAt, req));
        }
        return next();
      }
    } catch (err) {
      console.warn('[Wedding Dev Auth Bypass Error]', (err as any)?.message || err);
    }
  }

  const ssoUser = await resolveWeddingUserFromCoreToken(req, { allowHost: false }).catch(() => null);
  if (ssoUser && ssoUser.role === 'planner') {
    req.weddingUser = ssoUser;
    return next();
  }

  return res.status(401).json({
    error: token ? 'Invalid or expired planner session.' : 'Planner authentication required.',
  });
};

/**
 * Non-blocking Planner Demo Preview resolver:
 * Allows a logged-in planner (`wed_planner_sid` or Bearer matching demo wedding's `agencyId`)
 * to preview Demo Wedding portals while keeping public requests 404.
 */
export async function resolvePlannerSessionFromRequest(
  req: Request,
  expectedWeddingId?: string,
  opts?: { allowPreviewToken?: boolean; allowLocalDevBypass?: boolean }
): Promise<WeddingUserJwtPayload | null> {
  const token = extractTokenFromCookieOrBearer(req, PLANNER_COOKIE_NAME);
  if (token) {
    try {
      const decoded = verifyWeddingUserJwt(token);
      if (decoded.role === 'planner') {
        const WeddingUser = getWeddingUserModel();
        const user = await WeddingUser.findById(decoded.userId)
          .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
          .lean();
        if (user && user.isActive) {
          return normalizeWeddingUserPayload(user);
        }
      }
    } catch {
      // fall through
    }
  }

  if (opts?.allowPreviewToken !== false) {
    const rawPreview = String(
      req.headers['x-wedding-preview-token'] ||
        (typeof req.query?.preview === 'string' ? req.query.preview : '') ||
        ''
    ).trim();
    if (rawPreview) {
      const decodedPreview = verifyWeddingPreviewToken(rawPreview);
      if (
        decodedPreview &&
        (!expectedWeddingId || decodedPreview.weddingId === String(expectedWeddingId))
      ) {
        const WeddingUser = getWeddingUserModel();
        const user = await WeddingUser.findOne({
          _id: decodedPreview.userId,
          agencyId: decodedPreview.agencyId,
          role: 'planner',
          isActive: { $ne: false },
        })
          .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
          .lean();
        if (user) {
          return { ...normalizeWeddingUserPayload(user), isPreviewSession: true };
        }
      }
    }
  }

  const corePlanner = await resolveWeddingUserFromCoreToken(req, { allowHost: false }).catch(() => null);
  if (corePlanner) return corePlanner;

  if (opts?.allowLocalDevBypass && isLocalPlannerDevBypassEnabled()) {
    return resolveLocalDevPlannerBypassUser().catch(() => null);
  }

  return null;
}

/**
 * Requires an authenticated Host (`wed_host_sid` or `wed_sid_<weddingId>` with role HOST)
 * OR an authenticated Planner viewing a wedding in their agency.
 * Strictly checks `allowedWeddingIds` for Host users.
 */
export const requireWeddingHostOrPlanner = async (req: Request, res: Response, next: NextFunction) => {
  const isReadOnlyMethod =
    req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS';
  const hostToken = extractTokenFromCookieOrBearer(req, HOST_COOKIE_NAME);
  const plannerToken = extractTokenFromCookieOrBearer(req, PLANNER_COOKIE_NAME);
  const token = hostToken || plannerToken;

  if (token) {
    try {
      const decoded = verifyWeddingUserJwt(token);
      const WeddingUser = getWeddingUserModel();
      const user = await WeddingUser.findById(decoded.userId)
        .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
        .lean();
      if (user && user.isActive) {
        req.weddingUser = normalizeWeddingUserPayload(user);
        return next();
      }
    } catch {
      // fall through to wed_sid_<weddingId> check
    }
  }

  // Fallback: support namespaced `wed_sid_<weddingId>` when authenticated as HOST/PLANNER via Unified Slug OTP
  const paramWeddingId = req.params?.weddingId ? String(req.params.weddingId) : '';
  if (paramWeddingId) {
    const scopedSession = await resolveGuestSessionFromRequest(req, paramWeddingId);
    if (scopedSession && (scopedSession.role === 'HOST' || scopedSession.role === 'PLANNER')) {
      if (scopedSession.userId && mongoose.Types.ObjectId.isValid(scopedSession.userId)) {
        const WeddingUser = getWeddingUserModel();
        const liveUser = await WeddingUser.findById(scopedSession.userId)
          .select('_id agencyId role agencyRole hostSide allowedWeddingIds weddingPermissions name isActive')
          .lean();
        if (!liveUser || !liveUser.isActive) {
          return res.status(401).json({ error: 'Account is inactive or access was revoked.' });
        }
        req.weddingUser = normalizeWeddingUserPayload(liveUser);
        return next();
      }
      if (scopedSession.role === 'HOST') {
        req.weddingUser = {
          userId: scopedSession.sessionId,
          agencyId: scopedSession.agencyId,
          role: 'host',
          hostSide: 'both',
          allowedWeddingIds: [paramWeddingId],
          name: 'Host',
        };
        return next();
      }
    }
  }

  const ssoUser = await resolveWeddingUserFromCoreToken(req, { allowHost: true }).catch(() => null);
  if (ssoUser) {
    req.weddingUser = ssoUser;
    return next();
  }

  if (!isReadOnlyMethod) {
    const rawPreview = String(
      req.headers['x-wedding-preview-token'] ||
        (typeof req.query?.preview === 'string' ? req.query.preview : '') ||
        ''
    ).trim();
    if (rawPreview) {
      return res.status(403).json({
        code: 'PREVIEW_READ_ONLY',
        error: 'Preview links are strictly read-only.',
      });
    }
  }

  const previewPlanner = await resolvePlannerSessionFromRequest(
    req,
    paramWeddingId || undefined,
    { allowPreviewToken: isReadOnlyMethod }
  ).catch(() => null);
  if (previewPlanner) {
    req.weddingUser = previewPlanner;
    return next();
  }

  return res.status(401).json({ error: 'Host or Planner authentication required.' });
};

/**
 * Resolves effective per-wedding permission ('edit' | 'view' | 'none') for a Planner or Host user.
 */
export function getUserWeddingAccessLevel(
  user: WeddingUserJwtPayload,
  weddingAgencyId: string,
  weddingId: string
): 'edit' | 'view' | 'none' {
  if (user.agencyId !== String(weddingAgencyId)) return 'none';
  const targetId = String(weddingId);
  if (user.role === 'planner') {
    const hasScopedList =
      (Array.isArray(user.weddingPermissions) && user.weddingPermissions.length > 0) ||
      (Array.isArray(user.allowedWeddingIds) && user.allowedWeddingIds.length > 0);
    const agencyRole =
      user.agencyRole === 'super_admin' || (!user.agencyRole && !hasScopedList)
        ? 'super_admin'
        : 'admin';
    if (agencyRole === 'super_admin') {
      return user.isPreviewSession ? 'view' : 'edit';
    }
    const perms = user.weddingPermissions || [];
    const match = perms.find((p) => String(p.weddingId) === targetId);
    if (match) {
      if (match.access === 'edit') return user.isPreviewSession ? 'view' : 'edit';
      return 'view';
    }
    if (perms.length === 0 && Array.isArray(user.allowedWeddingIds) && user.allowedWeddingIds.includes(targetId)) {
      return user.isPreviewSession ? 'view' : 'edit';
    }
    return 'none';
  }
  if (!user.allowedWeddingIds.includes(targetId)) return 'none';
  return user.isPreviewSession ? 'view' : 'edit';
}

/**
 * Checks whether the current `req.weddingUser` is permitted to access `weddingId` & `agencyId`.
 */
export function canUserAccessWedding(
  user: WeddingUserJwtPayload,
  weddingAgencyId: string,
  weddingId: string
): boolean {
  return getUserWeddingAccessLevel(user, weddingAgencyId, weddingId) !== 'none';
}

/**
 * Checks whether the current `req.weddingUser` holds write (`edit`) access on `weddingId`.
 */
export function canUserEditWedding(
  user: WeddingUserJwtPayload,
  weddingAgencyId: string,
  weddingId: string
): boolean {
  return getUserWeddingAccessLevel(user, weddingAgencyId, weddingId) === 'edit';
}

export const requireWeddingSuperAdmin = (req: Request, res: Response, next: NextFunction) => {
  const user = req.weddingUser;
  if (!user || user.role !== 'planner' || user.agencyRole !== 'super_admin') {
    return res.status(403).json({
      code: 'SUPER_ADMIN_REQUIRED',
      error: 'Only the Agency Super Admin can perform this action.',
    });
  }
  return next();
};

/**
 * Enforces Core SaaS subscription billing health on mutating Wedding Planner/Agency routes
 * when the Wedding Agency is linked to a Core `Tenant`.
 * Public Guest/Crew portals and read-only GETs are never blocked.
 */
export const requireActiveWeddingBilling = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next();
  }
  const path = req.path || '';
  if (
    path.startsWith('/dev/') ||
    path === '/agency/plan' ||
    path.startsWith('/billing/') ||
    path.startsWith('/demo')
  ) {
    return next();
  }

  const agencyId = req.weddingUser?.agencyId;
  if (!agencyId || mongoose.connection.readyState !== 1) {
    return next();
  }

  try {
    const Agency = getWeddingAgencyModel();
    const agency = await Agency.findById(agencyId).select('coreTenantId isActive').lean();
    if (!agency) return next();
    if (agency.isActive === false) {
      return res.status(403).json({
        code: 'AGENCY_INACTIVE',
        error: 'This agency workspace is currently inactive.',
      });
    }
    if (!agency.coreTenantId) return next();

    const tenant = await Tenant.findById(agency.coreTenantId)
      .select('active subscriptionStatus billingStatus')
      .lean();
    if (!tenant) return next();

    if (!isWorkspaceBillingActive(tenant)) {
      return res.status(402).json({
        code: 'SUBSCRIPTION_LAPSED',
        error:
          getSubscriptionLapseReason(tenant) ||
          'Your agency subscription is inactive. Please update billing to continue making changes.',
      });
    }
  } catch {
    // Non-fatal fallback if Core tenant collection is unavailable
  }

  return next();
};

export function assertUserCanEditWedding(
  res: Response,
  user: WeddingUserJwtPayload,
  weddingAgencyId: string,
  weddingId: string
): boolean {
  if (canUserEditWedding(user, weddingAgencyId, weddingId)) return true;
  const level = getUserWeddingAccessLevel(user, weddingAgencyId, weddingId);
  if (level === 'view') {
    res.status(403).json({
      code: 'WEDDING_EDIT_ACCESS_REQUIRED',
      error: 'You currently have view-only access to this wedding. Request edit access from your Super Admin.',
    });
  } else {
    res.status(403).json({
      code: 'WEDDING_ACCESS_DENIED',
      error: 'You do not have access to modify this wedding.',
    });
  }
  return false;
}

/**
 * Resolves namespaced per-wedding `wed_sid_<weddingId>` HttpOnly session cookie.
 */
export async function resolveGuestSessionFromRequest(
  req: Request,
  expectedWeddingId: string,
  expectedHouseholdId?: string
): Promise<ScopedWeddingSessionContext | null> {
  const cookieName = getWeddingSessionCookieName(expectedWeddingId);
  const rawToken = req.cookies?.[cookieName];
  if (!rawToken || typeof rawToken !== 'string') return null;

  const tokenHash = hashWeddingSecret(rawToken, 'guest_session_v1');
  const GuestSession = getGuestSessionModel();
  const session = await GuestSession.findOne({
    tokenHash,
    weddingId: expectedWeddingId,
    ...(expectedHouseholdId ? { householdId: expectedHouseholdId } : {}),
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).lean();

  if (!session) return null;

  await GuestSession.updateOne({ _id: session._id }, { $set: { lastSeenAt: new Date() } }).catch(() => {});

  return {
    sessionId: String(session._id),
    weddingId: String(session.weddingId),
    agencyId: String(session.agencyId),
    role: (session.role as ScopedWeddingSessionContext['role']) || 'GUEST',
    householdId: session.householdId ? String(session.householdId) : undefined,
    memberId: session.memberId ? String(session.memberId) : undefined,
    verifiedIdentifier: session.verifiedIdentifier,
    userId: session.userId ? String(session.userId) : undefined,
    crewPassId: session.crewPassId ? String(session.crewPassId) : undefined,
    allowedRoutes: session.allowedRoutes || [],
    deviceSessionId: session.deviceSessionId,
  };
}
