import crypto from 'node:crypto';
import type { Request } from 'express';
import mongoose from 'mongoose';
import { HqWebAuthnChallenge, type IHqWebAuthnChallenge } from './HqPasskey';

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SUPPORTED_COSE_ALGS = new Set<number>([-7, -257]); // ES256 (P-256) and RS256

export function toBase64Url(input: Buffer | Uint8Array): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

export function fromBase64Url(input: string): Buffer {
  const clean = String(input || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  if (!clean) return Buffer.alloc(0);
  const padLen = (4 - (clean.length % 4)) % 4;
  return Buffer.from(clean + '='.repeat(padLen), 'base64');
}

function sha256(data: Buffer | string): Buffer {
  return crypto.createHash('sha256').update(data).digest();
}

function hashChallengeToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function extractHostname(rawUrlOrHost: string): string {
  const trimmed = String(rawUrlOrHost || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = trimmed.includes('://') ? new URL(trimmed) : new URL(`https://${trimmed}`);
    return parsed.hostname.toLowerCase();
  } catch {
    return trimmed.split(':')[0].toLowerCase();
  }
}

export function resolveHqWebAuthnRpId(req: Request): string {
  const configured = String(process.env.HQ_RP_ID || '').trim().toLowerCase();
  if (configured) return configured;

  const originHost = extractHostname(String(req.headers.origin || ''));
  if (originHost) return originHost;

  const hostHeader = extractHostname(String(req.headers['x-forwarded-host'] || req.headers.host || ''));
  if (hostHeader && hostHeader !== 'api.tharo.tech') return hostHeader;

  return process.env.NODE_ENV === 'production' ? 'hq.tharo.tech' : 'localhost';
}

export function getAllowedHqWebAuthnOrigins(req: Request, rpId: string): Set<string> {
  const allowed = new Set<string>();
  const normalizedRpId = rpId.toLowerCase();

  allowed.add(`https://${normalizedRpId}`);
  if (
    normalizedRpId === 'localhost' ||
    normalizedRpId === '127.0.0.1' ||
    normalizedRpId.endsWith('.localhost')
  ) {
    allowed.add(`http://${normalizedRpId}`);
    allowed.add(`http://${normalizedRpId}:3000`);
    allowed.add(`http://${normalizedRpId}:5000`);
  }

  const configuredOrigins = String(process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const origin of configuredOrigins) {
    try {
      const parsed = new URL(origin);
      const host = parsed.hostname.toLowerCase();
      if (host === normalizedRpId || host.endsWith(`.${normalizedRpId}`)) {
        allowed.add(parsed.origin);
      }
    } catch {
      // ignore malformed origin entry
    }
  }

  const requestOrigin = String(req.headers.origin || '').trim();
  if (requestOrigin) {
    try {
      const parsed = new URL(requestOrigin);
      const host = parsed.hostname.toLowerCase();
      const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
      const matchesRp = host === normalizedRpId || host.endsWith(`.${normalizedRpId}`);
      if (matchesRp && (parsed.protocol === 'https:' || (process.env.NODE_ENV !== 'production' && isLocal))) {
        allowed.add(parsed.origin);
      }
    } catch {
      // ignore malformed origin header
    }
  }

  return allowed;
}

function isOriginAllowed(origin: string, allowedOrigins: Set<string>, rpId: string): boolean {
  if (!origin) return false;
  if (allowedOrigins.has(origin)) return true;

  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
    if (process.env.NODE_ENV !== 'production' && isLocal && (host === rpId || host.endsWith(`.${rpId}`))) {
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    }
  } catch {
    return false;
  }

  return false;
}

export async function createWebAuthnChallenge(params: {
  type: 'register' | 'authenticate';
  ownerUserId: mongoose.Types.ObjectId | string;
  ownerEmail: string;
  rpId: string;
}): Promise<{ challenge: string; challengeToken: string; expiresAt: Date }> {
  const challenge = toBase64Url(crypto.randomBytes(32));
  const challengeToken = toBase64Url(crypto.randomBytes(32));
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);

  await HqWebAuthnChallenge.create({
    tokenHash: hashChallengeToken(challengeToken),
    challenge,
    type: params.type,
    ownerUserId: new mongoose.Types.ObjectId(String(params.ownerUserId)),
    ownerEmail: params.ownerEmail.toLowerCase().trim(),
    rpId: params.rpId.toLowerCase().trim(),
    expiresAt,
  });

  return { challenge, challengeToken, expiresAt };
}

