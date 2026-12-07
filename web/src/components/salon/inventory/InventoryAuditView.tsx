'use client';

import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  ListChecks,
  Plus,
  Save,
  XCircle,
} from 'lucide-react';
import { SalonStockAudit, SalonStockAuditEntry } from '@/types/salon';
import { SalonSelect } from '../shared/SalonSelect';
import { AUDIT_REASON_OPTIONS, formatDateTime, formatInr } from './inventoryHelpers';

interface InventoryAuditViewProps {
  audits: SalonStockAudit[];
  paginatedAudits: SalonStockAudit[];
  activeAudit: SalonStockAudit | null;
  savingAudit: boolean;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  onOpenAudit: (audit: SalonStockAudit | null) => void;
  onStartAudit: () => void;
  onSaveAuditDraft: (auditId: string, entries: SalonStockAuditEntry[]) => Promise<void>;
  onFinalizeAudit: (audit: SalonStockAudit, entries: SalonStockAuditEntry[], anchorEl: HTMLElement) => void;
  onCancelAudit: (audit: SalonStockAudit, anchorEl: HTMLElement) => void;
}

export const InventoryAuditView: React.FC<InventoryAuditViewProps> = ({
  audits,
  paginatedAudits,
  activeAudit,
  savingAudit,
  canvasRef,
  onOpenAudit,
  onStartAudit,
  onSaveAuditDraft,
  onFinalizeAudit,
  onCancelAudit,
}) => {
  const [draftAuditId, setDraftAuditId] = useState<string | null>(null);
  const [localEntries, setLocalEntries] = useState<SalonStockAuditEntry[]>([]);
  const [countFilter, setCountFilter] = useState<string>('');

  const effectiveEntries = useMemo(() => {
    if (!activeAudit) return [];
    if (draftAuditId === activeAudit._id && localEntries.length > 0) return localEntries;
    return activeAudit.entries || [];
  }, [activeAudit, draftAuditId, localEntries]);

  const updateEntry = (productId: string, patch: Partial<SalonStockAuditEntry>) => {
    if (!activeAudit) return;
    const base = draftAuditId === activeAudit._id ? localEntries : activeAudit.entries || [];
    const next = base.map((entry) => {
      if (entry.productId !== productId) return entry;
      const merged = { ...entry, ...patch };
      const counted = Math.max(0, Number(merged.countedQty || 0));
      const varianceQty = Math.round((counted - Number(entry.systemQty || 0)) * 100) / 100;
      const varianceValue = Math.round(varianceQty * Number(entry.unitCost || 0) * 100) / 100;
      return {
        ...merged,
        countedQty: counted,
        varianceQty,
        varianceValue,
        reason: varianceQty === 0 ? '' : merged.reason || 'Counting Correction',
      };
    });
    setDraftAuditId(activeAudit._id);
    setLocalEntries(next);
  };

  if (activeAudit) {
    const isReadOnly = activeAudit.status !== 'in_progress';
    const q = countFilter.trim().toLowerCase();
    const visibleEntries = q
      ? effectiveEntries.filter(
          (e) =>
            e.productName.toLowerCase().includes(q) ||
            e.sku.toLowerCase().includes(q)
        )
      : effectiveEntries;

    const totalVarianceUnits = effectiveEntries.reduce((s, e) => s + Number(e.varianceQty || 0), 0);
    const totalVarianceValue = effectiveEntries.reduce((s, e) => s + Number(e.varianceValue || 0), 0);
    const discrepancyCount = effectiveEntries.filter((e) => Number(e.varianceQty || 0) !== 0).length;

    return (
      <div ref={canvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col gap-2.5">
        {/* Session Summary Header */}
        <div className="p-3 rounded-2xl salon-tahoe-table-shell flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onOpenAudit(null)}
              aria-label="Back to audit sessions"
              className="w-8 h-8 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                  {activeAudit.auditCode}
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                    activeAudit.status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/10'
                      : activeAudit.status === 'cancelled'
                      ? 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25'
                      : 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25'
                  }`}
                >
                  {activeAudit.status === 'in_progress'
                    ? 'In Progress'
                    : activeAudit.status === 'completed'
                    ? 'Completed'
                    : 'Cancelled'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {effectiveEntries.length} SKUs · {discrepancyCount} discrepancies · Net variance{' '}
                <span
                  className={`font-semibold ${
                    totalVarianceValue < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : totalVarianceValue > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-700 dark:text-zinc-200'
                  }`}
                >
                  {totalVarianceUnits > 0 ? `+${totalVarianceUnits}` : totalVarianceUnits} units (
                  {totalVarianceValue < 0 ? '-' : totalVarianceValue > 0 ? '+' : ''}
                  {formatInr(Math.abs(totalVarianceValue))})
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={countFilter}
              onChange={(e) => setCountFilter(e.target.value)}
              placeholder="Filter SKU or barcode"
              className="h-8 w-44 px-3 rounded-xl bg-white/90 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
            {!isReadOnly && (
              <>
                <button
                  type="button"
                  disabled={savingAudit}
                  onClick={() => onSaveAuditDraft(activeAudit._id, effectiveEntries)}
                  className="h-8 px-3 rounded-xl border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.1] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Draft</span>
                </button>
                <button
                  type="button"
                  disabled={savingAudit}
                  onClick={(e) => onCancelAudit(activeAudit, e.currentTarget)}
                  className="h-8 px-2.5 rounded-xl border border-slate-200 dark:border-white/12 text-slate-500 hover:text-rose-600 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <XCircle className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
                <button
                  type="button"
                  disabled={savingAudit}
                  onClick={(e) => onFinalizeAudit(activeAudit, effectiveEntries, e.currentTarget)}
                  className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Finalize &amp; Reconcile</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Interactive Count Sheet */}
        <div className="flex flex-col flex-1 min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Product &amp; SKU
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    System Qty
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Physical Count
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Variance
                  </th>
                  <th className="hidden @[720px]:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Value Impact
                  </th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Reason Code
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {visibleEntries.map((entry) => {
                  const v = Number(entry.varianceQty || 0);
                  return (
                    <tr key={entry.productId} className="hover:bg-slate-50/60 dark:hover:bg-white/[0.03] transition">
                      <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                        <div className="font-semibold text-[13px] text-slate-900 dark:text-white whitespace-normal break-words">
                          {entry.productName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {entry.sku} · {entry.category === 'Retail' ? 'Retail' : 'Backbar'} · Cost {formatInr(entry.unitCost)}
                        </div>
                      </td>

                      <td className="py-2.5 px-2.5 text-center align-middle tabular-nums font-semibold text-slate-700 dark:text-zinc-300">
                        {entry.systemQty}
                      </td>

                      <td className="py-2.5 px-2.5 text-center align-middle">
                        {isReadOnly ? (
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {entry.countedQty}
                          </span>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            step="1"
                            value={entry.countedQty}
                            aria-label={`Physical count for ${entry.productName}`}
                            onChange={(e) =>
                              updateEntry(entry.productId, {
                                countedQty: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-20 h-8 px-2 text-center rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 text-xs font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                          />
                        )}
                      </td>

                      <td className="py-2.5 px-2.5 text-center align-middle tabular-nums">
                        <span
                          className={`font-bold ${
                            v < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : v > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        >
                          {v > 0 ? `+${v}` : v}
                        </span>
                      </td>

                      <td className="hidden @[720px]:table-cell py-2.5 px-2.5 text-center align-middle tabular-nums">
                        <span
                          className={`font-semibold ${
                            entry.varianceValue < 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : entry.varianceValue > 0
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        >
                          {entry.varianceValue === 0
                            ? '₹0'
                            : `${entry.varianceValue < 0 ? '-' : '+'}${formatInr(Math.abs(entry.varianceValue))}`}
                        </span>
                      </td>

                      <td className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle">
                        {v === 0 ? (
                          <span className="text-[11px] text-slate-400 dark:text-zinc-500">Matched</span>
                        ) : isReadOnly ? (
                          <span className="text-[11px] font-medium text-slate-700 dark:text-zinc-300">
                            {entry.reason || 'Adjustment'}
                          </span>
                        ) : (
                          <div className="min-w-[140px] max-w-[190px] mx-auto">
                            <SalonSelect
                              value={entry.reason || 'Counting Correction'}
                              onChange={(e) => updateEntry(entry.productId, { reason: e.target.value })}
                              className="h-8 text-[11px] rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 px-2"
                            >
                              {AUDIT_REASON_OPTIONS.filter((r) => r !== 'Matched').map((reason) => (
                                <option key={reason} value={reason}>
                                  {reason}
                                </option>
                              ))}
                            </SalonSelect>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={canvasRef} className="@container lg:flex-1 lg:min-h-0 flex flex-col">
      {audits.length === 0 ? (
        <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              No physical stock audits yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              Start a full or category-level stocktake to compare physical shelf counts against system stock, isolate shrinkage, and reconcile balances cleanly
            </p>
          </div>
          <button
            type="button"
            onClick={onStartAudit}
            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Start Stock Audit</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto lg:flex-1 lg:min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Audit Session
                  </th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Scope
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Status
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Variance &amp; Shrinkage
                  </th>
                  <th className="hidden @[800px]:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Timestamp
                  </th>
                  <th className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedAudits.map((aud) => (
                  <tr
                    key={aud._id}
                    onClick={() => onOpenAudit(aud)}
                    className="hover:bg-slate-50/70 dark:hover:bg-white/[0.04] transition cursor-pointer"
                  >
                    <td className="py-2.5 px-3 @[960px]:px-4 text-left align-middle">
                      <div className="font-semibold text-[13px] text-slate-900 dark:text-white tabular-nums">
                        {aud.auditCode}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                        {aud.totalSkusCounted} SKUs · {aud.performedBy || 'Salon Manager'}
                      </div>
                    </td>

                    <td className="hidden @[640px]:table-cell py-2.5 px-2.5 text-center align-middle text-slate-700 dark:text-zinc-300">
                      {aud.scope === 'all'
                        ? 'Full Inventory'
                        : aud.scope === 'Retail'
                        ? 'Retail Only'
                        : aud.scope === 'Professional_Supply'
                        ? 'Backbar Only'
                        : aud.scopeCategory || 'Category'}
                    </td>

                    <td className="py-2.5 px-2.5 text-center align-middle">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold border ${
                          aud.status === 'completed'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-white/[0.06] dark:text-emerald-300 dark:border-white/10'
                            : aud.status === 'cancelled'
                            ? 'bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/12 dark:text-rose-300 dark:border-rose-500/25'
                            : 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-500/12 dark:text-amber-300 dark:border-amber-500/25'
                        }`}
                      >
                        {aud.status === 'in_progress'
                          ? 'In Progress'
                          : aud.status === 'completed'
                          ? 'Completed'
                          : 'Cancelled'}
                      </span>
                    </td>

                    <td className="py-2.5 px-2.5 text-center align-middle tabular-nums">
                      <div
                        className={`font-bold ${
                          aud.totalVarianceValue < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : aud.totalVarianceValue > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-zinc-300'
                        }`}
                      >
                        {aud.totalVarianceValue === 0
                          ? '₹0 Variance'
                          : `${aud.totalVarianceValue < 0 ? '-' : '+'}${formatInr(Math.abs(aud.totalVarianceValue))}`}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                        {aud.totalVarianceUnits > 0 ? `+${aud.totalVarianceUnits}` : aud.totalVarianceUnits} units
                      </div>
                    </td>

                    <td className="hidden @[800px]:table-cell py-2.5 px-2.5 text-center align-middle tabular-nums text-slate-600 dark:text-zinc-300">
                      {formatDateTime(aud.completedAt || aud.createdAt)}
                    </td>

                    <td
                      className="py-2.5 pl-2 pr-3 @[960px]:px-4 text-center align-middle whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenAudit(aud)}
                        data-tahoe-tooltip={aud.status === 'in_progress' ? 'Resume Counting' : 'View Report'}
                        aria-label={`Open ${aud.auditCode}`}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/[0.09] text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ListChecks className="w-3.5 h-3.5" />
                        <span>{aud.status === 'in_progress' ? 'Continue' : 'Review'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
