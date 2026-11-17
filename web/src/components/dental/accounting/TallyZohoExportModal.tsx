'use client';

import React, { useState } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import { X, Download, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import { apiClient } from '@/lib/api';

const SHEET_SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.85 };

interface TallyZohoExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  branchId: string;
}

export const TallyZohoExportModal: React.FC<TallyZohoExportModalProps> = ({
  isOpen,
  onClose,
  branchId
}) => {
  const [format, setFormat] = useState<'tally' | 'zoho'>('tally');
  const [gstMode, setGstMode] = useState<'exempt' | 'taxable_18'>('exempt');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().split('T')[0];
  });
  const [toDate, setToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleExport = async () => {
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const qs = new URLSearchParams({
        branchId,
        format,
        gstMode,
        from: fromDate,
        to: toDate
      });
      const res = await apiClient<{ rows: Array<Record<string, unknown>>; count: number }>(
        `/api/dental/accounting/tally-export?${qs.toString()}`
      );
      const rows = res?.rows || [];
      if (rows.length === 0) {
        setErrorMsg('No invoices found in the selected date range.');
        return;
      }

      const headers = [
        'Voucher Date',
        'Invoice Number',
        'Voucher Type',
        'Party Ledger Name',
        'Patient Phone',
        'Branch ID',
        'SAC Code',
        'Particulars',
        'Taxable Value',
        'CGST Rate',
        'CGST Amount',
        'SGST Rate',
        'SGST Amount',
        'IGST Amount',
        'Grand Total',
        'Paid Amount',
        'Pending Due',
        'Status',
        'Payment Mode',
        'Payment Reference'
      ];

      const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const csvLines = [
        headers.join(','),
        ...rows.map(r =>
          [
            r.voucherDate,
            r.invoiceNumber,
            r.voucherType,
            r.partyLedgerName,
            r.patientPhone,
            r.branchId,
            r.sacCode,
            r.particulars,
            r.taxableValue,
            r.cgstRate,
            r.cgstAmount,
            r.sgstRate,
            r.sgstAmount,
            r.igstAmount,
            r.grandTotal,
            r.paidAmount,
            r.pendingDue,
            r.status,
            r.paymentMode,
            r.paymentReference
          ]
            .map(escapeCsv)
            .join(',')
        )
      ];

      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tharo_${format}_gst_export_${fromDate}_to_${toDate}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg(`Exported ${rows.length} invoices ready for ${format === 'tally' ? 'Tally Prime' : 'Zoho Books'}.`);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export accounting register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md bg-slate-900/15 dark:bg-black/35"
            onClick={onClose}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 12 }}
              transition={SHEET_SPRING}
              onClick={e => e.stopPropagation()}
              className="w-full max-w-lg rounded-2xl bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/80 dark:border-white/10 shadow-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-2.5">
                  <FileSpreadsheet className="w-5 h-5 text-teal-600" />
                  <div>
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      GST Accounting Export
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Download sales register formatted for Tally Prime or Zoho Books
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="p-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Accounting Software
                  </label>
                  <select
                    value={format}
                    onChange={e => setFormat(e.target.value as 'tally' | 'zoho')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="tally">Tally Prime (Sales Vouchers)</option>
                    <option value="zoho">Zoho Books (GST Invoices)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tax Classification
                  </label>
                  <select
                    value={gstMode}
                    onChange={e => setGstMode(e.target.value as 'exempt' | 'taxable_18')}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="exempt">Clinical Healthcare Exempt (SAC 999312)</option>
                    <option value="taxable_18">18% GST Split (9% CGST + 9% SGST)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    value={fromDate}
                    onChange={e => setFromDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    value={toDate}
                    onChange={e => setToDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#121216] text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {statusMsg && (
                <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-500/30 text-xs text-teal-700 dark:text-teal-300 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{statusMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleExport}
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{loading ? 'Preparing CSV...' : 'Download GST CSV'}</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