export async function consumeWebAuthnChallenge(
  challengeToken: string,
  expectedType: 'register' | 'authenticate'
): Promise<IHqWebAuthnChallenge | null> {
  const trimmed = String(challengeToken || '').trim();
  if (!trimmed) return null;

  return HqWebAuthnChallenge.findOneAndDelete({
    tokenHash: hashChallengeToken(trimmed),
    type: expectedType,
    expiresAt: { $gt: new Date() },
  });
}

// ---------------------------------------------------------------------------
// Minimal RFC 8949 CBOR decoder tailored for WebAuthn attestationObject / COSE
// ---------------------------------------------------------------------------
interface CborDecodeState {
  buf: Buffer;
  offset: number;
}

function readCborLength(state: CborDecodeState, additionalInfo: number): number {
  if (additionalInfo < 24) return additionalInfo;
  if (additionalInfo === 24) {
    if (state.offset + 1 > state.buf.length) throw new Error('CBOR truncated uint8');
    const val = state.buf.readUInt8(state.offset);
    state.offset += 1;
    return val;
  }
  if (additionalInfo === 25) {
    if (state.offset + 2 > state.buf.length) throw new Error('CBOR truncated uint16');
    const val = state.buf.readUInt16BE(state.offset);
    state.offset += 2;
    return val;
  }
  if (additionalInfo === 26) {
    if (state.offset + 4 > state.buf.length) throw new Error('CBOR truncated uint32');
    const val = state.buf.readUInt32BE(state.offset);
    state.offset += 4;
    return val;
  }
  if (additionalInfo === 27) {
    if (state.offset + 8 > state.buf.length) throw new Error('CBOR truncated uint64');
    const val = Number(state.buf.readBigUInt64BE(state.offset));
    state.offset += 8;
    return val;
  }
  throw new Error(`Unsupported CBOR additional info: ${additionalInfo}`);
}

function decodeCborValue(state: CborDecodeState, depth = 0): any {
  if (depth > 16) throw new Error('CBOR nesting too deep');
  if (state.offset >= state.buf.length) throw new Error('Unexpected end of CBOR buffer');

  const initialByte = state.buf[state.offset++];
  const majorType = initialByte >> 5;
  const additionalInfo = initialByte & 0x1f;

  switch (majorType) {
    case 0: // Unsigned integer
      return readCborLength(state, additionalInfo);
    case 1: // Negative integer
      return -1 - readCborLength(state, additionalInfo);
    case 2: { // Byte string
      const len = readCborLength(state, additionalInfo);
      if (state.offset + len > state.buf.length) throw new Error('CBOR truncated byte string');
      const out = state.buf.subarray(state.offset, state.offset + len);
      state.offset += len;
      return Buffer.from(out);
    }
    case 3: { // UTF-8 text string
      const len = readCborLength(state, additionalInfo);
      if (state.offset + len > state.buf.length) throw new Error('CBOR truncated text string');
      const out = state.buf.subarray(state.offset, state.offset + len).toString('utf8');
      state.offset += len;
      return out;
    }
    case 4: { // Array
      const len = readCborLength(state, additionalInfo);
      const arr: any[] = [];
      for (let i = 0; i < len; i += 1) {
        arr.push(decodeCborValue(state, depth + 1));
      }
      return arr;
    }
    case 5: { // Map
      const len = readCborLength(state, additionalInfo);
      const map = new Map<any, any>();
      for (let i = 0; i < len; i += 1) {
        const key = decodeCborValue(state, depth + 1);
        const value = decodeCborValue(state, depth + 1);
        map.set(key, value);
      }
      return map;
    }
    case 6: { // Tag
      readCborLength(state, additionalInfo);
      return decodeCborValue(state, depth + 1);
    }
    case 7: { // Simple values / floats
      if (additionalInfo === 20) return false;
      if (additionalInfo === 21) return true;
      if (additionalInfo === 22) return null;
      if (additionalInfo === 23) return undefined;
      if (additionalInfo === 24) {
        state.offset += 1;
        return null;
      }
      if (additionalInfo === 25) {
        state.offset += 2;
        return 0;
      }
      if (additionalInfo === 26) {
        state.offset += 4;
        return 0;
      }
      if (additionalInfo === 27) {
        state.offset += 8;
        return 0;
      }
      throw new Error(`Unsupported CBOR simple value: ${additionalInfo}`);
    }
    default:
      throw new Error(`Unsupported CBOR major type: ${majorType}`);
  }
}

