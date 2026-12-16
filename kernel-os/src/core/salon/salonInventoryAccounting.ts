import SalonInventoryBatch, {
  ISalonInventoryBatch,
  SalonContentUnit,
} from '../../models/salon/SalonInventoryBatch';
import SalonInventorySettings, {
  ISalonInventorySettings,
  SalonCommissionBasis,
  SalonValuationMethod,
} from '../../models/salon/SalonInventorySettings';
import SalonProduct, { ISalonProduct } from '../../models/salon/SalonProduct';
import SalonService from '../../models/salon/SalonService';
import { getTenantQueryValue } from './salonHelpers';
import { getEffectiveSalonPolicy } from './salonPolicy';

export function round2(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

export function round4(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 10000) / 10000;
}

export interface ResolvedInventorySettings {
  retailLabel: string;
  backbarLabel: string;
  customCategories: string[];
  valuationMethod: SalonValuationMethod;
  gstInputCreditEligible: boolean;
  availableGstRates: number[];
  defaultGstRate: number;
  defaultHsnCode: string;
  commissionBasis: SalonCommissionBasis;
  deductBackbarFromServiceCommission: boolean;
  expiryAlertDays?: number;
  defaultLeadTimeDays: number;
  defaultSafetyStockDays: number;
  deadStockThresholdDays: number;
  lowStockDefaultThreshold: number;
  parDefaultQuantity: number;
}

export const DEFAULT_INVENTORY_SETTINGS: ResolvedInventorySettings = {
  retailLabel: 'Retail',
  backbarLabel: 'Backbar',
  customCategories: [
    'Hair Care',
    'Color & Developer',
    'Skin & Facial',
    'Wax & Depilatory',
    'Nails & Lashes',
    'Sanitization & Tools',
    "Men's Grooming",
  ],
  valuationMethod: 'fefo',
  gstInputCreditEligible: true,
  availableGstRates: [0, 5, 12, 18, 28],
  defaultGstRate: 18,
  defaultHsnCode: '3305',
  commissionBasis: 'net_ex_gst',
  deductBackbarFromServiceCommission: false,
  expiryAlertDays: 60,
  defaultLeadTimeDays: 7,
  defaultSafetyStockDays: 5,
  deadStockThresholdDays: 60,
  lowStockDefaultThreshold: 5,
  parDefaultQuantity: 20,
};

export function normalizeSettingsDoc(
  doc?: Partial<ISalonInventorySettings> | null
): ResolvedInventorySettings {
  const rawRates = Array.isArray(doc?.availableGstRates)
    ? doc!.availableGstRates
        .map((r) => Number(r))
        .filter((r) => Number.isFinite(r) && r >= 0 && r <= 100)
    : DEFAULT_INVENTORY_SETTINGS.availableGstRates;
  const uniqueRates = Array.from(new Set(rawRates)).sort((a, b) => a - b);
  const availableGstRates =
    uniqueRates.length > 0 ? uniqueRates : [...DEFAULT_INVENTORY_SETTINGS.availableGstRates];

  const defaultGstRaw = Number(doc?.defaultGstRate);
  const defaultGstRate = Number.isFinite(defaultGstRaw)
    ? defaultGstRaw
    : availableGstRates.includes(18)
    ? 18
    : availableGstRates[0];

  return {
    retailLabel: String(doc?.retailLabel || DEFAULT_INVENTORY_SETTINGS.retailLabel).trim() || 'Retail',
    backbarLabel: String(doc?.backbarLabel || DEFAULT_INVENTORY_SETTINGS.backbarLabel).trim() || 'Backbar',
    customCategories:
      Array.isArray(doc?.customCategories) && doc!.customCategories.length > 0
        ? doc!.customCategories
        : [...DEFAULT_INVENTORY_SETTINGS.customCategories],
    valuationMethod:
      doc?.valuationMethod === 'fifo' || doc?.valuationMethod === 'wac' || doc?.valuationMethod === 'fefo'
        ? doc.valuationMethod
        : 'fefo',
    gstInputCreditEligible:
      typeof doc?.gstInputCreditEligible === 'boolean' ? doc.gstInputCreditEligible : true,
    availableGstRates,
    defaultGstRate,
    defaultHsnCode: String(doc?.defaultHsnCode || '3305').trim() || '3305',
    commissionBasis:
      doc?.commissionBasis === 'net_after_discount' ||
      doc?.commissionBasis === 'gross_selling' ||
      doc?.commissionBasis === 'net_ex_gst'
        ? doc.commissionBasis
        : 'net_ex_gst',
    deductBackbarFromServiceCommission: Boolean(doc?.deductBackbarFromServiceCommission),
    defaultLeadTimeDays: Math.max(0, Math.round(Number(doc?.defaultLeadTimeDays ?? 7))),
    defaultSafetyStockDays: Math.max(0, Math.round(Number(doc?.defaultSafetyStockDays ?? 5))),
    deadStockThresholdDays: Math.max(7, Math.round(Number(doc?.deadStockThresholdDays ?? 60))),
    lowStockDefaultThreshold: Math.max(0, Math.round(Number(doc?.lowStockDefaultThreshold ?? 5))),
    parDefaultQuantity: Math.max(1, Math.round(Number(doc?.parDefaultQuantity ?? 20))),
  };
}

