import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export type FlowFieldType = 'text' | 'textarea' | 'select' | 'date' | 'phone' | 'number';

export interface IFlowField {
  key: string;
  label: string;
  type: FlowFieldType;
  required?: boolean;
  placeholder?: string;
  options?: string[];
}

export interface IWhatsAppFlow extends Document {
  tenantId: mongoose.Types.ObjectId;
  vertical: 'dental' | 'salon' | 'developer_os' | 'broker_os' | 'general';
  flowType: 'booking' | 'intake' | 'feedback' | 'site_visit' | 'custom';
  name: string;
  description?: string;
  metaFlowId: string;
  screenId: string;
  headerText?: string;
  bodyText: string;
  footerText?: string;
  ctaLabel: string;
  fields: IFlowField[];
  status: 'DRAFT' | 'PUBLISHED' | 'DEPRECATED';
  submissionCount: number;
  lastSentAt?: Date;
  lastSubmissionAt?: Date;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const FlowFieldSchema = new Schema<IFlowField>(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['text', 'textarea', 'select', 'date', 'phone', 'number'],
      default: 'text',
    },
    required: { type: Boolean, default: true },
    placeholder: { type: String, trim: true },
    options: [{ type: String }],
  },
  { _id: false }
);

const WhatsAppFlowSchema = new Schema<IWhatsAppFlow>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    vertical: {
      type: String,
      enum: ['dental', 'salon', 'developer_os', 'broker_os', 'general'],
      default: 'general',
      index: true,
    },
    flowType: {
      type: String,
      enum: ['booking', 'intake', 'feedback', 'site_visit', 'custom'],
      default: 'custom',
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 400 },
    metaFlowId: { type: String, required: true, trim: true, index: true },
    screenId: { type: String, default: 'INIT', trim: true },
    headerText: { type: String, trim: true, maxlength: 60 },
    bodyText: { type: String, required: true, trim: true, maxlength: 1024 },
    footerText: { type: String, trim: true, maxlength: 60 },
    ctaLabel: { type: String, default: 'Open Form', trim: true, maxlength: 20 },
    fields: { type: [FlowFieldSchema], default: [] },
    status: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED', 'DEPRECATED'],
      default: 'PUBLISHED',
      index: true,
    },
    submissionCount: { type: Number, default: 0 },
    lastSentAt: { type: Date },
    lastSubmissionAt: { type: Date },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

WhatsAppFlowSchema.index({ tenantId: 1, vertical: 1, isDeleted: 1 });
WhatsAppFlowSchema.plugin(tenantQueryPlugin);

export default mongoose.models.WhatsAppFlow ||
  mongoose.model<IWhatsAppFlow>('WhatsAppFlow', WhatsAppFlowSchema);