export function decodeCbor(buf: Buffer): any {
  const state: CborDecodeState = { buf, offset: 0 };
  return decodeCborValue(state, 0);
}

function formatAaguid(buf: Buffer): string {
  if (buf.length !== 16) return '';
  const hex = buf.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function coseMapToSpki(coseMap: Map<any, any>): { publicKeySpkiBase64: string; algorithm: number } {
  const kty = Number(coseMap.get(1));
  const alg = Number(coseMap.get(3));

  if (!SUPPORTED_COSE_ALGS.has(alg)) {
    throw new Error(`Unsupported passkey algorithm (${alg}). Only ES256 and RS256 are supported.`);
  }

  if (kty === 2 && alg === -7) {
    // EC2 P-256
    const crv = Number(coseMap.get(-1));
    const x = coseMap.get(-2);
    const y = coseMap.get(-3);
    if (crv !== 1 || !Buffer.isBuffer(x) || !Buffer.isBuffer(y)) {
      throw new Error('Invalid EC2 P-256 COSE public key payload.');
    }
    const keyObject = crypto.createPublicKey({
      key: {
        kty: 'EC',
        crv: 'P-256',
        x: toBase64Url(x),
        y: toBase64Url(y),
      },
      format: 'jwk',
    });
    const spkiDer = keyObject.export({ type: 'spki', format: 'der' }) as Buffer;
    return { publicKeySpkiBase64: spkiDer.toString('base64'), algorithm: -7 };
  }

  if (kty === 3 && alg === -257) {
    // RSA RS256
    const n = coseMap.get(-1);
    const e = coseMap.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e)) {
      throw new Error('Invalid RSA COSE public key payload.');
    }
    const keyObject = crypto.createPublicKey({
      key: {
        kty: 'RSA',
        n: toBase64Url(n),
        e: toBase64Url(e),
      },
      format: 'jwk',
    });
    const spkiDer = keyObject.export({ type: 'spki', format: 'der' }) as Buffer;
    return { publicKeySpkiBase64: spkiDer.toString('base64'), algorithm: -257 };
  }

  throw new Error('Unsupported COSE key type or algorithm pairing.');
}

interface ParsedAuthData {
  rpIdHash: Buffer;
  flags: number;
  userPresent: boolean;
  userVerified: boolean;
  attestedCredentialDataIncluded: boolean;
  signCount: number;
  aaguid?: string;
  credentialId?: string;
  publicKeySpkiBase64?: string;
  algorithm?: number;
}

function parseAuthenticatorData(authData: Buffer, expectAttestedCredentialData: boolean): ParsedAuthData {
  if (authData.length < 37) {
    throw new Error('Authenticator data is too short.');
  }

  const rpIdHash = authData.subarray(0, 32);
  const flags = authData[32];
  const userPresent = (flags & 0x01) !== 0;
  const userVerified = (flags & 0x04) !== 0;
  const attestedCredentialDataIncluded = (flags & 0x40) !== 0;
  const signCount = authData.readUInt32BE(33);

  const parsed: ParsedAuthData = {
    rpIdHash,
    flags,
    userPresent,
    userVerified,
    attestedCredentialDataIncluded,
    signCount,
  };

  if (expectAttestedCredentialData) {
    if (!attestedCredentialDataIncluded || authData.length < 55) {
      throw new Error('Attested credential data missing in passkey registration.');
    }
    const aaguidBuf = authData.subarray(37, 53);
    const credIdLen = authData.readUInt16BE(53);
    const credIdEnd = 55 + credIdLen;
    if (credIdLen <= 0 || credIdEnd >= authData.length) {
      throw new Error('Invalid attested credential ID length.');
    }

    const credIdBuf = authData.subarray(55, credIdEnd);
    const coseBuf = authData.subarray(credIdEnd);
    const coseMap = decodeCbor(coseBuf);
    if (!(coseMap instanceof Map)) {
      throw new Error('Invalid COSE public key format in authenticator data.');
    }

    const { publicKeySpkiBase64, algorithm } = coseMapToSpki(coseMap);
    parsed.aaguid = formatAaguid(aaguidBuf);
    parsed.credentialId = toBase64Url(credIdBuf);
    parsed.publicKeySpkiBase64 = publicKeySpkiBase64;
    parsed.algorithm = algorithm;
  }

  return parsed;
}

