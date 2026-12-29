export type CanonicalPlanTier = 'basic' | 'pro' | 'ultra' | 'custom';
export type StoredPlanTier = CanonicalPlanTier | 'standard_pro' | 'enterprise';
export type UiPlanTier = 'BASIC' | 'PRO' | 'ULTRA' | 'CUSTOM';
export type LegacyUiPlanTier = 'STARTER' | 'PRO' | 'ENTERPRISE';
export type PipoQuotaTierKey = 'starter_2499' | 'growth_4999' | 'scale_9999' | 'custom_19999';

export type SalonPlanFeatureKey =
  // Pro+ capabilities (2-3 branches or revenue multipliers)
  | 'multiBranch'
  | 'periodReportsPdf'
  | 'packagesAndGiftCards'
  | 'couponsAndAutoTierDiscounts'
  | 'photoVault'
  | 'fefoPurchaseOrdersAndAudits'
  | 'recurringExpensesAndReceipts'
  | 'statutoryPayrollAndSlabs'
  | 'marketingBroadcastsAndAutomations'
  | 'pipoVoiceCommands'
  // Ultra+ capabilities (4-15 branches & chain governance)
  | 'consolidatedAllBranchesAnalytics'
  | 'interBranchStockTransfers'
  | 'crossBranchPackageRoaming'
  | 'branchPipoSubWallets'
  | 'byokAiKeys'
  | 'erpWebhooksAndCapiConnectors'
  | 'whiteLabelAndIpSecurity'
  | 'fullTenantBackupExport';

export interface PlanDefinition {
  id: CanonicalPlanTier;
  uiTier: UiPlanTier;
  legacyUiTier: LegacyUiPlanTier;
  label: string;
  tagline: string;
  priceMonthlyInr: number;
  priceAnnualMonthlyInr: number;
  maxBranches: number;
  maxWhatsAppNumbers: number;
  maxAgentSeats: number;
  maxBranchLoginsPerBranch: number;
  maxRosterStaff: number;
  maxAutomationWorkflows: number;
  pipoTierKey: PipoQuotaTierKey;
  monthlyPipoCredits: number;
  hasMultiBranchRouting: boolean;
  features: Record<SalonPlanFeatureKey, boolean>;
}

export interface EffectiveTenantCapabilities {
  id: CanonicalPlanTier;
  rawPlanTier: string;
  uiTier: UiPlanTier;
  legacyUiTier: LegacyUiPlanTier;
  label: string;
  legacyGrandfathered: boolean;
  maxBranches: number;
  maxWhatsAppNumbers: number;
  maxAgentSeats: number;
  maxBranchLoginsPerBranch: number;
  maxRosterStaff: number;
  maxAutomationWorkflows: number;
  pipoTierKey: PipoQuotaTierKey;
  monthlyPipoCredits: number;
  hasMultiBranchRouting: boolean;
  features: Record<SalonPlanFeatureKey, boolean>;
}

export const REQUIRED_TIER_FOR_FEATURE: Record<SalonPlanFeatureKey, 'pro' | 'ultra'> = {
  multiBranch: 'pro',
  periodReportsPdf: 'pro',
  packagesAndGiftCards: 'pro',
  couponsAndAutoTierDiscounts: 'pro',
  photoVault: 'pro',
  fefoPurchaseOrdersAndAudits: 'pro',
  recurringExpensesAndReceipts: 'pro',
  statutoryPayrollAndSlabs: 'pro',
  marketingBroadcastsAndAutomations: 'pro',
  pipoVoiceCommands: 'pro',
  consolidatedAllBranchesAnalytics: 'ultra',
  interBranchStockTransfers: 'ultra',
  crossBranchPackageRoaming: 'ultra',
  branchPipoSubWallets: 'ultra',
  byokAiKeys: 'ultra',
  erpWebhooksAndCapiConnectors: 'ultra',
  whiteLabelAndIpSecurity: 'ultra',
  fullTenantBackupExport: 'ultra',
};

const ALL_PRO_FEATURES: Record<SalonPlanFeatureKey, boolean> = {
  multiBranch: true,
  periodReportsPdf: true,
  packagesAndGiftCards: true,
  couponsAndAutoTierDiscounts: true,
  photoVault: true,
  fefoPurchaseOrdersAndAudits: true,
  recurringExpensesAndReceipts: true,
  statutoryPayrollAndSlabs: true,
  marketingBroadcastsAndAutomations: true,
  pipoVoiceCommands: true,
  consolidatedAllBranchesAnalytics: false,
  interBranchStockTransfers: false,
  crossBranchPackageRoaming: false,
  branchPipoSubWallets: false,
  byokAiKeys: false,
  erpWebhooksAndCapiConnectors: false,
  whiteLabelAndIpSecurity: false,
  fullTenantBackupExport: false,
};

