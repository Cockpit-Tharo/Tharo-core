import crypto from 'node:crypto';

const ENCRYPTED_PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

function deriveEncryptionKey(): Buffer {
  const dedicated =
    (process.env.CONNECTOR_ENCRYPTION_KEY || '').trim() ||
    (process.env.PORTAL_CREDENTIALS_KEY || '').trim() ||
    (process.env.PORTAL_ENCRYPTION_KEY || '').trim();
  if (dedicated) {
    if (
      process.env.NODE_ENV === 'production' &&
      (dedicated === 'tharo-dev-secret-key' || dedicated.length < 16)
    ) {
      throw new Error(
        'CONNECTOR_ENCRYPTION_KEY (or PORTAL_CREDENTIALS_KEY) must be a strong secret (>=16 chars) in production.'
      );
    }
    return crypto.createHash('sha256').update(dedicated, 'utf8').digest();
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'CONNECTOR_ENCRYPTION_KEY (or PORTAL_CREDENTIALS_KEY) must be configured in production.'
    );
  }

  const seed = (process.env.JWT_SECRET || '').trim() || 'tharo-dev-secret-key';
  return crypto.createHash('sha256').update(seed, 'utf8').digest();
}

/**
 * Checks whether a stored credential string is already wrapped in our AES-256-GCM envelope.
 */
export function isEncryptedSecret(value?: string | null): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed.startsWith(ENCRYPTED_PREFIX)) return false;
  const parts = trimmed.split(':');
  return parts.length === 5 && parts[2].length > 0 && parts[3].length > 0 && parts[4].length > 0;
}

/**
 * Encrypts a plaintext connector secret with AES-256-GCM in `enc:v1:<ivHex>:<tagHex>:<cipherHex>` format.
 * Returns empty string for blank inputs, and is idempotent if already encrypted.
 */
export function encryptSecret(plaintext: string): string {
  const value = String(plaintext || '').trim();
  if (!value) return '';
  if (isEncryptedSecret(value)) return value;

  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts an `enc:v1:...` secret value.
 * Returns `''` for empty inputs or tampered/corrupted ciphertexts.
 * Passes through legacy plaintext values unchanged for 100% backward compatibility.
 */
export function decryptSecret(value?: string | null): string {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith(ENCRYPTED_PREFIX)) return trimmed;

  const parts = trimmed.split(':');
  if (parts.length !== 5) return '';

  try {
    const iv = Buffer.from(parts[2], 'hex');
    const authTag = Buffer.from(parts[3], 'hex');
    const ciphertext = Buffer.from(parts[4], 'hex');

    if (iv.length !== IV_BYTES || authTag.length !== AUTH_TAG_BYTES) {
      return '';
    }

    const decipher = crypto.createDecipheriv('aes-256-gcm', deriveEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

/**
 * Resolves a stored WhatsApp channel access token, transparently decrypting `enc:v1:` envelopes
 * while preserving legacy/demo tokens.
 */
export function resolveChannelAccessToken(channel?: { accessToken?: string | null } | null): string {
  return decryptSecret(channel?.accessToken);
}
