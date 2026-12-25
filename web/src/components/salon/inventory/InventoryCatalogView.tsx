'use client';

import React from 'react';
import {
  AlertTriangle,
  Edit2,
  Eye,
  Package,
  Plus,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import { SalonProduct } from '@/types/salon';
import { SalonSemanticAtlas, SalonZoomCanvas } from '../shared/SalonSemanticAtlas';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonViewActionButton,
} from '../shared/SalonInspectorPrimitives';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonSortState,
  SalonSortableHeader,
} from '../shared/SalonToolbarPrimitives';
import {
  CatalogSortField,
  computeProductEconomics,
  formatInr,
  formatProductUnitSummary,
  getExpiryMeta,
  getStockVisualMeta,
  round2,
} from './inventoryHelpers';

interface InventoryCatalogViewProps {
  loading: boolean;
  viewMode: 'table' | 'grid' | 'atlas';
  products: SalonProduct[];
  filteredProducts: SalonProduct[];
  paginatedProducts: SalonProduct[];
  dynamicPageSize: number;
  selectedProductIds: string[];
  activeProductId: string | null;
  highlightedProductId: string | null;
  onOrderUnitsMap: Record<string, number>;
  sortState: SalonSortState<CatalogSortField>;
  onSortField: (field: CatalogSortField) => void;
  canvasRef?: React.RefObject<HTMLDivElement | null>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onToggleSelectAllFiltered?: () => void;
  onInspectProduct: (product: SalonProduct) => void;
  onEditProduct: (product: SalonProduct) => void;
  onAdjustStock: (product: SalonProduct) => void;
  onDeleteProduct?: (product: SalonProduct, anchorEl: HTMLElement) => void;
  onCreateProduct: () => void;
  onResetFilters: () => void;
  onNavigateToPOS?: (productId: string) => void;
  onAtlasSelect: (product: SalonProduct, targetPage: number) => void;
  onAtlasFocusGroup: (groupKey: string) => void;
  onExitAtlas: () => void;
}

interface InventoryCatalogCardProps {
  product: SalonProduct;
  variant: 'desktop' | 'mobile';
  isChecked: boolean;
  isActive: boolean;
  isHighlighted?: boolean;
  onOrderUnits: number;
  onToggleSelect: (id: string) => void;
  onInspectProduct: (product: SalonProduct) => void;
}

/**
 * Shared Inventory Catalog stack card for Desktop Grid and Mobile Card grids.
 */