const ALL_FEATURES_UNLOCKED: Record<SalonPlanFeatureKey, boolean> = {
  multiBranch: true,
  periodReportsPdf: true,
  packagesAndGiftCards: true,
  couponsAndAutoTierDiscounts: true,
  photoVault: true,
  fefoPurchaseOrdersAndAudits: true,
  recurringExpensesAndReceipts: true,
  statutoryPayrollAndSlabs: true,
  marketingBroadcastsAndAutomations: true,
  pipoVoiceCommands: true,
  consolidatedAllBranchesAnalytics: true,
  interBranchStockTransfers: true,
  crossBranchPackageRoaming: true,
  branchPipoSubWallets: true,
  byokAiKeys: true,
  erpWebhooksAndCapiConnectors: true,
  whiteLabelAndIpSecurity: true,
  fullTenantBackupExport: true,
};

const BASIC_FEATURES: Record<SalonPlanFeatureKey, boolean> = {
  multiBranch: false,
  periodReportsPdf: false,
  packagesAndGiftCards: false,
  couponsAndAutoTierDiscounts: false,
  photoVault: false,
  fefoPurchaseOrdersAndAudits: false,
  recurringExpensesAndReceipts: false,
  statutoryPayrollAndSlabs: false,
  marketingBroadcastsAndAutomations: true,
  pipoVoiceCommands: false,
  consolidatedAllBranchesAnalytics: false,
  interBranchStockTransfers: false,
  crossBranchPackageRoaming: false,
  branchPipoSubWallets: false,
  byokAiKeys: false,
  erpWebhooksAndCapiConnectors: false,
  whiteLabelAndIpSecurity: false,
  fullTenantBackupExport: false,
};

export const PLAN_CATALOG: Record<CanonicalPlanTier, PlanDefinition> = {
  basic: {
    id: 'basic',
    uiTier: 'BASIC',
    legacyUiTier: 'STARTER',
    label: 'Basic (Solo Salon)',
    tagline: 'Single-location salons & boutique studios.',
    priceMonthlyInr: 2499,
    priceAnnualMonthlyInr: 1999,
    maxBranches: 1,
    maxWhatsAppNumbers: 1,
    maxAgentSeats: 5,
    maxBranchLoginsPerBranch: 2,
    maxRosterStaff: 12,
    maxAutomationWorkflows: 4,
    pipoTierKey: 'starter_2499',
    monthlyPipoCredits: 1000,
    hasMultiBranchRouting: false,
    features: { ...BASIC_FEATURES },
  },
  pro: {
    id: 'pro',
    uiTier: 'PRO',
    legacyUiTier: 'PRO',
    label: 'Pro (Up to 3 Branches)',
    tagline: 'Growing 2–3 branch chains & high-ticket flagships.',
    priceMonthlyInr: 4999,
    priceAnnualMonthlyInr: 3999,
    maxBranches: 3,
    maxWhatsAppNumbers: 3,
    maxAgentSeats: 15,
    maxBranchLoginsPerBranch: 2,
    maxRosterStaff: 45,
    maxAutomationWorkflows: 15,
    pipoTierKey: 'growth_4999',
    monthlyPipoCredits: 2500,
    hasMultiBranchRouting: true,
    features: { ...ALL_PRO_FEATURES },
  },
  ultra: {
    id: 'ultra',
    uiTier: 'ULTRA',
    legacyUiTier: 'ENTERPRISE',
    label: 'Ultra (4–15 Branches)',
    tagline: 'Multi-branch salon chains, franchises & central HQ control.',
    priceMonthlyInr: 9999,
    priceAnnualMonthlyInr: 7999,
    maxBranches: 15,
    maxWhatsAppNumbers: 15,
    maxAgentSeats: 50,
    maxBranchLoginsPerBranch: 3,
    maxRosterStaff: 9999,
    maxAutomationWorkflows: 9999,
    pipoTierKey: 'scale_9999',
    monthlyPipoCredits: 6000,
    hasMultiBranchRouting: true,
    features: { ...ALL_FEATURES_UNLOCKED },
  },
  custom: {
    id: 'custom',
    uiTier: 'CUSTOM',
    legacyUiTier: 'ENTERPRISE',
    label: 'Custom Scale (16+ Branches)',
    tagline: 'National salon & academy groups with custom ERP connectors.',
    priceMonthlyInr: 19999,
    priceAnnualMonthlyInr: 15999,
    maxBranches: 100,
    maxWhatsAppNumbers: 50,
    maxAgentSeats: 500,
    maxBranchLoginsPerBranch: 3,
    maxRosterStaff: 9999,
    maxAutomationWorkflows: 9999,
    pipoTierKey: 'custom_19999',
    monthlyPipoCredits: 20000,
    hasMultiBranchRouting: true,
    features: { ...ALL_FEATURES_UNLOCKED },
  },
};

