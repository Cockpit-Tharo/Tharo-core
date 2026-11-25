'use client';

import React, { useState, useEffect } from 'react';
import { apiClient } from '@/lib/api';
import {
  X,
  Plus,
  AlertTriangle,
  Sparkles
} from 'lucide-react';
import { MetaTemplate } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';

interface CreateTemplateModalProps {
  tenantSlug: string;
  templateToClone?: MetaTemplate | null;
  onClose: () => void;
  onSuccess: (result?: { categoryWarning?: string | null; categoryAutoAdjusted?: boolean }) => void;
}

function classifyTemplateClientPreview(input: {
  headerText?: string;
  bodyText: string;
  footerText?: string;
  buttons: Array<{ type: string; text: string }>;
  requestedCategory: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
}) {
  const combined = [input.headerText, input.bodyText, input.footerText, ...input.buttons.map((b) => b.text)]
    .filter(Boolean)
    .join('\n');

  const isAuth =
    input.buttons.some((b) => b.type === 'COPY_CODE') ||
    /\b(?:otp|one[- ]time\s*passcode|verification\s*code|passcode)\b/i.test(combined);
  if (isAuth) {
    return {
      recommendedCategory: 'AUTHENTICATION' as const,
      willReclassify: false,
      triggers: [] as string[],
      warning: null as string | null,
    };
  }

  const marketingRules: Array<[RegExp, string]> = [
    [/\b(?:\d+%\s*off|discount|coupon|promo|voucher)\b/i, 'discount/coupon phrasing'],
    [/\b(?:special\s+offer|exclusive\s+offer|limited\s+time|deal|courtesy\s+savings)\b/i, 'commercial offer copy'],
    [/\b(?:shop\s+now|buy\s+now|claim\s+(?:now|your|offer|package)|book\s+now)\b/i, 'promotional CTA'],
    [/\b(?:google\s*review|leave\s+a\s+review|quick\s+review|rate\s+us|rate\s+your|review\s+here|g\.page\/r\/)\b/i, 'review/rating CTA'],
    [/\b(?:feedback|survey|share\s+your\s+experience|how\s+was\s+your)\b/i, 'feedback/survey prompt'],
  ];

  const triggers = marketingRules.filter(([rx]) => rx.test(combined)).map(([, label]) => label);
  const recommendedCategory: 'UTILITY' | 'MARKETING' = triggers.length > 0 ? 'MARKETING' : 'UTILITY';
  const willReclassify = input.requestedCategory === 'UTILITY' && recommendedCategory === 'MARKETING';
  const warning = willReclassify
    ? `Meta Category Reclassification Alert: Detected ${triggers.join(', ')}. Meta will likely reclassify a UTILITY request to MARKETING.`
    : null;

  return { recommendedCategory, willReclassify, triggers, warning };
}

