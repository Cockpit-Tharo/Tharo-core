import {
  SalonCommissionBasis,
  SalonContentUnit,
  SalonInventorySettings,
  SalonProduct,
  SalonPurchaseOrderStatus,
  SalonRetailEconomics,
  SalonStockMovementType,
} from '@/types/salon';
import {
  getInventoryPoStatusMeta,
  getInventoryStockBadgeClass,
} from '../shared/SalonStatusTheme';

export const DEFAULT_INVENTORY_SETTINGS: SalonInventorySettings = {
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
  defaultLeadTimeDays: 7,
  defaultSafetyStockDays: 5,
  deadStockThresholdDays: 60,
  lowStockDefaultThreshold: 5,
  parDefaultQuantity: 20,
};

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

export const DEFAULT_INVENTORY_CATEGORIES = [
  'Hair Care',
  'Color & Developer',
  'Skin & Facial',
  'Wax & Depilatory',
  'Nails & Lashes',
  'Sanitization & Tools',
  "Men's Grooming",
];

export const UNIT_OF_MEASURE_OPTIONS = [
  { value: 'pcs', label: 'Pieces (pcs)' },
  { value: 'bottle', label: 'Bottles' },
  { value: 'tube', label: 'Tubes' },
  { value: 'box', label: 'Boxes' },
  { value: 'pack', label: 'Packs' },
  { value: 'ml', label: 'Milliliters (ml)' },
  { value: 'g', label: 'Grams (g)' },
] as const;

export const GST_RATE_OPTIONS = [
  { value: '0', label: '0%' },
  { value: '5', label: '5%' },
  { value: '12', label: '12%' },
  { value: '18', label: '18%' },
  { value: '28', label: '28%' },
] as const;

export const PAYMENT_TERM_OPTIONS = [
  { value: 'immediate', label: 'Immediate / COD' },
  { value: 'net_7', label: 'Net 7 Days' },
  { value: 'net_15', label: 'Net 15 Days' },
  { value: 'net_30', label: 'Net 30 Days' },
] as const;

export const AUDIT_REASON_OPTIONS = [
  'Matched',
  'Spillage / Over-mixing',
  'Unlogged Backbar Use',
  'Damaged / Broken',
  'Expired Write-Off',
  'Missing / Shrinkage',
  'Counting Correction',
] as const;

export const USAGE_REASON_OPTIONS = [
  'Service Treatment Consumption',
  'Color Bowl Mixing',
  'Spillage / Over-mixing',
  'Damaged / Leaked Unit',
  'Expired Product Write-Off',
  'Tester / Client Sample',
  'Salon Hygiene & Sanitization',
] as const;

