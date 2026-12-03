'use client';

import React, { useState, useEffect } from 'react';
import { MetaTemplate, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import {
  X,
  Send,
  User,
  AlertCircle,
  CheckCircle2,
  CheckCheck,
  Phone,
  Sparkles,
  Wallet,
  Pencil
} from 'lucide-react';

interface DispatchTemplateModalProps {
  tenant: Tenant | null;
  templates: MetaTemplate[];
  defaultTemplate: MetaTemplate | null;
  activeCustomer: Customer | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface DispatchTemplateFormProps extends DispatchTemplateModalProps {
  variant?: 'modal' | 'drawer' | 'popover';
  onSelectOpenChange?: (open: boolean) => void;
}

export const DispatchTemplateForm: React.FC<DispatchTemplateFormProps> = ({
  tenant,
  templates,
  defaultTemplate,
  activeCustomer,
  onClose,
  onSuccess,
  variant = 'drawer',
  onSelectOpenChange,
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
  const [showRecipientFields, setShowRecipientFields] = useState(variant !== 'popover' || !activeCustomer?.phone);

  const selectedTemplate = templates.find((t) => t.name === selectedTemplateName);

  // Keyboard Escape listener when mounted inside modal
  useEffect(() => {
    if (variant !== 'modal') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, variant]);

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
      setErrorMsg('Please enter a valid recipient phone number');
      return;
    }
    if (!selectedTemplate) {
      setErrorMsg('Please select an approved template');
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

      setSuccessMsg(`Template "${selectedTemplate.displayName || selectedTemplate.name}" sent`);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 900);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to dispatch template');
    } finally {
      setIsSubmitting(false);
    }
  };

  const estimatedFee = selectedTemplate?.category === 'MARKETING' ? '₹0.85' : '₹0.15';
  const isDrawer = variant === 'drawer';
  const isPopover = variant === 'popover';
  const isCompactGlass = isDrawer || isPopover;
  const formId = `dispatch-template-form-${variant}`;
  const inputSurfaceClass = isCompactGlass
    ? 'bg-white/80 focus:bg-white dark:bg-white/[0.07] dark:focus:bg-white/[0.11] border border-slate-200/85 dark:border-white/12'
    : 'border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5';
  const previewHeader = selectedTemplate?.components.find((c) => c.type === 'HEADER')?.text;
  const previewFooter = selectedTemplate?.components.find((c) => c.type === 'FOOTER')?.text;
  const previewButtons = selectedTemplate?.components.find((c) => c.type === 'BUTTONS')?.buttons || [];

  return (
    <div className="flex flex-col flex-1 min-h-0 select-none">
      {/* Header Bar */}
      <div
        className={`${
          isPopover
            ? 'px-3.5 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10'
            : isDrawer
            ? 'px-4 pt-3.5 pb-2.5'
            : 'px-6 py-4 border-b border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-[#18181c]/70 backdrop-blur-md'
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isDrawer && (
            <div
              className={`${
                isPopover ? 'w-7 h-7 rounded-lg' : 'w-9 h-9 rounded-[9px]'
              } bg-[#008069] text-white flex items-center justify-center shadow-2xs shrink-0`}
            >
              <Send className={isPopover ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
            </div>
          )}
          <div className="min-w-0">
            <h3
              className={`${
                isPopover ? 'text-[13px]' : isDrawer ? 'text-[13.5px]' : 'text-base'
              } font-semibold text-slate-900 dark:text-white leading-tight truncate`}
            >
              Dispatch Template
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
              {isPopover
                ? `${customerName || 'Client'}${customerPhone ? ` · ${customerPhone}` : ''}`
                : activeCustomer?.name
                ? `To ${activeCustomer.name}`
                : 'Send an approved Meta template'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isPopover && activeCustomer?.phone && (
            <button
              type="button"
              onClick={() => setShowRecipientFields((prev) => !prev)}
              data-tahoe-tooltip={showRecipientFields ? 'Hide recipient details' : 'Edit recipient details'}
              aria-label="Edit recipient details"
              className={`w-6 h-6 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
                showRecipientFields
                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                  : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Pencil className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className={`${
              isPopover ? 'w-6 h-6 rounded-lg' : 'w-7 h-7 rounded-xl'
            } inline-flex items-center justify-center text-slate-400 hover:text-slate-900 dark:hover:text-white ${
              isCompactGlass ? 'hover:bg-black/5 dark:hover:bg-white/10' : 'hover:bg-slate-100 dark:hover:bg-white/10'
            } transition cursor-pointer shrink-0`}
          >
            <X className={isPopover ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
        </div>
      </div>

      {/* Form Body */}
      <form
        id={formId}
        onSubmit={handleDispatch}
        className={`flex-1 min-h-0 overflow-y-auto ${
          isPopover
            ? 'px-3.5 py-2.5 space-y-2.5'
            : isDrawer
            ? 'px-4 pb-3 space-y-3'
            : 'p-6 space-y-4'
        } text-xs`}
      >
        {errorMsg && (
          <div className="px-2.5 py-1.5 bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 rounded-xl text-[11px] font-medium flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="px-2.5 py-1.5 bg-emerald-500/12 border border-emerald-500/25 text-emerald-800 dark:text-emerald-200 rounded-xl text-[11px] font-medium flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {showRecipientFields && (
          <div className={`grid grid-cols-1 sm:grid-cols-2 ${isPopover ? 'gap-2' : 'gap-2.5'} items-end`}>
            <div className="flex flex-col justify-end">
              <label className={`font-medium ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}>
                Recipient Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="+919876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className={`w-full ${isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'} text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none tabular-nums transition ${inputSurfaceClass}`}
                  required
                />
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <label className={`font-medium ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}>
                Contact Name
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={`w-full ${isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'} text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none transition ${inputSurfaceClass}`}
                />
              </div>
            </div>
          </div>
        )}

        <div>
          <label className={`font-medium ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}>
            Approved Meta Template
          </label>
          <SalonSelect
            value={selectedTemplateName}
            onValueChange={(next) => setSelectedTemplateName(next)}
            onOpenChange={onSelectOpenChange}
            menuZIndex={isPopover ? 295 : undefined}
            aria-label="Approved Meta Template"
            className={`w-full ${isPopover ? 'h-8 px-2.5 text-[11.5px]' : 'h-9 px-3 text-xs'} rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
          >
            {templates.length === 0 ? (
              <option value="">No approved templates found</option>
            ) : (
              templates.map((tpl) => (
                <option key={tpl._id} value={tpl.name}>
                  {tpl.displayName || tpl.name} ({tpl.category} · {tpl.language})
                </option>
              ))
            )}
          </SalonSelect>
        </div>

        {/* Dynamic Variable Inputs */}
        {selectedTemplate && selectedTemplate.bodyVariableCount > 0 && (
          <div
            className={`${
              isPopover ? 'space-y-1.5 p-2.5' : 'space-y-2.5 p-3'
            } rounded-xl border border-slate-200/80 dark:border-white/10 ${
              isCompactGlass ? 'bg-white/60 dark:bg-white/[0.04]' : 'bg-slate-50 dark:bg-white/5'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-[11px] text-slate-800 dark:text-zinc-200">
              <Sparkles className="w-3 h-3 text-[#008069] dark:text-emerald-400" />
              <span>Variables ({selectedTemplate.bodyVariableCount})</span>
            </div>
            <div className={`grid ${isPopover ? 'grid-cols-2 gap-2' : 'grid-cols-1 sm:grid-cols-2 gap-2.5'} items-end`}>
              {Array.from({ length: selectedTemplate.bodyVariableCount }).map((_, idx) => {
                const paramNum = idx + 1;
                return (
                  <div key={paramNum} className="flex flex-col justify-end">
                    <label className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block mb-0.5 tabular-nums">
                      {'{{' + paramNum + '}}'}
                    </label>
                    <input
                      type="text"
                      placeholder={`Value {{${paramNum}}}`}
                      value={variables[`${paramNum}`] || ''}
                      onChange={(e) => handleVariableChange(paramNum, e.target.value)}
                      className={`w-full ${
                        isPopover ? 'h-7 px-2 text-[11.5px] rounded-lg' : 'h-8 px-2.5 text-xs rounded-xl'
                      } text-slate-900 dark:text-white focus:border-[#008069] outline-none transition ${inputSurfaceClass}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* WhatsApp Message Preview */}
        <div>
          <label className={`font-medium ${isPopover ? 'text-[10.5px] mb-1' : 'text-[11.5px] mb-1.5'} text-slate-700 dark:text-zinc-300 block`}>
            Preview
          </label>
          {isPopover ? (
            <div className="rounded-xl p-2.5 bg-[#efeae2]/85 dark:bg-[#0b141a]/80 border border-slate-200/80 dark:border-white/10 space-y-1.5">
              <div className="rounded-xl rounded-tr-[3px] px-2.5 py-2 bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-zinc-100 shadow-2xs space-y-1">
                {previewHeader && (
                  <div className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                    {previewHeader}
                  </div>
                )}
                <p className="text-[11.5px] leading-snug whitespace-pre-wrap break-words">
                  {getPreviewBodyText()}
                </p>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  {previewFooter ? (
                    <span className="text-[10px] text-slate-600/85 dark:text-zinc-300/75 truncate">
                      {previewFooter}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="inline-flex items-center gap-0.5 text-[9.5px] text-slate-600/85 dark:text-zinc-300/75 tabular-nums shrink-0">
                    <span>Now</span>
                    <CheckCheck className="w-3 h-3 text-[#53bdeb]" />
                  </span>
                </div>
              </div>
              {previewButtons.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {previewButtons.slice(0, 3).map((btn, idx) => (
                    <div
                      key={`${btn.text}-${idx}`}
                      className="flex-1 min-w-[90px] h-6 px-2 rounded-lg bg-white/85 dark:bg-white/[0.08] border border-black/[0.06] dark:border-white/10 text-[10.5px] font-medium text-[#008069] dark:text-emerald-300 flex items-center justify-center truncate"
                    >
                      {btn.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <WhatsAppThreadPreview
              compact
              showComposerPreview={false}
              businessName={tenant?.name || 'Tharo Business'}
              subtitle={customerPhone.trim() || 'Meta 24-Hour Approved Template'}
              headerFormat={selectedTemplate?.components.find((c) => c.type === 'HEADER')?.format}
              headerText={previewHeader}
              bodyContent={getPreviewBodyText()}
              footerText={previewFooter}
              buttons={previewButtons}
              dateLabel="Approved Template"
            />
          )}
        </div>
      </form>

      {/* Footer */}
      <div
        className={`${
          isPopover
            ? 'px-3.5 py-2.5 border-t border-slate-200/70 dark:border-white/10 bg-transparent'
            : isDrawer
            ? 'px-4 py-3 bg-transparent'
            : 'px-6 py-3.5 bg-slate-50/80 dark:bg-[#141418] border-t border-slate-200/80 dark:border-white/10'
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div className={`${isPopover ? 'text-[11px]' : 'text-[11.5px]'} text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 tabular-nums`}>
          <Wallet className="w-3.5 h-3.5 text-slate-400" />
          <span>Fee: <strong className="text-slate-800 dark:text-zinc-200 font-semibold">{estimatedFee}</strong></span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className={`${
              isPopover ? 'h-7 px-2.5 text-[11.5px] rounded-lg' : 'h-8 px-3 text-xs rounded-xl'
            } border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.1] transition cursor-pointer`}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isSubmitting || !selectedTemplate}
            className={`${
              isPopover ? 'h-7 px-3 text-[11.5px] rounded-lg' : 'h-8 px-3.5 text-xs rounded-xl'
            } flex items-center gap-1.5 font-semibold text-white bg-[#008069] hover:bg-[#006a56] shadow-2xs transition disabled:opacity-50 cursor-pointer`}
          >
            <Send className={isPopover ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            <span>{isSubmitting ? 'Sending' : 'Send Template'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const DispatchTemplateModal: React.FC<DispatchTemplateModalProps> = (props) => {
  const { onClose } = props;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.2] select-none transition-opacity"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[620px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] bg-white dark:bg-[#18181c] border border-slate-200/90 dark:border-white/10 shadow-2xl overflow-hidden transition-all">
        <DispatchTemplateForm {...props} variant="modal" />
      </div>
    </div>
  );
};
