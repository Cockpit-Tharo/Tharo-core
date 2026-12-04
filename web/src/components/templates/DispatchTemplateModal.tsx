'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { MetaTemplate, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { type WorkspaceId } from '@/hooks/useAdaptiveWorkspaceLayout';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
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
  Pencil,
  Image as ImageIcon,
  RotateCw,
} from 'lucide-react';

export interface DispatchTemplateModalProps {
  isOpen?: boolean;
  tenant?: Tenant | null;
  tenantSlug?: string;
  templates: MetaTemplate[];
  defaultTemplate?: MetaTemplate | null;
  initialTemplateName?: string | null;
  activeCustomer: Customer | null;
  onClose: () => void;
  onSuccess?: () => void;
  onDispatched?: () => void;
  presentation?: 'sheet' | 'inspector';
  workspaceId?: WorkspaceId;
}

const FIELD_CLASS =
  'w-full px-3 py-1.5 min-h-[34px] border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-900 dark:text-white rounded-xl outline-none focus:border-slate-400 dark:focus:border-white/30 focus:ring-2 focus:ring-slate-400/20 dark:focus:ring-white/10 text-xs transition placeholder:text-slate-400 dark:placeholder:text-zinc-500';

const SELECT_TRIGGER_CLASS =
  'w-full px-3 py-1.5 min-h-[34px] border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-900 dark:text-white rounded-xl text-xs cursor-pointer transition hover:border-slate-300 dark:hover:border-white/20';

function normalizePhoneDigits(raw?: string | null): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function getTemplateVariableCount(tpl?: MetaTemplate | null): number {
  if (!tpl) return 0;
  const bodyComp = (tpl.components || []).find((c) => c.type === 'BODY');
  const rawBody = bodyComp?.text || '';
  const indices = Array.from(rawBody.matchAll(/\{\{(\d+)\}\}/g)).map((m) => parseInt(m[1], 10) || 0);
  const maxFromText = indices.length > 0 ? Math.max(...indices) : 0;
  return Math.max(tpl.bodyVariableCount || 0, maxFromText);
}

export interface DispatchTemplateFormProps extends DispatchTemplateModalProps {
  variant?: 'modal' | 'drawer' | 'popover';
  onSelectOpenChange?: (open: boolean) => void;
}

