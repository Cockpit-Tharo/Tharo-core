'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { apiClient } from '@/lib/api';
import {
  X,
  Plus,
  AlertTriangle,
  Sparkles,
  Link2,
  Phone,
  Image as ImageIcon,
  RotateCw,
  Upload,
  Tag,
  Layers,
} from 'lucide-react';
import { MetaTemplate } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';

export interface CreateTemplateModalProps {
  tenantSlug: string;
  templateToClone?: MetaTemplate | null;
  templateToEdit?: MetaTemplate | null;
  onClose: () => void;
  onSuccess: (result?: {
    categoryWarning?: string | null;
    categoryAutoAdjusted?: boolean;
    edited?: boolean;
    liveMetaUpdated?: boolean;
  }) => void;
}

type ButtonType = 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'FLOW' | 'CATALOG' | 'MPM';
type HeaderFormatType = 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION';

interface TemplateButtonDraft {
  type: ButtonType;
  text: string;
  url: string;
  phone_number: string;
  flow_id?: string;
  example?: string;
}

interface CarouselCardDraft {
  headerMediaUrl: string;
  bodyText: string;
  buttonText: string;
  buttonUrl: string;
}

const DEFAULT_BUTTONS: [TemplateButtonDraft, TemplateButtonDraft, TemplateButtonDraft] = [
  { type: 'QUICK_REPLY', text: 'YES - Confirm', url: '', phone_number: '' },
  { type: 'QUICK_REPLY', text: 'Reschedule', url: '', phone_number: '' },
  { type: 'QUICK_REPLY', text: 'Cancel Booking', url: '', phone_number: '' },
];

const EMPTY_BUTTON: TemplateButtonDraft = {
  type: 'QUICK_REPLY',
  text: '',
  url: '',
  phone_number: '',
};

const FIELD_CLASS =
  'w-full px-3 py-1.5 min-h-[34px] border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-900 dark:text-white rounded-xl outline-none focus:border-slate-400 dark:focus:border-white/30 focus:ring-2 focus:ring-slate-400/20 dark:focus:ring-white/10 text-xs transition placeholder:text-slate-400 dark:placeholder:text-zinc-500';

