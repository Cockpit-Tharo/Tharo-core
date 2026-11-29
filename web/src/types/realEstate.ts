export type RealEstateOperatingMode = 'brokerage' | 'developer' | 'management' | 'redevelopment';

export type RealEstateSubTab =
  | 'dashboard'
  | 'leads'
  | 'properties'
  | 'projects'
  | 'inventory'
  | 'deals'
  | 'site_visits'
  | 'commissions'
  | 'management'
  | 'redevelopment'
  | 'marketing'
  | 'deal_room'
  | 'intelligence';

export type CountryCode = 'AE' | 'IN' | 'GLOBAL';

export type IndianStateTaxPresetCode =
  | 'MH'
  | 'KA'
  | 'DL'
  | 'HR'
  | 'UP'
  | 'GJ'
  | 'TN'
  | 'KL'
  | 'CUSTOM';

export type LegalDocAssetCategory =
  | 'Primary Developer'
  | 'Resale Direct'
  | 'Plot / Land'
  | 'Commercial'
  | 'Rental';

export type ParkingType =
  | 'None'
  | 'Open'
  | 'Stilt'
  | 'Basement'
  | 'Podium'
  | 'MLCP'
  | 'Tower Parking';

export interface IndianStateTaxPreset {
  code: IndianStateTaxPresetCode;
  name: string;
  stampDutyPct: number;
  femaleBuyerRebatePct: number;
  registrationPct: number;
  registrationCap: number;
  underConstructionGstPct: number;
  affordableGstPct: number;
  commercialGstPct: number;
  readyToMoveOcGstPct: number;
  notes: string;
}

export interface LegalDocumentItem {
  docKey: string;
  label: string;
  category?: LegalDocAssetCategory;
  status: 'Pending' | 'Verified' | 'Issue Flagged' | 'N/A';
  referenceNo?: string;
  verifiedAt?: string;
  documentUrl?: string;
  notes?: string;
  required: boolean;
}

export interface TenPointChecklistItem {
  pointKey: string;
  title: string;
  verified: boolean;
  notes?: string;
}

export interface RealEstateSettings {
  _id?: string;
  tenantId: string;
  taxProfile: {
    activeStatePreset: IndianStateTaxPresetCode;
    stampDutyPct: number;
    femaleBuyerRebatePct: number;
    registrationPct: number;
    registrationCap: number;
    underConstructionGstPct: number;
    affordableGstPct: number;
    commercialGstPct: number;
    readyToMoveOcGstPct: number;
    applyCircleRateFloor: boolean;
    defaultCircleRatePerSqFt: number;
  };
  complianceRules: {
    enforcementMode: 'warn' | 'strict';
    tokenValidityDays: number;
    preBbaBookingCapPct: number;
    requireBbaForDemandAboveCap: boolean;
  };
  legalDocumentTemplates: Array<{
    docKey: string;
    label: string;
    category: LegalDocAssetCategory;
    required: boolean;
    description?: string;
  }>;
  taxonomyConfig: {
    customUnitTypes: string[];
    parkingTypes: Array<{
      key: string;
      label: string;
      defaultCostInr: number;
    }>;
  };
  investmentBenchmarks: {
    residentialRentalYieldPct: number;
    commercialRentalYieldPct: number;
    defaultAnnualAppreciationPct: number;
    defaultHoldYears: number;
  };
  publicShareDefaults?: PublicShareDefaults;
}

export type DirectoryScope = 'developer' | 'broker';
export type DirectoryCategory = 'Residential' | 'Corporate' | 'Agricultural';
export type DirectoryKind = 'project_root' | 'tower' | 'folder' | 'collection';
export type AreaMeasureUnit = 'Sq.Ft' | 'Acres' | 'Guntha' | 'Hectare';
export type NaStatus = 'Agricultural' | 'NA Applied' | 'NA Approved';

export interface PublicShareDefaults {
  hideSoldUnits: boolean;
  hideHeldUnits: boolean;
  hideExactPrice: boolean;
  hideCostSheet: boolean;
  hideLegalDocs: boolean;
  hideContactOwner: boolean;
  defaultExpiryDays: number;
}

export interface DirectorySharePolicy {
  isEnabled: boolean;
  shareSlug: string;
  hideSoldUnits: boolean;
  hideHeldUnits: boolean;
  hideExactPrice: boolean;
  hideCostSheet: boolean;
  hideLegalDocs: boolean;
  hideContactOwner: boolean;
  customTitle?: string;
  customSubtitle?: string;
  expiresAt?: string | null;
  revokedAt?: string | null;
}

