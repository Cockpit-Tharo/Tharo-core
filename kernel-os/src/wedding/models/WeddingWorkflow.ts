import { Schema, Document, Types } from 'mongoose';
import { getWeddingModel } from '../db/weddingConnection';

export type WeddingWorkflowCategory =
  | 'rsvp'
  | 'ceremonies'
  | 'logistics'
  | 'vendors_hosts'
  | 'post_wedding'
  | 'custom';

export type WeddingWorkflowStatus = 'draft' | 'active' | 'paused';
export type WeddingWorkflowNodeCategory = 'trigger' | 'logic' | 'action';

export type WeddingWorkflowNodeType =
  | 'trigger_rsvp_updated'
  | 'trigger_ceremony_offset'
  | 'trigger_missing_travel_or_id'
  | 'trigger_room_revealed'
  | 'trigger_ocr_extracted'
  | 'trigger_inbound_whatsapp'
  | 'trigger_daily_or_vendor_schedule'
  | 'trigger_post_wedding'
  | 'logic_if_branch'
  | 'logic_wait_delay'
  | 'logic_audience_filter'
  | 'action_send_whatsapp_template'
  | 'action_update_household_tag'
  | 'action_set_pipo_mode'
  | 'action_notify_planner_or_crew'
  | 'action_http_webhook';

export interface IWeddingWorkflowNode {
  id: string;
  type: WeddingWorkflowNodeType;
  category: WeddingWorkflowNodeCategory;
  label: string;
  position: { x: number; y: number };
  data: Record<string, any>;
}

export interface IWeddingWorkflowEdge {
  id: string;
  source: string;
  sourceHandle: string; // 'default' | 'true' | 'false'
  target: string;
  targetHandle: string; // 'default'
  label?: string;
}

export interface IWeddingWorkflow extends Document {
  agencyId: Types.ObjectId;
  weddingId: Types.ObjectId;
  name: string;
  description: string;
  category: WeddingWorkflowCategory;
  isStarterClone: boolean;
  starterKey?: string;
  status: WeddingWorkflowStatus;
  nodes: IWeddingWorkflowNode[];
  edges: IWeddingWorkflowEdge[];
  viewport: { x: number; y: number; zoom: number };
  version: number;
  stats: {
    runsCount: number;
    sentCount: number;
    skippedCount: number;
    failedCount: number;
  };
  lastRunAt?: Date;
  updatedBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WeddingWorkflowPositionSchema = new Schema<{ x: number; y: number }>(
  {
    x: { type: Number, required: true, default: 0 },
    y: { type: Number, required: true, default: 0 },
  },
  { _id: false }
);

const WeddingWorkflowNodeSchema = new Schema<IWeddingWorkflowNode>(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    type: {
      type: String,
      enum: [
        'trigger_rsvp_updated',
        'trigger_ceremony_offset',
        'trigger_missing_travel_or_id',
        'trigger_room_revealed',
        'trigger_ocr_extracted',
        'trigger_inbound_whatsapp',
        'trigger_daily_or_vendor_schedule',
        'trigger_post_wedding',
        'logic_if_branch',
        'logic_wait_delay',
        'logic_audience_filter',
        'action_send_whatsapp_template',
        'action_update_household_tag',
        'action_set_pipo_mode',
        'action_notify_planner_or_crew',
        'action_http_webhook',
      ],
      required: true,
    },
    category: {
      type: String,
      enum: ['trigger', 'logic', 'action'],
      required: true,
    },
    label: { type: String, required: true, trim: true, maxlength: 100 },
    position: {
      type: WeddingWorkflowPositionSchema,
      required: true,
      default: () => ({ x: 0, y: 0 }),
    },
    data: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const WeddingWorkflowEdgeSchema = new Schema<IWeddingWorkflowEdge>(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    source: { type: String, required: true, trim: true, maxlength: 80 },
    sourceHandle: { type: String, trim: true, default: 'default', maxlength: 40 },
    target: { type: String, required: true, trim: true, maxlength: 80 },
    targetHandle: { type: String, trim: true, default: 'default', maxlength: 40 },
    label: { type: String, trim: true, maxlength: 60 },
  },
  { _id: false }
);

const WeddingWorkflowViewportSchema = new Schema<{ x: number; y: number; zoom: number }>(
  {
    x: { type: Number, default: 80 },
    y: { type: Number, default: 60 },
    zoom: { type: Number, default: 1 },
  },
  { _id: false }
);

const WeddingWorkflowStatsSchema = new Schema<{
  runsCount: number;
  sentCount: number;
  skippedCount: number;
  failedCount: number;
}>(
  {
    runsCount: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
  },
  { _id: false }
);

const WeddingWorkflowSchema = new Schema<IWeddingWorkflow>(
  {
    agencyId: { type: Schema.Types.ObjectId, required: true, index: true },
    weddingId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, default: '', maxlength: 400 },
    category: {
      type: String,
      enum: ['rsvp', 'ceremonies', 'logistics', 'vendors_hosts', 'post_wedding', 'custom'],
      default: 'custom',
    },
    isStarterClone: { type: Boolean, default: false },
    starterKey: { type: String, trim: true, maxlength: 80 },
    status: {
      type: String,
      enum: ['draft', 'active', 'paused'],
      default: 'draft',
    },
    nodes: {
      type: [WeddingWorkflowNodeSchema],
      default: [],
      validate: {
        validator: (arr: any[]) => !Array.isArray(arr) || arr.length <= 40,
        message: 'A visual workflow can contain at most 40 nodes.',
      },
    },
    edges: { type: [WeddingWorkflowEdgeSchema], default: [] },
    viewport: {
      type: WeddingWorkflowViewportSchema,
      default: () => ({ x: 80, y: 60, zoom: 1 }),
    },
    version: { type: Number, default: 1, min: 1 },
    stats: {
      type: WeddingWorkflowStatsSchema,
      default: () => ({
        runsCount: 0,
        sentCount: 0,
        skippedCount: 0,
        failedCount: 0,
      }),
    },
    lastRunAt: { type: Date },
    updatedBy: { type: String, trim: true, maxlength: 100 },
  },
  { timestamps: true }
);

WeddingWorkflowSchema.index({ agencyId: 1, weddingId: 1, status: 1 });
WeddingWorkflowSchema.index({ agencyId: 1, weddingId: 1, updatedAt: -1 });

export default function getWeddingWorkflowModel() {
  return getWeddingModel<IWeddingWorkflow>(
    'WeddingWorkflow',
    WeddingWorkflowSchema,
    'weddingWorkflows'
  );
}
