import crypto from 'node:crypto';

/**
 * Generates a cryptographically strong random token safe for URLs.
 */
export function generateUrlToken(byteLength = 12): string {
  return crypto.randomBytes(byteLength).toString('base64url');
}

/**
 * Produces a 6-digit numeric OTP string.
 */
export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * Hashes sensitive tokens / OTPs / PINs using SHA-256 with domain separation.
 */
export function hashWeddingSecret(value: string, salt = 'tharo_wedding_os_v1'): string {
  return crypto.createHmac('sha256', salt).update(value).digest('hex');
}

/**
 * Timing-safe verification of a SHA-256 hex digest.
 */
export function verifyWeddingSecret(value: string, expectedHex: string, salt = 'tharo_wedding_os_v1'): boolean {
  const actualHex = hashWeddingSecret(value, salt);
  const a = Buffer.from(actualHex, 'hex');
  const b = Buffer.from(expectedHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Computes and verifies HMAC-SHA256 signatures for internal billing/webhook endpoints.
 */
export function signHmacSha256(payload: string | Buffer, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyHmacSha256(
  payload: string | Buffer,
  providedSignature: string,
  secret: string
): boolean {
  const cleanProvided = providedSignature.replace(/^sha256=/i, '').trim();
  if (!/^[0-9a-fA-F]+$/.test(cleanProvided)) return false;
  const expected = signHmacSha256(payload, secret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(cleanProvided, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Deterministically computes a snapshot hash (used for Host pre-broadcast E-Sign proof lock).
 */
export function computeCanonicalHash(obj: unknown): string {
  const canonical = JSON.stringify(obj, (_key, val) => {
    if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
      return Object.keys(val)
        .sort()
        .reduce<Record<string, unknown>>((acc, k) => {
          acc[k] = (val as Record<string, unknown>)[k];
          return acc;
        }, {});
    }
    return val;
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}