export const DispatchTemplateForm: React.FC<DispatchTemplateFormProps> = ({
  isOpen = true,
  tenant = null,
  templates,
  defaultTemplate = null,
  initialTemplateName = null,
  activeCustomer,
  onClose,
  onSuccess,
  onDispatched,
  variant = 'drawer',
  onSelectOpenChange,
}) => {
  const preferredInitialName =
    defaultTemplate?.name || initialTemplateName || templates[0]?.name || '';

  const [selectedTemplateName, setSelectedTemplateName] = useState<string>(preferredInitialName);
  const [customerPhone, setCustomerPhone] = useState<string>(activeCustomer?.phone || '');
  const [customerName, setCustomerName] = useState<string>(activeCustomer?.name || '');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [variables, setVariables] = useState<Record<string, string>>({
    '1': activeCustomer?.name || '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showRecipientFields, setShowRecipientFields] = useState(
    variant !== 'popover' || !activeCustomer?.phone
  );

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Re-sync customer info and notices when opening or switching active customer
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      setCustomerPhone(activeCustomer?.phone || '');
      setCustomerName(activeCustomer?.name || '');
      setShowRecipientFields(variant !== 'popover' || !activeCustomer?.phone);
      setErrorMsg(null);
      setSuccessMsg(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen, variant, activeCustomer?._id, activeCustomer?.phone, activeCustomer?.name]);

  // Sync selected template cleanly when templates load asynchronously or default changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (templates.length === 0) {
        if (selectedTemplateName) setSelectedTemplateName('');
        return;
      }

      const preferred = defaultTemplate?.name || initialTemplateName || '';
      const preferredExists = Boolean(preferred && templates.some((t) => t.name === preferred));
      const currentExists = Boolean(
        selectedTemplateName && templates.some((t) => t.name === selectedTemplateName)
      );

      if (!currentExists) {
        setSelectedTemplateName(preferredExists ? preferred : templates[0].name);
      } else if (preferredExists && isOpen && defaultTemplate?.name) {
        // Follow explicit defaultTemplate selection when opened from a specific card/row
        setSelectedTemplateName(defaultTemplate.name);
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templates, defaultTemplate?.name, initialTemplateName, isOpen]);

  const selectedTemplate = useMemo(
    () => templates.find((t) => t.name === selectedTemplateName) || null,
    [templates, selectedTemplateName]
  );

  const variableCount = useMemo(
    () => getTemplateVariableCount(selectedTemplate),
    [selectedTemplate]
  );

  const headerComponent = useMemo(
    () =>
      (selectedTemplate?.components || []).find((c) => c.type === 'HEADER') as
        | {
            type: 'HEADER';
            format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
            text?: string;
            example?: { header_handle?: string[] };
          }
        | undefined,
    [selectedTemplate]
  );

  const headerFormat = headerComponent?.format || selectedTemplate?.headerType;
  const needsMediaHeader =
    headerFormat === 'IMAGE' || headerFormat === 'VIDEO' || headerFormat === 'DOCUMENT';

  // Reset media URL cleanly when selected template changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const exampleHandle = headerComponent?.example?.header_handle?.[0] || '';
      setMediaUrl(/^https?:\/\//i.test(exampleHandle) ? exampleHandle : '');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedTemplateName, headerComponent]);

  // Keyboard Escape listener when mounted inside modal
  useEffect(() => {
    if (variant !== 'modal' || !isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [variant, isOpen, onClose]);

  // Initialize variable placeholders when selected template or customer name changes
  useEffect(() => {
    if (!selectedTemplate) return;
    const timer = window.setTimeout(() => {
      setVariables((prev) => {
        const next: Record<string, string> = {};
        for (let i = 1; i <= variableCount; i++) {
          const key = String(i);
          if (i === 1 && customerName.trim()) {
            next[key] = prev[key] && prev[key] !== 'Customer' ? prev[key] : customerName.trim();
          } else {
            next[key] = prev[key] || '';
          }
        }
        return next;
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedTemplate, variableCount, customerName]);

  const handleVariableChange = (index: number, val: string) => {
    setVariables((prev) => ({
      ...prev,
      [String(index)]: val,
    }));
  };

  const getPreviewBodyText = () => {
    if (!selectedTemplate) return 'Select an approved template to preview';
    const bodyComponent = (selectedTemplate.components || []).find((c) => c.type === 'BODY');
    if (!bodyComponent?.text) return '';

    let text = bodyComponent.text;
    for (let i = 1; i <= variableCount; i++) {
      const val = variables[String(i)] || `{{${i}}}`;
      text = text.replace(new RegExp(`\\{\\{${i}\\}\\}`, 'g'), val);
    }
    return text;
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) {
      setErrorMsg('Workspace context is unavailable. Please reload and try again.');
      return;
    }
    if (!customerPhone.trim()) {
      setErrorMsg('Please enter a valid recipient phone number.');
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
      const templateParams = Array.from({ length: variableCount }, (_, idx) =>
        variables[String(idx + 1)] ?? ''
      );

      // Only bind activeCustomer._id if the phone number still matches activeCustomer.phone
      const editedDigits = normalizePhoneDigits(customerPhone);
      const activeDigits = normalizePhoneDigits(activeCustomer?.phone);
      const matchesActiveCustomer = Boolean(
        activeCustomer?._id && activeDigits && editedDigits === activeDigits
      );

      const trimmedMediaUrl = mediaUrl.trim();
      const payload: Record<string, unknown> = {
        tenantId: tenant.id,
        customerId: matchesActiveCustomer ? activeCustomer?._id : undefined,
        to: customerPhone.trim(),
        customerName: customerName.trim() || undefined,
        templateName: selectedTemplate.name,
        templateLanguage: selectedTemplate.language || 'en',
        templateParams,
      };
      if (needsMediaHeader && trimmedMediaUrl) {
        payload.mediaUrl = trimmedMediaUrl;
        payload.mediaType = String(headerFormat).toLowerCase();
      }

      await apiClient('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setSuccessMsg(
        `Template "${selectedTemplate.displayName || selectedTemplate.name}" dispatched successfully`
      );
      closeTimerRef.current = setTimeout(() => {
        onSuccess?.();
        onDispatched?.();
        onClose();
      }, 950);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to dispatch template.');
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
    : 'border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05]';
  const previewHeader = headerComponent?.text;
  const previewFooter = selectedTemplate?.components?.find((c) => c.type === 'FOOTER')?.text;
  const previewButtons = selectedTemplate?.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden select-none">
      {/* Header Bar */}
      <div
        className={`${
          isPopover
            ? 'px-3.5 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10'
            : isDrawer
            ? 'px-4 pt-3.5 pb-2.5 border-b border-slate-200/75 dark:border-white/10'
            : 'px-5 py-3.5 border-b border-slate-200/75 dark:border-white/10'
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isDrawer && (
            <div
              className={`${
                isPopover ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-[9px]'
              } bg-[#008069] text-white flex items-center justify-center shadow-2xs shrink-0`}
            >
              <Send className={isPopover ? 'w-3.5 h-3.5' : 'w-3.5 h-3.5'} />
            </div>
          )}
          <div className="min-w-0">
            <h3
              id={!isPopover ? 'dispatch-template-title' : undefined}
              className={`${
                isPopover ? 'text-[13px]' : isDrawer ? 'text-[13.5px]' : 'text-sm sm:text-[15px]'
              } font-semibold text-slate-900 dark:text-white leading-tight truncate`}
            >
              {isPopover ? 'Dispatch Template' : 'Dispatch WhatsApp Template'}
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
            data-tahoe-tooltip={!isPopover ? 'Close' : undefined}
            className={`${
              isPopover ? 'w-6 h-6 rounded-lg' : 'w-8 h-8 rounded-xl'
            } inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0`}
          >
            <X className={isPopover ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
        </div>
      </div>

      {/* Form Body */}
      <form
        id={formId}
        onSubmit={handleDispatch}
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${
          isPopover
            ? 'px-3.5 py-2.5 space-y-2.5'
            : isDrawer
            ? 'px-4 py-3 space-y-3'
            : 'p-5 space-y-4'
        } text-xs`}
      >
        {errorMsg && (
          <div className="px-3 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-xl text-[11.5px] font-medium flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 rounded-xl text-[11.5px] font-medium flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {showRecipientFields && (
          <div
            className={`grid grid-cols-1 ${
              isDrawer ? 'gap-2.5' : 'sm:grid-cols-2'
            } ${isPopover ? 'gap-2' : 'gap-3'} items-end`}
          >
            <div className="flex flex-col justify-end">
              <label
                htmlFor={`${formId}-phone`}
                className={`font-semibold ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}
              >
                Recipient Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id={`${formId}-phone`}
                  type="tel"
                  placeholder="+919876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className={`w-full ${isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'} text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none tabular-nums transition ${inputSurfaceClass}`}
                  required
                />
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <label
                htmlFor={`${formId}-name`}
                className={`font-semibold ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}
              >
                Contact Name (Optional)
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id={`${formId}-name`}
                  type="text"
                  placeholder="Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={`w-full ${isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'} text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                />
              </div>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor={`${formId}-template`}
            className={`font-semibold ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}
          >
            Approved Meta Template
          </label>
          <SalonSelect
            id={`${formId}-template`}
            hoverHighlightTone="default"
            value={selectedTemplateName}
            onValueChange={(next) => setSelectedTemplateName(next)}
            onOpenChange={onSelectOpenChange}
            menuZIndex={isPopover ? 295 : undefined}
            disabled={templates.length === 0}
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

        {/* Optional Header Media URL when selected template uses IMAGE / VIDEO / DOCUMENT header */}
        {needsMediaHeader && (
          <div>
            <label
              htmlFor={`${formId}-media-url`}
              className={`font-semibold ${isPopover ? 'text-[10.5px]' : 'text-[11.5px]'} text-slate-700 dark:text-zinc-300 block mb-1`}
            >
              Header Media URL ({headerFormat}, Optional)
            </label>
            <div className="relative">
              <ImageIcon className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                id={`${formId}-media-url`}
                type="url"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder={
                  headerFormat === 'DOCUMENT'
                    ? 'https://example.com/receipt.pdf'
                    : headerFormat === 'VIDEO'
                    ? 'https://example.com/clip.mp4'
                    : 'https://example.com/header-image.jpg'
                }
                className={`w-full ${isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'} text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
              />
            </div>
          </div>
        )}

        {/* Dynamic Variable Inputs */}
        {selectedTemplate && variableCount > 0 && (
          <div
            className={`${
              isPopover ? 'space-y-1.5 p-2.5 rounded-xl' : 'space-y-2.5 p-3 rounded-2xl'
            } border border-slate-200/80 dark:border-white/10 ${
              isCompactGlass ? 'bg-white/60 dark:bg-white/[0.04]' : 'salon-tahoe-inset-well'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-[11px] text-slate-800 dark:text-zinc-200 tabular-nums">
              <Sparkles className="w-3 h-3 text-[#008069] dark:text-emerald-400 shrink-0" />
              <span>Variables ({variableCount})</span>
            </div>
            <div className={`grid ${isPopover ? 'grid-cols-2 gap-2' : isDrawer ? 'grid-cols-1 gap-2.5' : 'grid-cols-1 sm:grid-cols-2 gap-2.5'} items-end`}>
              {Array.from({ length: variableCount }).map((_, idx) => {
                const paramNum = idx + 1;
                return (
                  <div key={paramNum} className="flex flex-col justify-end">
                    <label
                      htmlFor={`${formId}-var-${paramNum}`}
                      className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block mb-0.5 tabular-nums"
                    >
                      {'{{' + paramNum + '}}'}
                    </label>
                    <input
                      id={`${formId}-var-${paramNum}`}
                      type="text"
                      placeholder={`Value {{${paramNum}}}`}
                      value={variables[String(paramNum)] || ''}
                      onChange={(e) => handleVariableChange(paramNum, e.target.value)}
                      className={`w-full ${
                        isPopover ? 'h-7 px-2 text-[11.5px] rounded-lg' : 'h-8 px-2.5 text-xs rounded-xl'
                      } text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* WhatsApp Message Preview */}
        <div>
          <span className={`font-semibold ${isPopover ? 'text-[10.5px] mb-1' : 'text-[11.5px] mb-1.5'} text-slate-700 dark:text-zinc-300 block`}>
            {isPopover ? 'Preview' : 'Live Dispatch Preview'}
          </span>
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
              headerFormat={headerFormat}
              headerText={previewHeader}
              mediaHeaderUrl={mediaUrl.trim() || undefined}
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
            ? 'px-4 py-3 border-t border-slate-200/75 dark:border-white/10 bg-transparent'
            : 'px-5 py-3 bg-slate-50/75 dark:bg-white/[0.03] border-t border-slate-200/75 dark:border-white/10'
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div className={`${isPopover ? 'text-[11px]' : 'text-[11.5px]'} text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 tabular-nums`}>
          <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>Fee: <strong className="text-slate-800 dark:text-zinc-100 font-semibold">{estimatedFee}</strong></span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className={`${
              isPopover ? 'h-7 px-2.5 text-[11.5px] rounded-lg' : 'h-8 px-3 text-xs rounded-xl'
            } border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.1] transition cursor-pointer disabled:opacity-50`}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isSubmitting || !selectedTemplate}
            className={`${
              isPopover ? 'h-7 px-3 text-[11.5px] rounded-lg' : 'h-8 px-3.5 text-xs rounded-xl'
            } flex items-center gap-1.5 font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 shadow-2xs transition disabled:opacity-50 cursor-pointer`}
          >
            {isSubmitting ? (
              <RotateCw className={`${isPopover ? 'w-3 h-3' : 'w-3.5 h-3.5'} animate-spin shrink-0`} />
            ) : (
              <Send className={`${isPopover ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0`} />
            )}
            <span>{isSubmitting ? 'Dispatching' : 'Send Template'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const DispatchTemplateModal: React.FC<DispatchTemplateModalProps> = (props) => {
  const {
    isOpen = true,
    onClose,
    activeCustomer,
    defaultTemplate,
    initialTemplateName,
    presentation = 'sheet',
    workspaceId = 'templates-workspace',
  } = props;

  if (presentation === 'inspector') {
    const activeKey = defaultTemplate?.name || initialTemplateName || 'none';
    return (
      <SalonSplitInspector
        isOpen={isOpen}
        panelKey={`dispatch-${activeKey}-${activeCustomer?._id || 'custom'}`}
        onClose={onClose}
        ariaLabel="Dispatch WhatsApp Template"
        surface="glass"
        size="wide"
        heightClassName="h-full max-h-full"
        workspaceId={workspaceId}
      >
        <DispatchTemplateForm {...props} variant="drawer" />
      </SalonSplitInspector>
    );
  }

  if (!isOpen) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.24] select-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dispatch-template-title"
          initial={{ opacity: 0, scale: 0.985, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.985, y: 6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[620px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] salon-liquid-glass overflow-hidden"
        >
          <DispatchTemplateForm {...props} variant="modal" />
        </motion.div>
      </div>
    </MotionConfig>
  );
};
