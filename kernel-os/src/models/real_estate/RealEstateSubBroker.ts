import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateSubBroker extends Document {
  tenantId: string;
  vertical: 'broker_os';
  subBrokerCode: string;
  agencyName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  reraNumber?: string;
  panNumber?: string;
  gstin?: string;
  tdsSection: '194H' | '194M';
  defaultSplitPct: number;
  kycStatus: 'Verified' | 'Pending Review' | 'Suspended';
  active: boolean;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateSubBrokerSchema = new Schema<IRealEstateSubBroker>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    subBrokerCode: { type: String, required: true, trim: true, index: true },
    agencyName: { type: String, required: true, trim: true },
    contactPerson: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
    reraNumber: { type: String, trim: true },
    panNumber: { type: String, trim: true },
    gstin: { type: String, trim: true },
    tdsSection: { type: String, enum: ['194H', '194M'], default: '194H' },
    defaultSplitPct: { type: Number, default: 50, min: 0, max: 100 },
    kycStatus: {
      type: String,
      enum: ['Verified', 'Pending Review', 'Suspended'],
      default: 'Verified'
    },
    active: { type: Boolean, default: true },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateSubBrokerSchema.index({ tenantId: 1, vertical: 1, active: 1 });

export default mongoose.models.RealEstateSubBroker ||
  mongoose.model<IRealEstateSubBroker>('RealEstateSubBroker', RealEstateSubBrokerSchema);
