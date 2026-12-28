import mongoose, { Schema, Document } from 'mongoose';
import { invalidateAuthStatusCache, clearUserAuthStatusCache } from './authStatusCache';

export type UserRole = 'SUPER_ADMIN' | 'TENANT_ADMIN' | 'MANAGER' | 'AGENT' | 'VIEWER';

export interface IUser extends Document {
  // Identity
  name: string;
  email: string;
  passwordHash: string;

  // Tenant Scoping (null for SUPER_ADMIN)
  tenantId: mongoose.Types.ObjectId | null;
  
  // RBAC
  role: UserRole;
  assignedQueues: string[]; // e.g. ['Support', 'Billing']
  assignedChannelId?: string;
  chatVisibilityOverride?: 'inherit' | 'all_team' | 'assigned_and_collaborating' | 'assigned_and_unassigned' | 'channel_only';
  managerId?: mongoose.Types.ObjectId | null;
  maskPhoneNumbers?: boolean;
  maskPiiFields?: boolean;
  canExportCsv?: boolean;
  
  // Status
  isActive: boolean;
  isOnline: boolean;
  presenceStatus?: 'online' | 'inclinic' | 'away' | 'offline';
  displayName?: string;
  primaryMobile?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: Date;
  alternateEmail?: string;
  alternateMobile?: string;
  avatarUrl?: string;
  avatarEmoji?: string;
  avatarBadge?: string;
  avatarGradientIndex?: number;
  lastLogin?: Date;
  
  // Refresh token rotation (single-device invalidation)
  refreshTokenHash?: string;
  previousRefreshTokenHash?: string;
  previousRefreshTokenValidUntil?: Date;

  // Per-user TOTP Two-Factor Authentication
  totpSecretEnc?: string;
  twoFactorEnabled?: boolean;
  
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>({
  name: { type: String, required: true, trim: true },
  email: { 
    type: String, 
    required: true, 
    unique: true, 
    lowercase: true, 
    trim: true 
  },
  passwordHash: { type: String, required: true },
  
  tenantId: { 
    type: Schema.Types.ObjectId, 
    ref: 'Tenant', 
    default: null, 
    index: true 
  },
  
  role: {
    type: String,
    enum: ['SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'AGENT', 'VIEWER'],
    default: 'AGENT'
  },
  assignedQueues: [{ type: String }],
  assignedChannelId: { type: String, trim: true },
  chatVisibilityOverride: {
    type: String,
    enum: ['inherit', 'all_team', 'assigned_and_collaborating', 'assigned_and_unassigned', 'channel_only'],
    default: 'inherit'
  },
  managerId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  maskPhoneNumbers: {
    type: Boolean,
    default: function (this: any) {
      const r = String(this?.role || 'AGENT').toUpperCase();
      return r !== 'SUPER_ADMIN' && r !== 'TENANT_ADMIN';
    },
  },
  maskPiiFields: { type: Boolean, default: false },
  canExportCsv: {
    type: Boolean,
    default: function (this: any) {
      const r = String(this?.role || 'AGENT').toUpperCase();
      return r === 'SUPER_ADMIN' || r === 'TENANT_ADMIN';
    },
  },
  
  isActive: { type: Boolean, default: true },
  isOnline: { type: Boolean, default: false },
  presenceStatus: {
    type: String,
    enum: ['online', 'inclinic', 'away', 'offline'],
    default: 'online'
  },
  displayName: { type: String, trim: true },
  primaryMobile: { type: String, trim: true },
  phoneVerified: { type: Boolean, default: false },
  phoneVerifiedAt: { type: Date },
  alternateEmail: { type: String, trim: true },
  alternateMobile: { type: String, trim: true },
  avatarUrl: { type: String },
  avatarEmoji: { type: String },
  avatarBadge: { type: String, trim: true, default: 'LEAD' },
  avatarGradientIndex: { type: Number, default: 0 },
  lastLogin: { type: Date },
  
  refreshTokenHash: { type: String, select: false }, // Never returned by default
  previousRefreshTokenHash: { type: String, select: false },
  previousRefreshTokenValidUntil: { type: Date, select: false },
  totpSecretEnc: { type: String, select: false },
  twoFactorEnabled: { type: Boolean, default: false },
}, { timestamps: true });

// Compound index: fast agent lookup per tenant
UserSchema.index({ tenantId: 1, role: 1 });
UserSchema.index({ tenantId: 1, isActive: 1 });
UserSchema.index({ primaryMobile: 1 });

UserSchema.post('save', function (doc: any) {
  if (doc?._id) invalidateAuthStatusCache({ userId: String(doc._id) });
});
UserSchema.post('findOneAndUpdate', function (doc: any) {
  if (doc?._id) invalidateAuthStatusCache({ userId: String(doc._id) });
  else clearUserAuthStatusCache();
});
UserSchema.post('updateOne', function (this: any) {
  const f = this?.getFilter?.() || {};
  if (f._id) invalidateAuthStatusCache({ userId: String(f._id) });
  else clearUserAuthStatusCache();
});
UserSchema.post('updateMany', function () {
  clearUserAuthStatusCache();
});

export default mongoose.model<IUser>('User', UserSchema);
