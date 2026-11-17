import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstateChannelPartner extends Document {
  tenantId: string;
  agencyName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  reraNumber: string;
  country: 'IN' | 'AE';
  tier: 'Platinum CP' | 'Gold CP' | 'Silver CP' | 'International CP';
  commissionSlabPct: number;
  bookingsCount: number;
  bookedValue: number;
  commissionDisbursed: number;
  currency: 'INR' | 'AED';
  verificationStatus: 'Verified' | 'Pending Review' | 'Suspended';
  taggingProtectionDays: number;
  collateralBroadcastsCount: number;
  lastBroadcastAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateChannelPartnerSchema = new Schema<IRealEstateChannelPartner>(
  {
    tenantId: { type: String, required: true, index: true },
    agencyName: { type: String, required: true, trim: true },
    contactPerson: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, trim: true },
    reraNumber: { type: String, required: true, trim: true, index: true },
    country: { type: String, enum: ['IN', 'AE'], default: 'IN' },
    tier: {
      type: String,
      enum: ['Platinum CP', 'Gold CP', 'Silver CP', 'International CP'],
      default: 'Silver CP'
    },
    commissionSlabPct: { type: Number, required: true, min: 0, max: 25, default: 2.0 },
    bookingsCount: { type: Number, default: 0, min: 0 },
    bookedValue: { type: Number, default: 0, min: 0 },
    commissionDisbursed: { type: Number, default: 0, min: 0 },
    currency: { type: String, enum: ['INR', 'AED'], default: 'INR' },
    verificationStatus: {
      type: String,
      enum: ['Verified', 'Pending Review', 'Suspended'],
      default: 'Verified'
    },
    taggingProtectionDays: { type: Number, default: 45, min: 0, max: 365 },
    collateralBroadcastsCount: { type: Number, default: 0, min: 0 },
    lastBroadcastAt: { type: Date },
    notes: { type: String, trim: true }
  },
  { timestamps: true }
);

RealEstateChannelPartnerSchema.index({ tenantId: 1, tier: 1 });

export default mongoose.models.RealEstateChannelPartner ||
  mongoose.model<IRealEstateChannelPartner>('RealEstateChannelPartner', RealEstateChannelPartnerSchema);
