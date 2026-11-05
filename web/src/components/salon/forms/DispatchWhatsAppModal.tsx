'use client';

import React, { useState } from 'react';
import {
  X,
  Send,
  MessageSquare,
  Check,
  RefreshCw,
  Phone,
  User,
  Sparkles,
  Link2,
  Copy
} from 'lucide-react';
import { SalonFormTemplate, SalonFormSubmission } from '@/types/salon';
import { apiClient } from '@/lib/api';

interface DispatchWhatsAppModalProps {
  template: SalonFormTemplate;
  onClose: () => void;
  onSuccess: (submission: SalonFormSubmission) => void;
  tenantId?: string;
  defaultClientName?: string;
  defaultClientPhone?: string;
}

export const DispatchWhatsAppModal: React.FC<DispatchWhatsAppModalProps> = ({
  template,
  onClose,
  onSuccess,
  tenantId,
  defaultClientName = '',
  defaultClientPhone = ''
}) => {
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientPhone, setClientPhone] = useState(defaultClientPhone);
  const [stylistName, setStylistName] = useState('Any Senior Stylist');
  const [customNote, setCustomNote] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [dispatchedResult, setDispatchedResult] = useState<{ secureUrl: string; message: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim()) {
      setErrorMsg('Client Name and Phone are required.');
      return;
    }

    setIsSending(true);
    setErrorMsg(null);

    try {
      const res = await apiClient<{
        success: boolean;
        message: string;
        secureUrl: string;
        submission: SalonFormSubmission;
      }>('/api/salon/forms/send-whatsapp', {
        method: 'POST',
        body: JSON.stringify({
          tenantId,
          templateId: template._id,
          formTitle: template.title,
          clientName: clientName.trim(),
          clientPhone: clientPhone.trim(),
          stylistName: stylistName.trim()
        })
      });

      if (res && res.success) {
        setDispatchedResult({
          secureUrl: res.secureUrl,
          message: res.message
        });
        if (res.submission) {
          onSuccess(res.submission);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to dispatch form link via WhatsApp.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyLink = () => {
    if (dispatchedResult?.secureUrl) {
      navigator.clipboard.writeText(dispatchedResult.secureUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-emerald-50/50 dark:bg-emerald-950/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Dispatch Form via WhatsApp
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Send direct secure link for client mobile completion
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        {dispatchedResult ? (
          <div className="p-5 space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
              <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-xs">
                <Check className="w-5 h-5" />
              </div>
              <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
                Form Dispatched Successfully!
              </h4>
              <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
                WhatsApp message sent to <strong>{clientPhone}</strong> with a secure link to fill the {template.title}.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center justify-between">
                <span>Direct Filling Link</span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="text-xs text-teal-600 hover:text-teal-700 font-bold flex items-center gap-1 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
              <div className="text-xs font-mono text-slate-800 dark:text-slate-200 truncate select-all">
                {dispatchedResult.secureUrl}
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition cursor-pointer shadow-2xs"
            >
              Done & Return to Forms Log
            </button>
          </div>
        ) : (
          <form onSubmit={handleSend} className="p-4 sm:p-5 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold">
                {errorMsg}
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs">
              <span className="text-slate-400 font-semibold block text-[10.5px]">Selected Form Template:</span>
              <span className="font-bold text-slate-900 dark:text-white mt-0.5 block">{template.title}</span>
              <span className="text-[10px] text-teal-600 font-semibold mt-0.5 block">
                {template.category} • Est. {template.estimatedMinutes} mins to complete
              </span>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Client Full Name *
              </label>
              <input
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. Meenakshi Sundaram"
                required
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                WhatsApp Phone Number *
              </label>
              <input
                type="tel"
                value={clientPhone}
                onChange={(e) => setClientPhone(e.target.value)}
                placeholder="e.g. +91 98201 11223"
                required
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                Attending Stylist / Station
              </label>
              <input
                type="text"
                value={stylistName}
                onChange={(e) => setStylistName(e.target.value)}
                placeholder="e.g. Simran K. (Station 2)"
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* WhatsApp Message Preview Bubble */}
            <div className="p-3 rounded-xl bg-[#efeae2] dark:bg-[#111b21] border border-[#d1d7db] dark:border-[#222d34] space-y-1.5 text-xs">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                <MessageSquare className="w-3 h-3 text-emerald-600" />
                <span>WhatsApp Message Preview</span>
              </div>
              <p className="text-slate-800 dark:text-slate-200 text-[11.5px] leading-relaxed">
                "Hello {clientName || 'Client'}, welcome to Tharo Salon & Spa! Please take 2 minutes to complete your quick digital consultation and skin/hair health intake before your treatment: [Secure Link]"
              </p>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                disabled={isSending}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
              >
                {isSending ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Send via WhatsApp</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