export async function getResolvedInventorySettings(
  tenantId: string,
  branchId: string
): Promise<ResolvedInventorySettings> {
  const [existing, fallbackTenant, policy] = await Promise.all([
    SalonInventorySettings.findOne({ tenantId, branchId }).lean(),
    SalonInventorySettings.findOne({ tenantId }).lean(),
    getEffectiveSalonPolicy(tenantId, branchId),
  ]);
  const doc = existing || fallbackTenant;
  const resolved = doc
    ? normalizeSettingsDoc(doc as unknown as Partial<ISalonInventorySettings>)
    : { ...DEFAULT_INVENTORY_SETTINGS };

  const rawPolicyVal = String(policy?.valuationMethod || '').toLowerCase();
  if (rawPolicyVal === 'fifo' || rawPolicyVal === 'wac' || rawPolicyVal === 'fefo') {
    if (!doc || !(doc as any).valuationMethod || rawPolicyVal !== 'fefo') {
      resolved.valuationMethod = rawPolicyVal;
    }
  }
  resolved.expiryAlertDays = Number(policy?.expiryAlertDays || 60);
  return resolved;
}

/**
 * Infers net content & content unit from human volume strings like "1000ml", "800g", "250 ml".
 */
export function inferNetContentFromVolume(
  volume?: string,
  unitOfMeasure?: string
): { netContentPerPiece: number; contentUnit: SalonContentUnit } {
  const str = String(volume || '').trim();
  const match = str.match(/(\d+(?:\.\d+)?)\s*(ml|l|g|kg|pcs|unit|units|pc)\b/i);
  if (match) {
    const qty = Number(match[1]);
    const unitRaw = match[2].toLowerCase();
    if (Number.isFinite(qty) && qty > 0) {
      if (unitRaw === 'l') return { netContentPerPiece: round4(qty * 1000), contentUnit: 'ml' };
      if (unitRaw === 'kg') return { netContentPerPiece: round4(qty * 1000), contentUnit: 'g' };
      if (unitRaw === 'ml') return { netContentPerPiece: round4(qty), contentUnit: 'ml' };
      if (unitRaw === 'g') return { netContentPerPiece: round4(qty), contentUnit: 'g' };
    }
  }
  const uom = String(unitOfMeasure || '').toLowerCase();
  if (uom === 'ml') return { netContentPerPiece: 1, contentUnit: 'ml' };
  if (uom === 'g') return { netContentPerPiece: 1, contentUnit: 'g' };
  return { netContentPerPiece: 1, contentUnit: 'pcs' };
}

export interface LandedCostInput {
  purchaseUnitCost: number;
  discountPerPiece?: number;
  freightPerPiece?: number;
  gstRate?: number;
  taxInclusivePurchase?: boolean;
  gstInputCreditEligible?: boolean;
}

export interface LandedCostResult {
  netExTaxUnitCost: number;
  gstPerPiece: number;
  landedCostPerPiece: number;
}

/**
 * Computes Landed Cost per Piece honoring ITC eligibility (Ex-GST vs. Composition GST capitalization),
 * vendor discount allocation, and freight allocation.
 */
export function calculateLandedCostPerPiece(input: LandedCostInput): LandedCostResult {
  const rawCost = Math.max(0, Number(input.purchaseUnitCost || 0));
  const discount = Math.max(0, Number(input.discountPerPiece || 0));
  const freight = Math.max(0, Number(input.freightPerPiece || 0));
  const rate = Math.max(0, Number(input.gstRate ?? 0));
  const multiplier = 1 + rate / 100;

  const baseExTax = input.taxInclusivePurchase && multiplier > 0 ? rawCost / multiplier : rawCost;
  const afterDiscountExTax = Math.max(0, baseExTax - discount);
  const gstPerPiece = round2(afterDiscountExTax * (rate / 100));

  const itcEligible = input.gstInputCreditEligible !== false;
  const landed = itcEligible
    ? afterDiscountExTax + freight
    : afterDiscountExTax * multiplier + freight;

  return {
    netExTaxUnitCost: round2(afterDiscountExTax),
    gstPerPiece,
    landedCostPerPiece: round2(landed),
  };
}

export interface BatchHierarchyInput {
  batchCount?: number;
  piecesPerBatch?: number;
  explicitTotalPieces?: number;
  netContentPerPiece?: number;
  contentUnit?: SalonContentUnit;
  landedCostPerPiece: number;
}

export interface BatchHierarchyResult {
  batchCount: number;
  piecesPerBatch: number;
  totalPieces: number;
  effectiveContentPerPiece: number;
  contentUnit: SalonContentUnit;
  totalContent: number;
  costPerContentUnit: number;
  singleBatchCost: number;
  batchTotalCost: number;
}

