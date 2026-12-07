'use client';

import React, { useCallback, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Edit2,
  FlaskConical,
  History,
  Package,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  SalonProduct,
  SalonPurchaseOrder,
  SalonServiceConsumable,
  SalonServiceRecipeSummary,
  SalonStockAudit,
  SalonStockMovementRecord,
  SalonSupplier,
} from '@/types/salon';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  GST_RATE_OPTIONS,
  PAYMENT_TERM_OPTIONS,
  UNIT_OF_MEASURE_OPTIONS,
  USAGE_REASON_OPTIONS,
  formatDateTime,
  formatInr,
  formatShortDate,
  getExpiryMeta,
  getMovementTypeMeta,
  getPoStatusMeta,
  getStockVisualMeta,
  getSuggestedOrderQty,
} from './inventoryHelpers';

export interface StaffOption {
  _id: string;
  name: string;
  role?: string;
}

export type AuditScopeValue = SalonStockAudit['scope'];
export type PoPaymentMethod = SalonPurchaseOrder['paymentMethod'];
export type PoPaymentStatus = SalonPurchaseOrder['paymentStatus'];

const INPUT_CLS =
  'w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 rounded-xl text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition-colors';

const TEXTAREA_CLS =
  'w-full px-3 py-2 rounded-xl text-base md:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition-colors resize-none';

const LABEL_CLS = 'block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1';

const CARD_CLS =
  'rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3.5';

const AMBER_BANNER_CLS =
  'px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium leading-snug shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

const DrawerHeader: React.FC<{
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  onClose: () => void;
}> = ({ title, subtitle, badge, onClose }) => (
  <div className="shrink-0 px-4 pt-3.5 pb-2 flex items-start justify-between gap-2">
    <div className="min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
          {title}
        </h3>
        {badge}
      </div>
      {subtitle && (
        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words leading-snug">
          {subtitle}
        </p>
      )}
    </div>
    <button
      type="button"
      onClick={onClose}
      aria-label="Close drawer"
      className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
    >
      <X className="w-4 h-4" />
    </button>
  </div>
);

/* ──────────────────────────────────────────────────────────────────────────
 * 1. PRODUCT INSPECTOR DRAWER (Overview + Uncapped Ledger)
 * ────────────────────────────────────────────────────────────────────────── */
interface ProductInspectorDrawerProps {
  product: SalonProduct;
  movements: SalonStockMovementRecord[];
  movementsLoading: boolean;
  onOrderQty: number;
  onClose: () => void;
  onEdit: (product: SalonProduct) => void;
  onAdjustStock: (product: SalonProduct) => void;
  onCreatePo: (product: SalonProduct) => void;
  onSellInPos?: (product: SalonProduct) => void;
  onDelete: (product: SalonProduct, anchorEl?: HTMLElement | null) => void;
}

