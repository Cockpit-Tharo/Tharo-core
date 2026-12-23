import crypto from 'node:crypto';
import path from 'node:path';
import { PassThrough, Transform } from 'node:stream';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { Upload } from '@aws-sdk/lib-storage';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import axios from 'axios';
import mongoose from 'mongoose';
import Tenant from '../tenant/Tenant';

const GRAPH_URL = `https://graph.facebook.com/${(process.env.META_GRAPH_API_VERSION || 'v24.0').trim() || 'v24.0'}`;

/**
 * Lightweight atomic R2 storage & operation COGS counter on Tenant.
 * Never throws or blocks media uploads/downloads.
 */
export async function recordTenantR2Usage(
  tenantId: string,
  deltas: { bytesDelta?: number; classAOps?: number; classBOps?: number }
): Promise<void> {
  try {
    if (!tenantId || !mongoose.Types.ObjectId.isValid(tenantId)) return;
    const $inc: Record<string, number> = {};
    if (deltas.bytesDelta) $inc['storageUsage.r2StorageBytes'] = deltas.bytesDelta;
    if (deltas.classAOps) $inc['storageUsage.r2ClassAOps'] = deltas.classAOps;
    if (deltas.classBOps) $inc['storageUsage.r2ClassBOps'] = deltas.classBOps;
    if (Object.keys($inc).length === 0) return;
    await Tenant.updateOne(
      { _id: new mongoose.Types.ObjectId(tenantId) },
      { $inc, $set: { 'storageUsage.lastUpdatedAt': new Date() } }
    );
  } catch {
    // Non-fatal telemetry update
  }
}

function extractTenantIdFromR2Key(r2Key: string): string | null {
  const m = /^tenants\/([a-fA-F0-9]{24})\//.exec(String(r2Key || ''));
  return m ? m[1] : null;
}

/** Render 512MB container safety caps */
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB hard ceiling per file
export const R2_UPLOAD_PART_SIZE = 5 * 1024 * 1024; // 5 MB S3/R2 multipart chunk size
export const R2_UPLOAD_QUEUE_SIZE = 1; // Serialize part uploads to avoid RAM spikes

let cachedR2Client: S3Client | null = null;
let cachedR2Key = '';

export function getR2Config() {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || 'kernel-whatsapp-media').trim() || 'kernel-whatsapp-media';
  const publicUrl = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');
  const isConfigured = Boolean(
    accountId &&
      accessKeyId &&
      secretAccessKey &&
      !accountId.includes('your_') &&
      !accessKeyId.includes('your_') &&
      !secretAccessKey.includes('your_')
  );
  return { accountId, accessKeyId, secretAccessKey, bucketName, publicUrl, isConfigured };
}

export function getR2Client(cfg: ReturnType<typeof getR2Config>): S3Client {
  const nextKey = `${cfg.accountId}:${cfg.accessKeyId}:${cfg.secretAccessKey}`;
  if (!cachedR2Client || cachedR2Key !== nextKey) {
    cachedR2Client = new S3Client({
      region: 'auto',
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedR2Key = nextKey;
  }
  return cachedR2Client;
}

/**
 * Maps MIME types to safe lowercase file extensions.
 */
export function mimeToExtension(mimeType: string): string {
  const m = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (m.includes('ogg') || m.includes('opus')) return 'ogg';
  if (m.includes('mpeg') || m === 'audio/mp3') return 'mp3';
  if (m.includes('wav')) return 'wav';
  if (m.includes('mp4') && m.startsWith('audio/')) return 'm4a';
  if (m.includes('aac')) return 'aac';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('gif')) return 'gif';
  if (m.includes('heic') || m.includes('heif')) return 'heic';
  if (m.includes('pdf')) return 'pdf';
  if (m.includes('mp4')) return 'mp4';
  if (m.includes('webm')) return 'webm';
  if (m.includes('3gpp') || m.includes('3gp')) return '3gp';
  if (m.includes('csv')) return 'csv';
  if (m.includes('wordprocessingml')) return 'docx';
  if (m.includes('spreadsheetml')) return 'xlsx';
  if (m.includes('msword')) return 'doc';
  if (m.includes('text/plain')) return 'txt';
  if (m.includes('zip')) return 'zip';
  return 'bin';
}

/**
 * Generates a strict tenant-scoped, traversal-proof R2 object key:
 * `tenants/{tenantId}/{subdir}/{yyyy}/{mm}/{uuid}-{safeFilename}`
 */
export function buildTenantR2Key(tenantId: string, subdir: string, rawFileName: string): string {
  const safeTenant = String(tenantId || 'default').replace(/[^a-zA-Z0-9_-]/g, '') || 'default';
  const safeSubdir = String(subdir || 'media').replace(/[^a-zA-Z0-9_-]/g, '') || 'media';
  const baseName = path.basename(String(rawFileName || 'file.bin')).replace(/[^a-zA-Z0-9._-]/g, '_');
  const safeName = (baseName || 'file.bin').slice(0, 100);
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const uuid = crypto.randomUUID();
  return `tenants/${safeTenant}/${safeSubdir}/${yyyy}/${mm}/${uuid}-${safeName}`;
}

/**
 * Creates a Transform stream that enforces a strict byte ceiling (default 25 MB)
 * while optionally capturing chunks up to `captureLimitBytes`.
 */
export function createByteLimitTransform(
  maxBytes: number = MAX_MEDIA_BYTES,
  onChunk?: (chunk: Buffer) => void
): Transform {
  let totalBytes = 0;
  return new Transform({
    transform(chunk, _encoding, callback) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buf.length;
      if (totalBytes > maxBytes) {
        callback(new Error(`Media stream exceeded maximum allowed size (${maxBytes} bytes).`));
        return;
      }
      if (onChunk) onChunk(buf);
      callback(null, buf);
    },
  });
}