export function calculateBatchHierarchy(input: BatchHierarchyInput): BatchHierarchyResult {
  const piecesPerBatch = Math.max(1, Math.round(Number(input.piecesPerBatch || 1)));
  const batchCount =
    input.batchCount !== undefined && Number(input.batchCount) >= 0
      ? Math.max(0, Number(input.batchCount))
      : input.explicitTotalPieces !== undefined
      ? round4(Math.max(0, Number(input.explicitTotalPieces)) / piecesPerBatch)
      : 1;

  const totalPieces =
    input.explicitTotalPieces !== undefined && Number.isFinite(Number(input.explicitTotalPieces))
      ? round4(Math.max(0, Number(input.explicitTotalPieces)))
      : round4(batchCount * piecesPerBatch);

  const rawContent = Number(input.netContentPerPiece || 0);
  const effectiveContentPerPiece = rawContent > 0 ? rawContent : 1;
  const contentUnit: SalonContentUnit = input.contentUnit || 'pcs';
  const landed = Math.max(0, Number(input.landedCostPerPiece || 0));

  const totalContent = round4(totalPieces * effectiveContentPerPiece);
  const costPerContentUnit = round4(landed / effectiveContentPerPiece);
  const singleBatchCost = round2(piecesPerBatch * landed);
  const batchTotalCost = round2(totalPieces * landed);

  return {
    batchCount,
    piecesPerBatch,
    totalPieces,
    effectiveContentPerPiece,
    contentUnit,
    totalContent,
    costPerContentUnit,
    singleBatchCost,
    batchTotalCost,
  };
}

/**
 * Correct Moving Weighted Average Cost (WAC) without fabricating value onto 0-cost units.
 */
export function computeUpdatedWac(params: {
  prevStock: number;
  prevCost: number;
  addedQty: number;
  unitCost: number;
}): number {
  const prevStock = Math.max(0, Number(params.prevStock || 0));
  const prevCost = Math.max(0, Number(params.prevCost || 0));
  const addedQty = Number(params.addedQty || 0);
  const unitCost = Math.max(0, Number(params.unitCost || 0));
  if (addedQty <= 0) return round2(prevCost);
  const totalQty = prevStock + addedQty;
  if (totalQty <= 0) return round2(unitCost);
  return round2((prevStock * prevCost + addedQty * unitCost) / totalQty);
}

export function extractTaxBreakdown(
  amount: number,
  gstRate: number,
  taxInclusive: boolean
): { netExTax: number; gstAmount: number; grossTotal: number } {
  const safeAmount = Math.max(0, Number(amount || 0));
  const safeRate = Math.max(0, Number(gstRate || 0));
  if (safeRate <= 0) {
    return { netExTax: round2(safeAmount), gstAmount: 0, grossTotal: round2(safeAmount) };
  }
  if (taxInclusive) {
    const net = round2(safeAmount / (1 + safeRate / 100));
    const gst = round2(safeAmount - net);
    return { netExTax: net, gstAmount: gst, grossTotal: round2(safeAmount) };
  }
  const net = round2(safeAmount);
  const gst = round2((net * safeRate) / 100);
  return { netExTax: net, gstAmount: gst, grossTotal: round2(net + gst) };
}

export interface RetailEconomicsInput {
  category: 'Retail' | 'Professional_Supply';
  mrp?: number;
  sellingPrice?: number;
  price?: number;
  costPrice: number;
  gstRate?: number;
  taxInclusive?: boolean;
  commissionRate?: number | null;
  fallbackStaffCommissionRate?: number;
  commissionBasis?: SalonCommissionBasis;
  extraInvoiceDiscountPerPiece?: number;
}

export interface RetailEconomicsResult {
  mrp: number;
  sellingPrice: number;
  discountAmount: number;
  discountPct: number;
  realizedGrossPrice: number;
  netExTaxSellingPrice: number;
  outputGstAmount: number;
  grossMargin: number;
  grossMarginPct: number;
  appliedCommissionRate: number;
  commissionPerPiece: number;
  netMarginAfterCommission: number;
  netMarginPct: number;
  isNegativeMargin: boolean;
}

export function calculateRetailEconomics(input: RetailEconomicsInput): RetailEconomicsResult {
  const cost = Math.max(0, Number(input.costPrice || 0));
  if (input.category === 'Professional_Supply') {
    return {
      mrp: 0,
      sellingPrice: 0,
      discountAmount: 0,
      discountPct: 0,
      realizedGrossPrice: 0,
      netExTaxSellingPrice: 0,
      outputGstAmount: 0,
      grossMargin: 0,
      grossMarginPct: 0,
      appliedCommissionRate: 0,
      commissionPerPiece: 0,
      netMarginAfterCommission: 0,
      netMarginPct: 0,
      isNegativeMargin: false,
    };
  }

  const sellingRaw = Number(input.sellingPrice || 0) > 0 ? Number(input.sellingPrice) : Number(input.price || 0);
  const sellingPrice = Math.max(0, round2(sellingRaw));
  const mrpRaw = Number(input.mrp || 0) >= sellingPrice ? Number(input.mrp || 0) : sellingPrice;
  const mrp = Math.max(0, round2(mrpRaw));

  const discountAmount = round2(Math.max(0, mrp - sellingPrice));
  const discountPct = mrp > 0 ? round2((discountAmount / mrp) * 100) : 0;

  const extraDisc = Math.max(0, Number(input.extraInvoiceDiscountPerPiece || 0));
  const realizedAfterDisc = Math.max(0, round2(sellingPrice - extraDisc));
  const rate = Math.max(0, Number(input.gstRate ?? 0));
  const inclusive = input.taxInclusive !== false;
  const tax = extractTaxBreakdown(realizedAfterDisc, rate, inclusive);

  const grossMargin = round2(tax.netExTax - cost);
  const grossMarginPct =
    tax.netExTax > 0 ? round2((grossMargin / tax.netExTax) * 100) : cost > 0 ? -100 : 0;

  const commRate =
    input.commissionRate !== null &&
    input.commissionRate !== undefined &&
    Number.isFinite(Number(input.commissionRate))
      ? Math.max(0, Math.min(100, Number(input.commissionRate)))
      : Math.max(0, Math.min(100, Number(input.fallbackStaffCommissionRate || 0)));

  const basis = input.commissionBasis || 'net_ex_gst';
  const commBase =
    basis === 'gross_selling'
      ? sellingPrice
      : basis === 'net_after_discount'
      ? realizedAfterDisc
      : tax.netExTax;
  const commissionPerPiece = round2((commBase * commRate) / 100);
  const netMarginAfterCommission = round2(grossMargin - commissionPerPiece);
  const netMarginPct =
    tax.netExTax > 0 ? round2((netMarginAfterCommission / tax.netExTax) * 100) : 0;

  return {
    mrp,
    sellingPrice,
    discountAmount,
    discountPct,
    realizedGrossPrice: tax.grossTotal,
    netExTaxSellingPrice: tax.netExTax,
    outputGstAmount: tax.gstAmount,
    grossMargin,
    grossMarginPct,
    appliedCommissionRate: commRate,
    commissionPerPiece,
    netMarginAfterCommission,
    netMarginPct,
    isNegativeMargin: grossMargin < 0,
  };
}

