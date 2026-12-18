import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';
import { emitTenantEvent } from '../events/realtimeEventHub';
import { systemLogService } from './systemLogService';
import { resolveEffectiveSalonPolicy } from '../salon/salonPolicy';

export interface ICustomerUnmaskAudit extends Document {
  tenantId: mongoose.Types.ObjectId;
  actorUserId: mongoose.Types.ObjectId;
  actorName: string;
  actorRole: string;
  targetType: 'customer' | 'salon_client';
  targetId: string;
  targetName?: string;
  maskedPhone?: string;
  reason?: string;
  branchId?: string;
  ipAddress?: string;
  createdAt: Date;
}

const CustomerUnmaskAuditSchema = new Schema<ICustomerUnmaskAudit>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    actorName: { type: String, required: true, trim: true },
    actorRole: { type: String, required: true, trim: true },
    targetType: { type: String, enum: ['customer', 'salon_client'], required: true },
    targetId: { type: String, required: true, trim: true, index: true },
    targetName: { type: String, trim: true, default: '' },
    maskedPhone: { type: String, trim: true, default: '' },
    reason: { type: String, trim: true, maxlength: 300, default: '' },
    branchId: { type: String, trim: true, default: 'main' },
    ipAddress: { type: String, trim: true, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

CustomerUnmaskAuditSchema.plugin(tenantQueryPlugin);
CustomerUnmaskAuditSchema.index({ tenantId: 1, actorUserId: 1, createdAt: -1 });
CustomerUnmaskAuditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 60 * 60 });

const CustomerUnmaskAudit =
  mongoose.models.CustomerUnmaskAudit ||
  mongoose.model<ICustomerUnmaskAudit>('CustomerUnmaskAudit', CustomerUnmaskAuditSchema);

export default CustomerUnmaskAudit;

/**
 * Records a staff customer/client phone unmask event and emits a real-time owner
 * alert (`emitTenantEvent`) if the caller's hourly unmask volume exceeds policy threshold.
 */
export async function recordCustomerPhoneUnmask(params: {
  tenantId: string;
  actorUserId: string;
  actorName: string;
  actorRole: string;
  targetType: 'customer' | 'salon_client';
  targetId: string;
  targetName?: string;
  maskedPhone?: string;
  reason?: string;
  branchId?: string;
  ipAddress?: string;
  thresholdOverride?: number;
}): Promise<{ audit: ICustomerUnmaskAudit; recentCount: number; alertTriggered: boolean }> {
  const {
    tenantId,
    actorUserId,
    actorName,
    actorRole,
    targetType,
    targetId,
    targetName = '',
    maskedPhone = '',
    reason = '',
    branchId = 'main',
    ipAddress = '',
    thresholdOverride,
  } = params;

  const tenantObjId = new mongoose.Types.ObjectId(tenantId);
  const actorObjId = new mongoose.Types.ObjectId(actorUserId);

  const audit = await CustomerUnmaskAudit.create({
    tenantId: tenantObjId,
    actorUserId: actorObjId,
    actorName: String(actorName || 'Staff Member').trim(),
    actorRole: String(actorRole || 'AGENT').trim(),
    targetType,
    targetId: String(targetId),
    targetName: String(targetName || '').trim(),
    maskedPhone: String(maskedPhone || '').trim(),
    reason: String(reason || '').trim(),
    branchId,
    ipAddress,
  });

  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const recentCount = await CustomerUnmaskAudit.countDocuments({
    tenantId: tenantObjId,
    actorUserId: actorObjId,
    createdAt: { $gte: oneHourAgo },
  });

  const policy = await resolveEffectiveSalonPolicy(tenantId, branchId).catch(() => null);
  const alertEnabled = policy ? policy.alertOwnerOnBulkUnmask !== false : true;
  const threshold = Math.max(1, Number(thresholdOverride ?? policy?.bulkUnmaskAlertThreshold ?? 5));

  let alertTriggered = false;
  if (alertEnabled && recentCount >= threshold) {
    alertTriggered = true;
    emitTenantEvent(tenantId, 'security:bulk_unmask_alert', {
      tenantId,
      actorUserId,
      actorName,
      actorRole,
      recentCount,
      threshold,
      targetType,
      targetId,
      targetName,
      branchId,
      triggeredAt: new Date().toISOString(),
    });
    systemLogService.logSecurity(
      'AUTH',
      'BULK_PHONE_UNMASK_ALERT',
      `High-frequency phone unmask detected: ${actorName} (${actorRole}) unmasked ${recentCount} contacts in 1 hour (threshold ${threshold}).`,
      {
        tenantId,
        vertical: 'salon',
        actor: { userId: actorObjId, name: actorName, role: actorRole },
        details: { recentCount, threshold, targetType, targetId, branchId },
      }
    );
  }

  return { audit, recentCount, alertTriggered };
}
