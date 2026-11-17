'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import {
  X,
  Plus,
  Check,
  AlertTriangle,
  ImageIcon,
  FileDown,
  Play,
  ExternalLink,
  Phone,
  Copy,
  Sparkles
} from 'lucide-react';
import { MetaTemplate } from '@/types';

interface CreateTemplateModalProps {
  tenantSlug: string;
  templateToClone?: MetaTemplate | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const CreateTemplateModal: React.FC<CreateTemplateModalProps> = ({
  tenantSlug,
  templateToClone,
  onClose,
  onSuccess
}) => {
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY');
  const [language, setLanguage] = useState('en');
  const [headerType, setHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION'>('TEXT');
  const [headerText, setHeaderText] = useState('Appointment Confirmation');
  const [bodyText, setBodyText] = useState(
    'Hello {{1}}, your appointment with {{2}} is confirmed on {{3}} at {{4}}.'
  );
  const [footerText, setFooterText] = useState('Tharo Healthcare Desk');
  const [btn1Type, setBtn1Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'>('QUICK_REPLY');
  const [btn1Text, setBtn1Text] = useState('Confirm Booking');
  const [btn2Type, setBtn2Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'>('QUICK_REPLY');
  const [btn2Text, setBtn2Text] = useState('Reschedule Visit');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Pre-fill fields if cloning an existing template
  useEffect(() => {
    if (templateToClone) {
      setName(`${templateToClone.name}_copy`);
      setDisplayName(`${templateToClone.displayName || templateToClone.name} (Copy)`);
      setCategory(templateToClone.category);
      setLanguage(templateToClone.language || 'en');

      const header = templateToClone.components?.find((c) => c.type === 'HEADER');
      if (header) {
        setHeaderType(header.format || 'TEXT');
        setHeaderText(header.text || '');
      } else {
        setHeaderType('NONE');
        setHeaderText('');
      }

      const body = templateToClone.components?.find((c) => c.type === 'BODY');
      if (body?.text) setBodyText(body.text);

      const footer = templateToClone.components?.find((c) => c.type === 'FOOTER');
      if (footer?.text) setFooterText(footer.text);

      const buttons = templateToClone.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];
      if (buttons[0]) {
        setBtn1Type(buttons[0].type as any);
        setBtn1Text(buttons[0].text);
      }
      if (buttons[1]) {
        setBtn2Type(buttons[1].type as any);
        setBtn2Text(buttons[1].text);
      }
    }
  }, [templateToClone]);

  // Keyboard Escape listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleAddVariable = () => {
    const matches = bodyText.match(/\{\{\d+\}\}/g) || [];
    const nextIndex = matches.length + 1;
    setBodyText((prev) => `${prev} {{${nextIndex}}}`);
  };

  // Meta Compliance Syntax Linter
  const linterWarnings = React.useMemo(() => {
    const warnings: string[] = [];
    if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(bodyText)) {
      warnings.push('Consecutive variables (e.g. {{1}}{{2}}) violate Meta policy; insert words or punctuation between them.');
    }
    const matches = bodyText.match(/\{\{\d+\}\}/g);
    if (matches && matches.length > 0) {
      if (!matches.includes('{{1}}')) {
        warnings.push('Variable numbering must start with {{1}} per Meta guidelines.');
      }
    }
    if (bodyText.length > 1024) {
      warnings.push(`Body text exceeds Meta's 1024 character limit (${bodyText.length}/1024).`);
    }
    if (headerText.length > 60) {
      warnings.push(`Header text exceeds 60 characters (${headerText.length}/60).`);
    }
    if (footerText.length > 60) {
      warnings.push(`Footer text exceeds 60 characters (${footerText.length}/60).`);
    }
    return warnings;
  }, [bodyText, headerText, footerText]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !bodyText.trim()) {
      setErrorMsg('Template identifier and message body are required.');
      return;
    }

    const buttons = [];
    if (btn1Text.trim()) {
      buttons.push({ type: btn1Type, text: btn1Text.trim() });
    }
    if (btn2Text.trim()) {
      buttons.push({ type: btn2Type, text: btn2Text.trim() });
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      await apiClient(`/api/tenants/${tenantSlug}/templates`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          displayName: displayName.trim() || name.trim(),
          category,
          language,
          headerType: headerType !== 'NONE' ? headerType : undefined,
          headerText: headerType === 'TEXT' ? headerText.trim() : undefined,
          bodyText: bodyText.trim(),
          footerText: footerText.trim() || undefined,
          buttons
        })
      });
      onSuccess();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit template to Meta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/30 backdrop-blur-xs transition-opacity select-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[920px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] bg-white dark:bg-[#18181c] border border-slate-200/90 dark:border-white/10 shadow-2xl overflow-hidden transition-all">
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 bg-white/70 dark:bg-[#18181c]/70 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-[9px] bg-[#008069] text-white flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-semibold text-base text-slate-900 dark:text-white leading-tight">
                {templateToClone ? 'Clone WhatsApp Template' : 'Create WhatsApp Template'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Author and submit a new message template compliant with Meta WhatsApp Cloud policies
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

        {/* Modal Body: Split Form & Live Mockup */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_360px] gap-6 p-6 overflow-y-auto min-h-0">
          {/* Form Side */}
          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {errorMsg && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Meta Policy Linter Warnings */}
            {linterWarnings.length > 0 && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 rounded-xl text-xs space-y-1">
                <span className="font-semibold block flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Meta Policy Advisory
                </span>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] opacity-90">
                  {linterWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Identifier (snake_case)
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                  placeholder="e.g. appointment_followup_v2"
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none font-mono text-xs transition"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Display Title
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Appointment Confirmation"
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 rounded-xl focus:border-[#008069] outline-none bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white text-xs cursor-pointer"
                >
                  <option value="UTILITY">Utility (Transactional & Alerts)</option>
                  <option value="MARKETING">Marketing (Offers & Recall)</option>
                  <option value="AUTHENTICATION">Authentication (OTP codes)</option>
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 rounded-xl focus:border-[#008069] outline-none bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white text-xs cursor-pointer"
                >
                  <option value="en">English (en)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="gu">Gujarati (gu)</option>
                  <option value="mr">Marathi (mr)</option>
                  <option value="es">Spanish (es)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Header Media Type
                </label>
                <select
                  value={headerType}
                  onChange={(e) => setHeaderType(e.target.value as any)}
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 rounded-xl focus:border-[#008069] outline-none bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white text-xs cursor-pointer"
                >
                  <option value="NONE">None</option>
                  <option value="TEXT">Text Header</option>
                  <option value="IMAGE">Image</option>
                  <option value="DOCUMENT">Document (PDF)</option>
                  <option value="VIDEO">Video</option>
                </select>
              </div>
              {headerType === 'TEXT' && (
                <div>
                  <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                    Header Text ({headerText.length}/60)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    placeholder="e.g. Appointment Confirmation"
                    className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-800 dark:text-slate-200">
                  Message Body ({bodyText.length}/1024)
                </label>
                <button
                  type="button"
                  onClick={handleAddVariable}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Insert Variable</span>
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Enter template message text with {{1}}, {{2}} placeholders..."
                className="w-full px-3 py-2 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none font-sans text-xs transition leading-relaxed"
              />
            </div>

            <div>
              <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                Footer Text (Optional, {footerText.length}/60)
              </label>
              <input
                type="text"
                maxLength={60}
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="e.g. Reply STOP to opt out"
                className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
              />
            </div>

            {/* Action Buttons */}
            <div>
              <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                Interactive Action Buttons (Optional)
              </label>
              <div className="grid grid-cols-[130px_1fr] gap-2 mb-2">
                <select
                  value={btn1Type}
                  onChange={(e) => setBtn1Type(e.target.value as any)}
                  className="px-2.5 py-1.5 border border-slate-200 dark:border-white/10 rounded-xl bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white text-xs cursor-pointer"
                >
                  <option value="QUICK_REPLY">Quick Reply</option>
                  <option value="URL">Website Link</option>
                  <option value="PHONE_NUMBER">Phone Call</option>
                  <option value="COPY_CODE">Copy Code</option>
                </select>
                <input
                  type="text"
                  maxLength={25}
                  value={btn1Text}
                  onChange={(e) => setBtn1Text(e.target.value)}
                  placeholder="Button 1 Label (max 25 chars)"
                  className="px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-[130px_1fr] gap-2">
                <select
                  value={btn2Type}
                  onChange={(e) => setBtn2Type(e.target.value as any)}
                  className="px-2.5 py-1.5 border border-slate-200 dark:border-white/10 rounded-xl bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white text-xs cursor-pointer"
                >
                  <option value="QUICK_REPLY">Quick Reply</option>
                  <option value="URL">Website Link</option>
                  <option value="PHONE_NUMBER">Phone Call</option>
                  <option value="COPY_CODE">Copy Code</option>
                </select>
                <input
                  type="text"
                  maxLength={25}
                  value={btn2Text}
                  onChange={(e) => setBtn2Text(e.target.value)}
                  placeholder="Button 2 Label (Optional)"
                  className="px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl text-xs"
                />
              </div>
            </div>
          </form>

          {/* Right: Live Side-by-Side WhatsApp Mockup */}
          <div className="bg-[#efeae2] dark:bg-[#0b141a] rounded-2xl border border-slate-200/90 dark:border-white/10 p-4 flex flex-col justify-start overflow-hidden">
            <div className="text-xs font-semibold text-[#008069] dark:text-emerald-400 mb-3 text-center">
              Live Phone Preview
            </div>

            <div className="bg-[#d9fdd3] dark:bg-[#005c4b] rounded-2xl rounded-tr-none p-3.5 shadow-sm border border-emerald-600/10 text-xs text-[#111b21] dark:text-[#e9edef] space-y-2">
              {/* Header preview */}
              {headerType === 'TEXT' && headerText && (
                <div className="font-semibold text-xs text-[#008069] dark:text-emerald-300 pb-1 border-b border-black/5 dark:border-white/10">
                  {headerText}
                </div>
              )}
              {headerType === 'IMAGE' && (
                <div className="bg-emerald-800/20 dark:bg-black/20 rounded-xl p-3 text-center flex flex-col items-center justify-center gap-1">
                  <ImageIcon className="w-6 h-6 text-[#008069] dark:text-emerald-300" />
                  <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-200">
                    Image Header
                  </span>
                </div>
              )}
              {headerType === 'DOCUMENT' && (
                <div className="bg-white/70 dark:bg-black/20 rounded-xl p-2.5 flex items-center gap-2">
                  <FileDown className="w-5 h-5 text-[#008069] dark:text-emerald-300 shrink-0" />
                  <span className="text-xs font-medium truncate">PDF Document Attachment</span>
                </div>
              )}
              {headerType === 'VIDEO' && (
                <div className="bg-emerald-800/20 dark:bg-black/20 rounded-xl p-3 text-center flex flex-col items-center justify-center gap-1">
                  <Play className="w-6 h-6 text-[#008069] dark:text-emerald-300" />
                  <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-200">
                    Video Header
                  </span>
                </div>
              )}

              {/* Body */}
              <div className="leading-relaxed whitespace-pre-wrap">{bodyText}</div>

              {/* Footer */}
              {footerText && (
                <div className="text-[10px] text-[#667781] dark:text-[#8696a0] pt-0.5">
                  {footerText}
                </div>
              )}

              {/* Timestamp */}
              <div className="flex items-center justify-end gap-1 text-[10px] text-[#667781] dark:text-[#8696a0] font-mono">
                <span>10:45 AM</span>
              </div>
            </div>

            {/* Buttons preview */}
            {(btn1Text || btn2Text) && (
              <div className="mt-2 space-y-1.5">
                {btn1Text && (
                  <div className="bg-white dark:bg-[#202c33] border border-slate-200/90 dark:border-white/10 text-[#008069] dark:text-emerald-400 text-xs font-semibold py-1.5 px-3 rounded-xl text-center flex items-center justify-center gap-1.5 shadow-sm">
                    {btn1Type === 'URL' && <ExternalLink className="w-3 h-3" />}
                    {btn1Type === 'PHONE_NUMBER' && <Phone className="w-3 h-3" />}
                    {btn1Type === 'COPY_CODE' && <Copy className="w-3 h-3" />}
                    <span>{btn1Text}</span>
                  </div>
                )}
                {btn2Text && (
                  <div className="bg-white dark:bg-[#202c33] border border-slate-200/90 dark:border-white/10 text-[#008069] dark:text-emerald-400 text-xs font-semibold py-1.5 px-3 rounded-xl text-center flex items-center justify-center gap-1.5 shadow-sm">
                    {btn2Type === 'URL' && <ExternalLink className="w-3 h-3" />}
                    {btn2Type === 'PHONE_NUMBER' && <Phone className="w-3 h-3" />}
                    {btn2Type === 'COPY_CODE' && <Copy className="w-3 h-3" />}
                    <span>{btn2Text}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 bg-slate-50/80 dark:bg-[#141418] border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-3 shrink-0">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting || linterWarnings.length > 0}
            className="px-5 py-2 text-xs font-semibold bg-[#008069] hover:bg-[#00725c] text-white rounded-xl shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            {isSubmitting ? 'Submitting to Meta...' : 'Save & Submit Template'}
          </button>
        </div>
      </div>
    </div>
  );
};