function parseClientDataJson(clientDataBase64Url: string): {
  rawBuffer: Buffer;
  type: string;
  challenge: string;
  origin: string;
  crossOrigin?: boolean;
} {
  const rawBuffer = fromBase64Url(clientDataBase64Url);
  if (rawBuffer.length === 0) {
    throw new Error('Missing clientDataJSON.');
  }
  let parsed: any;
  try {
    parsed = JSON.parse(rawBuffer.toString('utf8'));
  } catch {
    throw new Error('Malformed clientDataJSON.');
  }
  return {
    rawBuffer,
    type: String(parsed?.type || ''),
    challenge: String(parsed?.challenge || ''),
    origin: String(parsed?.origin || ''),
    crossOrigin: Boolean(parsed?.crossOrigin),
  };
}

export interface PasskeyRegistrationInput {
  credentialId: string;
  rawId?: string;
  clientDataJSON: string;
  attestationObject?: string;
  publicKeySpkiBase64Url?: string;
  publicKeyAlgorithm?: number;
  authenticatorData?: string;
  transports?: string[];
}

export function verifyPasskeyRegistration(params: {
  input: PasskeyRegistrationInput;
  expectedChallenge: string;
  expectedRpId: string;
  allowedOrigins: Set<string>;
}): {
  credentialId: string;
  publicKeySpkiBase64: string;
  algorithm: number;
  counter: number;
  aaguid: string;
  transports: string[];
} {
  const clientData = parseClientDataJson(params.input.clientDataJSON);
  if (clientData.type !== 'webauthn.create') {
    throw new Error('Invalid WebAuthn ceremony type for passkey registration.');
  }
  if (clientData.challenge !== params.expectedChallenge) {
    throw new Error('Passkey registration challenge mismatch.');
  }
  if (clientData.crossOrigin) {
    throw new Error('Cross-origin passkey registration is not allowed.');
  }
  if (!isOriginAllowed(clientData.origin, params.allowedOrigins, params.expectedRpId)) {
    throw new Error(`Passkey registration origin not allowed (${clientData.origin}).`);
  }

  let authDataBuf: Buffer | null = null;
  if (params.input.attestationObject) {
    const attObj = decodeCbor(fromBase64Url(params.input.attestationObject));
    if (!(attObj instanceof Map) || !Buffer.isBuffer(attObj.get('authData'))) {
      throw new Error('Invalid WebAuthn attestationObject.');
    }
    authDataBuf = attObj.get('authData') as Buffer;
  } else if (params.input.authenticatorData) {
    authDataBuf = fromBase64Url(params.input.authenticatorData);
  }

  if (!authDataBuf || authDataBuf.length < 37) {
    throw new Error('Missing authenticator data in registration response.');
  }

  const hasAttestedData = (authDataBuf[32] & 0x40) !== 0;
  const parsedAuth = parseAuthenticatorData(authDataBuf, hasAttestedData);

  const expectedRpIdHash = sha256(params.expectedRpId);
  if (!crypto.timingSafeEqual(parsedAuth.rpIdHash, expectedRpIdHash)) {
    throw new Error('Passkey relying party ID hash mismatch.');
  }
  if (!parsedAuth.userPresent) {
    throw new Error('User presence check failed.');
  }
  if (!parsedAuth.userVerified) {
    throw new Error('Biometric or device verification (UV) is required for HQ passkeys.');
  }

  let publicKeySpkiBase64 = parsedAuth.publicKeySpkiBase64 || '';
  let algorithm = parsedAuth.algorithm || 0;

  if (!publicKeySpkiBase64 && params.input.publicKeySpkiBase64Url) {
    const spkiBuf = fromBase64Url(params.input.publicKeySpkiBase64Url);
    const alg = Number(params.input.publicKeyAlgorithm || -7);
    if (!SUPPORTED_COSE_ALGS.has(alg)) {
      throw new Error('Unsupported passkey public key algorithm.');
    }
    // Validate SPKI parses cleanly in Node crypto
    crypto.createPublicKey({ key: spkiBuf, format: 'der', type: 'spki' });
    publicKeySpkiBase64 = spkiBuf.toString('base64');
    algorithm = alg;
  }

  if (!publicKeySpkiBase64 || !SUPPORTED_COSE_ALGS.has(algorithm)) {
    throw new Error('Unable to extract supported public key from passkey registration.');
  }

  const claimedCredId = String(params.input.credentialId || params.input.rawId || '').trim();
  const resolvedCredId = parsedAuth.credentialId || claimedCredId;
  if (!resolvedCredId) {
    throw new Error('Missing passkey credential ID.');
  }
  if (parsedAuth.credentialId && claimedCredId && parsedAuth.credentialId !== claimedCredId) {
    throw new Error('Passkey credential ID mismatch.');
  }

  const cleanTransports = Array.isArray(params.input.transports)
    ? params.input.transports
        .map((t) => String(t || '').trim().toLowerCase())
        .filter((t) => ['internal', 'hybrid', 'usb', 'nfc', 'ble'].includes(t))
    : [];

  return {
    credentialId: resolvedCredId,
    publicKeySpkiBase64,
    algorithm,
    counter: parsedAuth.signCount,
    aaguid: parsedAuth.aaguid || '',
    transports: cleanTransports,
  };
}

