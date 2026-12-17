'use client';

import React, { useRef, useState } from 'react';
import { RoleGuard } from '@/components/auth/RoleGuard';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Plus,
  Save,
  ScanBarcode,
  X,
  XCircle,
} from 'lucide-react';
import { SalonStockAudit, SalonStockAuditEntry } from '@/types/salon';
import { SalonBarcodeScanButton } from '../shared/SalonBarcodeScanner';
import { SalonSelect } from '../shared/SalonSelect';
import { getInventoryAuditStatusMeta } from '../shared/SalonStatusTheme';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SalonSortState,
  SalonSortableHeader,
} from '../shared/SalonToolbarPrimitives';
import {
  SALON_TABLE_ACTION_GROUP_CLASS,
  SalonViewActionButton,
} from '../shared/SalonInspectorPrimitives';
import {
  AUDIT_REASON_OPTIONS,
  AuditEntrySortField,
  AuditSortField,
  formatDateTime,
  formatInr,
} from './inventoryHelpers';

interface InventoryAuditViewProps {
  audits: SalonStockAudit[];
  totalAuditsCount: number;
  paginatedAudits: SalonStockAudit[];
  activeAudit: SalonStockAudit | null;
  activeInspectAuditId?: string | null;
  activeInspectEntryProductId?: string | null;
  effectiveAuditEntries: SalonStockAuditEntry[];
  paginatedAuditEntries: SalonStockAuditEntry[];
  productBarcodeMap?: Map<string, string>;
  auditSort: SalonSortState<AuditSortField>;
  onSortAudit: (field: AuditSortField) => void;
  auditEntrySort: SalonSortState<AuditEntrySortField>;
  onSortAuditEntry: (field: AuditEntrySortField) => void;
  onUpdateAuditEntry: (productId: string, patch: Partial<SalonStockAuditEntry>) => void;
  savingAudit: boolean;
  canvasRef?: React.RefObject<HTMLDivElement | null>;
  onOpenAudit: (audit: SalonStockAudit | null) => void;
  onInspectAudit: (audit: SalonStockAudit) => void;
  onInspectAuditEntry: (audit: SalonStockAudit, entry: SalonStockAuditEntry) => void;
  onStartAudit: () => void;
  onSaveAuditDraft: (auditId: string, entries: SalonStockAuditEntry[]) => Promise<void>;
  onFinalizeAudit: (audit: SalonStockAudit, entries: SalonStockAuditEntry[], anchorEl: HTMLElement) => void;
  onCancelAudit: (audit: SalonStockAudit, anchorEl: HTMLElement) => void;
  onResetFilters: () => void;
}