/**
 * Converts a recipe / backbar quantity + unit into both exact piece fraction AND content units (ml/g/pcs).
 */
export function convertRecipeQtyToBatchUnits(params: {
  qty: number;
  recipeUnit?: string;
  productUnitOfMeasure?: string;
  netContentPerPiece?: number;
  contentUnit?: SalonContentUnit;
}): { piecesRequired: number; contentRequired: number } {
  const qty = Math.max(0, Number(params.qty || 0));
  if (qty <= 0) return { piecesRequired: 0, contentRequired: 0 };

  const contentPerPiece =
    Number(params.netContentPerPiece || 0) > 0 ? Number(params.netContentPerPiece) : 1;
  const prodContentUnit = (params.contentUnit || 'pcs').toLowerCase();
  const recUnit = String(params.recipeUnit || params.productUnitOfMeasure || 'pcs')
    .trim()
    .toLowerCase();

  // If product has e.g. 1000 ml per bottle and recipe specifies 60 ml (or l -> ml / kg -> g)
  if ((recUnit === 'ml' || recUnit === 'l') && prodContentUnit === 'ml') {
    const mlNeeded = recUnit === 'l' ? qty * 1000 : qty;
    return {
      piecesRequired: round4(mlNeeded / contentPerPiece),
      contentRequired: round4(mlNeeded),
    };
  }
  if ((recUnit === 'g' || recUnit === 'kg') && prodContentUnit === 'g') {
    const gNeeded = recUnit === 'kg' ? qty * 1000 : qty;
    return {
      piecesRequired: round4(gNeeded / contentPerPiece),
      contentRequired: round4(gNeeded),
    };
  }

  // Otherwise recipe quantity is expressed in piece/bottle/pack/unit count directly
  return {
    piecesRequired: round4(qty),
    contentRequired: round4(qty * contentPerPiece),
  };
}

/**
 * Ensures an existing product with stockLevel > 0 has a matching active batch lot (idempotent migration).
 */
export async function ensureOpeningBatchForProduct(
  product: ISalonProduct,
  settings?: ResolvedInventorySettings
): Promise<ISalonInventoryBatch | null> {
  const tenantId = String(product.tenantId);
  const branchId = String(product.branchId || 'main');
  const existingCount = await SalonInventoryBatch.countDocuments({
    tenantId,
    branchId,
    productId: String(product._id),
  });
  if (existingCount > 0) return null;

  const stockQty = round4(Math.max(0, Number(product.stockLevel || 0)));
  const inferred = inferNetContentFromVolume(product.volume, product.unitOfMeasure);
  const netContentPerPiece =
    Number(product.netContentValue || 0) > 0
      ? Number(product.netContentValue)
      : inferred.netContentPerPiece;
  const contentUnit: SalonContentUnit = product.contentUnit || inferred.contentUnit;
  const piecesPerBatch = Math.max(1, Math.round(Number(product.defaultPiecesPerBatch || 1)));
  const landedCostPerPiece = Math.max(0, round2(Number(product.costPrice || 0)));

  if (stockQty <= 0) return null;

  const hierarchy = calculateBatchHierarchy({
    explicitTotalPieces: stockQty,
    piecesPerBatch,
    netContentPerPiece,
    contentUnit,
    landedCostPerPiece,
  });

  const batch = await SalonInventoryBatch.create({
    tenantId,
    branchId,
    productId: String(product._id),
    sku: product.sku,
    batchNumber: product.batchNumber?.trim() || `OPEN-${product.sku}`,
    supplierId: product.supplierId || undefined,
    supplierName: product.supplierName || '',
    receivedAt: product.lastRestockedAt || product.createdAt || new Date(),
    expiryDate: product.expiryDate || null,
    batchCount: hierarchy.batchCount,
    piecesPerBatch: hierarchy.piecesPerBatch,
    totalPieces: hierarchy.totalPieces,
    remainingPieces: hierarchy.totalPieces,
    unitOfMeasure: product.unitOfMeasure || 'pcs',
    netContentPerPiece: hierarchy.effectiveContentPerPiece,
    contentUnit: hierarchy.contentUnit,
    totalContent: hierarchy.totalContent,
    remainingContent: hierarchy.totalContent,
    purchaseUnitCost: landedCostPerPiece,
    discountPerPiece: 0,
    freightPerPiece: 0,
    gstRate: Number(product.gstRate ?? settings?.defaultGstRate ?? 18),
    taxInclusivePurchase: false,
    itcApplied: settings ? settings.gstInputCreditEligible : true,
    landedCostPerPiece,
    costPerContentUnit: hierarchy.costPerContentUnit,
    batchTotalCost: hierarchy.batchTotalCost,
    remainingValue: hierarchy.batchTotalCost,
    status:
      product.expiryDate && new Date(product.expiryDate).getTime() < Date.now()
        ? 'expired'
        : 'active',
    notes: 'Opening stock lot',
  });

  await syncProductRollupFromBatches(String(product._id), tenantId, branchId);
  return batch;
}

