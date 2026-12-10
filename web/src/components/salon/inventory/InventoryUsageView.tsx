'use client';

import React from 'react';
import {
  Beaker,
  FlaskConical,
  History,
  Plus,
} from 'lucide-react';
import { SalonServiceRecipeSummary, SalonStockMovementRecord } from '@/types/salon';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SalonSortState,
  SalonSortableHeader,
} from '../shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonViewActionButton } from '../shared/SalonInspectorPrimitives';
import {
  MovementSortField,
  RecipeSortField,
  formatDateTime,
  formatInr,
  getMovementTypeMeta,
} from './inventoryHelpers';

interface InventoryUsageViewProps {
  usageSection: 'ledger' | 'recipes';
  onChangeUsageSection: (next: 'ledger' | 'recipes') => void;
  movements: SalonStockMovementRecord[];
  totalMovementsCount: number;
  paginatedMovements: SalonStockMovementRecord[];
  recipes: SalonServiceRecipeSummary[];
  totalRecipesCount: number;
  paginatedRecipes: SalonServiceRecipeSummary[];
  movementSort: SalonSortState<MovementSortField>;
  onSortMovement: (field: MovementSortField) => void;
  recipeSort: SalonSortState<RecipeSortField>;
  onSortRecipe: (field: RecipeSortField) => void;
  activeMovementId?: string | null;
  activeRecipeId?: string | null;
  canvasRef?: React.RefObject<HTMLDivElement | null>;
  onInspectMovement: (movement: SalonStockMovementRecord) => void;
  onLogUsage: () => void;
  onInspectRecipe: (service: SalonServiceRecipeSummary) => void;
  onEditRecipe: (service: SalonServiceRecipeSummary) => void;
  onResetFilters: () => void;
}