const SELECT_TRIGGER_CLASS =
  'w-full px-3 py-1.5 min-h-[34px] border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-900 dark:text-white rounded-xl text-xs cursor-pointer transition hover:border-slate-300 dark:hover:border-white/20';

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
  templateToEdit,
  onClose,
  onSuccess,
}) => {
  const isEditMode = Boolean(templateToEdit);
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical);
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY');
  const [language, setLanguage] = useState('en');
  const [headerType, setHeaderType] = useState<HeaderFormatType>('TEXT');
  const [headerText, setHeaderText] = useState('Appointment Confirmation');
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [bodyText, setBodyText] = useState(
    'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.'
  );
  const [footerText, setFooterText] = useState('Reply YES or pick an option');
  const [buttonDrafts, setButtonDrafts] = useState<[TemplateButtonDraft, TemplateButtonDraft, TemplateButtonDraft]>(
    DEFAULT_BUTTONS
  );
  const [previewMode, setPreviewMode] = useState<'template' | 'open_window'>('template');
  const [ltoEnabled, setLtoEnabled] = useState(false);
  const [ltoText, setLtoText] = useState('Ends Tonight');
  const [ltoHasExpiration, setLtoHasExpiration] = useState(true);
  const [carouselEnabled, setCarouselEnabled] = useState(false);
  const [carouselCards, setCarouselCards] = useState<CarouselCardDraft[]>([
    { headerMediaUrl: 'https://example.com/offer1.jpg', bodyText: 'Signature Glow Package ₹1999', buttonText: 'Book Now', buttonUrl: 'https://tharo.in/offer-1' },
    { headerMediaUrl: 'https://example.com/offer2.jpg', bodyText: 'Keratin Smooth Therapy ₹3499', buttonText: 'Explore', buttonUrl: 'https://tharo.in/offer-2' },
  ]);
  const [addSecurityRecommendation, setAddSecurityRecommendation] = useState(true);
  const [codeExpirationMinutes, setCodeExpirationMinutes] = useState(10);
  const [isUploadingHandle, setIsUploadingHandle] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleUploadHeaderHandle = async (file: File) => {
    setIsUploadingHandle(true);
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const token = await (await import('@/lib/api')).getAuthToken();
      const res = await fetch(`/api/tenants/${encodeURIComponent(tenantSlug)}/templates/upload-handle`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as { handle?: string; error?: string };
      if (!res.ok || !data.handle) {
        throw new Error(data.error || 'Failed to upload template media handle');
      }
      setHeaderMediaUrl(data.handle);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload template media handle');
    } finally {
      setIsUploadingHandle(false);
    }
  };

  // Pre-fill or reset fields cleanly when editing, cloning, or creating new
  useEffect(() => {
    const sourceTemplate = templateToEdit || templateToClone;
    const timer = window.setTimeout(() => {
      if (sourceTemplate) {
        if (templateToEdit) {
          setName(sourceTemplate.name);
          setDisplayName(sourceTemplate.displayName || sourceTemplate.name);
        } else {
          setName(`${sourceTemplate.name}_copy`);
          setDisplayName(`${sourceTemplate.displayName || sourceTemplate.name} (Copy)`);
        }
        setCategory(sourceTemplate.category);
        setLanguage(sourceTemplate.language || 'en');

        const header = sourceTemplate.components?.find((c) => c.type === 'HEADER') as
          | {
              format?: HeaderFormatType;
              text?: string;
              example?: { header_handle?: string[] };
            }
          | undefined;
        if (header) {
          const resolvedFormat = (header.format || sourceTemplate.headerType || 'TEXT') as HeaderFormatType;
          setHeaderType(resolvedFormat);
          setHeaderText(header.text || '');
          const sampleHandle = header.example?.header_handle?.[0] || '';
          setHeaderMediaUrl(/^https?:\/\//i.test(sampleHandle) ? sampleHandle : '');
        } else {
          setHeaderType('NONE');
          setHeaderText('');
          setHeaderMediaUrl('');
        }

        const body = sourceTemplate.components?.find((c) => c.type === 'BODY');
        setBodyText(body?.text || '');

        const footer = sourceTemplate.components?.find((c) => c.type === 'FOOTER');
        setFooterText(footer?.text || '');

        const buttons = sourceTemplate.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];
        const toDraft = (idx: number): TemplateButtonDraft => {
          const b = buttons[idx];
          if (!b) return { ...EMPTY_BUTTON };
          return {
            type: (b.type || 'QUICK_REPLY') as ButtonType,
            text: b.text || '',
            url: b.url || '',
            phone_number: b.phone_number || '',
          };
        };
        setButtonDrafts([toDraft(0), toDraft(1), toDraft(2)]);
      } else {
        setName('');
        setDisplayName('');
        setCategory('UTILITY');
        setLanguage('en');
        setHeaderType('TEXT');
        setHeaderText('Appointment Confirmation');
        setHeaderMediaUrl('');
        setBodyText(
          'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.'
        );
        setFooterText('Reply YES or pick an option');
        setButtonDrafts([
          { ...DEFAULT_BUTTONS[0] },
          { ...DEFAULT_BUTTONS[1] },
          { ...DEFAULT_BUTTONS[2] },
        ]);
      }
      setErrorMsg('');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [templateToClone, templateToEdit]);

  // Keyboard Escape listener (allows open SalonSelect dropdown to close first)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const updateButtonDraft = (index: 0 | 1 | 2, patch: Partial<TemplateButtonDraft>) => {
    setButtonDrafts((prev) => {
      const next: [TemplateButtonDraft, TemplateButtonDraft, TemplateButtonDraft] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
      ];
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  // Compute maxIndex + 1 so sparse or repeated placeholders never collide
  const handleAddVariable = () => {
    const matches = Array.from(bodyText.matchAll(/\{\{(\d+)\}\}/g));
    const maxIndex = matches.reduce((max, m) => Math.max(max, parseInt(m[1], 10) || 0), 0);
    const nextIndex = maxIndex + 1;
    setBodyText((prev) => `${prev}${prev.length === 0 || /\s$/.test(prev) ? '' : ' '}{{${nextIndex}}}`);
  };

  const activeButtons = useMemo(
    () =>
      buttonDrafts
        .filter((b) => b.text.trim().length > 0 || ['CATALOG', 'MPM'].includes(b.type))
        .map((b) => {
          const item: {
            type: ButtonType;
            text: string;
            url?: string;
            phone_number?: string;
            flow_id?: string;
            example?: string[];
          } = {
            type: b.type,
            text: b.text.trim() || (b.type === 'CATALOG' ? 'View Catalog' : b.type === 'MPM' ? 'View Items' : ''),
          };
          if (b.type === 'URL' && b.url.trim()) {
            item.url = b.url.trim();
            if (/\{\{1\}\}/.test(item.url) && b.example?.trim()) {
              item.example = [b.example.trim()];
            }
          }
          if (b.type === 'PHONE_NUMBER' && b.phone_number.trim()) {
            item.phone_number = b.phone_number.trim();
          }
          if (b.type === 'COPY_CODE') {
            item.example = [b.example?.trim() || 'SAVE20'];
          }
          if (b.type === 'FLOW' && b.flow_id?.trim()) {
            item.flow_id = b.flow_id.trim();
          }
          return item;
        }),
    [buttonDrafts]
  );

  // Meta Compliance Syntax Linter
  const linterWarnings = useMemo(() => {
    const warnings: string[] = [];
    if (/\{\{\d+\}\}\s*\{\{\d+\}\}/.test(bodyText)) {
      warnings.push(
        'Consecutive variables (e.g. {{1}}{{2}}) violate Meta policy; insert words or punctuation between them.'
      );
    }
    const matches = bodyText.match(/\{\{\d+\}\}/g);
    if (matches && matches.length > 0 && !matches.includes('{{1}}')) {
      warnings.push('Variable numbering must start with {{1}} per Meta guidelines.');
    }
    if (bodyText.length > 1024) {
      warnings.push(`Body text exceeds Meta's 1024 character limit (${bodyText.length}/1024).`);
    }
    if (headerType === 'TEXT' && headerText.length > 60) {
      warnings.push(`Header text exceeds 60 characters (${headerText.length}/60).`);
    }
    if (footerText.length > 60) {
      warnings.push(`Footer text exceeds 60 characters (${footerText.length}/60).`);
    }
    buttonDrafts.forEach((btn, idx) => {
      if (!btn.text.trim()) return;
      if (btn.type === 'URL' && !/^https?:\/\/\S+/i.test(btn.url.trim())) {
        warnings.push(`Button ${idx + 1} (Website Link) requires a valid http(s) URL.`);
      }
      if (btn.type === 'PHONE_NUMBER' && btn.phone_number.replace(/\D/g, '').length < 7) {
        warnings.push(`Button ${idx + 1} (Phone Call) requires a valid phone number with country code.`);
      }
    });
    return warnings;
  }, [bodyText, headerType, headerText, footerText, buttonDrafts]);

  const intentPreview = useMemo(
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

  const openWindowPlainMenu = useMemo(() => {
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

  const isMediaHeader = headerType === 'IMAGE' || headerType === 'VIDEO' || headerType === 'DOCUMENT';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !bodyText.trim()) {
      setErrorMsg('Template identifier and message body are required.');
      return;
    }
    if (linterWarnings.length > 0) {
      setErrorMsg(linterWarnings[0]);
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      const trimmedMediaUrl = headerMediaUrl.trim();
      if (isEditMode && templateToEdit) {
        const components: Array<Record<string, unknown>> = [];
        if (headerType === 'TEXT' && headerText.trim()) {
          components.push({
            type: 'HEADER',
            format: 'TEXT',
            text: headerText.trim(),
          });
        } else if (isMediaHeader) {
          components.push({
            type: 'HEADER',
            format: headerType,
            ...(trimmedMediaUrl ? { example: { header_handle: [trimmedMediaUrl] } } : {}),
          });
        }
        components.push({
          type: 'BODY',
          text: bodyText.trim(),
        });
        if (footerText.trim()) {
          components.push({
            type: 'FOOTER',
            text: footerText.trim(),
          });
        }
        if (activeButtons.length > 0) {
          components.push({
            type: 'BUTTONS',
            buttons: activeButtons,
          });
        }

        const res = await apiClient<{
          categoryWarning?: string | null;
          categoryAutoAdjusted?: boolean;
          liveMetaUpdated?: boolean;
        }>(`/api/tenants/${tenantSlug}/templates/${templateToEdit._id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            components,
            category,
            displayName: displayName.trim() || templateToEdit.name,
          }),
        });
        onSuccess({
          categoryWarning: res?.categoryWarning,
          categoryAutoAdjusted: res?.categoryAutoAdjusted,
          edited: true,
          liveMetaUpdated: res?.liveMetaUpdated,
        });
        return;
      }

      const payload: Record<string, unknown> = {
        name: name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        displayName: displayName.trim() || name.trim(),
        category,
        language,
        headerType,
        headerText: headerType === 'TEXT' ? headerText.trim() : undefined,
        bodyText: bodyText.trim(),
        footerText: footerText.trim() || undefined,
        buttons: activeButtons,
        submitToMeta: true,
        ...(ltoEnabled && ltoText.trim()
          ? { limitedTimeOffer: { text: ltoText.trim().slice(0, 16), has_expiration: ltoHasExpiration } }
          : {}),
        ...(carouselEnabled && carouselCards.length >= 2
          ? {
              cards: carouselCards.map((c) => ({
                components: [
                  { type: 'HEADER', format: 'IMAGE', example: { header_handle: [c.headerMediaUrl.trim()] } },
                  { type: 'BODY', text: c.bodyText.trim() },
                  { type: 'BUTTONS', buttons: [{ type: 'URL', text: c.buttonText.trim() || 'View', url: c.buttonUrl.trim() }] },
                ],
              })),
            }
          : {}),
        ...(category === 'AUTHENTICATION'
          ? { addSecurityRecommendation, codeExpirationMinutes }
          : {}),
      };
      if (isMediaHeader && trimmedMediaUrl) {
        payload.headerHandle = trimmedMediaUrl;
        payload.headerExample = { header_handle: [trimmedMediaUrl] };
      }

      const res = await apiClient<{
        categoryWarning?: string | null;
        categoryAutoAdjusted?: boolean;
      }>(`/api/tenants/${tenantSlug}/templates`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSuccess({
        categoryWarning: res?.categoryWarning,
        categoryAutoAdjusted: res?.categoryAutoAdjusted,
      });
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isEditMode
          ? 'Failed to update template.'
          : 'Failed to submit template to Meta.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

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
          aria-labelledby="create-template-modal-title"
          initial={{ opacity: 0, scale: 0.985, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.985, y: 6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[940px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] salon-liquid-glass overflow-hidden"
        >
          {/* Sheet Header */}
          <div className="px-6 py-4 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[10px] bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3
                  id="create-template-modal-title"
                  className="font-semibold text-base text-slate-900 dark:text-white leading-tight"
                >
                  {isEditMode
                    ? 'Edit WhatsApp Template'
                    : templateToClone
                    ? 'Clone WhatsApp Template'
                    : 'Create WhatsApp Template'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  {isEditMode
                    ? 'Update template components, category, and display title directly on Meta WhatsApp Cloud'
                    : 'Author and submit a Meta WhatsApp Cloud message template with dual open-window preview'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              data-tahoe-tooltip="Close"
              className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sheet Body: Split Form & Live Preview */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-[1fr_360px] gap-5 p-6 overflow-y-auto overscroll-contain min-h-0">
            <form id="create-template-form" onSubmit={handleSubmit} className="space-y-4 text-xs">
              {errorMsg && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-xl text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {linterWarnings.length > 0 && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 rounded-xl text-xs space-y-1">
                  <span className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>Meta Policy Advisory</span>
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

              {/* Identifier + Display Title */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tpl-identifier"
                    className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1"
                  >
                    Identifier (snake_case)
                  </label>
                  <input
                    id="tpl-identifier"
                    type="text"
                    required
                    disabled={isEditMode}
                    value={name}
                    onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                    placeholder="appointment_followup_v2"
                    className={`${FIELD_CLASS} ${isEditMode ? 'opacity-65 cursor-not-allowed' : ''}`}
                  />
                </div>
                <div>
                  <label
                    htmlFor="tpl-display-title"
                    className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1"
                  >
                    Display Title
                  </label>
                  <input
                    id="tpl-display-title"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Appointment Confirmation"
                    className={FIELD_CLASS}
                  />
                </div>
              </div>

              {/* Category + Language (SalonSelect) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tpl-category"
                    className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1"
                  >
                    Category
                  </label>
                  <SalonSelect
                    id="tpl-category"
                    aria-label="Template category"
                    hoverHighlightTone="default"
                    value={category}
                    onValueChange={(val) =>
                      setCategory(val as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION')
                    }
                    className={SELECT_TRIGGER_CLASS}
                  >
                    <option value="UTILITY">Utility (Transactional & Alerts)</option>
                    <option value="MARKETING">Marketing (Offers & Recall)</option>
                    <option value="AUTHENTICATION">Authentication (OTP Codes)</option>
                  </SalonSelect>
                </div>
                <div>
                  <label
                    htmlFor="tpl-language"
                    className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1"
                  >
                    Language
                  </label>
                  <SalonSelect
                    id="tpl-language"
                    aria-label="Template language"
                    hoverHighlightTone="default"
                    disabled={isEditMode}
                    value={language}
                    onValueChange={setLanguage}
                    className={`${SELECT_TRIGGER_CLASS} ${isEditMode ? 'opacity-65 cursor-not-allowed' : ''}`}
                  >
                    <option value="en">English (en)</option>
                    <option value="en_US">English US (en_US)</option>
                    <option value="hi">Hindi (hi)</option>
                    <option value="gu">Gujarati (gu)</option>
                    <option value="mr">Marathi (mr)</option>
                    <option value="es">Spanish (es)</option>
                  </SalonSelect>
                </div>
              </div>

              {/* Header Media Type + Text / Sample Media URL */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tpl-header-type"
                    className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1"
                  >
                    Header Media Type
                  </label>
                  <SalonSelect
                    id="tpl-header-type"
                    aria-label="Header media type"
                    hoverHighlightTone="default"
                    value={headerType}
                    onValueChange={(val) => setHeaderType(val as HeaderFormatType)}
                    className={SELECT_TRIGGER_CLASS}
                  >
                    <option value="NONE">None</option>
                    <option value="TEXT">Text Header</option>
                    <option value="IMAGE">Image</option>
                    <option value="DOCUMENT">Document (PDF)</option>
                    <option value="VIDEO">Video</option>
                    <option value="LOCATION">Location</option>
                  </SalonSelect>
                </div>

                {headerType === 'TEXT' && (
                  <div>
                    <label
                      htmlFor="tpl-header-text"
                      className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 tabular-nums"
                    >
                      Header Text ({headerText.length}/60)
                    </label>
                    <input
                      id="tpl-header-text"
                      type="text"
                      maxLength={60}
                      value={headerText}
                      onChange={(e) => setHeaderText(e.target.value)}
                      placeholder="Appointment Confirmation"
                      className={FIELD_CLASS}
                    />
                  </div>
                )}

                {isMediaHeader && (
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label
                        htmlFor="tpl-header-media-url"
                        className="font-semibold text-slate-800 dark:text-zinc-200"
                      >
                        Media Handle / Sample URL
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-300 cursor-pointer hover:underline">
                        <Upload className="w-3 h-3" />
                        <span>{isUploadingHandle ? 'Uploading...' : 'Upload to Meta'}</span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*,video/*,.pdf"
                          disabled={isUploadingHandle}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadHeaderHandle(f);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="relative">
                      <ImageIcon className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                      <input
                        id="tpl-header-media-url"
                        type="text"
                        value={headerMediaUrl}
                        onChange={(e) => setHeaderMediaUrl(e.target.value)}
                        placeholder={
                          headerType === 'DOCUMENT'
                            ? '4::handle... or https://example.com/sample.pdf'
                            : headerType === 'VIDEO'
                            ? '4::handle... or https://example.com/clip.mp4'
                            : '4::handle... or https://example.com/banner.jpg'
                        }
                        className={`${FIELD_CLASS} pl-8.5`}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Message Body */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="tpl-body"
                    className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums"
                  >
                    Message Body ({bodyText.length}/1024)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddVariable}
                    className="flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Insert Variable</span>
                  </button>
                </div>
                <textarea
                  id="tpl-body"
                  rows={3}
                  required
                  value={bodyText}
                  onChange={(e) => setBodyText(e.target.value)}
                  placeholder="Enter template message text with {{1}}, {{2}} placeholders"
                  className={`${FIELD_CLASS} py-2 font-sans leading-relaxed`}
                />
              </div>

              {/* Limited-Time Offer, Carousel & Authentication Options */}
              {category === 'AUTHENTICATION' && (
                <div className="p-2.5 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] space-y-2">
                  <span className="font-semibold text-slate-800 dark:text-zinc-200 block">
                    Authentication OTP Settings
                  </span>
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={addSecurityRecommendation}
                        onChange={(e) => setAddSecurityRecommendation(e.target.checked)}
                      />
                      <span>Include security disclaimer</span>
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={codeExpirationMinutes}
                      onChange={(e) => setCodeExpirationMinutes(Number(e.target.value) || 10)}
                      className="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.05] text-xs tabular-nums"
                      aria-label="OTP expiry minutes"
                    />
                  </div>
                </div>
              )}

              <div className="p-2.5 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] space-y-2">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer">
                    <input type="checkbox" checked={ltoEnabled} onChange={(e) => setLtoEnabled(e.target.checked)} />
                    <Tag className="w-3.5 h-3.5 text-amber-500" />
                    <span>Limited-Time Offer</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer">
                    <input type="checkbox" checked={carouselEnabled} onChange={(e) => setCarouselEnabled(e.target.checked)} />
                    <Layers className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                    <span>Multi-Card Carousel ({carouselCards.length})</span>
                  </label>
                </div>
                {ltoEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2 items-center pt-1">
                    <input
                      type="text"
                      maxLength={16}
                      value={ltoText}
                      onChange={(e) => setLtoText(e.target.value)}
                      placeholder="Offer banner (max 16 chars)"
                      className={FIELD_CLASS}
                    />
                    <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer">
                      <input type="checkbox" checked={ltoHasExpiration} onChange={(e) => setLtoHasExpiration(e.target.checked)} />
                      <span>Countdown</span>
                    </label>
                  </div>
                )}
                {carouselEnabled && (
                  <div className="space-y-2 pt-1">
                    {carouselCards.map((card, cIdx) => (
                      <div key={cIdx} className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-2 rounded-lg bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10">
                        <input
                          type="url"
                          value={card.headerMediaUrl}
                          onChange={(e) =>
                            setCarouselCards((prev) => prev.map((it, idx) => (idx === cIdx ? { ...it, headerMediaUrl: e.target.value } : it)))
                          }
                          placeholder={`Card ${cIdx + 1} Image URL`}
                          className={FIELD_CLASS}
                        />
                        <input
                          type="text"
                          value={card.bodyText}
                          onChange={(e) =>
                            setCarouselCards((prev) => prev.map((it, idx) => (idx === cIdx ? { ...it, bodyText: e.target.value } : it)))
                          }
                          placeholder={`Card ${cIdx + 1} Copy`}
                          className={FIELD_CLASS}
                        />
                        <input
                          type="text"
                          value={card.buttonText}
                          onChange={(e) =>
                            setCarouselCards((prev) => prev.map((it, idx) => (idx === cIdx ? { ...it, buttonText: e.target.value } : it)))
                          }
                          placeholder="CTA Label"
                          className={FIELD_CLASS}
                        />
                        <input
                          type="url"
                          value={card.buttonUrl}
                          onChange={(e) =>
                            setCarouselCards((prev) => prev.map((it, idx) => (idx === cIdx ? { ...it, buttonUrl: e.target.value } : it)))
                          }
                          placeholder="CTA URL"
                          className={FIELD_CLASS}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Footer Text */}
              <div>
                <label
                  htmlFor="tpl-footer"
                  className="font-semibold text-slate-800 dark:text-zinc-200 block mb-1 tabular-nums"
                >
                  Footer Text (Optional, {footerText.length}/60)
                </label>
                <input
                  id="tpl-footer"
                  type="text"
                  maxLength={60}
                  value={footerText}
                  onChange={(e) => setFooterText(e.target.value)}
                  placeholder="Reply STOP to opt out"
                  className={FIELD_CLASS}
                />
              </div>

              {/* Action Buttons (Up to 3) */}
              <div className="space-y-2.5">
                <span className="font-semibold text-slate-800 dark:text-zinc-200 block">
                  Interactive Action Buttons (Optional)
                </span>

                {([0, 1, 2] as const).map((idx) => {
                  const btn = buttonDrafts[idx];
                  return (
                    <div
                      key={idx}
                      className="space-y-1.5 p-2.5 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07]"
                    >
                      <div className="grid grid-cols-[136px_1fr] gap-2 items-center">
                        <SalonSelect
                          aria-label={`Button ${idx + 1} type`}
                          hoverHighlightTone="default"
                          value={btn.type}
                          onValueChange={(val) =>
                            updateButtonDraft(idx, { type: val as ButtonType })
                          }
                          className={SELECT_TRIGGER_CLASS}
                        >
                          <option value="QUICK_REPLY">Quick Reply</option>
                          <option value="URL">Website Link</option>
                          <option value="PHONE_NUMBER">Phone Call</option>
                          <option value="COPY_CODE">Copy Code</option>
                          <option value="FLOW">WhatsApp Flow</option>
                          <option value="CATALOG">Meta Catalog</option>
                          <option value="MPM">Multi-Product (MPM)</option>
                        </SalonSelect>
                        <input
                          type="text"
                          maxLength={25}
                          value={btn.text}
                          onChange={(e) => updateButtonDraft(idx, { text: e.target.value })}
                          placeholder={
                            idx === 0
                              ? 'Button 1 Label (max 25 chars)'
                              : `Button ${idx + 1} Label (Optional)`
                          }
                          className={FIELD_CLASS}
                        />
                      </div>

                      {btn.type === 'URL' && (
                        <div className="space-y-1.5">
                          <div className="relative">
                            <Link2 className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                            <input
                              type="url"
                              value={btn.url}
                              onChange={(e) => updateButtonDraft(idx, { url: e.target.value })}
                              placeholder="https://example.com/booking/{{1}}"
                              aria-label={`Button ${idx + 1} destination URL`}
                              className={`${FIELD_CLASS} pl-8.5`}
                            />
                          </div>
                          {/\{\{1\}\}/.test(btn.url) && (
                            <input
                              type="text"
                              value={btn.example || ''}
                              onChange={(e) => updateButtonDraft(idx, { example: e.target.value })}
                              placeholder="Sample suffix for {{1}} (e.g. inv_104)"
                              className={FIELD_CLASS}
                            />
                          )}
                        </div>
                      )}

                      {btn.type === 'FLOW' && (
                        <input
                          type="text"
                          value={btn.flow_id || ''}
                          onChange={(e) => updateButtonDraft(idx, { flow_id: e.target.value })}
                          placeholder="Meta Flow ID (e.g. 129485719283)"
                          className={FIELD_CLASS}
                        />
                      )}

                      {btn.type === 'COPY_CODE' && (
                        <input
                          type="text"
                          value={btn.example || ''}
                          onChange={(e) => updateButtonDraft(idx, { example: e.target.value })}
                          placeholder="Sample coupon code (e.g. GLOW20)"
                          className={FIELD_CLASS}
                        />
                      )}

                      {btn.type === 'PHONE_NUMBER' && (
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                          <input
                            type="tel"
                            value={btn.phone_number}
                            onChange={(e) =>
                              updateButtonDraft(idx, { phone_number: e.target.value })
                            }
                            placeholder="+919876543210"
                            aria-label={`Button ${idx + 1} phone number`}
                            className={`${FIELD_CLASS} pl-8.5 tabular-nums`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </form>

            {/* Right: Dual Live Preview */}
            <div className="flex flex-col min-h-[380px] overflow-hidden space-y-2.5">
              <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
                <SalonSegmentedControl<'template' | 'open_window'>
                  layoutId="create-template-preview-mode"
                  ariaLabel="Template preview mode"
                  compact={false}
                  equalWidth={false}
                  className="w-fit"
                  buttonClassName="px-2.5 text-[11px]"
                  value={previewMode}
                  onChange={setPreviewMode}
                  options={[
                    { value: 'template', label: 'Closed Window' },
                    { value: 'open_window', label: 'Open Window' },
                  ]}
                />
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                  Detected: <strong className="text-slate-700 dark:text-zinc-200">{intentPreview.recommendedCategory}</strong>
                </span>
              </div>

              <WhatsAppThreadPreview
                businessName={verticalProfile.defaultOrgFallback}
                subtitle={
                  previewMode === 'open_window'
                    ? '24h Open Window Plain Text'
                    : 'Closed-Window Meta Template'
                }
                headerFormat={previewMode === 'open_window' ? 'NONE' : headerType}
                headerText={previewMode === 'open_window' ? undefined : headerText}
                mediaHeaderUrl={
                  previewMode === 'open_window' ? undefined : headerMediaUrl.trim() || undefined
                }
                bodyContent={
                  previewMode === 'open_window' ? (
                    <span className="whitespace-pre-wrap">{openWindowPlainMenu}</span>
                  ) : !bodyText ? (
                    'Enter template message text to preview'
                  ) : (
                    bodyText.split(/(\{\{\d+\}\})/g).map((part, idx) =>
                      /^\{\{\d+\}\}$/.test(part) ? (
                        <span
                          key={idx}
                          className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-teal-500/15 text-teal-800 dark:text-teal-300 font-semibold tabular-nums text-[11px]"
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

          {/* Sheet Footer */}
          <div className="px-6 py-3.5 bg-slate-50/75 dark:bg-white/[0.03] border-t border-slate-200/75 dark:border-white/10 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="h-8 px-4 rounded-xl text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-template-form"
              disabled={isSubmitting || linterWarnings.length > 0}
              className="h-8 px-4 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {isSubmitting && <RotateCw className="w-3.5 h-3.5 animate-spin shrink-0" />}
              <span>
                {isSubmitting
                  ? isEditMode
                    ? 'Saving Changes'
                    : 'Submitting to Meta'
                  : isEditMode
                  ? 'Save Changes'
                  : 'Save & Submit Template'}
              </span>
            </button>
          </div>
        </motion.div>
      </div>
    </MotionConfig>
  );
};