function buildPublicOrPrivateUrl(cfg: ReturnType<typeof getR2Config>, r2Key: string): string {
  if (cfg.publicUrl) return `${cfg.publicUrl}/${r2Key}`;
  return `/api/media/signed-url?key=${encodeURIComponent(r2Key)}`;
}

/**
 * Downloads ephemeral media from Meta Graph API and streams it directly to Cloudflare R2
 * with a 25 MB byte-limiting transform and bounded multipart upload (partSize: 5MB, queueSize: 1).
 */
export async function streamMediaToR2(
  tenantId: string,
  accessToken: string,
  mediaId: string,
  mimeType: string,
  options?: { captureBuffer?: boolean; subdir?: string }
): Promise<{ publicUrl: string; r2Key?: string; fileBuffer: Buffer }> {
  const cfg = getR2Config();
  if (!cfg.isConfigured && process.env.NODE_ENV === 'production') {
    throw new Error('Cloudflare R2 credentials must be configured in production.');
  }

  try {
    // 1. Fetch ephemeral download URL from Meta
    const metaRes = await axios.get(`${GRAPH_URL}/${mediaId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 15000,
    });

    const downloadUrl = metaRes.data?.url;
    if (!downloadUrl) throw new Error(`Meta media URL not found for media ID: ${mediaId}`);

    const ext = mimeToExtension(mimeType);
    const subdir = options?.subdir || 'whatsapp-media';
    const r2Key = buildTenantR2Key(tenantId, subdir, `${mediaId}.${ext}`);

    // 2. Stream binary download through byte-limit transform
    const fileRes = await axios.get(downloadUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      responseType: 'stream',
      timeout: 15000,
    });

    const shouldCapture = options?.captureBuffer !== false;
    const captureLimit = 15 * 1024 * 1024; // 15 MB cap for in-RAM buffer capture (e.g. voice STT)
    const chunks: Buffer[] = [];
    let capturedBytes = 0;
    let totalStreamedBytes = 0;

    const limiter = createByteLimitTransform(MAX_MEDIA_BYTES, (buf) => {
      totalStreamedBytes += buf.length;
      if (shouldCapture && capturedBytes + buf.length <= captureLimit) {
        chunks.push(buf);
        capturedBytes += buf.length;
      }
    });

    if (cfg.isConfigured) {
      const pass = new PassThrough();
      fileRes.data.pipe(limiter).pipe(pass);

      const upload = new Upload({
        client: getR2Client(cfg),
        params: {
          Bucket: cfg.bucketName,
          Key: r2Key,
          Body: pass,
          ContentType: mimeType || 'application/octet-stream',
        },
        partSize: R2_UPLOAD_PART_SIZE,
        queueSize: R2_UPLOAD_QUEUE_SIZE,
      });

      await upload.done();
      void recordTenantR2Usage(tenantId, { bytesDelta: totalStreamedBytes, classAOps: 1 });
      const publicUrl = buildPublicOrPrivateUrl(cfg, r2Key);
      const fileBuffer = chunks.length > 0 ? Buffer.concat(chunks) : Buffer.alloc(0);
      console.log(`[Cloudflare R2] Streamed media to R2: ${r2Key}`);
      return { publicUrl, r2Key, fileBuffer };
    }

    // Non-production local dev fallback when R2 creds are omitted
    await new Promise<void>((resolve, reject) => {
      fileRes.data.on('error', reject);
      limiter.on('error', reject);
      limiter.on('end', () => resolve());
      fileRes.data.pipe(limiter);
      limiter.resume();
    });
    const fileBuffer = chunks.length > 0 ? Buffer.concat(chunks) : Buffer.alloc(0);
    const fs = await import('node:fs/promises');
    const safeFileName = `${path.basename(String(mediaId)).replace(/[^a-zA-Z0-9._-]/g, '_')}.${ext}`;
    const uploadsDir = path.join(process.cwd(), 'uploads', 'whatsapp-media');
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, safeFileName), fileBuffer);
    console.warn('[Cloudflare R2] Credentials missing. Stored media locally at', safeFileName);
    return { publicUrl: `/api/media/local-files/${safeFileName}`, r2Key, fileBuffer };
  } catch (err: any) {
    console.error(`[Cloudflare R2 Error] Failed to stream media ${mediaId} to R2:`, err.message);
    return { publicUrl: '', fileBuffer: Buffer.alloc(0) };
  }
}

/**
 * Uploads a buffer directly to Cloudflare R2 using bounded multipart Upload
 * and returns both the public/signed URL and canonical tenant-scoped r2Key.
 */
export async function uploadDirectBufferToR2WithKey(
  tenantId: string,
  fileName: string,
  fileBuffer: Buffer,
  mimeType: string,
  options?: {
    r2Subdir?: string;
    localSubdir?: string;
    localUrlPrefix?: string;
  }
): Promise<{ publicUrl: string; r2Key: string }> {
  const cfg = getR2Config();
  if (!cfg.isConfigured && process.env.NODE_ENV === 'production') {
    throw new Error('Cloudflare R2 credentials must be configured in production.');
  }
  if (fileBuffer.length > MAX_MEDIA_BYTES) {
    throw new Error(`File exceeds maximum allowed size (${MAX_MEDIA_BYTES} bytes).`);
  }

  const r2Subdir = options?.r2Subdir || 'documents';
  const localSubdir = options?.localSubdir || 'dental-media';
  const localUrlPrefix = options?.localUrlPrefix || '/api/dental/media/files';
  const r2Key = buildTenantR2Key(tenantId, r2Subdir, fileName);

  try {
    if (cfg.isConfigured) {
      const upload = new Upload({
        client: getR2Client(cfg),
        params: {
          Bucket: cfg.bucketName,
          Key: r2Key,
          Body: fileBuffer,
          ContentType: mimeType || 'application/octet-stream',
        },
        partSize: R2_UPLOAD_PART_SIZE,
        queueSize: R2_UPLOAD_QUEUE_SIZE,
      });
      await upload.done();
      void recordTenantR2Usage(tenantId, { bytesDelta: fileBuffer.length, classAOps: 1 });

      const publicUrl = buildPublicOrPrivateUrl(cfg, r2Key);
      console.log(`[Cloudflare R2] Uploaded object to R2: ${r2Key}`);
      return { publicUrl, r2Key };
    }

    const fs = await import('node:fs/promises');
    const safeFileName = `${Date.now()}-${path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
    const uploadsDir = path.join(process.cwd(), 'uploads', localSubdir);
    await fs.mkdir(uploadsDir, { recursive: true });
    await fs.writeFile(path.join(uploadsDir, safeFileName), fileBuffer);
    console.warn(`[Cloudflare R2] Credentials missing. Stored media locally at ${localSubdir}/${safeFileName}`);
    return { publicUrl: `${localUrlPrefix}/${safeFileName}`, r2Key };
  } catch (err: any) {
    console.error('[Cloudflare R2 Upload Error]', err.message);
    if (process.env.NODE_ENV === 'production') {
      throw err;
    }
    return { publicUrl: `https://mock-cdn.local/${r2Subdir}/${path.basename(String(fileName))}`, r2Key };
  }
}

/**
 * Backward-compatible wrapper returning the URL string directly.
 */
export async function uploadDirectBufferToR2(
  tenantId: string,
  fileName: string,
  fileBuffer: Buffer,
  mimeType: string,
  options?: {
    r2Subdir?: string;
    localSubdir?: string;
    localUrlPrefix?: string;
  }
): Promise<string> {
  const { publicUrl } = await uploadDirectBufferToR2WithKey(tenantId, fileName, fileBuffer, mimeType, options);
  return publicUrl;
}

/**
 * Generates a short-lived presigned S3/R2 GET URL for private tenant-scoped objects
 * so browsers download directly from R2 (zero egress through Render).
 */
export async function getPresignedR2ReadUrl(
  r2Key: string,
  expiresInSec = 900
): Promise<string> {
  const cfg = getR2Config();
  if (!cfg.isConfigured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Cloudflare R2 credentials must be configured in production.');
    }
    return `/api/media/local-unavailable?key=${encodeURIComponent(r2Key)}`;
  }

  const clampedTtl = Math.max(60, Math.min(3600, Math.round(expiresInSec)));
  const cmd = new GetObjectCommand({
    Bucket: cfg.bucketName,
    Key: r2Key,
  });
  const keyTenantId = extractTenantIdFromR2Key(r2Key);
  if (keyTenantId) {
    void recordTenantR2Usage(keyTenantId, { classBOps: 1 });
  }
  return getSignedUrl(getR2Client(cfg), cmd, { expiresIn: clampedTtl });
}
