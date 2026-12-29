import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import HqSession from './HqSession';
import { isIpAllowedByCidrs } from '../auth/authMiddleware';

export const HQ_COOKIE_NAME = 'tharo_hq_token';
export const HQ_JWT_ISSUER = 'tharo-hq-auth';
export const HQ_JWT_AUDIENCE = 'tharo-hq';

const DEV_HQ_JWT_SECRET = 'tharo_dev_only_isolated_hq_jwt_secret_never_for_prod';

export interface IHqJwtPayload {
  sid: string;
  userId: string;
  email: string;
  name: string;
  role: 'PLATFORM_OWNER';
  totpVerified: true;
  iat?: number;
  exp?: number;
}

declare global {
  namespace Express {
    interface Request {
      hqOwner?: IHqJwtPayload;
    }
  }
}

export function getHqJwtSecret(): string {
  const configured = (process.env.HQ_JWT_SECRET || '').trim();
  const tenantAccessSecret = (process.env.JWT_ACCESS_SECRET || '').trim();
  const tenantRefreshSecret = (process.env.JWT_REFRESH_SECRET || '').trim();

  if (configured) {
    if (
      (tenantAccessSecret && configured === tenantAccessSecret) ||
      (tenantRefreshSecret && configured === tenantRefreshSecret)
    ) {
      throw new Error('HQ_JWT_SECRET must be strictly distinct from client JWT_ACCESS_SECRET and JWT_REFRESH_SECRET.');
    }
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('HQ_JWT_SECRET must be configured in production for Owner Control Plane.');
  }

  return DEV_HQ_JWT_SECRET;
}

export function getHqSessionHours(): number {
  const parsed = Number(process.env.HQ_SESSION_HOURS);
  if (!Number.isFinite(parsed) || parsed <= 0) return 12;
  return Math.min(24, Math.max(1, Math.round(parsed)));
}

export function getHqSessionTtlMs(): number {
  return getHqSessionHours() * 60 * 60 * 1000;
}

export function signHqToken(payload: Omit<IHqJwtPayload, 'iat' | 'exp'>): string {
  return jwt.sign(payload, getHqJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: Math.floor(getHqSessionTtlMs() / 1000),
    issuer: HQ_JWT_ISSUER,
    audience: HQ_JWT_AUDIENCE,
  });
}

export function verifyHqToken(token: string): IHqJwtPayload {
  const decoded = jwt.verify(token, getHqJwtSecret(), {
    algorithms: ['HS256'],
    issuer: HQ_JWT_ISSUER,
    audience: HQ_JWT_AUDIENCE,
  }) as IHqJwtPayload;

  if (decoded.role !== 'PLATFORM_OWNER' || decoded.totpVerified !== true || !decoded.sid) {
    throw new Error('Invalid HQ owner token claims.');
  }
  return decoded;
}

export function getHqAllowedCidrs(): string[] {
  return String(process.env.HQ_ALLOWED_CIDRS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isHqRequestIpAllowed(req: Request): boolean {
  const cidrs = getHqAllowedCidrs();
  if (cidrs.length === 0) return true;
  const rawIp = req.ip || req.socket?.remoteAddress || '';
  return isIpAllowedByCidrs(rawIp, cidrs);
}

/**
 * Sets a strictly host-only HttpOnly cookie for hq.tharo.tech / api.tharo.tech.
 * Deliberately omits `domain` so client tenant apps on app.tharo.tech / weds.tharo.tech
 * can NEVER receive or send Owner HQ cookies.
 */
export function setHqAuthCookie(res: Response, token: string): void {
  res.cookie(HQ_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/hq',
    maxAge: getHqSessionTtlMs(),
  });
}

export function clearHqAuthCookie(res: Response): void {
  res.clearCookie(HQ_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/hq',
  });
}

export const requireHqIpAllowlist = (req: Request, res: Response, next: NextFunction) => {
  if (!isHqRequestIpAllowed(req)) {
    return res.status(403).json({
      error: 'Owner Control Plane access denied from this IP address.',
      code: 'HQ_IP_NOT_ALLOWED',
    });
  }
  return next();
};

/**
 * Isolated Owner Control Plane authentication middleware.
 * - Enforces optional HQ_ALLOWED_CIDRS IP allowlist.
 * - Accepts host-only `tharo_hq_token` cookie OR `Authorization: Bearer <hq_jwt>`.
 * - Rejects any client-tenant JWT (distinct secret, issuer, audience, and role === PLATFORM_OWNER).
 * - Verifies live non-revoked HqSession in MongoDB (fail-closed 503 on DB error).
 */
export const requireHqAuth = async (req: Request, res: Response, next: NextFunction) => {
  if (!isHqRequestIpAllowed(req)) {
    return res.status(403).json({
      error: 'Owner Control Plane access denied from this IP address.',
      code: 'HQ_IP_NOT_ALLOWED',
    });
  }

  const cookieToken =
    typeof (req as any).cookies?.[HQ_COOKIE_NAME] === 'string'
      ? (req as any).cookies[HQ_COOKIE_NAME].trim()
      : '';
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const token = cookieToken || bearerToken;

  if (!token) {
    return res.status(401).json({
      error: 'Owner Control Plane authentication required.',
      code: 'HQ_AUTH_REQUIRED',
    });
  }

  let payload: IHqJwtPayload;
  try {
    payload = verifyHqToken(token);
  } catch (err: any) {
    return res.status(401).json({
      error: err?.name === 'TokenExpiredError' ? 'HQ session expired. Sign in again.' : 'Invalid HQ credentials.',
      code: 'HQ_INVALID_TOKEN',
    });
  }

  try {
    const sess = await HqSession.findOne({ sid: payload.sid })
      .select('revokedAt expiresAt')
      .lean();
    if (!sess || sess.revokedAt || new Date(sess.expiresAt).getTime() <= Date.now()) {
      return res.status(401).json({
        error: 'HQ session has been revoked or expired.',
        code: 'HQ_SESSION_REVOKED',
      });
    }

    req.hqOwner = payload;
    return next();
  } catch (err: any) {
    console.error('[HQ Auth] Session verification failed (fail-closed):', err?.message || err);
    return res.status(503).json({
      error: 'HQ authentication verification temporarily unavailable.',
      code: 'HQ_AUTH_UNAVAILABLE',
    });
  }
};
