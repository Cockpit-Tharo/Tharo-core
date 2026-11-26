import mongoose, { Schema, Document } from 'mongoose';

export interface IRealEstatePhase {
  phaseName: string;
  towerName: string;
  totalFloors: number;
  unitsCount: number;
  completionTarget: string;
  wing?: string;
  elevationProfile?: string;
  towerAmenities?: string[];
}

export interface IProximityItem {
  category: 'Transit' | 'Airport' | 'Highway' | 'Education' | 'Healthcare' | 'Business' | 'Leisure';
  name: string;
  distance: string;
  durationMins?: number;
}

export interface IEnvironmentalContext {
  naturalViews: string[];
  waterBodiesDistance?: string;
  greeneryPercentage?: number;
  airQualityIndex?: string;
}

export interface IDeveloperContext {
  brandName: string;
  experienceYears?: number;
  totalDeliveredSqFt?: string;
  pastProjectsCount?: number;
  reraRegistrationNumber?: string;
  developerStory?: string;
  relatedProjects?: Array<{
    name: string;
    city: string;
    startingPrice: string;
    status: string;
  }>;
}

export interface IMasterAssets {
  masterLayoutPlanUrl?: string;
  sharedAmenities: Array<{
    title: string;
    description?: string;
    category?: 'Wellness' | 'Sports' | 'Social' | 'Eco' | 'Leisure' | 'Lifestyle';
  }>;
  sitePhotos: string[];
  videoWalkthroughUrl?: string;
  virtualTour360Url?: string;
}

export interface IProjectStatutoryApprovals {
  reraVerified?: boolean;
  layoutApprovalNo?: string;
  layoutApprovalUrl?: string;
  commencementCertNo?: string;
  commencementDate?: string;
  ccVerified?: boolean;
  occupancyCertNo?: string;
  occupancyDate?: string;
  ocVerified?: boolean;
  landParcelNotes?: string;
}

export interface IProjectTaxOverrides {
  statePreset?: string;
  circleRatePerSqFt?: number;
  stampDutyPct?: number;
  registrationPct?: number;
  registrationCap?: number;
  gstPctOverride?: number;
}

export interface IProjectCorporateMeta {
  grade?: string;
  avgCamPerSqFt?: number;
  leaseYieldPct?: number;
  lockInMonths?: number;
}

export interface IProjectAgriculturalMeta {
  totalAcres?: number;
  gunthaArea?: number;
  surveyOrGatNo?: string;
  naStatus?: 'Agricultural' | 'NA Applied' | 'NA Approved';
  waterSource?: string;
  roadAccess?: string;
  soilType?: string;
}

export interface IRealEstateProject extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  name: string;
  slug: string;
  projectCode: string;
  developerName: string;
  country: 'AE' | 'IN' | 'GLOBAL';
  city: string;
  location: string;
  reraNumber: string;
  projectType: 'Residential' | 'Corporate' | 'Agricultural' | 'Commercial' | 'Mixed-Use' | 'Plotted';
  launchDate: Date;
  completionDate: Date;
  status: 'Pre-Launch' | 'Under Construction' | 'Ready to Move';
  totalUnits: number;
  availableUnits: number;
  totalLandAreaAcres?: number;
  permissibleFsi?: number;
  buildableLandPct?: number;
  openSpacePct?: number;
  isPublicHidden?: boolean;
  corporateMeta?: IProjectCorporateMeta;
  agriculturalMeta?: IProjectAgriculturalMeta;
  grossDevelopmentValue: number;
  estimatedConstructionCost: number;
  projectedProfitMargin: number;
  phases: IRealEstatePhase[];
  heroImage?: string;
  locationCoordinates?: {
    lat: number;
    lng: number;
  };
  neighborhoodProfile?: string;
  proximityMatrix?: IProximityItem[];
  environmentalContext?: IEnvironmentalContext;
  developerContext?: IDeveloperContext;
  masterAssets?: IMasterAssets;
  statutoryApprovals?: IProjectStatutoryApprovals;
  taxOverrides?: IProjectTaxOverrides;
  createdAt: Date;
  updatedAt: Date;
}

const RealEstatePhaseSchema = new Schema<IRealEstatePhase>(
  {
    phaseName: { type: String, required: true },
    towerName: { type: String, required: true },
    totalFloors: { type: Number, default: 20 },
    unitsCount: { type: Number, default: 80 },
    completionTarget: { type: String, required: true },
    wing: { type: String },
    elevationProfile: { type: String },
    towerAmenities: [{ type: String }]
  },
  { _id: false }
);

