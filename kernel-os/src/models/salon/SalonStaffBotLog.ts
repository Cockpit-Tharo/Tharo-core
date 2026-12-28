import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../../core/auth/tenantQueryPlugin';

export interface ISalonStaffBotLog extends Document {
  tenantId: string;
  branchId: string;
  staffId: string;
  staffName: string;
  staffRole: string;
  phoneLast4: string;
  rawCommand: string;
  triggerKey: string;
  argsLabel?: string;
  replyStatus: 'sent' | 'denied_role' | 'send_failed';
  replyPreview?: string;
  createdAt: Date;
}

const SalonStaffBotLogSchema = new Schema<ISalonStaffBotLog>(
  {
    tenantId: { type: String, required: true, index: true },
    branchId: { type: String, trim: true, default: 'main', index: true },
    staffId: { type: String, required: true, index: true },
    staffName: { type: String, required: true, trim: true },
    staffRole: { type: String, trim: true, default: 'Staff' },
    phoneLast4: { type: String, trim: true, default: '' },
    rawCommand: { type: String, trim: true, default: '' },
    triggerKey: { type: String, required: true, trim: true, index: true },
    argsLabel: { type: String, trim: true, default: '' },
    replyStatus: {
      type: String,
      enum: ['sent', 'denied_role', 'send_failed'],
      default: 'sent',
      index: true,
    },
    replyPreview: { type: String, trim: true, default: '' },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

SalonStaffBotLogSchema.index({ tenantId: 1, createdAt: -1 });
SalonStaffBotLogSchema.index({ tenantId: 1, branchId: 1, createdAt: -1 });
// Automatically purge staff query audit logs after 90 days
SalonStaffBotLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });
SalonStaffBotLogSchema.plugin(tenantQueryPlugin);

const SalonStaffBotLog =
  mongoose.models.SalonStaffBotLog ||
  mongoose.model<ISalonStaffBotLog>('SalonStaffBotLog', SalonStaffBotLogSchema);

export default SalonStaffBotLog;
