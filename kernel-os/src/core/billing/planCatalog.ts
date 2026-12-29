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
    headline: 'Transparent clinic plans starting at ₹2,499/mo. Private rollout onboarding.',
    plans: [
      {
        id: 'basic',
        label: 'Basic',
        tagline: 'Single clinic with 1 to 3 chairs & lean front desk.',
        priceInr: 2499,
        annualMonthlyInr: 1999,
        billingUnit: 'month',
        ctaLabel: 'Request Basic Access',
        highlights: [
          '1 Clinic Location & 1 Official WhatsApp Number',
          'Up to 5 Dashboard Logins & Core Doctor Schedule',
          'Appointment Confirmations, Reminders & GST Billing',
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
        tagline: 'Multi-doctor specialty clinics (4 to 10 chairs).',
        priceInr: 4999,
        annualMonthlyInr: 3999,
        billingUnit: 'month',
        popular: true,
        ctaLabel: 'Request Pro Access',
        highlights: [
          'Up to 3 Clinic Locations & 3 WhatsApp Numbers',
          '15 Dashboard Logins & Multi-Doctor Matrix',
          'Treatment Plans, Consent Forms, 6-Month Recalls & PDF Reports',
          '2,500 Monthly Pipo AI Credits & Voice Notes',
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
        tagline: 'Multi-branch clinic groups with central HQ oversight.',
        priceInr: 9999,
        annualMonthlyInr: 7999,
        billingUnit: 'month',
        ctaLabel: 'Request Ultra Access',
        highlights: [
          'Up to 10 Clinic Locations & 15 WhatsApp Numbers',
          '50 Dashboard Logins & Cross-Branch Analytics',
          'Role-Based Governance & Accounting / Lab Webhooks',
          '6,000 Monthly Pipo AI Credits & Priority Support',
        ],
        limits: {
          branches: '4-10',
          whatsappNumbers: 15,
          seats: 50,
          pipoCredits: 6000,
        },
      },
      {
        id: 'custom',
        label: 'Custom',
        tagline: 'Hospital chains & custom EHR / diagnostic lab integrations.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'custom',
        ctaLabel: 'Talk to Sales',
        highlights: [
          '10+ Clinics or Multi-Specialty Hospital Architecture',
          'Custom EHR, LIS & Diagnostic Lab Integrations',
          'Dedicated Implementation & SLA Guarantee',
          'Custom WhatsApp Quotas & Pipo Enterprise Allowance',
        ],
        limits: {
          branches: '10+',
          whatsappNumbers: 'Custom',
          seats: 'Custom',
          pipoCredits: 'Custom',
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
    headline: 'Tailored for channel partners and mandate teams. Talk to sales to scope.',
    plans: [
      {
        id: 'brokerage_suite',
        label: 'CP Starter',
        tagline: 'Small 2 to 3 person channel partner desk (baseline ~₹4,999/mo band).',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'month',
        ctaLabel: 'Talk to Sales',
        highlights: [
          '1 Office & 1 to 3 Official WhatsApp Numbers',
          'Lead Capture, Meta Lead Ads & Site Visit Reminders',
          'Branded Mandate Sharing on WhatsApp',
          'Scoped directly with our sales team before launch',
        ],
        limits: {
          branches: '1 Office',
          whatsappNumbers: '1-3 Lines',
          seats: 'Up to 5',
          pipoCredits: 'Included',
        },
      },
      {
        id: 'brokerage_scale',
        label: 'Mandate & Growth Desk',
        tagline: 'Multi-pod brokerages & mandate firms (~₹9,999/mo band).',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'month',
        popular: true,
        ctaLabel: 'Talk to Sales',
        highlights: [
          '2 to 3 Sales Pods & 4 to 8 Agent CoEx WhatsApp Lines',
          'Lead Ownership, Privacy Masking & Broadcast Campaigns',
          'Agent Performance Reports & CRM Webhooks',
          'Tailored onboarding with our engineering team',
        ],
        limits: {
          branches: '2-3 Pods',
          whatsappNumbers: '4-8 Lines',
          seats: '6-15',
          pipoCredits: 'Included',
        },
      },
      {
        id: 'custom',
        label: 'Custom Brokerage',
        tagline: '9+ WhatsApp numbers, multi-city networks & bespoke CRM/commission splits.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'custom',
        ctaLabel: 'Talk to Sales',
        highlights: [
          '9+ Dedicated Agent & Mandate WhatsApp Numbers',
          'Custom Co-Broking Splits & Commission Ledgers',
          'Salesforce, Zoho, or Portal Bidirectional Sync',
          'Dedicated enterprise rollout & SLA',
        ],
        limits: {
          branches: 'Multi-City',
          whatsappNumbers: '9+ Lines',
          seats: 'Custom',
          pipoCredits: 'Custom',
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
    headline: 'Custom rollouts for builders and township developers. Talk to sales.',
    plans: [
      {
        id: 'developer_suite',
        label: 'Developer Suite',
        tagline: 'Single active project desk (~₹9,999/mo starting band).',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'month',
        popular: true,
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Project Tower & Unit Inventory Ledger',
          'Channel Partner Attribution & Site Visit Routing',
          'Demand Letters, Milestone Pings & Official WhatsApp',
          'Scoped directly with our engineering team',
        ],
        limits: {
          branches: '1 Project',
          whatsappNumbers: '1-3 Lines',
          seats: 'Sales & CRM Desk',
          pipoCredits: 'Included',
        },
      },
      {
        id: 'custom',
        label: 'Custom Enterprise',
        tagline: 'Multi-project builder groups, 4+ WhatsApp lines & ERP/RERA integrations.',
        priceInr: null,
        annualMonthlyInr: null,
        billingUnit: 'custom',
        ctaLabel: 'Talk to Sales',
        highlights: [
          'Multi-Project Portfolio & Township Inventory',
          'SAP, Salesforce, Tally & RERA Post-Sales Sync',
          'Dedicated Implementation & Custom SLAs',
          'Unlimited Custom WhatsApp & AI Quotas',
        ],
        limits: {
          branches: 'Multi-Project',
          whatsappNumbers: 'Custom',
          seats: 'Custom',
          pipoCredits: 'Custom',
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
  if (!s || s === 'unsure') return 1;
  if (
    s.includes('enterprise') ||
    s.includes('multi-event') ||
    s.includes('multi_clinic')
  ) {
    return 50;
  }

  // Match explicit numeric ranges like "1-5", "2-3", "6-15", "4-15", "16-45" (never strip '-' and concat digits!)
  const rangeMatch = s.match(/(\d+)\s*(?:-|to|\u2013|\u2014|_)\s*(\d+)/);
  if (rangeMatch) {
    const high = Number(rangeMatch[2]);
    if (Number.isFinite(high) && high > 0) return high;
  }

  // Match open-ended "+" ranges like "10+", "15+", "16+", "45+"
  const plusMatch = s.match(/(\d+)\s*\+/);
  if (plusMatch) {
    const base = Number(plusMatch[1]);
    if (Number.isFinite(base) && base > 0) return base + 1;
  }

  const singleMatch = s.match(/(\d+)/);
  if (singleMatch) {
    const num = Number(singleMatch[1]);
    if (Number.isFinite(num) && num > 0) return num;
  }

  return 1;
}

export function recommendPlanFromQuiz(input: PlanQuizInput): PlanQuizRecommendation {
  const rawVert = String(input.vertical || 'salon').trim().toLowerCase();
  const isUnknownOtherVertical = rawVert === 'other' || rawVert === 'general';
  const verticalCatalog = getVerticalCatalog(isUnknownOtherVertical ? 'salon' : rawVert);

  const branchesRaw = String(input.branchCount || '').trim().toLowerCase();
  const teamRaw = String(input.teamSize || '').trim().toLowerCase();
  const waRaw = String(input.whatsappNumbers || '').trim().toLowerCase();
  const branches = parseUpperBoundCount(input.branchCount);
  const team = parseUpperBoundCount(input.teamSize);
  const waNumbers = parseUpperBoundCount(input.whatsappNumbers);
  const priority = String(input.priority || '').trim().toLowerCase();
  const automation = String(input.automationLevel || '').trim().toLowerCase();
  const integrations = String(input.integrations || '').trim().toLowerCase();

  const wantsBespoke =
    integrations.includes('bespoke') ||
    integrations.includes('custom_arch') ||
    priority.includes('custom_build');

  const needsCustomScale =
    branches >= 16 ||
    waNumbers >= 16 ||
    team >= 46 ||
    teamRaw === '45+' ||
    branchesRaw === '16+' ||
    waRaw === '15+' ||
    wantsBespoke;

  let recommendedPlanId = verticalCatalog.plans[0]?.id || 'basic';
  let reason = 'Tailored to your operational setup.';
  let needsSalesConsultation = false;
  const matchedSignals: string[] = [];

  if (isUnknownOtherVertical) {
    recommendedPlanId = 'custom';
    needsSalesConsultation = true;
    reason =
      'Your business workflow spans outside our preset industry packs. Share your answers with our team so we can scope the right setup.';
    matchedSignals.push('Custom industry workflow');
  } else if (verticalCatalog.vertical === 'salon') {
    // Only recommend Custom when scale exceeds self-serve tiers or bespoke ERP is explicitly required
    if (needsCustomScale) {
      recommendedPlanId = 'custom';
      needsSalesConsultation = true;
      reason =
        'Your scale or bespoke ERP requirements exceed self-serve tiers. Our engineering team will configure a dedicated rollout.';
      if (branches >= 16 || branchesRaw === '16+') matchedSignals.push('16+ branch footprint');
      if (waNumbers >= 16 || waRaw === '15+') matchedSignals.push('15+ WhatsApp lines');
      if (team >= 46 || teamRaw === '45+') matchedSignals.push('45+ dashboard logins');
      if (wantsBespoke) matchedSignals.push('Bespoke ERP / custom architecture');
    } else if (
      branches >= 4 ||
      waNumbers >= 4 ||
      team >= 16 ||
      priority === 'multi_stock' ||
      priority.includes('roaming') ||
      priority.includes('inter_branch') ||
      automation === 'heavy' ||
      integrations === 'erp_transfers' ||
      integrations.includes('erp') ||
      integrations.includes('transfer')
    ) {
      recommendedPlanId = 'ultra';
      reason =
        'Ultra matches your needs with 4 to 15 branches, up to 15 WhatsApp numbers, 50 dashboard seats, cross-branch package roaming, inter-branch stock transfers, and 6,000 monthly Pipo AI credits.';
      if (branches >= 4) matchedSignals.push('4 to 15 branches');
      if (waNumbers >= 4) matchedSignals.push('4 to 15 WhatsApp numbers');
      if (team >= 16) matchedSignals.push('16 to 45 dashboard logins');
      if (priority === 'multi_stock' || priority.includes('roaming') || priority.includes('inter_branch')) {
        matchedSignals.push('Cross-branch package roaming & stock transfers');
      }
      if (automation === 'heavy') matchedSignals.push('Unlimited workflows & 6,000+ monthly AI credits');
      if (integrations === 'erp_transfers' || integrations.includes('erp') || integrations.includes('transfer')) {
        matchedSignals.push('Inter-branch transfers & ERP / CAPI connectors');
      }
    } else if (
      branches >= 2 ||
      waNumbers >= 2 ||
      team >= 6 ||
      priority === 'packages_voice' ||
      priority.includes('package') ||
      priority.includes('gift') ||
      priority.includes('voice') ||
      automation === 'regular' ||
      integrations === 'reports'
    ) {
      recommendedPlanId = 'pro';
      reason =
        'Pro fits your requirements because you need extra branches, logins, WhatsApp lines, or Pro-only tools (packages, gift cards, Pipo voice commands, or PDF reports). You get up to 3 branches, 3 WhatsApp numbers, 15 seats, and 2,500 monthly AI credits.';
      if (branches >= 2) matchedSignals.push('2 to 3 branches');
      if (waNumbers >= 2) matchedSignals.push('2 to 3 WhatsApp numbers');
      if (team >= 6) matchedSignals.push('6 to 15 dashboard logins');
      if (priority === 'packages_voice' || priority.includes('package') || priority.includes('gift') || priority.includes('voice')) {
        matchedSignals.push('Membership packages, gift cards & Pipo voice commands');
      }
      if (automation === 'regular') matchedSignals.push('Up to 15 workflows & 2,500 monthly AI credits');
      if (integrations === 'reports') matchedSignals.push('Period PDF reports, photo vault & payroll slabs');
    } else {
      // Honest default: if 1 branch, 1 WA line, 1-5 logins, and no Pro/Ultra-only feature requested, ALWAYS recommend Basic (INR 2,499)
      recommendedPlanId = 'basic';
      reason =
        automation === 'unsure' || branchesRaw === 'unsure'
          ? 'Start on Basic (₹2,499/mo) so you do not overpay. It covers 1 branch, 1 WhatsApp number, 5 dashboard logins, POS billing, reminders, broadcasts, and 1,000 monthly AI credits. You can upgrade anytime as you grow.'
          : 'You qualify for Basic (₹2,499/mo): 1 branch, 1 official WhatsApp number, 5 dashboard logins, 12 staff, chair bookings, POS billing, WhatsApp broadcasts, up to 4 automation workflows, and 1,000 monthly AI credits.';
      matchedSignals.push('1 branch & 1 official WhatsApp number');
      matchedSignals.push('1 to 5 dashboard logins (no extra tier needed)');
      matchedSignals.push('Bookings, POS billing, reminders & broadcasts included');
      if (automation === 'unsure') {
        matchedSignals.push('Upgrade anytime if your monthly volume grows');
      }
    }
  } else if (verticalCatalog.vertical === 'wedding') {
    const isSingleEvent =
      (branchesRaw === '1' || branches === 1) &&
      team <= 5 &&
      waNumbers <= 1 &&
      !priority.includes('agency') &&
      !priority.includes('multi');

    if (isSingleEvent) {
      recommendedPlanId = 'single_event';
      reason =
        'Single Celebration fits one upcoming wedding with custom digital invites, zero-OTP WhatsApp RSVPs, live memories, and QR gate check-in.';
      matchedSignals.push('1 celebration & single event WhatsApp line');
      matchedSignals.push('Digital invites, 1-tap RSVPs & QR gate check-in');
    } else {
      recommendedPlanId = 'agency_pack';
      reason =
        'Planner Agency Pass matches your multi-event volume or team size with reusable ceremony flows, multi-line hospitality desks, and guest telemetry.';
      if (branches >= 2) matchedSignals.push('Multiple celebrations per year');
      if (team >= 6 || waNumbers >= 2) matchedSignals.push('Multi-seat agency desk / multiple lines');
      if (priority.includes('agency') || priority.includes('multi')) matchedSignals.push('Reusable agency workflows');
    }
    needsSalesConsultation = verticalCatalog.launchStatus !== 'live' || wantsBespoke;
  } else if (verticalCatalog.vertical === 'dental') {
    if (branches >= 10 || waNumbers >= 16 || team >= 46 || teamRaw === '45+' || wantsBespoke) {
      recommendedPlanId = 'custom';
      needsSalesConsultation = true;
      reason =
        'Your clinic network or custom EHR/lab requirements need a tailored architecture. Talk to sales for a dedicated rollout.';
      matchedSignals.push('10+ clinics, 15+ lines, 45+ logins, or custom EHR/lab sync');
    } else if (
      branches >= 4 ||
      waNumbers >= 4 ||
      team >= 16 ||
      automation === 'heavy' ||
      integrations === 'erp'
    ) {
      recommendedPlanId = 'ultra';
      reason =
        'For a multi-branch clinic group, Ultra (₹9,999/mo) fits best with up to 10 locations, 15 WhatsApp numbers, 50 logins, cross-branch analytics, and accounting/lab webhooks. Currently onboarding via our team.';
      if (branches >= 4) matchedSignals.push('Multi-branch clinic group');
      if (waNumbers >= 4) matchedSignals.push('4+ WhatsApp numbers');
      if (team >= 16) matchedSignals.push('16 to 45 dashboard logins');
      if (integrations === 'erp') matchedSignals.push('Accounting / diagnostic lab webhooks');
    } else if (
      branches >= 2 ||
      waNumbers >= 2 ||
      team >= 6 ||
      priority === 'pos' ||
      priority === 'pipo' ||
      automation === 'regular' ||
      integrations === 'reports'
    ) {
      recommendedPlanId = 'pro';
      reason =
        'For a multi-doctor or specialty clinic, Pro (₹4,999/mo) covers up to 3 locations, 3 WhatsApp numbers, 15 logins, treatment plans, consent forms, 6-month recalls, and PDF reports. Currently onboarding via our team.';
      if (branches >= 2) matchedSignals.push('4 to 10 chairs / multi-doctor setup');
      if (waNumbers >= 2) matchedSignals.push('2 to 3 WhatsApp numbers');
      if (team >= 6) matchedSignals.push('6 to 15 dashboard logins');
      if (priority === 'pos' || priority === 'pipo') matchedSignals.push('Treatment plans, consent forms & voice notes');
    } else {
      recommendedPlanId = 'basic';
      reason =
        'Your small clinic qualifies for Basic (₹2,499/mo): 1 clinic (1 to 3 chairs), 1 official WhatsApp number, up to 5 logins, doctor schedules, reminders, GST billing, and 1,000 monthly AI credits. Currently onboarding via our team.';
      matchedSignals.push('1 clinic (1 to 3 chairs) & 1 WhatsApp number');
      matchedSignals.push('1 to 5 dashboard logins (no upsell needed)');
      matchedSignals.push('Doctor schedules, reminders & GST billing included');
    }
    needsSalesConsultation = verticalCatalog.launchStatus !== 'live' || recommendedPlanId === 'custom';
  } else if (verticalCatalog.vertical === 'broker_os') {
    if (
      waNumbers >= 9 ||
      waRaw === '9+' ||
      waRaw === '15+' ||
      branches >= 4 ||
      team >= 16 ||
      teamRaw === '45+' ||
      priority === 'custom' ||
      wantsBespoke
    ) {
      recommendedPlanId = 'custom';
      reason =
        'High-volume brokerages and mandate firms needing 9+ WhatsApp numbers, custom commission splits, or multi-city CRM sync require a custom deployment. Talk to sales for a tailored scope.';
      if (waNumbers >= 9 || waRaw === '9+' || waRaw === '15+') matchedSignals.push('9+ dedicated WhatsApp lines');
      if (branches >= 4) matchedSignals.push('Multi-city brokerage footprint');
      if (priority === 'custom' || wantsBespoke) matchedSignals.push('Custom co-broking / CRM architecture');
    } else if (
      waNumbers >= 4 ||
      branches >= 2 ||
      team >= 6 ||
      automation === 'regular' ||
      automation === 'heavy' ||
      integrations === 'erp' ||
      integrations === 'reports'
    ) {
      recommendedPlanId = 'brokerage_scale';
      reason =
        'For a multi-pod brokerage or mandate desk, plans typically start around ₹9,999/month (₹1.2L/year band). This covers 4 to 8 WhatsApp lines, lead ownership, privacy masking, campaigns, and CRM webhooks.';
      matchedSignals.push('Multi-pod brokerage or mandate desk (~₹9,999/mo band)');
      if (waNumbers >= 4) matchedSignals.push('4 to 8 agent CoEx WhatsApp lines');
      if (integrations === 'erp' || integrations === 'reports') matchedSignals.push('Reports, privacy masking & CRM sync');
    } else {
      recommendedPlanId = 'brokerage_suite';
      reason =
        'For a compact 2 to 3 person channel partner desk, baseline setup typically starts around ₹4,999/month. Covers 1 office, 1 to 3 WhatsApp numbers, Meta Lead Ads capture, site-visit reminders, and mandate sharing.';
      matchedSignals.push('Lean 2 to 3 person CP desk (~₹4,999/mo baseline)');
      matchedSignals.push('1 office & 1 to 3 WhatsApp numbers');
    }
    needsSalesConsultation = true;
  } else {
    // developer_os
    if (
      branches >= 2 ||
      waNumbers >= 4 ||
      team >= 16 ||
      priority === 'custom' ||
      automation === 'heavy' ||
      integrations === 'erp' ||
      wantsBespoke
    ) {
      recommendedPlanId = 'custom';
      reason =
        'Multi-project developer deployments, RERA post-sales workflows, and SAP/Salesforce/ERP integrations are custom-scoped with our engineering team. Talk to sales for a rollout plan.';
      matchedSignals.push('Multi-project or enterprise ERP scope');
    } else {
      recommendedPlanId = 'developer_suite';
      reason =
        'For a single active project desk, Developer Suite typically starts around ₹9,999/month (₹1.2L/year band). Includes tower/unit inventory ledger, CP attribution, site-visit routing, and milestone pings.';
      matchedSignals.push('Single active project (~₹9,999/mo starting band)');
      matchedSignals.push('Tower inventory, CP routing & site visits');
    }
    needsSalesConsultation = true;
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