export interface RealEstateDirectory {
  _id: string;
  tenantId: string;
  scope: DirectoryScope;
  name: string;
  slug: string;
  kind: DirectoryKind;
  category: DirectoryCategory;
  parentId?: string | null;
  projectId?: string | null;
  projectCode?: string | null;
  coverImage?: string;
  description?: string;
  linkedUnitIds?: string[];
  linkedPropertyIds?: string[];
  isPublicHidden: boolean;
  sharePolicy: DirectorySharePolicy;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type PublicDirectoryItem =
  | { itemType: 'unit'; data: RealEstateUnit }
  | { itemType: 'property'; data: RealEstateProperty };

export interface PublicDirectoryResponse {
  success: boolean;
  directory: {
    _id: string;
    name: string;
    subtitle?: string;
    slug: string;
    shareSlug: string;
    kind: DirectoryKind;
    category: DirectoryCategory;
    coverImage?: string;
  };
  activeFolder: {
    _id: string;
    name: string;
    kind: DirectoryKind;
    category: DirectoryCategory;
    description?: string;
  };
  breadcrumbs: Array<{ _id: string; name: string; category: DirectoryCategory }>;
  subfolders: Array<{
    _id: string;
    name: string;
    kind: DirectoryKind;
    category: DirectoryCategory;
    coverImage?: string;
    description?: string;
  }>;
  project: RealEstateProject | null;
  scope: DirectoryScope;
  visibilityPolicy: DirectorySharePolicy;
  items: PublicDirectoryItem[];
}

export interface RealEstateLeadActivity {
  type: 'Note' | 'Call' | 'WhatsApp' | 'Site Visit' | 'EOI Token' | 'Recovery Nudge';
  summary: string;
  actor: string;
  createdAt: string;
}

export interface DeveloperRegistration {
  registrationCode: string;
  developerName: string;
  projectName: string;
  submittedAt: string;
  validityDays: number;
  expiresAt: string;
  status: 'Submitted' | 'Accepted' | 'Rejected - Duplicate' | 'Expired' | 'Converted';
  conflictReason?: string;
  acknowledgementRef?: string;
  registeredBy?: string;
  channelPartnerName?: string;
  submittedVia?: 'Tharo Developer Portal' | 'WhatsApp' | 'Email / Portal';
  notes?: string;
  daysLeft?: number;
  leadId?: string;
  leadName?: string;
  leadPhone?: string;
  assignedAgentName?: string;
}

export interface RealEstateLead {
  _id: string;
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  recordType?: 'database' | 'lead';
  customerId?: string;
  inContacts?: boolean;
  segments?: string[];
  batchId?: string;
  batchName?: string;
  promotedToLeadAt?: string;
  promotedBy?: string;
  name: string;
  fullName?: string;
  phone: string;
  email?: string;
  country: CountryCode;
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
  score: number; // 0 - 100
  budgetMin: number;
  budgetMax: number;
  currency: 'AED' | 'INR';
  preferredType: 'Apartment' | 'Villa' | 'Penthouse' | 'Commercial Office' | 'Retail Shop' | 'Plot';
  preferredLocations: string[];
  preferredCity?: string;
  rating?: 'Hot' | 'Warm' | 'Cold';
  interestedProject?: string;
  channelPartnerName?: string;
  eoiAmount?: number;
  eoiReceiptNumber?: string;
  assignedAgent?: string;
  assignedAgentId?: string;
  assignedAgentName?: string;
  slaStatus: 'healthy' | 'warning' | 'breached';
  slaDueAt?: string;
  nextFollowUpAt?: string;
  lastCallAt?: string;
  lastCallMode?: 'twilio' | 'manual';
  lastCallOutcome?: string;
  lastCallSummary?: string;
  lastCallSentiment?: string;
  callCount?: number;
  firstCallAt?: string;
  firstCallTatMinutes?: number;
  developerRegistrations?: DeveloperRegistration[];
  pipoInsight?: string;
  notes?: string;
  activities?: RealEstateLeadActivity[];
  lastContactedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CallRecord {
  _id: string;
  tenantId: string;
  vertical?: string;
  leadId?: string;
  customerId?: string;
  phone: string;
  contactName?: string;
  mode: 'twilio' | 'manual';
  channel: 'TWILIO_PSTN' | 'WHATSAPP_CALLING' | 'MANUAL_PHONE';
  direction: 'inbound' | 'outbound';
  callSid?: string;
  recordingUrl?: string;
  status: string;
  outcome?: string;
  durationSeconds: number;
  billedMinutes?: number;
  cost?: number;
  transcriptionStatus: 'none' | 'pending' | 'processing' | 'completed' | 'failed';
  transcript?: string;
  summary?: string;
  summaryBullets: string[];
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'FRUSTRATED' | 'HIGH_BUYING_INTENT' | 'URGENT_ESCALATION';
  suggestedStage?: string;
  suggestedSegments: string[];
  detectedBudget?: string;
  detectedProject?: string;
  actionItems: string[];
  notes?: string;
  nextFollowUpAt?: string;
  agentId?: string;
  agentName?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface DeveloperStaffMember {
  id: string;
  name: string;
  email?: string;
  role?: string;
  isOnline?: boolean;
}

export interface DeveloperClientsSummary {
  databaseCount: number;
  notInLeadsCount?: number;
  notInContactsCount?: number;
  leadsCount: number;
  unassignedLeadsCount: number;
  twilioCalledCount: number;
  manualCalledCount: number;
  overdueFollowUpsCount?: number;
  tatBreachedCount?: number;
  segments: Array<{ name: string; count: number }>;
  batches: string[];
}

export type CallQueueBucket =
  | 'selected'
  | 'overdue_followup'
  | 'tat_breached'
  | 'due_today'
  | 'new_uncalled'
  | 'followup_needed';

export interface CallQueueItem extends RealEstateLead {
  queueBucket: CallQueueBucket;
  queueReason: string;
  priorityRank: number;
}

export interface SalesRepMetric {
  name: string;
  assignedLeads: number;
  uncalledLeads: number;
  overdueFollowUps: number;
  totalCalls: number;
  twilioCalls: number;
  manualCalls: number;
  connectedCalls: number;
  connectRatePct: number;
  totalTalkSeconds: number;
  avgTalkSeconds: number;
  siteVisitsCount: number;
  dealsCount: number;
  bookedValue: number;
}

export interface SalesSourceBatchRoi {
  name: string;
  leadsCount: number;
  calledCount: number;
  calledPct: number;
  siteVisitsCount: number;
  bookedCount: number;
  conversionRatePct: number;
}

export interface SalesRadarLead {
  _id: string;
  name: string;
  phone: string;
  interestedProject?: string;
  stage: RealEstateLead['stage'];
  source?: string;
  assignedAgentName?: string;
  nextFollowUpAt?: string;
  lastCallSummary?: string;
  callCount: number;
  createdAt?: string;
}

export interface SalesAnalyticsResponse {
  range: 'today' | '7d' | '30d' | 'all';
  funnel: {
    universalDatabase: number;
    activeLeads: number;
    calledLeads: number;
    totalCalls: number;
    twilioCalls: number;
    manualCalls: number;
    connectedCalls: number;
    connectRatePct: number;
    totalTalkSeconds: number;
    avgTalkSeconds: number;
    siteVisitsBooked: number;
    siteVisitsCompleted: number;
    dealsBooked: number;
    totalValue: number;
  };
  repLeaderboard: SalesRepMetric[];
  sourceRoi: SalesSourceBatchRoi[];
  batchRoi: SalesSourceBatchRoi[];
  tatStats?: {
    tatTargetMinutes: number;
    calledWithinTatCount: number;
    totalFirstCalledCount: number;
    tatCompliancePct: number;
    avgFirstCallTatMinutes: number;
    currentlyBreachedCount: number;
  };
  developerRegistrations?: {
    total: number;
    accepted: number;
    rejected: number;
    expiringSoonCount: number;
    acceptanceRatePct: number;
    byDeveloper: Array<{
      developerName: string;
      total: number;
      accepted: number;
      rejected: number;
      acceptanceRatePct: number;
    }>;
    expiringList: Array<{
      leadId: string;
      leadName: string;
      phone: string;
      registrationCode: string;
      developerName: string;
      projectName: string;
      expiresAt: string;
      daysLeft: number;
      status: string;
    }>;
  };
  slaRadar: {
    overdueFollowUps: SalesRadarLead[];
    uncalledNewLeads: SalesRadarLead[];
    callbacksDueToday: SalesRadarLead[];
  };
}

export interface RealEstateProperty {
  _id: string;
  tenantId: string;
  folderId?: string | null;
  category?: DirectoryCategory;
  isPublicHidden?: boolean;
  priceMasked?: boolean;
  title: string;
  propertyCode: string;
  country: CountryCode;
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
  inventoryCategory?: 'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network';
  bedrooms: number;
  bathrooms: number;
  builtUpAreaSqFt: number;
  carpetAreaSqFt?: number;
  plotAreaSqFt?: number;
  areaUnit?: AreaMeasureUnit;
  landAreaValue?: number;
  surveyNumber?: string;
  naStatus?: NaStatus;
  camPerSqFt?: number;
  price: number;
  currency: 'AED' | 'INR';
  pricePerSqFt: number;
  status: 'Active' | 'Under Offer' | 'Sold' | 'Rented' | 'Draft';
  images: string[];
  permitNumber?: string; // RERA Reg No (India)
  parkingType?: ParkingType;
  parkingSlotsCount?: number;
  circleRatePerSqFt?: number;
  isOcReceived?: boolean;
  legalDocuments?: LegalDocumentItem[];
  tenPointChecklist?: TenPointChecklistItem[];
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
  floorPlanUrl?: string;
  videoWalkthroughUrl?: string;
  virtualTour360Url?: string;
  locationCoordinates?: {
    lat: number;
    lng: number;
  };
  proximityMatrix?: IProximityItem[];
  architecturalSpecs?: IArchitecturalSpec[];
  vastu?: IVastuDetails;
  comparativeInsights?: IComparativeInsights;
  createdAt: string;
  updatedAt: string;
}

export interface PublicTaxContext {
  activeStatePreset: IndianStateTaxPresetCode;
  taxProfile: RealEstateSettings['taxProfile'];
  presets: IndianStateTaxPreset[];
  projectOverrides?: ProjectTaxOverrides | null;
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
    category?: 'Wellness' | 'Sports' | 'Social' | 'Eco';
  }>;
  sitePhotos: string[];
  videoWalkthroughUrl?: string;
  virtualTour360Url?: string;
}

export interface ProjectStatutoryApprovals {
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

export interface ProjectTaxOverrides {
  statePreset?: string;
  circleRatePerSqFt?: number;
  stampDutyPct?: number;
  registrationPct?: number;
  registrationCap?: number;
  gstPctOverride?: number;
}

export interface RealEstateProject {
  _id: string;
  tenantId: string;
  name: string;
  slug?: string;
  projectCode: string;
  developerName: string;
  country: CountryCode;
  city: string;
  location: string;
  reraNumber: string;
  projectType: 'Residential' | 'Corporate' | 'Agricultural' | 'Commercial' | 'Mixed-Use' | 'Plotted';
  launchDate: string;
  completionDate: string;
  status: 'Pre-Launch' | 'Under Construction' | 'Ready to Move';
  totalUnits: number;
  availableUnits: number;
  totalLandAreaAcres?: number;
  permissibleFsi?: number;
  buildableLandPct?: number;
  openSpacePct?: number;
  isPublicHidden?: boolean;
  corporateMeta?: {
    grade?: string;
    avgCamPerSqFt?: number;
    leaseYieldPct?: number;
    lockInMonths?: number;
  };
  agriculturalMeta?: {
    totalAcres?: number;
    gunthaArea?: number;
    surveyOrGatNo?: string;
    naStatus?: NaStatus;
    waterSource?: string;
    roadAccess?: string;
    soilType?: string;
  };
  grossDevelopmentValue: number; // GDV
  estimatedConstructionCost: number;
  projectedProfitMargin: number; // Percentage
  statutoryApprovals?: ProjectStatutoryApprovals;
  taxOverrides?: ProjectTaxOverrides;
  phases: {
    phaseName: string;
    towerName: string;
    totalFloors: number;
    unitsCount: number;
    completionTarget: string;
    wing?: string;
    elevationProfile?: string;
    towerAmenities?: string[];
  }[];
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
  createdAt: string;
  updatedAt: string;
}

export type UnitStatus = 'Available' | 'Held' | 'Reserved' | 'Booked' | 'Sold';

export interface IVastuLifeBenefitItem {
  id?: string;
  label?: string;
  pillar?: string;
  supportScore: number;
  complianceBadge?: string;
  badge?: string;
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
  harmoniousZoneCount?: number;
  totalZoneCount?: number;
  lifeBenefits?: IVastuLifeBenefitItem[];
  roomAlignments?: IVastuRoomAlignmentItem[];
  snapshotJson?: Record<string, unknown>;
  verifiedAt?: string;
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
  priceDiffPercent: number; // e.g. -4.2
  carpetEfficiencyPercent: number; // e.g. 82
  floorPremiumTag: string;
  vastuRank: string;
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

export interface RealEstateUnit {
  _id: string;
  tenantId: string;
  projectId: string;
  projectName: string;
  projectSlug?: string;
  folderId?: string | null;
  isPublicHidden?: boolean;
  priceMasked?: boolean;
  unitNumber: string;
  slug?: string;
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
  areaUnit?: AreaMeasureUnit;
  landAreaValue?: number;
  surveyNumber?: string;
  naStatus?: NaStatus;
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
  plcCharge: number; // Preferential Location Charge
  carParkingCost: number;
  parkingType?: ParkingType;
  parkingSlotsCount?: number;
  circleRatePerSqFt?: number;
  isOcReceived?: boolean;
  totalAgreementValue: number;
  currency: 'AED' | 'INR';
  status: UnitStatus;
  heldByBuyerName?: string;
  heldByAgentName?: string;
  holdExpiresAt?: string;
  vastu?: IVastuDetails;
  comparativeInsights?: IComparativeInsights;
  pricingDetails?: IPricingDetails;
  assets?: IUnitAssets;
  salesContact?: ISalesContact;
  createdAt: string;
  updatedAt: string;
}

export interface PublicMicroListingData {
  unit: RealEstateUnit;
  project: RealEstateProject;
  similarUnits?: RealEstateUnit[];
  visibilityPolicy?: DirectorySharePolicy | null;
  backDirectory?: { name: string; shareSlug: string } | null;
}

export interface CostSheetBreakdown {
  unitNumber: string;
  projectName: string;
  tower: string;
  carpetAreaSqFt: number;
  basePrice: number;
  floorRise: number;
  plcCharge: number;
  carParkingCost: number;
  parkingType?: string;
  parkingSlotsCount?: number;
  clubhouseCharges?: number;
  netAgreementValue: number;
  circleRatePerSqFt?: number;
  circleRateFloor?: number;
  circleRateDelta?: number;
  stampDutyBase?: number;
  isOcGstExempt?: boolean;
  effectiveGstPct?: number;
  statePresetUsed?: string;
  statePresetName?: string;
  effectiveTaxProfile?: {
    stampDutyPct: number;
    registrationPct: number;
    registrationCap: number;
    gstPct: number;
  };
  statutoryCharges: {
    label: string;
    percentage: number;
    amount: number;
  }[];
  otherCharges: {
    label: string;
    amount: number;
  }[];
  discountApplied?: number;
  discountAmount?: number;
  grandTotal: number;
  currency: 'AED' | 'INR';
  paymentSchedule?: {
    milestone: string;
    percentage: number;
    amount: number;
  }[];
}

export interface DealHomeLoan {
  required?: boolean;
  fundingMode?: 'Self-Funded' | 'Home Loan';
  bankName?: string;
  dsaName?: string;
  dsaPhone?: string;
  stage?: 'Not Started' | 'Applied' | 'Docs Collected' | 'Bank Logged In' | 'Sanctioned' | 'Legal & Tech Done' | 'Disbursed';
  status?: 'Not Started' | 'Applied' | 'Sanctioned' | 'Disbursed';
  sanctionedAmount?: number;
  applicationRef?: string;
  updatedAt?: string;
}

export interface DealRegistrationMilestone {
  allotmentIssuedAt?: string;
  bbaExecutedAt?: string;
  stampDutyPaid?: boolean;
  stampDutyAmount?: number;
  subRegistrarSlotAt?: string;
  registeredAt?: string;
  registrationNumber?: string;
}

export interface DealRegistrationSummary {
  bbaDraftedAt?: string;
  bbaSignedAt?: string;
  stampDutyAmount?: number;
  stampDutyPaid?: boolean;
  registrationDate?: string;
  subRegistrarOffice?: string;
  registryNumber?: string;
}

export interface DealNegotiationOffer {
  offerId: string;
  buyerOfferAmount: number;
  counterAmount?: number;
  offeredBy: 'Buyer' | 'Developer' | 'Seller';
  note?: string;
  status: 'Pending' | 'Accepted' | 'Countered' | 'Rejected';
  createdAt: string;
}

export interface DealTokenAndBooking {
  tokenAmount?: number;
  paymentMode?: 'UPI' | 'NEFT/RTGS' | 'Cheque' | 'Demand Draft';
  receiptRef?: string;
  holdExpiresAt?: string;
  bookingFormRef?: string;
  allotmentDate?: string;
  unitBlocked?: boolean;
}

export interface DealKycDocumentItem {
  docKey: string;
  label: string;
  category?: 'RERA' | 'Title & EC' | 'OC / CC' | 'PAN / Aadhaar KYC' | 'BBA / Allotment';
  status: 'Pending' | 'Verified' | 'Issue Flagged' | 'N/A';
  referenceNo?: string;
  fileUrl?: string;
  verifiedAt?: string;
  notes?: string;
}

export interface CommissionSubBrokerSplit {
  subBrokerId?: string;
  subBrokerName?: string;
  splitPercentage?: number;
  grossShare?: number;
  tdsDeducted?: number;
  netPayable?: number;
  status?: 'Pending' | 'Released';
}

export type BrokerDealStage =
  | 'Offer'
  | 'Token'
  | 'Booking'
  | 'Loan & Legal'
  | 'Registration'
  | 'Closed'
  | 'Dropped';

export interface RealEstateDeal {
  _id: string;
  tenantId: string;
  dealNumber: string;
  dealCategory?: 'Primary Developer' | 'Resale' | 'Commercial' | 'Rental' | 'Plot / Land';
  leadId?: string;
  propertyId?: string;
  visitId?: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  agentName: string;
  channelPartnerName?: string;
  projectId?: string;
  projectName?: string;
  unitId?: string;
  unitNumber?: string;
  propertyOrUnitTitle: string;
  dealType: 'Sale' | 'Lease' | 'Off-Plan Booking';
  dealValue: number;
  totalPaid?: number;
  tokenAmount?: number;
  tokenReceivedAt?: string;
  tokenExpiresAt?: string;
  tokenAndBooking?: DealTokenAndBooking;
  preBbaCapOverrideApprovedBy?: string;
  circleRateValue?: number;
  legalClearanceSummary?: {
    totalRequired: number;
    verifiedCount: number;
    status: 'Incomplete' | 'Cleared' | 'Flagged';
  };
  legalChecklist?: LegalDocumentItem[];
  kycDocuments?: DealKycDocumentItem[];
  tenPointChecklist?: TenPointChecklistItem[];
  commissionPercentage: number;
  grossCommission: number;
  currency: 'AED' | 'INR';
  stage:
    | 'Qualified'
    | 'Proposal'
    | 'Negotiation'
    | 'Token Received'
    | 'Agreement Executed'
    | 'Closed Won'
    | 'Closed Lost'
    | BrokerDealStage;
  pipelineStage?: BrokerDealStage;
  allotmentNumber?: string;
  bbaStatus?: 'Pending' | 'Draft' | 'Drafted' | 'Sent for Signature' | 'Executed';
  country: CountryCode;
  offers: {
    offeredBy: 'Buyer' | 'Developer' | 'Seller';
    amount: number;
    terms?: string;
    date: string;
    status: 'Pending' | 'Accepted' | 'Rejected' | 'Countered';
  }[];
  negotiationOffers?: DealNegotiationOffer[];
  expectedCloseDate: string;
  notes?: string;
  mandateId?: string;
  subBrokerId?: string;
  subBrokerName?: string;
  subBrokerSplitPct?: number;
  homeLoan?: DealHomeLoan;
  registrationMilestone?: DealRegistrationMilestone;
  registration?: DealRegistrationSummary;
  possessionStatus?:
    | 'Pre-Handover'
    | 'Snagging Scheduled'
    | 'Snagging Cleared'
    | 'Keys Handed Over'
    | 'Converted to Managed Asset';
  managedAssetId?: string;
  createdAt: string;
  updatedAt: string;
}

export type StructuredVisitFeedback =
  | 'Interested'
  | 'Price Issue'
  | 'Layout Issue'
  | 'Location Issue'
  | 'Ready for Offer';

export interface RealEstateSiteVisit {
  _id: string;
  tenantId: string;
  leadId?: string;
  propertyId?: string;
  dealId?: string;
  clientName: string;
  clientPhone: string;
  agentName: string;
  projectNameOrProperty: string;
  scheduledAt: string;
  status: 'Scheduled' | 'Booked' | 'Confirmed' | 'On Site' | 'In Chair' | 'Completed' | 'Cancelled' | 'No Show';
  driverAssigned?: string;
  cabPickupLocation?: string;
  feedbackRating?: number; // 1 to 5
  feedbackNotes?: string;
  structuredFeedback?: StructuredVisitFeedback;
  nextStep?: 'Send Cost Sheet' | 'Schedule 2nd Visit' | 'Make Offer' | 'Not Interested';
  completionAction?: 'complete_only' | 'thank_you_only' | 'review_and_thank_you' | 'schedule_followup';
  checkInTime?: string;
  checkInLocationNote?: string;
  checkInGps?: { lat?: number; lng?: number };
  tourStartTime?: string;
  completedAt?: string;
  followUpVisitId?: string;
  visitProofOtp?: string;
  otpVerifiedAt?: string;
  otpVerifiedBy?: string;
  otpVerificationStatus?: 'Pending' | 'Verified' | 'Bypassed';
  channelPartnerName?: string;
  registrationCode?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivityTaskType =
  | 'Callback'
  | 'Follow-up'
  | 'Document Pickup'
  | 'Builder Meeting'
  | 'Site Visit Prep';

export interface RealEstateActivityTask {
  _id: string;
  tenantId: string;
  vertical: 'broker_os' | 'developer_os';
  taskCode: string;
  title: string;
  type: ActivityTaskType;
  leadId?: string;
  dealId?: string;
  propertyId?: string;
  visitId?: string;
  clientName?: string;
  clientPhone?: string;
  propertyTitle?: string;
  dueAt: string;
  snoozedUntil?: string;
  completedAt?: string;
  priority: 'High' | 'Medium' | 'Low';
  assignedTo: string;
  status: 'Open' | 'Completed' | 'Snoozed' | 'Cancelled';
  outcomeNote?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateCommission {
  _id: string;
  tenantId: string;
  vertical?: 'developer_os' | 'broker_os';
  dealId?: string;
  dealNumber: string;
  clientName: string;
  propertyTitle: string;
  developerName?: string;
  dealValue: number;
  commissionPercentage?: number;
  expectedAmount?: number;
  receivedAmount?: number;
  ledgerStatus?: 'Expected' | 'Invoiced' | 'Received';
  invoiceRef?: string;
  payoutRefNote?: string;
  agencyShareAmount?: number;
  advisorShareAmount?: number;
  subBrokerShareAmount?: number;
  grossCommission: number;
  agentName: string;
  agentSharePercentage: number;
  agentPayout: number;
  teamLeadOverride: number;
  brokerageRetention: number;
  tdsDeduction: number;
  currency: 'AED' | 'INR';
  payoutStatus: 'Pending Approval' | 'Approved' | 'Disbursed';
  disbursedAt?: string;
  subBrokerSplit?: CommissionSubBrokerSplit;
  gstDetails?: {
    gstType?: 'CGST+SGST' | 'IGST';
    gstRate?: number;
    gstAmount?: number;
    invoiceNumber?: string;
  };
  tdsDetails?: {
    section?: '194H' | '194M';
    rate?: number;
    amount?: number;
  };
  createdAt: string;
}

export interface RealEstateLease {
  _id: string;
  tenantId: string;
  leaseNumber: string;
  propertyTitle: string;
  tenantName: string;
  tenantPhone: string;
  tenantEmail?: string;
  ownerName: string;
  monthlyRent: number;
  securityDeposit: number;
  leaseStartDate: string;
  leaseEndDate: string;
  currency: 'AED' | 'INR';
  status: 'Active' | 'Expiring Soon' | 'Expired' | 'Terminated';
  ejariOrRegistrationNumber?: string;
  registrationRef?: string;
  managedAssetId?: string;
  lockInMonths?: number;
  monthlyRentPaymentStatus?: 'Paid' | 'Pending' | 'Overdue';
  lastRentPaidAt?: string;
  annualEscalationPercentage?: number;
  renewalStatus?: 'Not Due' | 'Renewal Reminder Sent' | 'Renewed' | 'Vacating';
  rentPaymentFrequency: 'Monthly' | 'Quarterly' | 'Yearly';
  arrearsAmount: number;
  nextRentDueDate: string;
  workOrdersCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateSocietyRedev {
  _id: string;
  tenantId: string;
  societyName: string;
  societyRegistrationNumber: string;
  location: string;
  city: string;
  totalMembers: number;
  consentedMembers: number;
  consentPercentage: number;
  plotAreaSqMtrs: number;
  existingBuiltUpSqFt: number;
  baseFSI: number;
  sanctionableFSI: number;
  totalSaleableComponentSqFt: number;
  minimumCarpetEntitlementPct: number; // e.g. 25% to 35% extra area
  hardshipAllowancePerSqFtMonth: number; // Transit rent
  corpusFundPerMember: number;
  status: 'Feasibility' | 'Tender Issued' | 'DA Executed' | 'Vacation & Demolition' | 'Construction' | 'Handover';
  members: {
    flatNumber: string;
    memberName: string;
    existingCarpetSqFt: number;
    entitledCarpetSqFt: number;
    hasConsented: boolean;
    transitRentPaidTill?: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateKPIs {
  totalPipelineValue: number;
  activeLeadsCount: number;
  unitsAvailableCount: number;
  unitsBookedCount: number;
  grossCommissionEarned: number;
  siteVisitsThisMonth: number;
  currency: 'AED' | 'INR';
  salesVelocityUnitsPerMonth: number;
  avgConstructionProgressPct?: number;
  escrowProtected70?: number;
  escrowProtectedBalance?: number;
  openSnagsCount?: number;
  channelPartnersCount?: number;
  verifiedChannelPartners?: number;
}

export interface RealEstateMilestone {
  _id: string;
  tenantId: string;
  projectId: string;
  projectName: string;
  tower: string;
  name: string;
  sequence: number;
  targetDate: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Delayed';
  progress: number;
  paymentPercentage: number;
  architectCert: string;
  reraFormNumber?: string;
  demandIssuedCount: number;
  demandBilledAmount: number;
  currency: 'INR' | 'AED';
  completedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}


export interface RealEstateSnag {
  _id: string;
  tenantId: string;
  projectId: string;
  projectName: string;
  tower: string;
  unitNumber: string;
  roomArea?: string;
  photoUrl?: string;
  title: string;
  category: 'MEP' | 'Civil & Masonry' | 'Painting & Finish' | 'Carpentry & Glazing' | 'Waterproofing' | 'RERA Compliance';
  severity: 'Critical' | 'Major' | 'Minor';
  status: 'Open' | 'In Remediation' | 'Verified Closed' | 'Reported' | 'Builder Assigned' | 'Fixed' | 'Verified';
  assignedContractor: string;
  managedAssetId?: string;
  reportedByName?: string;
  buyerSignedOffAt?: string;
  dueDate?: string;
  resolvedAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}


export interface RealEstateChannelPartner {
  _id: string;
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
  lastBroadcastAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}


export interface RealEstatePaymentDemand {
  _id: string;
  tenantId: string;
  demandNumber: string;
  dealId?: string;
  dealNumber?: string;
  milestoneId?: string;
  projectId: string;
  projectName: string;
  unitNumber: string;
  buyerName: string;
  buyerPhone: string;
  milestoneName: string;
  dueDate: string;
  baseAmount: number;
  gstAmount: number;
  totalDue: number;
  paidAmount: number;
  escrowPercent: number;
  currency: 'INR' | 'AED';
  status: 'Issued' | 'Partially Paid' | 'Paid' | 'Overdue';
  paymentMode?: string;
  transactionRef?: string;
  paidAt?: string;
  mandateId?: string;
  lastReminderSentAt?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}


export interface RealEstateEscrowSummary {
  totalBilled: number;
  totalCollected: number;
  totalOutstanding: number;
  protectedEscrow70: number;
  developerOperating30: number;
  collectionEfficiencyPct: number;
}

export interface RealEstateCampaign {
  _id: string;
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
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateIntelligenceSummary {
  recoveryOpportunities: {
    leadId: string;
    name: string;
    phone: string;
    country: CountryCode;
    currency: 'INR' | 'AED';
    stage: string;
    score: number;
    slaStatus: 'healthy' | 'warning' | 'breached';
    stalledDays: number;
    lastInterest: string;
    matchedUnit: {
      unitId: string;
      unitNumber: string;
      projectName: string;
      totalAgreementValue: number;
      currency: 'INR' | 'AED';
    } | null;
    opportunity: string;
    suggestedAction: string;
  }[];
  priceBenchmarks: {
    projectName: string;
    available: number;
    booked: number;
    currency: string;
    avgRate: number;
    absorptionPct: number;
    recommendation: string;
  }[];
  slaBreachesCount: number;
  activeDealsCount: number;
  overdueDemandsCount: number;
  openSnagsCount: number;
  avgConstructionProgressPct: number;
}

export interface RealEstateMandate {
  _id: string;
  tenantId: string;
  vertical: 'broker_os';
  mandateCode: string;
  projectId: string;
  projectName: string;
  developerName: string;
  developerContactName?: string;
  developerContactPhone?: string;
  reraNumber?: string;
  mandateType: 'Sole Selling' | 'Exclusive Post-OC' | 'Co-Mandate' | 'Managed Leasing Desk';
  status: 'Active' | 'Paused' | 'Expired' | 'Closed';
  commissionSlabPct: number;
  volumeAcceleratorPct?: number;
  subBrokerDefaultSplitPct?: number;
  leadProtectionDays: number;
  targetUnits: number;
  unitsSoldCount: number;
  validFrom: string;
  validTo: string;
  notes?: string;
  project?: RealEstateProject | null;
  unitStats?: {
    total: number;
    available: number;
    held: number;
    booked: number;
    ocReady: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateSubBroker {
  _id: string;
  tenantId: string;
  vertical: 'broker_os';
  subBrokerCode: string;
  agencyName: string;
  contactPerson: string;
  phone: string;
  email?: string;
  reraNumber?: string;
  panNumber?: string;
  gstin?: string;
  tdsSection: '194H' | '194M';
  defaultSplitPct: number;
  kycStatus: 'Verified' | 'Pending Review' | 'Suspended';
  active: boolean;
  notes?: string;
  stats?: {
    attributedDealsCount: number;
    attributedVolume: number;
    grossShare: number;
    tdsDeducted: number;
    netPayable: number;
  };
  createdAt: string;
  updatedAt: string;
}

export interface ManagedAssetRentEntry {
  monthKey: string;
  rentDue: number;
  maintenanceDue: number;
  collectedAmount: number;
  managementFeeDeducted: number;
  netOwnerPayout: number;
  status: 'Due' | 'Collected' | 'Disbursed to Owner' | 'Overdue';
  collectedAt?: string;
  payoutRef?: string;
}

export interface ManagedAssetTicket {
  ticketId: string;
  title: string;
  category: 'Plumbing' | 'Electrical' | 'AC & Appliances' | 'Painting & Civil' | 'Society & Common Area';
  reportedBy: 'Tenant' | 'Owner' | 'CP Inspector';
  vendorName?: string;
  estimatedCost: number;
  ownerApproved: boolean;
  status: 'Open' | 'Awaiting Owner Approval' | 'In Progress' | 'Completed';
  createdAt: string;
  resolvedAt?: string;
}

export interface RealEstateManagedAsset {
  _id: string;
  tenantId: string;
  vertical: 'broker_os';
  assetCode: string;
  sourceDealId?: string;
  projectId?: string;
  projectName?: string;
  tower?: string;
  unitNumber: string;
  propertyTitle: string;
  ownerName: string;
  ownerPhone: string;
  ownerEmail?: string;
  ownerType: 'End-User' | 'Domestic Investor' | 'NRI Investor';
  nriFlag?: boolean;
  ownerTimezone?: string;
  ownerWhatsapp?: string;
  handoverStatus?: 'Pending Inspection' | 'Snagging Active' | 'Handed Over' | 'Leased';
  resaleOpportunityFlag?: boolean;
  mandateStatus: 'Handover In Progress' | 'Ready to Occupy' | 'Managed Leasing' | 'Self-Occupied' | 'Resale Watch';
  leaseId?: string;
  managementFeePct: number;
  keyCustody: {
    status?: 'With Office' | 'With Owner' | 'With Tenant';
    keysHeldCount: number;
    accessCardsCount: number;
    parkingStickersCount: number;
    lockerSlot?: string;
    custodianName?: string;
    handedOverToOwnerAt?: string;
  };
  snagClearanceStatus: 'Not Started' | 'Inspection Pending' | 'Open Snags' | 'Cleared';
  societyNocStatus: 'Not Applicable' | 'Pending Developer NOC' | 'Society Formed' | 'Share Certificate Issued';
  rentLedger: ManagedAssetRentEntry[];
  maintenanceTickets: ManagedAssetTicket[];
  resaleWatch?: {
    purchasePrice?: number;
    targetExitPrice?: number;
    holdSinceDate?: string;
    targetExitDate?: string;
    resaleMandateSigned?: boolean;
  };
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type PortalChannelKey = 'ninetyNineAcres' | 'magicBricks' | 'housing';

export interface PortalChannelConfig {
  enabled: boolean;
  accountId: string;
  username: string;
  hasApiKey: boolean;
  apiKeyMasked: string;
  hasApiSecret: boolean;
  apiSecretMasked: string;
  pullEndpointUrl: string;
  autoAssignRoundRobin: boolean;
  lastSyncedAt: string | null;
  lastSyncStatus: 'never' | 'ok' | 'pending_credentials' | 'error';
  lastSyncMessage: string;
  leadsImportedCount: number;
}

export interface PortalIntegrationsConfig {
  webhookSecret: string;
  feedToken: string;
  defaultVertical: 'broker_os' | 'developer_os';
  ninetyNineAcres: PortalChannelConfig;
  magicBricks: PortalChannelConfig;
  housing: PortalChannelConfig;
  webhookUrls: {
    ninetyNineAcres: string;
    magicBricks: string;
    housing: string;
  };
  xmlFeedUrls: {
    ninetyNineAcres: string;
    magicBricks: string;
    all: string;
  };
  syndicatedCounts: {
    ninetyNineAcres: number;
    magicBricks: number;
    totalActive: number;
  };
}

export interface PortalPullSyncResult {
  portal: PortalChannelKey;
  displayName: string;
  status: 'ok' | 'pending_credentials' | 'disabled' | 'error';
  createdCount: number;
  deduplicatedCount: number;
  message: string;
}
