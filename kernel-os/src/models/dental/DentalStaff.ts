import mongoose, { Schema, Document } from 'mongoose';

export type StaffStatus = 'Active' | 'Pending Invitation' | 'Suspended' | 'Deactivated';

export interface IDentalStaff extends Document {
  tenantId: string;
  staffId: string; // e.g. STF-001
  userId?: string;
  name: string;
  email: string;
  mobile?: string;
  employeeId?: string;
  roleId: string;
  roleName: string;
  branchId: string; // 'all' or specific branchId
  branchName: string;
  designation?: string;
  accountStatus: StaffStatus;
  invitationStatus?: 'Pending' | 'Accepted' | 'Expired';
  inviteToken?: string;
  inviteExpiresAt?: Date;
  avatarUrl?: string;
  accountAccess: boolean;
  permissions?: Record<string, Record<string, boolean>>;
  additionalPrivileges?: string[];
  dutyStatus?: 'online' | 'inclinic' | 'away' | 'offline';
  lastActive?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DentalStaffSchema = new Schema<IDentalStaff>(
  {
    tenantId: { type: String, required: true, index: true },
    staffId: { type: String, required: true, index: true },
    userId: { type: String, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    mobile: { type: String, trim: true },
    employeeId: { type: String, trim: true },
    roleId: { type: String, required: true, trim: true },
    roleName: { type: String, required: true, trim: true },
    branchId: { type: String, default: 'all' },
    branchName: { type: String, default: 'All Branches' },
    designation: { type: String, trim: true },
    accountStatus: {
      type: String,
      enum: ['Active', 'Pending Invitation', 'Suspended', 'Deactivated'],
      default: 'Active'
    },
    invitationStatus: {
      type: String,
      enum: ['Pending', 'Accepted', 'Expired'],
      default: 'Accepted'
    },
    inviteToken: { type: String, index: true },
    inviteExpiresAt: { type: Date },
    avatarUrl: { type: String },
    accountAccess: { type: Boolean, default: true },
    permissions: { type: Schema.Types.Mixed, default: {} },
    additionalPrivileges: [{ type: String }],
    dutyStatus: {
      type: String,
      enum: ['online', 'inclinic', 'away', 'offline'],
      default: 'inclinic'
    },
    lastActive: { type: Date }
  },
  { timestamps: true }
);

DentalStaffSchema.index({ tenantId: 1, staffId: 1 }, { unique: true });
DentalStaffSchema.index({ tenantId: 1, email: 1 });

export default (mongoose.models.DentalStaff as mongoose.Model<IDentalStaff>) ||
  mongoose.model<IDentalStaff>('DentalStaff', DentalStaffSchema);

