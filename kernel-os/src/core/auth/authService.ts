import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const ACCESS_TOKEN_SECRET = process.env.JWT_ACCESS_SECRET || 'CHANGE_ME_ACCESS_SECRET_32CHARS';
const REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_SECRET || 'CHANGE_ME_REFRESH_SECRET_32CHARS';
const ACCESS_TOKEN_EXPIRES = '15m';
const REFRESH_TOKEN_EXPIRES = '7d';
const BCRYPT_ROUNDS = 12;

export interface IJwtPayload {
  userId: string;
  tenantId: string | null;
  role: string;
  email: string;
  assignedQueues?: string[];
  sid?: string;
}

// ── Password Hashing ────────────────────────────────────────────────────────
export async function hashPassword(plaintext: string): Promise<string> {
  return bcrypt.hash(plaintext, BCRYPT_ROUNDS);
}

export async function verifyPassword(plaintext: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plaintext, hash);
}

// ── JWT Token Generation ────────────────────────────────────────────────────
export function signAccessToken(payload: IJwtPayload): string {
  return jwt.sign(payload, ACCESS_TOKEN_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRES });
}

export function signRefreshToken(payload: IJwtPayload): string {
  return jwt.sign(payload, REFRESH_TOKEN_SECRET, { expiresIn: REFRESH_TOKEN_EXPIRES });
}

export function verifyAccessToken(token: string): IJwtPayload {
  return jwt.verify(token, ACCESS_TOKEN_SECRET) as IJwtPayload;
}

export function verifyRefreshToken(token: string): IJwtPayload {
  return jwt.verify(token, REFRESH_TOKEN_SECRET) as IJwtPayload;
}

// ── Refresh Token Rotation (Hash stored in DB, raw token in httpOnly cookie) ──
export function hashRefreshToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}
