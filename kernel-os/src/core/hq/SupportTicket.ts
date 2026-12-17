import mongoose, { Schema, Document } from 'mongoose';
import { tenantQueryPlugin } from '../auth/tenantQueryPlugin';

export type SupportTicketCategory =
  | 'payments_banking'
  | 'whatsapp_templates'
  | 'pos_billing'
  | 'inventory_payroll'
  | 'appointments_forms'
  | 'branches_access'
  | 'billing_plan'
  | 'bug_report'
  | 'feature_request'
  | 'general';

export type SupportTicketPriority = 'normal' | 'high' | 'urgent';

export type SupportTicketStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_for_customer'
  | 'resolved'
  | 'closed';

export interface ISupportTicketMessage {
  senderType: 'customer' | 'hq_team' | 'system';
  senderName: string;
  senderEmail?: string;
  body: string;
  createdAt: Date;
}

export interface ISupportTicket extends Document {
  ticketNumber: string;
  tenantId: mongoose.Types.ObjectId;
  tenantName: string;
  tenantSlug: string;
  vertical: string;
  branchId?: string;
  branchName?: string;
  affectedPage?: string;
  affectedPageLabel?: string;
  createdByUserId: mongoose.Types.ObjectId;
  createdByName: string;
  createdByEmail: string;
  category: SupportTicketCategory;
  priority: SupportTicketPriority;
  subject: string;
  status: SupportTicketStatus;
  messages: ISupportTicketMessage[];
  lastMessageAt: Date;
  lastReplyBy?: 'customer' | 'hq_team';
  unreadByHq: boolean;
  unreadByCustomer: boolean;
  resolvedAt?: Date | null;
  closedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const SupportTicketMessageSchema = new Schema<ISupportTicketMessage>(
  {
    senderType: {
      type: String,
      enum: ['customer', 'hq_team', 'system'],
      required: true,
    },
    senderName: { type: String, required: true, trim: true, maxlength: 120 },
    senderEmail: { type: String, trim: true, lowercase: true, maxlength: 160 },
    body: { type: String, required: true, trim: true, maxlength: 4000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const SupportTicketSchema = new Schema<ISupportTicket>(
  {
    ticketNumber: { type: String, required: true, unique: true, trim: true, uppercase: true, index: true },
    tenantId: { type: Schema.Types.ObjectId, ref: 'Tenant', required: true, index: true },
    tenantName: { type: String, required: true, trim: true },
    tenantSlug: { type: String, required: true, trim: true, lowercase: true },
    vertical: { type: String, required: true, trim: true, default: 'salon' },
    branchId: { type: String, trim: true, default: 'main' },
    branchName: { type: String, trim: true, default: '' },
    affectedPage: { type: String, trim: true, default: '' },
    affectedPageLabel: { type: String, trim: true, default: '' },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    createdByName: { type: String, required: true, trim: true },
    createdByEmail: { type: String, required: true, trim: true, lowercase: true },
    category: {
      type: String,
      enum: [
        'payments_banking',
        'whatsapp_templates',
        'pos_billing',
        'inventory_payroll',
        'appointments_forms',
        'branches_access',
        'billing_plan',
        'bug_report',
        'feature_request',
        'general',
      ],
      default: 'general',
    },
    priority: {
      type: String,
      enum: ['normal', 'high', 'urgent'],
      default: 'normal',
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    status: {
      type: String,
      enum: ['open', 'in_progress', 'waiting_for_customer', 'resolved', 'closed'],
      default: 'open',
      index: true,
    },
    messages: { type: [SupportTicketMessageSchema], default: [] },
    lastMessageAt: { type: Date, default: Date.now, index: true },
    lastReplyBy: { type: String, enum: ['customer', 'hq_team'], default: 'customer' },
    unreadByHq: { type: Boolean, default: true, index: true },
    unreadByCustomer: { type: Boolean, default: false, index: true },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

SupportTicketSchema.index({ tenantId: 1, lastMessageAt: -1 });
SupportTicketSchema.index({ status: 1, lastMessageAt: -1 });
SupportTicketSchema.plugin(tenantQueryPlugin);

const SupportTicket =
  mongoose.models.SupportTicket ||
  mongoose.model<ISupportTicket>('SupportTicket', SupportTicketSchema);

export default SupportTicket;
