import mongoose, { Schema, Document } from 'mongoose';

export interface IVastuLifeBenefitItem {
  id: string;
  label: string;
  supportScore: number;
  complianceBadge: string;
  highlights: string[];
}

export interface IVastuRoomAlignmentItem {
  room: string;
  zone: string;
  devta?: string;
  alignmentLabel: string;
  benefitPillar?: string;
}

export interface IVastuDetails {
  isCompliant: boolean;
  complianceScore: number; // 0 to 100
  showOnPublic?: boolean;
  grade?: string;
  entranceFacing: string;
  kitchenPlacement: string;
  masterBedroomPlacement: string;
  summary: string;
  brahmasthanOpen?: boolean;
  brahmasthanNote?: string;
  harmoniousZones?: number;
  totalZones?: number;
  entranceDegree?: number | null;
  lifeBenefits?: IVastuLifeBenefitItem[];
  roomAlignments?: IVastuRoomAlignmentItem[];
  snapshotJson?: Record<string, any>;
  verifiedAt?: Date;
  verifiedByOs?: 'developer_os' | 'broker_os';
}

export interface IArchitecturalSpec {
  spaceName: string;
  dimensions: string;
  flooring: string;
  fixtures?: string;
}

export interface IUnitAssets {
  heroImage: string;
  galleryImages: string[];
  floorPlanUrl: string;
  interiorRenders: string[];
  virtualTourUrl?: string;
  architecturalSpecs: IArchitecturalSpec[];
}

export interface IComparativeInsights {
  priceDiffPercent: number; // e.g. -4.2 (meaning 4.2% cheaper than floor average)
  carpetEfficiencyPercent: number; // e.g. 82
  floorPremiumTag: string; // e.g. "Optimal elevation: above street noise, below cloud haze"
  vastuRank: string; // e.g. "Top 5% Vastu-rated units in Tower"
}

export interface IPricingDetails {
  baseRatePerSqFt: number;
  floorRisePerSqFt: number;
  plcCharge: number;
  carParkingCost: number;
  clubhouseCharges: number;
  statutoryLevies: {
    stampDuty: number;
    registration: number;
    gst: number;
    oqoodOrDld?: number;
  };
  allInclusiveAgreementValue: number;
  currency: 'AED' | 'INR';
  estimatedMonthlyEmi?: number;
  paymentMilestones?: Array<{
    milestone: string;
    percentage: number;
    amount: number;
  }>;
}

export interface ISalesContact {
  agentName: string;
  agentPhone: string;
  agentEmail?: string;
  agentTitle?: string;
  agentAvatar?: string;
}

export interface IRealEstateUnit extends Document {
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  projectId: string;
  projectName: string;
  projectSlug?: string;
  folderId?: string | null;
  isPublicHidden?: boolean;
  unitNumber: string;
  slug: string;
  tower: string;
  floor: number;
  unitType:
    | '1RK / Studio'
    | '1BHK'
    | '2BHK'
    | '3BHK'
    | '4BHK'
    | 'Duplex'
    | 'Triplex'
    | 'Penthouse'
    | 'Row House'
    | 'Office Suite'
    | 'Bare-Shell Office'
    | 'Warm-Shell Office'
    | 'Retail Shop'
    | 'Showroom'
    | 'Plot'
    | 'Warehouse'
    | 'Farm Plot'
    | 'Agricultural Land'
    | 'Orchard / Estate'
    | 'Farmhouse Plot';
  carpetAreaSqFt: number;
  superBuiltUpSqFt: number;
  balconyAreaSqFt?: number;
  areaUnit?: 'Sq.Ft' | 'Acres' | 'Guntha' | 'Hectare';
  landAreaValue?: number;
  surveyNumber?: string;
  naStatus?: 'Agricultural' | 'NA Applied' | 'NA Approved';
  camPerSqFt?: number;
  monthlyLeaseRent?: number;
  orientation?: string;
  facing:
    | 'North'
    | 'East'
    | 'West'
    | 'South'
    | 'Park Facing'
    | 'Sea View'
    | 'Garden View'
    | 'Main Road'
    | 'Open Farm View'
    | 'Burj Khalifa View';
  scenicViews?: string[];
  baseRatePerSqFt: number;
  floorRisePerSqFt: number;
  plcCharge: number;
  carParkingCost: number;
  parkingType?: 'None' | 'Open' | 'Stilt' | 'Basement' | 'Podium' | 'MLCP' | 'Tower Parking';
  parkingSlotsCount?: number;
  circleRatePerSqFt?: number;
  isOcReceived?: boolean;
  totalAgreementValue: number;
  currency: 'AED' | 'INR';
  status: 'Available' | 'Held' | 'Reserved' | 'Booked' | 'Sold';
  heldByBuyerName?: string;
  heldByAgentName?: string;
  holdExpiresAt?: Date;
  vastu?: IVastuDetails;
  comparativeInsights?: IComparativeInsights;
  pricingDetails?: IPricingDetails;
  assets?: IUnitAssets;
  salesContact?: ISalesContact;
  createdAt: Date;
  updatedAt: Date;
}

