import type { WeddingModuleKey, WeddingPlanType } from '../models/Agency';
import type { WeddingPaidSkuCode } from '../models/WeddingPaymentOrder';

export type WeddingBillingSkuScope = 'agency' | 'wedding';

export interface WeddingBillingSkuDefinition {
  skuCode: 'free_sandbox' | WeddingPaidSkuCode;
  title: string;
  subtitle: string;
  scope: WeddingBillingSkuScope;
  checkoutEnabled: boolean;
  unitPriceInr: number;
  unitPricePaise: number;
  creditsPerUnit: number;
  planType?: WeddingPlanType;
  maxGuestsPerWedding?: number;
  maxActiveWeddings?: number;
  enabledModules?: WeddingModuleKey[];
  minQty: number;
  maxQty: number;
  badge?: string;
  features: string[];
}

export const WEDDING_BILLING_CATALOG: Record<
  'free_sandbox' | WeddingPaidSkuCode,
  WeddingBillingSkuDefinition
> = {
  free_sandbox: {
    skuCode: 'free_sandbox',
    title: 'Free Sandbox',
    subtitle: 'Explore with 1 Udaipur demo wedding',
    scope: 'agency',
    checkoutEnabled: false,
    unitPriceInr: 0,
    unitPricePaise: 0,
    creditsPerUnit: 0,
    planType: 'free_sandbox',
    maxGuestsPerWedding: 25,
    maxActiveWeddings: 0,
    minQty: 1,
    maxQty: 1,
    features: [
      '1 pre-seeded demo celebration',
      'Up to 25 demo guests',
      'Full theme studio & portal preview',
    ],
  },
  single_wedding: {
    skuCode: 'single_wedding',
    title: 'Single Wedding',
    subtitle: '+1 live wedding workspace credit',
    scope: 'agency',
    checkoutEnabled: true,
    unitPriceInr: 9999,
    unitPricePaise: 999900,
    creditsPerUnit: 1,
    planType: 'single_event',
    maxGuestsPerWedding: 500,
    minQty: 1,
    maxQty: 1,
    features: [
      '+1 non-demo wedding credit',
      'Up to 500 guests per wedding',
      'Guest Portal, Crew PWA & WhatsApp Automation',
    ],
  },
  season_5_pack: {
    skuCode: 'season_5_pack',
    title: 'Season 5-Pack',
    subtitle: '+5 credits (INR 8,000/wedding value)',
    scope: 'agency',
    checkoutEnabled: true,
    unitPriceInr: 39999,
    unitPricePaise: 3999900,
    creditsPerUnit: 5,
    planType: 'season_pack',
    maxGuestsPerWedding: 500,
    minQty: 1,
    maxQty: 1,
    badge: 'Popular Bundle',
    features: [
      '+5 non-demo wedding credits',
      'Up to 500 guests per wedding',
      'Multi-wedding command center & Pipo Copilot',
    ],
  },
  agency_pro_15: {
    skuCode: 'agency_pro_15',
    title: 'Agency Pro (15 Credits)',
    subtitle: '+15 credits, 1,000 guests & Custom CNAME',
    scope: 'agency',
    checkoutEnabled: true,
    unitPriceInr: 99999,
    unitPricePaise: 9999900,
    creditsPerUnit: 15,
    planType: 'pro_agency',
    maxGuestsPerWedding: 1000,
    maxActiveWeddings: 100,
    enabledModules: ['bts', 'games', 'custom_domain', 'extra_wa_pack', 'crew_pwa'],
    minQty: 1,
    maxQty: 1,
    badge: 'Best Value',
    features: [
      '+15 non-demo wedding credits',
      'Up to 1,000 guests per wedding',
      'Custom CNAME portal domain & priority support',
    ],
  },
  custom_credits: {
    skuCode: 'custom_credits',
    title: 'Custom Event Credits',
    subtitle: 'Tiered per-credit top-up (1–100)',
    scope: 'agency',
    checkoutEnabled: true,
    unitPriceInr: 9999,
    unitPricePaise: 999900,
    creditsPerUnit: 1,
    planType: 'custom_plan',
    maxGuestsPerWedding: 500,
    minQty: 1,
    maxQty: 100,
    features: [
      '1–4 credits @ ₹9,999/credit',
      '5–14 credits @ ₹8,000/credit',
      '15–100 credits @ ₹6,667/credit',
    ],
  },
  addon_dedicated_waba: {
    skuCode: 'addon_dedicated_waba',
    title: 'Dedicated Branded WhatsApp Number',
    subtitle: 'Unlock dedicated WABA / SIM sender for one wedding',
    scope: 'wedding',
    checkoutEnabled: true,
    unitPriceInr: 2999,
    unitPricePaise: 299900,
    creditsPerUnit: 0,
    minQty: 1,
    maxQty: 1,
    features: [
      'Scoped permanently to the chosen wedding',
      'Unlocks Dedicated Cloud API & Host CoEx options',
      'Isolated branding, rate limits & display name',
    ],
  },
  addon_guest_boost_500: {
    skuCode: 'addon_guest_boost_500',
    title: '+500 Guests Capacity Boost',
    subtitle: 'Add +500 guest seats to one wedding',
    scope: 'wedding',
    checkoutEnabled: true,
    unitPriceInr: 2499,
    unitPricePaise: 249900,
    creditsPerUnit: 0,
    minQty: 1,
    maxQty: 1,
    features: [
      'Adds +500 guest slots on top of agency limit',
      'Instant unlock for big joint-family guest lists',
      'Stackable per wedding workspace',
    ],
  },
};

