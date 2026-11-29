import mongoose, { Schema, Document } from 'mongoose';

export type BuyerRequirementIntent = 'Buy' | 'Rent' | 'Invest';
export type BuyerRequirementUrgency = 'Hot' | 'Warm' | 'Exploratory';
export type BuyerRequirementStatus = 'Active' | 'Matched' | 'Visited' | 'Closed' | 'Paused';
export type BuyerPossessionTimeline =
  | 'Immediate'
  | 'Within 6 Months'
  | 'Within 1 Year'
  | '1-3 Years'
  | 'Under Construction'
  | 'Flexible';
export type BuyerFundingMode =
  | 'Home Loan'
  | 'Self Funded'
  | 'Loan + Self'
  | 'Investor / Syndicate';

export interface IRealEstateBuyerRequirement extends Document {
  tenantId: string;
  vertical: 'broker_os';
  leadId: string;
  contactName: string;
  contactPhone: string;
  title: string;
  intent: BuyerRequirementIntent;
  propertyTypes: string[];
  bhkConfig?: string;
  budgetMin: number;
  budgetMax: number;
  currency: 'INR';
  preferredLocations: string[];
  preferredCity?: string;
  possessionTimeline: BuyerPossessionTimeline;
  fundingMode: BuyerFundingMode;
  urgency: BuyerRequirementUrgency;
  status: BuyerRequirementStatus;
  assignedAgentId?: string;
  assignedAgentName?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateBuyerRequirementSchema = new Schema<IRealEstateBuyerRequirement>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    leadId: { type: String, required: true, trim: true, index: true },
    contactName: { type: String, required: true, trim: true },
    contactPhone: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    intent: {
      type: String,
      enum: ['Buy', 'Rent', 'Invest'],
      default: 'Buy',
      index: true,
    },
    propertyTypes: [{ type: String, trim: true }],
    bhkConfig: { type: String, trim: true },
    budgetMin: { type: Number, default: 0, min: 0 },
    budgetMax: { type: Number, default: 0, min: 0 },
    currency: { type: String, enum: ['INR'], default: 'INR' },
    preferredLocations: [{ type: String, trim: true }],
    preferredCity: { type: String, trim: true },
    possessionTimeline: {
      type: String,
      enum: [
        'Immediate',
        'Within 6 Months',
        'Within 1 Year',
        '1-3 Years',
        'Under Construction',
        'Flexible',
      ],
      default: 'Flexible',
    },
    fundingMode: {
      type: String,
      enum: ['Home Loan', 'Self Funded', 'Loan + Self', 'Investor / Syndicate'],
      default: 'Loan + Self',
    },
    urgency: {
      type: String,
      enum: ['Hot', 'Warm', 'Exploratory'],
      default: 'Warm',
      index: true,
    },
    status: {
      type: String,
      enum: ['Active', 'Matched', 'Visited', 'Closed', 'Paused'],
      default: 'Active',
      index: true,
    },
    assignedAgentId: { type: String, trim: true },
    assignedAgentName: { type: String, trim: true },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

RealEstateBuyerRequirementSchema.index({ tenantId: 1, vertical: 1, status: 1, urgency: 1 });
RealEstateBuyerRequirementSchema.index({ tenantId: 1, leadId: 1, createdAt: -1 });

export default mongoose.models.RealEstateBuyerRequirement ||
  mongoose.model<IRealEstateBuyerRequirement>(
    'RealEstateBuyerRequirement',
    RealEstateBuyerRequirementSchema
  );
