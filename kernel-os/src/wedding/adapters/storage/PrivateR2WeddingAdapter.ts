import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Upload } from '@aws-sdk/lib-storage';
import { IWeddingStorageAdapter } from '../interfaces';

const LOCAL_VAULT_ROOT = path.join(process.cwd(), 'uploads', 'wedding-private-vault');
const WEDDING_MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB cap
const WEDDING_R2_PART_SIZE = 5 * 1024 * 1024; // 5 MB part size
const WEDDING_R2_QUEUE_SIZE = 1; // Serialized parts for 512 MB container stability

/**
 * Strictly validates that a Wedding OS storage key stays inside the `wedding/`
 * namespace (and optional `wedding/{agencyId}/{weddingId}/` tenant scope) with zero traversal.
 */
export function assertValidWeddingStorageKey(
  key: string,
  expectedScope?: { agencyId?: string; weddingId?: string }
): string {
  const trimmed = String(key || '').trim();
  if (!trimmed || trimmed.includes('..') || trimmed.startsWith('/') || trimmed.includes('\\')) {
    const err: any = new Error('Invalid wedding storageKey.');
    err.status = 400;
    throw err;
  }
  if (expectedScope?.agencyId && expectedScope?.weddingId) {
    const expectedPrefix = `wedding/${String(expectedScope.agencyId)}/${String(expectedScope.weddingId)}/`;
    if (!trimmed.startsWith(expectedPrefix)) {
      const err: any = new Error('Forbidden: storageKey does not match this wedding scope.');
      err.status = 403;
      throw err;
    }
  } else if (!trimmed.startsWith('wedding/')) {
    const err: any = new Error('Forbidden: storageKey must reside inside the wedding/ namespace.');
    err.status = 403;
    throw err;
  }
  return trimmed;
}

/**
 * Wraps an ID image buffer inside a server-rendered SVG with repeating diagonal visual watermark text
 * so sensitive hotel check-in ID previews cannot be saved or screenshotted unwatermarked.
 */