export const VastuLifeBenefitSchema = new Schema<IVastuLifeBenefitItem>(
  {
    id: { type: String, required: true },
    label: { type: String, required: true },
    supportScore: { type: Number, required: true },
    complianceBadge: { type: String, required: true },
    highlights: [{ type: String }]
  },
  { _id: false }
);

export const VastuRoomAlignmentSchema = new Schema<IVastuRoomAlignmentItem>(
  {
    room: { type: String, required: true },
    zone: { type: String, required: true },
    devta: { type: String },
    alignmentLabel: { type: String, required: true },
    benefitPillar: { type: String }
  },
  { _id: false }
);

export const VastuDetailsSchema = new Schema<IVastuDetails>(
  {
    isCompliant: { type: Boolean },
    complianceScore: { type: Number },
    showOnPublic: { type: Boolean, default: true },
    grade: { type: String },
    entranceFacing: { type: String },
    kitchenPlacement: { type: String },
    masterBedroomPlacement: { type: String },
    summary: { type: String },
    brahmasthanOpen: { type: Boolean },
    brahmasthanNote: { type: String },
    harmoniousZones: { type: Number },
    totalZones: { type: Number },
    entranceDegree: { type: Number, default: null },
    lifeBenefits: [VastuLifeBenefitSchema],
    roomAlignments: [VastuRoomAlignmentSchema],
    snapshotJson: { type: Schema.Types.Mixed },
    verifiedAt: { type: Date },
    verifiedByOs: { type: String, enum: ['developer_os', 'broker_os'] }
  },
  { _id: false }
);

const ArchitecturalSpecSchema = new Schema<IArchitecturalSpec>(
  {
    spaceName: { type: String, required: true },
    dimensions: { type: String, required: true },
    flooring: { type: String, required: true },
    fixtures: { type: String }
  },
  { _id: false }
);

const UnitAssetsSchema = new Schema<IUnitAssets>(
  {
    heroImage: { type: String, default: '' },
    galleryImages: [{ type: String }],
    floorPlanUrl: { type: String, default: '' },
    interiorRenders: [{ type: String }],
    virtualTourUrl: { type: String },
    architecturalSpecs: [ArchitecturalSpecSchema]
  },
  { _id: false }
);

const ComparativeInsightsSchema = new Schema<IComparativeInsights>(
  {
    priceDiffPercent: { type: Number, default: 0 },
    carpetEfficiencyPercent: { type: Number, default: 78 },
    floorPremiumTag: { type: String, default: 'Premium mid-high floor vantage point.' },
    vastuRank: { type: String, default: 'Vastu Grade A+' }
  },
  { _id: false }
);

