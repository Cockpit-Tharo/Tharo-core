import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateOffer {
  offeredBy: 'Buyer' | 'Developer' | 'Seller';
  amount: number;
  terms?: string;
  date: Date;
  status: 'Pending' | 'Accepted' | 'Rejected' | 'Countered';
}

export interface IRealEstateDeal extends Document {
  tenantId: string;
  dealNumber: string;
  clientName: string;
  clientPhone: string;
  agentName: string;
  propertyOrUnitTitle: string;
  dealType: 'Sale' | 'Lease' | 'Off-Plan Booking';
  dealValue: number;
  commissionPercentage: number;
  grossCommission: number;
  currency: 'AED' | 'INR';
  stage: 'Qualified' | 'Proposal' | 'Negotiation' | 'Token Received' | 'Agreement Executed' | 'Closed Won' | 'Closed Lost';
  country: 'AE' | 'IN' | 'GLOBAL';
  offers: IRealEstateOffer[];
  expectedCloseDate: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateOfferSchema = new Schema<IRealEstateOffer>(
  {
    offeredBy: { type: String, enum: ['Buyer', 'Developer', 'Seller'], required: true },
    amount: { type: Number, required: true },
    terms: { type: String },
    date: { type: Date, default: Date.now },
    status: { type: String, enum: ['Pending', 'Accepted', 'Rejected', 'Countered'], default: 'Pending' }
  },
  { _id: false }
);

const RealEstateDealSchema = new Schema<IRealEstateDeal>(
  {
    tenantId: { type: String, required: true, index: true },
    dealNumber: { type: String, required: true, trim: true, index: true },
    clientName: { type: String, required: true },
    clientPhone: { type: String, required: true },
    agentName: { type: String, required: true },
    propertyOrUnitTitle: { type: String, required: true },
    dealType: {
      type: String,
      enum: ['Sale', 'Lease', 'Off-Plan Booking'],
      default: 'Sale'
    },
    dealValue: { type: Number, required: true },
    commissionPercentage: { type: Number, default: 2 },
    grossCommission: { type: Number, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    stage: {
      type: String,
      enum: ['Qualified', 'Proposal', 'Negotiation', 'Token Received', 'Agreement Executed', 'Closed Won', 'Closed Lost'],
      default: 'Qualified'
    },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    offers: [RealEstateOfferSchema],
    expectedCloseDate: { type: Date, required: true },
    notes: { type: String }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateDeal ||
  mongoose.model<IRealEstateDeal>('RealEstateDeal', RealEstateDealSchema);
