import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Upload } from '@aws-sdk/lib-storage';
import sharp from 'sharp';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import { IWeddingStorageAdapter } from '../interfaces';

const LOCAL_VAULT_ROOT = path.join(process.cwd(), 'uploads', 'wedding-private-vault');
export const WEDDING_MAX_DOC_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB cap for ID docs, tickets & invites
export const WEDDING_MAX_MEDIA_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB cap for Guest Cam & BTS clips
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
  } else if (expectedScope?.agencyId) {
    const agencyPrefix = `wedding/${String(expectedScope.agencyId)}/`;
    if (!trimmed.startsWith(agencyPrefix)) {
      const err: any = new Error('Forbidden: storageKey does not belong to this agency.');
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

function sanitizePdfWinAnsiText(raw: string, fallback: string): string {
  const normalized = String(raw || '')
    .replace(/[\u2014\u2013\u2212]/g, '-')
    .replace(/[\u2022\u00B7]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return normalized || fallback;
}

/**
 * Burns a repeating diagonal verification watermark directly into image pixels (rasterized `image/png`)
 * or PDF pages (`application/pdf` via `pdf-lib`) so unwatermarked raw ID bytes are NEVER served or embedded.
 */
export async function buildWatermarkedIdAsset(
  rawBuffer: Buffer,
  mimeTypeOrExt: string,
  watermarkText: string,
  purposeSubtitle = 'HOTEL CHECK-IN VERIFICATION ONLY',
  opts?: { forbidUnrasterizedPdf?: boolean }
): Promise<{ buffer: Buffer; contentType: 'image/png' | 'application/pdf' }> {
  if (!Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) {
    const err: any = new Error('Empty document buffer cannot be watermarked.');
    err.status = 400;
    throw err;
  }
  if (rawBuffer.length > WEDDING_MAX_DOC_UPLOAD_BYTES) {
    const err: any = new Error(
      `Document exceeds maximum allowed size (${Math.round(WEDDING_MAX_DOC_UPLOAD_BYTES / (1024 * 1024))} MB).`
    );
    err.status = 413;
    throw err;
  }

  const cleanText = String(watermarkText || 'CONFIDENTIAL CHECK-IN PREVIEW').slice(0, 120);
  const cleanSubtitle = String(purposeSubtitle || 'HOTEL CHECK-IN VERIFICATION ONLY').slice(0, 80);
  const pdfSafeText = sanitizePdfWinAnsiText(cleanText, 'CONFIDENTIAL CHECK-IN PREVIEW');
  const pdfSafeSubtitle = sanitizePdfWinAnsiText(cleanSubtitle, 'HOTEL CHECK-IN VERIFICATION ONLY');
  const safeXmlText = cleanText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const safeXmlSubtitle = cleanSubtitle
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  const looksLikePdf =
    String(mimeTypeOrExt || '').toLowerCase().includes('pdf') ||
    rawBuffer.subarray(0, 5).toString('ascii') === '%PDF-';

  if (looksLikePdf) {
    if (opts?.forbidUnrasterizedPdf) {
      const err: any = new Error(
        'Unrasterized PDF ID documents cannot be served safely in masked mode. Please upload a JPG/PNG photo.'
      );
      err.status = 400;
      err.code = 'ID_PDF_REQUIRES_RASTERIZED_IMAGE';
      throw err;
    }
    const pdfDoc = await PDFDocument.load(rawBuffer, { ignoreEncryption: true });
    const font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const pages = pdfDoc.getPages();
    for (const page of pages) {
      const { width, height } = page.getSize();
      const fontSize = Math.max(10, Math.min(18, Math.round(width / 38)));
      const stepY = Math.max(90, Math.round(height / 5));
      for (let y = 40; y < height; y += stepY) {
        for (let x = 20; x < width; x += Math.max(220, Math.round(width / 2))) {
          page.drawText(pdfSafeText, {
            x,
            y,
            size: fontSize,
            font,
            color: rgb(0.86, 0.15, 0.15),
            opacity: 0.32,
            rotate: degrees(28),
          });
          page.drawText(pdfSafeSubtitle, {
            x: x + 8,
            y: Math.max(12, y - 16),
            size: Math.max(8, fontSize - 3),
            font,
            color: rgb(0.06, 0.09, 0.16),
            opacity: 0.24,
            rotate: degrees(28),
          });
        }
      }
    }
    const stampedBytes = await pdfDoc.save();
    return { buffer: Buffer.from(stampedBytes), contentType: 'application/pdf' };
  }

  // Image pipeline: resize/normalize to bounded readable dimensions, then composite exact-size SVG watermark -> PNG
  const preMeta = await sharp(rawBuffer, { failOn: 'none', limitInputPixels: 40_000_000 })
    .rotate()
    .metadata()
    .catch(() => ({ width: 900, height: 600 }));
  const rawW = preMeta.width || 900;
  const rawH = preMeta.height || 600;
  const targetScale =
    Math.max(rawW, rawH) > 1400
      ? 1400 / Math.max(rawW, rawH)
      : Math.max(rawW, rawH) < 480
      ? 480 / Math.max(rawW, rawH)
      : 1;
  const resized = await sharp(rawBuffer, { failOn: 'none', limitInputPixels: 40_000_000 })
    .rotate()
    .resize({
      width: Math.max(1, Math.round(rawW * targetScale)),
      height: Math.max(1, Math.round(rawH * targetScale)),
      fit: 'inside',
      withoutEnlargement: false,
    })
    .png()
    .toBuffer({ resolveWithObject: true });

  const outW = Math.max(1, resized.info.width);
  const outH = Math.max(1, resized.info.height);
  const fontSize = Math.max(12, Math.min(22, Math.round(outW / 38)));

  const overlaySvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}">
      <defs>
        <pattern id="wm" width="340" height="160" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
          <text x="12" y="70" fill="#dc2626" fill-opacity="0.38" font-family="Helvetica, Arial, sans-serif" font-size="${fontSize}" font-weight="700">${safeXmlText}</text>
          <text x="12" y="96" fill="#0f172a" fill-opacity="0.28" font-family="Helvetica, Arial, sans-serif" font-size="${Math.max(10, fontSize - 4)}" font-weight="600">${safeXmlSubtitle}</text>
        </pattern>
      </defs>
      <rect width="${outW}" height="${outH}" fill="url(#wm)"/>
    </svg>`,
    'utf8'
  );

  const rasterPng = await sharp(resized.data)
    .composite([{ input: overlaySvg, top: 0, left: 0 }])
    .png({ compressionLevel: 7 })
    .toBuffer();

  return { buffer: rasterPng, contentType: 'image/png' };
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
  expiresAtSec: number,
  maxBytes?: number
): string {
  const payload =
    op === 'upload' && typeof maxBytes === 'number' && maxBytes > 0
      ? `${op}:${key}:${expiresAtSec}:${Math.floor(maxBytes)}`
      : `${op}:${key}:${expiresAtSec}`;
  return crypto
    .createHmac('sha256', getLocalVaultSigningSecret())
    .update(payload)
    .digest('hex');
}

export function verifyLocalVaultToken(
  op: 'upload' | 'download',
  key: string,
  expRaw: string,
  sigRaw: string,
  maxBytesRaw?: string
): boolean {
  if (!key || !expRaw || !sigRaw) return false;
  const expiresAtSec = Number(expRaw);
  if (!Number.isFinite(expiresAtSec) || expiresAtSec < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const maxBytes = maxBytesRaw ? Number(maxBytesRaw) : undefined;
  const expected = signLocalVaultToken(
    op,
    key,
    expiresAtSec,
    Number.isFinite(maxBytes) ? maxBytes : undefined
  );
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
    contentLengthBytes?: number,
    maxBytesCeiling = WEDDING_MAX_MEDIA_UPLOAD_BYTES
  ): Promise<string> {
    assertValidWeddingStorageKey(key);
    const effectiveCeiling = Math.max(1024, Math.min(WEDDING_MAX_MEDIA_UPLOAD_BYTES, maxBytesCeiling));
    if (contentLengthBytes !== undefined) {
      if (!Number.isFinite(contentLengthBytes) || contentLengthBytes <= 0 || contentLengthBytes > effectiveCeiling) {
        const err: any = new Error(
          `Upload size must be between 1 byte and ${Math.round(effectiveCeiling / (1024 * 1024))} MB.`
        );
        err.status = 400;
        err.code = 'FILE_TOO_LARGE';
        throw err;
      }
    }
    const clampedExpiry = Math.max(30, Math.min(300, expiresInSeconds));
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      const cmd = new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: key,
        ContentType: mimeType,
        ...(contentLengthBytes ? { ContentLength: Math.round(contentLengthBytes) } : {}),
      });
      return getSignedUrl(this.getClient(), cmd, { expiresIn: clampedExpiry });
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const maxBytes = contentLengthBytes ? Math.round(contentLengthBytes) : effectiveCeiling;
    const exp = Math.floor(Date.now() / 1000) + clampedExpiry;
    const sig = signLocalVaultToken('upload', key, exp, maxBytes);
    return `/api/wedding/storage/local-upload?key=${encodeURIComponent(key)}&exp=${exp}&maxBytes=${maxBytes}&sig=${sig}`;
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
      // Verify object is no longer accessible before caller writes compliance audit logs
      try {
        await this.getClient().send(new HeadObjectCommand({ Bucket: cfg.bucketName, Key: key }));
        throw new Error(`R2 object still present after deletion: ${key}`);
      } catch (headErr: any) {
        const status = headErr?.$metadata?.httpStatusCode;
        if (status === 404 || headErr?.name === 'NotFound' || headErr?.Code === 'NotFound') {
          return;
        }
        if (headErr?.message?.startsWith('R2 object still present')) {
          throw headErr;
        }
        return;
      }
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const filePath = getSafeLocalPath(key);
    await fs.rm(filePath, { force: true });
  }

  async headObject(
    key: string
  ): Promise<{ exists: boolean; contentType?: string; contentLength?: number }> {
    assertValidWeddingStorageKey(key);
    const cfg = getWeddingR2Config();
    if (cfg.isConfigured) {
      try {
        const res = await this.getClient().send(
          new HeadObjectCommand({ Bucket: cfg.bucketName, Key: key })
        );
        return {
          exists: true,
          contentType: res.ContentType ? String(res.ContentType) : undefined,
          contentLength:
            typeof res.ContentLength === 'number' ? res.ContentLength : undefined,
        };
      } catch (headErr: any) {
        const status = headErr?.$metadata?.httpStatusCode;
        if (status === 404 || headErr?.name === 'NotFound' || headErr?.Code === 'NotFound') {
          return { exists: false };
        }
        throw headErr;
      }
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const filePath = getSafeLocalPath(key);
    try {
      const stat = await fs.stat(filePath);
      return { exists: true, contentLength: stat.size };
    } catch {
      return { exists: false };
    }
  }
}
