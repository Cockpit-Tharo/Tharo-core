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
  maxRosterStaff: number;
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
  maxRosterStaff: number;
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
  marketingBroadcastsAndAutomations: false,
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
    maxRosterStaff: 12,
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
    maxRosterStaff: 45,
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
    maxRosterStaff: 9999,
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
    maxRosterStaff: 9999,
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
      maxRosterStaff: u.maxRosterStaff,
      pipoTierKey: u.pipoTierKey,
      monthlyPipoCredits: u.monthlyPipoCredits,
      hasMultiBranchRouting: u.hasMultiBranchRouting,
      features: { ...u.features },
    };
  }

  const rawTier = String(tenantDoc.planTier || 'standard_pro')
    .trim()
    .toLowerCase();
  const ent = tenantDoc.entitlements || {};
  const overridesRaw =
    ent.featureOverrides && typeof ent.featureOverrides === 'object' ? ent.featureOverrides : {};

  // Legacy 'standard_pro' tenants without explicit maxBranches === 1 stay grandfathered for backwards compatibility
  if (rawTier === 'standard_pro' && Number(ent.maxBranches || 0) !== 1) {
    const p = PLAN_CATALOG.pro;
    const features: Record<SalonPlanFeatureKey, boolean> = { ...ALL_FEATURES_UNLOCKED };
    for (const [k, v] of Object.entries(overridesRaw)) {
      if (k in features && typeof v === 'boolean') {
        features[k as SalonPlanFeatureKey] = v;
      }
    }
    return {
      id: 'pro',
      rawPlanTier: rawTier,
      uiTier: 'PRO',
      legacyUiTier: 'PRO',
      label: p.label,
      legacyGrandfathered: true,
      maxBranches: Number(ent.maxBranches || 5),
      maxWhatsAppNumbers: Number(ent.maxWhatsAppNumbers || 5),
      maxAgentSeats: Number(ent.maxAgentSeats || 15),
      maxRosterStaff: Number(ent.maxRosterStaff || 45),
      pipoTierKey: p.pipoTierKey,
      monthlyPipoCredits: p.monthlyPipoCredits,
      hasMultiBranchRouting: true,
      features,
    };
  }

  const canonical = normalizeCanonicalPlanTier(rawTier);
  const base = PLAN_CATALOG[canonical];
  const features: Record<SalonPlanFeatureKey, boolean> = { ...base.features };
  for (const [k, v] of Object.entries(overridesRaw)) {
    if (k in features && typeof v === 'boolean') {
      features[k as SalonPlanFeatureKey] = v;
    }
  }

  const explicitMaxBranches = Number(ent.maxBranches);
  const maxBranches =
    Number.isFinite(explicitMaxBranches) && explicitMaxBranches > 0
      ? explicitMaxBranches
      : base.maxBranches;

  const explicitMaxWa = Number(ent.maxWhatsAppNumbers);
  // Bare Tenant.create defaults entitlements.maxWhatsAppNumbers=1 in schema; use catalog limit when explicit tier set unless customized higher
  const maxWhatsAppNumbers =
    Number.isFinite(explicitMaxWa) && explicitMaxWa > 1
      ? explicitMaxWa
      : Math.max(base.maxWhatsAppNumbers, Number.isFinite(explicitMaxWa) && explicitMaxWa > 0 ? explicitMaxWa : 1);

  const explicitSeats = Number(ent.maxAgentSeats);
  const maxAgentSeats =
    Number.isFinite(explicitSeats) && explicitSeats > 5
      ? explicitSeats
      : Math.max(base.maxAgentSeats, Number.isFinite(explicitSeats) && explicitSeats > 0 ? explicitSeats : 5);

  const explicitRoster = Number(ent.maxRosterStaff);
  const maxRosterStaff =
    Number.isFinite(explicitRoster) && explicitRoster > 0
      ? explicitRoster
      : base.maxRosterStaff;

  return {
    id: canonical,
    rawPlanTier: rawTier,
    uiTier: base.uiTier,
    legacyUiTier: base.legacyUiTier,
    label: base.label,
    legacyGrandfathered: false,
    maxBranches,
    maxWhatsAppNumbers,
    maxAgentSeats,
    maxRosterStaff,
    pipoTierKey: base.pipoTierKey,
    monthlyPipoCredits: base.monthlyPipoCredits,
    hasMultiBranchRouting: maxBranches > 1 || Boolean(ent.hasMultiBranchRouting) || base.hasMultiBranchRouting,
    features,
  };
}
