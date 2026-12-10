import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const DEFAULT_ACCESS_SECRET = 'CHANGE_ME_ACCESS_SECRET_32CHARS';
const DEFAULT_REFRESH_SECRET = 'CHANGE_ME_REFRESH_SECRET_32CHARS';
const ACCESS_TOKEN_EXPIRES = '15m';
const REFRESH_TOKEN_EXPIRES = '7d';
const BCRYPT_ROUNDS = 12;

function getAccessTokenSecret(): string {
  const configured = (process.env.JWT_ACCESS_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production' && (!configured || configured.startsWith('CHANGE_ME_'))) {
    throw new Error('JWT_ACCESS_SECRET must be configured with a non-default value in production.');
  }
  return configured || DEFAULT_ACCESS_SECRET;
}

function getRefreshTokenSecret(): string {
  const configured = (process.env.JWT_REFRESH_SECRET || '').trim();
  if (process.env.NODE_ENV === 'production' && (!configured || configured.startsWith('CHANGE_ME_'))) {
    throw new Error('JWT_REFRESH_SECRET must be configured with a non-default value in production.');
  }
  return configured || DEFAULT_REFRESH_SECRET;
}

export interface IJwtPayload {
  userId: string;
  tenantId: string | null;
  role: string;
  email: string;
  assignedQueues?: string[];
  sid?: string;
  /** JIT Support Impersonation claims (Phase 5-D) */
  impersonatingTenantId?: string;
  supportMode?: 'READ_ONLY' | 'WRITE_APPROVED';
  supportSessionId?: string;
  maskPii?: boolean;
}

// ── Password Hashing ────────────────────────────────────────────────────────
export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, BCRYPT_ROUNDS);
}

export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}

// ── JWT Token Generation ────────────────────────────────────────────────────
export function signAccessToken(payload: IJwtPayload, expiresIn: string = ACCESS_TOKEN_EXPIRES): string {
  return jwt.sign(payload, getAccessTokenSecret(), { expiresIn: expiresIn as any, algorithm: 'HS256' });
}

export function signRefreshToken(payload: IJwtPayload): string {
  return jwt.sign(payload, getRefreshTokenSecret(), { expiresIn: REFRESH_TOKEN_EXPIRES, algorithm: 'HS256' });
}

export function verifyAccessToken(token: string): IJwtPayload {
  return jwt.verify(token, getAccessTokenSecret(), { algorithms: ['HS256'] }) as IJwtPayload;
}

export function verifyRefreshToken(token: string): IJwtPayload {
  return jwt.verify(token, getRefreshTokenSecret(), { algorithms: ['HS256'] }) as IJwtPayload;
}

// ── Refresh Token Rotation (Hash stored in DB, raw token in httpOnly cookie) ──
export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
