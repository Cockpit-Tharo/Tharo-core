import { Request, Response, NextFunction } from 'express';
import { verifyHmacSha256 } from '../utils/cryptoUtils';

const DEFAULT_INTERNAL_HMAC_SECRET = 'tharo_wedding_internal_hmac_dev_secret';

function getInternalHmacSecret(): string | null {
  const configured = (process.env.WEDDING_INTERNAL_HMAC_SECRET || '').trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') return null;
  return DEFAULT_INTERNAL_HMAC_SECRET;
}

/**
 * Verifies X-Tharo-Signature HMAC-SHA256 + mandatory Idempotency-Key on internal
 * server-to-server website billing/entitlements webhooks.
 */
export const requireInternalHmacSignature = (req: Request, res: Response, next: NextFunction) => {
  const secret = getInternalHmacSecret();
  if (!secret) {
    return res.status(503).json({ error: 'WEDDING_INTERNAL_HMAC_SECRET is not configured.' });
  }

  const sig = String(req.headers['x-tharo-signature'] || '').trim();
  const idempotencyKey = String(req.headers['idempotency-key'] || '').trim();

  if (!idempotencyKey) {
    return res.status(400).json({ error: 'Missing mandatory Idempotency-Key header.' });
  }
  if (!sig) {
    return res.status(401).json({ error: 'Missing X-Tharo-Signature header.' });
  }

  const rawBody: Buffer | string = (req as any).rawBody || JSON.stringify(req.body || {});
  const valid = verifyHmacSha256(rawBody, sig, secret);
  if (!valid) {
    return res.status(401).json({ error: 'Invalid X-Tharo-Signature HMAC.' });
  }

  return next();
};