export function formatInr(
  amount: number | undefined | null,
  precision: 'auto' | 'int' | 'exact' = 'auto'
): string {
  const safe = Number.isFinite(Number(amount)) ? Number(amount) : 0;
  const hasFraction = Math.abs(safe - Math.round(safe)) >= 0.005;
  if (precision === 'exact' || (precision === 'auto' && hasFraction)) {
    return `₹${safe.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `₹${Math.round(safe).toLocaleString('en-IN')}`;
}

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

export function calculateLandedCostPerPiece(input: {
  purchaseUnitCost: number;
  discountPerPiece?: number;
  freightPerPiece?: number;
  gstRate?: number;
  taxInclusivePurchase?: boolean;
  gstInputCreditEligible?: boolean;
}) {
  const rawCost = Math.max(0, Number(input.purchaseUnitCost || 0));
  const discount = Math.max(0, Number(input.discountPerPiece || 0));
  const freight = Math.max(0, Number(input.freightPerPiece || 0));
  const rate = Math.max(0, Number(input.gstRate ?? 0));
  const multiplier = 1 + rate / 100;
  const baseExTax = input.taxInclusivePurchase && multiplier > 0 ? rawCost / multiplier : rawCost;
  const afterDiscountExTax = Math.max(0, baseExTax - discount);
  const gstPerPiece = round2(afterDiscountExTax * (rate / 100));
  const itcEligible = input.gstInputCreditEligible !== false;
  const landed = itcEligible ? afterDiscountExTax + freight : afterDiscountExTax * multiplier + freight;
  return {
    netExTaxUnitCost: round2(afterDiscountExTax),
    gstPerPiece,
    landedCostPerPiece: round2(landed),
  };
}

export function calculateBatchHierarchy(input: {
  batchCount?: number;
  piecesPerBatch?: number;
  explicitTotalPieces?: number;
  netContentPerPiece?: number;
  contentUnit?: SalonContentUnit;
  landedCostPerPiece: number;
}) {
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
  const effectiveContentPerPiece = Number(input.netContentPerPiece || 0) > 0 ? Number(input.netContentPerPiece) : 1;
  const contentUnit: SalonContentUnit = input.contentUnit || 'pcs';
  const landed = Math.max(0, Number(input.landedCostPerPiece || 0));
  return {
    batchCount,
    piecesPerBatch,
    totalPieces,
    effectiveContentPerPiece,
    contentUnit,
    totalContent: round4(totalPieces * effectiveContentPerPiece),
    costPerContentUnit: round4(landed / effectiveContentPerPiece),
    singleBatchCost: round2(piecesPerBatch * landed),
    batchTotalCost: round2(totalPieces * landed),
  };
}

export function computeProductEconomics(
  product: Partial<SalonProduct>,
  commissionBasis: SalonCommissionBasis = 'net_ex_gst'
): SalonRetailEconomics {
  if (product.category === 'Professional_Supply') {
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
  const cost = Math.max(0, Number(product.costPrice || 0));
  const sell = Math.max(0, round2(Number(product.sellingPrice || product.price || 0)));
  const mrp = Math.max(sell, round2(Number(product.mrp || sell)));
  const discountAmount = round2(Math.max(0, mrp - sell));
  const discountPct = mrp > 0 ? round2((discountAmount / mrp) * 100) : 0;
  const tax = extractTaxBreakdown(sell, Number(product.gstRate ?? 18), product.taxInclusive !== false);
  const grossMargin = round2(tax.netExTax - cost);
  const grossMarginPct =
    tax.netExTax > 0 ? round2((grossMargin / tax.netExTax) * 100) : cost > 0 ? -100 : 0;
  const commRate =
    product.commissionRate !== null && product.commissionRate !== undefined
      ? Math.max(0, Math.min(100, Number(product.commissionRate)))
      : 0;
  const commBase = commissionBasis === 'gross_selling' || commissionBasis === 'net_after_discount' ? sell : tax.netExTax;
  const commissionPerPiece = round2((commBase * commRate) / 100);
  const netMarginAfterCommission = round2(grossMargin - commissionPerPiece);
  const netMarginPct = tax.netExTax > 0 ? round2((netMarginAfterCommission / tax.netExTax) * 100) : 0;
  return {
    mrp,
    sellingPrice: sell,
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

export function convertRecipeQtyToBatchUnits(params: {
  qty: number;
  recipeUnit?: string;
  product?: Partial<SalonProduct>;
}): { piecesRequired: number; contentRequired: number } {
  const qty = Math.max(0, Number(params.qty || 0));
  if (qty <= 0) return { piecesRequired: 0, contentRequired: 0 };
  const prod = params.product || {};
  const inferred = inferNetContentFromVolume(prod.volume, prod.unitOfMeasure);
  const contentPerPiece =
    Number(prod.netContentValue || 0) > 0 ? Number(prod.netContentValue) : inferred.netContentPerPiece;
  const prodContentUnit = (prod.contentUnit || inferred.contentUnit || 'pcs').toLowerCase();
  const recUnit = String(params.recipeUnit || prod.unitOfMeasure || 'pcs').trim().toLowerCase();
  if ((recUnit === 'ml' || recUnit === 'l') && prodContentUnit === 'ml') {
    const mlNeeded = recUnit === 'l' ? qty * 1000 : qty;
    return { piecesRequired: round4(mlNeeded / contentPerPiece), contentRequired: round4(mlNeeded) };
  }
  if ((recUnit === 'g' || recUnit === 'kg') && prodContentUnit === 'g') {
    const gNeeded = recUnit === 'kg' ? qty * 1000 : qty;
    return { piecesRequired: round4(gNeeded / contentPerPiece), contentRequired: round4(gNeeded) };
  }
  return { piecesRequired: round4(qty), contentRequired: round4(qty * contentPerPiece) };
}

export function formatProductUnitSummary(product: Partial<SalonProduct>): string {
  const uom = product.unitOfMeasure || 'pcs';
  const inferred = inferNetContentFromVolume(product.volume, uom);
  const netVal = Number(product.netContentValue || 0) > 0 ? Number(product.netContentValue) : inferred.netContentPerPiece;
  const cUnit = product.contentUnit || inferred.contentUnit;
  const contentText =
    product.volume?.trim() ||
    (cUnit !== 'pcs' && netVal > 0 ? `${netVal}${cUnit}` : '');
  if (!contentText) return uom;
  return contentText.toLowerCase().endsWith(uom.toLowerCase())
    ? contentText
    : `${contentText} · ${uom}`;
}

export function formatShortDate(dateValue?: string | Date | null): string {
  if (!dateValue) return '—';
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateValue?: string | Date | null): string {
  if (!dateValue) return '—';
  const d = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} · ${d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function getStockVisualMeta(stockLevel: number, lowStockThreshold: number, parLevel?: number) {
  const qty = Math.max(0, Number(stockLevel || 0));
  const threshold = Math.max(0, Number(lowStockThreshold ?? 5));
  const explicitPar = Number(parLevel ?? 0);
  const par = explicitPar > 0 ? Math.max(threshold, explicitPar) : Math.max(threshold * 2, 10);
  const fillPct = qty === 0 ? 0 : Math.min(100, Math.round((qty / par) * 100));

  if (qty === 0) {
    return {
      tier: 'out' as const,
      label: 'Out of Stock',
      fillPct: 0,
      par,
      badgeCls: getInventoryStockBadgeClass('out'),
      barCls: 'bg-rose-500',
      textCls: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (qty <= threshold) {
    return {
      tier: 'low' as const,
      label: 'Low Stock',
      fillPct: Math.max(8, fillPct),
      par,
      badgeCls: getInventoryStockBadgeClass('low'),
      barCls: 'bg-amber-500',
      textCls: 'text-amber-700 dark:text-amber-400',
    };
  }
  return {
    tier: 'healthy' as const,
    label: 'In Stock',
    fillPct: Math.max(12, fillPct),
    par,
    badgeCls: getInventoryStockBadgeClass('healthy'),
    barCls: 'bg-teal-600 dark:bg-teal-500',
    textCls: 'text-slate-900 dark:text-white',
  };
}

export function getExpiryMeta(expiryDate?: string | null) {
  if (!expiryDate) return null;
  const expMs = new Date(expiryDate).getTime();
  if (Number.isNaN(expMs)) return null;
  const daysLeft = Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
  if (daysLeft < 0) {
    return {
      status: 'expired' as const,
      label: `Expired ${Math.abs(daysLeft)}d ago`,
      cls: 'text-rose-700 bg-rose-50 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25',
    };
  }
  if (daysLeft <= 30) {
    return {
      status: 'soon' as const,
      label: `Exp in ${daysLeft}d`,
      cls: 'text-amber-800 bg-amber-50 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25',
    };
  }
  return {
    status: 'ok' as const,
    label: formatShortDate(expiryDate),
    cls: 'text-slate-600 bg-slate-100/80 border-slate-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/10',
  };
}

export function getSuggestedOrderQty(product: SalonProduct, onOrderQty = 0): number {
  const threshold = Math.max(0, Number(product.lowStockThreshold ?? 5));
  const explicitPar = Number(product.parLevel ?? 0);
  const par = explicitPar > 0 ? Math.max(threshold, explicitPar) : Math.max(threshold * 2, 10);
  const needed = par - Math.max(0, Number(product.stockLevel || 0)) - Math.max(0, onOrderQty);
  return Math.max(0, Math.ceil(needed));
}

export function getPoStatusMeta(status: SalonPurchaseOrderStatus) {
  const meta = getInventoryPoStatusMeta(status);
  return {
    label: meta.label,
    cls: meta.badgeClass,
  };
}

export function getMovementTypeMeta(type: SalonStockMovementType | string) {
  switch (type) {
    case 'grn_receipt':
      return { label: 'GRN Receipt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/10' };
    case 'opening':
      return { label: 'Opening Stock', cls: 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10' };
    case 'pos_sale':
      return { label: 'POS Sale', cls: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.06] dark:text-sky-300 dark:border-white/10' };
    case 'pos_return':
      return { label: 'POS Refund', cls: 'bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-white/[0.06] dark:text-teal-300 dark:border-white/10' };
    case 'service_consumption':
      return { label: 'Service Recipe', cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25' };
    case 'backbar_usage':
      return { label: 'Backbar Usage', cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25' };
    case 'wastage':
      return { label: 'Wastage', cls: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25' };
    case 'audit_adjustment':
    case 'audit':
      return { label: 'Stock Audit', cls: 'bg-slate-100 text-slate-700 border-slate-200/80 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10' };
    case 'manual_add':
    case 'restock':
      return { label: 'Manual Add', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/10' };
    case 'transfer_in':
      return { label: 'Transfer In', cls: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-white/[0.06] dark:text-sky-300 dark:border-white/10' };
    case 'transfer_out':
      return { label: 'Transfer Out', cls: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25' };
    default:
      return { label: 'Manual Deduct', cls: 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25' };
  }
}

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvBody = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export type CatalogSortField = 'name' | 'channel' | 'sku' | 'stock' | 'price' | 'value' | 'expiry';
export type OrderSortField = 'po' | 'eta' | 'status' | 'total';
export type SupplierSortField = 'name' | 'leadTime';
export type MovementSortField = 'product' | 'type' | 'delta' | 'cost' | 'date';
export type RecipeSortField = 'name' | 'category' | 'count';
export type AuditSortField = 'code' | 'status' | 'variance' | 'date';
export type AuditEntrySortField = 'name' | 'systemQty' | 'countedQty' | 'varianceQty' | 'varianceValue';

/**
 * Shared POS & Invoice line-item tax calculator supporting mixed tax-inclusive retail SKUs
 * (MRP inclusive of per-SKU GST%) alongside tax-exclusive services/packages and proportional discounts.
 */
export function computeCartTaxBreakdown(params: {
  items: Array<{
    totalPrice: number;
    itemType: 'service' | 'product' | 'package';
    gstRate?: number;
    taxInclusive?: boolean;
  }>;
  discountAmount: number;
  applyGst: boolean;
  defaultGstRate?: number;
}) {
  const { items, discountAmount, applyGst, defaultGstRate = 18 } = params;
  const grossSubtotal = round2(items.reduce((sum, it) => sum + Math.max(0, Number(it.totalPrice || 0)), 0));
  const clampedDiscount = Math.min(grossSubtotal, Math.max(0, round2(discountAmount)));

  if (!applyGst) {
    const netTotal = Math.max(0, round2(grossSubtotal - clampedDiscount));
    return {
      subtotal: grossSubtotal,
      discountAmount: clampedDiscount,
      taxableAmount: netTotal,
      cgstAmount: 0,
      sgstAmount: 0,
      taxPercentage: 0,
      totalAmount: netTotal,
    };
  }

  let taxableSum = 0;
  let gstSum = 0;
  for (const item of items) {
    const lineGross = Math.max(0, Number(item.totalPrice || 0));
    const share = grossSubtotal > 0 ? lineGross / grossSubtotal : 0;
    const afterDiscount = Math.max(0, lineGross - clampedDiscount * share);
    const rate =
      item.gstRate !== undefined && Number.isFinite(Number(item.gstRate))
        ? Math.max(0, Number(item.gstRate))
        : defaultGstRate;
    const inclusive = Boolean(item.taxInclusive);
    const brk = extractTaxBreakdown(afterDiscount, rate, inclusive);
    taxableSum += brk.netExTax;
    gstSum += brk.gstAmount;
  }

  const taxableAmount = round2(taxableSum);
  const totalGst = round2(gstSum);
  const cgstAmount = round2(totalGst / 2);
  const sgstAmount = round2(totalGst - cgstAmount);
  const totalAmount = round2(taxableAmount + cgstAmount + sgstAmount);
  const taxPercentage = taxableAmount > 0 ? round2((totalGst / taxableAmount) * 100) : defaultGstRate;

  return {
    subtotal: grossSubtotal,
    discountAmount: clampedDiscount,
    taxableAmount,
    cgstAmount,
    sgstAmount,
    taxPercentage,
    totalAmount,
  };
}

