import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateLead extends Document {
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  country: 'AE' | 'IN' | 'GLOBAL';
  source: 'Meta Ads' | 'Google Ads' | 'PropertyFinder' | '99acres' | 'MagicBricks' | 'Bayut' | 'Walk-in' | 'Referral';
  stage: 'New' | 'Contacted' | 'Site Visit Scheduled' | 'Visited' | 'Negotiation' | 'Booked' | 'Lost';
  score: number;
  budgetMin: number;
  budgetMax: number;
  currency: 'AED' | 'INR';
  preferredType: 'Apartment' | 'Villa' | 'Penthouse' | 'Commercial Office' | 'Retail Shop' | 'Plot';
  preferredLocations: string[];
  assignedAgent?: string;
  assignedAgentName?: string;
  slaStatus: 'healthy' | 'warning' | 'breached';
  slaDueAt?: Date;
  pipoInsight?: string;
  notes?: string;
  lastContactedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateLeadSchema = new Schema<IRealEstateLead>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    source: {
      type: String,
      enum: ['Meta Ads', 'Google Ads', 'PropertyFinder', '99acres', 'MagicBricks', 'Bayut', 'Walk-in', 'Referral'],
      default: 'Walk-in'
    },
    stage: {
      type: String,
      enum: ['New', 'Contacted', 'Site Visit Scheduled', 'Visited', 'Negotiation', 'Booked', 'Lost'],
      default: 'New'
    },
    score: { type: Number, default: 50, min: 0, max: 100 },
    budgetMin: { type: Number, default: 0 },
    budgetMax: { type: Number, default: 0 },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    preferredType: {
      type: String,
      enum: ['Apartment', 'Villa', 'Penthouse', 'Commercial Office', 'Retail Shop', 'Plot'],
      default: 'Apartment'
    },
    preferredLocations: [{ type: String }],
    assignedAgent: { type: String },
    assignedAgentName: { type: String },
    slaStatus: { type: String, enum: ['healthy', 'warning', 'breached'], default: 'healthy' },
    slaDueAt: { type: Date },
    pipoInsight: { type: String },
    notes: { type: String },
    lastContactedAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateLead ||
  mongoose.model<IRealEstateLead>('RealEstateLead', RealEstateLeadSchema);
