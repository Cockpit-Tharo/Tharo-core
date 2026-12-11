'use client';

import React, { useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { X, FileSpreadsheet, Send, AlertCircle, CheckCircle2 } from 'lucide-react';

interface PdfModalProps {
  tenant: Tenant | null;
  customer: Customer | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const PdfModal: React.FC<PdfModalProps> = ({
  tenant,
  customer,
  onClose,
  onSuccess,
}) => {
  const [title, setTitle] = useState('Payment Receipt');
  const [refNumber, setRefNumber] = useState(`RCP-${Math.floor(100000 + Math.random() * 900000)}`);
  const [itemName, setItemName] = useState('Service Consultation Fee');
  const [amount, setAmount] = useState('1500');
  const [notes, setNotes] = useState('Thank you for choosing us! Please retain this receipt.');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerateAndSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !customer) return;

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      setErrorMsg('Please enter a valid amount.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      await apiClient(`/api/customers/${customer._id}/send-pdf`, {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          refNumber: refNumber.trim(),
          itemName: itemName.trim(),
          amount: parsedAmount,
          notes: notes.trim(),
        }),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate and dispatch PDF.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl rounded-[24px] shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden border border-slate-200/80 dark:border-white/15">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              <FileSpreadsheet className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Generate &amp; Dispatch PDF Receipt</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleGenerateAndSend} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="flex flex-col justify-end">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Document Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                required
              />
            </div>
            <div className="flex flex-col justify-end">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Reference ID
              </label>
              <input
                type="text"
                value={refNumber}
                onChange={(e) => setRefNumber(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069] tabular-nums"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div className="sm:col-span-2 flex flex-col justify-end">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Item / Service Description
              </label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                required
              />
            </div>
            <div className="flex flex-col justify-end">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                Amount (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069] tabular-nums"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Customer Notes / Terms
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
            />
          </div>

          <div className="p-3 bg-black/[0.03] dark:bg-white/[0.04] rounded-2xl border border-slate-200/60 dark:border-white/10 text-xs space-y-1">
            <div className="text-[11px] font-semibold text-slate-900 dark:text-white">Delivery Method:</div>
            <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
              Auto-renders a professional PDF document branded with {tenant?.name || 'Tharo'}, saves public download URL, and dispatches directly via WhatsApp document attachment.
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleGenerateAndSend}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3 h-3" />
            <span>{isSubmitting ? 'Rendering PDF...' : 'Dispatch Document'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
