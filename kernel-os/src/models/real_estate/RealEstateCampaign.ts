import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateCampaign extends Document {
  tenantId: string;
  name: string;
  channel:
    | 'Meta Ads (Instagram / FB)'
    | 'Google Search & YouTube'
    | 'PropertyFinder & Bayut'
    | '99acres & MagicBricks'
    | 'CP Roadshow & Events'
    | 'Print & Hoarding';
  linkedProject: string;
  country: 'IN' | 'AE';
  currency: 'INR' | 'AED';
  budget: number;
  spent: number;
  leadsCount: number;
  siteVisitsCount: number;
  bookingsCount: number;
  status: 'Draft' | 'Active' | 'Paused' | 'Completed';
  reraDisclaimerText?: string;
  trakheesiPermit?: string;
  adCopyHeadline?: string;
  utmSource?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateCampaignSchema = new Schema<IRealEstateCampaign>(
  {
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    channel: {
      type: String,
      enum: [
        'Meta Ads (Instagram / FB)',
        'Google Search & YouTube',
        'PropertyFinder & Bayut',
        '99acres & MagicBricks',
        'CP Roadshow & Events',
        'Print & Hoarding'
      ],
      default: 'Meta Ads (Instagram / FB)'
    },
    linkedProject: { type: String, required: true, trim: true },
    country: { type: String, enum: ['IN', 'AE'], default: 'IN' },
    currency: { type: String, enum: ['INR', 'AED'], default: 'INR' },
    budget: { type: Number, required: true, min: 0 },
    spent: { type: Number, default: 0, min: 0 },
    leadsCount: { type: Number, default: 0, min: 0 },
    siteVisitsCount: { type: Number, default: 0, min: 0 },
    bookingsCount: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ['Draft', 'Active', 'Paused', 'Completed'],
      default: 'Active'
    },
    reraDisclaimerText: { type: String, trim: true },
    trakheesiPermit: { type: String, trim: true },
    adCopyHeadline: { type: String, trim: true },
    utmSource: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateCampaignSchema.index({ tenantId: 1, status: 1 });

export default mongoose.models.RealEstateCampaign ||
  mongoose.model<IRealEstateCampaign>('RealEstateCampaign', RealEstateCampaignSchema);
