'use client';

import React, { useEffect, useState } from 'react';
import {
  X,
  Send,
  MessageSquare,
  Check,
  Link2,
  Copy
} from 'lucide-react';
import { SalonFormTemplate, SalonFormSubmission, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonSelect } from '../shared/SalonSelect';

interface DispatchWhatsAppModalProps {
  template: SalonFormTemplate;
  onClose: () => void;
  onSuccess: (submission: SalonFormSubmission) => void;
  tenantId?: string;
  tenantName?: string;
  defaultClientName?: string;
  defaultClientPhone?: string;
}

export const DispatchWhatsAppModal: React.FC<DispatchWhatsAppModalProps> = ({
  template,
  onClose,
  onSuccess,
  tenantId,
  tenantName,
  defaultClientName = '',
  defaultClientPhone = ''
}) => {
  const [clientName, setClientName] = useState(defaultClientName);
  const [clientPhone, setClientPhone] = useState(defaultClientPhone);
  const [stylistName, setStylistName] = useState('Any Senior Stylist');
  const [stylists, setStylists] = useState<SalonStaff[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [dispatchedResult, setDispatchedResult] = useState<{ secureUrl: string; message: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    apiClient<{ staff: SalonStaff[] }>('/api/salon/staff')
      .then(res => {
        if (res?.staff) setStylists(res.staff.filter(s => s.isActive !== false));
      })
      .catch(() => {});
  }, []);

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
          category: template.category,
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
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to dispatch form link via WhatsApp.');
    } finally {
      setIsSending(false);
    }
  };

  const handleCopyLink = async () => {
    if (!dispatchedResult?.secureUrl) return;
    try {
      await navigator.clipboard.writeText(dispatchedResult.secureUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 3000);
    } catch {
      setErrorMsg('Clipboard access denied. Please copy the link manually.');
    }
  };

  return (
    <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
            <Send className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
              Dispatch Form via WhatsApp
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Send direct secure link for mobile completion
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Content */}
      {dispatchedResult ? (
        <div className="p-4 space-y-4 overflow-y-auto overscroll-contain scrollbar-none flex-1">
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto shadow-xs">
              <Check className="w-5 h-5" />
            </div>
            <h4 className="text-sm font-bold text-emerald-900 dark:text-emerald-100">
              Form Dispatched Successfully
            </h4>
            <p className="text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed">
              WhatsApp message sent to <strong>{clientPhone}</strong> with a secure link to fill the {template.title}.
            </p>
          </div>

          <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 space-y-1.5">
            <div className="text-[11px] font-semibold text-slate-500 flex items-center justify-between">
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
            <div className="text-xs tabular-nums text-slate-800 dark:text-slate-200 break-all select-all">
              {dispatchedResult.secureUrl}
            </div>
          </div>

          <a
            href={dispatchedResult.secureUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2 rounded-xl text-xs font-semibold border border-slate-200/85 dark:border-white/10 bg-white/82 hover:bg-white dark:bg-white/[0.06] text-teal-700 dark:text-teal-400 transition inline-flex items-center justify-center gap-1.5"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Open Signing Form Link</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition cursor-pointer shadow-2xs"
          >
            Done &amp; Return to Forms Log
          </button>
        </div>
      ) : (
        <SalonPagedForm
          resetKey={`dispatch-wa-${template._id}`}
          onSubmit={handleSend}
          onCancel={onClose}
          submitLabel="Send via WhatsApp"
          submittingLabel="Dispatching..."
          isSubmitting={isSending}
          submitIcon={<Send className="w-3.5 h-3.5" />}
          submitButtonClassName="px-4 py-1.5 rounded-xl text-xs font-bold bg-[#008069] hover:bg-[#00725c] text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
          footerClassName="!bg-transparent !border-t-0"
          topBanner={
            errorMsg ? (
              <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                {errorMsg}
              </div>
            ) : undefined
          }
          blocks={[
            {
              id: 'wa-template-info',
              content: (
                <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 text-xs">
                  <span className="text-slate-400 font-semibold block text-[10.5px]">Selected Form Template</span>
                  <span className="font-bold text-slate-900 dark:text-white mt-0.5 block">{template.title}</span>
                  <span className="text-[10px] text-teal-600 font-semibold mt-0.5 block">
                    {template.category} · Est. {template.estimatedMinutes} mins to complete
                  </span>
                </div>
              ),
            },
            {
              id: 'wa-client-identity',
              content: (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                      className="w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      WhatsApp Phone *
                    </label>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) => setClientPhone(e.target.value)}
                      placeholder="e.g. +91 98201 11223"
                      required
                      data-salon-phone="true"
                      className="w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 tabular-nums"
                    />
                  </div>
                </div>
              ),
            },
            {
              id: 'wa-stylist',
              content: (
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Attending Stylist / Station
                  </label>
                  <SalonSelect
                    value={stylistName}
                    onChange={(e) => setStylistName(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
                  >
                    <option value="Any Senior Stylist">Any Senior Stylist</option>
                    {stylists.map(st => (
                      <option key={st._id} value={`${st.name}${st.chairNumber ? ` (${st.chairNumber})` : ''}`}>
                        {st.name}{st.chairNumber ? ` · ${st.chairNumber}` : ''}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              ),
            },
            {
              id: 'wa-preview',
              content: (
                <div className="p-3 rounded-xl bg-[#efeae2] dark:bg-[#111b21] border border-[#d1d7db] dark:border-[#222d34] space-y-1.5 text-xs">
                  <div className="text-[10.5px] font-semibold text-slate-500 flex items-center gap-1">
                    <MessageSquare className="w-3 h-3 text-emerald-600" />
                    <span>WhatsApp Message Preview</span>
                  </div>
                  <p className="text-slate-800 dark:text-slate-200 text-[11.5px] leading-relaxed">
                    &quot;Hello {clientName || 'Client'}, welcome to {tenantName || 'our salon'}. Please complete your digital consultation before your treatment: [Secure Link]&quot;
                  </p>
                </div>
              ),
            },
          ] satisfies SalonPagedFormBlock[]}
        />
      )}
    </div>
  );
};

