import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';
import { extractTenantCandidates } from '../auth/enforceTenantScope';

const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips prototype-pollution keys and MongoDB `$` operator keys
 * from untrusted request payloads.
 */
export function sanitizeInput<T>(value: T, depth = 0): T {
  if (depth > 8 || value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => sanitizeInput(item, depth + 1)) as unknown as T;
  }
  if (value instanceof Date) return value;
  if (typeof value === 'object') {
    const clean: Record<string, any> = {};
    for (const [key, val] of Object.entries(value as Record<string, any>)) {
      if (BLOCKED_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeInput(val, depth + 1);
    }
    return clean as T;
  }
  if (typeof value === 'string') {
    return value.slice(0, 5000) as unknown as T;
  }
  return value;
}

/**
 * Picks only explicit allowlisted fields from a sanitized request body.
 */
export function pickFields<T extends Record<string, any>>(
  source: any,
  allowedKeys: readonly (keyof T)[]
): Partial<T> {
  const safe = sanitizeInput(source || {});
  const result: Partial<T> = {};
  if (!safe || typeof safe !== 'object' || Array.isArray(safe)) return result;
  for (const key of allowedKeys) {
    const val = (safe as Record<string, any>)[key as string];
    if (val !== undefined) {
      result[key] = val;
    }
  }
  return result;
}

/**
 * Escapes regex metacharacters to prevent ReDoS / regex injection.
 */
export function escapeRegex(raw: unknown, maxLen = 80): string {
  const str = typeof raw === 'string' ? raw : String(raw ?? '');
  return str.slice(0, maxLen).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Clamps numeric inputs safely within inclusive [min, max], rejecting NaN/Infinity.
 */
export function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return fallback;
  if (n < min) return min;
  if (n > max) return max;
  return n;
}

/**
 * Strict finite validation helper that returns an error message when violated.
 */
export function requireValidObjectId(id: string | undefined, res: Response, label = 'ID'): boolean {
  if (!id || typeof id !== 'string' || !mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({ success: false, error: `Invalid ${label} format.` });
    return false;
  }
  return true;
}

/**
 * Zero-Trust tenant ID resolution (mirrors dentalRouter).
 * Non-SUPER_ADMIN is strictly bound to req.user.tenantId.
 */
export async function resolveTenantId(req: Request, res: Response): Promise<string | null> {
  if (req.user && req.user.role !== 'SUPER_ADMIN') {
    if (!req.user.tenantId) {
      res.status(403).json({ error: 'Access denied: No tenant assigned.', code: 'TENANT_ACCESS_DENIED' });
      return null;
    }
    return req.user.tenantId;
  }

  const candidates = extractTenantCandidates(req);
  if (candidates.length > 0) return candidates[0];
  if (req.user?.tenantId) return req.user.tenantId;

  const defaultTenant = await Tenant.findOne({ slug: 'tharo-demo' });
  if (defaultTenant) {
    return defaultTenant._id.toString();
  }
  res.status(404).json({ error: 'Tenant not found.', code: 'TENANT_NOT_FOUND' });
  return null;
}

export async function resolvePublicDemoTenantId(): Promise<string> {
  const defaultTenant = await Tenant.findOne({ slug: 'tharo-demo' });
  return defaultTenant ? defaultTenant._id.toString() : 'tharo-demo';
}
