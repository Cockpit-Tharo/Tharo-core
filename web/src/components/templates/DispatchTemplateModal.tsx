'use client';

import React, { useState, useEffect } from 'react';
import { MetaTemplate, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { X, Send, User, AlertCircle, CheckCircle2, Phone, Sparkles } from 'lucide-react';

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
  onSuccess,
}) => {
  const [selectedTemplateName, setSelectedTemplateName] = useState<string>(
    defaultTemplate ? defaultTemplate.name : templates[0]?.name || ''
  );
  const [customerPhone, setCustomerPhone] = useState<string>(activeCustomer?.phone || '');
  const [customerName, setCustomerName] = useState<string>(activeCustomer?.name || '');
  const [variables, setVariables] = useState<Record<string, string>>({
    '1': activeCustomer?.name || 'Customer',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const selectedTemplate = templates.find((t) => t.name === selectedTemplateName);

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
      [`${index}`]: val,
    }));
  };

  const getPreviewBodyText = () => {
    if (!selectedTemplate) return 'Select a template to preview.';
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
          templateParams,
        }),
      });

      setSuccessMsg(`Template "${selectedTemplate.name}" dispatched successfully.`);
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#111b21] rounded-xl shadow-2xl max-w-2xl w-full flex flex-col max-h-[90vh] overflow-hidden border border-[#e9edef] dark:border-[#202c33] transition-colors">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#e9edef] dark:border-[#202c33] flex items-center justify-between bg-[#f0f2f5] dark:bg-[#202c33] transition-colors">
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-[#008069] dark:text-[#00a884]" />
            <h2 className="text-[17px] font-semibold text-[#111b21] dark:text-[#e9edef]">Dispatch WhatsApp Template</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#2a3942] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleDispatch} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-sm text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#54656f] dark:text-[#8696a0] mb-1.5 uppercase tracking-wider">
                Recipient Phone (E.164)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8696a0]">
                  <Phone className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="+919876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069] focus:ring-1 focus:ring-[#008069]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#54656f] dark:text-[#8696a0] mb-1.5 uppercase tracking-wider">
                Customer Name (Optional)
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-[#8696a0]">
                  <User className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  placeholder="Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069] focus:ring-1 focus:ring-[#008069]"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#54656f] dark:text-[#8696a0] mb-1.5 uppercase tracking-wider">
              Select Approved Meta Template
            </label>
            <select
              value={selectedTemplateName}
              onChange={(e) => setSelectedTemplateName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-[#d1d7db] dark:border-[#374248] rounded-lg focus:outline-none focus:border-[#008069] focus:ring-1 focus:ring-[#008069] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef]"
            >
              {templates.length === 0 ? (
                <option value="">No approved templates found</option>
              ) : (
                templates.map((tpl) => (
                  <option key={tpl._id} value={tpl.name}>
                    {tpl.displayName || tpl.name} ({tpl.category} / {tpl.language})
                  </option>
                ))
              )}
            </select>
          </div>

          {/* Dynamic Variable Inputs */}
          {selectedTemplate && selectedTemplate.bodyVariableCount > 0 && (
            <div className="space-y-3 p-4 bg-[#f0f2f5] dark:bg-[#202c33]/40 rounded-lg border border-[#e9edef] dark:border-[#2a3942]">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#111b21] dark:text-[#e9edef]">
                <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-[#00a884]" />
                <span>Fill Body Parameters ({selectedTemplate.bodyVariableCount} required)</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {Array.from({ length: selectedTemplate.bodyVariableCount }).map((_, idx) => {
                  const paramNum = idx + 1;
                  return (
                    <div key={paramNum}>
                      <label className="block text-[11px] font-medium text-[#54656f] dark:text-[#8696a0] mb-1">
                        Variable {'{{' + paramNum + '}}'}
                      </label>
                      <input
                        type="text"
                        placeholder={`Value for {{${paramNum}}}`}
                        value={variables[`${paramNum}`] || ''}
                        onChange={(e) => handleVariableChange(paramNum, e.target.value)}
                        className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] rounded bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] focus:outline-none focus:border-[#008069]"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* WhatsApp Bubble Preview */}
          <div>
            <label className="block text-xs font-semibold text-[#54656f] dark:text-[#8696a0] mb-2 uppercase tracking-wider">
              Message Preview
            </label>
            <div className="p-4 bg-[#efeae2] dark:bg-[#0b141a] rounded-xl border border-[#d1d7db] dark:border-[#202c33]">
              <div className="max-w-md ml-auto bg-[#d9fdd3] dark:bg-[#005c4b] text-[#111b21] dark:text-[#e9edef] p-3 rounded-lg shadow-sm text-xs leading-relaxed border border-[#b8f5b0] dark:border-[#005c4b]">
                <p className="whitespace-pre-wrap">{getPreviewBodyText()}</p>
                <div className="text-[10px] text-[#667781] dark:text-[#8696a0] text-right mt-1 font-mono">
                  Now: Meta 24-hour approved
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-3 border-t border-[#e9edef] dark:border-[#202c33] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-between transition-colors">
          <div className="text-xs text-[#54656f] dark:text-[#8696a0]">
            Category: <span className="font-semibold">{selectedTemplate?.category || 'UTILITY'}</span> (deducted from tenant wallet)
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-1.5 text-xs font-medium text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#202c33] rounded-md transition"
            >
              Cancel
            </button>
            <button
              onClick={handleDispatch}
              disabled={isSubmitting || !selectedTemplate}
              className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-md shadow-sm transition disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Dispatching...' : 'Send Template'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