export function normalizeCanonicalPlanTier(raw?: string | null): CanonicalPlanTier {
  const v = String(raw || '')
    .trim()
    .toLowerCase();
  if (v === 'basic' || v === 'starter' || v === 'starter_2499') return 'basic';
  if (v === 'pro' || v === 'standard_pro' || v === 'growth_4999') return 'pro';
  if (v === 'ultra' || v === 'enterprise' || v === 'scale_9999') return 'ultra';
  if (v === 'custom' || v === 'custom_19999') return 'custom';
  return 'pro';
}

export function buildEntitlementsForPlanTier(tierRaw: string) {
  const canonical = normalizeCanonicalPlanTier(tierRaw);
  const spec = PLAN_CATALOG[canonical];
  return {
    canonicalTier: canonical,
    entitlements: {
      maxBranches: spec.maxBranches,
      maxWhatsAppNumbers: spec.maxWhatsAppNumbers,
      maxAgentSeats: spec.maxAgentSeats,
      maxRosterStaff: spec.maxRosterStaff,
      maxAutomationWorkflows: spec.maxAutomationWorkflows,
      hasMultiBranchRouting: spec.hasMultiBranchRouting,
      hasCustomDomainAdapter: true,
      hasVoiceTranscription: true,
      featureOverrides: {},
    },
    pipoTierKey: spec.pipoTierKey,
    monthlyPipoCredits: spec.monthlyPipoCredits,
  };
}

export function resolveEffectiveTenantCapabilities(tenantDoc?: any | null): EffectiveTenantCapabilities {
  if (!tenantDoc) {
    const u = PLAN_CATALOG.ultra;
    return {
      id: u.id,
      rawPlanTier: 'ultra',
      uiTier: u.uiTier,
      legacyUiTier: u.legacyUiTier,
      label: u.label,
      legacyGrandfathered: false,
      maxBranches: u.maxBranches,
      maxWhatsAppNumbers: u.maxWhatsAppNumbers,
      maxAgentSeats: u.maxAgentSeats,
      maxBranchLoginsPerBranch: u.maxBranchLoginsPerBranch,
      maxRosterStaff: u.maxRosterStaff,
      maxAutomationWorkflows: u.maxAutomationWorkflows,
      pipoTierKey: u.pipoTierKey,
      monthlyPipoCredits: u.monthlyPipoCredits,
      hasMultiBranchRouting: u.hasMultiBranchRouting,
      features: { ...u.features },
    };
  }

  const rawTier = String(tenantDoc.planTier || 'basic')
    .trim()
    .toLowerCase();
  const ent = tenantDoc.entitlements || {};
  const overridesRaw =
    ent.featureOverrides && typeof ent.featureOverrides === 'object' ? ent.featureOverrides : {};

  // Legacy 'standard_pro' records map to Pro capabilities (never Ultra)
  const canonical = normalizeCanonicalPlanTier(rawTier);
  const base = PLAN_CATALOG[canonical];
  const features: Record<SalonPlanFeatureKey, boolean> = { ...base.features };
  for (const [k, v] of Object.entries(overridesRaw)) {
    if (k in features && typeof v === 'boolean') {
      features[k as SalonPlanFeatureKey] = v;
    }
  }

  const explicitMaxBranches = Number(ent.maxBranches);
  const hasExplicitEntitlements = Number.isFinite(explicitMaxBranches) && explicitMaxBranches > 0;
  const maxBranches = hasExplicitEntitlements ? explicitMaxBranches : base.maxBranches;

  const explicitMaxWa = Number(ent.maxWhatsAppNumbers);
  const maxWhatsAppNumbers =
    Number.isFinite(explicitMaxWa) && explicitMaxWa > 0
      ? hasExplicitEntitlements || explicitMaxWa > 1
        ? explicitMaxWa
        : base.maxWhatsAppNumbers
      : base.maxWhatsAppNumbers;

  const explicitSeats = Number(ent.maxAgentSeats);
  const maxAgentSeats =
    Number.isFinite(explicitSeats) && explicitSeats > 0
      ? hasExplicitEntitlements || explicitSeats > 5
        ? explicitSeats
        : base.maxAgentSeats
      : base.maxAgentSeats;

  const explicitRoster = Number(ent.maxRosterStaff);
  const maxRosterStaff =
    Number.isFinite(explicitRoster) && explicitRoster > 0
      ? explicitRoster
      : base.maxRosterStaff;

  const explicitMaxWorkflows = Number(ent.maxAutomationWorkflows);
  const maxAutomationWorkflows =
    Number.isFinite(explicitMaxWorkflows) && explicitMaxWorkflows > 0
      ? hasExplicitEntitlements || explicitMaxWorkflows > 4
        ? explicitMaxWorkflows
        : base.maxAutomationWorkflows
      : base.maxAutomationWorkflows;

  return {
    id: canonical,
    rawPlanTier: rawTier,
    uiTier: base.uiTier,
    legacyUiTier: base.legacyUiTier,
    label: base.label,
    legacyGrandfathered: rawTier === 'standard_pro',
    maxBranches,
    maxWhatsAppNumbers,
    maxAgentSeats,
    maxBranchLoginsPerBranch: base.maxBranchLoginsPerBranch,
    maxRosterStaff,
    maxAutomationWorkflows,
    pipoTierKey: base.pipoTierKey,
    monthlyPipoCredits: base.monthlyPipoCredits,
    hasMultiBranchRouting:
      features.multiBranch && (maxBranches > 1 || Boolean(ent.hasMultiBranchRouting) || base.hasMultiBranchRouting),
    features,
  };
}

