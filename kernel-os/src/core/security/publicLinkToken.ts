import crypto from 'node:crypto';
import type { Request, Response } from 'express';

const DEFAULT_PUBLIC_LINK_TTL_SEC = 90 * 24 * 60 * 60; // 90 days

function getPublicLinkSecret(): string {
  const configured =
    (process.env.PUBLIC_LINK_SECRET || '').trim() ||
    (process.env.JWT_ACCESS_SECRET || '').trim() ||
    (process.env.JWT_SECRET || '').trim();
  if (configured) return configured;

  if (process.env.NODE_ENV === 'production') {
    throw new Error('PUBLIC_LINK_SECRET (or JWT_ACCESS_SECRET) must be configured in production.');
  }
  return 'tharo-dev-public-link-secret-key';
}

export interface SignPublicLinkOptions {
  scope: string;
  resourceId: string;
  tenantId?: string;
  expiresInSec?: number;
}

export function signPublicLinkToken(opts: SignPublicLinkOptions): string {
  const secret = getPublicLinkSecret();
  const scope = String(opts.scope || '').trim();
  const resourceId = String(opts.resourceId || '').trim();
  const tenantId = opts.tenantId ? String(opts.tenantId).trim() : '';
  const ttl = opts.expiresInSec ?? DEFAULT_PUBLIC_LINK_TTL_SEC;
  const exp = ttl > 0 ? Math.floor(Date.now() / 1000) + ttl : 0;

  const payload = `${scope}:${resourceId}:${tenantId}:${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
  return `${exp}.${sig}`;
}

export function verifyPublicLinkToken(
  token: string,
  expected: { scope: string; resourceId: string; tenantId?: string }
): boolean {
  const trimmed = String(token || '').trim();
  if (!trimmed) return false;
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx <= 0) return false;

  const expStr = trimmed.slice(0, dotIdx);
  const providedSig = trimmed.slice(dotIdx + 1);
  if (!/^\d+$/.test(expStr) || !/^[0-9a-fA-F]{64}$/.test(providedSig)) {
    return false;
  }

  const exp = Number(expStr);
  const now = Math.floor(Date.now() / 1000);
  if (exp !== 0 && exp < now) {
    return false;
  }

  let secret = '';
  try {
    secret = getPublicLinkSecret();
  } catch {
    return false;
  }

  const scope = String(expected.scope || '').trim();
  const resourceId = String(expected.resourceId || '').trim();
  const tenantId = expected.tenantId ? String(expected.tenantId).trim() : '';

  const candidates = tenantId
    ? [`${scope}:${resourceId}:${tenantId}:${exp}`, `${scope}:${resourceId}::${exp}`]
    : [`${scope}:${resourceId}::${exp}`];

  const providedBuf = Buffer.from(providedSig.toLowerCase(), 'utf8');
  for (const payload of candidates) {
    const expectedSig = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      return true;
    }
  }
  return false;
}

export function appendPublicLinkToken(url: string, opts: SignPublicLinkOptions): string {
  try {
    const token = signPublicLinkToken(opts);
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}token=${encodeURIComponent(token)}`;
  } catch {
    return url;
  }
}

export function extractPublicLinkToken(req: Request): string {
  const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';
  const headerToken = typeof req.headers?.['x-public-token'] === 'string' ? req.headers['x-public-token'].trim() : '';
  const bodyToken = typeof (req.body as any)?.token === 'string' ? String((req.body as any).token).trim() : '';
  return queryToken || headerToken || bodyToken || '';
}

/**
 * Enforces signed public link access:
 * - Always rejects tampered/invalid tokens (403) in ALL environments.
 * - Requires a valid token in production (401 if omitted).
 * - Allows un-tokenized requests in non-production only for local dev / automated unit tests.
 */
export function enforcePublicLinkAccess(
  req: Request,
  res: Response,
  expected: { scope: string; resourceId: string; tenantId?: string }
): boolean {
  const token = extractPublicLinkToken(req);
  if (token) {
    if (!verifyPublicLinkToken(token, expected)) {
      res.status(403).json({ success: false, error: 'Invalid or expired public link token.' });
      return false;
    }
    return true;
  }

  if (process.env.NODE_ENV === 'production') {
    res.status(401).json({ success: false, error: 'Signed public link token is required.' });
    return false;
  }

  return true;
}
