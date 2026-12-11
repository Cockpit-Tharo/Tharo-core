import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export interface IWorkflowNode {
  id: string;
  type: string;
  label: string;
  category: 'trigger' | 'messaging' | 'connectors' | 'logic' | 'crm';
  x: number;
  y: number;
  config: Record<string, any>;
}

export interface IWorkflowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  label?: string;
}

export interface IWorkflowTriggerConfig {
  weekdays?: number[];
  timeHHMM?: string;
  timezone?: string;
  broadcastGroupId?: string;
  tagFilter?: string;
  lastWeeklyRunSlot?: string;
  customEventKey?: string;
  hookSecret?: string;
}

export interface IWorkflow extends Document {
  tenantId: mongoose.Types.ObjectId;
  vertical?: 'dental' | 'salon' | 'developer_os' | 'broker_os';
  name: string;
  description?: string;
  enabled: boolean;
  triggerType: string;
  triggerConfig?: IWorkflowTriggerConfig;
  nodes: IWorkflowNode[];
  edges: IWorkflowEdge[];
  executionStats: {
    totalRuns: number;
    successfulRuns: number;
    failedRuns: number;
    lastRunAt?: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const WorkflowNodeSchema = new Schema<IWorkflowNode>({
  id: { type: String, required: true },
  type: { type: String, required: true },
  label: { type: String, required: true },
  category: { 
    type: String, 
    enum: ['trigger', 'messaging', 'connectors', 'logic', 'crm'],
    required: true 
  },
  x: { type: Number, required: true, default: 0 },
  y: { type: Number, required: true, default: 0 },
  config: { type: Schema.Types.Mixed, default: {} }
}, { _id: false });

const WorkflowEdgeSchema = new Schema<IWorkflowEdge>({
  id: { type: String, required: true },
  source: { type: String, required: true },
  target: { type: String, required: true },
  sourceHandle: { type: String },
  targetHandle: { type: String },
  label: { type: String }
}, { _id: false });

const WorkflowSchema = new Schema<IWorkflow>({
  tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
  vertical: {
    type: String,
    enum: ['dental', 'salon', 'developer_os', 'broker_os'],
    index: true
  },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  enabled: { type: Boolean, default: true, index: true },
  triggerType: { type: String, default: 'ctwa_lead' },
  triggerConfig: {
    weekdays: { type: [Number], default: undefined },
    timeHHMM: { type: String, trim: true },
    timezone: { type: String, trim: true },
    broadcastGroupId: { type: String, trim: true },
    tagFilter: { type: String, trim: true },
    lastWeeklyRunSlot: { type: String, trim: true },
    customEventKey: { type: String, trim: true },
    hookSecret: { type: String, trim: true }
  },
  nodes: [WorkflowNodeSchema],
  edges: [WorkflowEdgeSchema],
  executionStats: {
    totalRuns: { type: Number, default: 0 },
    successfulRuns: { type: Number, default: 0 },
    failedRuns: { type: Number, default: 0 },
    lastRunAt: { type: Date }
  }
}, { timestamps: true });

WorkflowSchema.plugin(tenantQueryPlugin);

export default mongoose.model<IWorkflow>('Workflow', WorkflowSchema);