export type BillingUnit = 'month' | 'event' | 'seat' | 'custom';
export type VerticalLaunchStatus = 'live' | 'coming_soon';

export interface VerticalPlanCard {
  id: string;
  label: string;
  tagline: string;
  priceInr: number | null;
  annualMonthlyInr?: number | null;
  billingUnit: BillingUnit;
  popular?: boolean;
  ctaLabel: string;
  highlights: string[];
  limits: {
    branches?: number | string;
    whatsappNumbers?: number | string;
    seats?: number | string;
    pipoCredits?: number | string;
  };
}

export interface VerticalCatalogDefinition {
  vertical: string;
  displayName: string;
  shortName: string;
  launchStatus: VerticalLaunchStatus;
  defaultBillingUnit: BillingUnit;
  headline: string;
  plans: VerticalPlanCard[];
}

export const VERTICAL_PRICING_CATALOG: Record<string, VerticalCatalogDefinition> = {
  salon: {
    vertical: 'salon',
    displayName: 'Salon & Luxury Spa OS',
    shortName: 'Salon & Spa',
    launchStatus: 'live',
    defaultBillingUnit: 'month',
    headline: 'Self-serve launch with 0% Meta message markup.',
    plans: [
      {
        id: 'basic',
        label: 'Basic',
        tagline: 'Single-location salons & boutique studios.',
        priceInr: PLAN_CATALOG.basic.priceMonthlyInr,
        annualMonthlyInr: PLAN_CATALOG.basic.priceAnnualMonthlyInr,
        billingUnit: 'month',
        ctaLabel: 'Start Basic Plan',
        highlights: [
          '1 Salon Branch & 1 Official WhatsApp Number',
          'Up to 5 Dashboard Seats & 12 Stylists/Staff',
          'WhatsApp Broadcasts & Up to 4 Automation Workflows',
          '1,000 Monthly Pipo AI Credits & 0% Meta Markup',
        ],
        limits: {
          branches: 1,
          whatsappNumbers: 1,
          seats: 5,
          pipoCredits: 1000,
        },
      },
      {
        id: 'pro',
        label: 'Pro',
        tagline: 'Growing 2–3 branch chains & high-ticket flagships.',
        priceInr: PLAN_CATALOG.pro.priceMonthlyInr,
        annualMonthlyInr: PLAN_CATALOG.pro.priceAnnualMonthlyInr,
        billingUnit: 'month',
        popular: true,
        ctaLabel: 'Start Pro Plan',
        highlights: [
          'Up to 3 Salon Branches & 3 WhatsApp Numbers',
          '15 Dashboard Seats & 45 Stylists/Staff',
          'Packages, Gift Cards & Up to 15 Automation Workflows',
          '2,500 Monthly Pipo AI Credits & Period PDF Reports',
        ],
        limits: {
          branches: 3,
          whatsappNumbers: 3,
          seats: 15,
          pipoCredits: 2500,
        },
      },
      {
        id: 'ultra',
        label: 'Ultra',
        tagline: 'Multi-branch salon chains, franchises & central HQ control.',
        priceInr: PLAN_CATALOG.ultra.priceMonthlyInr,
        annualMonthlyInr: PLAN_CATALOG.ultra.priceAnnualMonthlyInr,
        billingUnit: 'month',
        ctaLabel: 'Start Ultra Plan',
        highlights: [
          '4–15 Branches & up to 15 WhatsApp Numbers',
          '50 Dashboard Seats & Unlimited Stylists/Staff',
          'Cross-Branch Package Roaming & Stock Transfers',
          '6,000 Monthly Pipo AI Credits & ERP/CAPI Connectors',
        ],
        limits: {
          branches: '4–15',
          whatsappNumbers: 15,
          seats: 50,
          pipoCredits: 6000,
        },
      },
      {
        id: 'custom',
        label: 'Custom',
        tagline: 'National salon & academy groups with custom ERP connectors.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'custom',
        ctaLabel: 'Talk to Sales',
        highlights: [
          '16+ Branches & Dedicated Multi-Region Architecture',
          'Custom ERP, Tally, & Franchise Royalty Sync',
          'Dedicated Implementation & SLA Guarantee',
          'Custom WhatsApp Limits & Pipo Enterprise Quotas',
        ],
        limits: {
          branches: '16+',
          whatsappNumbers: 'Custom',
          seats: 'Custom',
          pipoCredits: 'Custom',
        },
      },
    ],
  },
  wedding: {
    vertical: 'wedding',
    displayName: 'Wedding & Events OS',
    shortName: 'Wedding & Events',
    launchStatus: 'coming_soon',
    defaultBillingUnit: 'event',
    headline: 'Custom per-event and planner agency deployments. Talk to sales for early access.',
    plans: [
      {
        id: 'single_event',
        label: 'Single Celebration',
        tagline: 'Dedicated luxury royal haveli invite, zero-OTP RSVP & check-in suite for one wedding.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'event',
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Custom Digital Invite, Ceremony Matrix & Travel Logistics',
          'Official Host WhatsApp Line (Coexistence or Cloud API)',
          'Live Memories Feed, Guest Dock & QR Gate Check-In',
          'Scoped directly per wedding celebration with our team',
        ],
        limits: {
          branches: '1 Wedding',
          whatsappNumbers: 'Dedicated Event Line',
          seats: 'Planner + Family Co-Hosts',
          pipoCredits: 'Included',
        },
      },
      {
        id: 'agency_pack',
        label: 'Planner Agency Pass',
        tagline: 'Multi-wedding hospitality desk for established wedding planning agencies.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'event',
        popular: true,
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Multiple Simultaneous Celebrations & Hospitality Teams',
          'Reusable Vendor, Ceremony & Etiquette Templates',
          'Central Broadcasts, Guest Concierge & Live Telemetry',
          'Tailored agency commercial model via Sales',
        ],
        limits: {
          branches: 'Multi-Event',
          whatsappNumbers: 'Multi-Line',
          seats: 'Full Agency Team',
          pipoCredits: 'Included',
        },
      },
    ],
  },
  dental: {
    vertical: 'dental',
    displayName: 'Dental & Clinic OS',
    shortName: 'Dental & Clinics',
    launchStatus: 'coming_soon',
    defaultBillingUnit: 'month',
    headline: 'Private rollout for dental and specialty clinics. Talk to sales to onboard.',
    plans: [
      {
        id: 'clinic_suite',
        label: 'Clinic Suite',
        tagline: 'Multi-chair dental charting, doctor schedules, hygiene recalls & billing.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'month',
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Multi-Doctor & Multi-Chair Appointment Matrix',
          'Automated 6-Month Recalls & Post-Op Care Flows',
          'GST Invoicing, Consent Forms & Pipo Voice AI',
          'White-glove clinic onboarding with our team',
        ],
        limits: {
          branches: '1–10 Clinics',
          whatsappNumbers: 'Custom',
          seats: 'Doctors & Front Desk',
          pipoCredits: 'Included',
        },
      },
    ],
  },
  broker_os: {
    vertical: 'broker_os',
    displayName: 'Real Estate Broker OS',
    shortName: 'Real Estate Brokers',
    launchStatus: 'coming_soon',
    defaultBillingUnit: 'month',
    headline: 'Private rollout for channel partners and brokerages. Talk to sales to onboard.',
    plans: [
      {
        id: 'brokerage_suite',
        label: 'Brokerage Suite',
        tagline: 'Lead capture, mandate catalogs, site-visit scheduling & CoEx agent lines.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'month',
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Multi-Agent WhatsApp Inbox with Lead Ownership',
          'Meta Lead Ads Ingestion & Site Visit Automation',
          'Mandate Inventory Sharing & Commission Tracking',
          'Scoped brokerage deployment with our team',
        ],
        limits: {
          branches: 'Offices & Desks',
          whatsappNumbers: 'Agent CoEx Lines',
          seats: 'Custom Team Size',
          pipoCredits: 'Included',
        },
      },
    ],
  },
  developer_os: {
    vertical: 'developer_os',
    displayName: 'Real Estate Developer OS',
    shortName: 'Real Estate Developers',
    launchStatus: 'coming_soon',
    defaultBillingUnit: 'month',
    headline: 'Private rollout for builders and township developers. Talk to sales to onboard.',
    plans: [
      {
        id: 'developer_suite',
        label: 'Developer Suite',
        tagline: 'Tower/unit inventory, CP portals, site-visit bookings & RERA milestones.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'month',
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Project Tower & Unit Inventory Ledger',
          'Channel Partner Attribution & Site Visit Routing',
          'Demand Letters, Milestone Pings & Official WhatsApp',
          'Dedicated enterprise rollout with our engineering team',
        ],
        limits: {
          branches: 'Multi-Project',
          whatsappNumbers: 'Custom',
          seats: 'Sales & CRM Desk',
          pipoCredits: 'Included',
        },
      },
    ],
  },
};

