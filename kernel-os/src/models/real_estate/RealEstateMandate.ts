import mongoose, { Schema, Document } from 'mongoose';

export type MandateType =
  | 'Sole Selling'
  | 'Exclusive Post-OC'
  | 'Co-Mandate'
  | 'Managed Leasing Desk';

export type MandateStatus = 'Active' | 'Paused' | 'Expired' | 'Closed';

export interface IRealEstateMandate extends Document {
  tenantId: string;
  vertical: 'broker_os';
  mandateCode: string;
  projectId: string;
  projectName: string;
  developerName: string;
  developerContactName?: string;
  developerContactPhone?: string;
  reraNumber?: string;
  mandateType: MandateType;
  status: MandateStatus;
  commissionSlabPct: number;
  volumeAcceleratorPct?: number;
  subBrokerDefaultSplitPct?: number;
  leadProtectionDays: number;
  targetUnits: number;
  unitsSoldCount: number;
  validFrom: Date;
  validTo: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateMandateSchema = new Schema<IRealEstateMandate>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    mandateCode: { type: String, required: true, trim: true, index: true },
    projectId: { type: String, required: true, trim: true, index: true },
    projectName: { type: String, required: true, trim: true },
    developerName: { type: String, required: true, trim: true },
    developerContactName: { type: String, trim: true },
    developerContactPhone: { type: String, trim: true },
    reraNumber: { type: String, trim: true },
    mandateType: {
      type: String,
      enum: ['Sole Selling', 'Exclusive Post-OC', 'Co-Mandate', 'Managed Leasing Desk'],
      default: 'Sole Selling'
    },
    status: {
      type: String,
      enum: ['Active', 'Paused', 'Expired', 'Closed'],
      default: 'Active'
    },
    commissionSlabPct: { type: Number, default: 2.5, min: 0, max: 25 },
    volumeAcceleratorPct: { type: Number, default: 0, min: 0, max: 15 },
    subBrokerDefaultSplitPct: { type: Number, default: 50, min: 0, max: 100 },
    leadProtectionDays: { type: Number, default: 45, min: 1, max: 365 },
    targetUnits: { type: Number, default: 20, min: 1 },
    unitsSoldCount: { type: Number, default: 0, min: 0 },
    validFrom: { type: Date, required: true, default: Date.now },
    validTo: { type: Date, required: true },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateMandateSchema.index({ tenantId: 1, vertical: 1, status: 1 });

export default mongoose.models.RealEstateMandate ||
  mongoose.model<IRealEstateMandate>('RealEstateMandate', RealEstateMandateSchema);
