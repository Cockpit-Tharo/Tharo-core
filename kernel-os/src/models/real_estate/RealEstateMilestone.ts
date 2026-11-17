import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateMilestone extends Document {
  tenantId: string;
  projectId: string;
  projectName: string;
  tower: string;
  name: string;
  sequence: number;
  targetDate: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Delayed';
  progress: number;
  paymentPercentage: number;
  architectCert: string;
  reraFormNumber?: string;
  demandIssuedCount: number;
  demandBilledAmount: number;
  currency: 'INR' | 'AED';
  completedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateMilestoneSchema = new Schema<IRealEstateMilestone>(
  {
    tenantId: { type: String, required: true, index: true },
    projectId: { type: String, required: true, trim: true, index: true },
    projectName: { type: String, required: true, trim: true },
    tower: { type: String, required: true, trim: true, default: 'Tower A' },
    name: { type: String, required: true, trim: true },
    sequence: { type: Number, default: 1, min: 1, max: 1000 },
    targetDate: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Scheduled', 'In Progress', 'Completed', 'Delayed'],
      default: 'Scheduled'
    },
    progress: { type: Number, default: 0, min: 0, max: 100 },
    paymentPercentage: { type: Number, default: 10, min: 0, max: 100 },
    architectCert: { type: String, default: 'Pending Architect Inspection', trim: true },
    reraFormNumber: { type: String, default: 'Form-1 Architect Cert', trim: true },
    demandIssuedCount: { type: Number, default: 0, min: 0 },
    demandBilledAmount: { type: Number, default: 0, min: 0 },
    currency: { type: String, enum: ['INR', 'AED'], default: 'INR' },
    completedAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateMilestoneSchema.index({ tenantId: 1, projectName: 1, sequence: 1 });

export default mongoose.models.RealEstateMilestone ||
  mongoose.model<IRealEstateMilestone>('RealEstateMilestone', RealEstateMilestoneSchema);