export function getLiveVerticalsSet(): Set<string> {
  const raw = (process.env.THARO_LIVE_VERTICALS || 'salon').trim();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

function withResolvedLaunchStatus(
  cat: VerticalCatalogDefinition,
  liveSet: Set<string>
): VerticalCatalogDefinition {
  return {
    ...cat,
    launchStatus: liveSet.has(cat.vertical) ? 'live' : 'coming_soon',
  };
}

export function getAllVerticalCatalogs(): VerticalCatalogDefinition[] {
  const liveSet = getLiveVerticalsSet();
  return Object.values(VERTICAL_PRICING_CATALOG).map((cat) =>
    withResolvedLaunchStatus(cat, liveSet)
  );
}

export const ALL_VERTICAL_CATALOGS: VerticalCatalogDefinition[] = Object.values(VERTICAL_PRICING_CATALOG);

export function getVerticalCatalog(rawVertical?: string | null): VerticalCatalogDefinition {
  const key = String(rawVertical || 'salon').trim().toLowerCase();
  let matched = VERTICAL_PRICING_CATALOG.salon;
  if (key === 'clinic' || key === 'dental') {
    matched = VERTICAL_PRICING_CATALOG.dental;
  } else if (key === 'real_estate' || key === 'broker_os' || key === 'real-estate-brokers') {
    matched = VERTICAL_PRICING_CATALOG.broker_os;
  } else if (key === 'developer_os' || key === 'real-estate-developers') {
    matched = VERTICAL_PRICING_CATALOG.developer_os;
  } else if (key === 'wedding' || key === 'events' || key === 'weds' || key === 'wedding_os') {
    matched = VERTICAL_PRICING_CATALOG.wedding;
  } else if (VERTICAL_PRICING_CATALOG[key]) {
    matched = VERTICAL_PRICING_CATALOG[key];
  }
  return withResolvedLaunchStatus(matched, getLiveVerticalsSet());
}

export interface PlanQuizInput {
  vertical?: string;
  branchCount?: string | number;
  teamSize?: string | number;
  whatsappNumbers?: string | number;
  priority?: string;
  automationLevel?: string;
  integrations?: string;
}

export interface PlanQuizRecommendation {
  vertical: string;
  launchStatus: VerticalLaunchStatus;
  recommendedPlanId: string;
  needsSalesConsultation: boolean;
  confidence: 'high' | 'custom_required';
  reason: string;
  matchedSignals: string[];
  catalogCard: VerticalPlanCard;
  verticalCatalog: VerticalCatalogDefinition;
}

function parseUpperBoundCount(raw?: string | number): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 1;
  if (
    s.includes('16+') ||
    s.includes('15+') ||
    s.includes('45+') ||
    s.includes('20+') ||
    s.includes('enterprise') ||
    s.includes('multi-event') ||
    s.includes('multi_clinic')
  ) {
    return 20;
  }
  if (s.includes('4-15') || s.includes('4_15') || s.includes('16-45') || s.includes('5+')) return 8;
  if (s.includes('6-15') || s.includes('6-20') || s.includes('4-10') || s.includes('2-10')) return 6;
  if (s.includes('2-3') || s.includes('2-4')) return 3;
  const num = Number(s.replace(/[^0-9]/g, ''));
  return Number.isFinite(num) && num > 0 ? num : 1;
}

