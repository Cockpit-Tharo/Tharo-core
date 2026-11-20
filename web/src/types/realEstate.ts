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

export interface RealEstateLeadActivity {
  type: 'Note' | 'Call' | 'WhatsApp' | 'Site Visit' | 'EOI Token' | 'Recovery Nudge';
  summary: string;
  actor: string;
  createdAt: string;
}

export interface RealEstateLead {
  _id: string;
  tenantId: string;
  name: string;
  phone: string;
  email?: string;
  country: CountryCode;
  source:
    | 'Meta Ads'
    | 'Google Ads'
    | 'PropertyFinder'
    | '99acres'
    | 'MagicBricks'
    | 'Bayut'
    | 'Walk-in'
    | 'Referral'
    | 'Channel Partner'
    | 'Dynamic Micro-Listing'
    | 'Website';
  stage: 'New' | 'Contacted' | 'Site Visit Scheduled' | 'Visited' | 'Negotiation' | 'Booked' | 'Lost';
  score: number; // 0 - 100
  budgetMin: number;
  budgetMax: number;
  currency: 'AED' | 'INR';
  preferredType: 'Apartment' | 'Villa' | 'Penthouse' | 'Commercial Office' | 'Retail Shop' | 'Plot';
  preferredLocations: string[];
  interestedProject?: string;
  channelPartnerName?: string;
  eoiAmount?: number;
  eoiReceiptNumber?: string;
  assignedAgent?: string;
  assignedAgentName?: string;
  slaStatus: 'healthy' | 'warning' | 'breached';
  slaDueAt?: string;
  pipoInsight?: string;
  notes?: string;
  activities?: RealEstateLeadActivity[];
  lastContactedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateProperty {
  _id: string;
  tenantId: string;
  title: string;
  propertyCode: string;
  country: CountryCode;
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
  permitNumber?: string; // Trakheesi Permit (Dubai) or RERA Reg No (India)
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
  vastu?: IVastuDetails;
  comparativeInsights?: IComparativeInsights;
  createdAt: string;
  updatedAt: string;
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
  reraNumber: string; // e.g. RERA-MH-2024-001 or DLD Permit 10442
  projectType: 'Residential' | 'Commercial' | 'Mixed-Use' | 'Plotted';
  launchDate: string;
  completionDate: string;
  status: 'Pre-Launch' | 'Under Construction' | 'Ready to Move';
  totalUnits: number;
  availableUnits: number;
  totalLandAreaAcres?: number;
  grossDevelopmentValue: number; // GDV
  estimatedConstructionCost: number;
  projectedProfitMargin: number; // Percentage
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
  unitNumber: string;
  slug?: string;
  tower: string;
  floor: number;
  unitType: '1BHK' | '2BHK' | '3BHK' | '4BHK' | 'Penthouse' | 'Office Suite' | 'Retail Shop';
  carpetAreaSqFt: number;
  superBuiltUpSqFt: number;
  balconyAreaSqFt?: number;
  orientation?: string;
  facing: 'North' | 'East' | 'West' | 'South' | 'Park Facing' | 'Sea View' | 'Burj Khalifa View';
  scenicViews?: string[];
  baseRatePerSqFt: number;
  floorRisePerSqFt: number;
  plcCharge: number; // Preferential Location Charge
  carParkingCost: number;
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
  netAgreementValue: number;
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

export interface RealEstateDeal {
  _id: string;
  tenantId: string;
  dealNumber: string;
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
  commissionPercentage: number;
  grossCommission: number;
  currency: 'AED' | 'INR';
  stage: 'Qualified' | 'Proposal' | 'Negotiation' | 'Token Received' | 'Agreement Executed' | 'Closed Won' | 'Closed Lost';
  allotmentNumber?: string;
  bbaStatus?: 'Pending' | 'Drafted' | 'Sent for Signature' | 'Executed';
  country: CountryCode;
  offers: {
    offeredBy: 'Buyer' | 'Developer' | 'Seller';
    amount: number;
    terms?: string;
    date: string;
    status: 'Pending' | 'Accepted' | 'Rejected' | 'Countered';
  }[];
  expectedCloseDate: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateSiteVisit {
  _id: string;
  tenantId: string;
  clientName: string;
  clientPhone: string;
  agentName: string;
  projectNameOrProperty: string;
  scheduledAt: string;
  status: 'Scheduled' | 'Completed' | 'Cancelled' | 'No Show';
  driverAssigned?: string;
  cabPickupLocation?: string;
  feedbackRating?: number; // 1 to 5
  feedbackNotes?: string;
  nextStep?: 'Send Cost Sheet' | 'Schedule 2nd Visit' | 'Make Offer' | 'Not Interested';
  createdAt: string;
  updatedAt: string;
}

export interface RealEstateCommission {
  _id: string;
  tenantId: string;
  dealNumber: string;
  clientName: string;
  propertyTitle: string;
  dealValue: number;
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
  title: string;
  category: 'MEP' | 'Civil & Masonry' | 'Painting & Finish' | 'Carpentry & Glazing' | 'Waterproofing' | 'RERA Compliance';
  severity: 'Critical' | 'Major' | 'Minor';
  status: 'Open' | 'In Remediation' | 'Verified Closed';
  assignedContractor: string;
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
