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

const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || '';
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '';
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '';
const R2_BUCKET_NAME = process.env.WEDDING_R2_BUCKET || process.env.R2_BUCKET_NAME || 'kernel-whatsapp-media';

const LOCAL_VAULT_ROOT = path.join(process.cwd(), 'uploads', 'wedding-private-vault');

function isR2Configured(): boolean {
  return Boolean(
    R2_ACCOUNT_ID &&
      R2_ACCESS_KEY_ID &&
      R2_SECRET_ACCESS_KEY &&
      !R2_ACCOUNT_ID.includes('your_')
  );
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

  private getClient(): S3Client {
    if (!this.client) {
      this.client = new S3Client({
        region: 'auto',
        endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: R2_ACCESS_KEY_ID,
          secretAccessKey: R2_SECRET_ACCESS_KEY,
        },
      });
    }
    return this.client;
  }

  async createPresignedUploadUrl(key: string, mimeType: string, expiresInSeconds = 180): Promise<string> {
    if (isR2Configured()) {
      const cmd = new PutObjectCommand({
        Bucket: R2_BUCKET_NAME,
        Key: key,
        ContentType: mimeType,
      });
      return getSignedUrl(this.getClient(), cmd, { expiresIn: expiresInSeconds });
    }
    if (process.env.NODE_ENV === 'production') {
      throw new Error('Private R2 storage credentials must be configured in production.');
    }
    const exp = Math.floor(Date.now() / 1000) + Math.max(30, expiresInSeconds);
    const sig = signLocalVaultToken('upload', key, exp);
    return `/api/wedding/storage/local-upload?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  }

  async createPresignedDownloadUrl(
    key: string,
    expiresInSeconds = 90,
    downloadFileName?: string
  ): Promise<string> {
    if (isR2Configured()) {
      const cmd = new GetObjectCommand({
        Bucket: R2_BUCKET_NAME,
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
    if (isR2Configured()) {
      await this.getClient().send(
        new PutObjectCommand({
          Bucket: R2_BUCKET_NAME,
          Key: key,
          Body: buffer,
          ContentType: mimeType,
        })
      );
      return;
    }

    const filePath = getSafeLocalPath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, buffer);
  }

  async getObjectStream(key: string): Promise<Readable | null> {
    if (isR2Configured()) {
      try {
        const res = await this.getClient().send(
          new GetObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key })
        );
        if (res.Body && res.Body instanceof Readable) {
          return res.Body;
        }
        return null;
      } catch {
        return null;
      }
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
    if (isR2Configured()) {
      const uploader = new Upload({
        client: this.getClient(),
        params: {
          Bucket: R2_BUCKET_NAME,
          Key: key,
          Body: stream,
          ContentType: mimeType,
        },
      });
      await uploader.done();
      return;
    }

    const filePath = getSafeLocalPath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await pipeline(stream, createWriteStream(filePath));
  }

  async deleteObject(key: string): Promise<void> {
    if (isR2Configured()) {
      await this.getClient().send(new DeleteObjectCommand({ Bucket: R2_BUCKET_NAME, Key: key }));
      return;
    }
    const filePath = getSafeLocalPath(key);
    await fs.rm(filePath, { force: true });
  }
}
