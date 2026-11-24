import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateLeadActivity {
  type: 'Note' | 'Call' | 'WhatsApp' | 'Site Visit' | 'EOI Token' | 'Recovery Nudge';
  summary: string;
  actor: string;
  createdAt: Date;
}

export interface IRealEstateLead extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  name: string;
  fullName?: string;
  phone: string;
  email?: string;
  country: 'AE' | 'IN' | 'GLOBAL';
  source:
    | 'Meta Ads'
    | 'Google Ads'
    | 'PropertyFinder'
    | '99acres'
    | 'MagicBricks'
    | 'Bayut'
    | 'Walk-in'
    | 'Referral'
    | 'Channel Partner'
    | 'Dynamic Micro-Listing'
    | 'Website';
  stage: 'New' | 'Contacted' | 'Site Visit Scheduled' | 'Visited' | 'Negotiation' | 'Booked' | 'Lost';
  score: number;
  budgetMin: number;
  budgetMax: number;
  currency: 'AED' | 'INR';
  preferredType: 'Apartment' | 'Villa' | 'Penthouse' | 'Commercial Office' | 'Retail Shop' | 'Plot';
  preferredLocations: string[];
  preferredCommunity?: string;
  preferredCity?: string;
  bedroomPreference?: string;
  propertyTypeInterest?: string;
  rating?: 'Hot' | 'Warm' | 'Cold';
  interestedProject?: string;
  channelPartnerName?: string;
  eoiAmount?: number;
  eoiReceiptNumber?: string;
  assignedAgent?: string;
  assignedAgentName?: string;
  slaStatus: 'healthy' | 'warning' | 'breached';
  slaDueAt?: Date;
  pipoInsight?: string;
  notes?: string;
  activities?: IRealEstateLeadActivity[];
  lastContactedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateLeadActivitySchema = new Schema<IRealEstateLeadActivity>(
  {
    type: {
      type: String,
      enum: ['Note', 'Call', 'WhatsApp', 'Site Visit', 'EOI Token', 'Recovery Nudge'],
      default: 'Note'
    },
    summary: { type: String, required: true, trim: true },
    actor: { type: String, default: 'Sales Desk', trim: true },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const RealEstateLeadSchema = new Schema<IRealEstateLead>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    name: { type: String, required: true, trim: true },
    fullName: { type: String, trim: true },
    phone: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    source: {
      type: String,
      enum: [
        'Meta Ads',
        'Google Ads',
        'PropertyFinder',
        '99acres',
        'MagicBricks',
        'Bayut',
        'Walk-in',
        'Referral',
        'Channel Partner',
        'Dynamic Micro-Listing',
        'Website'
      ],
      default: 'Walk-in'
    },
    stage: {
      type: String,
      enum: ['New', 'Contacted', 'Site Visit Scheduled', 'Visited', 'Negotiation', 'Booked', 'Lost'],
      default: 'New'
    },
    score: { type: Number, default: 50, min: 0, max: 100 },
    budgetMin: { type: Number, default: 0, min: 0 },
    budgetMax: { type: Number, default: 0, min: 0 },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    preferredType: {
      type: String,
      enum: ['Apartment', 'Villa', 'Penthouse', 'Commercial Office', 'Retail Shop', 'Plot'],
      default: 'Apartment'
    },
    preferredLocations: [{ type: String }],
    preferredCommunity: { type: String, trim: true },
    preferredCity: { type: String, trim: true },
    bedroomPreference: { type: String, trim: true },
    propertyTypeInterest: { type: String, trim: true },
    rating: { type: String, enum: ['Hot', 'Warm', 'Cold'], default: 'Warm' },
    interestedProject: { type: String, trim: true },
    channelPartnerName: { type: String, trim: true },
    eoiAmount: { type: Number, min: 0, default: 0 },
    eoiReceiptNumber: { type: String, trim: true },
    assignedAgent: { type: String },
    assignedAgentName: { type: String },
    slaStatus: { type: String, enum: ['healthy', 'warning', 'breached'], default: 'healthy' },
    slaDueAt: { type: Date },
    pipoInsight: { type: String },
    notes: { type: String },
    activities: [RealEstateLeadActivitySchema],
    lastContactedAt: { type: Date }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateLead ||
  mongoose.model<IRealEstateLead>('RealEstateLead', RealEstateLeadSchema);
