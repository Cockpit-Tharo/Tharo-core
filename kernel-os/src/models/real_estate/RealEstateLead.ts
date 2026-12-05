import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateLeadActivity {
  type: 'Note' | 'Call' | 'WhatsApp' | 'Site Visit' | 'EOI Token' | 'Recovery Nudge';
  summary: string;
  actor: string;
  createdAt: Date;
}

export interface IDeveloperRegistration {
  registrationCode: string;
  developerName: string;
  projectName: string;
  submittedAt: Date;
  validityDays: number;
  expiresAt: Date;
  status: 'Submitted' | 'Accepted' | 'Rejected - Duplicate' | 'Expired' | 'Converted';
  conflictReason?: string;
  acknowledgementRef?: string;
  registeredBy?: string;
  channelPartnerName?: string;
  submittedVia?: 'Tharo Developer Portal' | 'WhatsApp' | 'Email / Portal';
  notes?: string;
}

export interface IRealEstateLead extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  recordType?: 'database' | 'lead';
  customerId?: string;
  segments?: string[];
  batchId?: string;
  batchName?: string;
  promotedToLeadAt?: Date;
  promotedBy?: string;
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
    | 'Housing.com'
    | 'Bayut'
    | 'Walk-in'
    | 'Referral'
    | 'Channel Partner'
    | 'Dynamic Micro-Listing'
    | 'Website'
    | 'Database Import'
    | 'CSV Import';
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
  assignedAgentId?: string;
  assignedAgentName?: string;
  slaStatus: 'healthy' | 'warning' | 'breached';
  slaDueAt?: Date;
  nextFollowUpAt?: Date;
  lastCallAt?: Date;
  lastCallMode?: 'twilio' | 'plivo' | 'manual' | 'whatsapp_voip';
  lastCallOutcome?: string;
  lastCallSummary?: string;
  lastCallSentiment?: string;
  callCount?: number;
  firstCallAt?: Date;
  firstCallTatMinutes?: number;
  developerRegistrations?: IDeveloperRegistration[];
  externalPortal?: string;
  externalLeadId?: string;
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

const DeveloperRegistrationSchema = new Schema<IDeveloperRegistration>(
  {
    registrationCode: { type: String, required: true, trim: true },
    developerName: { type: String, required: true, trim: true },
    projectName: { type: String, required: true, trim: true },
    submittedAt: { type: Date, default: Date.now },
    validityDays: { type: Number, default: 45, min: 1, max: 365 },
    expiresAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Submitted', 'Accepted', 'Rejected - Duplicate', 'Expired', 'Converted'],
      default: 'Accepted'
    },
    conflictReason: { type: String, trim: true },
    acknowledgementRef: { type: String, trim: true },
    registeredBy: { type: String, trim: true },
    channelPartnerName: { type: String, trim: true },
    submittedVia: {
      type: String,
      enum: ['Tharo Developer Portal', 'WhatsApp', 'Email / Portal'],
      default: 'Tharo Developer Portal'
    },
    notes: { type: String, trim: true }
  },
  { _id: false }
);

const RealEstateLeadSchema = new Schema<IRealEstateLead>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    recordType: { type: String, enum: ['database', 'lead'], default: 'lead', index: true },
    customerId: { type: String, trim: true, index: true },
    segments: [{ type: String, trim: true }],
    batchId: { type: String, trim: true, index: true },
    batchName: { type: String, trim: true, index: true },
    promotedToLeadAt: { type: Date },
    promotedBy: { type: String, trim: true },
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
        'Housing.com',
        'Bayut',
        'Walk-in',
        'Referral',
        'Channel Partner',
        'Dynamic Micro-Listing',
        'Website',
        'Database Import',
        'CSV Import'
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
    assignedAgentId: { type: String, trim: true, index: true },
    assignedAgentName: { type: String },
    slaStatus: { type: String, enum: ['healthy', 'warning', 'breached'], default: 'healthy' },
    slaDueAt: { type: Date },
    nextFollowUpAt: { type: Date },
    lastCallAt: { type: Date },
    lastCallMode: { type: String, enum: ['twilio', 'plivo', 'manual', 'whatsapp_voip'] },
    lastCallOutcome: { type: String, trim: true },
    lastCallSummary: { type: String, trim: true },
    lastCallSentiment: { type: String, trim: true },
    callCount: { type: Number, default: 0, min: 0 },
    firstCallAt: { type: Date },
    firstCallTatMinutes: { type: Number, min: 0 },
    developerRegistrations: [DeveloperRegistrationSchema],
    externalPortal: { type: String, trim: true },
    externalLeadId: { type: String, trim: true },
    pipoInsight: { type: String },
    notes: { type: String },
    activities: [RealEstateLeadActivitySchema],
    lastContactedAt: { type: Date }
  },
  { timestamps: true }
);

RealEstateLeadSchema.index({ tenantId: 1, vertical: 1, recordType: 1, updatedAt: -1 });
RealEstateLeadSchema.index({ tenantId: 1, vertical: 1, segments: 1 });
RealEstateLeadSchema.index({ tenantId: 1, vertical: 1, assignedAgentName: 1 });
RealEstateLeadSchema.index({ tenantId: 1, externalPortal: 1, externalLeadId: 1 }, { sparse: true });

export default mongoose.models.RealEstateLead ||
  mongoose.model<IRealEstateLead>('RealEstateLead', RealEstateLeadSchema);
