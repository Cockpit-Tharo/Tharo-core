import mongoose, { Schema, Document } from 'mongoose';

export interface IUnmaskAuditLog extends Document {
  tenantId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  userName: string;
  customerId: mongoose.Types.ObjectId;
  fieldType: string;
  messageId?: string;
  reason?: string;
  ip?: string;
  createdAt: Date;
  updatedAt: Date;
}

const UnmaskAuditLogSchema = new Schema<IUnmaskAuditLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userName: { type: String, required: true, trim: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
    fieldType: { type: String, required: true, trim: true, default: 'all' },
    messageId: { type: String, trim: true },
    reason: { type: String, trim: true, maxlength: 500 },
    ip: { type: String, trim: true },
  },
  { timestamps: true }
);

UnmaskAuditLogSchema.index({ tenantId: 1, createdAt: -1 });
UnmaskAuditLogSchema.index({ tenantId: 1, customerId: 1, createdAt: -1 });

const UnmaskAuditLog =
  mongoose.models.UnmaskAuditLog ||
  mongoose.model<IUnmaskAuditLog>('UnmaskAuditLog', UnmaskAuditLogSchema);

export default UnmaskAuditLog;