/**
 * Recomputes aggregate product metrics strictly from all non-quarantined batches.
 */
export async function syncProductRollupFromBatches(
  productId: string,
  tenantId: string,
  branchId: string,
  options?: { valuationMethod?: SalonValuationMethod }
): Promise<ISalonProduct | null> {
  const tenantScope = await getTenantQueryValue(tenantId);
  const product = await SalonProduct.findOne({ _id: productId, tenantId: tenantScope, branchId });
  if (!product) return null;

  const allBatches = await SalonInventoryBatch.find({
    tenantId: tenantScope,
    branchId,
    productId: String(product._id),
  }).sort({ expiryDate: 1, receivedAt: 1 });

  if (allBatches.length === 0) {
    return product;
  }

  const nowMs = Date.now();
  let totalRemainingPieces = 0;
  let totalRemainingValue = 0;
  let activeLotCount = 0;
  let earliestExpiry: Date | null = null;
  let activeBatchNumber = '';
  let lastKnownCost = Number(product.costPrice || 0);
  let lastContentPerPiece = Number(product.netContentValue || 0) || 1;

  for (const batch of allBatches) {
    if (batch.receivedAt || batch.landedCostPerPiece >= 0) {
      lastKnownCost = Number(batch.landedCostPerPiece || 0);
    }
    if (Number(batch.netContentPerPiece || 0) > 0) {
      lastContentPerPiece = Number(batch.netContentPerPiece);
    }

    const remPieces = round4(Math.max(0, Number(batch.remainingPieces || 0)));
    const isExpired = batch.expiryDate && new Date(batch.expiryDate).getTime() < nowMs;
    const desiredStatus =
      batch.status === 'quarantined'
        ? 'quarantined'
        : remPieces <= 0.0001
        ? 'depleted'
        : isExpired
        ? 'expired'
        : 'active';

    const expectedRemVal =
      remPieces <= 0.0001
        ? 0
        : options?.valuationMethod === 'wac' && Number.isFinite(Number(batch.remainingValue))
        ? round2(Math.max(0, Number(batch.remainingValue)))
        : round2(remPieces * Number(batch.landedCostPerPiece || 0));
    if (batch.status !== desiredStatus || Math.abs(batch.remainingValue - expectedRemVal) > 0.01) {
      batch.status = desiredStatus;
      batch.remainingValue = expectedRemVal;
      await batch.save();
    }

    if (desiredStatus === 'active' || desiredStatus === 'expired') {
      if (remPieces > 0.0001) {
        activeLotCount += 1;
        totalRemainingPieces = round4(totalRemainingPieces + remPieces);
        totalRemainingValue = round2(totalRemainingValue + expectedRemVal);
        if (!activeBatchNumber) activeBatchNumber = batch.batchNumber;
        if (batch.expiryDate) {
          const expDate = new Date(batch.expiryDate);
          if (!earliestExpiry || expDate.getTime() < earliestExpiry.getTime()) {
            earliestExpiry = expDate;
          }
        }
      }
    }
  }

  const blendedCost =
    totalRemainingPieces > 0.0001
      ? round2(totalRemainingValue / totalRemainingPieces)
      : round2(lastKnownCost);

  const effectiveContent = Number(product.netContentValue || 0) > 0 ? Number(product.netContentValue) : lastContentPerPiece;
  const costPerContent = effectiveContent > 0 ? round4(blendedCost / effectiveContent) : round4(blendedCost);

  product.stockLevel =
    Math.abs(totalRemainingPieces - Math.round(totalRemainingPieces)) < 0.001
      ? Math.round(totalRemainingPieces)
      : round4(totalRemainingPieces);
  product.activeBatchCount = activeLotCount;
  product.totalBatchValue = totalRemainingValue;
  product.costPrice = blendedCost;
  product.costPerContentUnit = costPerContent;
  if (earliestExpiry) product.expiryDate = earliestExpiry;
  if (activeBatchNumber) product.batchNumber = activeBatchNumber;

  // Sync mrp & sellingPrice/price cleanly
  if (!product.sellingPrice && product.price > 0) product.sellingPrice = product.price;
  if (product.sellingPrice > 0 && product.price !== product.sellingPrice) product.price = product.sellingPrice;
  if (!product.mrp && product.price > 0) product.mrp = product.price;

  await product.save();
  return product;
}