export const InventoryUsageView: React.FC<InventoryUsageViewProps> = ({
  usageSection,
  onChangeUsageSection,
  movements,
  totalMovementsCount,
  paginatedMovements,
  recipes,
  totalRecipesCount,
  paginatedRecipes,
  movementSort,
  onSortMovement,
  recipeSort,
  onSortRecipe,
  activeMovementId,
  activeRecipeId,
  onInspectMovement,
  onLogUsage,
  onInspectRecipe,
  onEditRecipe,
  onResetFilters,
}) => {
  const configuredRecipesCount = recipes.filter((r) => (r.consumables || []).length > 0).length;

  return (
    <div className="@container lg:flex-1 lg:min-h-0 flex flex-col gap-2.5">
      {/* Sub-view Switcher: Uncapped Ledger vs Service-to-Backbar Recipes */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 shrink-0">
        <SalonSegmentedControl<'ledger' | 'recipes'>
          layoutId="inv-usage-sub-switcher"
          ariaLabel="Usage section"
          value={usageSection}
          onChange={onChangeUsageSection}
          options={[
            {
              value: 'ledger',
              label: (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <History className="w-3.5 h-3.5" />
                  <span>Stock Ledger ({movements.length})</span>
                </span>
              ),
            },
            {
              value: 'recipes',
              label: (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Service Recipes ({configuredRecipesCount}/{recipes.length})</span>
                </span>
              ),
            },
          ]}
        />
      </div>

      {usageSection === 'ledger' ? (
        movements.length === 0 ? (
          <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {totalMovementsCount > 0 ? 'No matching stock movements' : 'No stock movements logged yet'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                {totalMovementsCount > 0
                  ? 'No stock movements match your active filters or search query'
                  : 'Every GRN delivery, POS retail sale, refund, completed service recipe deduction, manual usage, wastage, and stock audit reconciliation is recorded here permanently'}
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-1">
              {totalMovementsCount > 0 && (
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
                onClick={onLogUsage}
                className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Backbar Usage</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Mobile Ledger Cards */}
            <div className={`${SALON_MOBILE_CARD_GRID_CLASS} pb-2`}>
              {paginatedMovements.map((m) => {
                const meta = getMovementTypeMeta(m.type);
                const isPos = m.delta >= 0;
                const isCardSelected = activeMovementId === m._id;
                return (
                  <div
                    key={`mob_mv_${m._id}`}
                    data-salon-selected={isCardSelected ? 'true' : undefined}
                    onClick={() => onInspectMovement(m)}
                    className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer transition ${
                      isCardSelected ? 'salon-card-selected' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {m.productName}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {m.sku} · {formatDateTime(m.createdAt)}
                        </div>
                      </div>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border shrink-0 ${meta.cls}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] tabular-nums">
                      <span
                        className={`font-bold ${
                          isPos ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {isPos ? `+${m.delta}` : m.delta}u ({m.previousStock}→{m.newStock})
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">
                        {m.totalCostImpact !== 0
                          ? `${m.totalCostImpact > 0 ? '+' : '-'}${formatInr(Math.abs(m.totalCostImpact))}`
                          : '—'}
                      </span>
                    </div>
                    {(m.reason || m.staffName || m.invoiceId) && (
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                        {[m.reason, m.staffName ? `Stylist: ${m.staffName}` : '', m.invoiceId].filter(Boolean).join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Ledger Table */}
            <div className="hidden md:flex md:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
              <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                    <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Product & Reason"
                          direction={movementSort.field === 'product' ? movementSort.direction : null}
                          onClick={() => onSortMovement('product')}
                        />
                      </th>
                      <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Type"
                          direction={movementSort.field === 'type' ? movementSort.direction : null}
                          onClick={() => onSortMovement('type')}
                        />
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Change"
                          direction={movementSort.field === 'delta' ? movementSort.direction : null}
                          onClick={() => onSortMovement('delta')}
                        />
                      </th>
                      <th className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Cost Impact"
                          direction={movementSort.field === 'cost' ? movementSort.direction : null}
                          onClick={() => onSortMovement('cost')}
                        />
                      </th>
                      <th className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        Staff / Reference
                      </th>
                      <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                        <SalonSortableHeader
                          label="Timestamp"
                          direction={movementSort.field === 'date' ? movementSort.direction : null}
                          onClick={() => onSortMovement('date')}
                        />
                      </th>
                      <th className="w-[60px] py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {paginatedMovements.map((m) => {
                      const meta = getMovementTypeMeta(m.type);
                      const isPos = m.delta >= 0;
                      const isMovementSelected = activeMovementId === m._id;
                      return (
                        <tr
                          key={m._id}
                          onClick={() => onInspectMovement(m)}
                          className={`cursor-pointer transition ${
                            isMovementSelected
                              ? 'bg-teal-50/50 dark:bg-teal-950/20'
                              : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                          }`}
                        >
                          <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                            <div className="font-semibold text-[13px] text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                              {m.productName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words mt-0.5">
                              {[m.sku, m.reason, m.notes].filter(Boolean).join(' · ')}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5 @[640px]:hidden">
                              <span className="font-semibold">Type:</span> {meta.label}
                            </div>
                          </td>

                          <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${meta.cls}`}
                            >
                              {meta.label}
                            </span>
                          </td>

                          <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                            <div
                              className={`font-bold ${
                                isPos
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              {isPos ? `+${m.delta}` : m.delta}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              {m.previousStock} → {m.newStock}
                            </div>
                          </td>

                          <td className="hidden @[760px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                            <div className="font-semibold text-slate-800 dark:text-zinc-200">
                              {m.totalCostImpact !== 0
                                ? `${m.totalCostImpact > 0 ? '+' : '-'}${formatInr(Math.abs(m.totalCostImpact))}`
                                : '—'}
                            </div>
                            {m.unitCost > 0 && (
                              <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                @ {formatInr(m.unitCost)}/u
                              </div>
                            )}
                          </td>

                          <td className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                            <div className="whitespace-normal break-words">
                              {m.staffName || m.performedBy || 'System'}
                            </div>
                            {(m.invoiceId || m.batchNumber) && (
                              <div className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums mt-0.5">
                                {[m.invoiceId, m.batchNumber ? `Batch ${m.batchNumber}` : ''].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </td>

                          <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                            {formatDateTime(m.createdAt)}
                          </td>

                          <td
                            className="w-[60px] py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                              <SalonViewActionButton
                                isSelected={isMovementSelected}
                                onClick={() => onInspectMovement(m)}
                                label={`View ledger entry for ${m.productName}`}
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
          </>
        )
      ) : recipes.length === 0 ? (
        <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
          <Beaker className="w-6 h-6 mx-auto text-slate-400" />
          <div className="space-y-1">
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {totalRecipesCount > 0 ? 'No matching service recipes' : 'No active salon services found'}
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {totalRecipesCount > 0
                ? 'No service recipes match your active search query'
                : 'Add treatments in Service Menu to configure automatic backbar consumable deductions'}
            </p>
          </div>
          {totalRecipesCount > 0 && (
            <div className="flex items-center justify-center pt-1">
              <button
                type="button"
                onClick={onResetFilters}
                className="h-8 px-3.5 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Recipe Cards */}
          <div className={`${SALON_MOBILE_CARD_GRID_CLASS} pb-2`}>
            {paginatedRecipes.map((svc) => {
              const list = svc.consumables || [];
              const isCardSelected = activeRecipeId === svc._id;
              return (
                <div
                  key={`mob_rec_${svc._id}`}
                  data-salon-selected={isCardSelected ? 'true' : undefined}
                  onClick={() => onInspectRecipe(svc)}
                  className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer transition ${
                    isCardSelected ? 'salon-card-selected' : ''
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                          {svc.name}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {svc.category} · {formatInr(svc.price)} · {svc.durationMinutes}m
                        </div>
                      </div>
                      <span className="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold border bg-slate-100/80 text-slate-700 border-slate-200/80 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/10 shrink-0 tabular-nums">
                        {list.length} {list.length === 1 ? 'SKU' : 'SKUs'}
                      </span>
                    </div>
                    {list.length > 0 ? (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        {list.map((item, idx) => (
                          <span
                            key={`${svc._id}_mc_${idx}`}
                            className="px-1.5 py-0.5 rounded-md bg-teal-50/70 text-teal-800 border border-teal-200/80 dark:bg-white/[0.06] dark:text-teal-300 dark:border-white/10 text-[10px] font-semibold tabular-nums"
                          >
                            {item.productName} ({item.qtyPerService} {item.unit})
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                        Not linked to backbar stock
                      </div>
                    )}
                  </div>
                  <div
                    className="pt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-end"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => onEditRecipe(svc)}
                      className="tahoe-touch-target h-7 px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <FlaskConical className="w-3 h-3" />
                      <span>{list.length > 0 ? 'Edit Recipe' : 'Map Stock'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:flex md:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Service Treatment"
                      direction={recipeSort.field === 'name' ? recipeSort.direction : null}
                      onClick={() => onSortRecipe('name')}
                    />
                  </th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Category"
                      direction={recipeSort.field === 'category' ? recipeSort.direction : null}
                      onClick={() => onSortRecipe('category')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Linked Backbar Consumables"
                      direction={recipeSort.field === 'count' ? recipeSort.direction : null}
                      onClick={() => onSortRecipe('count')}
                    />
                  </th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedRecipes.map((svc) => {
                  const list = svc.consumables || [];
                  const isRecipeSelected = activeRecipeId === svc._id;
                  return (
                    <tr
                      key={svc._id}
                      onClick={() => onInspectRecipe(svc)}
                      className={`cursor-pointer transition ${
                        isRecipeSelected
                          ? 'bg-teal-50/50 dark:bg-teal-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-white/[0.04]'
                      }`}
                    >
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-semibold text-[13px] text-slate-900 dark:text-white whitespace-normal break-words">
                          {svc.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {formatInr(svc.price)} · {svc.durationMinutes} mins
                          {Number(svc.productLoadCost || 0) > 0 && (
                            <> · Load {formatInr(svc.productLoadCost, 'exact')}</>
                          )}
                        </div>
                      </td>

                      <td className="hidden @[640px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle text-slate-600 dark:text-zinc-300">
                        {svc.category}
                      </td>

                      <td className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle">
                        {list.length === 0 ? (
                          <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                            Not linked
                          </span>
                        ) : (
                          <div className="flex flex-wrap items-center justify-center gap-1">
                            {list.map((item, idx) => (
                              <span
                                key={`${svc._id}_c_${idx}`}
                                className="px-2 py-0.5 rounded-md bg-teal-50/70 text-teal-800 border border-teal-200/80 dark:bg-white/[0.06] dark:text-teal-300 dark:border-white/10 text-[10.5px] font-semibold tabular-nums"
                              >
                                {item.productName} ({item.qtyPerService} {item.unit})
                              </span>
                            ))}
                          </div>
                        )}
                      </td>

                      <td
                        className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-nowrap items-center justify-center gap-1">
                          <SalonViewActionButton
                            isSelected={isRecipeSelected}
                            onClick={() => onInspectRecipe(svc)}
                            label={`View recipe for ${svc.name}`}
                          />
                          <button
                            type="button"
                            onClick={() => onEditRecipe(svc)}
                            data-tahoe-tooltip="Configure Backbar Recipe"
                            aria-label={`Configure recipe for ${svc.name}`}
                            className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <FlaskConical className="w-3.5 h-3.5" />
                            <span>{list.length > 0 ? 'Edit Recipe' : 'Map Stock'}</span>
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
        </>
      )}
    </div>
  );
};
