import crypto from 'node:crypto';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import SupportAccessRequest from './SupportAccessRequest';
import UnmaskAuditLog from '../logging/UnmaskAuditLog';
import { getR2Client, getR2Config } from '../media/r2StorageService';
import { acquireLock, releaseLock } from '../resilience/redisClient';

export interface WormAuditExportResult {
  dateKey: string;
  supportRequestsExported: number;
  unmaskLogsExported: number;
  r2Key: string | null;
  uploadedToR2: boolean;
  ndjsonByteLength: number;
  ndjsonPreview?: string;
}

/**
 * Bundles unexported SupportAccessRequest & UnmaskAuditLog records into an
 * append-only NDJSON payload and uploads to the Cloudflare R2 WORM audit bucket
 * (R2_WORM_AUDIT_BUCKET -> R2_BACKUP_BUCKET -> R2_BUCKET_NAME).
 */
export async function exportSupportAuditToWormR2(options?: {
  dryRun?: boolean;
}): Promise<WormAuditExportResult> {
  const now = new Date();
  const dateKey = now.toISOString().slice(0, 10);
  const [yyyy, mm] = dateKey.split('-');

  const [requests, unmasks] = await Promise.all([
    SupportAccessRequest.find({ exportedToWormAt: null })
      .sort({ createdAt: 1 })
      .limit(500)
      .lean(),
    UnmaskAuditLog.find({ exportedToWormAt: null })
      .sort({ createdAt: 1 })
      .limit(1000)
      .lean(),
  ]);

  const lines: string[] = [];
  for (const r of requests as any[]) {
    lines.push(
      JSON.stringify({
        recordType: 'SUPPORT_ACCESS_REQUEST',
        exportedAt: now.toISOString(),
        id: String(r._id),
        targetTenantId: String(r.targetTenantId),
        targetTenantSlug: r.targetTenantSlug || null,
        requestedByEmail: r.requestedByEmail,
        mode: r.mode,
        status: r.status,
        reason: r.reason,
        approvedByEmail: r.approvedByEmail || null,
        approvedAt: r.approvedAt || null,
        expiresAt: r.expiresAt || null,
        revokedByEmail: r.revokedByEmail || null,
        supportSessionId: r.supportSessionId || null,
        routesAccessedCount: r.routesAccessedCount || 0,
        recentRoutes: r.recentRoutes || [],
        createdAt: r.createdAt,
      })
    );
  }

  for (const u of unmasks as any[]) {
    lines.push(
      JSON.stringify({
        recordType: 'UNMASK_AUDIT_LOG',
        exportedAt: now.toISOString(),
        id: String(u._id),
        tenantId: String(u.tenantId),
        userId: String(u.userId),
        userName: u.userName,
        supportSessionId: u.supportSessionId || null,
        targetType: u.targetType || 'customer',
        targetId: u.targetId || (u.customerId ? String(u.customerId) : null),
        fieldType: u.fieldType,
        reason: u.reason || null,
        ip: u.ip || null,
        createdAt: u.createdAt,
      })
    );
  }

  const ndjson = lines.join('\n') + (lines.length > 0 ? '\n' : '');
  const ndjsonBytes = Buffer.byteLength(ndjson, 'utf8');

  if (lines.length === 0) {
    return {
      dateKey,
      supportRequestsExported: 0,
      unmaskLogsExported: 0,
      r2Key: null,
      uploadedToR2: false,
      ndjsonByteLength: 0,
    };
  }

  const r2Key = `audit-worm/support/${yyyy}/${mm}/support-audit-${dateKey}-${crypto.randomUUID()}.ndjson`;
  let uploadedToR2 = false;

  const r2Cfg = getR2Config();
  if (!options?.dryRun && r2Cfg.isConfigured) {
    const bucket =
      (process.env.R2_WORM_AUDIT_BUCKET || '').trim() ||
      (process.env.R2_BACKUP_BUCKET || '').trim() ||
      r2Cfg.bucketName;
    const client = getR2Client(r2Cfg);
    if (client && bucket) {
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: r2Key,
          Body: ndjson,
          ContentType: 'application/x-ndjson',
        })
      );
      uploadedToR2 = true;
    }
  }

  if (!options?.dryRun && uploadedToR2) {
    const reqIds = requests.map((r: any) => r._id);
    const unmaskIds = unmasks.map((u: any) => u._id);
    await Promise.all([
      reqIds.length > 0
        ? SupportAccessRequest.updateMany({ _id: { $in: reqIds } }, { $set: { exportedToWormAt: now } })
        : Promise.resolve(),
      unmaskIds.length > 0
        ? UnmaskAuditLog.updateMany({ _id: { $in: unmaskIds } }, { $set: { exportedToWormAt: now } })
        : Promise.resolve(),
    ]);
  }

  return {
    dateKey,
    supportRequestsExported: requests.length,
    unmaskLogsExported: unmasks.length,
    r2Key,
    uploadedToR2,
    ndjsonByteLength: ndjsonBytes,
    ndjsonPreview: options?.dryRun ? ndjson : undefined,
  };
}

let lastWormExportDateKey = '';

export async function runNightlySupportWormExportIfDue(now = new Date()): Promise<WormAuditExportResult | null> {
  const dateKey = now.toISOString().slice(0, 10);
  if (lastWormExportDateKey === dateKey) return null;

  const lock = await acquireLock(`hq:support:worm_export:${dateKey}`, 120_000);
  if (!lock) return null;

  try {
    const result = await exportSupportAuditToWormR2();
    lastWormExportDateKey = dateKey;
    return result;
  } finally {
    await releaseLock(`hq:support:worm_export:${dateKey}`, lock);
  }
}