export function recommendPlanFromQuiz(input: PlanQuizInput): PlanQuizRecommendation {
  const rawVert = String(input.vertical || 'salon').trim().toLowerCase();
  const isUnknownOtherVertical = rawVert === 'other' || rawVert === 'general';
  const verticalCatalog = getVerticalCatalog(isUnknownOtherVertical ? 'salon' : rawVert);

  const branches = parseUpperBoundCount(input.branchCount);
  const team = parseUpperBoundCount(input.teamSize);
  const waNumbers = parseUpperBoundCount(input.whatsappNumbers);
  const priority = String(input.priority || '').trim().toLowerCase();
  const automation = String(input.automationLevel || '').trim().toLowerCase();
  const integrations = String(input.integrations || '').trim().toLowerCase();

  const unsureOrCustom =
    priority.includes('unsure') ||
    priority.includes('custom') ||
    automation.includes('unsure') ||
    automation.includes('custom') ||
    integrations.includes('bespoke') ||
    integrations.includes('unsure') ||
    String(input.branchCount || '').toLowerCase().includes('unsure') ||
    String(input.whatsappNumbers || '').toLowerCase().includes('unsure');

  let recommendedPlanId = verticalCatalog.plans[0]?.id || 'basic';
  let reason = 'Tailored to your operational setup.';
  let needsSalesConsultation = false;
  const matchedSignals: string[] = [];

  if (isUnknownOtherVertical) {
    recommendedPlanId = 'custom';
    needsSalesConsultation = true;
    reason =
      'Your business workflow spans outside our standard presets. Share your answers with our engineering team so we can scope the right automation architecture.';
    matchedSignals.push('Custom industry workflow');
  } else if (verticalCatalog.vertical === 'salon') {
    if (branches >= 16 || waNumbers >= 16 || integrations.includes('bespoke') || integrations.includes('custom_arch')) {
      recommendedPlanId = 'custom';
      needsSalesConsultation = true;
      reason =
        'Your scale or bespoke ERP requirements exceed self-serve tiers. Our engineering team will configure a dedicated multi-region rollout.';
      if (branches >= 16) matchedSignals.push('16+ branch footprint');
      if (waNumbers >= 16) matchedSignals.push('15+ WhatsApp lines');
      if (integrations.includes('bespoke') || integrations.includes('custom_arch')) {
        matchedSignals.push('Bespoke ERP / architecture');
      }
    } else if (
      branches >= 4 ||
      waNumbers >= 4 ||
      team >= 16 ||
      priority.includes('multi') ||
      priority.includes('stock') ||
      priority.includes('erp') ||
      automation.includes('heavy') ||
      integrations.includes('erp') ||
      integrations.includes('transfer')
    ) {
      recommendedPlanId = 'ultra';
      reason =
        'Ultra covers 4 to 15 branches, up to 15 WhatsApp numbers, cross-branch package roaming, inter-branch stock transfers, and 6,000 monthly Pipo AI credits.';
      if (branches >= 4) matchedSignals.push('Multi-branch chain (4 to 15 locations)');
      if (waNumbers >= 4) matchedSignals.push('4+ official WhatsApp lines');
      if (team >= 16) matchedSignals.push('Larger staff roster and dashboard team');
      if (integrations.includes('erp') || integrations.includes('transfer') || automation.includes('heavy')) {
        matchedSignals.push('Chain analytics, transfers, and ERP connectors');
      }
    } else if (
      branches >= 2 ||
      waNumbers >= 2 ||
      team >= 6 ||
      priority.includes('pos') ||
      priority.includes('package') ||
      priority.includes('broadcast') ||
      priority.includes('pipo') ||
      automation.includes('regular') ||
      integrations.includes('reports')
    ) {
      recommendedPlanId = 'pro';
      reason =
        'Pro fits growing salons with up to 3 branches, 3 WhatsApp numbers, POS packages and gift cards, Pipo voice automation, and 2,500 monthly AI credits.';
      if (branches >= 2) matchedSignals.push('Up to 3 branches');
      if (waNumbers >= 2) matchedSignals.push('2 to 3 WhatsApp numbers');
      if (team >= 6) matchedSignals.push('6 to 15 team seats');
      if (priority.includes('pos') || priority.includes('package') || priority.includes('pipo') || automation.includes('regular')) {
        matchedSignals.push('Packages, broadcasts, and Pipo voice AI');
      }
    } else if (unsureOrCustom) {
      recommendedPlanId = 'custom';
      needsSalesConsultation = true;
      reason =
        'Since some requirements are still open, our team can quickly review your workflow and recommend the exact setup without overpaying.';
      matchedSignals.push('Open requirements needing guided scoping');
    } else {
      recommendedPlanId = 'basic';
      reason =
        'Basic gives a single-studio salon complete chair scheduling, POS billing, WhatsApp reminders, 1 official WhatsApp line, and 1,000 monthly Pipo AI credits.';
      matchedSignals.push('Single studio location');
      matchedSignals.push('1 WhatsApp number & lean team');
      matchedSignals.push('Core bookings, reminders, and billing');
    }
  } else if (verticalCatalog.vertical === 'wedding') {
    if (branches >= 2 || team >= 6 || waNumbers >= 2 || priority.includes('agency') || priority.includes('multi')) {
      recommendedPlanId = 'agency_pack';
      reason =
        'Based on your team and multi-event volume, Planner Agency Pass fits best with reusable ceremony flows, multi-line hospitality desks, and live guest telemetry.';
      matchedSignals.push('Multi-celebration agency volume');
      matchedSignals.push('Team hospitality desk & reusable templates');
    } else {
      recommendedPlanId = 'single_event';
      reason =
        'Single Celebration fits your upcoming wedding with custom digital invites, zero-OTP WhatsApp RSVPs, live memories, and QR gate check-in.';
      matchedSignals.push('Dedicated single celebration suite');
      matchedSignals.push('1-tap WhatsApp RSVPs & QR check-in');
    }
    needsSalesConsultation = verticalCatalog.launchStatus !== 'live' || unsureOrCustom;
  } else {
    recommendedPlanId = verticalCatalog.plans[0]?.id || 'custom';
    needsSalesConsultation = verticalCatalog.launchStatus !== 'live' || unsureOrCustom;
    reason =
      verticalCatalog.vertical === 'dental'
        ? `Based on your clinic scale and workflow goals, ${verticalCatalog.plans[0]?.label || 'Clinic Suite'} covers multi-doctor scheduling, 6-month recalls, consent forms, and GST billing.`
        : verticalCatalog.vertical === 'broker_os'
        ? `Based on your team size and WhatsApp needs, ${verticalCatalog.plans[0]?.label || 'Brokerage Suite'} matches your multi-agent inbox, mandate catalog sharing, and site-visit automation.`
        : `Based on your project footprint, ${verticalCatalog.plans[0]?.label || 'Developer Suite'} matches your tower inventory ledger, channel partner routing, and milestone pings.`;
    if (waNumbers >= 2) matchedSignals.push(`${waNumbers}+ WhatsApp numbers`);
    if (team >= 6) matchedSignals.push('Multi-seat team collaboration');
    if (matchedSignals.length === 0) matchedSignals.push(`${verticalCatalog.displayName} tailored setup`);
  }

  const catalogCard =
    verticalCatalog.plans.find((p) => p.id === recommendedPlanId) || verticalCatalog.plans[0];

  return {
    vertical: verticalCatalog.vertical,
    launchStatus: verticalCatalog.launchStatus,
    recommendedPlanId: catalogCard.id,
    needsSalesConsultation,
    confidence: needsSalesConsultation && recommendedPlanId === 'custom' ? 'custom_required' : 'high',
    reason,
    matchedSignals,
    catalogCard,
    verticalCatalog,
  };
}
