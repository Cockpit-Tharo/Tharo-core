import mongoose, { Schema, Document } from 'mongoose';

export type ActivityTaskType =
  | 'Callback'
  | 'Follow-up'
  | 'Document Pickup'
  | 'Builder Meeting'
  | 'Site Visit Prep';

export type ActivityTaskPriority = 'High' | 'Medium' | 'Low';
export type ActivityTaskStatus = 'Open' | 'Completed' | 'Snoozed' | 'Cancelled';

export interface IRealEstateActivityTask extends Document {
  tenantId: string;
  vertical: 'broker_os' | 'developer_os';
  taskCode: string;
  title: string;
  type: ActivityTaskType;
  leadId?: string;
  dealId?: string;
  propertyId?: string;
  visitId?: string;
  clientName?: string;
  clientPhone?: string;
  propertyTitle?: string;
  dueAt: Date;
  snoozedUntil?: Date;
  completedAt?: Date;
  priority: ActivityTaskPriority;
  assignedTo: string;
  status: ActivityTaskStatus;
  outcomeNote?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateActivityTaskSchema = new Schema<IRealEstateActivityTask>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: {
      type: String,
      enum: ['broker_os', 'developer_os'],
      default: 'broker_os',
      index: true
    },
    taskCode: { type: String, required: true, trim: true, index: true },
    title: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: ['Callback', 'Follow-up', 'Document Pickup', 'Builder Meeting', 'Site Visit Prep'],
      default: 'Callback'
    },
    leadId: { type: String, trim: true, index: true },
    dealId: { type: String, trim: true, index: true },
    propertyId: { type: String, trim: true, index: true },
    visitId: { type: String, trim: true, index: true },
    clientName: { type: String, trim: true },
    clientPhone: { type: String, trim: true },
    propertyTitle: { type: String, trim: true },
    dueAt: { type: Date, required: true, index: true },
    snoozedUntil: { type: Date },
    completedAt: { type: Date },
    priority: {
      type: String,
      enum: ['High', 'Medium', 'Low'],
      default: 'Medium'
    },
    assignedTo: { type: String, default: 'Rohan Deshmukh', trim: true },
    status: {
      type: String,
      enum: ['Open', 'Completed', 'Snoozed', 'Cancelled'],
      default: 'Open',
      index: true
    },
    outcomeNote: { type: String, trim: true },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateActivityTaskSchema.index({ tenantId: 1, vertical: 1, dueAt: 1 });
RealEstateActivityTaskSchema.index({ tenantId: 1, vertical: 1, status: 1 });

export default mongoose.models.RealEstateActivityTask ||
  mongoose.model<IRealEstateActivityTask>('RealEstateActivityTask', RealEstateActivityTaskSchema);
