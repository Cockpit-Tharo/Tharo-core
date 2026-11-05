import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateCommission extends Document {
  tenantId: string;
  dealNumber: string;
  clientName: string;
  propertyTitle: string;
  dealValue: number;
  grossCommission: number;
  agentName: string;
  agentSharePercentage: number;
  agentPayout: number;
  teamLeadOverride: number;
  brokerageRetention: number;
  tdsDeduction: number;
  currency: 'AED' | 'INR';
  payoutStatus: 'Pending Approval' | 'Approved' | 'Disbursed';
  disbursedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateCommissionSchema = new Schema<IRealEstateCommission>(
  {
    tenantId: { type: String, required: true, index: true },
    dealNumber: { type: String, required: true, trim: true, index: true },
    clientName: { type: String, required: true },
    propertyTitle: { type: String, required: true },
    dealValue: { type: Number, required: true },
    grossCommission: { type: Number, required: true },
    agentName: { type: String, required: true },
    agentSharePercentage: { type: Number, required: true },
    agentPayout: { type: Number, required: true },
    teamLeadOverride: { type: Number, default: 0 },
    brokerageRetention: { type: Number, required: true },
    tdsDeduction: { type: Number, default: 0 },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    payoutStatus: {
      type: String,
      enum: ['Pending Approval', 'Approved', 'Disbursed'],
      default: 'Pending Approval'
    },
    disbursedAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateCommission ||
  mongoose.model<IRealEstateCommission>('RealEstateCommission', RealEstateCommissionSchema);
