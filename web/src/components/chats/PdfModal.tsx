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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#111b21] rounded-xl shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden border border-[#e9edef] dark:border-[#202c33] transition-colors">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#e9edef] dark:border-[#202c33] flex items-center justify-between bg-[#f0f2f5] dark:bg-[#202c33] transition-colors">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#008069] dark:text-[#00a884]" />
            <h2 className="text-[16px] font-semibold text-[#111b21] dark:text-[#e9edef]">Generate & Dispatch PDF Receipt</h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#2a3942] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleGenerateAndSend} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                Document Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                Reference ID
              </label>
              <input
                type="text"
                value={refNumber}
                onChange={(e) => setRefNumber(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                Item / Service Description
              </label>
              <input
                type="text"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
                Amount (INR)
              </label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
              Customer Notes / Terms
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
            />
          </div>

          <div className="p-3 bg-[#f0f2f5] dark:bg-[#202c33]/50 rounded-lg border border-[#e9edef] dark:border-[#2a3942] text-xs space-y-1">
            <div className="text-[11px] font-semibold text-[#111b21] dark:text-[#e9edef]">Delivery Method:</div>
            <p className="text-[#54656f] dark:text-[#8696a0]">
              Auto-renders a professional PDF document branded with {tenant?.name || 'Clinic'}, saves public download URL, and dispatches directly via WhatsApp document attachment.
            </p>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#e9edef] dark:border-[#202c33] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-end gap-2 transition-colors">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3 py-1.5 text-xs text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#202c33] rounded-md transition"
          >
            Cancel
          </button>
          <button
            onClick={handleGenerateAndSend}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-md shadow-sm transition disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
            <span>{isSubmitting ? 'Rendering PDF...' : 'Dispatch Document'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