export function buildWatermarkedIdSvg(
  imageBuffer: Buffer,
  mimeType: string,
  watermarkText: string
): Buffer {
  const safeMime = /^image\/(png|jpeg|jpg|webp)$/i.test(mimeType) ? mimeType : 'image/jpeg';
  const safeText = String(watermarkText || 'CONFIDENTIAL CHECK-IN PREVIEW')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const dataUri = `data:${safeMime};base64,${imageBuffer.toString('base64')}`;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="900" height="600" viewBox="0 0 900 600">
  <defs>
    <pattern id="wm" width="320" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
      <text x="10" y="75" fill="#dc2626" fill-opacity="0.34" font-family="Helvetica, Arial, sans-serif" font-size="16" font-weight="700">${safeText}</text>
      <text x="10" y="102" fill="#0f172a" fill-opacity="0.22" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="600">HOTEL CHECK-IN VERIFICATION ONLY</text>
    </pattern>
  </defs>
  <rect width="900" height="600" fill="#f8fafc"/>
  <image href="${dataUri}" x="0" y="0" width="900" height="600" preserveAspectRatio="xMidYMid meet"/>
  <rect width="900" height="600" fill="url(#wm)"/>
</svg>`;
  return Buffer.from(svg, 'utf8');
}

function getWeddingR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const dedicatedBucket = (process.env.WEDDING_R2_BUCKET || '').trim();
  const bucketName =
    dedicatedBucket ||
    (process.env.R2_BUCKET_NAME || 'kernel-wedding-private').trim() ||
    'kernel-wedding-private';
  if (!dedicatedBucket && process.env.NODE_ENV === 'production') {
    console.warn('[Wedding R2] WEDDING_R2_BUCKET not explicitly set; enforcing isolated wedding/ prefix.');
  }
  const isConfigured = Boolean(
    accountId &&
      accessKeyId &&
      secretAccessKey &&
      !accountId.includes('your_') &&
      !accessKeyId.includes('your_') &&
      !secretAccessKey.includes('your_')
  );
  return { accountId, accessKeyId, secretAccessKey, bucketName, isConfigured };
}

function isR2Configured(): boolean {
  return getWeddingR2Config().isConfigured;
}

function getSafeLocalPath(key: string): string {
  const sanitized = key.replace(/\.\./g, '_').replace(/^[/\\]+/, '');
  return path.join(LOCAL_VAULT_ROOT, sanitized);
}

function getLocalVaultSigningSecret(): string {
  return (
    process.env.WEDDING_JWT_SECRET ||
    process.env.JWT_SECRET ||
    'wedding_local_vault_dev_signing_secret'
  );
}

export function signLocalVaultToken(
  op: 'upload' | 'download',
  key: string,
  expiresAtSec: number
): string {
  return crypto
    .createHmac('sha256', getLocalVaultSigningSecret())
    .update(`${op}:${key}:${expiresAtSec}`)
    .digest('hex');
}

export function verifyLocalVaultToken(
  op: 'upload' | 'download',
  key: string,
  expRaw: string,
  sigRaw: string
): boolean {
  if (!key || !expRaw || !sigRaw) return false;
  const expiresAtSec = Number(expRaw);
  if (!Number.isFinite(expiresAtSec) || expiresAtSec < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = signLocalVaultToken(op, key, expiresAtSec);
  const a = Buffer.from(sigRaw, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Private Cloudflare R2 Storage Adapter for Wedding OS.
 * Never exposes public bucket URLs — all guest IDs, travel tickets, BTS media, and ceremony ZIPs
 * use private object keys + short-lived signed URLs. Falls back cleanly to a private local vault in dev.
 */
export class PrivateR2WeddingAdapter implements IWeddingStorageAdapter {
  readonly adapterName = 'private_r2_wedding_storage';
  private client: S3Client | null = null;
  private clientConfigKey = '';

  private getClient(): S3Client {
    const cfg = getWeddingR2Config();
    const nextKey = `${cfg.accountId}:${cfg.accessKeyId}:${cfg.secretAccessKey}`;
    if (!this.client || this.clientConfigKey !== nextKey) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
        },
      });
      this.clientConfigKey = nextKey;
    }
    return this.client;
  }

  async createPresignedUploadUrl(
    key: string,
    mimeType: string,
    expiresInSeconds = 180,
    contentLengthBytes?: number
  ): Promise<string> {
    assertValidWeddingStorageKey(key);
    if (contentLengthBytes !== undefined && (contentLengthBytes <= 0 || contentLengthBytes > WEDDING_MAX_UPLOAD_BYTES)) {
      throw new Error(`Upload size must be between 1 byte and ${WEDDING_MAX_UPLOAD_BYTES} bytes.`);
    }
    const clampedExpiry = Math.max(30, Math.min(300, expiresInSeconds));
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      const cmd = new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: key,
        ContentType: mimeType,
        ...(contentLengthBytes ? { ContentLength: contentLengthBytes } : {}),
      });
      return getSignedUrl(this.getClient(), cmd, { expiresIn: clampedExpiry });
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const exp = Math.floor(Date.now() / 1000) + clampedExpiry;
    const sig = signLocalVaultToken('upload', key, exp);
    return `/api/wedding/storage/local-upload?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }

  async createPresignedDownloadUrl(
    key: string,
    expiresInSeconds = 90,
    downloadFileName?: string
  ): Promise<string> {
    assertValidWeddingStorageKey(key);
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      const cmd = new GetObjectCommand({
        Bucket: cfg.bucketName,
        Key: key,
        ...(downloadFileName
          ? { ResponseContentDisposition: `attachment; filename="${downloadFileName.replace(/"/g, '')}"` }
          : {}),
      });
      return getSignedUrl(this.getClient(), cmd, { expiresIn: expiresInSeconds });
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const exp = Math.floor(Date.now() / 1000) + Math.max(30, expiresInSeconds);
    const sig = signLocalVaultToken('download', key, exp);
    const nameParam = downloadFileName
      ? `&filename=${encodeURIComponent(downloadFileName.replace(/"/g, ''))}`
      : '';
    return `/api/wedding/storage/local-download?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}${nameParam}`;
  }

  async putBuffer(key: string, buffer: Buffer, mimeType: string): Promise<void> {
    assertValidWeddingStorageKey(key);
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      await this.getClient().send(
        new PutObjectCommand({
          Bucket: cfg.bucketName,
          Key: key,
          Body: buffer,
          ContentType: mimeType,
        })
      );
      return;
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }

    const filePath = getSafeLocalPath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
  }

  async getObjectStream(key: string): Promise<Readable | null> {
    assertValidWeddingStorageKey(key);
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      try {
        const res = await this.getClient().send(
          new GetObjectCommand({ Bucket: cfg.bucketName, Key: key })
        );
        if (res.Body && res.Body instanceof Readable) {
          return res.Body;
        }
        return null;
      } catch {
        return null;
      }
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }

    const filePath = getSafeLocalPath(key);
    try {
      await fs.access(filePath);
      return createReadStream(filePath);
    } catch {
      return null;
    }
  }

  async uploadStream(key: string, stream: Readable, mimeType: string): Promise<void> {
    assertValidWeddingStorageKey(key);
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      const uploader = new Upload({
        client: this.getClient(),
        params: {
          Bucket: cfg.bucketName,
          Key: key,
          Body: stream,
          ContentType: mimeType,
        },
        partSize: WEDDING_R2_PART_SIZE,
        queueSize: WEDDING_R2_QUEUE_SIZE,
      });
      await uploader.done();
      return;
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }

    const filePath = getSafeLocalPath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(stream, createWriteStream(filePath));
  }

  async deleteObject(key: string): Promise<void> {
    assertValidWeddingStorageKey(key);
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      await this.getClient().send(new DeleteObjectCommand({ Bucket: cfg.bucketName, Key: key }));
      return;
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const filePath = getSafeLocalPath(key);
    await fs.rm(filePath, { force: true });
  }
}
