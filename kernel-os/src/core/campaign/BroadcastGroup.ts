import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export type BroadcastGroupType = 'static' | 'dynamic';
export type DynamicRuleMatch = 'all' | 'any';
export type DynamicRuleOperator = 'equals' | 'not_equals' | 'contains' | 'in' | 'exists' | 'gt' | 'lt';

export interface IDynamicRuleCondition {
  field: string;
  operator: DynamicRuleOperator;
  value?: any;
}

export interface IBroadcastGroup extends Document {
  tenantId: mongoose.Types.ObjectId;
  name: string;
  description?: string;
  type: BroadcastGroupType;
  customerIds: mongoose.Types.ObjectId[];
  dynamicRules: {
    match: DynamicRuleMatch;
    conditions: IDynamicRuleCondition[];
  };
  allowedUserIds: mongoose.Types.ObjectId[];
  restrictedToTeams: boolean;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const DynamicRuleConditionSchema = new Schema<IDynamicRuleCondition>(
  {
    field: { type: String, required: true, trim: true },
    operator: {
      type: String,
      enum: ['equals', 'not_equals', 'contains', 'in', 'exists', 'gt', 'lt'],
      required: true,
    },
    value: { type: Schema.Types.Mixed },
  },
  { _id: false }
);

const BroadcastGroupSchema = new Schema<IBroadcastGroup>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 500, default: '' },
    type: {
      type: String,
      enum: ['static', 'dynamic'],
      default: 'static',
      index: true,
    },
    customerIds: [{ type: Schema.Types.ObjectId, ref: 'Customer' }],
    dynamicRules: {
      match: {
        type: String,
        enum: ['all', 'any'],
        default: 'all',
      },
      conditions: {
        type: [DynamicRuleConditionSchema],
        default: [],
      },
    },
    allowedUserIds: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    restrictedToTeams: { type: Boolean, default: false, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

BroadcastGroupSchema.index({ tenantId: 1, createdAt: -1 });
BroadcastGroupSchema.index({ tenantId: 1, name: 1 });
BroadcastGroupSchema.plugin(tenantQueryPlugin);

export default (mongoose.models.BroadcastGroup as mongoose.Model<IBroadcastGroup>) ||
  mongoose.model<IBroadcastGroup>('BroadcastGroup', BroadcastGroupSchema);