export interface PasskeyAssertionInput {
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
}

export function verifyPasskeyAssertion(params: {
  input: PasskeyAssertionInput;
  expectedChallenge: string;
  expectedRpId: string;
  allowedOrigins: Set<string>;
  publicKeySpkiBase64: string;
  storedCounter: number;
}): { newCounter: number } {
  const clientData = parseClientDataJson(params.input.clientDataJSON);
  if (clientData.type !== 'webauthn.get') {
    throw new Error('Invalid WebAuthn ceremony type for passkey sign-in.');
  }
  if (clientData.challenge !== params.expectedChallenge) {
    throw new Error('Passkey sign-in challenge mismatch.');
  }
  if (clientData.crossOrigin) {
    throw new Error('Cross-origin passkey sign-in is not allowed.');
  }
  if (!isOriginAllowed(clientData.origin, params.allowedOrigins, params.expectedRpId)) {
    throw new Error(`Passkey sign-in origin not allowed (${clientData.origin}).`);
  }

  const authDataBuf = fromBase64Url(params.input.authenticatorData);
  const parsedAuth = parseAuthenticatorData(authDataBuf, false);

  const expectedRpIdHash = sha256(params.expectedRpId);
  if (!crypto.timingSafeEqual(parsedAuth.rpIdHash, expectedRpIdHash)) {
    throw new Error('Passkey relying party ID mismatch.');
  }
  if (!parsedAuth.userPresent) {
    throw new Error('User presence check failed.');
  }
  if (!parsedAuth.userVerified) {
    throw new Error('Biometric or device verification (UV) is required for HQ passkeys.');
  }

  if (
    (params.storedCounter > 0 || parsedAuth.signCount > 0) &&
    parsedAuth.signCount <= params.storedCounter
  ) {
    throw new Error('Passkey signature counter did not advance. Possible cloned authenticator.');
  }

  const signatureBuf = fromBase64Url(params.input.signature);
  if (signatureBuf.length === 0) {
    throw new Error('Missing passkey assertion signature.');
  }

  const clientDataHash = sha256(clientData.rawBuffer);
  const signedData = Buffer.concat([authDataBuf, clientDataHash]);
  const publicKey = crypto.createPublicKey({
    key: Buffer.from(params.publicKeySpkiBase64, 'base64'),
    format: 'der',
    type: 'spki',
  });

  const valid = crypto.verify('sha256', signedData, publicKey, signatureBuf);
  if (!valid) {
    throw new Error('Passkey cryptographic signature verification failed.');
  }

  return { newCounter: parsedAuth.signCount };
}