const PricingDetailsSchema = new Schema<IPricingDetails>(
  {
    baseRatePerSqFt: { type: Number, required: true },
    floorRisePerSqFt: { type: Number, default: 0 },
    plcCharge: { type: Number, default: 0 },
    carParkingCost: { type: Number, default: 0 },
    clubhouseCharges: { type: Number, default: 0 },
    statutoryLevies: {
      stampDuty: { type: Number, default: 0 },
      registration: { type: Number, default: 0 },
      gst: { type: Number, default: 0 },
      oqoodOrDld: { type: Number, default: 0 }
    },
    allInclusiveAgreementValue: { type: Number, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    estimatedMonthlyEmi: { type: Number },
    paymentMilestones: [
      {
        milestone: { type: String },
        percentage: { type: Number },
        amount: { type: Number }
      }
    ]
  },
  { _id: false }
);

const SalesContactSchema = new Schema<ISalesContact>(
  {
    agentName: { type: String, required: true },
    agentPhone: { type: String, required: true },
    agentEmail: { type: String },
    agentTitle: { type: String, default: 'Direct Developer Sales Director' },
    agentAvatar: { type: String }
  },
  { _id: false }
);

const RealEstateUnitSchema = new Schema<IRealEstateUnit>(
  {
    tenantId: { type: String, required: true, index: true },
    vertical: { type: String, enum: ['developer_os', 'broker_os'], default: 'developer_os', index: true },
    projectId: { type: String, required: true, index: true },
    projectName: { type: String, required: true },
    projectSlug: { type: String, trim: true, index: true },
    folderId: { type: String, default: null, index: true },
    isPublicHidden: { type: Boolean, default: false },
    unitNumber: { type: String, required: true, trim: true },
    slug: { type: String, trim: true, index: true },
    tower: { type: String, required: true },
    floor: { type: Number, required: true },
    unitType: {
      type: String,
      enum: [
        '1RK / Studio',
        '1BHK',
        '2BHK',
        '3BHK',
        '4BHK',
        'Duplex',
        'Triplex',
        'Penthouse',
        'Row House',
        'Office Suite',
        'Bare-Shell Office',
        'Warm-Shell Office',
        'Retail Shop',
        'Showroom',
        'Plot',
        'Warehouse',
        'Farm Plot',
        'Agricultural Land',
        'Orchard / Estate',
        'Farmhouse Plot'
      ],
      default: '2BHK'
    },
    carpetAreaSqFt: { type: Number, required: true },
    superBuiltUpSqFt: { type: Number, required: true },
    balconyAreaSqFt: { type: Number, default: 0 },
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
    monthlyLeaseRent: { type: Number, min: 0 },
    orientation: { type: String, default: 'North-East' },
    facing: {
      type: String,
      enum: [
        'North',
        'East',
        'West',
        'South',
        'Park Facing',
        'Sea View',
        'Garden View',
        'Main Road',
        'Open Farm View',
        'Burj Khalifa View'
      ],
      default: 'East'
    },
    scenicViews: [{ type: String }],
    baseRatePerSqFt: { type: Number, required: true },
    floorRisePerSqFt: { type: Number, default: 0 },
    plcCharge: { type: Number, default: 0 },
    carParkingCost: { type: Number, default: 0 },
    parkingType: {
      type: String,
      enum: ['None', 'Open', 'Stilt', 'Basement', 'Podium', 'MLCP', 'Tower Parking'],
      default: 'Stilt'
    },
    parkingSlotsCount: { type: Number, default: 1, min: 0, max: 20 },
    circleRatePerSqFt: { type: Number, min: 0 },
    isOcReceived: { type: Boolean, default: false },
    totalAgreementValue: { type: Number, required: true },
    currency: { type: String, enum: ['AED', 'INR'], default: 'INR' },
    status: {
      type: String,
      enum: ['Available', 'Held', 'Reserved', 'Booked', 'Sold'],
      default: 'Available'
    },
    heldByBuyerName: { type: String },
    heldByAgentName: { type: String },
    holdExpiresAt: { type: Date },
    vastu: VastuDetailsSchema,
    comparativeInsights: ComparativeInsightsSchema,
    pricingDetails: PricingDetailsSchema,
    assets: UnitAssetsSchema,
    salesContact: SalesContactSchema
  },
  { timestamps: true }
);

// Compound index for fast lookup
RealEstateUnitSchema.index({ tenantId: 1, projectId: 1, unitNumber: 1 });

export default mongoose.models.RealEstateUnit ||
  mongoose.model<IRealEstateUnit>('RealEstateUnit', RealEstateUnitSchema);
