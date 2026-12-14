import { Request, Response, NextFunction } from 'express';
import { cacheGet, cacheSet, cacheDel } from '../resilience/redisClient';
import { maskPhoneNumber } from '../logging/sanitizer';
import SupportAccessRequest from './SupportAccessRequest';

// Local fallback registry for active JIT sessions when Redis is offline on Stage 0 Free Tier
const localJitSessions = new Map<string, { tenantId: string; mode: string; expiresAtMs: number }>();

const PERMANENT_SECRET_KEY_PATTERNS = [
  /password/i,
  /secret/i,
  /accesstoken/i,
  /access_token/i,
  /refreshtoken/i,
  /refresh_token/i,
  /apikey/i,
  /api_key/i,
  /privatekey/i,
  /private_key/i,
  /authtoken/i,
  /auth_token/i,
  /webhookverifytoken/i,
  /webhook_verify_token/i,
  /keysecret/i,
  /secretkey/i,
  /authorization/i,
];

const MASKED_CLINICAL_OR_KYC_KEY_PATTERNS = [
  /clinicalnote/i,
  /toothchart/i,
  /prescription/i,
  /diagnosis/i,
  /medicalhistory/i,
  /allergy/i,
  /allergies/i,
  /aadhaar/i,
  /aadhar/i,
  /^pan$/i,
  /pannumber/i,
  /kycdoc/i,
  /bankaccount/i,
  /ifsc/i,
  /salarybase/i,
  /netpayable/i,
  /grossearnings/i,
  /totaldeductions/i,
  /tdsamount/i,
  /epfemployee/i,
  /esicemployee/i,
  /overtimepay/i,
  /^bonus$/i,
  /advancededuction/i,
  /lopdeduction/i,
  /salarystructure/i,
  /^upiid$/i,
];

const EMAIL_KEY_PATTERN = /email/i;
const PHONE_KEY_PATTERN = /(phone|mobile|whatsapp|contactNumber|caller)/i;

export function isSecretFieldName(fieldName: string): boolean {
  const clean = String(fieldName || '').trim();
  if (!clean) return true;
  return PERMANENT_SECRET_KEY_PATTERNS.some((p) => p.test(clean));
}

export function maskEmailAddress(email?: string | null): string {
  if (!email || typeof email !== 'string') return '';
  const trimmed = email.trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx);
  return `${local[0]}***${domain}`;
}

export function maskPhoneForSupport(phone?: string | null): string {
  if (!phone || typeof phone !== 'string') return '';
  const clean = phone.trim().replace(/[\s\-]/g, '');
  if (clean.length < 6) return '***';
  if (clean.startsWith('+91') && clean.length >= 12) {
    return `+91 ******${clean.slice(-4)}`;
  }
  return `******${clean.slice(-4)}`;
}

/**
 * Recursively masks PII (phones, emails, clinical notes, KYC/PAN/Aadhaar) and
 * PERMANENTLY strips all API/payment/auth secrets from any JSON response during
 * an active JIT Support Impersonation session.
 */
export function sanitizeSupportImpersonationPayload(data: any, depth = 0, seen = new WeakSet()): any {
  if (depth > 8) return '[TRUNCATED]';
  if (data === null || data === undefined) return data;

  if (typeof data === 'string') {
    if (/^(\+91[\-\s]?)?[6-9]\d{9}$/.test(data.replace(/[\s\-]/g, ''))) {
      return maskPhoneForSupport(data);
    }
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.trim())) {
      return maskEmailAddress(data);
    }
    return data;
  }

  if (typeof data !== 'object') return data;
  if (data instanceof Date) return data;
  if (Buffer.isBuffer(data)) return '[BINARY_MASKED]';
  if (seen.has(data)) return '[CIRCULAR]';
  seen.add(data);

  if (Array.isArray(data)) {
    return data.map((item) => sanitizeSupportImpersonationPayload(item, depth + 1, seen));
  }

  // Handle Mongoose documents cleanly
  const plain = typeof data.toObject === 'function' ? data.toObject() : data;
  const out: Record<string, any> = {};

  for (const [key, val] of Object.entries(plain)) {
    // 1. Permanently strip secrets (never revealable)
    if (PERMANENT_SECRET_KEY_PATTERNS.some((p) => p.test(key))) {
      continue;
    }
    // 2. Mask clinical & KYC/financial sensitive fields
    if (MASKED_CLINICAL_OR_KYC_KEY_PATTERNS.some((p) => p.test(key))) {
      out[key] = '[MASKED_SENSITIVE_FIELD]';
      continue;
    }
    // 3. Mask emails
    if (EMAIL_KEY_PATTERN.test(key) && typeof val === 'string') {
      out[key] = maskEmailAddress(val);
      continue;
    }
    // 4. Mask phones
    if (PHONE_KEY_PATTERN.test(key) && typeof val === 'string') {
      out[key] = maskPhoneForSupport(val) || maskPhoneNumber(val);
      continue;
    }
    out[key] = sanitizeSupportImpersonationPayload(val, depth + 1, seen);
  }

  return out;
}

