'use client';

import React from 'react';
import {
  AlertTriangle,
  Edit2,
  ListChecks,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { SalonProduct } from '@/types/salon';
import { SalonSemanticAtlas, SalonZoomCanvas } from '../shared/SalonSemanticAtlas';
import { SALON_STANDARD_GRID_COLS_CLASS } from '../shared/SalonToolbarPrimitives';
import { formatInr, getExpiryMeta, getStockVisualMeta } from './inventoryHelpers';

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
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  onInspectProduct: (product: SalonProduct) => void;
  onEditProduct: (product: SalonProduct) => void;
  onAdjustStock: (product: SalonProduct) => void;
  onDeleteProduct: (product: SalonProduct, anchorEl: HTMLElement) => void;
  onCreateProduct: () => void;
  onResetFilters: () => void;
  onNavigateToPOS?: (productId: string) => void;
  onAtlasSelect: (product: SalonProduct, targetPage: number) => void;
  onAtlasFocusGroup: (groupKey: string) => void;
  onExitAtlas: () => void;
}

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
  canvasRef,
  onToggleSelect,
  onToggleSelectAll,
  onInspectProduct,
  onEditProduct,
  onAdjustStock,
  onDeleteProduct,
  onCreateProduct,
  onResetFilters,
  onNavigateToPOS,
  onAtlasSelect,
  onAtlasFocusGroup,
  onExitAtlas,
}) => {
  const allFilteredSelected =
    filteredProducts.length > 0 && selectedProductIds.length === filteredProducts.length;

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
          {products.length > 0 && (
            <button
              type="button"
              onClick={onResetFilters}
              className="h-8 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
            >
              Reset Filters
            </button>
          )}
          <button
            type="button"
            onClick={onCreateProduct}
            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Product</span>
          </button>
        </div>
      </div>
    );
  }

  if (viewMode === 'atlas') {
    return (
      <div
        ref={canvasRef}
        className="@container lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2"
      >
        <SalonSemanticAtlas
          layoutId="salon-inventory-atlas"
          domainLabel="Category"
          gridPageSize={dynamicPageSize}
          items={filteredProducts.map((p, index) => {
            const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
            const chLabel = p.category === 'Retail' ? 'Retail' : 'Backbar';
            return {
              id: p._id,
              index,
              title: p.name,
              subtitle: [p.sku, p.brand, chLabel].filter(Boolean).join(' · '),
              metric:
                p.category === 'Retail'
                  ? formatInr(p.price)
                  : `${p.stockLevel} ${p.unitOfMeasure || 'pcs'}`,
              statusLabel: st.label,
              secondaryBadge: `${p.stockLevel} left`,
              statusTone: st.tier === 'out' ? 'rose' : st.tier === 'low' ? 'amber' : 'teal',
              domainGroup: `${chLabel} · ${p.subCategory || 'General'}`,
              dateValue: p.updatedAt || p.createdAt,
              isSelected: activeProductId === p._id,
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
    );
  }

  return (
    <div ref={canvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col">
      {/* ── MOBILE CARDS (< md) ── */}
      <div className="md:hidden space-y-2 pb-2">
        <div className="flex items-center justify-between px-1 text-[11px] text-slate-500 dark:text-zinc-400">
          <label className="inline-flex items-center gap-2 cursor-pointer font-semibold py-1 select-none">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={onToggleSelectAll}
              className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer"
            />
            <span>
              {selectedProductIds.length > 0
                ? `${selectedProductIds.length} selected`
                : `Select all (${filteredProducts.length})`}
            </span>
          </label>
        </div>

        <div className="grid grid-cols-1 min-[500px]:grid-cols-2 gap-2">
        {paginatedProducts.map((p) => {
          const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
          const expiry = getExpiryMeta(p.expiryDate);
          const onOrder = onOrderUnitsMap[p._id] || 0;
          const isSelected = selectedProductIds.includes(p._id);

          return (
            <div
              key={`mob_${p._id}`}
              role="button"
              tabIndex={0}
              onClick={() => onInspectProduct(p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onInspectProduct(p);
                }
              }}
              className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer text-left ${
                isSelected ? 'ring-1 ring-slate-900/20 dark:ring-white/28' : ''
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-start gap-2">
                  <div onClick={(e) => e.stopPropagation()} className="pt-0.5 shrink-0">
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => onToggleSelect(p._id)}
                      aria-label={`Select ${p.name}`}
                      className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {p.name}
                      </h4>
                      <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${st.badgeCls}`}>
                        {st.label}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words leading-snug tabular-nums">
                      {p.sku}
                      {p.brand ? ` · ${p.brand}` : ''}
                      {p.volume ? ` · ${p.volume}` : ''}
                      {` · ${p.category === 'Retail' ? 'Retail' : 'Backbar'}`}
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] tabular-nums">
                    <span className={`font-semibold ${st.textCls}`}>
                      {p.stockLevel} {p.unitOfMeasure || 'pcs'}
                      <span className="text-slate-400 dark:text-zinc-500 font-normal">
                        {' '}
                        / Par {st.par} (Min {p.lowStockThreshold})
                      </span>
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {p.category === 'Retail' ? formatInr(p.price) : `Cost ${formatInr(p.costPrice)}`}
                    </span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${st.barCls}`}
                      style={{ width: `${st.fillPct}%` }}
                    />
                  </div>
                  {(onOrder > 0 || (expiry && expiry.status !== 'ok')) && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      {onOrder > 0 && (
                        <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/80 dark:bg-white/[0.06] dark:text-sky-300 dark:border-white/10 tabular-nums">
                          +{onOrder} on order
                        </span>
                      )}
                      {expiry && expiry.status !== 'ok' && (
                        <span className={`inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${expiry.cls}`}>
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          <span>{expiry.label}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div
                onClick={(e) => e.stopPropagation()}
                className="pt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-1.5"
              >
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words min-w-0">
                  {p.category === 'Retail' && p.costPrice > 0
                    ? `Cost ${formatInr(p.costPrice)} · ${Math.max(0, Math.round(((p.price - p.costPrice) / Math.max(1, p.price)) * 100))}%`
                    : p.supplierName || p.subCategory || 'General'}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onAdjustStock(p)}
                    aria-label={`Adjust stock for ${p.name}`}
                    className="tahoe-touch-target h-7 px-2 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Adjust</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onInspectProduct(p)}
                    aria-label={`Inspect ${p.name}`}
                    className="tahoe-touch-target w-7 h-7 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
        </div>
      </div>

      {/* ── DESKTOP TABLE VIEW (md+) ── */}
      {viewMode === 'table' ? (
        <div className="hidden md:flex md:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="w-10 py-2.5 px-2 text-center align-middle">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={onToggleSelectAll}
                      aria-label="Select all visible products"
                      className="w-4 h-4 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer align-middle"
                    />
                  </th>
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Product &amp; Brand
                  </th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    Channel
                  </th>
                  <th className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    SKU / Unit
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    Stock &amp; Par
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    Price / Cost
                  </th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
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
                  const marginPct =
                    p.category === 'Retail' && p.price > 0
                      ? Math.max(0, Math.round(((p.price - (p.costPrice || 0)) / p.price) * 100))
                      : null;

                  return (
                    <tr
                      key={p._id}
                      onClick={() => onInspectProduct(p)}
                      className={`cursor-pointer transition ${
                        isActive
                          ? 'bg-teal-50/50 dark:bg-teal-950/20'
                          : isChecked
                          ? 'bg-slate-50/80 dark:bg-white/[0.05]'
                          : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td
                        className="w-10 py-2.5 px-2 text-center align-middle"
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
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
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
                          {[p.volume, p.barcode ? `#${p.barcode}` : ''].filter(Boolean).join(' · ') ||
                            p.unitOfMeasure ||
                            'pcs'}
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
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-semibold border ${st.badgeCls}`}
                              >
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
                              {formatInr(p.price)}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              Cost {formatInr(p.costPrice)}
                              {marginPct !== null ? ` · ${marginPct}%` : ''}
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {formatInr(p.costPrice)}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              Unit Cost · GST {p.gstRate ?? 18}%
                            </div>
                          </>
                        )}
                      </td>

                      {/* Actions (<ListChecks /> canonical trigger) */}
                      <td
                        className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => onInspectProduct(p)}
                            data-tahoe-tooltip="Inspect SKU & Ledger"
                            aria-label={`Inspect ${p.name}`}
                            className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAdjustStock(p)}
                            data-tahoe-tooltip="Adjust Stock"
                            aria-label={`Adjust stock for ${p.name}`}
                            className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditProduct(p)}
                            data-tahoe-tooltip="Edit SKU"
                            aria-label={`Edit ${p.name}`}
                            className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          {p.category === 'Retail' && onNavigateToPOS && (
                            <button
                              type="button"
                              onClick={() => onNavigateToPOS(p._id)}
                              data-tahoe-tooltip="Sell in POS"
                              aria-label={`Sell ${p.name} in POS`}
                              className="hidden @[700px]:inline-flex tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] items-center justify-center transition cursor-pointer"
                            >
                              <ShoppingBag className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => onDeleteProduct(p, e.currentTarget)}
                            data-tahoe-tooltip="Remove SKU"
                            aria-label={`Remove ${p.name}`}
                            className="hidden @[700px]:inline-flex tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/12 items-center justify-center transition cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
        <div className="hidden md:block lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none pb-2">
          <SalonZoomCanvas modeKey="inventory-catalog-grid">
            <div className={`${SALON_STANDARD_GRID_COLS_CLASS} pb-1`}>
              {paginatedProducts.map((p) => {
                const st = getStockVisualMeta(p.stockLevel, p.lowStockThreshold, p.parLevel);
                const expiry = getExpiryMeta(p.expiryDate);
                const onOrder = onOrderUnitsMap[p._id] || 0;
                const isChecked = selectedProductIds.includes(p._id);
                const isActive = activeProductId === p._id;
                const marginPct =
                  p.category === 'Retail' && p.price > 0
                    ? Math.max(0, Math.round(((p.price - (p.costPrice || 0)) / p.price) * 100))
                    : null;

                return (
                  <div
                    key={p._id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onInspectProduct(p)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onInspectProduct(p);
                      }
                    }}
                    className={`h-full p-2.5 sm:p-3 rounded-2xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/20 dark:focus-visible:ring-white/25 ${
                      isActive || isChecked
                        ? 'ring-1 ring-slate-900/20 dark:ring-white/28 border-slate-400/80 dark:border-white/28'
                        : ''
                    } ${highlightedProductId === p._id ? 'salon-atlas-target-ring' : ''}`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center justify-between gap-1.5">
                        <div
                          className="flex items-center gap-1.5 min-w-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => onToggleSelect(p._id)}
                            aria-label={`Select ${p.name}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 dark:border-white/20 accent-slate-900 dark:accent-white cursor-pointer shrink-0"
                          />
                          <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words">
                            {p.sku}
                          </span>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border shrink-0 ${st.badgeCls}`}
                        >
                          {st.label}
                        </span>
                      </div>

                      <h4 className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {p.name}
                      </h4>
                      <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                        {[
                          p.category === 'Retail' ? 'Retail' : 'Backbar',
                          p.brand,
                          p.volume,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </p>

                      <div className="flex items-baseline justify-between gap-1.5 pt-0.5 tabular-nums">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-white">
                          {p.category === 'Retail' ? formatInr(p.price) : `Cost ${formatInr(p.costPrice)}`}
                        </span>
                        {p.category === 'Retail' && (
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400">
                            Cost {formatInr(p.costPrice)}
                            {marginPct !== null ? ` · ${marginPct}%` : ''}
                          </span>
                        )}
                      </div>

                      {(onOrder > 0 || (expiry && expiry.status !== 'ok')) && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {onOrder > 0 && (
                            <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-200/80 dark:bg-white/[0.06] dark:text-sky-300 dark:border-white/10 tabular-nums">
                              +{onOrder} on order
                            </span>
                          )}
                          {expiry && expiry.status !== 'ok' && (
                            <span
                              className={`inline-flex items-center gap-1 text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md border tabular-nums ${expiry.cls}`}
                            >
                              <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                              <span>{expiry.label}</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="mt-auto pt-1.5 border-t border-slate-100 dark:border-white/[0.08] space-y-1.5">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span className={`font-semibold ${st.textCls}`}>
                            {p.stockLevel} {p.unitOfMeasure || 'pcs'}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                            Min {p.lowStockThreshold} · Par {st.par}
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-white/[0.08] overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${st.barCls}`}
                            style={{ width: `${st.fillPct}%` }}
                          />
                        </div>
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center justify-between gap-1.5"
                      >
                        <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words min-w-0">
                          {p.supplierName || p.subCategory || 'General'}
                        </span>
                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onAdjustStock(p)}
                            data-tahoe-tooltip="Adjust Stock"
                            aria-label={`Adjust stock for ${p.name}`}
                            className="tahoe-touch-target relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onInspectProduct(p)}
                            data-tahoe-tooltip="Inspect SKU"
                            aria-label={`Inspect ${p.name}`}
                            className="tahoe-touch-target relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] inline-flex items-center justify-center transition cursor-pointer"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </SalonZoomCanvas>
        </div>
      )}
    </div>
  );
};
