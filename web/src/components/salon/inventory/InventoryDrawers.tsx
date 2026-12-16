'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { apiClient } from '@/lib/api';
import {
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Download,
  Edit2,
  FlaskConical,
  History,
  Layers,
  Package,
  Plus,
  Send,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import {
  SalonCommissionBasis,
  SalonContentUnit,
  SalonInventoryBatch,
  SalonInventorySettings,
  SalonProduct,
  SalonProductStatistics,
  SalonPurchaseOrder,
  SalonRetailEconomics,
  SalonServiceConsumable,
  SalonServiceRecipeSummary,
  SalonStockAudit,
  SalonStockAuditEntry,
  SalonStockMovementRecord,
  SalonSupplier,
  SalonValuationMethod,
} from '@/types/salon';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonBarcodeScanButton } from '../shared/SalonBarcodeScanner';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  useInspectorSubpageSize,
} from '../shared/SalonInspectorPrimitives';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
  getInventoryAuditStatusMeta,
} from '../shared/SalonStatusTheme';
import { SalonListPagination, paginateSalonItems } from '../shared/SalonToolbarPrimitives';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import {
  DEFAULT_INVENTORY_SETTINGS,
  PAYMENT_TERM_OPTIONS,
  UNIT_OF_MEASURE_OPTIONS,
  USAGE_REASON_OPTIONS,
  calculateBatchHierarchy,
  calculateLandedCostPerPiece,
  computeProductEconomics,
  convertRecipeQtyToBatchUnits,
  formatDateTime,
  formatInr,
  formatProductUnitSummary,
  formatShortDate,
  getExpiryMeta,
  getMovementTypeMeta,
  getPoStatusMeta,
  getStockVisualMeta,
  getSuggestedOrderQty,
  inferNetContentFromVolume,
  round2,
  round4,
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
  'w-full min-h-[44px] sm:min-h-[34px] px-3 py-1.5 rounded-xl text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition-colors';

const TEXTAREA_CLS =
  'w-full px-3 py-2 rounded-xl text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus:outline-none focus:border-slate-400 dark:focus:border-white/25 transition-colors resize-none';

const LABEL_CLS = 'block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1';

const CARD_CLS =
  'rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3.5';

const AMBER_BANNER_CLS =
  'px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium leading-snug shadow-[0_1px_2px_rgba(15,23,42,0.03)]';

const DrawerHeader: React.FC<{
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  leadingAction?: React.ReactNode;
  headerActions?: React.ReactNode;
  onClose: () => void;
}> = ({ title, subtitle, badge, leadingAction, headerActions, onClose }) => (
  <div className="shrink-0 px-4 pt-3.5 pb-2 flex items-start justify-between gap-2">
    <div className="flex items-start gap-2 min-w-0">
      {leadingAction}
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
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
    </div>
    <div className="flex items-center gap-0.5 shrink-0">
      {headerActions}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close drawer"
        className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  </div>
);

/* ──────────────────────────────────────────────────────────────────────────
 * 1. PRODUCT INSPECTOR DRAWER (Overview + Batches + Statistics + Ledger)
 * ────────────────────────────────────────────────────────────────────────── */
export interface AddBatchPayload {
  batchCount: number;
  piecesPerBatch: number;
  purchaseUnitCost: number;
  discountPerPiece?: number;
  freightPerPiece?: number;
  gstRate: number;
  taxInclusivePurchase: boolean;
  batchNumber?: string;
  expiryDate?: string;
  recordExpense?: boolean;
  paymentMethod?: PoPaymentMethod;
  notes?: string;
}

interface ProductInspectorDrawerProps {
  product: SalonProduct;
  movements: SalonStockMovementRecord[];
  movementsLoading: boolean;
  batches?: SalonInventoryBatch[];
  batchesLoading?: boolean;
  statistics?: SalonProductStatistics;
  economics?: SalonRetailEconomics;
  settings?: SalonInventorySettings;
  onOrderQty: number;
  isSubmitting?: boolean;
  onClose: () => void;
  onEdit: (product: SalonProduct) => void;
  onAdjustStock: (product: SalonProduct) => void;
  onCreatePo: (product: SalonProduct) => void;
  onSellInPos?: (product: SalonProduct) => void;
  onAddBatch?: (product: SalonProduct, payload: AddBatchPayload) => Promise<void>;
  onToggleBatchStatus?: (batchId: string, status: 'active' | 'quarantined') => Promise<void>;
  onDelete: (product: SalonProduct, anchorEl?: HTMLElement | null, anchorRect?: DOMRect | null) => void;
}

const BATCH_STATUS_BADGE: Record<SalonInventoryBatch['status'], { label: string; cls: string }> = {
  active: {
    label: 'Active',
    cls: 'inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25',
  },
  expired: {
    label: 'Expired',
    cls: 'inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25',
  },
  quarantined: {
    label: 'Quarantined',
    cls: 'inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30',
  },
  depleted: {
    label: 'Depleted',
    cls: 'inline-flex items-center px-1.5 py-0.5 rounded-md text-[11px] font-semibold bg-slate-500/10 text-slate-600 dark:text-zinc-400 border border-slate-500/20',
  },
};

export const ProductInspectorDrawer: React.FC<ProductInspectorDrawerProps> = ({
  product,
  movements,
  movementsLoading,
  batches = [],
  batchesLoading = false,
  statistics: statisticsProp,
  economics: economicsProp,
  settings: settingsProp,
  onOrderQty,
  isSubmitting = false,
  onClose,
  onEdit,
  onAdjustStock,
  onCreatePo,
  onSellInPos,
  onAddBatch,
  onToggleBatchStatus,
  onDelete,
}) => {
  const [view, setView] = useState<'overview' | 'batches' | 'stats' | 'ledger' | 'add-batch'>('overview');
  const [prevProductId, setPrevProductId] = useState(product._id);
  const [ledgerPage, setLedgerPage] = useState(1);
  const [batchesPage, setBatchesPage] = useState(1);
  const ledgerBodyRef = useRef<HTMLDivElement>(null);
  const batchesBodyRef = useRef<HTMLDivElement>(null);

  const settings = settingsProp || DEFAULT_INVENTORY_SETTINGS;

  // Add-batch form state
  const [abBatchCount, setAbBatchCount] = useState('1');
  const [abPcsPerBatch, setAbPcsPerBatch] = useState(String(product.defaultPiecesPerBatch || 1));
  const [abUnitCost, setAbUnitCost] = useState(String(product.costPrice || 0));
  const [abDiscountPerPc, setAbDiscountPerPc] = useState('0');
  const [abFreightPerPc, setAbFreightPerPc] = useState('0');
  const [abGstRate, setAbGstRate] = useState(String(product.gstRate ?? settings.defaultGstRate ?? 18));
  const [abTaxIncl, setAbTaxIncl] = useState(false);
  const [abBatchNo, setAbBatchNo] = useState('');
  const [abExpiry, setAbExpiry] = useState('');
  const [abRecordExpense, setAbRecordExpense] = useState(false);
  const [abPayMethod, setAbPayMethod] = useState<PoPaymentMethod>('bank_transfer');

  if (prevProductId !== product._id) {
    setPrevProductId(product._id);
    setView('overview');
    setLedgerPage(1);
    setBatchesPage(1);
    setAbBatchCount('1');
    setAbPcsPerBatch(String(product.defaultPiecesPerBatch || 1));
    setAbUnitCost(String(product.costPrice || 0));
    setAbDiscountPerPc('0');
    setAbFreightPerPc('0');
    setAbGstRate(String(product.gstRate ?? settings.defaultGstRate ?? 18));
    setAbTaxIncl(false);
    setAbBatchNo('');
    setAbExpiry('');
    setAbRecordExpense(false);
  }

  const ledgerSubpageSize = useInspectorSubpageSize(
    view === 'ledger',
    ledgerBodyRef,
    72,
    2,
    8,
    4
  );
  const batchesSubpageSize = useInspectorSubpageSize(
    view === 'batches',
    batchesBodyRef,
    98,
    2,
    6,
    3
  );
  const pagedMovements = useMemo(
    () => paginateSalonItems(movements, ledgerPage, ledgerSubpageSize).pagedItems,
    [movements, ledgerPage, ledgerSubpageSize]
  );
  const pagedBatches = useMemo(
    () => paginateSalonItems(batches, batchesPage, batchesSubpageSize).pagedItems,
    [batches, batchesPage, batchesSubpageSize]
  );

  const isRetail = product.category === 'Retail';
  const stockMeta = getStockVisualMeta(product.stockLevel, product.lowStockThreshold, product.parLevel);
  const expiryMeta = getExpiryMeta(product.expiryDate);
  const inferred = inferNetContentFromVolume(product.volume, product.unitOfMeasure);
  const netContentPerPc =
    Number(product.netContentValue || 0) > 0
      ? Number(product.netContentValue)
      : inferred.netContentPerPiece;
  const contentUnit = product.contentUnit || inferred.contentUnit;
  const pcsPerBatch = Math.max(1, Number(product.defaultPiecesPerBatch || 1));
  const econ = useMemo(
    () => economicsProp || product.economics || computeProductEconomics(product, settings.commissionBasis),
    [economicsProp, product, settings.commissionBasis]
  );
  const stats = statisticsProp || product.analytics;
  const activeBatches = useMemo(
    () => batches.filter((b) => b.status === 'active' || b.status === 'expired'),
    [batches]
  );
  const activeBatchCount = Math.max(product.activeBatchCount ?? 0, activeBatches.length);
  const totalBatchValue = round2(
    batches.length > 0
      ? activeBatches.reduce((sum, b) => sum + Number(b.remainingValue || 0), 0)
      : product.totalBatchValue ?? product.stockLevel * product.costPrice
  );
  const costPerContent = round4(
    product.costPerContentUnit ?? product.costPrice / Math.max(0.001, netContentPerPc)
  );
  const gstSlabOptions = useMemo(() => {
    const base = settings.availableGstRates?.length ? settings.availableGstRates : [0, 5, 12, 18, 28];
    const current = Number(abGstRate);
    const merged = Number.isFinite(current) && !base.includes(current) ? [...base, current] : [...base];
    return Array.from(new Set(merged)).sort((a, b) => a - b);
  }, [settings.availableGstRates, abGstRate]);

  const addBatchPreview = useMemo(() => {
    const landed = calculateLandedCostPerPiece({
      purchaseUnitCost: Number(abUnitCost || 0),
      discountPerPiece: Number(abDiscountPerPc || 0),
      freightPerPiece: Number(abFreightPerPc || 0),
      gstRate: Number(abGstRate || 0),
      taxInclusivePurchase: abTaxIncl,
      gstInputCreditEligible: settings.gstInputCreditEligible,
    });
    const hierarchy = calculateBatchHierarchy({
      batchCount: Math.max(1, Number(abBatchCount || 1)),
      piecesPerBatch: Math.max(1, Number(abPcsPerBatch || 1)),
      netContentPerPiece: netContentPerPc,
      contentUnit,
      landedCostPerPiece: landed.landedCostPerPiece,
    });
    return { landed, hierarchy };
  }, [
    abUnitCost,
    abDiscountPerPc,
    abFreightPerPc,
    abGstRate,
    abTaxIncl,
    abBatchCount,
    abPcsPerBatch,
    netContentPerPc,
    contentUnit,
    settings.gstInputCreditEligible,
  ]);

  const addBatchBlocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'ab-qty',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="ab-batch-count">
                Cartons / Batches *
              </label>
              <input
                id="ab-batch-count"
                type="number"
                min="1"
                step="1"
                required
                value={abBatchCount}
                onChange={(e) => setAbBatchCount(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="ab-pcs-batch">
                Pcs per Batch *
              </label>
              <input
                id="ab-pcs-batch"
                type="number"
                min="1"
                step="1"
                required
                value={abPcsPerBatch}
                onChange={(e) => setAbPcsPerBatch(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'ab-cost-gst',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="ab-unit-cost">
                Purchase Cost / pc (₹) *
              </label>
              <input
                id="ab-unit-cost"
                type="number"
                min="0"
                step="0.01"
                required
                value={abUnitCost}
                onChange={(e) => setAbUnitCost(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>GST Rate</label>
              <SalonSelect value={abGstRate} onValueChange={setAbGstRate} className={INPUT_CLS}>
                {gstSlabOptions.map((r) => (
                  <option key={r} value={String(r)}>{r}% GST</option>
                ))}
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'ab-disc-freight',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="ab-disc">
                Trade Discount / pc (₹)
              </label>
              <input
                id="ab-disc"
                type="number"
                min="0"
                step="0.01"
                value={abDiscountPerPc}
                onChange={(e) => setAbDiscountPerPc(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="ab-freight">
                Freight Allocated / pc (₹)
              </label>
              <input
                id="ab-freight"
                type="number"
                min="0"
                step="0.01"
                value={abFreightPerPc}
                onChange={(e) => setAbFreightPerPc(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'ab-lot-expiry',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="ab-lot-no">Lot / Batch #</label>
              <input
                id="ab-lot-no"
                value={abBatchNo}
                onChange={(e) => setAbBatchNo(e.target.value)}
                placeholder="Auto if blank"
                className={`${INPUT_CLS} font-mono placeholder:normal-case placeholder:font-sans`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Expiry Date</label>
              <SalonDatePicker
                value={abExpiry}
                onValueChange={setAbExpiry}
                placeholder="Optional"
                className={INPUT_CLS}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'ab-switches',
        content: (
          <div className={`${CARD_CLS} !p-3 space-y-2`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                Purchase price includes GST
              </span>
              <TahoeSwitch
                checked={abTaxIncl}
                onChange={setAbTaxIncl}
                label="Purchase price includes GST"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                Record Expense Entry
              </span>
              <TahoeSwitch
                checked={abRecordExpense}
                onChange={setAbRecordExpense}
                label="Record Expense Entry"
              />
            </div>
            {abRecordExpense && (
              <SalonSelect
                value={abPayMethod}
                onValueChange={(v) => setAbPayMethod(v as PoPaymentMethod)}
                className={INPUT_CLS}
              >
                <option value="bank_transfer">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="petty_cash">Petty Cash</option>
              </SalonSelect>
            )}
          </div>
        ),
      },
      {
        id: 'ab-preview',
        content: (
          <div className={`${CARD_CLS} !p-3 space-y-1 text-xs tabular-nums`}>
            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
              <span>Total Units ({addBatchPreview.hierarchy.batchCount} × {addBatchPreview.hierarchy.piecesPerBatch})</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {addBatchPreview.hierarchy.totalPieces} {product.unitOfMeasure || 'pcs'}
              </span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
              <span>Landed Cost / pc ({settings.gstInputCreditEligible ? 'Ex-GST ITC' : 'Composition'})</span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatInr(addBatchPreview.landed.landedCostPerPiece, 'exact')}
              </span>
            </div>
            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
              <span>Single Batch Cost</span>
              <span>{formatInr(addBatchPreview.hierarchy.singleBatchCost)}</span>
            </div>
            <div className="flex justify-between font-semibold text-slate-900 dark:text-white pt-1 border-t border-slate-200/70 dark:border-white/10">
              <span>Total New Batch Value</span>
              <span>{formatInr(addBatchPreview.hierarchy.batchTotalCost)}</span>
            </div>
          </div>
        ),
      },
    ],
    [
      abBatchCount,
      abPcsPerBatch,
      abUnitCost,
      abGstRate,
      abDiscountPerPc,
      abFreightPerPc,
      abBatchNo,
      abExpiry,
      abTaxIncl,
      abRecordExpense,
      abPayMethod,
      gstSlabOptions,
      addBatchPreview,
      product.unitOfMeasure,
      settings.gstInputCreditEligible,
    ]
  );

  const handleAddBatchSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!onAddBatch) return;
    await onAddBatch(product, {
      batchCount: Math.max(1, Number(abBatchCount || 1)),
      piecesPerBatch: Math.max(1, Math.round(Number(abPcsPerBatch || 1))),
      purchaseUnitCost: Math.max(0, Number(abUnitCost || 0)),
      discountPerPiece: Math.max(0, Number(abDiscountPerPc || 0)),
      freightPerPiece: Math.max(0, Number(abFreightPerPc || 0)),
      gstRate: Number(abGstRate || 0),
      taxInclusivePurchase: abTaxIncl,
      batchNumber: abBatchNo.trim() || undefined,
      expiryDate: abExpiry || undefined,
      recordExpense: abRecordExpense,
      paymentMethod: abPayMethod,
    });
    setView('batches');
  };

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={product.name}
        subtitle={`${product.brand || 'Unbranded'} · ${product.subCategory || (isRetail ? 'Retail' : 'Backbar')} · SKU ${product.sku}`}
        badge={
          <span className={stockMeta.badgeCls}>
            {stockMeta.label}
          </span>
        }
        leadingAction={
          view === 'add-batch' ? (
            <button
              type="button"
              onClick={() => setView('batches')}
              aria-label="Back to batches"
              className="tahoe-touch-target relative mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : undefined
        }
        onClose={onClose}
      />

      {view !== 'add-batch' && (
        <div className="px-4 pb-2.5 shrink-0">
          <SalonSegmentedControl<'overview' | 'batches' | 'stats' | 'ledger'>
            layoutId={`inv-product-tabs-${product._id}`}
            ariaLabel="Product inspector sections"
            compact={false}
            shape="rect"
            equalWidth={false}
            className="w-full overflow-x-auto overscroll-x-contain scrollbar-none"
            buttonClassName="flex-1 min-w-fit px-2 text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
            value={view}
            onChange={(nextView) => {
              if (nextView === 'batches') setBatchesPage(1);
              if (nextView === 'ledger') setLedgerPage(1);
              setView(nextView);
            }}
            options={[
              { value: 'overview', label: 'Overview' },
              { value: 'batches', label: 'Batches' },
              { value: 'stats', label: 'Forecast' },
              { value: 'ledger', label: 'Ledger' },
            ]}
          />
        </div>
      )}

      {view === 'overview' ? (
        <>
          <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2.5">
            <SalonInspectorOverviewCard
              title="Accounting & Stock Overview"
              className="shrink-0"
              footerRows={
                <SalonInspectorKvRow
                  label="Total All-Batch Cost"
                  value={`${formatInr(totalBatchValue)} (${activeBatchCount} ${activeBatchCount === 1 ? 'lot' : 'lots'})`}
                  emphasis
                  tabular
                />
              }
            >
              <SalonInspectorKvRow
                label="Brand & SKU"
                value={`${product.brand || 'Unbranded'} · ${product.sku}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Category & Channel"
                value={`${product.subCategory || (isRetail ? 'Retail' : 'Backbar')} · ${isRetail ? 'Retail' : 'Backbar Supply'}`}
              />
              <SalonInspectorKvRow
                label="On-Hand Stock"
                value={
                  <span className="tabular-nums">
                    <span className={`font-semibold ${stockMeta.textCls}`}>
                      {product.stockLevel} {product.unitOfMeasure || 'pcs'}
                    </span>{' '}
                    <span className="text-slate-400 dark:text-zinc-500">
                      (Min {product.lowStockThreshold} · Par {stockMeta.par})
                    </span>
                  </span>
                }
              />
              <SalonInspectorKvRow
                label="Unit / Carton"
                value={`${formatProductUnitSummary(product)} · ${pcsPerBatch} pcs/batch`}
                tabular
              />
              <SalonInspectorKvRow
                label="Landed Cost / Piece"
                value={
                  contentUnit !== 'pcs' && netContentPerPc > 1
                    ? `${formatInr(product.costPrice, 'exact')} (${formatInr(costPerContent, 'exact')}/${contentUnit})`
                    : formatInr(product.costPrice, 'exact')
                }
                tabular
              />
              {isRetail ? (
                <>
                  <SalonInspectorKvRow
                    label="MRP → Selling"
                    value={
                      econ.discountAmount > 0 ? (
                        <span className="tabular-nums">
                          <span className="line-through text-slate-400 mr-1.5">{formatInr(econ.mrp)}</span>
                          <span>{formatInr(econ.sellingPrice)}</span>
                          <span className="text-slate-600 dark:text-zinc-300 ml-1">(-{econ.discountPct}%)</span>
                        </span>
                      ) : (
                        formatInr(econ.sellingPrice)
                      )
                    }
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Margin / Comm (Ex-GST)"
                    value={
                      <span className="tabular-nums">
                        <span
                          className={
                            econ.isNegativeMargin
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : econ.grossMargin > 0
                              ? 'text-teal-700 dark:text-teal-400 font-semibold'
                              : ''
                          }
                        >
                          {formatInr(econ.grossMargin, 'exact')} ({econ.grossMarginPct}%)
                        </span>
                        <span className="text-slate-400 mx-1">|</span>
                        <span>Comm {econ.appliedCommissionRate}% ({formatInr(econ.commissionPerPiece, 'exact')})</span>
                      </span>
                    }
                    tabular
                  />
                </>
              ) : (
                <SalonInspectorKvRow
                  label="Open PO Status"
                  value={onOrderQty > 0 ? `+${onOrderQty} on order` : 'None pending'}
                  tabular
                />
              )}
              <SalonInspectorKvRow
                label="GST / Policy"
                value={`${product.gstRate ?? settings.defaultGstRate}% ${product.taxInclusive !== false ? 'Incl' : 'Excl'} · ${settings.valuationMethod.toUpperCase()} (${settings.gstInputCreditEligible ? 'ITC' : 'Comp'}) · HSN ${product.hsnCode || '3305'}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Supplier / Expiry"
                value={`${product.supplierName || 'No supplier'}${product.batchNumber ? ` · Lot ${product.batchNumber}` : ''} · ${expiryMeta ? expiryMeta.label : 'No expiry'}`}
              />
              <SalonInspectorKvRow
                label="Barcode / EAN"
                value={product.barcode ? <span className="font-mono">{product.barcode}</span> : null}
                tabular
              />
              <SalonInspectorKvRow
                label="Audit & Restock"
                value={`${product.lastRestockedAt ? `Restocked ${formatShortDate(product.lastRestockedAt)}` : 'Not restocked'} · ${product.lastAuditedAt ? `Audited ${formatShortDate(product.lastAuditedAt)}` : 'Not audited'}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Internal Notes"
                value={product.description?.trim() || null}
              />
            </SalonInspectorOverviewCard>
          </div>

          {/* Directly Visible Balanced 2-Row Tahoe Action Footer */}
          <div className="shrink-0 px-4 pt-2 pb-3 sm:pb-4 lg:pb-3.5 space-y-2 !bg-transparent !border-t-0">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onAdjustStock(product)}
                className="tahoe-touch-target min-h-[42px] lg:min-h-0 lg:h-9 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-2xs transition cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                <span>Adjust Stock</span>
              </button>
              <button
                type="button"
                onClick={() => onCreatePo(product)}
                className="tahoe-touch-target min-h-[42px] lg:min-h-0 lg:h-9 px-3 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span>Order Stock</span>
              </button>
            </div>
            <div className={`grid gap-2 ${isRetail && onSellInPos ? 'grid-cols-3' : 'grid-cols-2'}`}>
              <button
                type="button"
                onClick={() => onEdit(product)}
                className="tahoe-touch-target min-h-[42px] lg:min-h-0 lg:h-9 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5 shrink-0" />
                <span>Edit</span>
              </button>
              {isRetail && onSellInPos && (
                <button
                  type="button"
                  disabled={product.stockLevel <= 0}
                  onClick={() => onSellInPos(product)}
                  className="tahoe-touch-target min-h-[42px] lg:min-h-0 lg:h-9 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                  <span>Sell in POS</span>
                </button>
              )}
              <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                <button
                  type="button"
                  onClick={(e) => onDelete(product, e.currentTarget, null)}
                  aria-label="Remove product"
                  className="tahoe-touch-target min-h-[42px] lg:min-h-0 lg:h-9 px-2.5 rounded-xl bg-rose-50/85 hover:bg-rose-100 dark:bg-rose-500/10 dark:hover:bg-rose-500/20 border border-rose-200/70 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Delete</span>
                </button>
              </RoleGuard>
            </div>
          </div>
        </>
      ) : view === 'batches' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {onAddBatch && (
            <div className="shrink-0 px-4 pb-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
                {activeBatches.length} active lot{activeBatches.length === 1 ? '' : 's'} · {formatInr(totalBatchValue)} remaining
              </span>
              <button
                type="button"
                onClick={() => setView('add-batch')}
                className="min-h-[30px] px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Batch</span>
              </button>
            </div>
          )}
          <div
            ref={batchesBodyRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-2 space-y-2"
          >
            {batchesLoading ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                Loading batch lots
              </div>
            ) : batches.length === 0 ? (
              <div className={`${CARD_CLS} text-center py-8`}>
                <Layers className="w-6 h-6 text-slate-400 dark:text-zinc-500 mx-auto mb-2" />
                <p className="text-xs font-medium text-slate-700 dark:text-zinc-300">No batch lots recorded yet</p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  Receive a PO via GRN or add a batch lot directly.
                </p>
              </div>
            ) : (
              pagedBatches.map((b) => {
                const st = BATCH_STATUS_BADGE[b.status] || BATCH_STATUS_BADGE.active;
                const singleBatchCost = round2(b.piecesPerBatch * b.landedCostPerPiece);
                return (
                  <div key={b._id} className={`${CARD_CLS} !p-3 space-y-1.5`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-semibold font-mono text-slate-900 dark:text-white">
                            {b.batchNumber}
                          </span>
                          <span className={st.cls}>{st.label}</span>
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300">
                            {b.itcApplied ? 'ITC' : 'Comp'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {b.batchCount >= 1 && Math.abs(b.batchCount - Math.round(b.batchCount)) < 0.001
                            ? `${Math.round(b.batchCount)} batch × ${b.piecesPerBatch} pcs = ${b.totalPieces} ${b.unitOfMeasure}`
                            : `${b.totalPieces} ${b.unitOfMeasure} (${b.piecesPerBatch}/batch)`}
                          {' · '}
                          <span className="font-semibold text-slate-700 dark:text-zinc-200">
                            Rem {b.remainingPieces} pcs
                          </span>
                          {b.contentUnit !== 'pcs' ? ` (${round2(b.remainingContent)} ${b.contentUnit})` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white">
                          {formatInr(b.landedCostPerPiece, 'exact')}/pc
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Lot {formatInr(b.remainingValue)}
                        </div>
                      </div>
                    </div>
                    <div className="pt-1.5 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span>
                        1 Batch {formatInr(singleBatchCost)} · Exp {b.expiryDate ? formatShortDate(b.expiryDate) : 'None'}
                      </span>
                      {onToggleBatchStatus && b.status !== 'depleted' && (
                        <button
                          type="button"
                          onClick={() =>
                            void onToggleBatchStatus(
                              b._id,
                              b.status === 'quarantined' ? 'active' : 'quarantined'
                            )
                          }
                          className="text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                        >
                          {b.status === 'quarantined' ? 'Restore' : 'Quarantine'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {batches.length > batchesSubpageSize && (
            <div className="shrink-0 px-4 py-2.5 flex items-center justify-end gap-2">
              <SalonListPagination
                totalItems={batches.length}
                currentPage={batchesPage}
                pageSize={batchesSubpageSize}
                onPageChange={setBatchesPage}
              />
            </div>
          )}
        </div>
      ) : view === 'stats' ? (
        <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
          <div className="px-4 pb-2 flex-1 min-h-0 space-y-2.5 overflow-y-auto overscroll-contain scrollbar-none">
            <SalonInspectorOverviewCard title="Statistical Velocity & Reorder">
              <SalonInspectorKvRow
                label="ABC Value Tier"
                value={
                  stats ? (
                    <span>
                      Class {stats.abcClass} ·{' '}
                      <span
                        className={
                          stats.velocityStatus === 'dead_stock'
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : stats.velocityStatus === 'slow_moving'
                            ? 'text-amber-600 dark:text-amber-400 font-semibold'
                            : 'text-slate-800 dark:text-zinc-200'
                        }
                      >
                        {stats.velocityStatus.replace('_', ' ')}
                      </span>
                    </span>
                  ) : (
                    'Computing'
                  )
                }
              />
              <SalonInspectorKvRow
                label="30d Daily Burn"
                value={
                  stats
                    ? `${stats.avgDailyUsage30d} pcs/day (${stats.consumption30dUnits} pcs · ${formatInr(stats.consumption30dCost)})`
                    : '0 pcs/day'
                }
                tabular
              />
              <SalonInspectorKvRow
                label="Days of Stock Left"
                value={
                  stats?.daysOfStockLeft !== null && stats?.daysOfStockLeft !== undefined
                    ? `${stats.daysOfStockLeft} days`
                    : 'No recent burn'
                }
                tabular
              />
              <SalonInspectorKvRow
                label="Dynamic Reorder Pt"
                value={
                  stats
                    ? `${stats.statisticalReorderPoint} pcs (Lead ${settings.defaultLeadTimeDays}d + Safety ${settings.defaultSafetyStockDays}d)`
                    : `${product.lowStockThreshold} pcs`
                }
                tabular
              />
              <SalonInspectorKvRow
                label="Suggested Replenish"
                value={
                  stats
                    ? `${stats.suggestedOrderPieces} pcs (${stats.suggestedOrderBatches} batches)`
                    : `${getSuggestedOrderQty(product, onOrderQty)} pcs`
                }
                emphasis
                tabular
              />
            </SalonInspectorOverviewCard>

            {isRetail && (
              <SalonInspectorOverviewCard title="Retail Economics (Per Piece)">
                <SalonInspectorKvRow
                  label="Net Ex-GST Selling"
                  value={`${formatInr(econ.netExTaxSellingPrice, 'exact')} (+ GST ${formatInr(econ.outputGstAmount, 'exact')})`}
                  tabular
                />
                <SalonInspectorKvRow
                  label="Gross Margin"
                  value={
                    <span className={econ.isNegativeMargin ? 'text-rose-600 dark:text-rose-400' : ''}>
                      {formatInr(econ.grossMargin, 'exact')} ({econ.grossMarginPct}%)
                    </span>
                  }
                  tabular
                />
                <SalonInspectorKvRow
                  label="Net After Comm"
                  value={`${formatInr(econ.netMarginAfterCommission, 'exact')} (${econ.netMarginPct}%) · ${settings.commissionBasis.replace(/_/g, ' ')}`}
                  emphasis
                  tabular
                />
              </SalonInspectorOverviewCard>
            )}
          </div>
          <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
            <button
              type="button"
              onClick={() => onCreatePo(product)}
              className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>Create PO</span>
            </button>
          </div>
        </div>
      ) : view === 'add-batch' ? (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <SalonPagedForm
            blocks={addBatchBlocks}
            resetKey={`add-batch-${product._id}`}
            onSubmit={handleAddBatchSubmit}
            onCancel={() => setView('batches')}
            cancelLabel="Back"
            submitLabel="Add Batch Lot"
            isSubmitting={isSubmitting}
            bodyClassName="!pt-2"
            footerClassName="!bg-transparent !border-t-0"
          />
        </div>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div
            ref={ledgerBodyRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-2 space-y-2"
          >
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
              pagedMovements.map((m) => {
                const meta = getMovementTypeMeta(m.type);
                const isPos = m.delta >= 0;
                return (
                  <div key={m._id} className={`${CARD_CLS} !p-3`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <p className="text-xs text-slate-700 dark:text-zinc-200 mt-1 leading-snug whitespace-normal break-words">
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
                    <div className="mt-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span>{m.staffName || m.performedBy || 'Staff'}</span>
                      <span>
                        {m.unitCost ? `${formatInr(m.unitCost, 'exact')}/pc · ` : ''}
                        {formatDateTime(m.createdAt)}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {movements.length > ledgerSubpageSize && (
            <div className="shrink-0 px-4 py-2.5 flex items-center justify-end gap-2">
              <SalonListPagination
                totalItems={movements.length}
                currentPage={ledgerPage}
                pageSize={ledgerSubpageSize}
                onPageChange={setLedgerPage}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 2. PRODUCT ADD / EDIT FORM DRAWER (Batch Hierarchy, MRP/Sell, Dynamic GST)
 * ────────────────────────────────────────────────────────────────────────── */
export interface ProductFormPayload {
  name: string;
  brand: string;
  category: 'Retail' | 'Professional_Supply';
  subCategory: string;
  sku: string;
  barcode?: string;
  costPrice: number;
  mrp?: number;
  sellingPrice?: number;
  price: number;
  commissionRate: number;
  hsnCode: string;
  gstRate: number;
  taxInclusive: boolean;
  unitOfMeasure: SalonProduct['unitOfMeasure'];
  volume?: string;
  defaultPiecesPerBatch?: number;
  netContentValue?: number;
  contentUnit?: SalonContentUnit;
  initialBatchCount?: number;
  taxInclusivePurchase?: boolean;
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
  settings?: SalonInventorySettings;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: ProductFormPayload) => Promise<void>;
}

export const ProductFormDrawer: React.FC<ProductFormDrawerProps> = ({
  mode,
  initialProduct,
  categories,
  suppliers,
  settings: settingsProp,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const settings = settingsProp || DEFAULT_INVENTORY_SETTINGS;
  const inferred = inferNetContentFromVolume(initialProduct?.volume, initialProduct?.unitOfMeasure);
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
  const [mrp, setMrp] = useState(
    initialProduct && initialProduct.category === 'Retail'
      ? String(initialProduct.mrp || initialProduct.price || '')
      : ''
  );
  const [sellingPrice, setSellingPrice] = useState(
    initialProduct && initialProduct.category === 'Retail'
      ? String(initialProduct.sellingPrice || initialProduct.price || '')
      : ''
  );
  const [commissionRate, setCommissionRate] = useState(
    initialProduct ? String(initialProduct.commissionRate ?? 10) : '10'
  );
  const [hsnCode, setHsnCode] = useState(
    initialProduct?.hsnCode || settings.defaultHsnCode || '3305'
  );
  const [gstRate, setGstRate] = useState(
    String(initialProduct?.gstRate ?? settings.defaultGstRate ?? 18)
  );
  const [taxInclusive, setTaxInclusive] = useState(initialProduct?.taxInclusive ?? true);
  const [taxInclusivePurchase, setTaxInclusivePurchase] = useState(false);
  const [unitOfMeasure, setUnitOfMeasure] = useState<SalonProduct['unitOfMeasure']>(
    initialProduct?.unitOfMeasure || 'pcs'
  );
  const [volume, setVolume] = useState(initialProduct?.volume || '');
  const [defaultPiecesPerBatch, setDefaultPiecesPerBatch] = useState(
    String(initialProduct?.defaultPiecesPerBatch ?? 1)
  );
  const [netContentValue, setNetContentValue] = useState(
    String(initialProduct?.netContentValue ?? inferred.netContentPerPiece ?? 1)
  );
  const [contentUnit, setContentUnit] = useState<SalonContentUnit>(
    initialProduct?.contentUnit || inferred.contentUnit || 'pcs'
  );
  const [initialBatchCount, setInitialBatchCount] = useState('1');
  const [openingStock, setOpeningStock] = useState(
    mode === 'create' ? '0' : String(initialProduct?.stockLevel ?? 0)
  );
  const [lowStockThreshold, setLowStockThreshold] = useState(
    initialProduct
      ? String(initialProduct.lowStockThreshold)
      : String(settings.lowStockDefaultThreshold ?? 5)
  );
  const [parLevel, setParLevel] = useState(
    initialProduct
      ? String(
          initialProduct.parLevel ??
            Math.max(settings.parDefaultQuantity ?? 20, (initialProduct.lowStockThreshold || 5) * 3)
        )
      : String(settings.parDefaultQuantity ?? 20)
  );
  const [supplierId, setSupplierId] = useState(initialProduct?.supplierId || '');
  const [supplierName, setSupplierName] = useState(initialProduct?.supplierName || '');
  const [batchNumber, setBatchNumber] = useState(initialProduct?.batchNumber || '');
  const [expiryDate, setExpiryDate] = useState(
    initialProduct?.expiryDate ? initialProduct.expiryDate.slice(0, 10) : ''
  );
  const [description, setDescription] = useState(initialProduct?.description || '');

  const gstSlabOptions = useMemo(() => {
    const base = settings.availableGstRates?.length ? settings.availableGstRates : [0, 5, 12, 18, 28];
    const current = Number(gstRate);
    const merged = Number.isFinite(current) && !base.includes(current) ? [...base, current] : [...base];
    return Array.from(new Set(merged)).sort((a, b) => a - b);
  }, [settings.availableGstRates, gstRate]);

  const handleBatchOrPcsChange = useCallback(
    (nextBatchesStr: string, nextPcsStr: string) => {
      setInitialBatchCount(nextBatchesStr);
      setDefaultPiecesPerBatch(nextPcsStr);
      if (mode === 'create') {
        const b = Math.max(0, Number(nextBatchesStr || 0));
        const p = Math.max(1, Math.round(Number(nextPcsStr || 1)));
        setOpeningStock(String(Math.round(b * p)));
      }
    },
    [mode]
  );

  const retailEconomicsPreview = useMemo(() => {
    if (channel !== 'Retail') return null;
    const rawCost = Math.max(0, Number(costPrice || 0));
    const landedCost =
      mode === 'create'
        ? calculateLandedCostPerPiece({
            purchaseUnitCost: rawCost,
            gstRate: Number(gstRate || 0),
            taxInclusivePurchase,
            gstInputCreditEligible: settings.gstInputCreditEligible,
          }).landedCostPerPiece
        : rawCost;
    const sellNum = Math.max(0, Number(sellingPrice || mrp || 0));
    const mrpNum = Math.max(sellNum, Number(mrp || sellNum));
    return computeProductEconomics(
      {
        category: 'Retail',
        costPrice: landedCost,
        mrp: mrpNum,
        sellingPrice: sellNum,
        price: sellNum,
        gstRate: Number(gstRate || 0),
        taxInclusive,
        commissionRate: Number(commissionRate || 0),
      },
      settings.commissionBasis
    );
  }, [
    channel,
    costPrice,
    mode,
    gstRate,
    taxInclusivePurchase,
    settings.gstInputCreditEligible,
    settings.commissionBasis,
    sellingPrice,
    mrp,
    taxInclusive,
    commissionRate,
  ]);

  const openingTotalPieces = Math.max(0, Number(openingStock || 0));
  const openingUnitCostVal = Math.max(0, Number(costPrice || 0));
  const openingBatchTotalVal = round2(openingTotalPieces * openingUnitCostVal);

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
    const parsedSell = channel === 'Retail' ? Math.max(0, Number(sellingPrice || mrp || 0)) : 0;
    const parsedMrp = channel === 'Retail' ? Math.max(parsedSell, Number(mrp || parsedSell)) : 0;
    const parsedLow = Math.max(0, Math.floor(Number(lowStockThreshold || 0)));
    const parsedPar = Math.max(parsedLow, Math.floor(Number(parLevel || parsedLow)));
    const parsedPcsPerBatch = Math.max(1, Math.round(Number(defaultPiecesPerBatch || 1)));
    const parsedContentVal = Math.max(0.01, Number(netContentValue || 1));

    await onSubmit({
      name: name.trim(),
      brand: brand.trim(),
      category: channel,
      subCategory,
      sku: sku.trim().toUpperCase(),
      barcode: barcode.trim() || undefined,
      costPrice: parsedCost,
      mrp: parsedMrp,
      sellingPrice: parsedSell,
      price: parsedSell,
      commissionRate:
        channel === 'Retail' ? Math.min(100, Math.max(0, Number(commissionRate || 0))) : 0,
      hsnCode: hsnCode.trim() || settings.defaultHsnCode || '3305',
      gstRate: Number(gstRate ?? settings.defaultGstRate ?? 18),
      taxInclusive: channel === 'Retail' ? taxInclusive : false,
      unitOfMeasure: unitOfMeasure || 'pcs',
      volume: volume.trim() || undefined,
      defaultPiecesPerBatch: parsedPcsPerBatch,
      netContentValue: parsedContentVal,
      contentUnit,
      ...(mode === 'create'
        ? {
            stockLevel: Math.max(0, round4(Number(openingStock || 0))),
            initialBatchCount: Math.max(0, Number(initialBatchCount || 0)),
            taxInclusivePurchase,
          }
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
                  ariaLabel: settings.retailLabel || 'Retail',
                  label: (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>{settings.retailLabel || 'Retail'}</span>
                    </span>
                  ),
                },
                {
                  value: 'Professional_Supply',
                  ariaLabel: settings.backbarLabel || 'Backbar',
                  label: (
                    <span className="inline-flex items-center justify-center gap-1.5">
                      <FlaskConical className="w-3.5 h-3.5 shrink-0" />
                      <span>{settings.backbarLabel || 'Backbar'}</span>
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
        id: 'sku-pack-hierarchy',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-pcs-batch">
                Pieces per Batch / Carton
              </label>
              <input
                id="inv-pcs-batch"
                type="number"
                min="1"
                step="1"
                value={defaultPiecesPerBatch}
                onChange={(e) => handleBatchOrPcsChange(initialBatchCount, e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sku-net-content',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-net-val">
                Net Content / Piece
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="inv-net-val"
                  type="number"
                  min="0.01"
                  step="0.5"
                  value={netContentValue}
                  onChange={(e) => setNetContentValue(e.target.value)}
                  className={`${INPUT_CLS} tabular-nums`}
                />
                <SalonSelect
                  value={contentUnit}
                  onValueChange={(v) => setContentUnit(v as SalonContentUnit)}
                  className={`${INPUT_CLS} !w-20 shrink-0`}
                >
                  <option value="pcs">pcs</option>
                  <option value="ml">ml</option>
                  <option value="g">g</option>
                </SalonSelect>
              </div>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-vol-label">
                Pack Display Label
              </label>
              <input
                id="inv-vol-label"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
                placeholder="e.g. 250 ml"
                className={INPUT_CLS}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'sku-cost-batches',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-cost-price">
                Cost per Piece (₹) *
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
            {mode === 'create' ? (
              <div className="min-w-0">
                <label className={LABEL_CLS} htmlFor="inv-batch-total-calc">
                  Batch Cost / Opening Pcs
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="inv-opening-batches"
                    type="number"
                    min="0"
                    step="1"
                    title="Opening batches"
                    value={initialBatchCount}
                    onChange={(e) => handleBatchOrPcsChange(e.target.value, defaultPiecesPerBatch)}
                    className={`${INPUT_CLS} !w-14 !px-2 text-center tabular-nums shrink-0`}
                  />
                  <input
                    id="inv-batch-total-calc"
                    type="number"
                    min="0"
                    step="1"
                    title="Total batch cost (₹)"
                    value={openingTotalPieces > 0 ? openingBatchTotalVal : ''}
                    placeholder={`${openingTotalPieces} pcs`}
                    onChange={(e) => {
                      const tot = Math.max(0, Number(e.target.value || 0));
                      if (openingTotalPieces > 0) {
                        setCostPrice(String(round2(tot / openingTotalPieces)));
                      }
                    }}
                    className={`${INPUT_CLS} tabular-nums`}
                  />
                </div>
              </div>
            ) : (
              <div className="min-w-0">
                <label className={LABEL_CLS}>Current Total Stock</label>
                <div className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 flex items-center justify-between text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                  <span>{initialProduct?.stockLevel ?? 0} {unitOfMeasure || 'pcs'}</span>
                  <span className="text-[11px] font-normal text-slate-500">
                    {formatInr((initialProduct?.stockLevel ?? 0) * Number(costPrice || 0))}
                  </span>
                </div>
              </div>
            )}
          </div>
        ),
      },
      ...(channel === 'Retail'
        ? [
            {
              id: 'sku-retail-mrp-sell',
              content: (
                <div className="space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="min-w-0">
                      <label className={LABEL_CLS} htmlFor="inv-retail-mrp">
                        Retail MRP (₹) *
                      </label>
                      <input
                        id="inv-retail-mrp"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={mrp}
                        onChange={(e) => {
                          const nextMrp = e.target.value;
                          setMrp(nextMrp);
                          if (!sellingPrice || sellingPrice === mrp) {
                            setSellingPrice(nextMrp);
                          }
                        }}
                        placeholder="0"
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className={LABEL_CLS} htmlFor="inv-retail-sell">
                        Selling Price (₹) *
                      </label>
                      <input
                        id="inv-retail-sell"
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        placeholder="Discounted / billing price"
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>
                  {retailEconomicsPreview && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-slate-100/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 flex items-center justify-between text-[11px] tabular-nums">
                      <span className="text-slate-500 dark:text-zinc-400">
                        Gross Margin (Ex-GST)
                      </span>
                      <span
                        className={`font-semibold ${
                          retailEconomicsPreview.isNegativeMargin
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatInr(retailEconomicsPreview.grossMargin, 'exact')} ({retailEconomicsPreview.grossMarginPct}%) · Net{' '}
                        {formatInr(retailEconomicsPreview.netMarginAfterCommission, 'exact')}
                      </span>
                    </div>
                  )}
                </div>
              ),
            },
          ]
        : []),
      {
        id: 'sku-tax-hsn',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-hsn">
                HSN Code
              </label>
              <input
                id="inv-hsn"
                value={hsnCode}
                onChange={(e) => setHsnCode(e.target.value)}
                placeholder={settings.defaultHsnCode || '3305'}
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
                {gstSlabOptions.map((r) => (
                  <option key={r} value={String(r)}>{r}%</option>
                ))}
              </SalonSelect>
            </div>
          </div>
        ),
      },
      ...(channel === 'Retail' || mode === 'create'
        ? [
            {
              id: 'sku-channel-extra',
              content: (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {channel === 'Retail' && (
                    <div className="min-w-0">
                      <label className={LABEL_CLS} htmlFor="inv-comm">
                        Staff Comm %
                      </label>
                      <input
                        id="inv-comm"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={commissionRate}
                        onChange={(e) => setCommissionRate(e.target.value)}
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  )}
                  {mode === 'create' ? (
                    <div className="min-w-0">
                      <label className={LABEL_CLS} htmlFor="inv-opening-qty">
                        Opening Pieces
                      </label>
                      <input
                        id="inv-opening-qty"
                        type="number"
                        min="0"
                        step={channel === 'Professional_Supply' ? '0.5' : '1'}
                        value={openingStock}
                        onChange={(e) => setOpeningStock(e.target.value)}
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <label className={LABEL_CLS}>Active Lots</label>
                      <div className="min-h-[44px] md:min-h-[34px] px-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 flex items-center text-xs font-semibold tabular-nums text-slate-800 dark:text-zinc-200">
                        {initialProduct?.activeBatchCount ?? 1} lot{(initialProduct?.activeBatchCount ?? 1) === 1 ? '' : 's'}
                      </div>
                    </div>
                  )}
                </div>
              ),
            },
          ]
        : []),
      {
        id: 'sku-thresholds',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="inv-batch">
                Initial Lot / Batch #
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
      ...(channel === 'Retail' || mode === 'create'
        ? [
            {
              id: 'sku-tax-switch',
              content: (
                <div className="space-y-2 pt-0.5">
                  {channel === 'Retail' && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                          Tax-inclusive POS billing
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          MRP & selling price already include {gstRate}% GST
                        </div>
                      </div>
                      <TahoeSwitch
                        checked={taxInclusive}
                        onChange={setTaxInclusive}
                        label="Tax-inclusive POS billing"
                      />
                    </div>
                  )}
                  {mode === 'create' && (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-700 dark:text-zinc-200">
                          Purchase cost includes GST
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {settings.gstInputCreditEligible
                            ? 'Extract GST for ITC input credit valuation'
                            : 'Non-ITC composition: capitalize GST into cost'}
                        </div>
                      </div>
                      <TahoeSwitch
                        checked={taxInclusivePurchase}
                        onChange={setTaxInclusivePurchase}
                        label="Purchase cost includes GST"
                      />
                    </div>
                  )}
                </div>
              ),
            },
          ]
        : []),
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
      contentUnit,
      costPrice,
      defaultPiecesPerBatch,
      description,
      expiryDate,
      gstRate,
      gstSlabOptions,
      handleBatchOrPcsChange,
      handleSupplierSelect,
      hsnCode,
      initialBatchCount,
      initialProduct?._id,
      initialProduct?.activeBatchCount,
      initialProduct?.stockLevel,
      lowStockThreshold,
      mode,
      mrp,
      name,
      netContentValue,
      openingBatchTotalVal,
      openingStock,
      openingTotalPieces,
      parLevel,
      retailEconomicsPreview,
      sellingPrice,
      settings.backbarLabel,
      settings.defaultHsnCode,
      settings.gstInputCreditEligible,
      settings.retailLabel,
      sku,
      subCategory,
      supplierId,
      suppliers,
      taxInclusive,
      taxInclusivePurchase,
      unitOfMeasure,
      volume,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={mode === 'create' ? 'Add Product SKU' : 'Edit Product SKU'}
        subtitle={mode === 'create' ? 'Configure pack hierarchy, costing & tax' : initialProduct?.sku}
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
  settings?: SalonInventorySettings;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: StockAdjustPayload) => Promise<void>;
}

export const StockAdjustDrawer: React.FC<StockAdjustDrawerProps> = ({
  product,
  settings: settingsProp,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const settings = settingsProp || DEFAULT_INVENTORY_SETTINGS;
  const [mode, setMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [qtyInput, setQtyInput] = useState('1');
  const [reason, setReason] = useState('Supplier stock delivery');
  const [unitCost, setUnitCost] = useState(String(product.costPrice || 0));
  const [batchNumber, setBatchNumber] = useState(product.batchNumber || '');
  const [expiryDate, setExpiryDate] = useState(product.expiryDate ? product.expiryDate.slice(0, 10) : '');
  const [recordExpense, setRecordExpense] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PoPaymentMethod>('upi');
  const [localError, setLocalError] = useState<string | null>(null);

  const parsedNum = Math.max(0, round4(Number(qtyInput || 0)));
  const computedDelta =
    mode === 'add'
      ? parsedNum
      : mode === 'deduct'
      ? -Math.min(parsedNum, product.stockLevel)
      : round4(parsedNum - product.stockLevel);
  const projectedStock = Math.max(0, round4(product.stockLevel + computedDelta));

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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="adj-qty">
                {mode === 'set' ? 'Counted On-Hand *' : 'Quantity *'}
              </label>
              <input
                id="adj-qty"
                type="number"
                min={mode === 'set' ? 0 : 0.01}
                max={mode === 'deduct' ? product.stockLevel : undefined}
                step={product.unitOfMeasure === 'ml' || product.unitOfMeasure === 'g' ? '0.5' : 'any'}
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                        Log{' '}
                        {formatInr(
                          round2(
                            parsedNum *
                              Number(unitCost || 0) *
                              (settings.gstInputCreditEligible ? 1 + Number(product.gstRate ?? 0) / 100 : 1)
                          )
                        )}{' '}
                        in Salon Expenses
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
      product.gstRate,
      product.stockLevel,
      product.unitOfMeasure,
      projectedStock,
      qtyInput,
      reason,
      recordExpense,
      settings.gstInputCreditEligible,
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
  batchCount: number;
  piecesPerBatch: number;
  orderedQty: number;
  minQty?: number;
}

export interface CreatePoPayload {
  supplierId?: string;
  supplierName: string;
  status: 'draft' | 'ordered';
  expectedDeliveryDate?: string;
  notes?: string;
  items: PoDraftLine[];
}

interface PurchaseOrderFormDrawerProps {
  products: SalonProduct[];
  suppliers: SalonSupplier[];
  settings?: SalonInventorySettings;
  onOrderMap: Record<string, number>;
  initialSupplierId?: string;
  initialProducts?: SalonProduct[];
  initialOrder?: SalonPurchaseOrder | null;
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
  initialOrder,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const isEditMode = Boolean(initialOrder);
  const isLockedToSent = initialOrder?.status === 'ordered';
  const resolvedDefaultSupplier =
    (initialOrder?.supplierId ? suppliers.find((s) => s._id === initialOrder.supplierId) : undefined) ||
    (initialSupplierId ? suppliers.find((s) => s._id === initialSupplierId) : undefined) ||
    (initialProducts?.[0]?.supplierId
      ? suppliers.find((s) => s._id === initialProducts[0].supplierId)
      : undefined) ||
    (!initialOrder && !initialProducts?.[0]?.supplierName ? suppliers[0] : undefined);

  const [supplierId, setSupplierId] = useState(resolvedDefaultSupplier?._id || initialOrder?.supplierId || '');
  const [supplierName, setSupplierName] = useState(
    initialOrder?.supplierName || resolvedDefaultSupplier?.name || initialProducts?.[0]?.supplierName || ''
  );
  const [status, setStatus] = useState<'draft' | 'ordered'>(
    initialOrder?.status === 'draft' ? 'draft' : 'ordered'
  );
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState(
    initialOrder?.expectedDeliveryDate ? initialOrder.expectedDeliveryDate.slice(0, 10) : ''
  );
  const [notes, setNotes] = useState(initialOrder?.notes || '');
  const [pickerProductId, setPickerProductId] = useState('');

  const buildDraftLine = useCallback(
    (p: SalonProduct): PoDraftLine => {
      const pcsPerBatch = Math.max(1, Number(p.defaultPiecesPerBatch || 1));
      const suggested = Math.max(1, getSuggestedOrderQty(p, onOrderMap[p._id] || 0));
      const batches = Math.max(1, Math.ceil(suggested / pcsPerBatch));
      const orderedQty = batches * pcsPerBatch;
      return {
        productId: p._id,
        productName: p.name,
        sku: p.sku,
        batchCount: batches,
        piecesPerBatch: pcsPerBatch,
        orderedQty,
      };
    },
    [onOrderMap]
  );

  const [lines, setLines] = useState<PoDraftLine[]>(() => {
    if (initialOrder && Array.isArray(initialOrder.items)) {
      return initialOrder.items.map((item) => {
        const ppb = Math.max(1, Number(item.piecesPerBatch || 1));
        const qty = Math.max(1, Number(item.orderedQty || ppb));
        const bc = Math.max(1, Number(item.batchCount || Math.ceil(qty / ppb)));
        const minQty = Math.max(1, Number(item.receivedQty || 0) + Number(item.damagedQty || 0));
        return {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          batchCount: bc,
          piecesPerBatch: ppb,
          orderedQty: qty,
          minQty,
        };
      });
    }
    const seed = initialProducts && initialProducts.length > 0 ? initialProducts : [];
    return seed.map((p) => buildDraftLine(p));
  });
  const [lineError, setLineError] = useState<string | null>(null);
  const [poLineFocusToken, setPoLineFocusToken] = useState<number>(0);

  const handleAddLine = useCallback(
    (pid: string) => {
      setPickerProductId('');
      const p = products.find((item) => item._id === pid);
      if (!p) return;
      setLineError(null);
      setLines((prev) => {
        if (prev.some((l) => l.productId === p._id)) return prev;
        return [...prev, buildDraftLine(p)];
      });
      setPoLineFocusToken((t) => t + 1);
    },
    [products, buildDraftLine]
  );

  const totalOrderUnits = useMemo(
    () => lines.reduce((sum, l) => sum + Number(l.orderedQty || 0), 0),
    [lines]
  );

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
      status: isLockedToSent ? 'ordered' : status,
      expectedDeliveryDate: expectedDeliveryDate || undefined,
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
                searchable
                searchPlaceholder="Custom supplier name — type supplier"
                value={supplierId}
                onValueChange={(id) => {
                  setSupplierId(id);
                  const s = suppliers.find((item) => item._id === id);
                  setSupplierName(s ? s.name : '');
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS}>{isEditMode ? 'Order Status' : 'Initial Status'}</label>
              {isLockedToSent ? (
                <div className={`${INPUT_CLS} flex items-center text-slate-600 dark:text-zinc-300 opacity-85`}>
                  Sent to Supplier
                </div>
              ) : (
                <SalonSelect
                  value={status}
                  onValueChange={(v) => setStatus(v as 'draft' | 'ordered')}
                  className={INPUT_CLS}
                >
                  <option value="ordered">Send to Supplier (WhatsApp PDF)</option>
                  <option value="draft">Save as Draft</option>
                </SalonSelect>
              )}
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
        id: 'po-notes',
        content: (
          <div>
            <label className={LABEL_CLS} htmlFor="po-notes">Order Notes</label>
            <textarea
              id="po-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Delivery instructions or supplier note (pricing added on invoice GRN)"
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
      ...(lines.length === 0
        ? [
            {
              id: 'po-lines-empty',
              content: (
                <div className={`${CARD_CLS} text-center py-5`}>
                  <Package className="w-5 h-5 text-slate-400 mx-auto mb-1.5" />
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Select products above to build this purchase order.
                  </p>
                </div>
              ),
            },
          ]
        : lines.map((line, idx) => (
            {
              id: `po-line-${line.productId}`,
              content: (
                <div className={`${CARD_CLS} !p-2.5 space-y-2`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-medium text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                        {line.productName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                        {line.sku} · Total {line.orderedQty} pcs
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(line.minQty && line.minQty > 1)}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0 disabled:opacity-40"
                      aria-label="Remove line"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Batches / Cartons</label>
                      <input
                        type="number"
                        min="1"
                        value={line.batchCount}
                        onChange={(e) => {
                          const bc = Math.max(1, Math.floor(Number(e.target.value || 1)));
                          setLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    batchCount: bc,
                                    orderedQty: Math.max(item.minQty || 1, bc * item.piecesPerBatch),
                                  }
                                : item
                            )
                          );
                        }}
                        className={`${INPUT_CLS} lg:!min-h-[32px] lg:!px-2 tabular-nums`}
                      />
                    </div>
                    <div className="min-w-0">
                      <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Pcs per Batch</label>
                      <input
                        type="number"
                        min="1"
                        value={line.piecesPerBatch}
                        onChange={(e) => {
                          const ppb = Math.max(1, Math.floor(Number(e.target.value || 1)));
                          setLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    piecesPerBatch: ppb,
                                    orderedQty: Math.max(item.minQty || 1, item.batchCount * ppb),
                                  }
                                : item
                            )
                          );
                        }}
                        className={`${INPUT_CLS} lg:!min-h-[32px] lg:!px-2 tabular-nums`}
                      />
                    </div>
                  </div>
                </div>
              ),
            }
          ))),
      {
        id: 'po-qty-summary',
        content: (
          <div className={`${CARD_CLS} !p-3 space-y-1 text-xs tabular-nums`}>
            <div className="flex justify-between text-slate-500 dark:text-zinc-400">
              <span>Line Items</span>
              <span>{lines.length} SKU{lines.length === 1 ? '' : 's'}</span>
            </div>
            <div className="flex justify-between font-semibold text-slate-900 dark:text-white pt-1 border-t border-slate-200/70 dark:border-white/10">
              <span>Total Requested Quantity</span>
              <span>{totalOrderUnits} pcs</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 pt-0.5">
              Pricing, GST &amp; supplier invoice discounts are recorded later during Goods Receipt (GRN).
            </p>
          </div>
        ),
      },
    ],
    [
      availableProducts,
      expectedDeliveryDate,
      handleAddLine,
      isEditMode,
      isLockedToSent,
      lines,
      notes,
      pickerProductId,
      status,
      supplierId,
      supplierName,
      suppliers,
      totalOrderUnits,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={isEditMode ? `Edit ${initialOrder?.poNumber}` : 'New Purchase Order'}
        subtitle={
          isEditMode
            ? 'Update supplier, delivery ETA, or requested quantities'
            : 'Request stock quantities from supplier — invoice pricing logged at GRN'
        }
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        focusLastPageToken={poLineFocusToken}
        resetKey={
          initialOrder
            ? `po-edit-${initialOrder._id}-${initialOrder.updatedAt || ''}`
            : `po-new-${initialSupplierId || 'none'}-${initialProducts?.length || 0}`
        }
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={
          isEditMode
            ? isLockedToSent
              ? 'Save PO Changes'
              : status === 'ordered'
                ? 'Save & Send PDF'
                : 'Save Draft Changes'
            : status === 'draft'
              ? 'Save Draft PO'
              : 'Send PO via WhatsApp'
        }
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
    lineIndex: number;
    productId: string;
    receivedQty: number;
    damagedQty: number;
    unitCost: number;
    unitCostTaxInclusive?: boolean;
    gstRate?: number;
    batchCount?: number;
    piecesPerBatch?: number;
    batchNumber?: string;
    barcode?: string;
    expiryDate?: string;
  }>;
  discountAmount?: number;
  freightCharges?: number;
  paymentMethod: PoPaymentMethod;
  paymentStatus: PoPaymentStatus;
  vendorInvoiceNumber?: string;
}

interface PurchaseOrderInspectorDrawerProps {
  order: SalonPurchaseOrder;
  products?: SalonProduct[];
  settings?: SalonInventorySettings;
  isSubmitting: boolean;
  onClose: () => void;
  onEditOrder?: (order: SalonPurchaseOrder) => void;
  onUpdateStatus: (orderId: string, status: 'ordered' | 'cancelled') => Promise<void>;
  onSendWhatsapp?: (order: SalonPurchaseOrder) => Promise<void>;
  onDownloadPdf?: (order: SalonPurchaseOrder) => Promise<void>;
  onRequestCancelOrder?: (order: SalonPurchaseOrder, anchorRect: DOMRect | null) => void;
  onRequestDeleteOrder?: (order: SalonPurchaseOrder, anchorRect: DOMRect | null) => void;
  onReceiveGrn: (orderId: string, payload: GrnReceivePayload) => Promise<void>;
  initialReceiveMode?: boolean;
}

export const PurchaseOrderInspectorDrawer: React.FC<PurchaseOrderInspectorDrawerProps> = ({
  order,
  products = [],
  settings: settingsProp,
  isSubmitting,
  onClose,
  onEditOrder,
  onUpdateStatus,
  onSendWhatsapp,
  onDownloadPdf,
  onRequestCancelOrder,
  onRequestDeleteOrder,
  onReceiveGrn,
  initialReceiveMode = false,
}) => {
  const settings = settingsProp || DEFAULT_INVENTORY_SETTINGS;
  const canReceive = order.status !== 'received' && order.status !== 'cancelled';
  const [receiveMode, setReceiveMode] = useState(initialReceiveMode && canReceive);
  const [view, setView] = useState<'overview' | 'items'>('overview');
  const [itemsPage, setItemsPage] = useState(1);
  const itemsBodyRef = useRef<HTMLDivElement>(null);
  const [paymentMethod, setPaymentMethod] = useState<PoPaymentMethod>(
    order.paymentMethod || 'bank_transfer'
  );
  const [paymentStatus, setPaymentStatus] = useState<PoPaymentStatus>('paid');
  const [vendorInvoiceNumber, setVendorInvoiceNumber] = useState('');
  const [grnDiscountAmount, setGrnDiscountAmount] = useState(String(order.discountAmount ?? 0));
  const [grnFreightCharges, setGrnFreightCharges] = useState(String(order.freightCharges ?? 0));
  const [grnError, setGrnError] = useState<string | null>(null);

  const gstRates = useMemo(
    () => (settings.availableGstRates?.length ? settings.availableGstRates : [0, 5, 12, 18, 28]),
    [settings.availableGstRates]
  );

  const buildGrnLines = useCallback(
    () =>
      order.items.map((item) => {
        const alreadyReceived = Number(item.receivedQty || 0);
        const alreadyDamaged = Number(item.damagedQty || 0);
        const remaining = Math.max(0, Number(item.orderedQty || 0) - alreadyReceived - alreadyDamaged);
        const piecesPerBatch = Math.max(1, Number(item.piecesPerBatch || 1));
        const catalogProduct = products.find((p) => p._id === item.productId);
        const prefillCost =
          Number(item.unitCost || 0) > 0
            ? Number(item.unitCost)
            : Number(catalogProduct?.costPrice || 0);
        const prefillGst =
          Number(item.gstRate || 0) > 0
            ? Number(item.gstRate)
            : Number(catalogProduct?.gstRate ?? settings.defaultGstRate ?? 18);
        return {
          productId: item.productId,
          productName: item.productName,
          sku: item.sku,
          orderedQty: item.orderedQty,
          alreadyReceived,
          alreadyDamaged,
          remainingAllowed: remaining,
          piecesPerBatch,
          batchCount: Math.max(1, round4(remaining / piecesPerBatch)),
          receivedQty: remaining,
          damagedQty: 0,
          unitCost: prefillCost,
          unitCostTaxInclusive: Boolean(item.unitCostTaxInclusive),
          gstRate: prefillGst,
          batchNumber: item.batchNumber || '',
          barcode: catalogProduct?.barcode || '',
          expiryDate: item.expiryDate ? item.expiryDate.slice(0, 10) : '',
        };
      }),
    [order.items, products, settings.defaultGstRate]
  );

  const [grnLines, setGrnLines] = useState(buildGrnLines);
  const [expandedGrnLines, setExpandedGrnLines] = useState<Record<number, boolean>>({});
  const grnBarcodeRefs = useRef<Record<number, HTMLInputElement | null>>({});
  const [grnBarcodeFallbackHint, setGrnBarcodeFallbackHint] = useState<Record<number, string>>({});

  const currentOrderSyncKey = `${order._id}-${order.status}-${order.items.map((i) => `${i.receivedQty}:${i.damagedQty}:${i.orderedQty}`).join(',')}-${initialReceiveMode ? '1' : '0'}`;
  const [prevOrderSyncKey, setPrevOrderSyncKey] = useState(currentOrderSyncKey);
  if (prevOrderSyncKey !== currentOrderSyncKey) {
    setPrevOrderSyncKey(currentOrderSyncKey);
    setView('overview');
    setItemsPage(1);
    setReceiveMode(initialReceiveMode && order.status !== 'received' && order.status !== 'cancelled');
    setPaymentMethod(order.paymentMethod || 'bank_transfer');
    setPaymentStatus('paid');
    setVendorInvoiceNumber('');
    setGrnDiscountAmount(String(order.discountAmount ?? 0));
    setGrnFreightCharges(String(order.freightCharges ?? 0));
    setExpandedGrnLines({});
    setGrnError(null);
    setGrnLines(buildGrnLines());
  }

  const itemsSubpageSize = useInspectorSubpageSize(
    !receiveMode && view === 'items',
    itemsBodyRef,
    68,
    2,
    8,
    4
  );
  const pagedOrderItems = useMemo(
    () => paginateSalonItems(order.items, itemsPage, itemsSubpageSize).pagedItems,
    [order.items, itemsPage, itemsSubpageSize]
  );

  const statusMeta = getPoStatusMeta(order.status);
  const totalOrderedUnits = order.items.reduce((s, item) => s + Number(item.orderedQty || 0), 0);
  const totalReceivedUnits = order.items.reduce((s, item) => s + Number(item.receivedQty || 0), 0);
  const totalDamagedUnits = order.items.reduce((s, item) => s + Number(item.damagedQty || 0), 0);

  const grnPreview = useMemo(() => {
    let subEx = 0;
    for (const l of grnLines) {
      if (l.receivedQty <= 0) continue;
      const exUnit = l.unitCostTaxInclusive
        ? round4(l.unitCost / (1 + l.gstRate / 100))
        : l.unitCost;
      subEx = round2(subEx + l.receivedQty * exUnit);
    }
    const disc = Math.max(0, round2(Number(grnDiscountAmount || 0)));
    const freight = Math.max(0, round2(Number(grnFreightCharges || 0)));
    let tax = 0;
    for (const l of grnLines) {
      if (l.receivedQty <= 0) continue;
      const exUnit = l.unitCostTaxInclusive
        ? round4(l.unitCost / (1 + l.gstRate / 100))
        : l.unitCost;
      const lineSub = round2(l.receivedQty * exUnit);
      const share = subEx > 0 ? lineSub / subEx : 0;
      const taxable = Math.max(0, round2(lineSub - disc * share));
      tax = round2(tax + (taxable * l.gstRate) / 100);
    }
    const netSub = Math.max(0, round2(subEx - disc));
    return {
      subtotal: netSub,
      taxAmount: tax,
      freightCharges: freight,
      total: round2(netSub + tax + freight),
    };
  }, [grnLines, grnDiscountAmount, grnFreightCharges]);

  const handleGrnSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const activeLines = grnLines
      .map((l, idx) => ({ l, idx }))
      .filter(({ l }) => l.receivedQty > 0 || l.damagedQty > 0);
    if (activeLines.length === 0) {
      setGrnError('Enter at least 1 received or damaged unit to post this GRN.');
      return;
    }
    setGrnError(null);
    await onReceiveGrn(order._id, {
      items: activeLines.map(({ l, idx }) => ({
        lineIndex: idx,
        productId: l.productId,
        receivedQty: l.receivedQty,
        damagedQty: l.damagedQty,
        unitCost: l.unitCost,
        unitCostTaxInclusive: l.unitCostTaxInclusive,
        gstRate: l.gstRate,
        batchCount: Math.max(1, round4(Math.max(1, l.receivedQty) / l.piecesPerBatch)),
        piecesPerBatch: l.piecesPerBatch,
        batchNumber: l.batchNumber.trim() || undefined,
        barcode: l.barcode.trim() || undefined,
        expiryDate: l.expiryDate || undefined,
      })),
      discountAmount: Math.max(0, Number(grnDiscountAmount || 0)),
      freightCharges: Math.max(0, Number(grnFreightCharges || 0)),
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
            Confirm delivered units, supplier invoice pricing, and optional barcode or lot details. Completing dispatches a receipt summary to the supplier.
          </p>
        ),
      },
      ...grnLines.map((line, idx) => {
        const lineRates = Array.from(new Set([...gstRates, line.gstRate])).sort((a, b) => a - b);
        const isExpanded = Boolean(expandedGrnLines[idx]);
        const hasOptionalMeta = Boolean(line.barcode || line.batchNumber || line.expiryDate);
        return {
          id: `grn-line-${idx}-${line.productId}-${isExpanded ? 'open' : 'shut'}`,
          content: (
            <div className={`${CARD_CLS} !p-2.5 space-y-2`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                    {line.productName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    Pending {line.remainingAllowed} of {line.orderedQty} · GST {line.gstRate}% ({line.unitCostTaxInclusive ? 'Incl' : 'Excl'})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setExpandedGrnLines((prev) => ({ ...prev, [idx]: !prev[idx] }))
                  }
                  className={`h-6 px-2 rounded-md text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer transition ${
                    isExpanded
                      ? 'bg-teal-600/15 text-teal-700 dark:text-teal-300'
                      : 'bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  <span>{isExpanded ? 'Hide Details' : hasOptionalMeta ? 'Details •' : 'GST / Lot / Barcode'}</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="min-w-0">
                  <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Good Qty</label>
                  <input
                    type="number"
                    min="0"
                    max={line.remainingAllowed}
                    value={line.receivedQty}
                    onChange={(e) => {
                      const maxGood = Math.max(0, line.remainingAllowed - line.damagedQty);
                      const v = Math.min(maxGood, Math.max(0, Math.floor(Number(e.target.value || 0))));
                      setGrnError(null);
                      setGrnLines((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, receivedQty: v } : item))
                      );
                    }}
                    className={`${INPUT_CLS} lg:!min-h-[30px] lg:!px-2 tabular-nums`}
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Damaged</label>
                  <input
                    type="number"
                    min="0"
                    max={line.remainingAllowed}
                    value={line.damagedQty}
                    onChange={(e) => {
                      const maxDam = Math.max(0, line.remainingAllowed - line.receivedQty);
                      const v = Math.min(maxDam, Math.max(0, Math.floor(Number(e.target.value || 0))));
                      setGrnError(null);
                      setGrnLines((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, damagedQty: v } : item))
                      );
                    }}
                    className={`${INPUT_CLS} lg:!min-h-[30px] lg:!px-2 tabular-nums`}
                  />
                </div>
                <div className="min-w-0">
                  <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Invoice ₹/pc</label>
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
                    className={`${INPUT_CLS} lg:!min-h-[30px] lg:!px-2 tabular-nums`}
                  />
                </div>
              </div>
              {isExpanded && (
                <div className="pt-1.5 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">GST %</label>
                      <div className="flex items-center gap-1.5">
                        <SalonSelect
                          value={String(line.gstRate)}
                          onValueChange={(v) => {
                            const rate = Math.min(100, Math.max(0, Number(v || 0)));
                            setGrnLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, gstRate: rate } : item))
                            );
                          }}
                          className={`${INPUT_CLS} lg:!min-h-[30px] lg:!px-1.5 tabular-nums`}
                        >
                          {lineRates.map((r) => (
                            <option key={r} value={String(r)}>{r}%</option>
                          ))}
                        </SalonSelect>
                        <button
                          type="button"
                          onClick={() =>
                            setGrnLines((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, unitCostTaxInclusive: !item.unitCostTaxInclusive } : item
                              )
                            )
                          }
                          className={`min-h-[44px] lg:min-h-0 lg:h-[30px] px-2.5 lg:px-2 rounded-lg text-[10.5px] font-semibold shrink-0 cursor-pointer transition ${
                            line.unitCostTaxInclusive
                              ? 'bg-teal-600/15 text-teal-700 dark:text-teal-300'
                              : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {line.unitCostTaxInclusive ? 'Incl' : 'Excl'}
                        </button>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <label className="text-[11px] text-slate-500 dark:text-zinc-400 block mb-0.5">Barcode (optional)</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          ref={(el) => {
                            grnBarcodeRefs.current[idx] = el;
                          }}
                          value={line.barcode}
                          onChange={(e) => {
                            const v = e.target.value;
                            setGrnLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, barcode: v } : item))
                            );
                          }}
                          placeholder="Scan or type EAN"
                          className={`${INPUT_CLS} flex-1 min-w-0 lg:!min-h-[30px] lg:!px-2 font-mono placeholder:normal-case placeholder:font-sans`}
                        />
                        <SalonBarcodeScanButton
                          compact
                          title="Scan barcode into GRN line"
                          onScan={(code) => {
                            setGrnBarcodeFallbackHint((prev) => {
                              if (!prev[idx]) return prev;
                              const next = { ...prev };
                              delete next[idx];
                              return next;
                            });
                            setGrnLines((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, barcode: code } : item))
                            );
                          }}
                          onFallbackManual={(reason) => {
                            setGrnBarcodeFallbackHint((prev) => ({ ...prev, [idx]: reason }));
                            grnBarcodeRefs.current[idx]?.focus();
                          }}
                        />
                      </div>
                      {grnBarcodeFallbackHint[idx] && (
                        <p className="mt-1 text-[10.5px] text-amber-700 dark:text-amber-300 leading-snug">
                          {grnBarcodeFallbackHint[idx]}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={line.batchNumber}
                      onChange={(e) =>
                        setGrnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, batchNumber: e.target.value } : item))
                        )
                      }
                      placeholder="Batch / Lot #"
                      className={`${INPUT_CLS} lg:!min-h-[30px] lg:!px-2 font-mono placeholder:normal-case placeholder:font-sans`}
                    />
                    <SalonDatePicker
                      value={line.expiryDate}
                      onValueChange={(val) =>
                        setGrnLines((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, expiryDate: val } : item))
                        )
                      }
                      placeholder="Expiry date"
                      className={`${INPUT_CLS} lg:!min-h-[30px] lg:!px-2`}
                    />
                  </div>
                </div>
              )}
            </div>
          ),
        };
      }),
      {
        id: 'grn-disc-freight',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="grn-disc">Invoice Discount (₹)</label>
              <input
                id="grn-disc"
                type="number"
                min="0"
                step="0.01"
                value={grnDiscountAmount}
                onChange={(e) => setGrnDiscountAmount(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="grn-freight">Freight Allocated (₹)</label>
              <input
                id="grn-freight"
                type="number"
                min="0"
                step="0.01"
                value={grnFreightCharges}
                onChange={(e) => setGrnFreightCharges(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'grn-payment',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
        id: 'grn-invoice-summary',
        content: (
          <div className="space-y-2">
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
            <div className={`${CARD_CLS} !p-2.5 flex items-center justify-between text-xs tabular-nums`}>
              <span className="text-slate-500 dark:text-zinc-400">
                GRN Payable (Net + GST + Freight)
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {formatInr(grnPreview.total)}
              </span>
            </div>
          </div>
        ),
      },
    ];

    return (
      <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
        <DrawerHeader
          title={`Receive GRN · ${order.poNumber}`}
          subtitle={order.supplierName}
          leadingAction={
            <button
              type="button"
              onClick={() => setReceiveMode(false)}
              aria-label="Back to purchase order"
              className="tahoe-touch-target relative mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          }
          onClose={onClose}
        />
        <SalonPagedForm
          blocks={grnBlocks}
          resetKey={`grn-${order._id}`}
          onSubmit={handleGrnSubmit}
          onCancel={() => setReceiveMode(false)}
          cancelLabel="Back"
          submitLabel="Post GRN"
          isSubmitting={isSubmitting}
          topBanner={grnError ? <div className={AMBER_BANNER_CLS}>{grnError}</div> : undefined}
          bodyClassName="!pt-2"
          footerClassName="!bg-transparent !border-t-0"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={order.poNumber}
        subtitle={order.supplierName}
        badge={
          <span className={statusMeta.cls}>
            {statusMeta.label}
          </span>
        }
        onClose={onClose}
      />

      <div className="px-4 pb-2.5 shrink-0">
        <SalonSegmentedControl<'overview' | 'items'>
          layoutId={`inv-po-tabs-${order._id}`}
          ariaLabel="Purchase order inspector sections"
          compact={false}
          shape="rect"
          equalWidth={true}
          className="w-full"
          buttonClassName="text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
          value={view}
          onChange={(nextView) => {
            if (nextView === 'items') setItemsPage(1);
            setView(nextView);
          }}
          options={[
            { value: 'overview', label: 'Overview' },
            { value: 'items', label: `Line Items (${order.items.length})` },
          ]}
        />
      </div>

      {view === 'overview' ? (
        <>
          <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2.5">
            <SalonInspectorOverviewCard
              title="Order Overview"
              className="shrink-0"
              footerRows={
                Number(order.totalAmount || 0) > 0 || (order.grnReceipts?.length || 0) > 0 ? (
                  <SalonInspectorKvRow
                    label="Total Invoice Value"
                    value={formatInr(order.totalAmount)}
                    emphasis
                    tabular
                  />
                ) : (
                  <SalonInspectorKvRow
                    label="Total Requested Qty"
                    value={`${totalOrderedUnits} pcs`}
                    emphasis
                    tabular
                  />
                )
              }
            >
              <SalonInspectorKvRow label="Supplier" value={order.supplierName} />
              <SalonInspectorKvRow
                label="Vendor Invoice #"
                value={order.vendorInvoiceNumber ? <span className="font-mono">{order.vendorInvoiceNumber}</span> : null}
                tabular
              />
              <SalonInspectorKvRow
                label="Units Received"
                value={
                  totalDamagedUnits > 0
                    ? `${totalReceivedUnits} / ${totalOrderedUnits} units (${totalDamagedUnits} damaged)`
                    : `${totalReceivedUnits} / ${totalOrderedUnits} units`
                }
                tabular
              />
              <SalonInspectorKvRow
                label="Subtotal"
                value={formatInr(order.subtotal)}
                tabular
              />
              <SalonInspectorKvRow
                label="GST / Disc / Freight"
                value={`${formatInr(order.taxAmount)} tax · -${formatInr(Number(order.discountAmount || 0))} disc · +${formatInr(Number(order.freightCharges || 0))} frt`}
                tabular
              />
              <SalonInspectorKvRow
                label="Payment & GRN"
                value={`${order.paymentStatus || 'unpaid'}${order.paymentMethod ? ` · ${order.paymentMethod.replace('_', ' ')}` : ''}${order.grnReceipts?.length ? ` (${order.grnReceipts.length} GRN)` : ''}`}
              />
              <SalonInspectorKvRow
                label="Expected Delivery"
                value={formatShortDate(order.expectedDeliveryDate)}
                tabular
              />
              <SalonInspectorKvRow
                label="Created"
                value={`${formatShortDate(order.createdAt)}${order.createdBy ? ` · ${order.createdBy}` : ''}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Received On"
                value={order.receivedAt ? formatShortDate(order.receivedAt) : null}
                tabular
              />
              <SalonInspectorKvRow
                label="Expense Ledger"
                value={order.linkedExpenseId ? 'Linked' : 'Not linked'}
              />
              <SalonInspectorKvRow label="Notes" value={order.notes?.trim() || null} />
            </SalonInspectorOverviewCard>
          </div>

          <div className="shrink-0 px-4 pt-2 pb-3 sm:pb-4 lg:pb-3.5 flex flex-wrap lg:flex-nowrap items-center gap-1.5 !bg-transparent !border-t-0">
            {onDownloadPdf && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void onDownloadPdf(order)}
                data-tahoe-tooltip="Download PO PDF"
                aria-label="Download PO PDF"
                className="tahoe-touch-target relative min-h-[38px] sm:min-h-[36px] px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>PDF</span>
              </button>
            )}
            {(order.status === 'draft' || order.status === 'ordered') && onEditOrder && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => onEditOrder(order)}
                data-tahoe-tooltip="Edit Purchase Order"
                aria-label="Edit Purchase Order"
                className="tahoe-touch-target relative min-h-[38px] sm:min-h-[36px] w-9 px-0 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Edit2 className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {order.status !== 'cancelled' && onSendWhatsapp && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void onSendWhatsapp(order)}
                data-tahoe-tooltip={order.status === 'draft' ? 'Send PO on WhatsApp' : 'Send WhatsApp PDF'}
                className="tahoe-touch-target relative flex-1 min-w-0 min-h-[38px] sm:min-h-[36px] px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 border border-slate-200/85 dark:border-white/10 text-emerald-700 dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5 shrink-0" />
                <span>{order.status === 'draft' ? 'Send WA' : 'WhatsApp'}</span>
              </button>
            )}
            {order.status === 'draft' && !onSendWhatsapp && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void onUpdateStatus(order._id, 'ordered')}
                className="tahoe-touch-target relative flex-1 min-w-0 min-h-[38px] sm:min-h-[36px] px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition cursor-pointer disabled:opacity-60"
              >
                <Truck className="w-3.5 h-3.5 shrink-0" />
                <span>Mark Sent</span>
              </button>
            )}
            {(order.status === 'draft' || order.status === 'ordered') && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  if (onRequestCancelOrder) onRequestCancelOrder(order, rect);
                  else void onUpdateStatus(order._id, 'cancelled');
                }}
                data-tahoe-tooltip="Cancel Purchase Order"
                aria-label="Cancel Purchase Order"
                className="tahoe-touch-target relative min-h-[38px] sm:min-h-[36px] w-9 px-0 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200/85 dark:border-white/10 text-rose-700 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                <X className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {(order.status === 'draft' || order.status === 'cancelled') && onRequestDeleteOrder && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={(e) => onRequestDeleteOrder(order, e.currentTarget.getBoundingClientRect())}
                data-tahoe-tooltip="Delete Purchase Order"
                aria-label="Delete Purchase Order"
                className="tahoe-touch-target relative min-h-[38px] sm:min-h-[36px] w-9 px-0 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200/85 dark:border-white/10 text-rose-700 dark:text-rose-400 text-xs font-semibold inline-flex items-center justify-center transition cursor-pointer disabled:opacity-60 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
            {canReceive ? (
              <button
                type="button"
                onClick={() => setReceiveMode(true)}
                className="flex-1 min-w-0 min-h-[38px] sm:min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-2xs transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Receive GRN</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-w-0 min-h-[38px] sm:min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-2xs transition cursor-pointer"
              >
                <span>Done</span>
              </button>
            )}
          </div>
        </>
      ) : (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div
            ref={itemsBodyRef}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-2 space-y-2"
          >
            {pagedOrderItems.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className={`${CARD_CLS} !p-3 flex items-start justify-between gap-2`}>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                    {item.productName}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                    {item.sku} · {item.batchCount || 1} × {item.piecesPerBatch || 1} pcs
                    {Number(item.unitCost || 0) > 0
                      ? ` · ${formatInr(item.unitCost, 'exact')}/pc · GST ${item.gstRate}%`
                      : ''}
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    {item.receivedQty || 0} / {item.orderedQty}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {item.damagedQty
                      ? `${item.damagedQty} damaged`
                      : Number(item.lineTotal || 0) > 0
                        ? formatInr(item.lineTotal)
                        : 'Qty only'}
                  </div>
                </div>
              </div>
            ))}
          </div>
          {order.items.length > itemsSubpageSize && (
            <div className="shrink-0 px-4 py-2.5 flex items-center justify-end gap-2">
              <SalonListPagination
                totalItems={order.items.length}
                currentPage={itemsPage}
                pageSize={itemsSubpageSize}
                onPageChange={setItemsPage}
              />
            </div>
          )}
        </div>
      )}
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
  unit?: string;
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
  const [productIdState, setProductIdState] = useState('');
  const productId = productIdState || inStockProducts[0]?._id || '';
  const selectedProduct = products.find((p) => p._id === productId);
  const [quantity, setQuantity] = useState('1');
  const [unitState, setUnitState] = useState<string>('');
  const unit = unitState || selectedProduct?.unitOfMeasure || 'pcs';
  const [staffId, setStaffId] = useState('');
  const [reason, setReason] = useState<string>(USAGE_REASON_OPTIONS[0]);
  const [notes, setNotes] = useState('');

  const availableUnits = useMemo(() => {
    if (!selectedProduct) return ['pcs'];
    const inferred = inferNetContentFromVolume(selectedProduct.volume, selectedProduct.unitOfMeasure);
    const cUnit = selectedProduct.contentUnit || inferred.contentUnit;
    const uom = selectedProduct.unitOfMeasure || 'pcs';
    return Array.from(new Set([uom, ...(cUnit !== 'pcs' ? [cUnit] : [])]));
  }, [selectedProduct]);

  const conversion = useMemo(() => {
    if (!selectedProduct) return { piecesRequired: 0, contentRequired: 0 };
    return convertRecipeQtyToBatchUnits({
      qty: Math.max(0, Number(quantity || 0)),
      recipeUnit: unit,
      product: selectedProduct,
    });
  }, [quantity, unit, selectedProduct]);

  const exceedsStock = Boolean(
    selectedProduct && conversion.piecesRequired > selectedProduct.stockLevel + 0.0005
  );

  const handleProductChange = useCallback(
    (pid: string) => {
      setProductIdState(pid);
      const next = products.find((p) => p._id === pid);
      if (next) {
        const inferred = inferNetContentFromVolume(next.volume, next.unitOfMeasure);
        const cUnit = next.contentUnit || inferred.contentUnit;
        setUnitState(cUnit !== 'pcs' && next.category === 'Professional_Supply' ? cUnit : next.unitOfMeasure || 'pcs');
        setQuantity(cUnit !== 'pcs' && next.category === 'Professional_Supply' ? '30' : '1');
      }
    },
    [products]
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!productId || exceedsStock) return;
    const staffMatch = staffList.find((s) => s._id === staffId);
    await onSubmit({
      productId,
      type: usageType,
      quantity: Math.max(0.01, round4(Number(quantity || 1))),
      unit,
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
              required
              searchable
              searchPlaceholder="Select in-stock product — type SKU or name"
              data-field-label="Product"
              value={productId}
              onValueChange={handleProductChange}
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
        id: 'usage-qty-unit',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="usage-qty">
                Quantity *
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="usage-qty"
                  type="number"
                  min="0.01"
                  step="0.5"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className={`${INPUT_CLS} tabular-nums`}
                />
                {availableUnits.length > 1 ? (
                  <SalonSelect
                    value={unit}
                    onValueChange={setUnitState}
                    className={`${INPUT_CLS} !w-20 shrink-0`}
                  >
                    {availableUnits.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </SalonSelect>
                ) : (
                  <span className="text-xs text-slate-500 dark:text-zinc-400 px-2 shrink-0">{unit}</span>
                )}
              </div>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS}>Stylist / Staff</label>
              <SalonSelect
                searchable
                searchPlaceholder="Unassigned — type staff name"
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
                <div className={`${CARD_CLS} !p-3 space-y-1 text-xs tabular-nums`}>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Stock Equivalent</span>
                    <span className={exceedsStock ? 'font-semibold text-rose-600 dark:text-rose-400' : 'font-medium text-slate-800 dark:text-zinc-200'}>
                      {conversion.piecesRequired} / {selectedProduct.stockLevel} {selectedProduct.unitOfMeasure || 'pcs'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-zinc-400">Estimated COGS Impact</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatInr(round2(conversion.piecesRequired * selectedProduct.costPrice), 'exact')}
                    </span>
                  </div>
                </div>
              ),
            },
          ]
        : []),
    ],
    [
      availableUnits,
      conversion.piecesRequired,
      exceedsStock,
      handleProductChange,
      inStockProducts,
      notes,
      productId,
      quantity,
      reason,
      selectedProduct,
      staffId,
      staffList,
      unit,
      usageType,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Log Usage or Wastage"
        subtitle="Deducts FEFO/FIFO lot content and logs COGS impact"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey="usage-log"
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel={usageType === 'wastage' ? 'Log Wastage' : 'Log Backbar Use'}
        submitDisabled={!productId || inStockProducts.length === 0 || exceedsStock}
        topBanner={
          exceedsStock && selectedProduct ? (
            <div className={AMBER_BANNER_CLS}>
              Requested {conversion.piecesRequired} {selectedProduct.unitOfMeasure || 'pcs'} exceeds {selectedProduct.stockLevel} available.
            </div>
          ) : undefined
        }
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
    const inferred = inferNetContentFromVolume(p.volume, p.unitOfMeasure);
    const cUnit = p.contentUnit || inferred.contentUnit;
    const defaultUnit = cUnit !== 'pcs' ? cUnit : p.unitOfMeasure || 'pcs';
    setConsumables((prev) => [
      ...prev,
      {
        productId: p._id,
        productName: p.name,
        sku: p.sku,
        qtyPerService: cUnit !== 'pcs' ? 30 : 1,
        unit: defaultUnit,
      },
    ]);
  };

  const productLoadTotal = useMemo(() => {
    let load = 0;
    for (const item of consumables) {
      const prod = products.find((p) => p._id === item.productId);
      if (!prod) continue;
      const conv = convertRecipeQtyToBatchUnits({
        qty: item.qtyPerService,
        recipeUnit: item.unit,
        product: prod,
      });
      load = round2(load + conv.piecesRequired * Number(prod.costPrice || 0));
    }
    return load;
  }, [consumables, products]);

  const serviceNetMargin = round2(Number(recipe.price || 0) - productLoadTotal);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await onSubmit(recipe._id, consumables);
  };

  const blocks: SalonPagedFormBlock[] = [
    {
      id: 'recipe-summary',
      content: (
        <div className={`${CARD_CLS} !p-3 space-y-1 text-xs tabular-nums`}>
          <div className="flex justify-between text-slate-500 dark:text-zinc-400">
            <span>Service Price</span>
            <span>{formatInr(recipe.price)}</span>
          </div>
          <div className="flex justify-between text-slate-500 dark:text-zinc-400">
            <span>Estimated Backbar Product Load</span>
            <span className="font-semibold text-slate-900 dark:text-white">{formatInr(productLoadTotal, 'exact')}</span>
          </div>
          <div className="flex justify-between font-semibold pt-1 border-t border-slate-200/70 dark:border-white/10">
            <span className="text-slate-700 dark:text-zinc-300">Net Contribution (After Product Load)</span>
            <span className={serviceNetMargin < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}>
              {formatInr(serviceNetMargin, 'exact')}
            </span>
          </div>
        </div>
      ),
    },
    {
      id: 'recipe-picker',
      content: (
        <div>
          <label className={LABEL_CLS}>Add Consumable SKU</label>
          <SalonSelect searchable searchPlaceholder="Choose a product — type name" value={pickerId} onValueChange={handleAdd} className={INPUT_CLS}>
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
    ...(consumables.length === 0
      ? [
          {
            id: 'recipe-empty',
            content: (
              <div className={`${CARD_CLS} text-center py-6 text-xs text-slate-500 dark:text-zinc-400`}>
                No consumables linked yet.
              </div>
            ),
          },
        ]
      : Array.from({ length: Math.ceil(consumables.length / 2) }, (_, chunkIdx) => {
          const sliceStart = chunkIdx * 2;
          const pair = consumables.slice(sliceStart, sliceStart + 2);
          return {
            id: `recipe-chunk-${chunkIdx}`,
            content: (
              <div className="space-y-2">
                {pair.map((item, offset) => {
                  const idx = sliceStart + offset;
                  const prod = products.find((p) => p._id === item.productId);
                  const inferred = prod ? inferNetContentFromVolume(prod.volume, prod.unitOfMeasure) : null;
                  const cUnit = prod?.contentUnit || inferred?.contentUnit || 'pcs';
                  const uom = prod?.unitOfMeasure || 'pcs';
                  const unitOptions = Array.from(new Set([item.unit || uom, uom, ...(cUnit !== 'pcs' ? [cUnit] : [])]));
                  const conv = prod
                    ? convertRecipeQtyToBatchUnits({ qty: item.qtyPerService, recipeUnit: item.unit, product: prod })
                    : { piecesRequired: item.qtyPerService };
                  const lineCost = round2(conv.piecesRequired * Number(prod?.costPrice || 0));

                  return (
                    <div key={item.productId} className={`${CARD_CLS} !p-3 flex items-center justify-between gap-2`}>
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-slate-900 dark:text-white leading-snug">
                          {item.productName}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 tabular-nums">
                          {item.sku || 'SKU'} · {formatInr(lineCost, 'exact')}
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
                          className={`${INPUT_CLS} !w-14 !min-h-[38px] sm:!min-h-[32px] !px-2 text-right tabular-nums`}
                        />
                        <SalonSelect
                          value={item.unit || uom}
                          onValueChange={(u) =>
                            setConsumables((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, unit: u } : c))
                            )
                          }
                          className={`${INPUT_CLS} !w-16 !min-h-[38px] sm:!min-h-[32px] !px-1.5`}
                        >
                          {unitOptions.map((u) => (
                            <option key={u} value={u}>{u}</option>
                          ))}
                        </SalonSelect>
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
                  );
                })}
              </div>
            ),
          };
        })),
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
  const [bulkError, setBulkError] = useState<string | null>(null);

  const hasChanges = Boolean(lowStockThreshold !== '' || parLevel !== '' || subCategory !== '');
  const conflictParBelowLow =
    lowStockThreshold !== '' &&
    parLevel !== '' &&
    Math.floor(Number(parLevel)) < Math.floor(Number(lowStockThreshold));

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!hasChanges) return;
    if (conflictParBelowLow) {
      setBulkError('Par level cannot be lower than the Reorder Point.');
      return;
    }
    setBulkError(null);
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="min-w-0">
            <label className={LABEL_CLS} htmlFor="bulk-low">Reorder Point</label>
            <input
              id="bulk-low"
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(e) => {
                setLowStockThreshold(e.target.value);
                setBulkError(null);
              }}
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
              onChange={(e) => {
                setParLevel(e.target.value);
                setBulkError(null);
              }}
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
        submitDisabled={!hasChanges || conflictParBelowLow}
        topBanner={
          bulkError || conflictParBelowLow ? (
            <div className={AMBER_BANNER_CLS}>
              {bulkError || 'Par level cannot be lower than the Reorder Point.'}
            </div>
          ) : undefined
        }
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
  const [catError, setCatError] = useState<string | null>(null);

  const countsByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of products) {
      const cat = p.subCategory || 'General';
      map[cat] = (map[cat] || 0) + 1;
    }
    return map;
  }, [products]);

  const handleAdd = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = newCat.trim();
    if (!trimmed) {
      setCatError('Enter a category name to add');
      return;
    }
    if (categories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setCatError(`"${trimmed}" already exists`);
      return;
    }
    setCatError(null);
    await onSaveCategories([...categories, trimmed]);
    setNewCat('');
  };

  const handleRenameCommit = useCallback(
    async (from: string) => {
      const trimmed = editValue.trim();
      setEditingCat(null);
      if (!trimmed || trimmed === from) return;
      const next = categories.map((c) => (c === from ? trimmed : c));
      await onSaveCategories(Array.from(new Set(next)), { from, to: trimmed });
    },
    [categories, editValue, onSaveCategories]
  );

  const handleDelete = useCallback(
    async (cat: string) => {
      if (categories.length <= 1) return;
      await onSaveCategories(categories.filter((c) => c !== cat));
    },
    [categories, onSaveCategories]
  );

  const blocks = useMemo<SalonPagedFormBlock[]>(() => {
    const chunkedCategories: SalonPagedFormBlock[] = [];
    for (let i = 0; i < categories.length; i += 2) {
      const pair = categories.slice(i, i + 2);
      chunkedCategories.push({
        id: `cat-chunk-${i}`,
        content: (
          <div className="space-y-1.5">
            {pair.map((cat) => {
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
                            void handleRenameCommit(cat);
                          } else if (e.key === 'Escape') {
                            setEditingCat(null);
                          }
                        }}
                        autoFocus
                        className={`${INPUT_CLS} !min-h-[38px] sm:!min-h-[32px]`}
                      />
                      <button
                        type="button"
                        onClick={() => void handleRenameCommit(cat)}
                        className="w-8 h-8 sm:w-7 sm:h-7 rounded-lg bg-teal-700 text-white inline-flex items-center justify-center shrink-0 cursor-pointer"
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
                          className="tahoe-touch-target relative w-8 h-8 sm:w-7 sm:h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                          aria-label={`Rename ${cat}`}
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={categories.length <= 1 || isSubmitting}
                          onClick={() => void handleDelete(cat)}
                          className="tahoe-touch-target relative w-8 h-8 sm:w-7 sm:h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center justify-center transition disabled:opacity-30 cursor-pointer"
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
        ),
      });
    }

    return chunkedCategories.length > 0
      ? chunkedCategories
      : [
          {
            id: 'cat-empty',
            content: (
              <div className={`${CARD_CLS} text-center py-6 text-xs text-slate-500 dark:text-zinc-400`}>
                No categories configured yet. Add one above.
              </div>
            ),
          },
        ];
  }, [
    categories,
    countsByCategory,
    editValue,
    editingCat,
    handleDelete,
    handleRenameCommit,
    isSubmitting,
  ]);

  return (
    <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Manage Categories"
        subtitle="Add, rename, or remove inventory product categories"
        onClose={onClose}
      />

      <form onSubmit={handleAdd} className="shrink-0 px-4 pt-1 pb-2 space-y-1.5">
        {catError && <div className={AMBER_BANNER_CLS}>{catError}</div>}
        <label className={LABEL_CLS} htmlFor="inv-new-cat">
          New Category Name
        </label>
        <div className="flex items-center gap-2">
          <input
            id="inv-new-cat"
            value={newCat}
            onChange={(e) => {
              setNewCat(e.target.value);
              if (catError) setCatError(null);
            }}
            placeholder="e.g. Keratin Care"
            className={`${INPUT_CLS} flex-1 min-w-0`}
          />
          <button
            type="submit"
            disabled={!newCat.trim() || isSubmitting}
            className="tahoe-touch-target min-h-[42px] lg:min-h-[34px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Add</span>
          </button>
        </div>
      </form>

      <SalonPagedForm
        blocks={blocks}
        resetKey={`inventory-categories-${categories.length}`}
        onSubmit={(e) => {
          e.preventDefault();
          onClose();
        }}
        onCancel={onClose}
        cancelLabel="Close"
        submitLabel="Done"
        submitIcon={<Check className="w-3.5 h-3.5" />}
        isSubmitting={isSubmitting}
        bodyClassName="!pt-1"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 12. INVENTORY ACCOUNTING & POLICY SETTINGS DRAWER (Full CRUD)
 * ────────────────────────────────────────────────────────────────────────── */
export interface InventorySettingsPayload {
  valuationMethod: SalonValuationMethod;
  gstInputCreditEligible: boolean;
  availableGstRates: number[];
  defaultGstRate: number;
  defaultHsnCode: string;
  commissionBasis: SalonCommissionBasis;
  deductBackbarFromServiceCommission: boolean;
  defaultLeadTimeDays: number;
  defaultSafetyStockDays: number;
  deadStockThresholdDays: number;
  lowStockDefaultThreshold: number;
  parDefaultQuantity: number;
  retailLabel: string;
  backbarLabel: string;
}

interface InventorySettingsDrawerProps {
  settings: SalonInventorySettings;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: InventorySettingsPayload) => Promise<void>;
}

export const InventorySettingsDrawer: React.FC<InventorySettingsDrawerProps> = ({
  settings,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const [valuationMethod, setValuationMethod] = useState<SalonValuationMethod>(
    settings.valuationMethod || 'fefo'
  );
  const [gstInputCreditEligible, setGstInputCreditEligible] = useState<boolean>(
    settings.gstInputCreditEligible !== false
  );
  const [availableGstRates, setAvailableGstRates] = useState<number[]>(
    settings.availableGstRates?.length ? settings.availableGstRates : [0, 5, 12, 18, 28]
  );
  const [newSlabInput, setNewSlabInput] = useState('');
  const [defaultGstRate, setDefaultGstRate] = useState(String(settings.defaultGstRate ?? 18));
  const [defaultHsnCode, setDefaultHsnCode] = useState(settings.defaultHsnCode || '3305');
  const [commissionBasis, setCommissionBasis] = useState<SalonCommissionBasis>(
    settings.commissionBasis || 'net_ex_gst'
  );
  const [deductBackbar, setDeductBackbar] = useState<boolean>(
    Boolean(settings.deductBackbarFromServiceCommission)
  );
  const [leadTimeDays, setLeadTimeDays] = useState(String(settings.defaultLeadTimeDays ?? 7));
  const [safetyDays, setSafetyDays] = useState(String(settings.defaultSafetyStockDays ?? 5));
  const [deadDays, setDeadDays] = useState(String(settings.deadStockThresholdDays ?? 60));
  const [lowDefault, setLowDefault] = useState(String(settings.lowStockDefaultThreshold ?? 5));
  const [parDefault, setParDefault] = useState(String(settings.parDefaultQuantity ?? 20));
  const [retailLabel, setRetailLabel] = useState(settings.retailLabel || 'Retail');
  const [backbarLabel, setBackbarLabel] = useState(settings.backbarLabel || 'Backbar');

  const handleAddSlab = useCallback(() => {
    const val = Number(newSlabInput);
    if (!Number.isFinite(val) || val < 0 || val > 100) return;
    const rounded = round2(val);
    setAvailableGstRates((prev) =>
      Array.from(new Set([...prev, rounded])).sort((a, b) => a - b)
    );
    setNewSlabInput('');
  }, [newSlabInput]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedRates = availableGstRates.length > 0 ? availableGstRates : [0, 5, 12, 18, 28];
    const resolvedDefaultRate = Number(defaultGstRate);
    await onSubmit({
      valuationMethod,
      gstInputCreditEligible,
      availableGstRates: cleanedRates,
      defaultGstRate: cleanedRates.includes(resolvedDefaultRate)
        ? resolvedDefaultRate
        : cleanedRates[0],
      defaultHsnCode: defaultHsnCode.trim() || '3305',
      commissionBasis,
      deductBackbarFromServiceCommission: deductBackbar,
      defaultLeadTimeDays: Math.max(0, Math.round(Number(leadTimeDays || 7))),
      defaultSafetyStockDays: Math.max(0, Math.round(Number(safetyDays || 5))),
      deadStockThresholdDays: Math.max(1, Math.round(Number(deadDays || 60))),
      lowStockDefaultThreshold: Math.max(0, Math.round(Number(lowDefault || 5))),
      parDefaultQuantity: Math.max(1, Math.round(Number(parDefault || 20))),
      retailLabel: retailLabel.trim() || 'Retail',
      backbarLabel: backbarLabel.trim() || 'Backbar',
    });
  };

  const blocks: SalonPagedFormBlock[] = useMemo(
    () => [
      {
        id: 'set-valuation-itc',
        content: (
          <div className="space-y-2.5">
            <div>
              <label className={LABEL_CLS}>Stock Consumption & Costing Method</label>
              <SalonSelect
                value={valuationMethod}
                onValueChange={(v) => setValuationMethod(v as SalonValuationMethod)}
                className={INPUT_CLS}
              >
                <option value="fefo">FEFO (Earliest Expiry First — Recommended)</option>
                <option value="fifo">FIFO (Oldest Received Batch First)</option>
                <option value="wac">WAC (Weighted Average Cost Blending)</option>
              </SalonSelect>
            </div>
            <div className={`${CARD_CLS} !p-3 flex items-center justify-between gap-2`}>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-800 dark:text-zinc-100">
                  GST Input Tax Credit (ITC Eligible)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  On: value stock Ex-GST · Off: Composition (capitalize GST)
                </div>
              </div>
              <TahoeSwitch
                checked={gstInputCreditEligible}
                onChange={setGstInputCreditEligible}
                label="GST Input Tax Credit Eligible"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'set-gst-slabs',
        content: (
          <div className={`${CARD_CLS} !p-3 space-y-2`}>
            <label className={LABEL_CLS}>Configured GST Slabs (%)</label>
            <div className="flex flex-wrap gap-1.5">
              {availableGstRates.map((rate) => (
                <span
                  key={rate}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 tabular-nums"
                >
                  <span>{rate}%</span>
                  {availableGstRates.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setAvailableGstRates((prev) => prev.filter((r) => r !== rate))
                      }
                      className="text-slate-400 hover:text-rose-500 cursor-pointer"
                      aria-label={`Remove ${rate}% slab`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min="0"
                max="100"
                step="0.5"
                value={newSlabInput}
                onChange={(e) => setNewSlabInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSlab();
                  }
                }}
                placeholder="Custom slab e.g. 2.5"
                className={`${INPUT_CLS} !min-h-[34px] tabular-nums`}
              />
              <button
                type="button"
                onClick={handleAddSlab}
                className="min-h-[34px] px-3 rounded-xl bg-white/90 dark:bg-white/10 border border-slate-200/80 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer shrink-0"
              >
                Add
              </button>
            </div>
          </div>
        ),
      },
      {
        id: 'set-default-tax',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS}>Default GST Rate</label>
              <SalonSelect
                value={defaultGstRate}
                onValueChange={setDefaultGstRate}
                className={INPUT_CLS}
              >
                {availableGstRates.map((r) => (
                  <option key={r} value={String(r)}>{r}%</option>
                ))}
              </SalonSelect>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-hsn">Default HSN</label>
              <input
                id="set-hsn"
                value={defaultHsnCode}
                onChange={(e) => setDefaultHsnCode(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'set-commission',
        content: (
          <div className="space-y-2.5">
            <div>
              <label className={LABEL_CLS}>Commission Calculation Basis</label>
              <SalonSelect
                value={commissionBasis}
                onValueChange={(v) => setCommissionBasis(v as SalonCommissionBasis)}
                className={INPUT_CLS}
              >
                <option value="net_ex_gst">Net Ex-GST (After Discounts — Recommended)</option>
                <option value="net_after_discount">Net Selling Price (After Discounts, Incl Tax)</option>
                <option value="gross_selling">Gross Catalog Price</option>
              </SalonSelect>
            </div>
            <div className={`${CARD_CLS} !p-3 flex items-center justify-between gap-2`}>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-800 dark:text-zinc-100">
                  Deduct Backbar Load from Service Comm
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Pay stylist commission on Service Net after recipe cost
                </div>
              </div>
              <TahoeSwitch
                checked={deductBackbar}
                onChange={setDeductBackbar}
                label="Deduct Backbar Load from Service Commission"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'set-forecast-windows',
        content: (
          <div className="grid grid-cols-3 gap-2">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-lead">Lead (days)</label>
              <input
                id="set-lead"
                type="number"
                min="0"
                value={leadTimeDays}
                onChange={(e) => setLeadTimeDays(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-safety">Safety (d)</label>
              <input
                id="set-safety"
                type="number"
                min="0"
                value={safetyDays}
                onChange={(e) => setSafetyDays(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-dead">Dead (d)</label>
              <input
                id="set-dead"
                type="number"
                min="1"
                value={deadDays}
                onChange={(e) => setDeadDays(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>
        ),
      },
      {
        id: 'set-defaults-labels',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-low-def">Default Low Alert</label>
              <input
                id="set-low-def"
                type="number"
                min="0"
                value={lowDefault}
                onChange={(e) => setLowDefault(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-par-def">Default Par Level</label>
              <input
                id="set-par-def"
                type="number"
                min="1"
                value={parDefault}
                onChange={(e) => setParDefault(e.target.value)}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-ret-lbl">Retail Channel Label</label>
              <input
                id="set-ret-lbl"
                value={retailLabel}
                onChange={(e) => setRetailLabel(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="set-bb-lbl">Backbar Label</label>
              <input
                id="set-bb-lbl"
                value={backbarLabel}
                onChange={(e) => setBackbarLabel(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
          </div>
        ),
      },
    ],
    [
      availableGstRates,
      backbarLabel,
      commissionBasis,
      deadDays,
      deductBackbar,
      defaultGstRate,
      defaultHsnCode,
      gstInputCreditEligible,
      handleAddSlab,
      leadTimeDays,
      lowDefault,
      newSlabInput,
      parDefault,
      retailLabel,
      safetyDays,
      valuationMethod,
    ]
  );

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title="Inventory Accounting & Policy"
        subtitle="Configure costing, ITC tax credit, GST slabs & forecasting"
        onClose={onClose}
      />
      <SalonPagedForm
        blocks={blocks}
        resetKey={`inv-settings-${settings.updatedAt || 'init'}`}
        onSubmit={handleSubmit}
        onCancel={onClose}
        submitLabel="Save Policy"
        isSubmitting={isSubmitting}
        bodyClassName="!pt-2"
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 12. SUPPLIER VIEWING DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface SupplierInspectorDrawerProps {
  supplier: SalonSupplier;
  ordersCount: number;
  totalOrderSpend: number;
  onClose: () => void;
  onCreatePo?: (supplier: SalonSupplier) => void;
  onEdit?: (supplier: SalonSupplier) => void;
  onDelete?: (supplier: SalonSupplier, anchorEl: HTMLElement) => void;
}

export const SupplierInspectorDrawer: React.FC<SupplierInspectorDrawerProps> = ({
  supplier,
  ordersCount,
  totalOrderSpend,
  onClose,
  onCreatePo,
  onEdit,
  onDelete,
}) => {
  const paymentTermsLabel = supplier.paymentTerms
    .replace('_', ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

  const statusBadgeClass = supplier.isActive
    ? `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`
    : `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`;

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={supplier.name}
        subtitle={supplier.contactPerson || 'Wholesale Supplier'}
        badge={<span className={statusBadgeClass}>{supplier.isActive ? 'Active' : 'Archived'}</span>}
        onClose={onClose}
      />

      <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2.5">
        <SalonInspectorOverviewCard
          title="Supplier Overview"
          className="shrink-0"
          footerRows={
            <SalonInspectorKvRow
              label="Total Order Spend"
              value={`${formatInr(totalOrderSpend)} (${ordersCount} PO${ordersCount === 1 ? '' : 's'})`}
              emphasis
              tabular
            />
          }
        >
          <SalonInspectorKvRow
            label="Contact Person"
            value={supplier.contactPerson || 'Not specified'}
          />
          <SalonInspectorKvRow
            label="Phone"
            value={
              supplier.phone ? (
                <a href={`tel:${supplier.phone.replace(/\s+/g, '')}`} className="hover:underline">
                  {supplier.phone}
                </a>
              ) : (
                'Not provided'
              )
            }
            tabular
          />
          <SalonInspectorKvRow
            label="Email"
            value={
              supplier.email ? (
                <a href={`mailto:${supplier.email}`} className="hover:underline break-all">
                  {supplier.email}
                </a>
              ) : (
                'Not provided'
              )
            }
          />
          <SalonInspectorKvRow
            label="GSTIN"
            value={
              supplier.gstin ? (
                <span className="font-mono">{supplier.gstin}</span>
              ) : (
                'Not provided'
              )
            }
            tabular
          />
          <SalonInspectorKvRow
            label="Payment Terms"
            value={paymentTermsLabel}
          />
          <SalonInspectorKvRow
            label="Delivery Lead"
            value={`${supplier.leadTimeDays} day${supplier.leadTimeDays === 1 ? '' : 's'}`}
            tabular
          />
          <SalonInspectorKvRow
            label="Categories"
            value={supplier.categories?.length ? supplier.categories.join(', ') : 'All Categories'}
          />
          <SalonInspectorKvRow
            label="Address"
            value={supplier.address || 'Not provided'}
          />
          <SalonInspectorKvRow
            label="Internal Notes"
            value={supplier.notes || 'None'}
          />
        </SalonInspectorOverviewCard>
      </div>

      {(onCreatePo || onEdit || onDelete) && (
        <div className="shrink-0 px-4 py-3 flex flex-wrap items-center justify-end gap-2 !bg-transparent !border-t-0">
          {onDelete && (
            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={(e) => onDelete(supplier, e.currentTarget)}
                className="min-h-[44px] lg:min-h-[34px] px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-500/10 text-rose-600 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-rose-100/80 dark:hover:bg-rose-500/20 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </RoleGuard>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={() => onEdit(supplier)}
              className="min-h-[44px] lg:min-h-[34px] px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 dark:bg-white/[0.08] text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-white dark:hover:bg-white/[0.12] transition cursor-pointer"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
          )}
          {onCreatePo && (
            <button
              type="button"
              onClick={() => onCreatePo(supplier)}
              className="flex-1 min-h-[44px] lg:min-h-[34px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New PO</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 13. STOCK LEDGER MOVEMENT VIEWING DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface MovementInspectorDrawerProps {
  movement: SalonStockMovementRecord;
  product: SalonProduct | null;
  onClose: () => void;
  onInspectProduct?: (product: SalonProduct) => void;
}

export const MovementInspectorDrawer: React.FC<MovementInspectorDrawerProps> = ({
  movement: m,
  product,
  onClose,
  onInspectProduct,
}) => {
  const meta = getMovementTypeMeta(m.type);
  const isPos = m.delta >= 0;
  const linkedRef = [
    m.invoiceId ? `Invoice ${m.invoiceId}` : '',
    m.purchaseOrderId ? `PO ${m.purchaseOrderId}` : '',
    m.appointmentId ? `Appt ${m.appointmentId}` : '',
    m.auditSessionId ? `Audit ${m.auditSessionId}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={m.productName}
        subtitle={m.sku}
        badge={
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.cls}`}>
            {meta.label}
          </span>
        }
        onClose={onClose}
      />

      <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2.5">
        <SalonInspectorOverviewCard
          title="Movement Overview"
          className="shrink-0"
          footerRows={
            <SalonInspectorKvRow
              label="Total Cost Impact"
              value={
                m.totalCostImpact !== 0
                  ? `${m.totalCostImpact > 0 ? '+' : '-'}${formatInr(Math.abs(m.totalCostImpact), 'exact')}`
                  : '₹0.00'
              }
              emphasis
              tabular
            />
          }
        >
          <SalonInspectorKvRow
            label="Channel"
            value={m.category === 'Retail' ? 'Retail' : 'Backbar / Supply'}
          />
          <SalonInspectorKvRow
            label="Quantity Change"
            value={
              <span
                className={`font-semibold ${
                  isPos ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isPos ? `+${m.delta}` : m.delta} units
              </span>
            }
            tabular
          />
          <SalonInspectorKvRow
            label="Stock Balance"
            value={`${m.previousStock} -> ${m.newStock} units`}
            tabular
          />
          <SalonInspectorKvRow
            label="Landed Unit Cost"
            value={m.unitCost > 0 ? `${formatInr(m.unitCost, 'exact')} / unit` : '—'}
            tabular
          />
          <SalonInspectorKvRow
            label="Batch Lot"
            value={m.batchNumber ? <span className="font-mono">{m.batchNumber}</span> : '—'}
            tabular
          />
          <SalonInspectorKvRow
            label="Batch Expiry"
            value={m.expiryDate ? formatShortDate(m.expiryDate) : 'None'}
            tabular
          />
          <SalonInspectorKvRow
            label="Staff / Actor"
            value={m.staffName || m.performedBy || 'System'}
          />
          <SalonInspectorKvRow
            label="Reason"
            value={m.reason || 'Stock movement'}
          />
          <SalonInspectorKvRow
            label="Reference"
            value={linkedRef || 'Direct / Manual'}
          />
          <SalonInspectorKvRow
            label="Notes"
            value={m.notes || 'None'}
          />
          <SalonInspectorKvRow
            label="Recorded At"
            value={formatDateTime(m.createdAt)}
            tabular
          />
        </SalonInspectorOverviewCard>
      </div>

      <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
        {product && onInspectProduct && (
          <button
            type="button"
            onClick={() => onInspectProduct(product)}
            className="flex-1 min-h-[44px] lg:min-h-[34px] px-3 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" />
            <span>View Product SKU</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={`${product && onInspectProduct ? '' : 'ml-auto'} min-h-[44px] lg:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer`}
        >
          <span>Done</span>
        </button>
      </div>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 14. SERVICE RECIPE VIEWING DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface ServiceRecipeInspectorDrawerProps {
  recipe: SalonServiceRecipeSummary;
  products: SalonProduct[];
  onClose: () => void;
  onEditRecipe?: (recipe: SalonServiceRecipeSummary) => void;
}

export const ServiceRecipeInspectorDrawer: React.FC<ServiceRecipeInspectorDrawerProps> = ({
  recipe,
  products,
  onClose,
  onEditRecipe,
}) => {
  const consumables = useMemo(() => recipe.consumables || [], [recipe.consumables]);
  const consumablesBodyRef = useRef<HTMLDivElement>(null);
  const consumablesSubpageSize = useInspectorSubpageSize(true, consumablesBodyRef, 42, 2, 6, 4);
  const [consumablesPage, setConsumablesPage] = useState(1);
  const [prevRecipeId, setPrevRecipeId] = useState(recipe._id);
  if (prevRecipeId !== recipe._id) {
    setPrevRecipeId(recipe._id);
    setConsumablesPage(1);
  }

  const productMap = useMemo(() => {
    const map = new Map<string, SalonProduct>();
    for (const p of products) map.set(p._id, p);
    return map;
  }, [products]);

  const computedTotalLoad = useMemo(() => {
    if (consumables.length === 0) return Number(recipe.productLoadCost || 0);
    let total = 0;
    for (const c of consumables) {
      const p = productMap.get(c.productId);
      if (!p) continue;
      const unitsConsumed = convertRecipeQtyToBatchUnits({
        qty: c.qtyPerService,
        recipeUnit: c.unit,
        product: p,
      }).piecesRequired;
      total += unitsConsumed * Number(p.costPrice || 0);
    }
    return total > 0 ? round2(total) : round2(Number(recipe.productLoadCost || 0));
  }, [consumables, productMap, recipe.productLoadCost]);

  const grossContribution = round2(Math.max(0, recipe.price - computedTotalLoad));
  const marginPct = recipe.price > 0 ? round2((grossContribution / recipe.price) * 100) : 0;

  const { pagedItems: pagedConsumables, totalPages } = useMemo(
    () => paginateSalonItems(consumables, consumablesPage, consumablesSubpageSize),
    [consumables, consumablesPage, consumablesSubpageSize]
  );

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={recipe.name}
        subtitle={recipe.category}
        badge={
          <span className={`${SALON_STATUS_BADGE_BASE} ${consumables.length > 0 ? SALON_BENTO_STATUS_SURFACES.sage : SALON_BENTO_STATUS_SURFACES.slate}`}>
            {consumables.length} {consumables.length === 1 ? 'SKU' : 'SKUs'}
          </span>
        }
        onClose={onClose}
      />

      <div className="px-4 pb-3 flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
        <SalonInspectorOverviewCard
          title="Service Economics"
          className="shrink-0"
          footerRows={
            <SalonInspectorKvRow
              label="Total Backbar Load"
              value={formatInr(computedTotalLoad, 'exact')}
              emphasis
              tabular
            />
          }
        >
          <SalonInspectorKvRow
            label="Menu Price"
            value={formatInr(recipe.price)}
            tabular
          />
          <SalonInspectorKvRow
            label="Duration"
            value={`${recipe.durationMinutes} mins`}
            tabular
          />
          <SalonInspectorKvRow
            label="Base Cost"
            value={formatInr(Number(recipe.costPrice || 0), 'exact')}
            tabular
          />
          <SalonInspectorKvRow
            label="Contribution"
            value={`${formatInr(grossContribution, 'exact')} (${marginPct}%)`}
            tabular
          />
          <SalonInspectorKvRow
            label="Commission Rate"
            value={`${Number(recipe.commissionRate ?? 0)}%`}
            tabular
          />
        </SalonInspectorOverviewCard>

        <SalonInspectorOverviewCard
          title={`Linked Backbar Consumables (${consumables.length})`}
          className={consumables.length > 4 ? 'flex-1 min-h-0 flex flex-col' : 'shrink-0'}
        >
          <div ref={consumablesBodyRef} className={consumables.length > 4 ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none' : ''}>
            {consumables.length === 0 ? (
              <div className="py-3 text-xs text-slate-500 dark:text-zinc-400">
                No backbar consumables linked to this treatment yet.
              </div>
            ) : (
              pagedConsumables.map((c, idx) => {
                const prod = productMap.get(c.productId);
                const unitsConsumed = prod
                  ? convertRecipeQtyToBatchUnits({
                      qty: c.qtyPerService,
                      recipeUnit: c.unit,
                      product: prod,
                    }).piecesRequired
                  : 0;
                const estCost = prod ? round2(unitsConsumed * Number(prod.costPrice || 0)) : 0;
                return (
                  <div
                    key={`${c.productId}-${idx}`}
                    className="py-2 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
                        {c.productName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                        {c.sku}
                      </div>
                    </div>
                    <div className="shrink-0 text-right tabular-nums whitespace-nowrap">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white">
                        {c.qtyPerService} {c.unit}
                      </div>
                      {estCost > 0 && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {formatInr(estCost, 'exact')}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
          {totalPages > 1 && (
            <div className="pt-2 flex items-center justify-end">
              <SalonListPagination
                totalItems={consumables.length}
                currentPage={consumablesPage}
                pageSize={consumablesSubpageSize}
                onPageChange={setConsumablesPage}
              />
            </div>
          )}
        </SalonInspectorOverviewCard>
      </div>

      {onEditRecipe && (
        <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
          <button
            type="button"
            onClick={() => onEditRecipe(recipe)}
            className="w-full min-h-[44px] lg:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
            <span>Edit Recipe Consumables</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 15. AUDIT SESSION VIEWING DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface AuditSessionInspectorDrawerProps {
  audit: SalonStockAudit;
  onClose: () => void;
  onOpenCountSheet?: (audit: SalonStockAudit) => void;
}

export const AuditSessionInspectorDrawer: React.FC<AuditSessionInspectorDrawerProps> = ({
  audit,
  onClose,
  onOpenCountSheet,
}) => {
  const statusMeta = getInventoryAuditStatusMeta(audit.status);
  const scopeLabel =
    audit.scope === 'all'
      ? 'Full Inventory'
      : audit.scope === 'Retail'
      ? 'Retail Only'
      : audit.scope === 'Professional_Supply'
      ? 'Backbar Only'
      : audit.scopeCategory || 'Category';

  const entries = audit.entries || [];
  const matchedCount = entries.filter((e) => Number(e.varianceQty || 0) === 0).length;
  const shortageCount = entries.filter((e) => Number(e.varianceQty || 0) < 0).length;
  const excessCount = entries.filter((e) => Number(e.varianceQty || 0) > 0).length;

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={audit.auditCode}
        subtitle={`${scopeLabel} · ${audit.totalSkusCounted} ${audit.totalSkusCounted === 1 ? 'SKU' : 'SKUs'}`}
        badge={<span className={statusMeta.badgeClass}>{statusMeta.label}</span>}
        onClose={onClose}
      />

      <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2.5">
        <SalonInspectorOverviewCard
          title="Audit Session Overview"
          className="shrink-0"
          footerRows={
            <SalonInspectorKvRow
              label="Net Variance Value"
              value={
                audit.totalVarianceValue === 0
                  ? '₹0.00'
                  : `${audit.totalVarianceValue < 0 ? '-' : '+'}${formatInr(Math.abs(audit.totalVarianceValue), 'exact')}`
              }
              emphasis
              tabular
            />
          }
        >
          <SalonInspectorKvRow label="Count Scope" value={scopeLabel} />
          <SalonInspectorKvRow
            label="SKUs Counted"
            value={`${audit.totalSkusCounted} ${audit.totalSkusCounted === 1 ? 'SKU' : 'SKUs'} (${matchedCount} matched)`}
            tabular
          />
          <SalonInspectorKvRow
            label="Variance Split"
            value={`${shortageCount} short · ${excessCount} excess`}
            tabular
          />
          <SalonInspectorKvRow
            label="Unit Variance"
            value={`${audit.totalVarianceUnits > 0 ? `+${audit.totalVarianceUnits}` : audit.totalVarianceUnits} ${Math.abs(audit.totalVarianceUnits) === 1 ? 'unit' : 'units'}`}
            tabular
          />
          <SalonInspectorKvRow
            label="Auditor"
            value={audit.performedBy || 'Salon Manager'}
          />
          <SalonInspectorKvRow
            label="Started At"
            value={formatDateTime(audit.createdAt)}
            tabular
          />
          <SalonInspectorKvRow
            label="Completed At"
            value={audit.completedAt ? formatDateTime(audit.completedAt) : 'In Progress'}
            tabular
          />
          <SalonInspectorKvRow
            label="Session Notes"
            value={audit.notes || 'None'}
          />
        </SalonInspectorOverviewCard>
      </div>

      {onOpenCountSheet && (
        <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
          <button
            type="button"
            onClick={() => onOpenCountSheet(audit)}
            className="w-full min-h-[44px] lg:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Open Count Sheet</span>
          </button>
        </div>
      )}
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 16. AUDIT COUNT ENTRY VIEWING DRAWER
 * ────────────────────────────────────────────────────────────────────────── */
interface AuditEntryInspectorDrawerProps {
  audit: SalonStockAudit;
  entry: SalonStockAuditEntry;
  product: SalonProduct | null;
  onClose: () => void;
  onInspectProduct?: (product: SalonProduct) => void;
}

export const AuditEntryInspectorDrawer: React.FC<AuditEntryInspectorDrawerProps> = ({
  audit,
  entry,
  product,
  onClose,
  onInspectProduct,
}) => {
  const auditStatusMeta = getInventoryAuditStatusMeta(audit.status);
  const v = Number(entry.varianceQty || 0);
  const entryBadgeClass =
    v === 0
      ? `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.sage}`
      : v < 0
      ? `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.cancelled}`
      : `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.mint}`;

  return (
    <div className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden">
      <DrawerHeader
        title={entry.productName}
        subtitle={`${entry.sku} · ${audit.auditCode}`}
        badge={
          <span className={entryBadgeClass}>
            {v === 0 ? 'Matched' : v > 0 ? `+${v} Excess` : `${v} Short`}
          </span>
        }
        onClose={onClose}
      />

      <div className="px-4 pb-3 flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none space-y-2.5">
        <SalonInspectorOverviewCard
          title="Count & Variance Overview"
          className="shrink-0"
          footerRows={
            <SalonInspectorKvRow
              label="Variance Value Impact"
              value={
                entry.varianceValue === 0
                  ? '₹0.00'
                  : `${entry.varianceValue < 0 ? '-' : '+'}${formatInr(Math.abs(entry.varianceValue), 'exact')}`
              }
              emphasis
              tabular
            />
          }
        >
          <SalonInspectorKvRow
            label="Channel"
            value={entry.category === 'Retail' ? 'Retail' : 'Backbar / Supply'}
          />
          <SalonInspectorKvRow
            label="System Book Qty"
            value={`${entry.systemQty} ${product?.unitOfMeasure || 'pcs'}`}
            tabular
          />
          <SalonInspectorKvRow
            label="Physical Count"
            value={`${entry.countedQty} ${product?.unitOfMeasure || 'pcs'}`}
            tabular
          />
          <SalonInspectorKvRow
            label="Unit Variance"
            value={`${v > 0 ? `+${v}` : v} ${Math.abs(v) === 1 ? 'unit' : 'units'}`}
            tabular
          />
          <SalonInspectorKvRow
            label="Landed Unit Cost"
            value={formatInr(entry.unitCost, 'exact')}
            tabular
          />
          <SalonInspectorKvRow
            label="Reason Code"
            value={v === 0 ? 'Matched' : entry.reason || 'Counting Correction'}
          />
          <SalonInspectorKvRow
            label="Current Live Stock"
            value={product ? `${product.stockLevel} ${product.unitOfMeasure || 'pcs'}` : null}
            tabular
          />
          <SalonInspectorKvRow
            label="Audit Session"
            value={`${audit.auditCode} (${auditStatusMeta.label})`}
          />
        </SalonInspectorOverviewCard>
      </div>

      <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
        {product && onInspectProduct && (
          <button
            type="button"
            onClick={() => onInspectProduct(product)}
            className="flex-1 min-h-[44px] lg:min-h-[34px] px-3 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Package className="w-3.5 h-3.5" />
            <span>View Product SKU</span>
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className={`${product && onInspectProduct ? '' : 'ml-auto'} min-h-[44px] lg:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer`}
        >
          <span>Done</span>
        </button>
      </div>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
 * 13. INTER-BRANCH FEFO STOCK TRANSFER DRAWER (surface="slate")
 * ────────────────────────────────────────────────────────────────────────── */
export interface StockTransferPayload {
  fromBranchId: string;
  toBranchId: string;
  items: Array<{ productId: string; quantity: number }>;
  notes?: string;
}

export interface StockTransferBranchOption {
  id: string;
  name: string;
  city?: string;
}

interface StockTransferDrawerProps {
  products: SalonProduct[];
  branches: StockTransferBranchOption[];
  currentBranchId: string;
  initialProduct?: SalonProduct | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: StockTransferPayload) => Promise<void>;
}

interface TransferRow {
  rowKey: string;
  productId: string;
  quantity: string;
}

export const StockTransferDrawer: React.FC<StockTransferDrawerProps> = ({
  products: currentBranchProducts,
  branches,
  currentBranchId,
  initialProduct = null,
  isSubmitting,
  onClose,
  onSubmit,
}) => {
  const validBranches = useMemo(
    () => branches.filter((b) => Boolean(b.id) && b.id !== 'all'),
    [branches]
  );

  const initialSourceBranch = useMemo(() => {
    if (currentBranchId && currentBranchId !== 'all' && validBranches.some((b) => b.id === currentBranchId)) {
      return currentBranchId;
    }
    return validBranches[0]?.id || currentBranchId || 'main';
  }, [currentBranchId, validBranches]);

  const [fromBranchId, setFromBranchId] = useState<string>(initialSourceBranch);
  const [toBranchId, setToBranchId] = useState<string>(() => {
    const dest = validBranches.find((b) => b.id !== initialSourceBranch);
    return dest?.id || '';
  });
  const [branchCatalogState, setBranchCatalogState] = useState<{
    branchId: string;
    products: SalonProduct[];
    status: 'loading' | 'ready';
  } | null>(null);

  const targetBranch = fromBranchId || 'main';
  const usesCurrentBranchCatalog =
    targetBranch === currentBranchId || (!currentBranchId && targetBranch === 'main');

  useEffect(() => {
    if (usesCurrentBranchCatalog) return;
    let active = true;
    const kickOffTimer = window.setTimeout(() => {
      if (!active) return;
      setBranchCatalogState({ branchId: targetBranch, products: [], status: 'loading' });
      apiClient<{ success: boolean; products?: SalonProduct[] }>('/api/salon/products', {
        headers: { 'x-branch-id': targetBranch },
      })
        .then((res) => {
          if (!active) return;
          setBranchCatalogState({
            branchId: targetBranch,
            products: Array.isArray(res?.products) ? res.products : [],
            status: 'ready',
          });
        })
        .catch(() => {
          if (!active) return;
          setBranchCatalogState({ branchId: targetBranch, products: [], status: 'ready' });
        });
    }, 0);
    return () => {
      active = false;
      window.clearTimeout(kickOffTimer);
    };
  }, [targetBranch, usesCurrentBranchCatalog]);

  const sourceCatalog = usesCurrentBranchCatalog
    ? currentBranchProducts
    : branchCatalogState?.branchId === targetBranch
    ? branchCatalogState.products
    : [];
  const loadingSourceCatalog =
    !usesCurrentBranchCatalog &&
    (branchCatalogState?.branchId !== targetBranch || branchCatalogState.status === 'loading');

  const stockedSourceProducts = useMemo(
    () => sourceCatalog.filter((p) => Number(p.stockLevel || 0) > 0),
    [sourceCatalog]
  );

  const [rows, setRows] = useState<TransferRow[]>(() => {
    const seeded =
      initialProduct && Number(initialProduct.stockLevel || 0) > 0
        ? initialProduct
        : currentBranchProducts.find((p) => Number(p.stockLevel || 0) > 0);
    return [
      {
        rowKey: 'trf_row_1',
        productId: seeded?._id || '',
        quantity: '1',
      },
    ];
  });
  const [notes, setNotes] = useState('');
  const [fefoConfirmed, setFefoConfirmed] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const nextRowCounterRef = useRef(2);

  const destBranches = useMemo(
    () => validBranches.filter((b) => b.id !== fromBranchId),
    [validBranches, fromBranchId]
  );

  const handleSourceBranchChange = (nextFrom: string) => {
    setFromBranchId(nextFrom);
    setFormError(null);
    setFefoConfirmed(false);
    if (toBranchId === nextFrom) {
      const alt = validBranches.find((b) => b.id !== nextFrom);
      setToBranchId(alt?.id || '');
    }
  };

  const handleAddRow = () => {
    const usedIds = new Set(rows.map((r) => r.productId).filter(Boolean));
    const nextCandidate = stockedSourceProducts.find((p) => !usedIds.has(p._id)) || stockedSourceProducts[0];
    nextRowCounterRef.current += 1;
    setRows((prev) => [
      ...prev,
      {
        rowKey: `trf_row_${nextRowCounterRef.current}`,
        productId: nextCandidate?._id || '',
        quantity: '1',
      },
    ]);
    setFefoConfirmed(false);
  };

  const handleRemoveRow = (rowKey: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.rowKey !== rowKey) : prev));
    setFefoConfirmed(false);
  };

  const parsedItems = useMemo(() => {
    const list: Array<{ product: SalonProduct; quantity: number }> = [];
    for (const row of rows) {
      const prod = sourceCatalog.find((p) => p._id === row.productId);
      const qty = Math.floor(Number(row.quantity || 0));
      if (prod && qty > 0) {
        list.push({ product: prod, quantity: qty });
      }
    }
    return list;
  }, [rows, sourceCatalog]);

  const totalUnits = useMemo(
    () => parsedItems.reduce((sum, item) => sum + item.quantity, 0),
    [parsedItems]
  );

  const estimatedTransferValue = useMemo(
    () =>
      round2(
        parsedItems.reduce(
          (sum, item) => sum + item.quantity * Number(item.product.costPrice || 0),
          0
        )
      ),
    [parsedItems]
  );

  const srcBranchLabel =
    validBranches.find((b) => b.id === fromBranchId)?.name || fromBranchId || 'Source';
  const destBranchLabel =
    validBranches.find((b) => b.id === toBranchId)?.name || toBranchId || 'Destination';

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      setFormError('Select two distinct branches before initiating a transfer.');
      return;
    }
    if (rows.length === 0) {
      setFormError('Add at least one SKU row to transfer.');
      return;
    }
    const aggregatedQtyByProduct = new Map<string, number>();
    for (const row of rows) {
      if (!row.productId) {
        setFormError('Select a product SKU on every row.');
        return;
      }
      const qty = Math.floor(Number(row.quantity || 0));
      if (!Number.isFinite(qty) || qty <= 0) {
        setFormError('Transfer quantity must be at least 1 unit per SKU.');
        return;
      }
      const prod = sourceCatalog.find((p) => p._id === row.productId);
      if (!prod) {
        setFormError('Selected product was not found in the source branch catalog.');
        return;
      }
      const combinedQty = (aggregatedQtyByProduct.get(prod._id) || 0) + qty;
      if (combinedQty > Number(prod.stockLevel || 0)) {
        setFormError(
          `Requested ${combinedQty} of "${prod.name}" exceeds ${srcBranchLabel} stock (${prod.stockLevel}).`
        );
        return;
      }
      aggregatedQtyByProduct.set(prod._id, combinedQty);
    }
    if (!fefoConfirmed) {
      setFormError('Confirm the FEFO batch deduction checkbox below before transferring stock.');
      return;
    }

    setFormError(null);
    await onSubmit({
      fromBranchId,
      toBranchId,
      items: Array.from(aggregatedQtyByProduct.entries()).map(([productId, quantity]) => ({
        productId,
        quantity,
      })),
      notes: notes.trim() || undefined,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col flex-1 h-full min-h-0 max-h-full overflow-hidden"
    >
      <DrawerHeader
        title="Transfer Stock"
        subtitle="Inter-branch FEFO batch transfer"
        badge={
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-600/12 text-teal-800 dark:text-teal-300 text-[10.5px] font-semibold">
            <ArrowLeftRight className="w-3 h-3" />
            <span>FEFO</span>
          </span>
        }
        onClose={onClose}
      />

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-3 space-y-3">
        {formError && <div className={AMBER_BANNER_CLS}>{formError}</div>}

        {validBranches.length < 2 && (
          <div className={AMBER_BANNER_CLS}>
            Add a second salon location under Settings &rarr; Branches to transfer stock between branches.
          </div>
        )}

        <div className={`${CARD_CLS} space-y-2.5`}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="trf-from-branch">
                Source Branch
              </label>
              <SalonSelect
                id="trf-from-branch"
                value={fromBranchId}
                onValueChange={handleSourceBranchChange}
                className={INPUT_CLS}
              >
                {validBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                    {b.city ? ` (${b.city})` : ''}
                  </option>
                ))}
              </SalonSelect>
            </div>
            <div className="min-w-0">
              <label className={LABEL_CLS} htmlFor="trf-to-branch">
                Destination Branch
              </label>
              <SalonSelect
                id="trf-to-branch"
                value={toBranchId}
                onValueChange={(v) => {
                  setToBranchId(v);
                  setFormError(null);
                  setFefoConfirmed(false);
                }}
                className={INPUT_CLS}
              >
                <option value="">Select destination</option>
                {destBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                    {b.city ? ` (${b.city})` : ''}
                  </option>
                ))}
              </SalonSelect>
            </div>
          </div>
        </div>

        <div className={`${CARD_CLS} space-y-2.5`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                SKUs &amp; Quantities
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                {loadingSourceCatalog
                  ? 'Loading source branch stock...'
                  : `${stockedSourceProducts.length} in-stock SKUs in ${srcBranchLabel}`}
              </p>
            </div>
            <button
              type="button"
              disabled={stockedSourceProducts.length === 0}
              onClick={handleAddRow}
              className="tahoe-touch-target min-h-[34px] px-2.5 rounded-lg bg-white/90 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer shrink-0"
            >
              <Plus className="w-3 h-3" />
              <span>Add SKU</span>
            </button>
          </div>

          <div className="space-y-2">
            {rows.map((row, idx) => {
              const selectedProd = sourceCatalog.find((p) => p._id === row.productId);
              const maxQty = Math.max(0, Number(selectedProd?.stockLevel || 0));
              return (
                <div
                  key={row.rowKey}
                  className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                      Line #{idx + 1}
                    </span>
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveRow(row.rowKey)}
                        aria-label={`Remove line ${idx + 1}`}
                        className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-8 min-w-0">
                      <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-0.5">
                        Product SKU
                      </label>
                      <SalonSelect
                        value={row.productId}
                        searchable
                        searchPlaceholder="Search SKU or product"
                        onValueChange={(val) => {
                          setFormError(null);
                          setRows((prev) =>
                            prev.map((r) => (r.rowKey === row.rowKey ? { ...r, productId: val } : r))
                          );
                        }}
                        className={INPUT_CLS}
                      >
                        <option value="">
                          {loadingSourceCatalog ? 'Loading catalog...' : 'Choose stocked product'}
                        </option>
                        {stockedSourceProducts.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name} ({p.sku}) · {p.stockLevel} {p.unitOfMeasure || 'pcs'} avail
                          </option>
                        ))}
                      </SalonSelect>
                    </div>
                    <div className="sm:col-span-4 min-w-0">
                      <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-0.5 tabular-nums">
                        Qty {selectedProd ? `(Max ${maxQty})` : ''}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={maxQty > 0 ? maxQty : undefined}
                        step="1"
                        value={row.quantity}
                        onChange={(e) => {
                          setFormError(null);
                          const val = e.target.value;
                          setRows((prev) =>
                            prev.map((r) => (r.rowKey === row.rowKey ? { ...r, quantity: val } : r))
                          );
                        }}
                        className={`${INPUT_CLS} tabular-nums`}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="min-w-0">
          <label className={LABEL_CLS} htmlFor="trf-notes">
            Transfer Manifest Note (Optional)
          </label>
          <textarea
            id="trf-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Courier bag #, runner name, or urgent chair restock reference"
            className={TEXTAREA_CLS}
          />
        </div>

        <div className={`${CARD_CLS} space-y-2`}>
          <div className="flex items-center justify-between text-xs tabular-nums">
            <span className="text-slate-600 dark:text-zinc-300 font-medium">
              FEFO Transfer Summary
            </span>
            <span className="font-bold text-slate-900 dark:text-white">
              {totalUnits} units · Est. {formatInr(estimatedTransferValue)} cost
            </span>
          </div>
          <label className="flex items-start gap-2.5 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={fefoConfirmed}
              onChange={(e) => {
                setFefoConfirmed(e.target.checked);
                if (e.target.checked) setFormError(null);
              }}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600 cursor-pointer shrink-0"
            />
            <span className="text-[11.5px] text-slate-700 dark:text-zinc-300 leading-snug">
              Confirm FEFO batch transfer from <strong>{srcBranchLabel}</strong> to{' '}
              <strong>{destBranchLabel}</strong> — earliest-expiry active lots deduct first while preserving landed cost, supplier, and expiry dates.
            </span>
          </label>
        </div>
      </div>

      <div className="shrink-0 px-4 py-3 flex items-center justify-end gap-2 !bg-transparent !border-t-0">
        <button
          type="button"
          onClick={onClose}
          className="tahoe-touch-target min-h-[44px] lg:min-h-[34px] px-3.5 rounded-xl bg-white/85 dark:bg-white/[0.08] hover:bg-white dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-200 text-xs font-semibold transition cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || validBranches.length < 2 || !fefoConfirmed}
          className="tahoe-touch-target flex-1 min-h-[44px] lg:min-h-[34px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
        >
          <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
          <span>{isSubmitting ? 'Transferring...' : 'Confirm & Transfer Stock'}</span>
        </button>
      </div>
    </form>
  );
};