export const ProductInspectorDrawer: React.FC<ProductInspectorDrawerProps> = ({
  product,
  movements,
  movementsLoading,
  onOrderQty,
  onClose,
  onEdit,
  onAdjustStock,
  onCreatePo,
  onSellInPos,
  onDelete,
}) => {
  const [tab, setTab] = useState<'overview' | 'ledger'>('overview');
  const isRetail = product.category === 'Retail';
  const stockMeta = getStockVisualMeta(product.stockLevel, product.lowStockThreshold, product.parLevel);
  const expiryMeta = getExpiryMeta(product.expiryDate);
  const unitMargin = isRetail ? Math.max(0, product.price - product.costPrice) : 0;
  const marginPct =
    isRetail && product.price > 0
      ? Math.round(((product.price - product.costPrice) / product.price) * 100)
      : 0;

  return (
    <div className="flex flex-col flex-initial h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={product.name}
        subtitle={`${product.brand || 'Unbranded'} · ${product.subCategory || (isRetail ? 'Retail' : 'Backbar')} · SKU ${product.sku}`}
        badge={
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${stockMeta.badgeCls}`}>
            {stockMeta.label}
          </span>
        }
        onClose={onClose}
      />

      {/* Segmented Inspector Sub-Tabs */}
      <div className="shrink-0 px-4 pt-1 pb-2.5">
        <SalonSegmentedControl<'overview' | 'ledger'>
          layoutId={`inv-product-inspector-${product._id}`}
          ariaLabel="Product inspector sections"
          compact={false}
          equalWidth={true}
          className="w-full"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview' },
            {
              value: 'ledger',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>Stock Ledger</span>
                  <span className="tabular-nums text-[10.5px] opacity-75">({movements.length})</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-2 space-y-3">
        {tab === 'overview' ? (
          <>
            {/* Stock & Par Meter Card */}
            <div className={CARD_CLS}>
              <div className="flex items-end justify-between gap-2 mb-2">
                <div>
                  <span className="text-xs text-slate-500 dark:text-zinc-400">On-Hand Stock</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className={`text-2xl font-semibold tabular-nums ${stockMeta.textCls}`}>
                      {product.stockLevel}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-zinc-400">
                      {product.unitOfMeasure || 'pcs'}
                    </span>
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500 dark:text-zinc-400 tabular-nums space-y-0.5">
                  <div>
                    Reorder limit:{' '}
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      {product.lowStockThreshold}
                    </span>
                  </div>
                  <div>
                    Par level:{' '}
                    <span className="font-medium text-slate-800 dark:text-zinc-200">
                      {stockMeta.par}
                    </span>
                  </div>
                </div>
              </div>
              <div className="h-2 rounded-full bg-slate-200/80 dark:bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${stockMeta.barCls}`}
                  style={{ width: `${stockMeta.fillPct}%` }}
                />
              </div>
              {onOrderQty > 0 && (
                <div className="mt-2.5 flex items-center justify-between text-xs text-teal-700 dark:text-teal-300 bg-teal-50/80 dark:bg-teal-500/10 border border-teal-200/70 dark:border-teal-500/20 rounded-xl px-2.5 py-1.5">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Truck className="w-3.5 h-3.5" />
                    On open purchase orders
                  </span>
                  <span className="font-semibold tabular-nums">+{onOrderQty} units</span>
                </div>
              )}
            </div>

            {/* Pricing & Margin */}
            <div className={CARD_CLS}>
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2.5">
                Valuation & Tax
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <div className="text-slate-500 dark:text-zinc-400">Weighted Avg Cost</div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {formatInr(product.costPrice)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-zinc-400">
                    {isRetail ? 'Retail MRP' : 'Channel'}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                    {isRetail ? formatInr(product.price) : 'Backbar Supply'}
                  </div>
                </div>
                {isRetail && (
                  <>
                    <div>
                      <div className="text-slate-500 dark:text-zinc-400">Unit Margin</div>
                      <div className="font-medium text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                        {formatInr(unitMargin)} ({marginPct}%)
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-zinc-400">Staff Commission</div>
                      <div className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
                        {product.commissionRate ?? 0}%
                      </div>
                    </div>
                  </>
                )}
                <div>
                  <div className="text-slate-500 dark:text-zinc-400">On-Hand Cost Value</div>
                  <div className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
                    {formatInr(product.stockLevel * product.costPrice)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-zinc-400">GST / HSN</div>
                  <div className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
                    {product.gstRate ?? 18}% · {product.hsnCode || '3305'}
                  </div>
                </div>
              </div>
            </div>

            {/* Sourcing, Batch & Expiry */}
            <div className={CARD_CLS}>
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-2.5">
                Sourcing & Batch Details
              </div>
              <dl className="space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-zinc-400">Supplier</dt>
                  <dd className="font-medium text-slate-800 dark:text-zinc-200 text-right">
                    {product.supplierName || 'Not assigned'}
                  </dd>
                </div>
                {product.barcode && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-zinc-400">Barcode</dt>
                    <dd className="font-mono text-slate-800 dark:text-zinc-200 tabular-nums">
                      {product.barcode}
                    </dd>
                  </div>
                )}
                {product.volume && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-zinc-400">Pack Size</dt>
                    <dd className="font-medium text-slate-800 dark:text-zinc-200">{product.volume}</dd>
                  </div>
                )}
                {product.batchNumber && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-slate-500 dark:text-zinc-400">Batch Number</dt>
                    <dd className="font-mono text-slate-800 dark:text-zinc-200">{product.batchNumber}</dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-zinc-400">Expiry Date</dt>
                  <dd>
                    {expiryMeta ? (
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${expiryMeta.cls}`}>
                        {expiryMeta.label}
                      </span>
                    ) : (
                      <span className="text-slate-400 dark:text-zinc-500">Not tracked</span>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-zinc-400">Last Restocked</dt>
                  <dd className="text-slate-700 dark:text-zinc-300 tabular-nums">
                    {formatShortDate(product.lastRestockedAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500 dark:text-zinc-400">Last Audited</dt>
                  <dd className="text-slate-700 dark:text-zinc-300 tabular-nums">
                    {formatShortDate(product.lastAuditedAt)}
                  </dd>
                </div>
              </dl>
              {product.description && (
                <div className="mt-3 pt-2.5 border-t border-slate-200/70 dark:border-white/10 text-xs text-slate-600 dark:text-zinc-300">
                  {product.description}
                </div>
              )}
            </div>
          </>
        ) : (
          <div className="space-y-2">
            {movementsLoading ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                Loading stock ledger
              </div>
            ) : movements.length === 0 ? (
              <div className={`${CARD_CLS} text-center py-8`}>
                <History className="w-6 h-6 text-slate-400 dark:text-zinc-500 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">No ledger movements yet</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  POS sales, GRN receipts, backbar logs, and audits appear here.
                </p>
              </div>
            ) : (
              movements.map((m) => {
                const meta = getMovementTypeMeta(m.type);
                const isPos = m.delta >= 0;
                return (
                  <div key={m._id} className={`${CARD_CLS} !p-3`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <p className="text-xs text-slate-700 dark:text-zinc-200 mt-1.5 leading-snug">
                          {m.reason || 'Stock movement'}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <span
                          className={`text-sm font-semibold ${
                            isPos ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {isPos ? `+${m.delta}` : m.delta}
                        </span>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {m.previousStock} → {m.newStock}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 pt-2 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span>{m.staffName || m.performedBy || 'Staff'}</span>
                      <span>{formatDateTime(m.createdAt)}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Action Footer */}
      <div className="shrink-0 px-4 pt-2 pb-3.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onAdjustStock(product)}
            className="min-h-[40px] md:min-h-0 md:h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Adjust Stock
          </button>
          <button
            type="button"
            onClick={() => onCreatePo(product)}
            className="min-h-[40px] md:min-h-0 md:h-9 px-3 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Truck className="w-3.5 h-3.5" />
            Order Stock
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="flex-1 min-h-[38px] md:min-h-0 md:h-8 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
            Edit
          </button>
          {isRetail && onSellInPos && (
            <button
              type="button"
              disabled={product.stockLevel <= 0}
              onClick={() => onSellInPos(product)}
              className="flex-1 min-h-[38px] md:min-h-0 md:h-8 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.05] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Sell in POS
            </button>
          )}
          <button
            type="button"
            onClick={(e) => onDelete(product, e.currentTarget)}
            aria-label="Remove product"
            className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 rounded-xl bg-rose-50/85 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center transition shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 2. PRODUCT ADD / EDIT FORM DRAWER (Zero hardcoded fake defaults)
 * ────────────────────────────────────────────────────────────────────────── */
export interface ProductFormPayload {
  name: string;
  brand: string;
  category: 'Retail' | 'Professional_Supply';
  subCategory: string;
  sku: string;
  barcode?: string;
  costPrice: number;
  price: number;
  commissionRate: number;
  hsnCode: string;
  gstRate: number;
  taxInclusive: boolean;
  unitOfMeasure: SalonProduct['unitOfMeasure'];
  volume?: string;
  stockLevel?: number;
  lowStockThreshold: number;
  parLevel: number;
  supplierId?: string;
  supplierName?: string;
  batchNumber?: string;
  expiryDate?: string;
  description?: string;
}

interface ProductFormDrawerProps {
  mode: 'create' | 'edit';
  initialProduct?: SalonProduct | null;
  categories: string[];
  suppliers: SalonSupplier[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ProductFormPayload) => Promise<void>;
}

export const ProductFormDrawer: React.FC<ProductFormDrawerProps> = ({
  mode,
  initialProduct,
  categories,
  suppliers,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(initialProduct?.name || '');
  const [brand, setBrand] = useState(initialProduct?.brand || '');
  const [subCategory, setSubCategory] = useState(
    initialProduct?.subCategory || categories[0] || 'Hair Care'
  );
  const [sku, setSku] = useState(initialProduct?.sku || '');
  const [barcode, setBarcode] = useState(initialProduct?.barcode || '');
  const [channel, setChannel] = useState<'Retail' | 'Professional_Supply'>(
    initialProduct?.category || 'Retail'
  );
  const [costPrice, setCostPrice] = useState(
    initialProduct ? String(initialProduct.costPrice) : ''
  );
  const [price, setPrice] = useState(
    initialProduct && initialProduct.category === 'Retail' ? String(initialProduct.price) : ''
  );
  const [commissionRate, setCommissionRate] = useState(
    initialProduct ? String(initialProduct.commissionRate ?? 10) : '10'
  );
  const [hsnCode, setHsnCode] = useState(initialProduct?.hsnCode || '3305');
  const [gstRate, setGstRate] = useState(String(initialProduct?.gstRate ?? 18));
  const [taxInclusive, setTaxInclusive] = useState(initialProduct?.taxInclusive ?? true);
  const [unitOfMeasure, setUnitOfMeasure] = useState<SalonProduct['unitOfMeasure']>(
    initialProduct?.unitOfMeasure || 'pcs'
  );
  const [volume, setVolume] = useState(initialProduct?.volume || '');
  const [openingStock, setOpeningStock] = useState(
    mode === 'create' ? '0' : String(initialProduct?.stockLevel ?? 0)
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    initialProduct ? String(initialProduct.lowStockThreshold) : '5'
  );
  const [parLevel, setParLevel] = useState(
    initialProduct
      ? String(initialProduct.parLevel ?? Math.max(10, (initialProduct.lowStockThreshold || 5) * 3))
      : '15'
  );
  const [supplierId, setSupplierId] = useState(initialProduct?.supplierId || '');
  const [supplierName, setSupplierName] = useState(initialProduct?.supplierName || '');
  const [batchNumber, setBatchNumber] = useState(initialProduct?.batchNumber || '');
  const [expiryDate, setExpiryDate] = useState(
    initialProduct?.expiryDate ? initialProduct.expiryDate.slice(0, 10) : ''
  );
  const [description, setDescription] = useState(initialProduct?.description || '');

  const handleSupplierSelect = useCallback(
    (id: string) => {
      setSupplierId(id);
      const match = suppliers.find((s) => s._id === id);
      if (match) setSupplierName(match.name);
      else if (!id) setSupplierName('');
    },
    [suppliers]
  );

  const handleFormSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsedCost = Math.max(0, Number(costPrice || 0));
    const parsedRetail = channel === 'Retail' ? Math.max(0, Number(price || 0)) : 0;
    const parsedLow = Math.max(0, Math.floor(Number(lowStockThreshold || 0)));
    const parsedPar = Math.max(parsedLow, Math.floor(Number(parLevel || parsedLow)));

    await onSubmit({
      name: name.trim(),
      brand: brand.trim(),
      category: channel,
      subCategory,
      sku: sku.trim().toUpperCase(),
      barcode: barcode.trim() || undefined,
      costPrice: parsedCost,
      price: parsedRetail,
      commissionRate:
        channel === 'Retail' ? Math.min(100, Math.max(0, Number(commissionRate || 0))) : 0,
      hsnCode: hsnCode.trim() || '3305',
      gstRate: Number(gstRate || 18),
      taxInclusive,
      unitOfMeasure: unitOfMeasure || 'pcs',
      volume: volume.trim() || undefined,
      ...(mode === 'create'
        ? { stockLevel: Math.max(0, Math.floor(Number(openingStock || 0))) }
        : {}),
      lowStockThreshold: parsedLow,
      parLevel: parsedPar,
      supplierId: supplierId || undefined,
      supplierName: supplierName.trim() || undefined,
      batchNumber: batchNumber.trim() || undefined,
      expiryDate: expiryDate || undefined,
      description: description.trim() || undefined,
    });
  };

  const blocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'channel',
        content: (
          <div>
            <label className={LABEL_CLS}>Channel</label>
            <SalonSegmentedControl<'Retail' | 'Professional_Supply'>
              layoutId={`inv-sku-channel-${mode}-${initialProduct?._id || 'new'}`}
              ariaLabel="Product channel"
              compact={false}
              equalWidth={true}
              className="w-full"
              value={channel}
              onChange={setChannel}
              options={[
                {
                  value: 'Retail',
                  ariaLabel: 'Retail',
                  label: (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>Retail</span>
                    </span>
                  ),
                },
                {
                  value: 'Professional_Supply',
                  ariaLabel: 'Backbar',
                  label: (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                      <span>Backbar</span>
                    </span>
                  ),
                },
              ]}
            />
          </div>
        ),
      },
      {
        id: 'sku-name',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="inv-sku-name">
              Product Name *
            </label>
            <input
              id="inv-sku-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Repairing Argan Serum"
              className={INPUT_CLS}
            />
          </div>
        ),
      },
      {
        id: 'sku-brand-category',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-sku-brand">
                Brand
              </label>
              <input
                id="inv-sku-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. L'Oreal"
                className={INPUT_CLS}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Category</label>
              <SalonSelect
                value={subCategory}
                onValueChange={setSubCategory}
                className={INPUT_CLS}
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'sku-code-barcode',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-sku-code">
                SKU Code
              </label>
              <input
                id="inv-sku-code"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="Auto if blank"
                className={`${INPUT_CLS} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-sku-barcode">
                Barcode / EAN
              </label>
              <input
                id="inv-sku-barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                placeholder="Optional EAN"
                className={`${INPUT_CLS} font-mono placeholder:normal-case placeholder:font-sans`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sku-pricing-main',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-cost-price">
                Cost Price (₹) *
              </label>
              <input
                id="inv-cost-price"
                type="number"
                min="0"
                step="0.01"
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="0"
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            {channel === 'Retail' ? (
              <div className="min-w-0">
                <label className={LABEL_CLS} htmlFor="inv-retail-price">
                  Retail MRP (₹) *
                </label>
                <input
                  id="inv-retail-price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
            ) : (
              <div className="min-w-0">
                <label className={LABEL_CLS}>Unit of Measure</label>
                <SalonSelect
                  value={unitOfMeasure || 'pcs'}
                  onValueChange={(v) => setUnitOfMeasure(v as SalonProduct['unitOfMeasure'])}
                  className={INPUT_CLS}
                >
                  {UNIT_OF_MEASURE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </SalonSelect>
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'sku-tax-hsn',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-hsn">
                HSN Code
              </label>
              <input
                id="inv-hsn"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder="3305"
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>GST Rate</label>
              <SalonSelect
                value={gstRate}
                onValueChange={setGstRate}
                className={INPUT_CLS}
              >
                {GST_RATE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'sku-channel-extra',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            {channel === 'Retail' ? (
              <>
                <div className="min-w-0">
                  <label className={LABEL_CLS} htmlFor="inv-comm">
                    Staff Comm %
                  </label>
                  <input
                    id="inv-comm"
                    type="number"
                    min="0"
                    max="100"
                    value={commissionRate}
                    onChange={(e) => setCommissionRate(e.target.value)}
                    className={`${INPUT_CLS} tabular-nums`}
                  />
                </div>
                <div className="min-w-0">
                  <label className={LABEL_CLS}>Unit of Measure</label>
                  <SalonSelect
                    value={unitOfMeasure || 'pcs'}
                    onValueChange={(v) => setUnitOfMeasure(v as SalonProduct['unitOfMeasure'])}
                    className={INPUT_CLS}
                  >
                    {UNIT_OF_MEASURE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </SalonSelect>
                </div>
              </>
            ) : (
              <>
                <div className="min-w-0">
                  <label className={LABEL_CLS} htmlFor="inv-vol-b">
                    Pack Size
                  </label>
                  <input
                    id="inv-vol-b"
                    value={volume}
                    onChange={(e) => setVolume(e.target.value)}
                    placeholder="e.g. 1000 ml"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="min-w-0">
                  <label className={LABEL_CLS} htmlFor="inv-opening-backbar">
                    Opening Qty
                  </label>
                  {mode === 'create' ? (
                    <input
                      id="inv-opening-backbar"
                      type="number"
                      min="0"
                      value={openingStock}
                      onChange={(e) => setOpeningStock(e.target.value)}
                      className={`${INPUT_CLS} tabular-nums`}
                    />
                  ) : (
                    <div className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 flex items-center text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                      {initialProduct?.stockLevel ?? 0} {unitOfMeasure || 'pcs'}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ),
      },
      ...(channel === 'Retail'
        ? [
            {
              id: 'sku-retail-stock-pack',
              content: (
                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className={LABEL_CLS} htmlFor="inv-vol-r">
                      Pack Size
                    </label>
                    <input
                      id="inv-vol-r"
                      value={volume}
                      onChange={(e) => setVolume(e.target.value)}
                      placeholder="e.g. 250 ml"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={LABEL_CLS} htmlFor="inv-opening-qty">
                      {mode === 'create' ? 'Opening Qty' : 'Current Stock'}
                    </label>
                    {mode === 'create' ? (
                      <input
                        id="inv-opening-qty"
                        type="number"
                        min="0"
                        value={openingStock}
                        onChange={(e) => setOpeningStock(e.target.value)}
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    ) : (
                      <div className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 flex items-center text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                        {initialProduct?.stockLevel ?? 0} {unitOfMeasure || 'pcs'}
                      </div>
                    )}
                  </div>
                </div>
              ),
            },
          ]
        : []),
      {
        id: 'sku-thresholds',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-low-limit">
                Reorder Point
              </label>
              <input
                id="inv-low-limit"
                type="number"
                min="0"
                value={lowStockThreshold}
                onChange={(e) => setLowStockThreshold(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-par-level">
                Par Level
              </label>
              <input
                id="inv-par-level"
                type="number"
                min="0"
                value={parLevel}
                onChange={(e) => setParLevel(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sku-supplier',
        content: (
          <div>
            <label className={LABEL_CLS}>Preferred Supplier</label>
            <SalonSelect
              value={supplierId}
              onValueChange={handleSupplierSelect}
              className={INPUT_CLS}
            >
              <option value="">No supplier assigned</option>
              {suppliers.map((sup) => (
                <option key={sup._id} value={sup._id}>{sup.name}</option>
              ))}
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'sku-batch-expiry',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-batch">
                Batch / Lot #
              </label>
              <input
                id="inv-batch"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="Optional"
                className={`${INPUT_CLS} font-mono placeholder:normal-case placeholder:font-sans`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Expiry Date</label>
              <SalonDatePicker
                value={expiryDate}
                onValueChange={setExpiryDate}
                placeholder="Select date"
                className={INPUT_CLS}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sku-tax-switch',
        content: (
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                Tax-inclusive pricing
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                MRP includes GST for POS billing
              </div>
            </div>
            <TahoeSwitch
              checked={taxInclusive}
              onChange={setTaxInclusive}
              label="Tax-inclusive pricing"
            />
          </div>
        ),
      },
      {
        id: 'sku-notes',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="inv-notes">
              Internal Notes
            </label>
            <textarea
              id="inv-notes"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Shelf location or handling notes"
              className={TEXTAREA_CLS}
            />
          </div>
        ),
      },
    ],
    [
      barcode,
      batchNumber,
      brand,
      categories,
      channel,
      commissionRate,
      costPrice,
      description,
      expiryDate,
      gstRate,
      handleSupplierSelect,
      hsnCode,
      initialProduct?._id,
      initialProduct?.stockLevel,
      lowStockThreshold,
      mode,
      name,
      openingStock,
      parLevel,
      price,
      sku,
      subCategory,
      supplierId,
      suppliers,
      taxInclusive,
      unitOfMeasure,
      volume,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={mode === 'create' ? 'Add Product SKU' : 'Edit Product SKU'}
        subtitle={mode === 'create' ? 'Add a retail or backbar item to this branch' : initialProduct?.sku}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`${mode}-${initialProduct?._id || 'new'}`}
        onSubmit={handleFormSubmit}
        onCancel={onClose}
        submitLabel={mode === 'create' ? 'Add Product' : 'Save Changes'}
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 3. STOCK ADJUSTMENT DRAWER (Matches PATCH /api/salon/products/:id/stock)
 * ────────────────────────────────────────────────────────────────────────── */
export interface StockAdjustPayload {
  delta?: number;
  newStockLevel?: number;
  reason: string;
  unitCost?: number;
  batchNumber?: string;
  expiryDate?: string;
  recordExpense?: boolean;
  paymentMethod?: PoPaymentMethod;
}

interface StockAdjustDrawerProps {
  product: SalonProduct;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: StockAdjustPayload) => Promise<void>;
}

export const StockAdjustDrawer: React.FC<StockAdjustDrawerProps> = ({
  product,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [mode, setMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [qtyInput, setQtyInput] = useState('1');
  const [reason, setReason] = useState('Supplier stock delivery');
  const [unitCost, setUnitCost] = useState(String(product.costPrice || 0));
  const [batchNumber, setBatchNumber] = useState(product.batchNumber || '');
  const [expiryDate, setExpiryDate] = useState(product.expiryDate ? product.expiryDate.slice(0, 10) : '');
  const [recordExpense, setRecordExpense] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PoPaymentMethod>('upi');
  const [localError, setLocalError] = useState<string | null>(null);

  const parsedNum = Math.max(0, Math.floor(Number(qtyInput || 0)));
  const computedDelta =
    mode === 'add'
      ? parsedNum
      : mode === 'deduct'
      ? -Math.min(parsedNum, product.stockLevel)
      : parsedNum - product.stockLevel;
  const projectedStock = Math.max(0, product.stockLevel + computedDelta);

  const handleModeSwitch = useCallback(
    (nextMode: 'add' | 'deduct' | 'set') => {
      setMode(nextMode);
      setLocalError(null);
      if (nextMode === 'add') {
        setQtyInput('1');
        setReason('Supplier stock delivery');
      } else if (nextMode === 'deduct') {
        setQtyInput('1');
        setReason('Manual stock deduction');
        setRecordExpense(false);
      } else {
        setQtyInput(String(product.stockLevel));
        setReason('Manual shelf count correction');
        setRecordExpense(false);
      }
    },
    [product.stockLevel]
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (computedDelta === 0) {
      setLocalError('Stock change must be non-zero to record a ledger adjustment.');
      return;
    }
    setLocalError(null);
    await onSubmit({
      ...(mode === 'set' ? { newStockLevel: parsedNum } : { delta: computedDelta }),
      reason: reason.trim() || 'Manual adjustment',
      unitCost: mode === 'add' ? Math.max(0, Number(unitCost || product.costPrice || 0)) : undefined,
      batchNumber: batchNumber.trim() || undefined,
      expiryDate: expiryDate || undefined,
      recordExpense: mode === 'add' && recordExpense,
      paymentMethod,
    });
  };

  const blocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'adj-summary',
        content: (
          <div className={`${CARD_CLS} flex items-center justify-between gap-3`}>
            <div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Current Stock</div>
              <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                {product.stockLevel} {product.unitOfMeasure || 'pcs'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">Projected</div>
              <div
                className={`text-base font-semibold tabular-nums mt-0.5 ${
                  computedDelta > 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : computedDelta < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                {projectedStock} {product.unitOfMeasure || 'pcs'}
              </div>
            </div>
          </div>
        ),
      },
      {
        id: 'adj-mode',
        content: (
          <div>
            <label className={LABEL_CLS}>Adjustment Action</label>
            <SalonSegmentedControl<'add' | 'deduct' | 'set'>
              layoutId={`inv-stock-adjust-${product._id}`}
              ariaLabel="Stock adjustment mode"
              compact={false}
              equalWidth={true}
              className="w-full"
              value={mode}
              onChange={handleModeSwitch}
              options={[
                { value: 'add', label: 'Receive (+)' },
                { value: 'deduct', label: 'Deduct (-)' },
                { value: 'set', label: 'Set Count' },
              ]}
            />
          </div>
        ),
      },
      {
        id: 'adj-qty-cost',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="adj-qty">
                {mode === 'set' ? 'Counted On-Hand *' : 'Quantity *'}
              </label>
              <input
                id="adj-qty"
                type="number"
                min={mode === 'set' ? 0 : 1}
                required
                value={qtyInput}
                onChange={(e) => {
                  setQtyInput(e.target.value);
                  setLocalError(null);
                }}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            {mode === 'add' ? (
              <div className="min-w-0">
                <label className={LABEL_CLS} htmlFor="adj-unit-cost">Unit Cost (₹)</label>
                <input
                  id="adj-unit-cost"
                  type="number"
                  min="0"
                  step="0.01"
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                  className={`${INPUT_CLS} tabular-nums`}
                />
              </div>
            ) : (
              <div className="min-w-0">
                <label className={LABEL_CLS}>Net Change</label>
                <div className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 flex items-center text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                  {computedDelta > 0 ? `+${computedDelta}` : computedDelta}
                </div>
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'adj-reason',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="adj-reason">
              Reason *
            </label>
            <input
              id="adj-reason"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for stock ledger"
              className={INPUT_CLS}
            />
          </div>
        ),
      },
      ...(mode === 'add'
        ? [
            {
              id: 'adj-batch-expiry',
              content: (
                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
                  <div className="min-w-0">
                    <label className={LABEL_CLS} htmlFor="adj-batch">Batch #</label>
                    <input
                      id="adj-batch"
                      value={batchNumber}
                      onChange={(e) => setBatchNumber(e.target.value)}
                      placeholder="Optional"
                      className={`${INPUT_CLS} font-mono placeholder:normal-case placeholder:font-sans`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className={LABEL_CLS}>Expiry Date</label>
                    <SalonDatePicker
                      value={expiryDate}
                      onValueChange={setExpiryDate}
                      placeholder="Optional"
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'adj-expense',
              content: (
                <div className={`${CARD_CLS} space-y-2.5`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-800 dark:text-zinc-100">
                        Record Expense Entry
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                        Log {formatInr(Math.max(0, parsedNum * Number(unitCost || 0)))} in Salon Expenses
                      </div>
                    </div>
                    <TahoeSwitch
                      checked={recordExpense}
                      onChange={setRecordExpense}
                      label="Record Expense Entry"
                    />
                  </div>
                  {recordExpense && (
                    <div>
                      <label className={LABEL_CLS}>Payment Method</label>
                      <SalonSelect
                        value={paymentMethod}
                        onValueChange={(v) => setPaymentMethod(v as PoPaymentMethod)}
                        className={INPUT_CLS}
                      >
                        <option value="upi">UPI</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="cash">Cash</option>
                        <option value="card">Card</option>
                        <option value="petty_cash">Petty Cash</option>
                      </SalonSelect>
                    </div>
                  )}
                </div>
              ),
            },
          ]
        : []),
    ],
    [
      batchNumber,
      computedDelta,
      expiryDate,
      handleModeSwitch,
      mode,
      parsedNum,
      paymentMethod,
      product._id,
      product.stockLevel,
      product.unitOfMeasure,
      projectedStock,
      qtyInput,
      reason,
      recordExpense,
      unitCost,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Adjust Stock"
        subtitle={`${product.name} · ${product.sku}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`adj-${product._id}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Confirm"
        submitDisabled={computedDelta === 0}
        isSubmitting={isSubmitting}
        topBanner={localError ? <div className={AMBER_BANNER_CLS}>{localError}</div> : undefined}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 4. PURCHASE ORDER CREATE FORM DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface PoDraftLine {
  productId: string;
  productName: string;
  sku: string;
  orderedQty: number;
  unitCost: number;
  gstRate: number;
}

export interface CreatePoPayload {
  supplierId?: string;
  supplierName: string;
  status: 'draft' | 'ordered';
  expectedDeliveryDate?: string;
  paymentMethod: PoPaymentMethod;
  paymentStatus: PoPaymentStatus;
  notes?: string;
  items: PoDraftLine[];
}

interface PurchaseOrderFormDrawerProps {
  products: SalonProduct[];
  suppliers: SalonSupplier[];
  onOrderMap: Record<string, number>;
  initialSupplierId?: string;
  initialProducts?: SalonProduct[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: CreatePoPayload) => Promise<void>;
}

export const PurchaseOrderFormDrawer: React.FC<PurchaseOrderFormDrawerProps> = ({
  products,
  suppliers,
  onOrderMap,
  initialSupplierId,
  initialProducts,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const defaultSupplier = suppliers.find((s) => s._id === initialSupplierId) || suppliers[0];
  const [supplierId, setSupplierId] = useState(defaultSupplier?._id || '');
  const [supplierName, setSupplierName] = useState(
    defaultSupplier?.name || initialProducts?.[0]?.supplierName || ''
  );
  const [status, setStatus] = useState<'draft' | 'ordered'>('ordered');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PoPaymentMethod>('bank_transfer');
  const [notes, setNotes] = useState('');
  const [pickerProductId, setPickerProductId] = useState('');
  const [lines, setLines] = useState<PoDraftLine[]>(() => {
    const seed = initialProducts && initialProducts.length > 0 ? initialProducts : [];
    return seed.map((p) => ({
      productId: p._id,
      productName: p.name,
      sku: p.sku,
      orderedQty: getSuggestedOrderQty(p, onOrderMap[p._id] || 0),
      unitCost: p.costPrice || 0,
      gstRate: p.gstRate ?? 18,
    }));
  });
  const [lineError, setLineError] = useState<string | null>(null);

  const handleAddLine = useCallback(
    (pid: string) => {
      setPickerProductId('');
      const p = products.find((item) => item._id === pid);
      if (!p) return;
      setLineError(null);
      setLines((prev) => {
        if (prev.some((l) => l.productId === p._id)) return prev;
        return [
          ...prev,
          {
            productId: p._id,
            productName: p.name,
            sku: p.sku,
            orderedQty: getSuggestedOrderQty(p, onOrderMap[p._id] || 0),
            unitCost: p.costPrice || 0,
            gstRate: p.gstRate ?? 18,
          },
        ];
      });
    },
    [products, onOrderMap]
  );

  const totals = useMemo(() => {
    let subtotal = 0;
    let taxAmount = 0;
    for (const l of lines) {
      const lineSub = l.orderedQty * l.unitCost;
      subtotal += lineSub;
      taxAmount += (lineSub * l.gstRate) / 100;
    }
    return { subtotal, taxAmount, total: subtotal + taxAmount };
  }, [lines]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supplierName.trim()) {
      setLineError('Select or enter a supplier name.');
      return;
    }
    if (lines.length === 0) {
      setLineError('Add at least one SKU to the purchase order.');
      return;
    }
    setLineError(null);
    await onSubmit({
      supplierId: supplierId || undefined,
      supplierName: supplierName.trim(),
      status,
      expectedDeliveryDate: expectedDeliveryDate || undefined,
      paymentMethod,
      paymentStatus: 'pending',
      notes: notes.trim() || undefined,
      items: lines,
    });
  };

  const availableProducts = products.filter((p) => !lines.some((l) => l.productId === p._id));

  const blocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'po-supplier',
        content: (
          <div>
            <label className={LABEL_CLS}>
              Supplier *
            </label>
            {suppliers.length > 0 ? (
              <SalonSelect
                value={supplierId}
                onValueChange={(id) => {
                  setSupplierId(id);
                  const s = suppliers.find((item) => item._id === id);
                  if (s) setSupplierName(s.name);
                }}
                className={INPUT_CLS}
              >
                <option value="">Custom supplier name</option>
                {suppliers.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </SalonSelect>
            ) : null}
            {!supplierId && (
              <input
                required
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Enter supplier or distributor"
                className={`${INPUT_CLS} ${suppliers.length > 0 ? 'mt-2' : ''}`}
              />
            )}
          </div>
        ),
      },
      {
        id: 'po-status-eta',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS}>Initial Status</label>
              <SalonSelect
                value={status}
                onValueChange={(v) => setStatus(v as 'draft' | 'ordered')}
                className={INPUT_CLS}
              >
                <option value="ordered">Ordered (Sent)</option>
                <option value="draft">Draft PO</option>
              </SalonSelect>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Expected Delivery</label>
              <SalonDatePicker
                value={expectedDeliveryDate}
                onValueChange={setExpectedDeliveryDate}
                placeholder="Select ETA"
                className={INPUT_CLS}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'po-payment',
        content: (
          <div>
            <label className={LABEL_CLS}>Payment Mode</label>
            <SalonSelect
              value={paymentMethod}
              onValueChange={(v) => setPaymentMethod(v as PoPaymentMethod)}
              className={INPUT_CLS}
            >
              <option value="bank_transfer">Bank Transfer</option>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
              <option value="petty_cash">Petty Cash</option>
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'po-notes',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="po-notes">Order Notes</label>
            <textarea
              id="po-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery instructions or reference"
              className={TEXTAREA_CLS}
            />
          </div>
        ),
      },
      {
        id: 'po-picker',
        content: (
          <div>
            <label className={LABEL_CLS}>Add SKU to Order</label>
            <SalonSelect
              value={pickerProductId}
              onValueChange={handleAddLine}
              className={INPUT_CLS}
            >
              <option value="">Choose a product to add</option>
              {availableProducts.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.stockLevel} in stock)
                </option>
              ))}
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'po-lines',
        content: (
          <div className="space-y-2.5">
            {lines.length === 0 ? (
              <div className={`${CARD_CLS} text-center py-5`}>
                <Package className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Select products above to build this purchase order.
                </p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[210px] overflow-y-auto overscroll-contain scrollbar-none">
                {lines.map((line, idx) => (
                  <div key={line.productId} className={`${CARD_CLS} !p-2.5 space-y-2`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-white leading-snug">
                          {line.productName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                          {line.sku}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                        className="tahoe-touch-target relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                        aria-label="Remove line"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div className="min-w-0">
                        <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Qty</label>
                        <input
                          type="number"
                          min="1"
                          value={line.orderedQty}
                          onChange={(e) => {
                            const val = Math.max(1, Math.floor(Number(e.target.value || 1)));
                            setLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, orderedQty: val } : item))
                            );
                          }}
                          className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 tabular-nums`}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Unit ₹</label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={line.unitCost}
                          onChange={(e) => {
                            const val = Math.max(0, Number(e.target.value || 0));
                            setLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, unitCost: val } : item))
                            );
                          }}
                          className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 tabular-nums`}
                        />
                      </div>
                      <div className="min-w-0">
                        <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">GST %</label>
                        <input
                          type="number"
                          min="0"
                          max="28"
                          value={line.gstRate}
                          onChange={(e) => {
                            const val = Math.min(28, Math.max(0, Number(e.target.value || 0)));
                            setLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, gstRate: val } : item))
                            );
                          }}
                          className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className={`${CARD_CLS} !p-3 space-y-1 text-xs tabular-nums`}>
              <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                <span>Subtotal</span>
                <span>{formatInr(totals.subtotal)}</span>
              </div>
              <div className="flex justify-between text-slate-500 dark:text-zinc-400">
                <span>Estimated Tax</span>
                <span>{formatInr(totals.taxAmount)}</span>
              </div>
              <div className="flex justify-between font-semibold text-slate-900 dark:text-white pt-1 border-t border-slate-200/70 dark:border-white/10">
                <span>Total Order Value</span>
                <span>{formatInr(totals.total)}</span>
              </div>
            </div>
          </div>
        ),
      },
    ],
    [
      availableProducts,
      expectedDeliveryDate,
      handleAddLine,
      lines,
      notes,
      paymentMethod,
      pickerProductId,
      status,
      supplierId,
      supplierName,
      suppliers,
      totals,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="New Purchase Order"
        subtitle="Generate a vendor order with par-level quantities"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`po-new-${initialSupplierId || 'none'}-${initialProducts?.length || 0}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={status === 'draft' ? 'Save Draft PO' : 'Create PO'}
        isSubmitting={isSubmitting}
        topBanner={lineError ? <div className={AMBER_BANNER_CLS}>{lineError}</div> : undefined}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 5. PURCHASE ORDER INSPECTOR + GRN RECEIVING DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
export interface GrnReceivePayload {
  items: Array<{
    productId: string;
    receivedQty: number;
    damagedQty: number;
    unitCost: number;
    batchNumber?: string;
    expiryDate?: string;
  }>;
  paymentMethod: PoPaymentMethod;
  paymentStatus: PoPaymentStatus;
  vendorInvoiceNumber?: string;
}

interface PurchaseOrderInspectorDrawerProps {
  order: SalonPurchaseOrder;
  isSubmitting: boolean;
  onClose: () => void;
  onUpdateStatus: (orderId: string, status: 'ordered' | 'cancelled') => Promise<void>;
  onReceiveGrn: (orderId: string, payload: GrnReceivePayload) => Promise<void>;
  initialReceiveMode?: boolean;
}

export const PurchaseOrderInspectorDrawer: React.FC<PurchaseOrderInspectorDrawerProps> = ({
  order,
  isSubmitting,
  onClose,
  onUpdateStatus,
  onReceiveGrn,
  initialReceiveMode = false,
}) => {
  const canReceive = order.status !== 'received' && order.status !== 'cancelled';
  const [receiveMode, setReceiveMode] = useState(initialReceiveMode && canReceive);
  const [paymentMethod, setPaymentMethod] = useState<PoPaymentMethod>(
    order.paymentMethod || 'bank_transfer'
  );
  const [paymentStatus, setPaymentStatus] = useState<PoPaymentStatus>('paid');
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('');
  const [grnLines, setGrnLines] = useState(() =>
    order.items.map((item) => {
      const remaining = Math.max(0, item.orderedQty - (item.receivedQty || 0));
      return {
        productId: item.productId,
        productName: item.productName,
        sku: item.sku,
        orderedQty: item.orderedQty,
        alreadyReceived: item.receivedQty || 0,
        receivedQty: remaining,
        damagedQty: 0,
        unitCost: item.unitCost,
        batchNumber: item.batchNumber || '',
        expiryDate: item.expiryDate ? item.expiryDate.slice(0, 10) : '',
      };
    })
  );

  const currentOrderSyncKey = `${order._id}-${order.status}-${initialReceiveMode ? '1' : '0'}`;
  const [prevOrderSyncKey, setPrevOrderSyncKey] = useState(currentOrderSyncKey);
  if (prevOrderSyncKey !== currentOrderSyncKey) {
    setPrevOrderSyncKey(currentOrderSyncKey);
    setReceiveMode(initialReceiveMode && order.status !== 'received' && order.status !== 'cancelled');
    setGrnLines(
      order.items.map((item) => {
        const remaining = Math.max(0, item.orderedQty - (item.receivedQty || 0));
        return {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          orderedQty: item.orderedQty,
          alreadyReceived: item.receivedQty || 0,
          receivedQty: remaining,
          damagedQty: 0,
          unitCost: item.unitCost,
          batchNumber: item.batchNumber || '',
          expiryDate: item.expiryDate ? item.expiryDate.slice(0, 10) : '',
        };
      })
    );
  }

  const statusMeta = getPoStatusMeta(order.status);

  const handleGrnSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const activeLines = grnLines
      .filter((l) => l.receivedQty > 0 || l.damagedQty > 0)
      .map((l) => ({
        productId: l.productId,
        receivedQty: l.receivedQty,
        damagedQty: l.damagedQty,
        unitCost: l.unitCost,
        batchNumber: l.batchNumber.trim() || undefined,
        expiryDate: l.expiryDate || undefined,
      }));
    if (activeLines.length === 0) return;
    await onReceiveGrn(order._id, {
      items: activeLines,
      paymentMethod,
      paymentStatus,
      vendorInvoiceNumber: vendorInvoiceNumber.trim() || undefined,
    });
  };

  if (receiveMode) {
    const grnBlocks: SalonPagedFormBlock[] = [
      {
        id: 'grn-intro',
        content: (
          <p className="text-xs text-slate-600 dark:text-zinc-300 leading-snug">
            Confirm actual units delivered. Receiving updates Weighted Average Cost and logs an expense.
          </p>
        ),
      },
      {
        id: 'grn-lines',
        content: (
          <div className="space-y-2 max-h-[250px] overflow-y-auto overscroll-contain scrollbar-none">
            {grnLines.map((line, idx) => (
              <div key={line.productId} className={`${CARD_CLS} !p-3 space-y-2`}>
                <div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {line.productName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    Ordered {line.orderedQty} · Prev received {line.alreadyReceived}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="min-w-0">
                    <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Good Qty</label>
                    <input
                      type="number"
                      min="0"
                      value={line.receivedQty}
                      onChange={(e) => {
                        const v = Math.max(0, Math.floor(Number(e.target.value || 0)));
                        setGrnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, receivedQty: v } : item))
                        );
                      }}
                      className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 tabular-nums`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Damaged</label>
                    <input
                      type="number"
                      min="0"
                      value={line.damagedQty}
                      onChange={(e) => {
                        const v = Math.max(0, Math.floor(Number(e.target.value || 0)));
                        setGrnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, damagedQty: v } : item))
                        );
                      }}
                      className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 tabular-nums`}
                    />
                  </div>
                  <div className="min-w-0">
                    <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Unit ₹</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={line.unitCost}
                      onChange={(e) => {
                        const v = Math.max(0, Number(e.target.value || 0));
                        setGrnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, unitCost: v } : item))
                        );
                      }}
                      className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 tabular-nums`}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2">
                  <input
                    value={line.batchNumber}
                    onChange={(e) =>
                      setGrnLines((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, batchNumber: e.target.value } : item))
                      )
                    }
                    placeholder="Batch #"
                    className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2 font-mono placeholder:normal-case placeholder:font-sans`}
                  />
                  <SalonDatePicker
                    value={line.expiryDate}
                    onValueChange={(val) =>
                      setGrnLines((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, expiryDate: val } : item))
                      )
                    }
                    placeholder="Expiry date"
                    className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px] !px-2`}
                  />
                </div>
              </div>
            ))}
          </div>
        ),
      },
      {
        id: 'grn-payment',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS}>Payment Mode</label>
              <SalonSelect
                value={paymentMethod}
                onValueChange={(v) => setPaymentMethod(v as PoPaymentMethod)}
                className={INPUT_CLS}
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="petty_cash">Petty Cash</option>
              </SalonSelect>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Payment Status</label>
              <SalonSelect
                value={paymentStatus}
                onValueChange={(v) => setPaymentStatus(v as PoPaymentStatus)}
                className={INPUT_CLS}
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'grn-invoice',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="grn-note">Vendor Invoice / Challan #</label>
            <input
              id="grn-note"
              value={vendorInvoiceNumber}
              onChange={(e) => setVendorInvoiceNumber(e.target.value)}
              placeholder="Supplier GST invoice reference"
              className={INPUT_CLS}
            />
          </div>
        ),
      },
    ];

    return (
      <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
        <DrawerHeader
          title={`Receive GRN · ${order.poNumber}`}
          subtitle={order.supplierName}
          onClose={() => setReceiveMode(false)}
        />
        <SalonPagedForm
          blocks={grnBlocks}
          resetKey={`grn-${order._id}`}
          onSubmit={handleGrnSubmit}
          onCancel={() => setReceiveMode(false)}
          cancelLabel="Back"
          submitLabel="Post GRN"
          isSubmitting={isSubmitting}
          bodyClassName="!pt-2"
          footerClassName="!bg-transparent !border-t-0"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-initial h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={order.poNumber}
        subtitle={order.supplierName}
        badge={
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${statusMeta.cls}`}>
            {statusMeta.label}
          </span>
        }
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-2 space-y-3">
        <div className={`${CARD_CLS} grid grid-cols-2 gap-3 text-xs`}>
          <div>
            <div className="text-slate-500 dark:text-zinc-400">Total Order Value</div>
            <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
              {formatInr(order.totalAmount)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-zinc-400">Expected Delivery</div>
            <div className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
              {formatShortDate(order.expectedDeliveryDate)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-zinc-400">Payment</div>
            <div className="font-medium text-slate-800 dark:text-zinc-200 capitalize mt-0.5">
              {order.paymentStatus} · {order.paymentMethod.replace('_', ' ')}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-zinc-400">Created</div>
            <div className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
              {formatShortDate(order.createdAt)}
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-medium text-slate-600 dark:text-zinc-300">
            Line Items ({order.items.length})
          </div>
          {order.items.map((item) => (
            <div key={item.productId} className={`${CARD_CLS} !p-3 flex items-start justify-between gap-2`}>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                  {item.productName}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5">
                  {item.sku} · {formatInr(item.unitCost)}/unit
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  {item.receivedQty || 0} / {item.orderedQty}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">received</div>
              </div>
            </div>
          ))}
        </div>

        {order.notes && (
          <div className={`${CARD_CLS} text-xs text-slate-600 dark:text-zinc-300`}>
            {order.notes}
          </div>
        )}
      </div>

      <div className="shrink-0 px-4 pt-2 pb-3.5 space-y-2">
        {canReceive && (
          <button
            type="button"
            onClick={() => setReceiveMode(true)}
            className="w-full min-h-[40px] md:min-h-0 md:h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Receive Goods (GRN)
          </button>
        )}
        {order.status === 'draft' && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onUpdateStatus(order._id, 'ordered')}
            className="w-full min-h-[38px] md:min-h-0 md:h-8 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold transition cursor-pointer"
          >
            Mark as Ordered
          </button>
        )}
        {(order.status === 'draft' || order.status === 'ordered') && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => onUpdateStatus(order._id, 'cancelled')}
            className="w-full min-h-[38px] md:min-h-0 md:h-8 rounded-xl bg-rose-50/90 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/75 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-medium transition cursor-pointer"
          >
            Cancel Purchase Order
          </button>
        )}
      </div>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 6. SUPPLIER FORM DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
export interface SupplierFormPayload {
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstin?: string;
  paymentTerms: 'immediate' | 'net_7' | 'net_15' | 'net_30';
  leadTimeDays: number;
  address?: string;
  notes?: string;
}

interface SupplierFormDrawerProps {
  initialSupplier?: SalonSupplier | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: SupplierFormPayload) => Promise<void>;
}

export const SupplierFormDrawer: React.FC<SupplierFormDrawerProps> = ({
  initialSupplier,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [name, setName] = useState(initialSupplier?.name || '');
  const [contactPerson, setContactPerson] = useState(initialSupplier?.contactPerson || '');
  const [phone, setPhone] = useState(initialSupplier?.phone || '');
  const [email, setEmail] = useState(initialSupplier?.email || '');
  const [gstin, setGstin] = useState(initialSupplier?.gstin || '');
  const [paymentTerms, setPaymentTerms] = useState<'immediate' | 'net_7' | 'net_15' | 'net_30'>(
    initialSupplier?.paymentTerms || 'net_15'
  );
  const [leadTimeDays, setLeadTimeDays] = useState(String(initialSupplier?.leadTimeDays ?? 3));
  const [address, setAddress] = useState(initialSupplier?.address || '');
  const [notes, setNotes] = useState(initialSupplier?.notes || '');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await onSubmit({
      name: name.trim(),
      contactPerson: contactPerson.trim() || undefined,
      phone: phone.trim() || undefined,
      email: email.trim() || undefined,
      gstin: gstin.trim().toUpperCase() || undefined,
      paymentTerms,
      leadTimeDays: Math.max(0, Math.floor(Number(leadTimeDays || 0))),
      address: address.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  };

  const blocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'sup-name',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="sup-name">
              Supplier Name *
            </label>
            <input
              id="sup-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Beauty Pro Distributors"
              className={INPUT_CLS}
            />
          </div>
        ),
      },
      {
        id: 'sup-contact-phone',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="sup-contact">Contact Person</label>
              <input
                id="sup-contact"
                value={contactPerson}
                onChange={(e) => setContactPerson(e.target.value)}
                placeholder="Account rep"
                className={INPUT_CLS}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="sup-phone">Phone</label>
              <input
                id="sup-phone"
                type="tel"
                data-salon-phone="true"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98201 11223"
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sup-email-gstin',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="sup-email">Email</label>
              <input
                id="sup-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="orders@vendor.in"
                className={INPUT_CLS}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="sup-gstin">GSTIN</label>
              <input
                id="sup-gstin"
                value={gstin}
                onChange={(e) => setGstin(e.target.value)}
                placeholder="15-digit GSTIN"
                className={`${INPUT_CLS} font-mono uppercase placeholder:normal-case placeholder:font-sans`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sup-terms-lead',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS}>Payment Terms</label>
              <SalonSelect
                value={paymentTerms}
                onValueChange={(v) => setPaymentTerms(v as 'immediate' | 'net_7' | 'net_15' | 'net_30')}
                className={INPUT_CLS}
              >
                {PAYMENT_TERM_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </SalonSelect>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="sup-lead">Lead Time (days)</label>
              <input
                id="sup-lead"
                type="number"
                min="0"
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sup-address',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="sup-address">Address</label>
            <input
              id="sup-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="City, warehouse address"
              className={INPUT_CLS}
            />
          </div>
        ),
      },
      {
        id: 'sup-notes',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="sup-notes">Notes</label>
            <textarea
              id="sup-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Minimum order value or delivery days"
              className={TEXTAREA_CLS}
            />
          </div>
        ),
      },
    ],
    [address, contactPerson, email, gstin, leadTimeDays, name, notes, paymentTerms, phone]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={initialSupplier ? 'Edit Supplier' : 'Add Supplier'}
        subtitle="Manage vendor contacts, GSTIN, and lead time"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`sup-${initialSupplier?._id || 'new'}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={initialSupplier ? 'Save Supplier' : 'Add Supplier'}
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 7. BACKBAR USAGE & WASTAGE LOGGER DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
export interface UsageLogPayload {
  productId: string;
  type: 'backbar_usage' | 'wastage';
  quantity: number;
  staffId?: string;
  staffName?: string;
  reason: string;
  notes?: string;
}

interface UsageLogDrawerProps {
  products: SalonProduct[];
  staffList: StaffOption[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: UsageLogPayload) => Promise<void>;
}

export const UsageLogDrawer: React.FC<UsageLogDrawerProps> = ({
  products,
  staffList,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const inStockProducts = useMemo(() => products.filter((p) => p.stockLevel > 0), [products]);
  const [usageType, setUsageType] = useState<'backbar_usage' | 'wastage'>('backbar_usage');
  const [productId, setProductId] = useState(inStockProducts[0]?._id || '');
  const [quantity, setQuantity] = useState('1');
  const [staffId, setStaffId] = useState('');
  const [reason, setReason] = useState<string>(USAGE_REASON_OPTIONS[0]);
  const [notes, setNotes] = useState('');

  const selectedProduct = products.find((p) => p._id === productId);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!productId) return;
    const staffMatch = staffList.find((s) => s._id === staffId);
    await onSubmit({
      productId,
      type: usageType,
      quantity: Math.max(1, Math.floor(Number(quantity || 1))),
      staffId: staffId || undefined,
      staffName: staffMatch?.name,
      reason,
      notes: notes.trim() || undefined,
    });
  };

  const blocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'usage-type',
        content: (
          <div>
            <label className={LABEL_CLS}>Entry Type</label>
            <SalonSegmentedControl<'backbar_usage' | 'wastage'>
              layoutId="inv-usage-type-toggle"
              ariaLabel="Usage entry type"
              compact={false}
              equalWidth={true}
              className="w-full"
              value={usageType}
              onChange={setUsageType}
              options={[
                { value: 'backbar_usage', label: 'Backbar Use' },
                {
                  value: 'wastage',
                  label: 'Wastage / Damage',
                  activeTextClassName: 'text-rose-600 dark:text-rose-400',
                },
              ]}
            />
          </div>
        ),
      },
      {
        id: 'usage-product',
        content: (
          <div>
            <label className={LABEL_CLS}>Product *</label>
            <SalonSelect
              value={productId}
              onValueChange={setProductId}
              className={INPUT_CLS}
            >
              <option value="">Select in-stock product</option>
              {inStockProducts.map((p) => (
                <option key={p._id} value={p._id}>
                  {p.name} ({p.stockLevel} {p.unitOfMeasure || 'pcs'} avail)
                </option>
              ))}
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'usage-qty-staff',
        content: (
          <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="usage-qty">
                Quantity *
              </label>
              <input
                id="usage-qty"
                type="number"
                min="1"
                max={selectedProduct?.stockLevel || 999}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Stylist / Staff</label>
              <SalonSelect
                value={staffId}
                onValueChange={setStaffId}
                className={INPUT_CLS}
              >
                <option value="">Unassigned</option>
                {staffList.map((s) => (
                  <option key={s._id} value={s._id}>{s.name}</option>
                ))}
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'usage-reason',
        content: (
          <div>
            <label className={LABEL_CLS}>Reason</label>
            <SalonSelect
              value={reason}
              onValueChange={setReason}
              className={INPUT_CLS}
            >
              {USAGE_REASON_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'usage-notes',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="usage-notes">Notes</label>
            <textarea
              id="usage-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Chair number, batch, or detail"
              className={TEXTAREA_CLS}
            />
          </div>
        ),
      },
      ...(selectedProduct
        ? [
            {
              id: 'usage-impact',
              content: (
                <div className={`${CARD_CLS} !p-3 flex items-center justify-between text-xs tabular-nums`}>
                  <span className="text-slate-500 dark:text-zinc-400">Estimated Cost Impact</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatInr(Number(quantity || 0) * selectedProduct.costPrice)}
                  </span>
                </div>
              ),
            },
          ]
        : []),
    ],
    [inStockProducts, notes, productId, quantity, reason, selectedProduct, staffId, staffList, usageType]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Log Usage or Wastage"
        subtitle="Deducts stock and writes a verified ledger record"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="usage-log"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={usageType === 'wastage' ? 'Log Wastage' : 'Log Backbar Use'}
        submitDisabled={!productId || inStockProducts.length === 0}
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 8. SERVICE-TO-BACKBAR RECIPE DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface ServiceRecipeDrawerProps {
  recipe: SalonServiceRecipeSummary;
  products: SalonProduct[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (serviceId: string, consumables: SalonServiceConsumable[]) => Promise<void>;
}

export const ServiceRecipeDrawer: React.FC<ServiceRecipeDrawerProps> = ({
  recipe,
  products,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [consumables, setConsumables] = useState<SalonServiceConsumable[]>(recipe.consumables || []);
  const [prevRecipeId, setPrevRecipeId] = useState(recipe._id);
  const [pickerId, setPickerId] = useState('');

  if (prevRecipeId !== recipe._id) {
    setPrevRecipeId(recipe._id);
    setConsumables(recipe.consumables || []);
  }

  const availableProducts = products.filter(
    (p) => !consumables.some((c) => c.productId === p._id)
  );

  const handleAdd = (pid: string) => {
    setPickerId('');
    const p = products.find((item) => item._id === pid);
    if (!p) return;
    setConsumables((prev) => [
      ...prev,
      {
        productId: p._id,
        productName: p.name,
        sku: p.sku,
        qtyPerService: 1,
        unit: p.unitOfMeasure || 'pcs',
      },
    ]);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await onSubmit(recipe._id, consumables);
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'recipe-intro',
      content: (
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-snug">
          Linked backbar items auto-deduct whenever an appointment for this service is completed.
        </p>
      ),
    },
    {
      id: 'recipe-picker',
      content: (
        <div>
          <label className={LABEL_CLS}>Add Consumable SKU</label>
          <SalonSelect value={pickerId} onValueChange={handleAdd} className={INPUT_CLS}>
            <option value="">Choose a product</option>
            {availableProducts.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name} ({p.category === 'Professional_Supply' ? 'Backbar' : 'Retail'})
              </option>
            ))}
          </SalonSelect>
        </div>
      ),
    },
    {
      id: 'recipe-items',
      content: (
        <div>
          {consumables.length === 0 ? (
            <div className={`${CARD_CLS} text-center py-6 text-xs text-slate-500 dark:text-zinc-400`}>
              No consumables linked yet.
            </div>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto overscroll-contain scrollbar-none">
              {consumables.map((item, idx) => (
                <div key={item.productId} className={`${CARD_CLS} !p-3 flex items-center justify-between gap-2`}>
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-white leading-snug">
                      {item.productName}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      {item.sku || 'SKU'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      min="0.1"
                      step="0.5"
                      value={item.qtyPerService}
                      onChange={(e) => {
                        const v = Math.max(0.1, Number(e.target.value || 1));
                        setConsumables((prev) =>
                          prev.map((c, i) => (i === idx ? { ...c, qtyPerService: v } : c))
                        );
                      }}
                      className={`${INPUT_CLS} !w-16 !min-h-[36px] md:!min-h-[30px] !px-2 text-right tabular-nums`}
                    />
                    <span className="text-xs text-slate-500 dark:text-zinc-400 w-8">{item.unit || 'pcs'}</span>
                    <button
                      type="button"
                      onClick={() => setConsumables((prev) => prev.filter((_, i) => i !== idx))}
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
                      aria-label="Remove consumable"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Configure Service Recipe"
        subtitle={`${recipe.name} · ${formatInr(recipe.price)}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`recipe-${recipe._id}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Save Recipe"
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 9. START STOCK AUDIT DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface StartAuditDrawerProps {
  categories: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: { scope: AuditScopeValue; scopeCategory?: string; notes?: string }) => Promise<void>;
}

export const StartAuditDrawer: React.FC<StartAuditDrawerProps> = ({
  categories,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [scope, setScope] = useState<AuditScopeValue>('all');
  const [scopeCategory, setScopeCategory] = useState(categories[0] || '');
  const [notes, setNotes] = useState('');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await onSubmit({
      scope,
      scopeCategory: scope === 'category' ? scopeCategory : undefined,
      notes: notes.trim() || undefined,
    });
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'audit-intro',
      content: (
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-snug">
          Snapshot expected shelf quantities and reconcile physical counts in one batch.
        </p>
      ),
    },
    {
      id: 'audit-scope',
      content: (
        <div>
          <label className={LABEL_CLS}>Audit Scope</label>
          <SalonSelect
            value={scope}
            onValueChange={(v) => setScope(v as AuditScopeValue)}
            className={INPUT_CLS}
          >
            <option value="all">Full Branch Inventory</option>
            <option value="Retail">Retail Shelf Only</option>
            <option value="Professional_Supply">Backbar Consumables Only</option>
            <option value="category">Single Category</option>
          </SalonSelect>
        </div>
      ),
    },
    ...(scope === 'category'
      ? [
          {
            id: 'audit-category',
            content: (
              <div>
                <label className={LABEL_CLS}>Category</label>
                <SalonSelect
                  value={scopeCategory}
                  onValueChange={setScopeCategory}
                  className={INPUT_CLS}
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </SalonSelect>
              </div>
            ),
          },
        ]
      : []),
    {
      id: 'audit-notes',
      content: (
        <div>
          <label className={LABEL_CLS} htmlFor="audit-notes">Audit Notes</label>
          <textarea
            id="audit-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Monthly closing stocktake"
            className={TEXTAREA_CLS}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Start Stock Audit"
        subtitle="Create a physical count sheet for reconciliation"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="start-audit"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Start Audit"
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 10. BULK UPDATE DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
export interface BulkUpdatePayload {
  lowStockThreshold?: number;
  parLevel?: number;
  subCategory?: string;
}

interface BulkUpdateDrawerProps {
  selectedCount: number;
  categories: string[];
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: BulkUpdatePayload) => Promise<void>;
}

export const BulkUpdateDrawer: React.FC<BulkUpdateDrawerProps> = ({
  selectedCount,
  categories,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [lowStockThreshold, setLowStockThreshold] = useState('');
  const [parLevel, setParLevel] = useState('');
  const [subCategory, setSubCategory] = useState('');

  const hasChanges = Boolean(lowStockThreshold !== '' || parLevel !== '' || subCategory !== '');

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!hasChanges) return;
    await onSubmit({
      ...(lowStockThreshold !== ''
        ? { lowStockThreshold: Math.max(0, Math.floor(Number(lowStockThreshold))) }
        : {}),
      ...(parLevel !== '' ? { parLevel: Math.max(0, Math.floor(Number(parLevel))) } : {}),
      ...(subCategory !== '' ? { subCategory } : {}),
    });
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'bulk-intro',
      content: (
        <p className="text-xs text-slate-600 dark:text-zinc-300 leading-snug">
          Leave any field blank to keep each SKU&apos;s existing value unchanged.
        </p>
      ),
    },
    {
      id: 'bulk-thresholds',
      content: (
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label className={LABEL_CLS} htmlFor="bulk-low">Reorder Point</label>
            <input
              id="bulk-low"
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              placeholder="No change"
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div className="min-w-0">
            <label className={LABEL_CLS} htmlFor="bulk-par">Par Level</label>
            <input
              id="bulk-par"
              type="number"
              min="0"
              value={parLevel}
              onChange={(e) => setParLevel(e.target.value)}
              placeholder="No change"
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'bulk-category',
      content: (
        <div>
          <label className={LABEL_CLS}>Category</label>
          <SalonSelect value={subCategory} onValueChange={setSubCategory} className={INPUT_CLS}>
            <option value="">No change</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </SalonSelect>
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Bulk Update SKUs"
        subtitle={`Updating ${selectedCount} selected ${selectedCount === 1 ? 'product' : 'products'}`}
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`bulk-${selectedCount}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={`Apply (${selectedCount})`}
        submitDisabled={!hasChanges}
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 11. UNIFIED CATEGORY MANAGER DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface CategoryManagerDrawerProps {
  categories: string[];
  products: SalonProduct[];
  isSubmitting: boolean;
  onClose: () => void;
  onSaveCategories: (
    nextCategories: string[],
    renamed?: { from: string; to: string }
  ) => Promise<void>;
}

export const CategoryManagerDrawer: React.FC<CategoryManagerDrawerProps> = ({
  categories,
  products,
  isSubmitting,
  onClose,
  onSaveCategories,
}) => {
  const [newCat, setNewCat] = useState('');
  const [editingCat, setEditingCat] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) {
      const cat = p.subCategory || 'General';
      map[cat] = (map[cat] || 0) + 1;
    }
    return map;
  }, [products]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCat.trim();
    if (!trimmed || categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) return;
    await onSaveCategories([...categories, trimmed]);
    setNewCat('');
  };

  const handleRenameCommit = async (from: string) => {
    const trimmed = editValue.trim();
    setEditingCat(null);
    if (!trimmed || trimmed === from) return;
    const next = categories.map((c) => (c === from ? trimmed : c));
    await onSaveCategories(Array.from(new Set(next)), { from, to: trimmed });
  };

  const handleDelete = async (cat: string) => {
    if (categories.length <= 1) return;
    await onSaveCategories(categories.filter((c) => c !== cat));
  };

  return (
    <div className="flex flex-col flex-initial h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Manage Categories"
        subtitle="Add, rename, or remove inventory product categories"
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-4 space-y-3">
        <form onSubmit={handleAdd} className="flex items-center gap-2">
          <input
            value={newCat}
            onChange={(e) => setNewCat(e.target.value)}
            placeholder="New category name"
            className={INPUT_CLS}
          />
          <button
            type="submit"
            disabled={isSubmitting || !newCat.trim()}
            className="min-h-[44px] md:min-h-0 md:h-[34px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-40 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>

        <div className="space-y-1.5">
          {categories.map((cat) => {
            const count = countsByCategory[cat] || 0;
            const isEditing = editingCat === cat;
            return (
              <div
                key={cat}
                className={`${CARD_CLS} !p-2.5 flex items-center justify-between gap-2`}
              >
                {isEditing ? (
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <input
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleRenameCommit(cat);
                        } else if (e.key === 'Escape') {
                          setEditingCat(null);
                        }
                      }}
                      autoFocus
                      className={`${INPUT_CLS} !min-h-[36px] md:!min-h-[30px]`}
                    />
                    <button
                      type="button"
                      onClick={() => handleRenameCommit(cat)}
                      className="w-8 h-8 md:w-7 md:h-7 rounded-lg bg-teal-700 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Save rename"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex items-center gap-2">
                      <Tag className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                      <span className="text-xs font-medium text-slate-800 dark:text-zinc-100 leading-snug truncate">
                        {cat}
                      </span>
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 tabular-nums shrink-0">
                        {count}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(cat);
                          setEditValue(cat);
                        }}
                        className="tahoe-touch-target relative w-8 h-8 md:w-7 md:h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                        aria-label={`Rename ${cat}`}
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={categories.length <= 1 || isSubmitting}
                        onClick={() => handleDelete(cat)}
                        className="tahoe-touch-target relative w-8 h-8 md:w-7 md:h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center justify-center transition disabled:opacity-30 cursor-pointer"
                        aria-label={`Delete ${cat}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
