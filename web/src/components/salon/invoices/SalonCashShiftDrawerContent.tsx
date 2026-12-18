'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Banknote, CheckCircle2, RefreshCw, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { SalonCashShift, SalonCashShiftDenomination, SalonInvoice } from '@/types/salon';
import {
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
} from '../shared/SalonInspectorPrimitives';

interface SalonCashShiftDrawerContentProps {
  invoices: SalonInvoice[];
  onClose: () => void;
  onNotice?: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const DENOMINATIONS: Array<{ key: keyof SalonCashShiftDenomination; label: string; unitValue: number }> = [
  { key: 500, label: '₹500 Notes', unitValue: 500 },
  { key: 200, label: '₹200 Notes', unitValue: 200 },
  { key: 100, label: '₹100 Notes', unitValue: 100 },
  { key: 50, label: '₹50 Notes', unitValue: 50 },
  { key: 20, label: '₹20 Notes', unitValue: 20 },
  { key: 10, label: '₹10 Notes', unitValue: 10 },
  { key: 'coins', label: 'Coins (₹ Total)', unitValue: 1 },
];

const INITIAL_DENOMS: SalonCashShiftDenomination = {
  500: 0,
  200: 0,
  100: 0,
  50: 0,
  20: 0,
  10: 0,
  coins: 0,
};

interface LiveCashShiftSummary {
  cashSales: number;
  giftCardCashSales: number;
  cashRefunds: number;
  pettyCashExpenses: number;
  expectedCash: number;
}

export const SalonCashShiftDrawerContent: React.FC<SalonCashShiftDrawerContentProps> = ({
  invoices,
  onClose,
  onNotice,
}) => {
  const [shifts, setShifts] = useState<SalonCashShift[]>([]);
  const [liveSummary, setLiveSummary] = useState<LiveCashShiftSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [openingCashInput, setOpeningCashInput] = useState('2000');
  const [openNotes, setOpenNotes] = useState('');
  const [countedNotes, setCountedNotes] = useState<SalonCashShiftDenomination>(INITIAL_DENOMS);
  const [closeNotes, setCloseNotes] = useState('');
  const [confirmCloseStep, setConfirmCloseStep] = useState(false);
  const [lastClosedReport, setLastClosedReport] = useState<SalonCashShift | null>(null);

  const loadShifts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        shifts?: SalonCashShift[];
        liveSummary?: LiveCashShiftSummary | null;
      }>('/api/salon/cash-shifts');
      if (Array.isArray(res?.shifts)) {
        setShifts(res.shifts);
      }
      setLiveSummary(res?.liveSummary ?? null);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load cash shifts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadShifts();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadShifts]);

  const openShift = useMemo(
    () => shifts.find((s) => s.status === 'open') || null,
    [shifts]
  );

  const closedHistory = useMemo(
    () => shifts.filter((s) => s.status === 'closed').slice(0, 5),
    [shifts]
  );

  const actualCashCounted = useMemo(() => {
    const raw =
      Number(countedNotes[500] || 0) * 500 +
      Number(countedNotes[200] || 0) * 200 +
      Number(countedNotes[100] || 0) * 100 +
      Number(countedNotes[50] || 0) * 50 +
      Number(countedNotes[20] || 0) * 20 +
      Number(countedNotes[10] || 0) * 10 +
      Number(countedNotes.coins || 0);
    return Math.round(raw * 100) / 100;
  }, [countedNotes]);

  // Prefer authoritative server liveSummary (which reconciles net Gift Card cash invoices, Gift Card cash sales, petty cash, and cash refunds)
  const shiftBreakdown = useMemo(() => {
    if (liveSummary) {
      return {
        ...liveSummary,
        isAuthoritative: true,
      };
    }
    if (!openShift) {
      return {
        cashSales: 0,
        giftCardCashSales: 0,
        cashRefunds: 0,
        pettyCashExpenses: 0,
        expectedCash: 0,
        isAuthoritative: false,
      };
    }
    const openedMs = new Date(openShift.openedAt).getTime();
    let cashSales = 0;
    let cashRefunds = 0;
    for (const inv of invoices) {
      const rawDate = inv.paidAt || inv.createdAt;
      if (!rawDate) continue;
      const invDate = new Date(rawDate).getTime();
      if (Number.isNaN(invDate) || invDate < openedMs) continue;
      if (inv.status === 'paid') {
        if (inv.paymentMethod === 'cash') {
          cashSales += Math.max(0, Number(inv.totalAmount || 0) - Number(inv.giftCardAmount || 0));
        } else if (inv.paymentMethod === 'split') {
          cashSales += Math.max(0, Number(inv.splitDetails?.cash || 0));
        }
      } else if (inv.status === 'refunded') {
        if (inv.paymentMethod === 'cash') {
          cashRefunds += Math.max(0, Number(inv.totalAmount || 0) - Number(inv.giftCardAmount || 0));
        } else if (inv.paymentMethod === 'split') {
          cashRefunds += Math.max(0, Number(inv.splitDetails?.cash || 0));
        }
      }
    }
    const rSales = Math.round(cashSales * 100) / 100;
    const rRefunds = Math.round(cashRefunds * 100) / 100;
    const expectedCash = Math.round((Number(openShift.openingCash || 0) + rSales - rRefunds) * 100) / 100;
    return {
      cashSales: rSales,
      giftCardCashSales: 0,
      cashRefunds: rRefunds,
      pettyCashExpenses: 0,
      expectedCash,
      isAuthoritative: false,
    };
  }, [liveSummary, openShift, invoices]);

  const estimatedVariance = Math.round((actualCashCounted - shiftBreakdown.expectedCash) * 100) / 100;

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    setLastClosedReport(null);
    try {
      const res = await apiClient<{ success?: boolean; shift?: SalonCashShift }>('/api/salon/cash-shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          openingCash: Math.max(0, Number(openingCashInput) || 0),
          notes: openNotes.trim(),
        }),
      });
      if (res?.shift) {
        setShifts((prev) => [res.shift!, ...prev.filter((s) => s._id !== res.shift!._id)]);
        setLiveSummary({
          cashSales: 0,
          giftCardCashSales: 0,
          cashRefunds: 0,
          pettyCashExpenses: 0,
          expectedCash: Number(res.shift.openingCash || 0),
        });
        setOpenNotes('');
        onNotice?.('Cash register shift opened', 'success');
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to open cash shift.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseShift = async () => {
    if (!openShift) return;
    if (!confirmCloseStep) {
      setConfirmCloseStep(true);
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await apiClient<{ success?: boolean; shift?: SalonCashShift }>('/api/salon/cash-shifts/close', {
        method: 'POST',
        body: JSON.stringify({
          shiftId: openShift._id,
          countedNotes,
          notes: closeNotes.trim(),
        }),
      });
      if (res?.shift) {
        setLastClosedReport(res.shift);
        setShifts((prev) => prev.map((s) => (s._id === res.shift!._id ? res.shift! : s)));
        setLiveSummary(null);
        setCountedNotes(INITIAL_DENOMS);
        setCloseNotes('');
        setConfirmCloseStep(false);
        onNotice?.('Register closed & Z-Report generated', 'success');
        window.dispatchEvent(new Event('salon-data-updated'));
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to close register shift.');
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full min-h-[38px] sm:min-h-[32px] px-2.5 py-1 rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums';

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="shrink-0 px-4 pt-3 pb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
            <Banknote className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold tracking-tight leading-snug text-slate-900 dark:text-white truncate">
              Cash Register &amp; Z-Report
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
              Denomination count, variance audit &amp; shift close
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => void loadShifts()}
            disabled={loading}
            aria-label="Refresh cash shifts"
            className="tahoe-touch-target w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Z-Report drawer"
            className="tahoe-touch-target w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pb-3 space-y-2.5">
        {errorMsg && (
          <div className="rounded-xl bg-amber-50/95 dark:bg-amber-950/60 border border-amber-200/90 dark:border-amber-800/60 px-3 py-2 text-[11px] font-medium text-amber-950 dark:text-amber-100">
            {errorMsg}
          </div>
        )}

        {lastClosedReport && (
          <SalonInspectorOverviewCard title="Finalized Z-Report Summary">
            <SalonInspectorKvRow
              label="Opening Float"
              value={`₹${Number(lastClosedReport.openingCash || 0).toLocaleString('en-IN')}`}
              tabular
            />
            <SalonInspectorKvRow
              label="Cash Invoice Sales (+)"
              value={`₹${Number(lastClosedReport.cashSales || 0).toLocaleString('en-IN')}`}
              tabular
            />
            {Number(lastClosedReport.giftCardCashSales || 0) > 0 && (
              <SalonInspectorKvRow
                label="Gift Card Cash Sales (+)"
                value={`₹${Number(lastClosedReport.giftCardCashSales || 0).toLocaleString('en-IN')}`}
                tabular
              />
            )}
            <SalonInspectorKvRow
              label="Petty Cash / Refunds (-)"
              value={`₹${(Number(lastClosedReport.pettyCashExpenses || 0) + Number(lastClosedReport.cashRefunds || 0)).toLocaleString('en-IN')}`}
              tabular
            />
            <SalonInspectorKvRow
              label="Server Expected Cash"
              value={`₹${Number(lastClosedReport.expectedCash || 0).toLocaleString('en-IN')}`}
              emphasis
              tabular
            />
            <SalonInspectorKvRow
              label="Actual Counted"
              value={`₹${Number(lastClosedReport.actualCash || 0).toLocaleString('en-IN')}`}
              emphasis
              tabular
            />
            <SalonInspectorKvRow
              label="Final Variance"
              value={
                <span
                  className={`font-bold ${
                    lastClosedReport.variance === 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : lastClosedReport.variance > 0
                      ? 'text-sky-700 dark:text-sky-300'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {lastClosedReport.variance === 0
                    ? '₹0 (Exact Match)'
                    : `${lastClosedReport.variance > 0 ? '+' : ''}₹${Number(lastClosedReport.variance || 0).toLocaleString('en-IN')}`}
                </span>
              }
              tabular
            />
          </SalonInspectorOverviewCard>
        )}

        {openShift ? (
          <>
            <SalonInspectorOverviewCard title="Active Shift Drawer Balance">
              <SalonInspectorKvRow
                label="Opened At"
                value={new Date(openShift.openedAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                tabular
              />
              <SalonInspectorKvRow
                label="Opening Float"
                value={`₹${Number(openShift.openingCash || 0).toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Cash Invoice Sales (Net)"
                value={`₹${shiftBreakdown.cashSales.toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Gift Card Cash Sales (+)"
                value={`₹${shiftBreakdown.giftCardCashSales.toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Petty Cash Expenses (-)"
                value={`₹${shiftBreakdown.pettyCashExpenses.toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label="Cash Refunds (-)"
                value={`₹${shiftBreakdown.cashRefunds.toLocaleString('en-IN')}`}
                tabular
              />
              <SalonInspectorKvRow
                label={shiftBreakdown.isAuthoritative ? 'Expected Cash' : 'Est. Expected Cash*'}
                value={`₹${shiftBreakdown.expectedCash.toLocaleString('en-IN')}`}
                emphasis
                tabular
              />
              <SalonInspectorKvRow
                label="Counted Actual"
                value={`₹${actualCashCounted.toLocaleString('en-IN')}`}
                emphasis
                tabular
              />
              <SalonInspectorKvRow
                label={shiftBreakdown.isAuthoritative ? 'Expected Variance' : 'Est. Variance'}
                value={
                  <span
                    className={`font-bold ${
                      Math.abs(estimatedVariance) < 0.01
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : estimatedVariance > 0
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {Math.abs(estimatedVariance) < 0.01
                      ? '₹0 (Balanced)'
                      : `${estimatedVariance > 0 ? '+' : ''}₹${estimatedVariance.toLocaleString('en-IN')}`}
                  </span>
                }
                tabular
              />
            </SalonInspectorOverviewCard>

            <div className="p-3 rounded-2xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2">
              <div className="text-[11px] font-bold text-slate-700 dark:text-zinc-200">
                Denomination Count
              </div>
              <div className="space-y-1.5">
                {DENOMINATIONS.map((denom) => {
                  const qty = countedNotes[denom.key] ?? 0;
                  const subTotal = Math.round(Number(qty || 0) * denom.unitValue * 100) / 100;
                  return (
                    <div
                      key={String(denom.key)}
                      className="grid grid-cols-[112px_1fr_84px] items-center gap-2 text-xs"
                    >
                      <span className="font-semibold text-slate-700 dark:text-zinc-300">
                        {denom.label}
                      </span>
                      <input
                        type="number"
                        min={0}
                        step={denom.key === 'coins' ? 'any' : 1}
                        value={qty}
                        aria-label={denom.label}
                        onChange={(e) => {
                          setConfirmCloseStep(false);
                          const val = Math.max(0, Number(e.target.value) || 0);
                          setCountedNotes((prev) => ({
                            ...prev,
                            [denom.key]: denom.key === 'coins' ? val : Math.round(val),
                          }));
                        }}
                        className={inputCls}
                      />
                      <span className="text-right font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                        ₹{subTotal.toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="pt-1">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                  Closing Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={closeNotes}
                  onChange={(e) => {
                    setConfirmCloseStep(false);
                    setCloseNotes(e.target.value);
                  }}
                  placeholder="Petty cash settled / drawer verified"
                  className={inputCls}
                />
              </div>
              <p className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                *Server reconciles petty cash expenses and cash refunds during final Z-Report close.
              </p>
            </div>
          </>
        ) : (
          <form
            onSubmit={handleOpenShift}
            className="p-3.5 rounded-2xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-3"
          >
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                No Open Register Shift
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Start a shift with your opening drawer float to track cash sales &amp; close Z-Reports.
              </p>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                Opening Cash Float (₹) *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={openingCashInput}
                onChange={(e) => setOpeningCashInput(e.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                Shift Notes (Optional)
              </label>
              <input
                type="text"
                value={openNotes}
                onChange={(e) => setOpenNotes(e.target.value)}
                placeholder="Morning desk float verified"
                className={inputCls}
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[40px] sm:min-h-[34px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer transition disabled:opacity-50"
            >
              {submitting ? 'Opening Shift' : 'Open Cash Register Shift'}
            </button>
          </form>
        )}

        {closedHistory.length > 0 && (
          <div className="p-3 rounded-2xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2">
            <div className="text-[11px] font-bold text-slate-700 dark:text-zinc-200">
              Recent Closed Z-Reports
            </div>
            <div className="space-y-1.5">
              {closedHistory.map((item) => (
                <div
                  key={item._id}
                  className="px-2.5 py-2 rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2 text-[11px] tabular-nums"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-zinc-100 truncate">
                      {new Date(item.closedAt || item.openedAt).toLocaleDateString('en-IN', {
                        day: '2-digit',
                        month: 'short',
                      })}
                      {' · '}₹{Number(item.actualCash || 0).toLocaleString('en-IN')}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                      Exp ₹{Number(item.expectedCash || 0).toLocaleString('en-IN')} · {item.closedBy || 'Cashier'}
                    </div>
                  </div>
                  <span
                    className={`font-bold shrink-0 ${
                      item.variance === 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : item.variance > 0
                        ? 'text-sky-700 dark:text-sky-300'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.variance === 0
                      ? '₹0 var'
                      : `${item.variance > 0 ? '+' : ''}₹${Number(item.variance || 0).toLocaleString('en-IN')}`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      {openShift && (
        <div className="shrink-0 px-4 pt-2 pb-3 bg-transparent space-y-1.5">
          <div className="flex items-center gap-2">
            {confirmCloseStep && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmCloseStep(false)}
                className="min-h-[40px] sm:min-h-[34px] px-3 rounded-xl bg-slate-900/6 hover:bg-slate-900/12 dark:bg-white/10 dark:hover:bg-white/16 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Back
              </button>
            )}
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCloseShift()}
              className={`flex-1 min-h-[40px] sm:min-h-[34px] px-3.5 rounded-xl text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition disabled:opacity-50 ${
                confirmCloseStep
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-teal-600 hover:bg-teal-700'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {submitting
                  ? 'Closing Shift'
                  : confirmCloseStep
                  ? `Confirm Close (Counted ₹${actualCashCounted.toLocaleString('en-IN')})`
                  : 'Close Register & Generate Z-Report'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
