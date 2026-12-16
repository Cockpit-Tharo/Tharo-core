import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingUserRole = 'planner' | 'host';
export type WeddingAgencyRole = 'super_admin' | 'admin';
export type WeddingAccessLevel = 'view' | 'edit';
export type WeddingPerEventRole = 'lead_planner' | 'co_planner' | 'coordinator';
export type WeddingHostSide = 'bride' | 'groom' | 'both';

export interface IWeddingPermissionEntry {
  weddingId: Types.ObjectId;
  access: WeddingAccessLevel;
  weddingRole?: WeddingPerEventRole;
  grantedAt?: Date;
  grantedByUserId?: Types.ObjectId;
}

export interface IWeddingUser extends Document {
  agencyId: Types.ObjectId;
  role: WeddingUserRole;
  agencyRole?: WeddingAgencyRole;
  hostSide?: WeddingHostSide;
  name: string;
  phoneE164?: string;
  email?: string;
  allowedWeddingIds: Types.ObjectId[];
  weddingPermissions?: IWeddingPermissionEntry[];
  invitedByUserId?: Types.ObjectId;
  preferredLocale: string;
  lastLoginAt?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingPermissionSubSchema = new Schema<IWeddingPermissionEntry>(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    access: { type: String, enum: ['view', 'edit'], default: 'view' },
    weddingRole: {
      type: String,
      enum: ['lead_planner', 'co_planner', 'coordinator'],
      default: 'co_planner',
    },
    grantedAt: { type: Date, default: Date.now },
    grantedByUserId: { type: Schema.Types.ObjectId },
  },
  { _id: false }
);

const WeddingUserSchema = new Schema<IWeddingUser>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    role: { type: String, enum: ['planner', 'host'], required: true, index: true },
    agencyRole: {
      type: String,
      enum: ['super_admin', 'admin'],
      default: 'super_admin',
    },
    hostSide: {
      type: String,
      enum: ['bride', 'groom', 'both'],
      default: 'both',
    },
    name: { type: String, required: true, trim: true },
    phoneE164: { type: String, trim: true, sparse: true },
    email: { type: String, trim: true, lowercase: true, sparse: true },
    allowedWeddingIds: { type: [Schema.Types.ObjectId], default: [] },
    weddingPermissions: { type: [WeddingPermissionSubSchema], default: [] },
    invitedByUserId: { type: Schema.Types.ObjectId },
    preferredLocale: { type: String, default: 'en' },
    lastLoginAt: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

WeddingUserSchema.pre('save', function (next) {
  if (this.role === 'planner') {
    if (!this.agencyRole) this.agencyRole = 'super_admin';
    if (Array.isArray(this.weddingPermissions) && this.weddingPermissions.length > 0) {
      const seen = new Map<string, IWeddingPermissionEntry>();
      for (const entry of this.weddingPermissions) {
        if (!entry?.weddingId) continue;
        seen.set(String(entry.weddingId), {
          weddingId: entry.weddingId,
          access: entry.access === 'edit' ? 'edit' : 'view',
          weddingRole:
            entry.weddingRole === 'lead_planner' || entry.weddingRole === 'coordinator'
              ? entry.weddingRole
              : 'co_planner',
          grantedAt: entry.grantedAt || new Date(),
          ...(entry.grantedByUserId ? { grantedByUserId: entry.grantedByUserId } : {}),
        });
      }
      this.weddingPermissions = Array.from(seen.values());
      this.allowedWeddingIds = this.weddingPermissions.map((p) => p.weddingId);
    }
  }
  next();
});

WeddingUserSchema.index({ role: 1, phoneE164: 1 }, { sparse: true });
WeddingUserSchema.index({ role: 1, email: 1 }, { sparse: true });
WeddingUserSchema.index({ agencyId: 1, role: 1 });

export default function getWeddingUserModel() {
  return getWeddingModel<IWeddingUser>('WeddingUser', WeddingUserSchema, 'weddingUsers');
}
