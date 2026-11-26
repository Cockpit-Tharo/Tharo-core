import mongoose, { Schema, Document } from 'mongoose';
import crypto from 'crypto';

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

export interface IIndianStateTaxPreset {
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

export const INDIAN_STATE_TAX_PRESETS: Record<IndianStateTaxPresetCode, IIndianStateTaxPreset> = {
  MH: {
    code: 'MH',
    name: 'Maharashtra (Mumbai, Pune, Thane)',
    stampDutyPct: 6,
    femaleBuyerRebatePct: 1,
    registrationPct: 1,
    registrationCap: 30000,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '1% Registration capped at ₹30,000 above ₹30L; 1% women rebate under Maharashtra Stamp Act.'
  },
  KA: {
    code: 'KA',
    name: 'Karnataka (Bengaluru, Mysuru)',
    stampDutyPct: 5,
    femaleBuyerRebatePct: 0,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '5% Stamp Duty above ₹45L; 1% uncapped Registration on guidance value or agreement value.'
  },
  DL: {
    code: 'DL',
    name: 'Delhi NCR',
    stampDutyPct: 6,
    femaleBuyerRebatePct: 2,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '6% male / 4% female Stamp Duty plus 1% uncapped Registration against Circle Rate floor.'
  },
  HR: {
    code: 'HR',
    name: 'Haryana (Gurugram, Faridabad)',
    stampDutyPct: 7,
    femaleBuyerRebatePct: 2,
    registrationPct: 1,
    registrationCap: 50000,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: 'Urban municipal area Stamp Duty with tiered Registration slab cap up to ₹50,000.'
  },
  UP: {
    code: 'UP',
    name: 'Uttar Pradesh (Noida, Lucknow)',
    stampDutyPct: 7,
    femaleBuyerRebatePct: 1,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '7% Stamp Duty (1% female rebate up to ceiling) and 1% Registration on Circle Rate floor.'
  },
  GJ: {
    code: 'GJ',
    name: 'Gujarat (Ahmedabad, Surat, GIFT)',
    stampDutyPct: 4.9,
    femaleBuyerRebatePct: 0,
    registrationPct: 1,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '4.9% composite Stamp Duty (with 1% registration exempt in women-sole cases by state policy).'
  },
  TN: {
    code: 'TN',
    name: 'Tamil Nadu (Chennai, Coimbatore)',
    stampDutyPct: 7,
    femaleBuyerRebatePct: 0,
    registrationPct: 4,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '7% Stamp Duty plus 4% Registration charge on Guideline Value or Agreement Value.'
  },
  KL: {
    code: 'KL',
    name: 'Kerala (Kochi, Kozhikode, TVM)',
    stampDutyPct: 8,
    femaleBuyerRebatePct: 0,
    registrationPct: 2,
    registrationCap: 0,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: '8% Fair-Value Stamp Duty and 2% uncapped Registration on Fair Value / Agreement Value.'
  },
  CUSTOM: {
    code: 'CUSTOM',
    name: 'Custom Indian State Profile',
    stampDutyPct: 6,
    femaleBuyerRebatePct: 0,
    registrationPct: 1,
    registrationCap: 30000,
    underConstructionGstPct: 5,
    affordableGstPct: 1,
    commercialGstPct: 12,
    readyToMoveOcGstPct: 0,
    notes: 'Tenant-customized Indian Stamp Duty, Registration, GST, and Ready Reckoner rates.'
  }
};

export interface ILegalDocumentTemplate {
  docKey: string;
  label: string;
  category: LegalDocAssetCategory;
  required: boolean;
  description?: string;
}

export const DEFAULT_LEGAL_DOCUMENT_TEMPLATES: ILegalDocumentTemplate[] = [
  // Primary Developer
  {
    docKey: 'rera_cert',
    label: 'State RERA Registration Certificate',
    category: 'Primary Developer',
    required: true,
    description: 'Verified State RERA registration ID & portal status'
  },
  {
    docKey: 'layout_approval',
    label: 'Sanctioned Layout & Building Plan',
    category: 'Primary Developer',
    required: true,
    description: 'Municipal / Authority approved layout & FSI sanction'
  },
  {
    docKey: 'cc',
    label: 'Commencement Certificate (CC)',
    category: 'Primary Developer',
    required: true,
    description: 'Mandatory plinth/superstructure start authorization'
  },
  {
    docKey: 'oc',
    label: 'Occupancy Certificate (OC)',
    category: 'Primary Developer',
    required: false,
    description: 'Completion clearance; unlocks 0% GST Ready-to-Move exemption'
  },

  // Resale Direct
  {
    docKey: 'chain_of_title',
    label: '30-Year Chain of Title',
    category: 'Resale Direct',
    required: true,
    description: 'Unbroken historical ownership trail without missing links'
  },
  {
    docKey: 'sale_deed',
    label: 'Registered Sale Deed',
    category: 'Resale Direct',
    required: true,
    description: 'Stamped & Sub-Registrar executed conveyance document'
  },
  {
    docKey: 'ec_loan_noc',
    label: 'Encumbrance Certificate (EC) & Bank Loan NOC',
    category: 'Resale Direct',
    required: true,
    description: 'Confirms zero active mortgage, lien, or bank seizure'
  },
  {
    docKey: 'mutation',
    label: 'Municipal Mutation / Holding Transfer',
    category: 'Resale Direct',
    required: true,
    description: 'Seller name verified on Nagar Nigam / municipal assessment ledger'
  },
  {
    docKey: 'property_tax',
    label: 'Latest Property Tax Paid Receipts',
    category: 'Resale Direct',
    required: true,
    description: 'Zero unpaid municipal property tax arrears'
  },
  {
    docKey: 'society_noc',
    label: 'Cooperative Society Share Transfer NOC',
    category: 'Resale Direct',
    required: true,
    description: 'Society clearance & maintenance dues zero certificate'
  },

  // Plot / Land
  {
    docKey: 'title_deed',
    label: 'Clear Ownership Title Deed',
    category: 'Plot / Land',
    required: true,
    description: 'Root land ownership proof and alienation right'
  },
  {
    docKey: 'revenue_extract',
    label: 'Khatauni / 7/12 (Satbara) Extract',
    category: 'Plot / Land',
    required: true,
    description: 'Official land revenue record showing holding area & entries'
  },
  {
    docKey: 'mutation',
    label: 'Land Mutation Entry (Dakhil Kharij)',
    category: 'Plot / Land',
    required: true,
    description: 'Updated Tehsil / Revenue mutation reflecting seller title'
  },
  {
    docKey: 'na_conversion',
    label: 'NA / Non-Agricultural Conversion Order',
    category: 'Plot / Land',
    required: true,
    description: 'Mandatory for residential/commercial construction on rural land'
  },
  {
    docKey: 'ec_loan_noc',
    label: 'Encumbrance Certificate (EC)',
    category: 'Plot / Land',
    required: true,
    description: 'Sub-Registrar non-encumbrance search across 15–30 years'
  },

  // Commercial
  {
    docKey: 'rera_or_cc',
    label: 'RERA Registration & Commencement Certificate',
    category: 'Commercial',
    required: true,
    description: 'Commercial project regulatory registration & build approval'
  },
  {
    docKey: 'oc',
    label: 'Commercial Occupancy Certificate (OC)',
    category: 'Commercial',
    required: true,
    description: 'Required before fit-out and commercial leasing operations'
  },
  {
    docKey: 'fire_noc',
    label: 'Fire & Life Safety NOC',
    category: 'Commercial',
    required: true,
    description: 'Municipal Fire Department compliance clearance'
  },
  {
    docKey: 'ec_loan_noc',
    label: 'Encumbrance Certificate (EC) & Loan NOC',
    category: 'Commercial',
    required: true,
    description: 'Zero undisclosed charge or pending lender lien'
  },
  {
    docKey: 'property_tax',
    label: 'Commercial Property Tax Receipts',
    category: 'Commercial',
    required: true,
    description: 'Verified municipal commercial tax settlement'
  },

  // Rental
  {
    docKey: 'leave_license',
    label: 'Registered Leave & License / Rent Agreement',
    category: 'Rental',
    required: true,
    description: 'E-registered tenancy agreement with lock-in and escalation clauses'
  },
  {
    docKey: 'police_verification',
    label: 'Tenant Police Verification Receipt',
    category: 'Rental',
    required: true,
    description: 'Local police station KYC clearance'
  },
  {
    docKey: 'society_noc',
    label: 'Society Move-In Permission NOC',
    category: 'Rental',
    required: false,
    description: 'Co-operative housing society tenant boarding approval'
  }
];

export interface ITenPointChecklistTemplate {
  pointKey: string;
  title: string;
  category: string;
}

export const DEFAULT_TEN_POINT_CHECKLIST: ITenPointChecklistTemplate[] = [
  { pointKey: 'location_eval', title: '1. Location Past, Present, Future, Water Supply & Drainage Verified', category: 'Location' },
  { pointKey: 'pricing_circle_rate', title: '2. Agreement Value, Circle Rate Floor & All-In Tax Transparency Verified', category: 'Pricing' },
  { pointKey: 'carpet_area', title: '3. Usable RERA Carpet Area Verified vs Super Built-Up Claim', category: 'Area' },
  { pointKey: 'developer_track', title: '4. Developer Past Delivery Track Record & Ongoing Projects Audited', category: 'Credibility' },
  { pointKey: 'rera_status', title: '5. State RERA Portal Registration & 70/30 Escrow Status Verified', category: 'RERA' },
  { pointKey: 'legal_papers', title: '6. Title Deed, Chain of Title, Sale Deed, EC, Mutation, Khatauni / 7/12 & Tax Clear', category: 'Legal' },
  { pointKey: 'approvals_noc', title: '7. Layout Sanction, CC, OC & Bank / Society NOCs Verified', category: 'Approvals' },
  { pointKey: 'construction_quality', title: '8. Structural Quality, Waterproofing, Electrical & Plumbing Snag Audit', category: 'Quality' },
  { pointKey: 'possession_maintenance', title: '9. Possession Timeline, Advance Maintenance Corpus & Society Handover Clarified', category: 'Handover' },
  { pointKey: 'exit_resale_roi', title: '10. 5 / 10 / 20-Year Exit Liquidity, Rental Yield & Resale ROI Assessed', category: 'ROI' }
];

export interface IParkingTypeOption {
  key: string;
  label: string;
  defaultCostInr: number;
}

export const DEFAULT_PARKING_TYPES: IParkingTypeOption[] = [
  { key: 'Stilt', label: 'Stilt Parking (Covered Ground)', defaultCostInr: 500000 },
  { key: 'Basement', label: 'Basement Covered Parking', defaultCostInr: 700000 },
  { key: 'Podium', label: 'Podium Deck Parking', defaultCostInr: 800000 },
  { key: 'MLCP', label: 'Multi-Level Car Parking (MLCP)', defaultCostInr: 650000 },
  { key: 'Tower Parking', label: 'Automated Tower Parking', defaultCostInr: 950000 },
  { key: 'Open', label: 'Open Uncovered Surface Slot', defaultCostInr: 250000 }
];

export const DEFAULT_UNIT_TYPES: string[] = [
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
  'Retail Shop',
  'Plot / Land',
  'Agricultural / NA Land',
  'Warehouse / Shed'
];

export type PortalChannelKey = 'ninetyNineAcres' | 'magicBricks' | 'housing';

export interface IPortalChannelConfig {
  enabled: boolean;
  accountId?: string;
  username?: string;
  apiKey?: string;
  apiSecret?: string;
  pullEndpointUrl?: string;
  autoAssignRoundRobin: boolean;
  lastSyncedAt?: Date | null;
  lastSyncStatus: 'never' | 'ok' | 'pending_credentials' | 'error';
  lastSyncMessage?: string;
  leadsImportedCount: number;
}

export interface IPortalIntegrationsConfig {
  webhookSecret: string;
  feedToken: string;
  defaultVertical: 'broker_os' | 'developer_os';
  ninetyNineAcres: IPortalChannelConfig;
  magicBricks: IPortalChannelConfig;
  housing: IPortalChannelConfig;
}

export function createDefaultPortalChannelConfig(): IPortalChannelConfig {
  return {
    enabled: false,
    accountId: '',
    username: '',
    apiKey: '',
    apiSecret: '',
    pullEndpointUrl: '',
    autoAssignRoundRobin: true,
    lastSyncedAt: null,
    lastSyncStatus: 'never',
    lastSyncMessage: '',
    leadsImportedCount: 0
  };
}

export function createDefaultPortalIntegrations(): IPortalIntegrationsConfig {
  return {
    webhookSecret: crypto.randomBytes(20).toString('hex'),
    feedToken: crypto.randomBytes(20).toString('hex'),
    defaultVertical: 'broker_os',
    ninetyNineAcres: createDefaultPortalChannelConfig(),
    magicBricks: createDefaultPortalChannelConfig(),
    housing: createDefaultPortalChannelConfig()
  };
}

export interface IRealEstateSettings extends Document {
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
  legalDocumentTemplates: ILegalDocumentTemplate[];
  taxonomyConfig: {
    customUnitTypes: string[];
    parkingTypes: IParkingTypeOption[];
  };
  investmentBenchmarks: {
    residentialRentalYieldPct: number;
    commercialRentalYieldPct: number;
    defaultAnnualAppreciationPct: number;
    defaultHoldYears: number;
  };
  publicShareDefaults: {
    hideSoldUnits: boolean;
    hideHeldUnits: boolean;
    hideExactPrice: boolean;
    hideCostSheet: boolean;
    hideLegalDocs: boolean;
    hideContactOwner: boolean;
    defaultExpiryDays: number;
  };
  portalIntegrations?: IPortalIntegrationsConfig;
  createdAt: Date;
  updatedAt: Date;
}

const PortalChannelSchema = new Schema<IPortalChannelConfig>(
  {
    enabled: { type: Boolean, default: false },
    accountId: { type: String, trim: true, default: '' },
    username: { type: String, trim: true, default: '' },
    apiKey: { type: String, trim: true, default: '' },
    apiSecret: { type: String, trim: true, default: '' },
    pullEndpointUrl: { type: String, trim: true, default: '' },
    autoAssignRoundRobin: { type: Boolean, default: true },
    lastSyncedAt: { type: Date, default: null },
    lastSyncStatus: {
      type: String,
      enum: ['never', 'ok', 'pending_credentials', 'error'],
      default: 'never'
    },
    lastSyncMessage: { type: String, trim: true, default: '' },
    leadsImportedCount: { type: Number, default: 0, min: 0 }
  },
  { _id: false }
);

const RealEstateSettingsSchema = new Schema<IRealEstateSettings>(
  {
    tenantId: { type: String, required: true, unique: true, index: true },
    taxProfile: {
      activeStatePreset: {
        type: String,
        enum: ['MH', 'KA', 'DL', 'HR', 'UP', 'GJ', 'TN', 'KL', 'CUSTOM'],
        default: 'MH'
      },
      stampDutyPct: { type: Number, default: 6, min: 0, max: 15 },
      femaleBuyerRebatePct: { type: Number, default: 1, min: 0, max: 5 },
      registrationPct: { type: Number, default: 1, min: 0, max: 10 },
      registrationCap: { type: Number, default: 30000, min: 0, max: 5000000 },
      underConstructionGstPct: { type: Number, default: 5, min: 0, max: 28 },
      affordableGstPct: { type: Number, default: 1, min: 0, max: 18 },
      commercialGstPct: { type: Number, default: 12, min: 0, max: 28 },
      readyToMoveOcGstPct: { type: Number, default: 0, min: 0, max: 12 },
      applyCircleRateFloor: { type: Boolean, default: true },
      defaultCircleRatePerSqFt: { type: Number, default: 0, min: 0, max: 1000000 }
    },
    complianceRules: {
      enforcementMode: { type: String, enum: ['warn', 'strict'], default: 'warn' },
      tokenValidityDays: { type: Number, default: 30, min: 1, max: 180 },
      preBbaBookingCapPct: { type: Number, default: 10, min: 1, max: 100 },
      requireBbaForDemandAboveCap: { type: Boolean, default: true }
    },
    legalDocumentTemplates: [
      {
        docKey: { type: String, required: true, trim: true },
        label: { type: String, required: true, trim: true },
        category: {
          type: String,
          enum: ['Primary Developer', 'Resale Direct', 'Plot / Land', 'Commercial', 'Rental'],
          required: true
        },
        required: { type: Boolean, default: true },
        description: { type: String, trim: true }
      }
    ],
    taxonomyConfig: {
      customUnitTypes: [{ type: String, trim: true }],
      parkingTypes: [
        {
          key: { type: String, required: true, trim: true },
          label: { type: String, required: true, trim: true },
          defaultCostInr: { type: Number, default: 500000, min: 0 }
        }
      ]
    },
    investmentBenchmarks: {
      residentialRentalYieldPct: { type: Number, default: 2.5, min: 0, max: 25 },
      commercialRentalYieldPct: { type: Number, default: 7.5, min: 0, max: 30 },
      defaultAnnualAppreciationPct: { type: Number, default: 8.5, min: 0, max: 40 },
      defaultHoldYears: { type: Number, default: 10, min: 1, max: 40 }
    },
    publicShareDefaults: {
      hideSoldUnits: { type: Boolean, default: true },
      hideHeldUnits: { type: Boolean, default: false },
      hideExactPrice: { type: Boolean, default: false },
      hideCostSheet: { type: Boolean, default: false },
      hideLegalDocs: { type: Boolean, default: false },
      hideContactOwner: { type: Boolean, default: false },
      defaultExpiryDays: { type: Number, default: 0, min: 0, max: 365 }
    },
    portalIntegrations: {
      webhookSecret: { type: String, trim: true, default: '' },
      feedToken: { type: String, trim: true, default: '' },
      defaultVertical: {
        type: String,
        enum: ['broker_os', 'developer_os'],
        default: 'broker_os'
      },
      ninetyNineAcres: { type: PortalChannelSchema, default: () => createDefaultPortalChannelConfig() },
      magicBricks: { type: PortalChannelSchema, default: () => createDefaultPortalChannelConfig() },
      housing: { type: PortalChannelSchema, default: () => createDefaultPortalChannelConfig() }
    }
  },
  { timestamps: true }
);

const RealEstateSettings =
  mongoose.models.RealEstateSettings ||
  mongoose.model<IRealEstateSettings>('RealEstateSettings', RealEstateSettingsSchema);

export async function getOrCreateRealEstateSettings(tenantId: string): Promise<IRealEstateSettings> {
  const existing = await RealEstateSettings.findOne({ tenantId });
  if (existing) {
    let changed = false;
    if (!Array.isArray(existing.legalDocumentTemplates) || existing.legalDocumentTemplates.length === 0) {
      existing.legalDocumentTemplates = DEFAULT_LEGAL_DOCUMENT_TEMPLATES;
      changed = true;
    }
    if (!existing.taxonomyConfig?.customUnitTypes?.length) {
      existing.taxonomyConfig = {
        customUnitTypes: DEFAULT_UNIT_TYPES,
        parkingTypes: DEFAULT_PARKING_TYPES
      };
      changed = true;
    }
    if (!existing.publicShareDefaults) {
      existing.publicShareDefaults = {
        hideSoldUnits: true,
        hideHeldUnits: false,
        hideExactPrice: false,
        hideCostSheet: false,
        hideLegalDocs: false,
        hideContactOwner: false,
        defaultExpiryDays: 0
      };
      changed = true;
    }
    if (!existing.portalIntegrations?.webhookSecret || !existing.portalIntegrations?.feedToken) {
      const defaults = createDefaultPortalIntegrations();
      existing.portalIntegrations = {
        webhookSecret: existing.portalIntegrations?.webhookSecret || defaults.webhookSecret,
        feedToken: existing.portalIntegrations?.feedToken || defaults.feedToken,
        defaultVertical: existing.portalIntegrations?.defaultVertical || 'broker_os',
        ninetyNineAcres: existing.portalIntegrations?.ninetyNineAcres || defaults.ninetyNineAcres,
        magicBricks: existing.portalIntegrations?.magicBricks || defaults.magicBricks,
        housing: existing.portalIntegrations?.housing || defaults.housing
      };
      changed = true;
    }
    if (changed) await existing.save();
    return existing;
  }

  return RealEstateSettings.create({
    tenantId,
    taxProfile: {
      activeStatePreset: 'MH',
      stampDutyPct: INDIAN_STATE_TAX_PRESETS.MH.stampDutyPct,
      femaleBuyerRebatePct: INDIAN_STATE_TAX_PRESETS.MH.femaleBuyerRebatePct,
      registrationPct: INDIAN_STATE_TAX_PRESETS.MH.registrationPct,
      registrationCap: INDIAN_STATE_TAX_PRESETS.MH.registrationCap,
      underConstructionGstPct: INDIAN_STATE_TAX_PRESETS.MH.underConstructionGstPct,
      affordableGstPct: INDIAN_STATE_TAX_PRESETS.MH.affordableGstPct,
      commercialGstPct: INDIAN_STATE_TAX_PRESETS.MH.commercialGstPct,
      readyToMoveOcGstPct: INDIAN_STATE_TAX_PRESETS.MH.readyToMoveOcGstPct,
      applyCircleRateFloor: true,
      defaultCircleRatePerSqFt: 0
    },
    complianceRules: {
      enforcementMode: 'warn',
      tokenValidityDays: 30,
      preBbaBookingCapPct: 10,
      requireBbaForDemandAboveCap: true
    },
    legalDocumentTemplates: DEFAULT_LEGAL_DOCUMENT_TEMPLATES,
    taxonomyConfig: {
      customUnitTypes: DEFAULT_UNIT_TYPES,
      parkingTypes: DEFAULT_PARKING_TYPES
    },
    investmentBenchmarks: {
      residentialRentalYieldPct: 2.5,
      commercialRentalYieldPct: 7.5,
      defaultAnnualAppreciationPct: 8.5,
      defaultHoldYears: 10
    },
    publicShareDefaults: {
      hideSoldUnits: true,
      hideHeldUnits: false,
      hideExactPrice: false,
      hideCostSheet: false,
      hideLegalDocs: false,
      hideContactOwner: false,
      defaultExpiryDays: 0
    },
    portalIntegrations: createDefaultPortalIntegrations()
  });
}

export default RealEstateSettings;
