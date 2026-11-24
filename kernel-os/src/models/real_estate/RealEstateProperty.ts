import mongoose, { Schema, Document } from 'mongoose';
import { IVastuDetails, VastuDetailsSchema } from './RealEstateUnit';

export interface ILegalDocumentRecord {
  docKey: string;
  label: string;
  status: 'Pending' | 'Verified' | 'Issue Flagged' | 'N/A';
  referenceNo?: string;
  verifiedAt?: Date;
  documentUrl?: string;
  notes?: string;
  required: boolean;
}

export interface ITenPointChecklistRecord {
  pointKey: string;
  title: string;
  verified: boolean;
  notes?: string;
}

export interface IRealEstateProperty extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  folderId?: string | null;
  category?: 'Residential' | 'Corporate' | 'Agricultural';
  isPublicHidden?: boolean;
  title: string;
  propertyCode: string;
  country: 'AE' | 'IN' | 'GLOBAL';
  city: string;
  community: string;
  address: string;
  propertyType:
    | '1RK / Studio'
    | 'Apartment'
    | 'Villa'
    | 'Townhouse'
    | 'Duplex'
    | 'Triplex'
    | 'Penthouse'
    | 'Row House'
    | 'Office'
    | 'Bare-Shell Office'
    | 'Warm-Shell Office'
    | 'Retail'
    | 'Showroom'
    | 'Plot'
    | 'Agricultural Land'
    | 'Farm Plot'
    | 'Orchard / Estate'
    | 'Farmhouse Plot'
    | 'Warehouse'
    | 'Industrial';
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  bedrooms: number;
  bathrooms: number;
  builtUpAreaSqFt: number;
  carpetAreaSqFt?: number;
  plotAreaSqFt?: number;
  areaUnit?: 'Sq.Ft' | 'Acres' | 'Guntha' | 'Hectare';
  landAreaValue?: number;
  surveyNumber?: string;
  naStatus?: 'Agricultural' | 'NA Applied' | 'NA Approved';
  camPerSqFt?: number;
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
  videoWalkthroughUrl?: string;
  virtualTour360Url?: string;
  locationCoordinates?: {
    lat: number;
    lng: number;
  };
  proximityMatrix?: Array<{
    category: 'Transit' | 'Airport' | 'Highway' | 'Education' | 'Healthcare' | 'Business' | 'Leisure';
    name: string;
    distance: string;
    durationMins?: number;
  }>;
  architecturalSpecs?: Array<{
    spaceName: string;
    dimensions: string;
    flooring: string;
    fixtures?: string;
  }>;
  vastu?: IVastuDetails;
  comparativeInsights?: {
    vastuRank?: string;
    carpetEfficiencyPercent?: number;
    floorPremiumTag?: string;
  };
  parkingType?: 'None' | 'Open' | 'Stilt' | 'Basement' | 'Podium' | 'MLCP' | 'Tower Parking';
  parkingSlotsCount?: number;
  circleRatePerSqFt?: number;
  isOcReceived?: boolean;
  legalDocuments?: ILegalDocumentRecord[];
  tenPointChecklist?: ITenPointChecklistRecord[];

  createdAt: Date;
  updatedAt: Date;
}

const RealEstatePropertySchema = new Schema<IRealEstateProperty>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'broker_os', index: true },
    folderId: { type: String, default: null, index: true },
    category: {
      type: String,
      enum: ['Residential', 'Corporate', 'Agricultural'],
      default: 'Residential'
    },
    isPublicHidden: { type: Boolean, default: false },
    title: { type: String, required: true, trim: true },
    propertyCode: { type: String, required: true, trim: true, index: true },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    city: { type: String, required: true, trim: true },
    community: { type: String, required: true, trim: true },
    address: { type: String, required: true },
    propertyType: {
      type: String,
      enum: [
        '1RK / Studio',
        'Apartment',
        'Villa',
        'Townhouse',
        'Duplex',
        'Triplex',
        'Penthouse',
        'Row House',
        'Office',
        'Bare-Shell Office',
        'Warm-Shell Office',
        'Retail',
        'Showroom',
        'Plot',
        'Agricultural Land',
        'Farm Plot',
        'Orchard / Estate',
        'Farmhouse Plot',
        'Warehouse',
        'Industrial'
      ],
      default: 'Apartment'
    },
    listingType: { type: String, enum: ['Sale', 'Rent', 'Off-Plan'], default: 'Sale' },
    bedrooms: { type: Number, default: 2 },
    bathrooms: { type: Number, default: 2 },
    builtUpAreaSqFt: { type: Number, required: true },
    carpetAreaSqFt: { type: Number },
    plotAreaSqFt: { type: Number },
    areaUnit: {
      type: String,
      enum: ['Sq.Ft', 'Acres', 'Guntha', 'Hectare'],
      default: 'Sq.Ft'
    },
    landAreaValue: { type: Number, min: 0 },
    surveyNumber: { type: String, trim: true },
    naStatus: {
      type: String,
      enum: ['Agricultural', 'NA Applied', 'NA Approved'],
      default: 'Agricultural'
    },
    camPerSqFt: { type: Number, min: 0 },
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
    videoWalkthroughUrl: { type: String },
    virtualTour360Url: { type: String },
    locationCoordinates: {
      lat: { type: Number },
      lng: { type: Number }
    },
    proximityMatrix: [
      {
        category: {
          type: String,
          enum: ['Transit', 'Airport', 'Highway', 'Education', 'Healthcare', 'Business', 'Leisure']
        },
        name: { type: String, trim: true },
        distance: { type: String, trim: true },
        durationMins: { type: Number }
      }
    ],
    architecturalSpecs: [
      {
        spaceName: { type: String, trim: true },
        dimensions: { type: String, trim: true },
        flooring: { type: String, trim: true },
        fixtures: { type: String, trim: true }
      }
    ],
    vastu: VastuDetailsSchema,
    comparativeInsights: {
      vastuRank: { type: String },
      carpetEfficiencyPercent: { type: Number },
      floorPremiumTag: { type: String }
    },
    parkingType: {
      type: String,
      enum: ['None', 'Open', 'Stilt', 'Basement', 'Podium', 'MLCP', 'Tower Parking'],
      default: 'Stilt'
    },
    parkingSlotsCount: { type: Number, default: 1, min: 0, max: 50 },
    circleRatePerSqFt: { type: Number, min: 0 },
    isOcReceived: { type: Boolean, default: false },
    legalDocuments: [
      {
        docKey: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        status: {
          type: String,
          enum: ['Pending', 'Verified', 'Issue Flagged', 'N/A'],
          default: 'Pending'
        },
        referenceNo: { type: String, trim: true },
        verifiedAt: { type: Date },
        documentUrl: { type: String, trim: true },
        notes: { type: String, trim: true },
        required: { type: Boolean, default: true }
      }
    ],
    tenPointChecklist: [
      {
        pointKey: { type: String, required: true, trim: true },
        title: { type: String, required: true, trim: true },
        verified: { type: Boolean, default: false },
        notes: { type: String, trim: true }
      }
    ]
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateProperty ||
  mongoose.model<IRealEstateProperty>('RealEstateProperty', RealEstatePropertySchema);
