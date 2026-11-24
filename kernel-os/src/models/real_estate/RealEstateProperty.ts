import mongoose, { Schema, Document } from 'mongoose';
import { IVastuDetails, VastuDetailsSchema } from './RealEstateUnit';

export interface IRealEstateProperty extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  title: string;
  propertyCode: string;
  country: 'AE' | 'IN' | 'GLOBAL';
  city: string;
  community: string;
  address: string;
  propertyType: 'Apartment' | 'Villa' | 'Townhouse' | 'Penthouse' | 'Office' | 'Retail' | 'Plot' | 'Industrial';
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  bedrooms: number;
  bathrooms: number;
  builtUpAreaSqFt: number;
  carpetAreaSqFt?: number;
  plotAreaSqFt?: number;
  price: number;
  currency: 'AED' | 'INR';
  pricePerSqFt: number;
  status: 'Active' | 'Under Offer' | 'Sold' | 'Rented' | 'Draft';
  images: string[];
  permitNumber?: string;
  furnishingStatus: 'Furnished' | 'Semi-Furnished' | 'Unfurnished';
  featured: boolean;
  assignedAgent?: string;
  assignedAgentName?: string;
  portalSyndication: {
    propertyFinder?: boolean;
    bayut?: boolean;
    ninetyNineAcres?: boolean;
    magicBricks?: boolean;
  };

  // ── Indian Brokerage Multi-Category & MLS Vault ──
  inventoryCategory?: 'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network';
  ownerDetails?: {
    name?: string;
    phone?: string;
    flatNumber?: string;
    isMaskedForCoBroking?: boolean;
    unmaskRequested?: boolean;
  };
  developerDetails?: {
    builderName?: string;
    projectReraId?: string;
    possessionDate?: string;
    constructionStatus?: 'Under Construction' | 'Ready to Move' | 'New Launch';
  };
  coBrokingDetails?: {
    isSharedOnNetwork?: boolean;
    partnerBrokerName?: string;
    partnerReraId?: string;
    splitTerms?: string;
    listingLocked?: boolean;
  };
  floorPlanUrl?: string;
  vastu?: IVastuDetails;
  comparativeInsights?: {
    vastuRank?: string;
    carpetEfficiencyPercent?: number;
    floorPremiumTag?: string;
  };

  createdAt: Date;
  updatedAt: Date;
}

const RealEstatePropertySchema = new Schema<IRealEstateProperty>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'broker_os', index: true },
    title: { type: String, required: true, trim: true },
    propertyCode: { type: String, required: true, trim: true, index: true },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    city: { type: String, required: true, trim: true },
    community: { type: String, required: true, trim: true },
    address: { type: String, required: true },
    propertyType: {
      type: String,
      enum: ['Apartment', 'Villa', 'Townhouse', 'Penthouse', 'Office', 'Retail', 'Plot', 'Industrial'],
      default: 'Apartment'
    },
    listingType: { type: String, enum: ['Sale', 'Rent', 'Off-Plan'], default: 'Sale' },
    bedrooms: { type: Number, default: 2 },
    bathrooms: { type: Number, default: 2 },
    builtUpAreaSqFt: { type: Number, required: true },
    carpetAreaSqFt: { type: Number },
    plotAreaSqFt: { type: Number },
    price: { type: Number, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    pricePerSqFt: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ['Active', 'Under Offer', 'Sold', 'Rented', 'Draft'],
      default: 'Active'
    },
    images: [{ type: String }],
    permitNumber: { type: String },
    furnishingStatus: {
      type: String,
      enum: ['Furnished', 'Semi-Furnished', 'Unfurnished'],
      default: 'Semi-Furnished'
    },
    featured: { type: Boolean, default: false },
    assignedAgent: { type: String },
    assignedAgentName: { type: String },
    portalSyndication: {
      propertyFinder: { type: Boolean, default: false },
      bayut: { type: Boolean, default: false },
      ninetyNineAcres: { type: Boolean, default: false },
      magicBricks: { type: Boolean, default: false }
    },

    // Broker Category & Co-Broking Schema
    inventoryCategory: {
      type: String,
      enum: ['Primary Developer', 'Resale Direct', 'Rental', 'Co-Broking Network'],
      default: 'Primary Developer'
    },
    ownerDetails: {
      name: { type: String },
      phone: { type: String },
      flatNumber: { type: String },
      isMaskedForCoBroking: { type: Boolean, default: false },
      unmaskRequested: { type: Boolean, default: false }
    },
    developerDetails: {
      builderName: { type: String },
      projectReraId: { type: String },
      possessionDate: { type: String },
      constructionStatus: {
        type: String,
        enum: ['Under Construction', 'Ready to Move', 'New Launch'],
        default: 'Under Construction'
      }
    },
    coBrokingDetails: {
      isSharedOnNetwork: { type: Boolean, default: false },
      partnerBrokerName: { type: String },
      partnerReraId: { type: String },
      splitTerms: { type: String, default: '50:50 Commission Split' },
      listingLocked: { type: Boolean, default: false }
    },
    floorPlanUrl: { type: String },
    vastu: VastuDetailsSchema,
    comparativeInsights: {
      vastuRank: { type: String },
      carpetEfficiencyPercent: { type: Number },
      floorPremiumTag: { type: String }
    }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateProperty ||
  mongoose.model<IRealEstateProperty>('RealEstateProperty', RealEstatePropertySchema);