export interface ComputedSkuPricing {
  skuCode: WeddingPaidSkuCode;
  title: string;
  scope: WeddingBillingSkuScope;
  quantity: number;
  unitPricePaise: number;
  subtotalPaise: number;
  creditsToGrant: number;
  planType?: WeddingPlanType;
  maxGuestsPerWedding?: number;
  maxActiveWeddings?: number;
  enabledModules?: WeddingModuleKey[];
}

export function resolveCustomCreditUnitPricePaise(quantity: number): number {
  if (quantity >= 15) return 666700; // ₹6,667 / credit (15 = ₹100,005 > agency_pro_15 ₹99,999)
  if (quantity >= 5) return 800000; // ₹8,000 / credit (5 = ₹40,000 > season_5_pack ₹39,999)
  return 999900; // ₹9,999 / credit
}

export function computeWeddingSkuPricing(
  rawSkuCode: unknown,
  rawQuantity: unknown = 1
): ComputedSkuPricing {
  const skuCode = String(rawSkuCode || '').trim() as WeddingPaidSkuCode;
  const def = WEDDING_BILLING_CATALOG[skuCode];
  if (!def || !def.checkoutEnabled || skuCode === ('free_sandbox' as any)) {
    const err: any = new Error(`Unsupported or non-billable SKU code: "${skuCode}".`);
    err.status = 400;
    err.code = 'INVALID_BILLING_SKU';
    throw err;
  }

  const parsedQty = Number(rawQuantity ?? 1);
  if (!Number.isInteger(parsedQty) || parsedQty < def.minQty || parsedQty > def.maxQty) {
    const err: any = new Error(
      `Quantity for "${def.title}" must be an integer between ${def.minQty} and ${def.maxQty}.`
    );
    err.status = 400;
    err.code = 'INVALID_BILLING_QUANTITY';
    throw err;
  }

  const unitPricePaise =
    skuCode === 'custom_credits'
      ? resolveCustomCreditUnitPricePaise(parsedQty)
      : def.unitPricePaise;
  const subtotalPaise = unitPricePaise * parsedQty;
  const creditsToGrant =
    skuCode === 'custom_credits' ? parsedQty : def.creditsPerUnit * parsedQty;

  return {
    skuCode,
    title:
      skuCode === 'custom_credits'
        ? `${parsedQty} Custom Event ${parsedQty === 1 ? 'Credit' : 'Credits'}`
        : def.title,
    scope: def.scope,
    quantity: parsedQty,
    unitPricePaise,
    subtotalPaise,
    creditsToGrant,
    planType: def.planType,
    maxGuestsPerWedding: def.maxGuestsPerWedding,
    maxActiveWeddings: def.maxActiveWeddings,
    enabledModules: def.enabledModules,
  };
}

export function listPublicBillingCatalog(): WeddingBillingSkuDefinition[] {
  return Object.values(WEDDING_BILLING_CATALOG);
}