export async function registerActiveJitSession(params: {
  supportSessionId: string;
  tenantId: string;
  mode: 'READ_ONLY' | 'WRITE_APPROVED';
  ttlSeconds: number;
}): Promise<void> {
  const ttlSec = Math.max(60, Math.min(1800, params.ttlSeconds));
  const payload = {
    tenantId: params.tenantId,
    mode: params.mode,
    expiresAtMs: Date.now() + ttlSec * 1000,
  };
  localJitSessions.set(params.supportSessionId, payload);
  await cacheSet(`jit_session:${params.supportSessionId}`, payload, ttlSec);
}

export async function revokeActiveJitSession(supportSessionId: string): Promise<void> {
  localJitSessions.delete(supportSessionId);
  await cacheDel(`jit_session:${supportSessionId}`);
}

export async function verifyActiveJitSupportSession(
  supportSessionId: string,
  impersonatingTenantId: string
): Promise<boolean> {
  if (!supportSessionId || !impersonatingTenantId) return false;

  // Check Redis first, then local fallback
  const cached = await cacheGet<{ tenantId: string; mode: string; expiresAtMs: number }>(
    `jit_session:${supportSessionId}`
  );
  const local = localJitSessions.get(supportSessionId);
  const sessionMeta = cached || local;
  if (!sessionMeta) {
    // Also verify DB in case process restarted mid-session (still fails closed if revoked/expired)
    const doc = await SupportAccessRequest.findOne({
      supportSessionId,
      targetTenantId: impersonatingTenantId,
      status: 'approved',
      expiresAt: { $gt: new Date() },
      sessionExpiresAt: { $gt: new Date() },
    })
      .select('_id')
      .lean();
    return Boolean(doc);
  }

  if (sessionMeta.tenantId !== impersonatingTenantId || sessionMeta.expiresAtMs <= Date.now()) {
    localJitSessions.delete(supportSessionId);
    return false;
  }

  // Confirm DB request hasn't been revoked by Client Admin
  const activeReq = await SupportAccessRequest.findOne({
    supportSessionId,
    targetTenantId: impersonatingTenantId,
    status: 'approved',
    expiresAt: { $gt: new Date() },
  })
    .select('_id')
    .lean();

  if (!activeReq) {
    await revokeActiveJitSession(supportSessionId);
    return false;
  }

  return true;
}

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const JIT_ALLOWED_CONTROL_PATHS = new Set([
  '/api/admin/support/unmask',
  '/api/admin/support/exit',
]);

/**
 * Applied inside requireAuth whenever req.user carries an active JIT Support Impersonation claim.
 */
export async function enforceJitSupportControls(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = req.user;
  if (!user?.supportSessionId || !user?.impersonatingTenantId) {
    next();
    return;
  }

  const isValid = await verifyActiveJitSupportSession(
    user.supportSessionId,
    user.impersonatingTenantId
  );
  if (!isValid) {
    res.status(401).json({
      error: 'Support impersonation session has expired or been revoked.',
      code: 'JIT_SESSION_REVOKED',
    });
    return;
  }

  const fullPath = `${req.baseUrl || ''}${req.path || ''}`;

  // 1. Block mutations in READ_ONLY mode (except explicit audited unmask & exit)
  if (
    user.supportMode === 'READ_ONLY' &&
    MUTATION_METHODS.has(req.method.toUpperCase()) &&
    !JIT_ALLOWED_CONTROL_PATHS.has(fullPath)
  ) {
    res.status(403).json({
      error: 'Support session is in READ_ONLY mode. Write operations are blocked.',
      code: 'JIT_READ_ONLY_MODE',
    });
    return;
  }

  // 2. Non-blocking route access counter for audit history
  const routeEntry = `${req.method.toUpperCase()} ${fullPath}`.slice(0, 120);
  void SupportAccessRequest.updateOne(
    { supportSessionId: user.supportSessionId },
    {
      $inc: { routesAccessedCount: 1 },
      $push: { recentRoutes: { $each: [routeEntry], $slice: -25 } },
    }
  ).catch(() => {});

  // 3. Wrap res.json to enforce default PII masking + permanent secret stripping
  if (user.maskPii !== false && !JIT_ALLOWED_CONTROL_PATHS.has(fullPath)) {
    const origJson = res.json.bind(res);
    res.json = ((body: any) => {
      const masked = sanitizeSupportImpersonationPayload(body);
      return origJson(masked);
    }) as any;
  }

  next();
}