export interface ConsumedBatchSlice {
  batchNumber: string;
  landedCostPerPiece: number;
  supplierId?: string;
  supplierName?: string;
  expiryDate?: Date;
  piecesTaken: number;
  contentTaken: number;
  netContentPerPiece: number;
  contentUnit: SalonContentUnit;
  gstRate: number;
}

export interface DepleteResult {
  actualPiecesDeducted: number;
  actualContentDeducted: number;
  totalCostImpact: number;
  weightedUnitCost: number;
  batchLabelSummary: string;
  previousStock: number;
  newStock: number;
  consumedBatches?: ConsumedBatchSlice[];
}

/**
 * Depletes stock across active batches using FEFO, FIFO, or WAC valuation without skipping opened-container remainders.
 */
export async function depleteProductBatches(params: {
  tenantId: string;
  branchId: string;
  product: ISalonProduct;
  requestedQty: number;
  qtyKind: 'pieces' | 'content';
  recipeUnit?: string;
  valuationMethod?: SalonValuationMethod;
  allowExpiredFallback?: boolean;
}): Promise<DepleteResult> {
  const { tenantId, branchId, product } = params;
  const prevStock = Number(product.stockLevel || 0);
  await ensureOpeningBatchForProduct(product);

  const inferred = inferNetContentFromVolume(product.volume, product.unitOfMeasure);
  const netContentPerPiece =
    Number(product.netContentValue || 0) > 0 ? Number(product.netContentValue) : inferred.netContentPerPiece;
  const contentUnit: SalonContentUnit = product.contentUnit || inferred.contentUnit;

  const converted =
    params.qtyKind === 'content'
      ? convertRecipeQtyToBatchUnits({
          qty: params.requestedQty,
          recipeUnit: params.recipeUnit,
          productUnitOfMeasure: product.unitOfMeasure,
          netContentPerPiece,
          contentUnit,
        })
      : {
          piecesRequired: round4(Math.max(0, params.requestedQty)),
          contentRequired: round4(Math.max(0, params.requestedQty) * netContentPerPiece),
        };

  let remainingContentNeeded = converted.contentRequired;
  if (remainingContentNeeded <= 0) {
    return {
      actualPiecesDeducted: 0,
      actualContentDeducted: 0,
      totalCostImpact: 0,
      weightedUnitCost: round2(Number(product.costPrice || 0)),
      batchLabelSummary: '',
      previousStock: prevStock,
      newStock: prevStock,
    };
  }

  const tenantScope = await getTenantQueryValue(tenantId);
  const candidateStatuses = params.allowExpiredFallback ? ['active', 'expired'] : ['active'];
  const batches = await SalonInventoryBatch.find({
    tenantId: tenantScope,
    branchId,
    productId: String(product._id),
    status: { $in: candidateStatuses },
    remainingPieces: { $gt: 0 },
  }).lean(false);

  const method = params.valuationMethod || 'fefo';
  batches.sort((a, b) => {
    if (method === 'fefo') {
      const aExp = a.expiryDate ? new Date(a.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bExp = b.expiryDate ? new Date(b.expiryDate).getTime() : Number.MAX_SAFE_INTEGER;
      if (aExp !== bExp) return aExp - bExp;
    }
    return new Date(a.receivedAt).getTime() - new Date(b.receivedAt).getTime();
  });

  const prevPortfolioValue = round2(
    batches.reduce(
      (sum, b) =>
        sum +
        (Number.isFinite(Number(b.remainingValue)) && Number(b.remainingValue) >= 0
          ? Number(b.remainingValue)
          : round2(Number(b.remainingPieces || 0) * Number(b.landedCostPerPiece || 0))),
      0
    )
  );
  const wacCostBaseline = Number(product.costPrice || 0);

  let actualContentDeducted = 0;
  let actualPiecesDeducted = 0;
  let totalCostImpact = 0;
  const touchedBatchLabels: string[] = [];
  const consumedBatches: Array<{
    batchNumber: string;
    landedCostPerPiece: number;
    supplierId?: string;
    supplierName?: string;
    expiryDate?: Date;
    piecesTaken: number;
    contentTaken: number;
    netContentPerPiece: number;
    contentUnit: SalonContentUnit;
    gstRate: number;
  }> = [];

  for (const batch of batches) {
    if (remainingContentNeeded <= 0.0001) break;
    const batchContentPerPiece =
      Number(batch.netContentPerPiece || 0) > 0 ? Number(batch.netContentPerPiece) : netContentPerPiece;
    const availContent =
      Number(batch.remainingContent || 0) > 0
        ? Number(batch.remainingContent)
        : round4(Number(batch.remainingPieces || 0) * batchContentPerPiece);
    if (availContent <= 0.0001) continue;

    const takeContent = round4(Math.min(availContent, remainingContentNeeded));
    const takePieces = round4(takeContent / batchContentPerPiece);
    const effectiveUnitCost =
      method === 'wac'
        ? wacCostBaseline > 0
          ? wacCostBaseline
          : Number(batch.landedCostPerPiece || 0)
        : Number(batch.landedCostPerPiece || wacCostBaseline || 0);
    const takeCost = round2(takePieces * effectiveUnitCost);

    const nextRemContent = round4(Math.max(0, availContent - takeContent));
    const nextRemPieces = round4(nextRemContent / batchContentPerPiece);

    batch.remainingContent = nextRemContent;
    batch.remainingPieces = nextRemPieces < 0.0005 ? 0 : nextRemPieces;
    batch.remainingValue =
      batch.remainingPieces <= 0
        ? 0
        : method === 'wac'
        ? round2(batch.remainingPieces * effectiveUnitCost)
        : round2(batch.remainingPieces * Number(batch.landedCostPerPiece || 0));
    batch.status = batch.remainingPieces <= 0.0001 ? 'depleted' : batch.status;
    await batch.save();

    actualContentDeducted = round4(actualContentDeducted + takeContent);
    actualPiecesDeducted = round4(actualPiecesDeducted + takePieces);
    totalCostImpact = round2(totalCostImpact + takeCost);
    remainingContentNeeded = round4(remainingContentNeeded - takeContent);
    if (batch.batchNumber && !touchedBatchLabels.includes(batch.batchNumber)) {
      touchedBatchLabels.push(batch.batchNumber);
    }
    consumedBatches.push({
      batchNumber: String(batch.batchNumber || ''),
      landedCostPerPiece: Number(batch.landedCostPerPiece || wacCostBaseline || 0),
      supplierId: batch.supplierId ? String(batch.supplierId) : undefined,
      supplierName: batch.supplierName ? String(batch.supplierName) : undefined,
      expiryDate: batch.expiryDate ? new Date(batch.expiryDate) : undefined,
      piecesTaken: takePieces,
      contentTaken: takeContent,
      netContentPerPiece: batchContentPerPiece,
      contentUnit,
      gstRate: Number(batch.gstRate ?? product.gstRate ?? 18),
    });
  }

  if (method === 'wac' && totalCostImpact > 0) {
    const remainingLots = batches.filter((b) => Number(b.remainingPieces || 0) > 0.0001);
    const targetRemPortfolio = round2(Math.max(0, prevPortfolioValue - totalCostImpact));
    const remTotalPieces = round4(
      remainingLots.reduce((s, b) => s + Number(b.remainingPieces || 0), 0)
    );
    if (remTotalPieces > 0.0001 && remainingLots.length > 0) {
      let runningVal = targetRemPortfolio;
      for (let i = 0; i < remainingLots.length; i++) {
        const b = remainingLots[i];
        const shareVal =
          i === remainingLots.length - 1
            ? round2(Math.max(0, runningVal))
            : round2((targetRemPortfolio * Number(b.remainingPieces || 0)) / remTotalPieces);
        runningVal = round2(Math.max(0, runningVal - shareVal));
        if (Math.abs(Number(b.remainingValue || 0) - shareVal) > 0.01) {
          b.remainingValue = shareVal;
          await b.save();
        }
      }
    }
  }

  const updatedProduct = await syncProductRollupFromBatches(String(product._id), tenantId, branchId, {
    valuationMethod: method,
  });
  const newStock = updatedProduct ? Number(updatedProduct.stockLevel || 0) : Math.max(0, prevStock - actualPiecesDeducted);
  const weightedUnitCost =
    actualPiecesDeducted > 0
      ? round2(totalCostImpact / actualPiecesDeducted)
      : round2(Number(product.costPrice || 0));

  return {
    actualPiecesDeducted,
    actualContentDeducted,
    totalCostImpact,
    weightedUnitCost,
    batchLabelSummary: touchedBatchLabels.join(', '),
    consumedBatches,
    previousStock: prevStock,
    newStock,
  };
}

/**
 * Recomputes auto-derived Backbar Product Load (`productLoadCost` & `costPrice`) on services using a product.
 */
export async function refreshServicesProductLoadForProduct(
  tenantId: string,
  branchId: string,
  productId?: string
): Promise<void> {
  const query: Record<string, any> = {
    tenantId,
    $or: [{ branchId }, { branchId: { $exists: false } }, { branchId: '' }],
    'consumables.0': { $exists: true },
  };
  if (productId) {
    query['consumables.productId'] = productId;
  }
  const services = await SalonService.find(query);
  if (services.length === 0) return;

  const productIds = new Set<string>();
  for (const s of services) {
    for (const c of s.consumables || []) {
      if (c.productId) productIds.add(String(c.productId));
    }
  }
  const prods = await SalonProduct.find({
    tenantId,
    _id: { $in: Array.from(productIds) },
  }).lean();
  const prodMap = new Map(prods.map((p: any) => [String(p._id), p]));

  for (const srv of services) {
    let totalLoad = 0;
    for (const c of srv.consumables || []) {
      const prod: any = prodMap.get(String(c.productId));
      if (!prod) continue;
      const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
      const netContentPerPiece =
        Number(prod.netContentValue || 0) > 0
          ? Number(prod.netContentValue)
          : inferred.netContentPerPiece;
      const converted = convertRecipeQtyToBatchUnits({
        qty: Number(c.qtyPerService || 0),
        recipeUnit: c.unit,
        productUnitOfMeasure: prod.unitOfMeasure,
        netContentPerPiece,
        contentUnit: prod.contentUnit || inferred.contentUnit,
      });
      totalLoad = round2(totalLoad + converted.piecesRequired * Number(prod.costPrice || 0));
    }
    srv.productLoadCost = totalLoad;
    srv.costPrice = totalLoad;
    await srv.save();
  }
}

export interface ProductStatisticsResult {
  avgDailyUsage30d: number;
  consumption30dUnits: number;
  consumption30dCost: number;
  daysOfStockLeft: number | null;
  statisticalReorderPoint: number;
  suggestedOrderPieces: number;
  suggestedOrderBatches: number;
  abcClass: 'A' | 'B' | 'C';
  velocityStatus: 'active' | 'slow_moving' | 'dead_stock';
}

export function computePortfolioStatistics(params: {
  products: ISalonProduct[];
  movements: Array<{
    productId: string;
    type: string;
    delta: number;
    totalCostImpact?: number;
    createdAt: Date | string;
  }>;
  settings: ResolvedInventorySettings;
  onOrderUnitsMap?: Record<string, number>;
}): Record<string, ProductStatisticsResult> {
  const { products, movements, settings, onOrderUnitsMap = {} } = params;
  const nowMs = Date.now();
  const cutoff30Ms = nowMs - 30 * 86400000;
  const deadCutoffMs = nowMs - settings.deadStockThresholdDays * 86400000;

  const usage30dUnits = new Map<string, number>();
  const usage30dCost = new Map<string, number>();
  const usageDeadWindowUnits = new Map<string, number>();

  for (const m of movements) {
    const isOutbound =
      m.type === 'pos_sale' ||
      m.type === 'service_consumption' ||
      m.type === 'backbar_usage';
    if (!isOutbound) continue;
    const tMs = new Date(m.createdAt).getTime();
    const pid = String(m.productId);
    const qty = Math.abs(Number(m.delta || 0));
    const cost = Math.abs(Number(m.totalCostImpact || 0));
    if (tMs >= cutoff30Ms) {
      usage30dUnits.set(pid, round4((usage30dUnits.get(pid) || 0) + qty));
      usage30dCost.set(pid, round2((usage30dCost.get(pid) || 0) + cost));
    }
    if (tMs >= deadCutoffMs) {
      usageDeadWindowUnits.set(pid, round4((usageDeadWindowUnits.get(pid) || 0) + qty));
    }
  }

  // ABC ranking combines trailing 30d consumption cost + current batch inventory value
  const rankable = products.map((p) => {
    const pid = String(p._id);
    const invVal = Number(p.totalBatchValue || Number(p.stockLevel || 0) * Number(p.costPrice || 0));
    const burnVal = usage30dCost.get(pid) || 0;
    return { pid, score: burnVal > 0 ? burnVal * 3 + invVal : invVal };
  });
  rankable.sort((a, b) => b.score - a.score);
  const grandScore = rankable.reduce((s, r) => s + r.score, 0) || 1;
  let prevCumulativePct = 0;
  const abcMap = new Map<string, 'A' | 'B' | 'C'>();
  for (let idx = 0; idx < rankable.length; idx++) {
    const item = rankable[idx];
    const cls: 'A' | 'B' | 'C' =
      idx === 0 || prevCumulativePct < 70 ? 'A' : prevCumulativePct < 90 ? 'B' : 'C';
    abcMap.set(item.pid, cls);
    prevCumulativePct += (item.score / grandScore) * 100;
  }

  const results: Record<string, ProductStatisticsResult> = {};
  for (const p of products) {
    const pid = String(p._id);
    const stock = Math.max(0, Number(p.stockLevel || 0));
    const u30 = usage30dUnits.get(pid) || 0;
    const c30 = usage30dCost.get(pid) || 0;
    const avgDaily = round4(u30 / 30);
    const daysLeft = avgDaily > 0 ? round2(stock / avgDaily) : null;
    const ropRaw = Math.ceil(avgDaily * (settings.defaultLeadTimeDays + settings.defaultSafetyStockDays));
    const threshold = Math.max(0, Number(p.lowStockThreshold ?? settings.lowStockDefaultThreshold));
    const statisticalReorderPoint = Math.max(threshold, ropRaw);
    const par = Math.max(
      statisticalReorderPoint,
      Number(p.parLevel ?? settings.parDefaultQuantity)
    );
    const onOrder = Math.max(0, Number(onOrderUnitsMap[pid] || 0));
    const needed = Math.max(0, Math.ceil(par - stock - onOrder));
    const pcsPerBatch = Math.max(1, Number(p.defaultPiecesPerBatch || 1));
    const suggestedOrderBatches = needed > 0 ? Math.ceil(needed / pcsPerBatch) : 0;

    const deadUsage = usageDeadWindowUnits.get(pid) || 0;
    let velocityStatus: 'active' | 'slow_moving' | 'dead_stock' = 'active';
    if (stock > 0 && deadUsage <= 0) {
      velocityStatus = 'dead_stock';
    } else if (daysLeft !== null && daysLeft > settings.deadStockThresholdDays * 1.5) {
      velocityStatus = 'slow_moving';
    }

    results[pid] = {
      avgDailyUsage30d: avgDaily,
      consumption30dUnits: u30,
      consumption30dCost: c30,
      daysOfStockLeft: daysLeft,
      statisticalReorderPoint,
      suggestedOrderPieces: needed,
      suggestedOrderBatches,
      abcClass: abcMap.get(pid) || 'C',
      velocityStatus,
    };
  }

  return results;
}