export const CreateTemplateModal: React.FC<CreateTemplateModalProps> = ({
  tenantSlug,
  templateToClone,
  onClose,
  onSuccess
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical);
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY');
  const [language, setLanguage] = useState('en');
  const [headerType, setHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION'>('TEXT');
  const [headerText, setHeaderText] = useState('Appointment Confirmation');
  const [bodyText, setBodyText] = useState(
    'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.'
  );
  const [footerText, setFooterText] = useState('Reply YES or pick an option');
  const [btn1Type, setBtn1Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'>('QUICK_REPLY');
  const [btn1Text, setBtn1Text] = useState('YES - Confirm');
  const [btn2Type, setBtn2Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'>('QUICK_REPLY');
  const [btn2Text, setBtn2Text] = useState('Reschedule');
  const [btn3Type, setBtn3Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE'>('QUICK_REPLY');
  const [btn3Text, setBtn3Text] = useState('Cancel Booking');
  const [previewMode, setPreviewMode] = useState<'template' | 'open_window'>('template');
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
      if (buttons[2]) {
        setBtn3Type(buttons[2].type);
        setBtn3Text(buttons[2].text);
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

  const activeButtons = React.useMemo(
    () => [
      ...(btn1Text.trim() ? [{ type: btn1Type, text: btn1Text.trim() }] : []),
      ...(btn2Text.trim() ? [{ type: btn2Type, text: btn2Text.trim() }] : []),
      ...(btn3Text.trim() ? [{ type: btn3Type, text: btn3Text.trim() }] : []),
    ],
    [btn1Type, btn1Text, btn2Type, btn2Text, btn3Type, btn3Text]
  );

  const intentPreview = React.useMemo(
    () =>
      classifyTemplateClientPreview({
        headerText: headerType === 'TEXT' ? headerText : undefined,
        bodyText,
        footerText,
        buttons: activeButtons,
        requestedCategory: category,
      }),
    [headerType, headerText, bodyText, footerText, activeButtons, category]
  );

  const openWindowPlainMenu = React.useMemo(() => {
    const sections = [
      headerType === 'TEXT' && headerText.trim() ? `*${headerText.trim()}*` : '',
      bodyText.trim(),
      footerText.trim(),
    ].filter(Boolean);
    let idx = 1;
    const menuLines = activeButtons
      .filter((b) => b.type === 'QUICK_REPLY')
      .map((b) => `Press ${idx++} for ${b.text}`);
    if (menuLines.length > 0) sections.push(menuLines.join('\n'));
    return sections.join('\n\n');
  }, [headerType, headerText, bodyText, footerText, activeButtons]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !bodyText.trim()) {
      setErrorMsg('Template identifier and message body are required.');
      return;
    }

    const buttons = activeButtons;

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const res = await apiClient(`/api/tenants/${tenantSlug}/templates`, {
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
          buttons,
          submitToMeta: true
        })
      });
      onSuccess({
        categoryWarning: res?.categoryWarning,
        categoryAutoAdjusted: res?.categoryAutoAdjusted,
      });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit template to Meta.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.2] transition-opacity select-none"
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

            {/* Meta Policy Linter & Utility vs Marketing Classifier */}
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

            {intentPreview.warning && (
              <div className="p-3 bg-amber-500/10 border border-amber-500/25 text-amber-900 dark:text-amber-200 rounded-xl text-xs flex items-center justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="text-[11px] leading-relaxed">{intentPreview.warning}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCategory('MARKETING')}
                  className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold shrink-0 cursor-pointer hover:bg-amber-700 transition"
                >
                  Switch to Marketing
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col justify-end">
                <label className="font-semibold text-slate-800 dark:text-slate-200 block mb-1">
                  Identifier (snake_case)
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                  placeholder="e.g. appointment_followup_v2"
                  className="w-full px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:border-[#008069] outline-none text-xs transition"
                />
              </div>
              <div className="flex flex-col justify-end">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col justify-end">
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
              <div className="flex flex-col justify-end">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="flex flex-col justify-end">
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
                <div className="flex flex-col justify-end">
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

              <div className="grid grid-cols-[130px_1fr] gap-2 mb-2">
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

              <div className="grid grid-cols-[130px_1fr] gap-2">
                <select
                  value={btn3Type}
                  onChange={(e) => setBtn3Type(e.target.value as 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE')}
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
                  value={btn3Text}
                  onChange={(e) => setBtn3Text(e.target.value)}
                  placeholder="Button 3 Label (Optional)"
                  className="px-3 py-1.5 border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl text-xs"
                />
              </div>
            </div>
          </form>

          {/* Right: Dual Preview (Closed-Window Meta Template vs Open-Window Plain-Text Menu) */}
          <div className="flex flex-col min-h-[380px] overflow-hidden space-y-2">
            <div className="flex items-center justify-between gap-2 px-1 shrink-0">
              <div className="inline-flex rounded-xl p-0.5 bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode('template')}
                  className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                    previewMode === 'template'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Closed Window (Template)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('open_window')}
                  className={`px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${
                    previewMode === 'open_window'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  Open Window (Free Text)
                </button>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Detected: {intentPreview.recommendedCategory}
              </span>
            </div>

            <WhatsAppThreadPreview
              businessName={verticalProfile.defaultOrgFallback}
              subtitle={previewMode === 'open_window' ? '24h Open Window Plain Text' : 'Closed-Window Meta Template'}
              headerFormat={previewMode === 'open_window' ? 'NONE' : headerType}
              headerText={previewMode === 'open_window' ? undefined : headerText}
              bodyContent={
                previewMode === 'open_window' ? (
                  <span className="whitespace-pre-wrap">{openWindowPlainMenu}</span>
                ) : !bodyText ? (
                  'Enter template message text to preview...'
                ) : (
                  bodyText.split(/(\{\{\d+\}\})/g).map((part, idx) =>
                    /^\{\{\d+\}\}$/.test(part) ? (
                      <span
                        key={idx}
                        className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-emerald-500/20 text-[#008069] dark:text-emerald-300 font-semibold tabular-nums text-[11px]"
                      >
                        {part}
                      </span>
                    ) : (
                      part
                    )
                  )
                )
              }
              footerText={previewMode === 'open_window' ? undefined : footerText || undefined}
              buttons={previewMode === 'open_window' ? [] : activeButtons}
              showComposerPreview={true}
              className="flex-1 h-full min-h-[340px]"
            />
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
