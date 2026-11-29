import mongoose, { Schema, Document } from 'mongoose';

export type ListingImportSource = 'WhatsApp Group' | 'CSV Upload' | 'Portal Export' | 'Partner Forward';
export type ListingImportStatus = 'Pending Review' | 'Published' | 'Rejected';

export interface IRealEstateListingImport extends Document {
  tenantId: string;
  vertical: 'broker_os';
  sourceChannel: ListingImportSource;
  rawSnippet?: string;
  title: string;
  city: string;
  community: string;
  propertyType: string;
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  inventoryCategory: 'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network';
  bedrooms: number;
  carpetAreaSqFt?: number;
  price: number;
  currency: 'INR';
  ownerMasked: boolean;
  partnerBrokerName?: string;
  splitTerms?: string;
  status: ListingImportStatus;
  publishedPropertyId?: string;
  reviewedBy?: string;
  reviewedAt?: Date;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstateListingImportSchema = new Schema<IRealEstateListingImport>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['broker_os'], default: 'broker_os', index: true },
    sourceChannel: {
      type: String,
      enum: ['WhatsApp Group', 'CSV Upload', 'Portal Export', 'Partner Forward'],
      default: 'WhatsApp Group',
    },
    rawSnippet: { type: String, trim: true },
    title: { type: String, required: true, trim: true },
    city: { type: String, default: 'Mumbai', trim: true },
    community: { type: String, default: '', trim: true },
    propertyType: { type: String, default: 'Apartment', trim: true },
    listingType: { type: String, enum: ['Sale', 'Rent', 'Off-Plan'], default: 'Sale' },
    inventoryCategory: {
      type: String,
      enum: ['Primary Developer', 'Resale Direct', 'Rental', 'Co-Broking Network'],
      default: 'Resale Direct',
    },
    bedrooms: { type: Number, default: 2, min: 0, max: 20 },
    carpetAreaSqFt: { type: Number, default: 0, min: 0 },
    price: { type: Number, default: 0, min: 0 },
    currency: { type: String, enum: ['INR'], default: 'INR' },
    ownerMasked: { type: Boolean, default: true },
    partnerBrokerName: { type: String, trim: true },
    splitTerms: { type: String, default: '50/50', trim: true },
    status: {
      type: String,
      enum: ['Pending Review', 'Published', 'Rejected'],
      default: 'Pending Review',
      index: true,
    },
    publishedPropertyId: { type: String, trim: true },
    reviewedBy: { type: String, trim: true },
    reviewedAt: { type: Date },
    notes: { type: String, trim: true },
  },
  { timestamps: true }
);

RealEstateListingImportSchema.index({ tenantId: 1, vertical: 1, status: 1, createdAt: -1 });

export default mongoose.models.RealEstateListingImport ||
  mongoose.model<IRealEstateListingImport>(
    'RealEstateListingImport',
    RealEstateListingImportSchema
  );