export const InventoryAuditView: React.FC<InventoryAuditViewProps> = ({
  audits,
  totalAuditsCount,
  paginatedAudits,
  activeAudit,
  activeInspectAuditId,
  activeInspectEntryProductId,
  effectiveAuditEntries,
  paginatedAuditEntries,
  productBarcodeMap,
  auditSort,
  onSortAudit,
  auditEntrySort,
  onSortAuditEntry,
  onUpdateAuditEntry,
  savingAudit,
  onOpenAudit,
  onInspectAudit,
  onInspectAuditEntry,
  onStartAudit,
  onSaveAuditDraft,
  onFinalizeAudit,
  onCancelAudit,
  onResetFilters,
}) => {
  const [auditBarcodeInput, setAuditBarcodeInput] = useState('');
  const [scanFeedback, setScanFeedback] = useState<{
    tone: 'success' | 'info' | 'warning';
    text: string;
  } | null>(null);
  const auditBarcodeInputRef = useRef<HTMLInputElement | null>(null);

  const handleBarcodeLookupAndIncrement = (rawCode: string) => {
    const clean = rawCode.trim().toLowerCase();
    if (!clean) return;
    const matched =
      effectiveAuditEntries.find(
        (e) => (productBarcodeMap?.get(e.productId) || '').toLowerCase() === clean
      ) ||
      effectiveAuditEntries.find((e) => (e.sku || '').toLowerCase() === clean) ||
      effectiveAuditEntries.find(
        (e) =>
          (productBarcodeMap?.get(e.productId) || '').toLowerCase().includes(clean) ||
          (e.sku || '').toLowerCase().includes(clean)
      );

    if (!matched) {
      setScanFeedback({
        tone: 'warning',
        text: `No SKU in this audit matched barcode "${rawCode.trim()}"`,
      });
      return;
    }

    const nextCount = Math.max(0, Number(matched.countedQty || 0)) + 1;
    onUpdateAuditEntry(matched.productId, { countedQty: nextCount });
    setAuditBarcodeInput('');
    setScanFeedback({
      tone: 'success',
      text: `Scanned ${matched.productName} (${matched.sku}) — Physical count: ${nextCount}`,
    });
  };

  if (activeAudit) {
    const isReadOnly = activeAudit.status !== 'in_progress';
    const totalVarianceUnits = effectiveAuditEntries.reduce((s, e) => s + Number(e.varianceQty || 0), 0);
    const totalVarianceValue = effectiveAuditEntries.reduce((s, e) => s + Number(e.varianceValue || 0), 0);
    const discrepancyCount = effectiveAuditEntries.filter((e) => Number(e.varianceQty || 0) !== 0).length;

    return (
      <div className="@container lg:flex-1 lg:min-h-0 flex flex-col gap-2.5">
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
                <span className={getInventoryAuditStatusMeta(activeAudit.status).badgeClass}>
                  {getInventoryAuditStatusMeta(activeAudit.status).label}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {effectiveAuditEntries.length} SKUs · {discrepancyCount} discrepancies · Net variance{' '}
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

          {!isReadOnly && (
            <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={savingAudit}
                  onClick={() => onSaveAuditDraft(activeAudit._id, effectiveAuditEntries)}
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
                <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                  <button
                    type="button"
                    disabled={savingAudit}
                    onClick={(e) => onFinalizeAudit(activeAudit, effectiveAuditEntries, e.currentTarget)}
                    className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Finalize &amp; Reconcile</span>
                  </button>
                </RoleGuard>
            </div>
          )}
        </div>

        {/* Physical Audit Barcode Quick-Scan Strip (Camera BarcodeDetector + Manual/USB Fallback) */}
        {!isReadOnly && (
          <div className="p-2.5 rounded-2xl salon-tahoe-table-shell space-y-1.5 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleBarcodeLookupAndIncrement(auditBarcodeInput);
              }}
              className="flex flex-wrap sm:flex-nowrap items-center gap-2"
            >
              <div className="salon-tahoe-search-well h-11 lg:h-8 flex-1 min-w-[200px] px-2.5 rounded-xl flex items-center gap-2">
                <ScanBarcode className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400 shrink-0" />
                <input
                  ref={auditBarcodeInputRef}
                  type="text"
                  value={auditBarcodeInput}
                  onChange={(e) => setAuditBarcodeInput(e.target.value)}
                  placeholder="Scan or type barcode / SKU to +1 count"
                  aria-label="Physical audit barcode input"
                  className="flex-1 min-w-0 bg-transparent text-base lg:text-xs font-mono placeholder:font-sans text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                />
                {auditBarcodeInput && (
                  <button
                    type="button"
                    onClick={() => setAuditBarcodeInput('')}
                    aria-label="Clear barcode input"
                    className="w-4 h-4 rounded-full bg-slate-200 dark:bg-white/15 text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 w-full sm:w-auto">
                <SalonBarcodeScanButton
                  title="Scan barcode via device camera"
                  label="Scan Camera"
                  onScan={(code) => handleBarcodeLookupAndIncrement(code)}
                  onFallbackManual={(reason) => {
                    setScanFeedback({ tone: 'info', text: reason });
                    auditBarcodeInputRef.current?.focus();
                  }}
                />
                <button
                  type="submit"
                  disabled={!auditBarcodeInput.trim()}
                  className="tahoe-touch-target flex-1 sm:flex-initial min-h-[44px] lg:min-h-0 lg:h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer shrink-0"
                >
                  +1 Count
                </button>
              </div>
            </form>
            {scanFeedback && (
              <div
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium flex items-center justify-between gap-2 ${
                  scanFeedback.tone === 'success'
                    ? 'bg-emerald-50/90 dark:bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
                    : scanFeedback.tone === 'warning'
                    ? 'bg-amber-50/90 dark:bg-amber-500/12 text-amber-800 dark:text-amber-200'
                    : 'bg-slate-100/90 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300'
                }`}
              >
                <span className="min-w-0 whitespace-normal break-words">{scanFeedback.text}</span>
                <button
                  type="button"
                  onClick={() => setScanFeedback(null)}
                  aria-label="Dismiss scan notice"
                  className="w-5 h-5 rounded-md inline-flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {paginatedAuditEntries.length === 0 ? (
          <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
            <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {effectiveAuditEntries.length > 0 ? 'No matching SKUs' : 'No SKUs in this audit'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                {effectiveAuditEntries.length > 0
                  ? 'No audit items match your active search query'
                  : 'This audit session contains no product entries'}
              </p>
            </div>
            {effectiveAuditEntries.length > 0 && (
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

        {/* Mobile Active Count Cards */}
        <div className={`${SALON_MOBILE_CARD_GRID_CLASS} salon-grid-shadow-canvas pb-2`}>
          {paginatedAuditEntries.map((entry) => {
            const v = Number(entry.varianceQty || 0);
            const isCardSelected = activeInspectEntryProductId === entry.productId;
            return (
              <div
                key={`mob_aud_item_${entry.productId}`}
                data-salon-selected={isCardSelected ? 'true' : undefined}
                onClick={() => {
                  if (activeAudit) onInspectAuditEntry(activeAudit, entry);
                }}
                className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 cursor-pointer ${
                  isCardSelected ? 'salon-card-selected' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {entry.productName}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {entry.sku} · Sys {entry.systemQty} · {formatInr(entry.unitCost)}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-bold tabular-nums shrink-0 ${
                      v < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : v > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-zinc-500'
                    }`}
                  >
                    {v > 0 ? `+${v}` : v}
                  </span>
                </div>
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 dark:border-white/[0.08]"
                >
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Physical Count
                  </span>
                  {isReadOnly ? (
                    <span className="font-bold text-slate-900 dark:text-white tabular-nums text-xs">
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
                        onUpdateAuditEntry(entry.productId, {
                          countedQty: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-24 min-h-[38px] px-2 text-center rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/12 text-base font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                    />
                  )}
                </div>
                {v !== 0 && !isReadOnly && (
                  <SalonSelect
                    value={entry.reason || 'Counting Correction'}
                    onChange={(e) => onUpdateAuditEntry(entry.productId, { reason: e.target.value })}
                    className="w-full min-h-[38px] text-xs rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 px-2.5"
                  >
                    {AUDIT_REASON_OPTIONS.filter((r) => r !== 'Matched').map((reason) => (
                      <option key={reason} value={reason}>
                        {reason}
                      </option>
                    ))}
                  </SalonSelect>
                )}
              </div>
            );
          })}
        </div>

        {/* Desktop Interactive Count Sheet */}
        <div className="hidden lg:flex lg:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto flex-initial min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Product & SKU"
                      direction={auditEntrySort.field === 'name' ? auditEntrySort.direction : null}
                      onClick={() => onSortAuditEntry('name')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="System Qty"
                      direction={auditEntrySort.field === 'systemQty' ? auditEntrySort.direction : null}
                      onClick={() => onSortAuditEntry('systemQty')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Physical Count"
                      direction={auditEntrySort.field === 'countedQty' ? auditEntrySort.direction : null}
                      onClick={() => onSortAuditEntry('countedQty')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Variance"
                      direction={auditEntrySort.field === 'varianceQty' ? auditEntrySort.direction : null}
                      onClick={() => onSortAuditEntry('varianceQty')}
                    />
                  </th>
                  <th className="hidden @[720px]:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Value Impact"
                      direction={auditEntrySort.field === 'varianceValue' ? auditEntrySort.direction : null}
                      onClick={() => onSortAuditEntry('varianceValue')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Reason Code
                  </th>
                  <th className="w-[60px] py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedAuditEntries.map((entry) => {
                  const v = Number(entry.varianceQty || 0);
                  const isEntrySelected = activeInspectEntryProductId === entry.productId;
                  return (
                    <tr
                      key={entry.productId}
                      data-salon-selected={isEntrySelected ? 'true' : undefined}
                      className={isEntrySelected ? 'salon-row-selected' : undefined}
                    >
                      <td className="py-2.5 px-3 text-left align-middle">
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
                              onUpdateAuditEntry(entry.productId, {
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

                      <td className="py-2.5 px-2.5 text-center align-middle">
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
                              onChange={(e) => onUpdateAuditEntry(entry.productId, { reason: e.target.value })}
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

                      <td
                        className="w-[60px] py-2.5 px-3 text-center align-middle whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                          <SalonViewActionButton
                            isSelected={isEntrySelected}
                            onClick={() => onInspectAuditEntry(activeAudit, entry)}
                            label={`View ${entry.productName}`}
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
        )}
      </div>
    );
  }

  return (
    <div className="@container lg:flex-1 lg:min-h-0 flex flex-col">
      {audits.length === 0 ? (
        <div className="p-10 text-center rounded-2xl salon-tahoe-table-shell space-y-3">
          <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {totalAuditsCount > 0 ? 'No matching stock audits' : 'No physical stock audits yet'}
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
              {totalAuditsCount > 0
                ? 'No stock audit sessions match your active filters or search query'
                : 'Start a full or category-level stocktake to compare physical shelf counts against system stock, isolate shrinkage, and reconcile balances cleanly'}
            </p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-1">
            {totalAuditsCount > 0 ? (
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
                onClick={onStartAudit}
                className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Start First Stock Audit</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Mobile Audit Session Cards */}
          <div className={`${SALON_MOBILE_CARD_GRID_CLASS} salon-grid-shadow-canvas pb-2`}>
            {paginatedAudits.map((aud) => {
              const isCardSelected = activeInspectAuditId === aud._id;
              return (
              <div
                key={`mob_aud_${aud._id}`}
                data-salon-selected={isCardSelected ? 'true' : undefined}
                onClick={() => onOpenAudit(aud)}
                className={`p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-1.5 cursor-pointer ${
                  isCardSelected ? 'salon-card-selected' : ''
                }`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white tabular-nums">
                      {aud.auditCode}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {aud.totalSkusCounted} SKUs · {aud.performedBy || 'Salon Manager'}
                    </div>
                  </div>
                  <span className={getInventoryAuditStatusMeta(aud.status).badgeClass}>
                    {getInventoryAuditStatusMeta(aud.status).label}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] tabular-nums">
                  <span className="text-slate-500 dark:text-zinc-400">
                    {aud.scope === 'all'
                      ? 'Full Inventory'
                      : aud.scope === 'Retail'
                      ? 'Retail Only'
                      : aud.scope === 'Professional_Supply'
                      ? 'Backbar Only'
                      : aud.scopeCategory || 'Category'}
                  </span>
                  <span
                    className={`font-bold ${
                      aud.totalVarianceValue < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : aud.totalVarianceValue > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-zinc-300'
                    }`}
                  >
                    {aud.totalVarianceValue === 0
                      ? '₹0 Var'
                      : `${aud.totalVarianceValue < 0 ? '-' : '+'}${formatInr(Math.abs(aud.totalVarianceValue))}`}
                  </span>
                </div>
                <div
                  className="pt-1.5 border-t border-slate-100 dark:border-white/[0.08] flex items-center justify-between gap-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  <span className="text-[10.5px] text-slate-400 dark:text-zinc-500 tabular-nums">
                    {formatDateTime(aud.completedAt || aud.createdAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenAudit(aud)}
                    className="tahoe-touch-target h-7 px-2.5 rounded-lg border border-slate-200 dark:border-white/12 bg-white dark:bg-white/[0.05] text-slate-700 dark:text-zinc-200 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    <span>{aud.status === 'in_progress' ? 'Continue' : 'Review'}</span>
                  </button>
                </div>
              </div>
              );
            })}
          </div>

          <div className="hidden lg:flex lg:flex-col h-fit max-h-full lg:min-h-0 rounded-2xl salon-tahoe-table-shell overflow-hidden">
          <div className="overflow-x-auto flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#16171e]/95 backdrop-blur-sm">
                <tr className="bg-slate-50/70 dark:bg-[#181920]/70 border-b border-slate-200/80 dark:border-white/[0.08] text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Audit Session"
                      direction={auditSort.field === 'code' ? auditSort.direction : null}
                      onClick={() => onSortAudit('code')}
                    />
                  </th>
                  <th className="hidden @[640px]:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    Scope
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Status"
                      direction={auditSort.field === 'status' ? auditSort.direction : null}
                      onClick={() => onSortAudit('status')}
                    />
                  </th>
                  <th className="py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Variance & Shrinkage"
                      direction={auditSort.field === 'variance' ? auditSort.direction : null}
                      onClick={() => onSortAudit('variance')}
                    />
                  </th>
                  <th className="hidden @[800px]:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
                    <SalonSortableHeader
                      label="Timestamp"
                      direction={auditSort.field === 'date' ? auditSort.direction : null}
                      onClick={() => onSortAudit('date')}
                    />
                  </th>
                  <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                {paginatedAudits.map((aud) => {
                  const isSessionSelected = activeInspectAuditId === aud._id;
                  return (
                  <tr
                    key={aud._id}
                    data-salon-selected={isSessionSelected ? 'true' : undefined}
                    onClick={() => onInspectAudit(aud)}
                    className={`cursor-pointer ${isSessionSelected ? 'salon-row-selected' : ''}`}
                  >
                    <td className="py-2.5 px-3 text-left align-middle">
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
                      <span className={getInventoryAuditStatusMeta(aud.status).badgeClass}>
                        {getInventoryAuditStatusMeta(aud.status).label}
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
                      className="py-2.5 px-3 text-center align-middle whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                        <SalonViewActionButton
                          isSelected={isSessionSelected}
                          onClick={() => onInspectAudit(aud)}
                          label={`View ${aud.auditCode}`}
                        />
                        <button
                          type="button"
                          onClick={() => onOpenAudit(aud)}
                          data-tahoe-tooltip={aud.status === 'in_progress' ? 'Resume Counting' : 'View Report'}
                          aria-label={`Open ${aud.auditCode}`}
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/90 dark:bg-white/[0.05] hover:bg-sky-50/85 hover:border-sky-300/85 dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 text-slate-700 hover:text-sky-700 dark:text-zinc-200 dark:hover:text-sky-300 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer shrink-0"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>{aud.status === 'in_progress' ? 'Continue' : 'Review'}</span>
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