const InventoryCatalogCard: React.FC<InventoryCatalogCardProps> = ({
  product: p,
  variant,
  isChecked,
  isActive,
  isHighlighted = false,
  onOrderUnits,
  onToggleSelect,
  onInspectProduct,
}) => {
  const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
  const expiry = getExpiryMeta(p.expiryDate);
  const isRetail = p.category === 'Retail';
  const unitSummary = formatProductUnitSummary(p);
  const activeBatches = Number(p.activeBatchCount ?? (p.stockLevel > 0 ? 1 : 0));
  const unitDisplay =
    activeBatches > 0
      ? `${unitSummary} (${activeBatches} ${activeBatches === 1 ? 'batch' : 'batches'})`
      : unitSummary;

  const econ = p.economics || computeProductEconomics(p);
  const piecesPerBatch = Math.max(1, Number(p.defaultPiecesPerBatch || 1));
  const costPerPack = round2(piecesPerBatch * Number(p.costPrice || 0));
  const totalStockValue = round2(
    Number(p.totalBatchValue ?? Number(p.stockLevel || 0) * Number(p.costPrice || 0))
  );
  const packLabel =
    piecesPerBatch > 1
      ? isRetail
        ? `${formatInr(costPerPack)} (${formatInr(p.costPrice)}/pc · Sell ${formatInr(econ.sellingPrice)})`
        : `${formatInr(costPerPack)} (${formatInr(p.costPrice)}/pc · Total ${formatInr(totalStockValue)})`
      : isRetail
      ? `${formatInr(p.costPrice)} · Sell ${formatInr(econ.sellingPrice)}`
      : totalStockValue > 0
      ? `${formatInr(p.costPrice)} · Total ${formatInr(totalStockValue)}`
      : formatInr(p.costPrice);

  const isCardSelected = isActive || isChecked;

  return (
    <div
      role="button"
      tabIndex={0}
      data-salon-selected={isCardSelected ? 'true' : undefined}
      onClick={() => onInspectProduct(p)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onInspectProduct(p);
        }
      }}
      className={`${
        variant === 'mobile'
          ? 'p-2.5 rounded-xl'
          : 'h-full p-2.5 sm:p-3 rounded-2xl'
      } salon-tahoe-grid-card flex flex-col justify-between gap-2 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20 dark:focus-visible:ring-white/25 ${
        isCardSelected ? 'salon-card-selected' : ''
      } ${isHighlighted ? 'salon-atlas-target-ring' : ''}`}
    >
      <div className="min-w-0 flex flex-col gap-2">
        {/* Top Row: Checkbox + Product Name (left) | Bento Status Badge (right) */}
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-100 dark:border-white/[0.08]">
          <div className="flex items-start gap-2 min-w-0 flex-1">
            <div
              onClick={(e) => e.stopPropagation()}
              className="pt-[2px] shrink-0"
            >
              <input
                type="checkbox"
                checked={isChecked}
                onChange={() => onToggleSelect(p._id)}
                aria-label={`Select ${p.name}`}
                className={`${
                  variant === 'mobile' ? 'w-4 h-4' : 'w-3.5 h-3.5'
                } rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer block`}
              />
            </div>
            <h4 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug min-w-0 flex-1">
              {p.name}
            </h4>
          </div>
          <span className={st.badgeCls}>{st.label}</span>
        </div>

        {/* Middle Key-Value Lines */}
        <dl className="space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
          <div className="text-slate-800 dark:text-zinc-200 truncate">
            <dt className="inline text-slate-500 dark:text-zinc-400 font-normal">Brand: </dt>
            <dd className="inline font-medium">{p.brand?.trim() || '—'}</dd>
          </div>
          <div className="text-slate-800 dark:text-zinc-200 truncate">
            <dt className="inline text-slate-500 dark:text-zinc-400 font-normal">Channel: </dt>
            <dd className="inline font-medium">{isRetail ? 'Retail' : 'Backbar'}</dd>
          </div>
          <div className="text-slate-800 dark:text-zinc-200 truncate">
            <dt className="inline text-slate-500 dark:text-zinc-400 font-normal">SKU: </dt>
            <dd className="inline font-medium">{p.sku}</dd>
          </div>
          <div className="text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
            <dt className="inline text-slate-500 dark:text-zinc-400 font-normal">Unit: </dt>
            <dd className="inline font-medium">{unitDisplay}</dd>
          </div>
          <div className="text-slate-900 dark:text-white whitespace-normal break-words">
            <dt className="inline text-slate-500 dark:text-zinc-400 font-normal">Cost per pack: </dt>
            <dd className="inline font-semibold">{packLabel}</dd>
          </div>
        </dl>

        {expiry && expiry.status !== 'ok' && (
          <div className="flex flex-wrap items-center gap-1">
            <span
              className={`inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${expiry.cls}`}
            >
              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
              <span>{expiry.label}</span>
            </span>
          </div>
        )}
      </div>

      {/* Bottom Stock Meter Row */}
      <div className="mt-auto pt-2 border-t border-slate-100 dark:border-white/[0.08]">
        <div className="w-full space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span className={`font-semibold ${st.textCls}`}>
              {p.stockLevel} {p.unitOfMeasure || 'pcs'}
            </span>
            <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 whitespace-nowrap">
              Min {p.lowStockThreshold} · Par {st.par}
              {onOrderUnits > 0 ? ` · +${onOrderUnits} PO` : ''}
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${st.barCls}`}
              style={{ width: `${st.fillPct}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export const InventoryCatalogView: React.FC<InventoryCatalogViewProps> = ({
  loading,
  viewMode,
  products,
  filteredProducts,
  paginatedProducts,
  dynamicPageSize,
  selectedProductIds,
  activeProductId,
  highlightedProductId,
  onOrderUnitsMap,
  sortState,
  onSortField,
  onToggleSelect,
  onToggleSelectAll,
  onToggleSelectAllFiltered,
  onInspectProduct,
  onEditProduct,
  onAdjustStock,
  onDeleteProduct,
  onCreateProduct,
  onResetFilters,
  onAtlasSelect,
  onAtlasFocusGroup,
  onExitAtlas,
}) => {
  const allPageSelected =
    paginatedProducts.length > 0 &&
    paginatedProducts.every((p) => selectedProductIds.includes(p._id));
  const allFilteredSelected =
    filteredProducts.length > 0 &&
    filteredProducts.every((p) => selectedProductIds.includes(p._id));

  if (loading) {
    return (
      <div className="p-12 text-center rounded-2xl salon-tahoe-table-shell text-xs text-slate-500 dark:text-zinc-400">
        Loading inventory catalog
      </div>
    );
  }

  if (filteredProducts.length === 0) {
    return (
      <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
          <Package className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {products.length === 0 ? 'No inventory products yet' : 'No matching products'}
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-sm mx-auto">
            {products.length === 0
              ? 'Add your first retail or backbar SKU to track stock levels, par targets, and margins'
              : 'Adjust your search query or active filters to view matching SKUs'}
          </p>
        </div>
        <div className="flex items-center justify-center gap-2 pt-1">
          {products.length > 0 ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-8 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
            >
              Reset Filters
            </button>
          ) : (
            <button
              type="button"
              onClick={onCreateProduct}
              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add First Product</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (viewMode === 'atlas') {
    const toggleAtlasAll = onToggleSelectAllFiltered || onToggleSelectAll;
    return (
      <div className="@container lg:flex-1 lg:min-h-0 flex flex-col gap-2">
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold py-0.5 select-none">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleAtlasAll}
              className="w-3.5 h-3.5 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer"
            />
            <span>
              {selectedProductIds.length > 0
                ? `${selectedProductIds.length} of ${filteredProducts.length} selected`
                : `Select all (${filteredProducts.length})`}
            </span>
          </label>
        </div>
        <div className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2">
          <SalonSemanticAtlas
          layoutId="salon-inventory-atlas"
          domainLabel="Category"
          gridPageSize={dynamicPageSize}
          items={filteredProducts.map((p, index) => {
            const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
            const chLabel = p.category === 'Retail' ? 'Retail' : 'Backbar';
            const retailPrice = Number(p.sellingPrice || p.price || 0);
            return {
              id: p._id,
              index,
              title: p.name,
              subtitle: [p.sku, p.brand].filter(Boolean).join(' · '),
              metric:
                p.category === 'Retail'
                  ? formatInr(retailPrice)
                  : `${p.stockLevel} ${p.unitOfMeasure || 'pcs'}`,
              statusLabel: st.label,
              statusBadgeClass: st.badgeCls,
              secondaryBadge: `${p.stockLevel} left`,
              statusTone: st.tier === 'out' ? 'rose' : st.tier === 'low' ? 'amber' : 'teal',
              domainGroup: `${chLabel} · ${(p.subCategory || '').trim() || 'General'}`,
              dateValue: p.updatedAt || p.createdAt,
              isSelected: activeProductId === p._id || selectedProductIds.includes(p._id),
            };
          })}
          onSelectItem={(item, targetPage) => {
            const target = filteredProducts[item.index];
            if (target) onAtlasSelect(target, targetPage);
          }}
          onFocusGroup={onAtlasFocusGroup}
          onExitAtlas={onExitAtlas}
        />
        </div>
      </div>
    );
  }

  return (
    <div className="@container lg:flex-1 lg:min-h-0 flex flex-col">
      {/* ── MOBILE VIEW (< lg): Phone Single-Row List in table mode / Cards on tablet or grid ── */}
      <div className="lg:hidden space-y-2 pb-2">
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-zinc-400">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold py-1 select-none">
            <input
              type="checkbox"
              checked={allPageSelected}
              onChange={onToggleSelectAll}
              className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer"
            />
            <span>
              {selectedProductIds.length > 0
                ? `${selectedProductIds.length} selected`
                : `Select all (${paginatedProducts.length})`}
            </span>
          </label>
        </div>

        {viewMode === 'table' && (
          <SalonMobileListContainer>
            {paginatedProducts.map((p) => {
              const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
              const retailPrice = Number(p.sellingPrice || p.price || 0);
              const isChecked = selectedProductIds.includes(p._id);
              const isActive = activeProductId === p._id;
              return (
                <SalonMobileListRow
                  key={`mob_list_inv_${p._id}`}
                  isSelected={isActive}
                  onClick={() => onInspectProduct(p)}
                  leading={
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => onToggleSelect(p._id)}
                      aria-label={`Select ${p.name}`}
                      className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer"
                    />
                  }
                  title={p.name}
                  subtitle={`${p.brand ? `${p.brand} · ` : ''}${p.stockLevel} ${p.unitOfMeasure || 'pcs'} left${p.sku ? ` · ${p.sku}` : ''}`}
                  trailingMetric={p.category === 'Retail' ? formatInr(retailPrice) : undefined}
                  statusPill={<span className={st.badgeCls}>{st.label}</span>}
                  actions={[
                    {
                      id: 'inspect',
                      label: 'Inspect SKU',
                      icon: <Eye className="w-3.5 h-3.5" />,
                      onClick: () => onInspectProduct(p),
                    },
                    {
                      id: 'adjust',
                      label: 'Adjust Stock',
                      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
                      tone: 'primary',
                      onClick: () => onAdjustStock(p),
                    },
                    {
                      id: 'edit',
                      label: 'Edit Product',
                      icon: <Edit2 className="w-3.5 h-3.5" />,
                      onClick: () => onEditProduct(p),
                    },
                    ...(onDeleteProduct
                      ? [
                          {
                            id: 'delete',
                            label: 'Delete SKU',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger' as const,
                            onClick: () => onDeleteProduct(p, document.body),
                          },
                        ]
                      : []),
                  ]}
                />
              );
            })}
          </SalonMobileListContainer>
        )}

        <div className={`${viewMode === 'table' ? 'hidden md:grid ' : ''}${SALON_MOBILE_CARD_GRID_CLASS} salon-grid-shadow-canvas`}>
          {paginatedProducts.map((p) => (
            <InventoryCatalogCard
              key={`mob_${p._id}`}
              product={p}
              variant="mobile"
              isChecked={selectedProductIds.includes(p._id)}
              isActive={activeProductId === p._id}
              onOrderUnits={onOrderUnitsMap[p._id] || 0}
              onToggleSelect={onToggleSelect}
              onInspectProduct={onInspectProduct}
            />
          ))}
        </div>
      </div>

      {/* ── DESKTOP TABLE VIEW (md+) ── */}
      {viewMode === 'table' ? (
        <div className="hidden lg:flex lg:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="w-12 py-2.5 px-3 text-center align-middle">
                    <input
                      type="checkbox"
                      checked={allPageSelected}
                      onChange={onToggleSelectAll}
                      aria-label="Select all visible products"
                      className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer align-middle"
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Product & Brand"
                      direction={sortState.field === 'name' ? sortState.direction : null}
                      onClick={() => onSortField('name')}
                    />
                  </th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Channel"
                      direction={sortState.field === 'channel' ? sortState.direction : null}
                      onClick={() => onSortField('channel')}
                    />
                  </th>
                  <th className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="SKU / Unit"
                      direction={sortState.field === 'sku' ? sortState.direction : null}
                      onClick={() => onSortField('sku')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Stock & Par"
                      direction={sortState.field === 'stock' ? sortState.direction : null}
                      onClick={() => onSortField('stock')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Price / Cost"
                      direction={sortState.field === 'price' ? sortState.direction : null}
                      onClick={() => onSortField('price')}
                    />
                  </th>
                  <th className="w-[60px] py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {paginatedProducts.map((p) => {
                  const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
                  const expiry = getExpiryMeta(p.expiryDate);
                  const onOrder = onOrderUnitsMap[p._id] || 0;
                  const isChecked = selectedProductIds.includes(p._id);
                  const isActive = activeProductId === p._id;
                  const econ = p.economics || computeProductEconomics(p);
                  const batchCount = Number(p.activeBatchCount ?? (p.stockLevel > 0 ? 1 : 0));
                  const totalBatchVal = round2(
                    Number(p.totalBatchValue ?? Number(p.stockLevel || 0) * Number(p.costPrice || 0))
                  );

                  return (
                    <tr
                      key={p._id}
                      data-salon-selected={isActive ? 'true' : undefined}
                      onClick={() => onInspectProduct(p)}
                      className={`cursor-pointer ${
                        isActive
                          ? 'salon-row-selected'
                          : isChecked
                          ? 'bg-slate-900/[0.035] dark:bg-white/[0.05]'
                          : ''
                      }`}
                    >
                      <td
                        className="w-12 py-2.5 px-3 text-center align-middle"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => onToggleSelect(p._id)}
                          aria-label={`Select ${p.name}`}
                          className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer align-middle"
                        />
                      </td>

                      {/* Primary Descriptive Cell (Left Aligned + Zero-Data-Loss @container Merge) */}
                      <td className="py-2.5 px-2.5 @[960px]:px-3 text-left align-middle">
                        <div className="font-semibold text-[13px] text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {p.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5">
                          {[p.brand, p.subCategory || 'General', p.supplierName].filter(Boolean).join(' · ')}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 @[640px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-zinc-300">Channel:</span>{' '}
                          {p.category === 'Retail' ? 'Retail' : 'Backbar'}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 @[780px]:hidden">
                          <span className="font-semibold text-slate-600 dark:text-zinc-300">SKU:</span> {p.sku}
                          {p.volume ? ` (${p.volume})` : ''}
                        </div>
                        {expiry && expiry.status !== 'ok' && (
                          <div className="mt-1">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-semibold border tabular-nums ${expiry.cls}`}
                            >
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              <span>{expiry.label}</span>
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Channel (@[640px]+) */}
                      <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle">
                        <span
                          className={`inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                            p.category === 'Retail'
                              ? 'bg-teal-50/70 text-teal-800 border-teal-200/80 dark:bg-white/[0.06] dark:text-teal-300 dark:border-white/10'
                              : 'bg-slate-100/90 text-slate-700 border-slate-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/10'
                          }`}
                        >
                          {p.category === 'Retail' ? 'Retail' : 'Backbar'}
                        </span>
                      </td>

                      {/* SKU / Unit (@[780px]+) */}
                      <td className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                        <div className="font-medium text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                          {p.sku}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {formatProductUnitSummary(p)}
                          {batchCount > 0 ? ` · ${batchCount}b` : ''}
                        </div>
                      </td>

                      {/* Stock & Par (Zero inline steppers per tables-and-lists.md) */}
                      <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                        <div className="inline-flex flex-col items-center gap-1 min-w-[92px]">
                          <div className="flex items-center gap-1.5">
                            <span className={`font-bold text-xs ${st.textCls}`}>
                              {p.stockLevel} {p.unitOfMeasure || 'pcs'}
                            </span>
                            {st.tier !== 'healthy' && (
                              <span className={st.badgeCls}>
                                {st.tier === 'out' ? 'Out' : 'Low'}
                              </span>
                            )}
                          </div>
                          <div className="w-20 h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${st.barCls}`}
                              style={{ width: `${st.fillPct}%` }}
                            />
                          </div>
                          <div className="text-[10px] text-slate-400 dark:text-zinc-500">
                            Min {p.lowStockThreshold} · Par {st.par}
                            {onOrder > 0 ? ` · +${onOrder} PO` : ''}
                          </div>
                        </div>
                      </td>

                      {/* Price / Cost */}
                      <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                        {p.category === 'Retail' ? (
                          <>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {econ.discountAmount > 0 && (
                                <span className="text-[10.5px] font-normal line-through text-slate-400 dark:text-zinc-500 mr-1">
                                  {formatInr(econ.mrp)}
                                </span>
                              )}
                              {formatInr(econ.sellingPrice)}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              Cost {formatInr(p.costPrice)} ·{' '}
                              <span className={econ.isNegativeMargin ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''}>
                                {econ.grossMarginPct}% net
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {formatInr(p.costPrice)}
                              <span className="text-[10px] font-normal text-slate-400 dark:text-zinc-500">/pc</span>
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              Total {formatInr(totalBatchVal)} · GST {p.gstRate ?? 18}%
                            </div>
                          </>
                        )}
                      </td>

                      {/* Quick Actions (Inspect on row click or Eye icon; stock/edit/POS actions inside drawer) */}
                      <td
                        className="w-[60px] py-2.5 px-3 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                          <SalonViewActionButton
                            isSelected={isActive}
                            onClick={() => onInspectProduct(p)}
                            label={`View ${p.name}`}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ── DESKTOP GRID VIEW (md+) ── */
        <div className="hidden lg:flex lg:flex-col lg:flex-1 lg:min-h-0 gap-2">
          <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 cursor-pointer font-semibold py-0.5 select-none">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={onToggleSelectAll}
                  className="w-3.5 h-3.5 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer"
                />
                <span>
                  {selectedProductIds.length > 0
                    ? `${selectedProductIds.length} selected`
                    : `Select page (${paginatedProducts.length})`}
                </span>
              </label>
              {onToggleSelectAllFiltered && filteredProducts.length > paginatedProducts.length && (
                <button
                  type="button"
                  onClick={onToggleSelectAllFiltered}
                  className="font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {allFilteredSelected
                    ? `Clear all (${filteredProducts.length})`
                    : `Select all ${filteredProducts.length}`}
                </button>
              )}
            </div>
          </div>
          <div className="salon-grid-shadow-canvas lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2">
            <SalonZoomCanvas modeKey="inventory-catalog-grid">
              <div className={`${SALON_STANDARD_GRID_COLS_CLASS} pb-1`}>
                {paginatedProducts.map((p) => (
                  <InventoryCatalogCard
                    key={p._id}
                    product={p}
                    variant="desktop"
                    isChecked={selectedProductIds.includes(p._id)}
                    isActive={activeProductId === p._id}
                    isHighlighted={highlightedProductId === p._id}
                    onOrderUnits={onOrderUnitsMap[p._id] || 0}
                    onToggleSelect={onToggleSelect}
                    onInspectProduct={onInspectProduct}
                  />
                ))}
              </div>
            </SalonZoomCanvas>
          </div>
        </div>
      )}
    </div>
  );
};
