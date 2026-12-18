import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../core/auth/tenantQueryPlugin';

export type WorkspaceRoleVertical = 'dental' | 'salon' | 'developer_os' | 'broker_os';

export interface IWorkspaceRole extends Document {
  tenantId: string;
  vertical: WorkspaceRoleVertical;
  roleId: string;
  name: string;
  description: string;
  roleScope: 'Organisation' | 'Branch' | 'Custom';
  branchScope: string;
  assignedCount: number;
  permissions: Record<string, Record<string, boolean>>;
  additionalPrivileges: string[];
  isSystemDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const WorkspaceRoleSchema = new Schema<IWorkspaceRole>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: {
      type: String,
      enum: ['dental', 'salon', 'developer_os', 'broker_os'],
      required: true,
      index: true
    },
    roleId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: '' },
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

WorkspaceRoleSchema.index({ tenantId: 1, vertical: 1, roleId: 1 }, { unique: true });
WorkspaceRoleSchema.plugin(tenantQueryPlugin);

export default mongoose.models.WorkspaceRole ||
  mongoose.model<IWorkspaceRole>('WorkspaceRole', WorkspaceRoleSchema);
