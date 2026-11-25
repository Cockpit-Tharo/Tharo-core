'use client';

import React, { useState, useEffect } from 'react';
import { MetaTemplate, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import {
  X,
  Send,
  User,
  AlertCircle,
  CheckCircle2,
  Phone,
  Sparkles,
  Wallet,
  ShieldCheck
} from 'lucide-react';

interface DispatchTemplateModalProps {
  tenant: Tenant | null;
  templates: MetaTemplate[];
  defaultTemplate: MetaTemplate | null;
  activeCustomer: Customer | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const DispatchTemplateModal: React.FC<DispatchTemplateModalProps> = ({
  tenant,
  templates,
  defaultTemplate,
  activeCustomer,
  onClose,
  onSuccess
}) => {
  const [selectedTemplateName, setSelectedTemplateName] = useState<string>(
    defaultTemplate ? defaultTemplate.name : templates[0]?.name || ''
  );
  const [customerPhone, setCustomerPhone] = useState<string>(activeCustomer?.phone || '');
  const [customerName, setCustomerName] = useState<string>(activeCustomer?.name || '');
  const [variables, setVariables] = useState<Record<string, string>>({
    '1': activeCustomer?.name || 'Customer'
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedTemplate = templates.find((t) => t.name === selectedTemplateName);

  // Keyboard Escape listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Initialize variable placeholders when selected template changes
  useEffect(() => {
    if (selectedTemplate) {
      const initialVars: Record<string, string> = {};
      for (let i = 1; i <= selectedTemplate.bodyVariableCount; i++) {
        if (i === 1 && customerName) {
          initialVars[`${i}`] = customerName;
        } else {
          initialVars[`${i}`] = variables[`${i}`] || '';
        }
      }
      setVariables(initialVars);
    }
  }, [selectedTemplateName, customerName]);

  const handleVariableChange = (index: number, val: string) => {
    setVariables((prev) => ({
      ...prev,
      [`${index}`]: val
    }));
  };

  const getPreviewBodyText = () => {
    if (!selectedTemplate) return 'Select a template to preview';
    const bodyComponent = selectedTemplate.components.find((c) => c.type === 'BODY');
    if (!bodyComponent || !bodyComponent.text) return '';

    let text = bodyComponent.text;
    for (let i = 1; i <= selectedTemplate.bodyVariableCount; i++) {
      const val = variables[`${i}`] || `{{${i}}}`;
      text = text.replace(new RegExp(`\\{\\{${i}\\}\\}`, 'g'), val);
    }
    return text;
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) return;
    if (!customerPhone.trim()) {
      setErrorMsg('Please enter customer phone number.');
      return;
    }
    if (!selectedTemplate) {
      setErrorMsg('Please select an approved template.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const templateParams = Object.keys(variables)
        .sort((a, b) => parseInt(a) - parseInt(b))
        .map((k) => variables[k]);

      await apiClient('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerId: activeCustomer?._id,
          to: customerPhone.trim(),
          customerName: customerName.trim() || undefined,
          templateName: selectedTemplate.name,
          templateLanguage: selectedTemplate.language || 'en',
          templateParams
        })
      });

      setSuccessMsg(`Template "${selectedTemplate.displayName || selectedTemplate.name}" dispatched successfully`);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 1200);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to dispatch template.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const estimatedFee = selectedTemplate?.category === 'MARKETING' ? '₹0.85' : '₹0.15';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.2] select-none transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[620px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] bg-white dark:bg-[#18181c] border border-slate-200/90 dark:border-white/10 shadow-2xl overflow-hidden transition-all">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-white/70 dark:bg-[#18181c]/70 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[9px] bg-[#008069] text-white flex items-center justify-center shadow-sm">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-slate-900 dark:text-white leading-tight">
                Dispatch WhatsApp Template
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Send an approved business message to an active patient or customer
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleDispatch} className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 rounded-xl text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <div className="flex flex-col justify-end">
              <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                Recipient Phone (E.164)
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="+919876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
                  required
                />
              </div>
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                Customer Name (Optional)
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full pl-8.5 pr-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
              Select Approved Meta Template
            </label>
            <select
              value={selectedTemplateName}
              onChange={(e) => setSelectedTemplateName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 rounded-xl focus:border-[#008069] outline-none bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white text-xs cursor-pointer"
            >
              {templates.length === 0 ? (
                <option value="">No approved templates found</option>
              ) : (
                templates.map((tpl) => (
                  <option key={tpl._id} value={tpl.name}>
                    {tpl.displayName || tpl.name} ({tpl.category} • {tpl.language})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Dynamic Variable Inputs */}
          {selectedTemplate && selectedTemplate.bodyVariableCount > 0 && (
            <div className="space-y-3 p-4 bg-slate-50 dark:bg-white/5 rounded-2xl border border-slate-200/80 dark:border-white/10">
              <div className="flex items-center gap-1.5 font-semibold text-xs text-slate-800 dark:text-slate-200">
                <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span>Fill Dynamic Body Parameters ({selectedTemplate.bodyVariableCount} required)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                {Array.from({ length: selectedTemplate.bodyVariableCount }).map((_, idx) => {
                  const paramNum = idx + 1;
                  return (
                    <div key={paramNum} className="flex flex-col justify-end">
                      <label className="font-medium text-[11px] text-slate-600 dark:text-slate-400 block mb-1">
                        Variable {'{{' + paramNum + '}}'}
                      </label>
                      <input
                        type="text"
                        placeholder={`Value for {{${paramNum}}}`}
                        value={variables[`${paramNum}`] || ''}
                        onChange={(e) => handleVariableChange(paramNum, e.target.value)}
                        className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-white dark:bg-[#121216] text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* WhatsApp Message Preview */}
          <div>
            <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1.5">
              Live Dispatch Preview
            </label>
            <WhatsAppThreadPreview
              compact
              showComposerPreview={false}
              businessName={tenant?.name || 'Tharo Business'}
              subtitle={customerPhone.trim() || 'Meta 24-Hour Approved Template'}
              headerFormat={selectedTemplate?.components.find((c) => c.type === 'HEADER')?.format}
              headerText={selectedTemplate?.components.find((c) => c.type === 'HEADER')?.text}
              bodyContent={getPreviewBodyText()}
              footerText={selectedTemplate?.components.find((c) => c.type === 'FOOTER')?.text}
              buttons={selectedTemplate?.components.find((c) => c.type === 'BUTTONS')?.buttons}
              dateLabel="Approved Template"
            />
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-[#141418] border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Wallet className="w-3.5 h-3.5 text-slate-400" />
            <span>Estimated fee: <strong className="text-slate-800 dark:text-slate-200 font-medium">{estimatedFee}</strong></span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleDispatch}
              disabled={isSubmitting || !selectedTemplate}
              className="flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Dispatching...' : 'Send Message'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