const ProximityItemSchema = new Schema<IProximityItem>(
  {
    category: {
      type: String,
      enum: ['Transit', 'Airport', 'Highway', 'Education', 'Healthcare', 'Business', 'Leisure'],
      required: true
    },
    name: { type: String, required: true },
    distance: { type: String, required: true },
    durationMins: { type: Number }
  },
  { _id: false }
);

const RealEstateProjectSchema = new Schema<IRealEstateProject>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, trim: true, index: true },
    projectCode: { type: String, required: true, trim: true, index: true },
    developerName: { type: String, required: true },
    country: { type: String, enum: ['AE', 'IN', 'GLOBAL'], default: 'IN' },
    city: { type: String, required: true },
    location: { type: String, required: true },
    reraNumber: { type: String, required: true },
    projectType: {
      type: String,
      enum: ['Residential', 'Corporate', 'Agricultural', 'Commercial', 'Mixed-Use', 'Plotted'],
      default: 'Residential'
    },
    launchDate: { type: Date, required: true },
    completionDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['Pre-Launch', 'Under Construction', 'Ready to Move'],
      default: 'Under Construction'
    },
    totalUnits: { type: Number, required: true },
    availableUnits: { type: Number, required: true },
    totalLandAreaAcres: { type: Number },
    permissibleFsi: { type: Number, min: 0, max: 50 },
    buildableLandPct: { type: Number, default: 30, min: 1, max: 100 },
    openSpacePct: { type: Number, default: 70, min: 0, max: 99 },
    isPublicHidden: { type: Boolean, default: false },
    corporateMeta: {
      grade: { type: String, trim: true },
      avgCamPerSqFt: { type: Number, min: 0 },
      leaseYieldPct: { type: Number, min: 0, max: 35 },
      lockInMonths: { type: Number, min: 0, max: 240 }
    },
    agriculturalMeta: {
      totalAcres: { type: Number, min: 0 },
      gunthaArea: { type: Number, min: 0 },
      surveyOrGatNo: { type: String, trim: true },
      naStatus: {
        type: String,
        enum: ['Agricultural', 'NA Applied', 'NA Approved'],
        default: 'Agricultural'
      },
      waterSource: { type: String, trim: true },
      roadAccess: { type: String, trim: true },
      soilType: { type: String, trim: true }
    },
    grossDevelopmentValue: { type: Number, required: true },
    estimatedConstructionCost: { type: Number, required: true },
    projectedProfitMargin: { type: Number, required: true },
    phases: [RealEstatePhaseSchema],
    heroImage: { type: String },
    locationCoordinates: {
      lat: { type: Number },
      lng: { type: Number }
    },
    neighborhoodProfile: { type: String },
    proximityMatrix: [ProximityItemSchema],
    environmentalContext: {
      naturalViews: [{ type: String }],
      waterBodiesDistance: { type: String },
      greeneryPercentage: { type: Number },
      airQualityIndex: { type: String }
    },
    developerContext: {
      brandName: { type: String },
      experienceYears: { type: Number },
      totalDeliveredSqFt: { type: String },
      pastProjectsCount: { type: Number },
      reraRegistrationNumber: { type: String },
      developerStory: { type: String },
      relatedProjects: [
        {
          name: { type: String },
          city: { type: String },
          startingPrice: { type: String },
          status: { type: String }
        }
      ]
    },
    masterAssets: {
      masterLayoutPlanUrl: { type: String },
      sharedAmenities: [
        {
          title: { type: String },
          description: { type: String },
          category: { type: String, enum: ['Wellness', 'Sports', 'Social', 'Eco', 'Leisure', 'Lifestyle'] }
        }
      ],
      sitePhotos: [{ type: String }],
      videoWalkthroughUrl: { type: String },
      virtualTour360Url: { type: String }
    },
    statutoryApprovals: {
      reraVerified: { type: Boolean, default: false },
      layoutApprovalNo: { type: String, trim: true },
      layoutApprovalUrl: { type: String, trim: true },
      commencementCertNo: { type: String, trim: true },
      commencementDate: { type: String, trim: true },
      ccVerified: { type: Boolean, default: false },
      occupancyCertNo: { type: String, trim: true },
      occupancyDate: { type: String, trim: true },
      ocVerified: { type: Boolean, default: false },
      landParcelNotes: { type: String, trim: true }
    },
    taxOverrides: {
      statePreset: { type: String, trim: true },
      circleRatePerSqFt: { type: Number, min: 0 },
      stampDutyPct: { type: Number, min: 0, max: 15 },
      registrationPct: { type: Number, min: 0, max: 10 },
      registrationCap: { type: Number, min: 0 },
      gstPctOverride: { type: Number, min: 0, max: 28 }
    }
  },
  { timestamps: true }
);

export default mongoose.models.RealEstateProject ||
  mongoose.model<IRealEstateProject>('RealEstateProject', RealEstateProjectSchema);
