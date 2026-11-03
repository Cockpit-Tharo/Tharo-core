import mongoose, { Schema, Document } from 'mongoose';

export interface IDentalRole extends Document {
  tenantId: string;
  roleId: string;
  name: string;
  description: string;
  roleScope: 'Organisation' | 'Branch' | 'Custom';
  branchScope: string; // 'All Branches' or comma-separated branchIds
  assignedCount: number;
  permissions: Record<string, Record<string, boolean>>; // { [module]: { [action]: boolean } }
  additionalPrivileges: string[];
  isSystemDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const DentalRoleSchema = new Schema<IDentalRole>(
  {
    tenantId: { type: String, required: true, index: true },
    roleId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    roleScope: {
      type: String,
      enum: ['Organisation', 'Branch', 'Custom'],
      default: 'Organisation'
    },
    branchScope: { type: String, default: 'All Branches' },
    assignedCount: { type: Number, default: 0 },
    permissions: { type: Schema.Types.Mixed, default: {} },
    additionalPrivileges: [{ type: String }],
    isSystemDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true }
  },
  { timestamps: true }
);

DentalRoleSchema.index({ tenantId: 1, roleId: 1 }, { unique: true });

export default mongoose.models.DentalRole || mongoose.model<IDentalRole>('DentalRole', DentalRoleSchema);

