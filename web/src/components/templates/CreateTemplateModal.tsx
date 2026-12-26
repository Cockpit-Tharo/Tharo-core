'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig, motion } from 'framer-motion';
import { useMobileSheetLock } from '@/hooks/useMobileSheetLock';
import { apiClient } from '@/lib/api';
import {
  X,
  Plus,
  Trash2,
  AlertTriangle,
  Sparkles,
  Link2,
  Phone,
  Image as ImageIcon,
  RotateCw,
  Upload,
  Tag,
  Layers,
  ArrowLeft,
  MapPin,
  ShieldCheck,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { MetaTemplate, TemplateVariableSlot } from '@/types';
import { useBranch } from '@/context/BranchContext';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  inferSalonTemplateSlots,
  SALON_TRIGGER_SMART_FIELDS,
  type SalonSmartFieldChip,
} from '@/components/salon/shared/salonTemplateAutoFill';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import { getVerticalWhatsAppProfile } from '../chats/verticalWhatsAppPresets';

export interface CreateTemplateModalProps {
  tenantSlug: string;
  templateToClone?: MetaTemplate | null;
  templateToEdit?: MetaTemplate | null;
  triggerContext?: { eventType: string; label: string } | null;
  onClose: () => void;
  onSuccess: (result?: {
    categoryWarning?: string | null;
    categoryAutoAdjusted?: boolean;
    edited?: boolean;
    liveMetaUpdated?: boolean;
    template?: MetaTemplate;
  }) => void;
  presentation?: 'modal' | 'studio';
}

type ButtonType = 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER' | 'COPY_CODE' | 'FLOW' | 'CATALOG' | 'MPM';
type HeaderFormatType = 'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'LOCATION';

interface TemplateButtonDraft {
  type: ButtonType;
  text: string;
  url: string;
  phone_number: string;
  flow_id?: string;
  flow_action?: string;
  navigate_screen?: string;
  example?: string;
}

interface CarouselCardDraft {
  headerMediaUrl: string;
  bodyText: string;
  buttonText: string;
  buttonUrl: string;
}

interface CategoryAnalysisState {
  recommendedCategory: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  willReclassify: boolean;
  triggers: string[];
  reasons: string[];
  warning: string | null;
  source: 'local' | 'server';
}

const DEFAULT_BUTTONS: TemplateButtonDraft[] = [
  { type: 'QUICK_REPLY', text: 'YES - Confirm', url: '', phone_number: '' },
  { type: 'QUICK_REPLY', text: 'Reschedule', url: '', phone_number: '' },
  { type: 'QUICK_REPLY', text: 'Cancel Booking', url: '', phone_number: '' },
];

const EMPTY_BUTTON: TemplateButtonDraft = {
  type: 'QUICK_REPLY',
  text: '',
  url: '',
  phone_number: '',
  flow_id: '',
  example: '',
};

const DEFAULT_CAROUSEL_CARDS: CarouselCardDraft[] = [
  {
    headerMediaUrl: 'https://example.com/offer1.jpg',
    bodyText: 'Signature Glow Package ₹1999',
    buttonText: 'Book Now',
    buttonUrl: 'https://app.tharo.tech/offer-1',
  },
  {
    headerMediaUrl: 'https://example.com/offer2.jpg',
    bodyText: 'Keratin Smooth Therapy ₹3499',
    buttonText: 'Explore',
    buttonUrl: 'https://app.tharo.tech/offer-2',
  },
];

const FIELD_CLASS =
  'w-full px-3 py-1.5 min-h-[34px] border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-900 dark:text-white rounded-xl outline-none focus:border-slate-400 dark:focus:border-white/30 focus:ring-2 focus:ring-slate-400/20 dark:focus:ring-white/10 text-xs transition placeholder:text-slate-400 dark:placeholder:text-zinc-500';

const SELECT_TRIGGER_CLASS =
  'w-full px-3 py-1.5 min-h-[34px] border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] text-slate-900 dark:text-white rounded-xl text-xs cursor-pointer transition hover:border-slate-300 dark:hover:border-white/20';

function isPreviewableHttpUrl(raw?: string | null): boolean {
  const val = (raw || '').trim();
  return /^(https?:\/\/|data:|blob:)/i.test(val);
}

function isValidMediaRef(raw?: string | null): boolean {
  const val = (raw || '').trim();
  return /^4::\S+/i.test(val) || /^https?:\/\/\S+/i.test(val);
}

function classifyTemplateClientPreview(input: {
  headerText?: string;
  bodyText: string;
  footerText?: string;
  buttons: Array<{ type: string; text: string; url?: string }>;
  requestedCategory: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
}): CategoryAnalysisState {
  const buttonsText = input.buttons
    .map((b) => [b.text, b.url].filter(Boolean).join(' '))
    .join(' ');
  const combined = [input.headerText, input.bodyText, input.footerText, buttonsText]
    .filter(Boolean)
    .join('\n')
    .trim();

  const isAuth =
    input.buttons.some((b) => b.type === 'COPY_CODE') ||
    /\b(?:otp|one[- ]time\s*passcode|verification\s*code|security\s*code|passcode|login\s*code)\b/i.test(
      combined
    ) ||
    /\bnever\s*share\s*(?:this|your)?\s*code\b/i.test(combined);
  if (isAuth) {
    return {
      recommendedCategory: 'AUTHENTICATION',
      willReclassify: false,
      triggers: ['OTP / verification code'],
      reasons: ['Contains OTP / verification passcode semantics'],
      warning: null,
      source: 'local',
    };
  }

  const marketingRules: Array<[RegExp, string]> = [
    [/\b(?:\d+%\s*off|discount|coupon|promo(?:\s*code)?|voucher)\b/i, 'promotional discount/coupon'],
    [
      /\b(?:special\s+offer|exclusive\s+offer|festive\s+offer|limited\s+time|flash\s+sale|deal|courtesy\s+savings)\b/i,
      'commercial offer copy',
    ],
    [
      /\b(?:shop\s+now|buy\s+now|claim\s+(?:now|your|offer|package)|book\s+now)\b/i,
      'promotional CTA',
    ],
    [
      /\b(?:free\s+(?:gift|trial|sample|consultation|upgrade)|bonus|referral\s+reward)\b/i,
      'freebie/incentive phrasing',
    ],
    [
      /\b(?:we\s+miss\s+you|haven't\s+seen\s+you|come\s+back|renewal\s+offer|privilege)\b/i,
      're-engagement/upsell phrasing',
    ],
    [
      /\b(?:google\s*review|leave\s+a\s+review|quick\s+review|share\s+your\s+review|rate\s+us|rate\s+your)\b/i,
      'review solicitation',
    ],
    [
      /\b(?:feedback\s*(?:survey|link)?|how\s+was\s+your\s+(?:experience|visit)|share\s+your\s+experience)\b/i,
      'feedback/survey CTA',
    ],
    [/g\.page\/r\/|review\s+here/i, 'review URL link'],
  ];

  const utilityRules: RegExp[] = [
    /\b(?:booking|appointment|reservation|follow-?up)\b/i,
    /\b(?:confirmed|fixed\s+on|scheduled|starts\s+in|reminder|reschedule|cancel|completed)\b/i,
    /\b(?:reply\s+yes|yes\s+to\s+confirm|receipt|invoice|payment\s+(?:received|confirmed))\b/i,
  ];

  const triggers = marketingRules.filter(([rx]) => rx.test(combined)).map(([, label]) => label);
  const utilityMatches = utilityRules.filter((rx) => rx.test(combined)).length;

  let recommendedCategory: 'UTILITY' | 'MARKETING' = 'UTILITY';
  const reasons: string[] = [];
  if (triggers.length > 0) {
    recommendedCategory = 'MARKETING';
    reasons.push(`Contains Meta Marketing triggers (${triggers.join(', ')}).`);
  } else if (utilityMatches >= 1) {
    recommendedCategory = 'UTILITY';
    reasons.push('Transactional / appointment lifecycle copy.');
  } else {
    recommendedCategory = 'MARKETING';
    reasons.push('General engagement copy without explicit transactional booking or receipt context defaults to MARKETING.');
  }

  const willReclassify =
    input.requestedCategory === 'UTILITY' && recommendedCategory === 'MARKETING';
  const warning = willReclassify
    ? `Meta Category Reclassification Alert: Submitted as UTILITY, but detected ${
        triggers.length > 0 ? triggers.join(' + ') : 'non-transactional phrasing'
      }. Meta will likely reclassify or reject this template as MARKETING.`
    : null;

  return { recommendedCategory, willReclassify, triggers, reasons, warning, source: 'local' };
}

export const CreateTemplateModal: React.FC<CreateTemplateModalProps> = ({
  tenantSlug,
  templateToClone,
  templateToEdit,
  triggerContext = null,
  onClose,
  onSuccess,
  presentation = 'modal',
}) => {
  const isEditMode = Boolean(templateToEdit);
  const isStudio = presentation === 'studio';
  useMobileSheetLock(!isStudio);
  const { activeVertical } = useBranch();
  const isSalonVertical = activeVertical === 'salon';
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical);
  const [slotRoleOverrides, setSlotRoleOverrides] = useState<Record<number, SalonSmartFieldChip>>({});
  const bodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY');
  const [language, setLanguage] = useState('en');
  const [headerType, setHeaderType] = useState<HeaderFormatType>('TEXT');
  const [headerText, setHeaderText] = useState('Appointment Confirmation');
  const [headerExampleText, setHeaderExampleText] = useState('');
  const [headerMediaUrl, setHeaderMediaUrl] = useState('');
  const [bodyText, setBodyText] = useState(
    'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.'
  );
  const [footerText, setFooterText] = useState('Reply YES or pick an option');
  const [buttonDrafts, setButtonDrafts] = useState<TemplateButtonDraft[]>(() =>
    DEFAULT_BUTTONS.map((b) => ({ ...b }))
  );
  const [previewMode, setPreviewMode] = useState<'template' | 'open_window'>('template');
  const [ltoEnabled, setLtoEnabled] = useState(false);
  const [ltoText, setLtoText] = useState('Ends Tonight');
  const [ltoHasExpiration, setLtoHasExpiration] = useState(true);
  const [carouselEnabled, setCarouselEnabled] = useState(false);
  const [carouselCards, setCarouselCards] = useState<CarouselCardDraft[]>(DEFAULT_CAROUSEL_CARDS);
  const [addSecurityRecommendation, setAddSecurityRecommendation] = useState(true);
  const [codeExpirationMinutes, setCodeExpirationMinutes] = useState(10);
  const [isUploadingHandle, setIsUploadingHandle] = useState(false);
  const [uploadingCardIndex, setUploadingCardIndex] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [serverIntent, setServerIntent] = useState<CategoryAnalysisState | null>(null);
  const [serverOpenMenuPreview, setServerOpenMenuPreview] = useState<string | null>(null);
  const analyzeReqSeqRef = useRef(0);

  const handleUploadHeaderHandle = async (file: File, targetCardIndex?: number) => {
    if (typeof targetCardIndex === 'number') {
      setUploadingCardIndex(targetCardIndex);
    } else {
      setIsUploadingHandle(true);
    }
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const data = await apiClient<{ handle?: string; error?: string }>(
        `/api/tenants/${encodeURIComponent(tenantSlug)}/templates/upload-handle`,
        {
          method: 'POST',
          body: formData,
        }
      );
      if (!data?.handle) {
        throw new Error(data?.error || 'Failed to upload template media handle');
      }
      if (typeof targetCardIndex === 'number') {
        setCarouselCards((prev) =>
          prev.map((card, idx) =>
            idx === targetCardIndex ? { ...card, headerMediaUrl: data.handle! } : card
          )
        );
      } else {
        setHeaderMediaUrl(data.handle);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload template media handle');
    } finally {
      if (typeof targetCardIndex === 'number') {
        setUploadingCardIndex(null);
      } else {
        setIsUploadingHandle(false);
      }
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
              example?: { header_handle?: string[]; header_text?: string[] };
            }
          | undefined;
        if (header) {
          const resolvedFormat = (
            header.format ||
            sourceTemplate.headerType ||
            (header.text ? 'TEXT' : 'NONE')
          ) as HeaderFormatType;
          setHeaderType(resolvedFormat);
          setHeaderText(header.text || '');
          setHeaderExampleText(header.example?.header_text?.[0] || '');
          // Preserve Meta 4::... handles as well as https:// URLs
          const sampleHandle = header.example?.header_handle?.[0] || '';
          setHeaderMediaUrl(sampleHandle);
        } else if (sourceTemplate.headerType && sourceTemplate.headerType !== 'NONE') {
          setHeaderType(sourceTemplate.headerType as HeaderFormatType);
          setHeaderText('');
          setHeaderExampleText('');
          setHeaderMediaUrl('');
        } else {
          setHeaderType('NONE');
          setHeaderText('');
          setHeaderExampleText('');
          setHeaderMediaUrl('');
        }

        const body = sourceTemplate.components?.find((c) => c.type === 'BODY');
        setBodyText(body?.text || '');
        setAddSecurityRecommendation(
          body?.add_security_recommendation !== undefined
            ? Boolean(body.add_security_recommendation)
            : true
        );

        const footer = sourceTemplate.components?.find((c) => c.type === 'FOOTER');
        setFooterText(footer?.text || '');
        setCodeExpirationMinutes(footer?.code_expiration_minutes || 10);

        const ltoComp = sourceTemplate.components?.find((c) => c.type === 'LIMITED_TIME_OFFER');
        if (ltoComp?.limited_time_offer?.text) {
          setLtoEnabled(true);
          setLtoText(ltoComp.limited_time_offer.text);
          setLtoHasExpiration(ltoComp.limited_time_offer.has_expiration !== false);
        } else {
          setLtoEnabled(false);
          setLtoText('Ends Tonight');
          setLtoHasExpiration(true);
        }

        const carouselComp = sourceTemplate.components?.find((c) => c.type === 'CAROUSEL');
        if (carouselComp?.cards && carouselComp.cards.length > 0) {
          setCarouselEnabled(true);
          setCarouselCards(
            carouselComp.cards.map((card) => {
              const comps = Array.isArray(card.components) ? card.components : [];
              const ch = comps.find((c) => c.type === 'HEADER') as
                | { example?: { header_handle?: string[] } }
                | undefined;
              const cb = comps.find((c) => c.type === 'BODY') as { text?: string } | undefined;
              const cbtns = comps.find((c) => c.type === 'BUTTONS') as
                | { buttons?: Array<{ type?: string; text?: string; url?: string }> }
                | undefined;
              const firstBtn = cbtns?.buttons?.[0];
              return {
                headerMediaUrl: ch?.example?.header_handle?.[0] || '',
                bodyText: cb?.text || '',
                buttonText: firstBtn?.text || 'View',
                buttonUrl: firstBtn?.url || '',
              };
            })
          );
        } else {
          setCarouselEnabled(false);
          setCarouselCards(DEFAULT_CAROUSEL_CARDS.map((c) => ({ ...c })));
        }

        const buttons = sourceTemplate.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];
        const slotCount = Math.max(3, buttons.length);
        const hydratedButtons: TemplateButtonDraft[] = Array.from(
          { length: slotCount },
          (_, idx) => {
            const b = buttons[idx];
            if (!b) return { ...EMPTY_BUTTON };
            const rawExample = Array.isArray(b.example)
              ? b.example[0] || ''
              : typeof b.example === 'string'
              ? b.example
              : '';
            return {
              type: (b.type || 'QUICK_REPLY') as ButtonType,
              text: b.text || '',
              url: b.url || '',
              phone_number: b.phone_number || '',
              flow_id: b.flow_id || '',
              flow_action: b.flow_action || undefined,
              example: rawExample,
            };
          }
        );
        setButtonDrafts(hydratedButtons);
      } else {
        setName('');
        setDisplayName('');
        setCategory('UTILITY');
        setLanguage('en');
        setHeaderType('TEXT');
        setHeaderText('Appointment Confirmation');
        setHeaderExampleText('');
        setHeaderMediaUrl('');
        setBodyText(
          'Hello {{1}}, this is from {{2}}. Your booking for {{3}} is fixed on {{4}}. Please reply YES to confirm.'
        );
        setFooterText('Reply YES or pick an option');
        setButtonDrafts(DEFAULT_BUTTONS.map((b) => ({ ...b })));
        setLtoEnabled(false);
        setLtoText('Ends Tonight');
        setLtoHasExpiration(true);
        setCarouselEnabled(false);
        setCarouselCards(DEFAULT_CAROUSEL_CARDS.map((c) => ({ ...c })));
        setAddSecurityRecommendation(true);
        setCodeExpirationMinutes(10);
      }
      setErrorMsg('');
    }, 0);
    return () => window.clearTimeout(timer);
  }, [templateToClone, templateToEdit]);

  // Keyboard Escape listener (allows open SalonSelect dropdown to close first)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        if (document.querySelector('[role="listbox"], [role="menu"]')) return;
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const updateButtonDraft = (index: number, patch: Partial<TemplateButtonDraft>) => {
    setButtonDrafts((prev) =>
      prev.map((btn, idx) => (idx === index ? { ...btn, ...patch } : btn))
    );
  };

  // Compute maxIndex + 1 so sparse or repeated placeholders never collide
  const handleAddVariable = () => {
    const matches = Array.from(bodyText.matchAll(/\{\{(\d+)\}\}/g));
    const maxIndex = matches.reduce((max, m) => Math.max(max, parseInt(m[1], 10) || 0), 0);
    const nextIndex = maxIndex + 1;
    setBodyText(
      (prev) => `${prev}${prev.length === 0 || /\s$/.test(prev) ? '' : ' '}{{${nextIndex}}}`
    );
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
            flow_action?: string;
            example?: string[];
          } = {
            type: b.type,
            text:
              b.text.trim() ||
              (b.type === 'CATALOG' ? 'View Catalog' : b.type === 'MPM' ? 'View Items' : ''),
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
            if (b.flow_action?.trim()) {
              item.flow_action = b.flow_action.trim();
            }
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
    if (
      (headerType === 'IMAGE' || headerType === 'VIDEO' || headerType === 'DOCUMENT') &&
      headerMediaUrl.trim() &&
      !isValidMediaRef(headerMediaUrl)
    ) {
      warnings.push(
        'Header Media Handle / URL must be a Meta handle (4::...) or a valid http(s) URL.'
      );
    }
    buttonDrafts.forEach((btn, idx) => {
      if (!btn.text.trim()) return;
      if (btn.type === 'URL' && !/^https?:\/\/\S+/i.test(btn.url.trim())) {
        warnings.push(`Button ${idx + 1} (Website Link) requires a valid http(s) URL.`);
      }
      if (btn.type === 'PHONE_NUMBER' && btn.phone_number.replace(/\D/g, '').length < 7) {
        warnings.push(
          `Button ${idx + 1} (Phone Call) requires a valid phone number with country code.`
        );
      }
      if (btn.type === 'FLOW' && !btn.flow_id?.trim()) {
        warnings.push(`Button ${idx + 1} (WhatsApp Flow) requires a Meta Flow ID.`);
      }
    });
    if (carouselEnabled) {
      if (carouselCards.length < 2) {
        warnings.push('Multi-Card Carousel requires at least 2 cards.');
      }
      carouselCards.forEach((card, cIdx) => {
        if (!card.bodyText.trim()) {
          warnings.push(`Carousel Card ${cIdx + 1} requires message copy.`);
        }
        if (card.headerMediaUrl.trim() && !isValidMediaRef(card.headerMediaUrl)) {
          warnings.push(
            `Carousel Card ${cIdx + 1} media must be a Meta handle (4::...) or http(s) URL.`
          );
        }
        if (card.buttonUrl.trim() && !/^https?:\/\/\S+/i.test(card.buttonUrl.trim())) {
          warnings.push(`Carousel Card ${cIdx + 1} CTA URL must be a valid http(s) URL.`);
        }
      });
    }
    return warnings;
  }, [
    bodyText,
    headerType,
    headerText,
    headerMediaUrl,
    footerText,
    buttonDrafts,
    carouselEnabled,
    carouselCards,
  ]);

  const localIntent = useMemo(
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

  // Debounced backend intent analysis (/api/tenants/:slug/templates/analyze-category)
  useEffect(() => {
    if (!tenantSlug || !bodyText.trim()) {
      setServerIntent(null);
      setServerOpenMenuPreview(null);
      return;
    }

    const reqId = ++analyzeReqSeqRef.current;
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiClient<{
          intent?: {
            recommendedCategory?: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
            reasons?: string[];
            matchedTriggers?: string[];
            willLikelyReclassifyToMarketing?: boolean;
            warningMessage?: string | null;
          };
          dual?: {
            plainTextMenuPreview?: string;
          };
        }>(`/api/tenants/${encodeURIComponent(tenantSlug)}/templates/analyze-category`, {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim() || undefined,
            headerType,
            headerText: headerType === 'TEXT' ? headerText : undefined,
            bodyText,
            footerText: footerText.trim() || undefined,
            buttons: activeButtons,
            category,
          }),
        });
        if (analyzeReqSeqRef.current !== reqId) return;
        if (res?.intent?.recommendedCategory) {
          setServerIntent({
            recommendedCategory: res.intent.recommendedCategory,
            willReclassify: Boolean(res.intent.willLikelyReclassifyToMarketing),
            triggers: Array.isArray(res.intent.matchedTriggers) ? res.intent.matchedTriggers : [],
            reasons: Array.isArray(res.intent.reasons) ? res.intent.reasons : [],
            warning: res.intent.warningMessage || null,
            source: 'server',
          });
        }
        if (res?.dual?.plainTextMenuPreview !== undefined) {
          setServerOpenMenuPreview(res.dual.plainTextMenuPreview);
        }
      } catch {
        if (analyzeReqSeqRef.current === reqId) {
          setServerIntent(null);
          setServerOpenMenuPreview(null);
        }
      }
    }, 400);

    return () => window.clearTimeout(timer);
  }, [tenantSlug, name, headerType, headerText, bodyText, footerText, activeButtons, category]);

  const intentPreview = serverIntent || localIntent;

  const openWindowPlainMenu = useMemo(() => {
    if (serverOpenMenuPreview) return serverOpenMenuPreview;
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
  }, [serverOpenMenuPreview, headerType, headerText, bodyText, footerText, activeButtons]);

  const isMediaHeader = headerType === 'IMAGE' || headerType === 'VIDEO' || headerType === 'DOCUMENT';
  const hasMetaHeaderHandle = isMediaHeader && /^4::/i.test(headerMediaUrl.trim());
  const headerHasPlaceholder = headerType === 'TEXT' && /\{\{\d+\}\}/.test(headerText);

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
      const carouselPayloadCards =
        carouselEnabled && carouselCards.length >= 2
          ? carouselCards.map((c) => ({
              components: [
                {
                  type: 'HEADER',
                  format: 'IMAGE',
                  ...(c.headerMediaUrl.trim()
                    ? { example: { header_handle: [c.headerMediaUrl.trim()] } }
                    : {}),
                },
                { type: 'BODY', text: c.bodyText.trim() },
                {
                  type: 'BUTTONS',
                  buttons: [
                    {
                      type: 'URL',
                      text: c.buttonText.trim() || 'View',
                      url: c.buttonUrl.trim(),
                    },
                  ],
                },
              ],
            }))
          : undefined;

      if (isEditMode && templateToEdit) {
        const components: Array<Record<string, unknown>> = [];
        if (headerType === 'TEXT' && headerText.trim()) {
          components.push({
            type: 'HEADER',
            format: 'TEXT',
            text: headerText.trim(),
            ...(headerHasPlaceholder && headerExampleText.trim()
              ? { example: { header_text: [headerExampleText.trim()] } }
              : {}),
          });
        } else if (isMediaHeader) {
          components.push({
            type: 'HEADER',
            format: headerType,
            ...(trimmedMediaUrl ? { example: { header_handle: [trimmedMediaUrl] } } : {}),
          });
        } else if (headerType === 'LOCATION') {
          components.push({
            type: 'HEADER',
            format: 'LOCATION',
          });
        }

        components.push({
          type: 'BODY',
          text: bodyText.trim(),
          ...(category === 'AUTHENTICATION'
            ? { add_security_recommendation: addSecurityRecommendation }
            : {}),
        });

        if (ltoEnabled && ltoText.trim()) {
          components.push({
            type: 'LIMITED_TIME_OFFER',
            limited_time_offer: {
              text: ltoText.trim().slice(0, 16),
              has_expiration: ltoHasExpiration,
            },
          });
        }

        const parsedExpiry = Number(codeExpirationMinutes);
        if (category === 'AUTHENTICATION' && Number.isFinite(parsedExpiry) && parsedExpiry > 0) {
          components.push({
            type: 'FOOTER',
            code_expiration_minutes: Math.round(parsedExpiry),
            ...(footerText.trim() ? { text: footerText.trim() } : {}),
          });
        } else if (footerText.trim()) {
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

        if (carouselPayloadCards) {
          components.push({
            type: 'CAROUSEL',
            cards: carouselPayloadCards,
          });
        }

        const res = await apiClient<{
          categoryWarning?: string | null;
          categoryAutoAdjusted?: boolean;
          liveMetaUpdated?: boolean;
        }>(`/api/tenants/${encodeURIComponent(tenantSlug)}/templates/${templateToEdit._id}`, {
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

      const computedVariableSlots: TemplateVariableSlot[] = isSalonVertical
        ? inferSalonTemplateSlots({
            name: name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
            category,
            components: [{ type: 'BODY', text: bodyText.trim() }],
            bodyVariableCount: 0,
            variableSlots: Object.entries(slotRoleOverrides).map(([idxStr, chip]) => ({
              index: Number(idxStr),
              role: chip.role,
              label: chip.label,
              automateToken: chip.automateToken,
              sampleValue: chip.sampleValue,
            })),
          }).map((s) => ({
            index: s.index,
            role: s.role,
            label: s.label,
            automateToken: s.automateToken,
            sampleValue: s.sampleValue,
          }))
        : [];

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
        ...(isSalonVertical && computedVariableSlots.length > 0
          ? { variableSlots: computedVariableSlots }
          : {}),
        ...(triggerContext?.eventType ? { defaultTriggerEvent: triggerContext.eventType } : {}),
        ...(ltoEnabled && ltoText.trim()
          ? {
              limitedTimeOffer: {
                text: ltoText.trim().slice(0, 16),
                has_expiration: ltoHasExpiration,
              },
            }
          : {}),
        ...(carouselPayloadCards ? { cards: carouselPayloadCards } : {}),
        ...(category === 'AUTHENTICATION'
          ? { addSecurityRecommendation, codeExpirationMinutes }
          : {}),
      };

      if (isMediaHeader && trimmedMediaUrl) {
        payload.headerHandle = trimmedMediaUrl;
        payload.headerExample = { header_handle: [trimmedMediaUrl] };
      } else if (headerType === 'TEXT' && headerHasPlaceholder && headerExampleText.trim()) {
        payload.headerExample = { header_text: [headerExampleText.trim()] };
      }

      const res = await apiClient<{
        categoryWarning?: string | null;
        categoryAutoAdjusted?: boolean;
        template?: MetaTemplate;
      }>(`/api/tenants/${encodeURIComponent(tenantSlug)}/templates`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      onSuccess({
        categoryWarning: res?.categoryWarning,
        categoryAutoAdjusted: res?.categoryAutoAdjusted,
        template: res?.template,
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

  const formAndPreviewSplit = (
    <div
      className={`flex-1 grid grid-cols-1 ${
        isStudio
          ? 'lg:grid-cols-[minmax(0,1fr)_390px] xl:grid-cols-[minmax(0,1fr)_430px] gap-6 p-4 sm:p-6'
          : 'md:grid-cols-[1fr_360px] gap-5 p-6'
      } overflow-y-auto overscroll-contain min-h-0`}
    >
      <form id="create-template-form" onSubmit={handleSubmit} className="space-y-4 text-xs min-w-0">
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
              <div className="min-w-0">
                <span className="text-[11px] leading-relaxed block">{intentPreview.warning}</span>
                {intentPreview.triggers.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {intentPreview.triggers.map((t) => (
                      <span
                        key={t}
                        className="px-1.5 py-0.5 rounded-md bg-amber-500/15 text-[10px] font-semibold"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {intentPreview.recommendedCategory === 'MARKETING' && (
              <button
                type="button"
                onClick={() => setCategory('MARKETING')}
                className="px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[11px] font-semibold shrink-0 cursor-pointer hover:bg-amber-700 transition"
              >
                Switch to Marketing
              </button>
            )}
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
              <option value="UTILITY">Utility (Transactional &amp; Alerts)</option>
              <option value="MARKETING">Marketing (Offers &amp; Recall)</option>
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
              className={`${SELECT_TRIGGER_CLASS} ${
                isEditMode ? 'opacity-65 cursor-not-allowed' : ''
              }`}
            >
              <option value="en">English (en)</option>
              <option value="en_US">English US (en_US)</option>
              <option value="en_GB">English UK (en_GB)</option>
              <option value="hi">Hindi (hi)</option>
              <option value="gu">Gujarati (gu)</option>
              <option value="mr">Marathi (mr)</option>
              <option value="ta">Tamil (ta)</option>
              <option value="te">Telugu (te)</option>
              <option value="es">Spanish (es)</option>
              <option value="fr">French (fr)</option>
              <option value="ar">Arabic (ar)</option>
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
            <div className="space-y-2">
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
              {headerHasPlaceholder && (
                <div>
                  <label
                    htmlFor="tpl-header-example"
                    className="font-medium text-[11px] text-slate-600 dark:text-zinc-400 block mb-1"
                  >
                    Header Sample Value ({'{{1}}'})
                  </label>
                  <input
                    id="tpl-header-example"
                    type="text"
                    value={headerExampleText}
                    onChange={(e) => setHeaderExampleText(e.target.value)}
                    placeholder="Sample value for header {{1}}"
                    className={FIELD_CLASS}
                  />
                </div>
              )}
            </div>
          )}

          {headerType === 'LOCATION' && (
            <div className="flex items-end">
              <div className="w-full px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] flex items-center gap-2 text-[11.5px] text-slate-700 dark:text-zinc-300">
                <MapPin className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>Fixed Location Header (coordinates supplied at dispatch)</span>
              </div>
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
              {hasMetaHeaderHandle && (
                <div className="mt-1 inline-flex items-center gap-1 text-[10.5px] font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                  <span>Meta Media Handle (`4::...`) preserved</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Message Body */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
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

          {isSalonVertical && (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                  Insert Smart Salon Field (auto-fills in Dispatch, Broadcast &amp; Automate)
                </span>
                {triggerContext && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300">
                    Trigger: {triggerContext.label}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SALON_TRIGGER_SMART_FIELDS.map((chip) => (
                  <button
                    key={chip.role}
                    type="button"
                    onClick={() => {
                      const matches = Array.from(bodyText.matchAll(/\{\{(\d+)\}\}/g)).map((m) =>
                        Number(m[1])
                      );
                      const nextIdx = matches.length > 0 ? Math.max(...matches) + 1 : 1;
                      const token = `{{${nextIdx}}}`;
                      const el = bodyTextareaRef.current;
                      if (el && typeof el.selectionStart === 'number') {
                        const start = el.selectionStart;
                        const end = el.selectionEnd ?? start;
                        const needsLeadSpace = start > 0 && !/\s/.test(bodyText[start - 1]);
                        const inserted = `${needsLeadSpace ? ' ' : ''}${token}`;
                        const nextText =
                          bodyText.slice(0, start) + inserted + bodyText.slice(end);
                        setBodyText(nextText);
                        window.requestAnimationFrame(() => {
                          el.focus();
                          const pos = start + inserted.length;
                          el.setSelectionRange(pos, pos);
                        });
                      } else {
                        setBodyText((prev) => `${prev.trimEnd()}${prev.trim() ? ' ' : ''}${token}`);
                      }
                      setSlotRoleOverrides((prev) => ({
                        ...prev,
                        [nextIdx]: chip,
                      }));
                    }}
                    className="h-6 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.05] hover:bg-teal-500/10 hover:border-teal-500/35 text-[10.5px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 transition cursor-pointer"
                  >
                    <Plus className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                    <span>{chip.shortLabel}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <textarea
            ref={bodyTextareaRef}
            id="tpl-body"
            rows={isStudio ? 4 : 3}
            required
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            placeholder="Enter template message text with {{1}}, {{2}} placeholders"
            className={`${FIELD_CLASS} py-2 font-sans leading-relaxed`}
          />
        </div>

        {/* Authentication OTP Options */}
        {category === 'AUTHENTICATION' && (
          <div className="p-2.5 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] space-y-2">
            <span className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Authentication OTP Settings</span>
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addSecurityRecommendation}
                  onChange={(e) => setAddSecurityRecommendation(e.target.checked)}
                />
                <span>Include security disclaimer</span>
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-300">
                <span>Expiry (min):</span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={codeExpirationMinutes}
                  onChange={(e) => setCodeExpirationMinutes(Number(e.target.value) || 10)}
                  className="w-20 px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 bg-white/80 dark:bg-white/[0.05] text-xs tabular-nums"
                  aria-label="OTP expiry minutes"
                />
              </label>
            </div>
          </div>
        )}

        {/* Limited-Time Offer & Carousel */}
        <div className="p-2.5 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] space-y-2.5">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={ltoEnabled}
                onChange={(e) => setLtoEnabled(e.target.checked)}
              />
              <Tag className="w-3.5 h-3.5 text-amber-500" />
              <span>Limited-Time Offer</span>
            </label>
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer">
              <input
                type="checkbox"
                checked={carouselEnabled}
                onChange={(e) => setCarouselEnabled(e.target.checked)}
              />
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
                <input
                  type="checkbox"
                  checked={ltoHasExpiration}
                  onChange={(e) => setLtoHasExpiration(e.target.checked)}
                />
                <span>Countdown</span>
              </label>
            </div>
          )}

          {carouselEnabled && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                  Carousel Cards ({carouselCards.length}/10 · min 2)
                </span>
                <button
                  type="button"
                  disabled={carouselCards.length >= 10}
                  onClick={() =>
                    setCarouselCards((prev) => [
                      ...prev,
                      {
                        headerMediaUrl: 'https://example.com/offer.jpg',
                        bodyText: `Featured Offer Card ${prev.length + 1}`,
                        buttonText: 'View Offer',
                        buttonUrl: 'https://app.tharo.tech/offer',
                      },
                    ])
                  }
                  className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:bg-white dark:hover:bg-white/10 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-45"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Card</span>
                </button>
              </div>

              {carouselCards.map((card, cIdx) => (
                <div
                  key={cIdx}
                  className="space-y-1.5 p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 tabular-nums">
                      Card #{cIdx + 1}
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#008069] dark:text-emerald-300 cursor-pointer hover:underline">
                        <Upload className="w-3 h-3" />
                        <span>
                          {uploadingCardIndex === cIdx ? 'Uploading...' : 'Upload Handle'}
                        </span>
                        <input
                          type="file"
                          className="hidden"
                          accept="image/*,video/*"
                          disabled={uploadingCardIndex !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadHeaderHandle(f, cIdx);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={carouselCards.length <= 2}
                        onClick={() =>
                          setCarouselCards((prev) => prev.filter((_, idx) => idx !== cIdx))
                        }
                        aria-label={`Remove carousel card ${cIdx + 1}`}
                        data-tahoe-tooltip={
                          carouselCards.length <= 2
                            ? 'Meta requires at least 2 carousel cards'
                            : 'Remove card'
                        }
                        className="h-6 px-2 rounded-lg text-[10.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={card.headerMediaUrl}
                      onChange={(e) =>
                        setCarouselCards((prev) =>
                          prev.map((it, idx) =>
                            idx === cIdx ? { ...it, headerMediaUrl: e.target.value } : it
                          )
                        )
                      }
                      placeholder={`Card ${cIdx + 1} Media URL or 4::handle`}
                      className={FIELD_CLASS}
                    />
                    <input
                      type="text"
                      value={card.bodyText}
                      onChange={(e) =>
                        setCarouselCards((prev) =>
                          prev.map((it, idx) =>
                            idx === cIdx ? { ...it, bodyText: e.target.value } : it
                          )
                        )
                      }
                      placeholder={`Card ${cIdx + 1} Copy`}
                      className={FIELD_CLASS}
                    />
                    <input
                      type="text"
                      value={card.buttonText}
                      onChange={(e) =>
                        setCarouselCards((prev) =>
                          prev.map((it, idx) =>
                            idx === cIdx ? { ...it, buttonText: e.target.value } : it
                          )
                        )
                      }
                      placeholder="CTA Label"
                      className={FIELD_CLASS}
                    />
                    <input
                      type="text"
                      value={card.buttonUrl}
                      onChange={(e) =>
                        setCarouselCards((prev) =>
                          prev.map((it, idx) =>
                            idx === cIdx ? { ...it, buttonUrl: e.target.value } : it
                          )
                        )
                      }
                      placeholder="https://example.com/offer"
                      className={FIELD_CLASS}
                    />
                  </div>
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

        {/* Action Buttons */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-800 dark:text-zinc-200 block">
              Interactive Action Buttons (Optional)
            </span>
            {buttonDrafts.length < 10 && (
              <button
                type="button"
                onClick={() => setButtonDrafts((prev) => [...prev, { ...EMPTY_BUTTON }])}
                className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Button</span>
              </button>
            )}
          </div>

          {buttonDrafts.map((btn, idx) => (
            <div
              key={idx}
              className="space-y-1.5 p-2.5 rounded-xl bg-slate-900/[0.025] dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07]"
            >
              <div className="grid grid-cols-1 sm:grid-cols-[136px_1fr] gap-2 items-center">
                <SalonSelect
                  aria-label={`Button ${idx + 1} type`}
                  hoverHighlightTone="default"
                  value={btn.type}
                  onValueChange={(val) => updateButtonDraft(idx, { type: val as ButtonType })}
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
                      type="text"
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
                    onChange={(e) => updateButtonDraft(idx, { phone_number: e.target.value })}
                    placeholder="+919876543210"
                    aria-label={`Button ${idx + 1} phone number`}
                    className={`${FIELD_CLASS} pl-8.5 tabular-nums`}
                  />
                </div>
              )}
            </div>
          ))}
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
            Detected:{' '}
            <strong className="text-slate-700 dark:text-zinc-200">
              {intentPreview.recommendedCategory}
            </strong>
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
          headerText={
            previewMode === 'open_window'
              ? undefined
              : headerType === 'LOCATION'
              ? headerText.trim() || 'Shared Business Location'
              : hasMetaHeaderHandle
              ? `${headerType} · Meta Handle Attached`
              : headerText
          }
          mediaHeaderUrl={
            previewMode === 'open_window'
              ? undefined
              : isPreviewableHttpUrl(headerMediaUrl)
              ? headerMediaUrl.trim()
              : undefined
          }
          bodyContent={
            previewMode === 'open_window' ? (
              <span className="whitespace-pre-wrap">{openWindowPlainMenu}</span>
            ) : (
              <div className="space-y-2">
                {headerType === 'LOCATION' && (
                  <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-emerald-500/12 border border-emerald-600/20 text-[10.5px] font-semibold text-emerald-900 dark:text-emerald-200">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>Location Pin Header</span>
                  </div>
                )}

                {hasMetaHeaderHandle && (
                  <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-900/[0.06] dark:bg-white/[0.1] text-[10.5px] font-medium text-slate-700 dark:text-zinc-200 max-w-full truncate">
                    <ImageIcon className="w-3 h-3 shrink-0" />
                    <span className="truncate">{headerMediaUrl.trim()}</span>
                  </div>
                )}

                {ltoEnabled && ltoText.trim() && (
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-amber-500/18 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-[10.5px] font-semibold">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Tag className="w-3 h-3 shrink-0" />
                      <span className="truncate">{ltoText.trim()}</span>
                    </span>
                    {ltoHasExpiration && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] opacity-85 shrink-0">
                        <Clock className="w-2.5 h-2.5" />
                        <span>Limited</span>
                      </span>
                    )}
                  </div>
                )}

                <div>
                  {!bodyText ? (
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
                  )}
                </div>

                {category === 'AUTHENTICATION' && (
                  <div className="pt-1 border-t border-black/8 dark:border-white/10 space-y-0.5 text-[10.5px] text-slate-600 dark:text-zinc-300">
                    {addSecurityRecommendation && (
                      <div className="flex items-center gap-1 font-medium">
                        <ShieldCheck className="w-3 h-3 text-indigo-600 dark:text-indigo-300 shrink-0" />
                        <span>For your security, do not share this code.</span>
                      </div>
                    )}
                    {Number(codeExpirationMinutes) > 0 && (
                      <div className="tabular-nums opacity-85">
                        This code expires in {codeExpirationMinutes} minutes.
                      </div>
                    )}
                  </div>
                )}

                {carouselEnabled && carouselCards.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                      <Layers className="w-3 h-3 shrink-0" />
                      <span>Carousel ({carouselCards.length} cards)</span>
                    </div>
                    <div className="flex gap-1.5 overflow-x-auto pb-0.5 scrollbar-none">
                      {carouselCards.map((card, cIdx) => (
                        <div
                          key={cIdx}
                          className="w-[144px] shrink-0 rounded-lg bg-white/85 dark:bg-black/25 border border-black/10 dark:border-white/10 p-1.5 space-y-1"
                        >
                          <div className="text-[9.5px] font-semibold text-slate-500 dark:text-zinc-400 truncate">
                            Card {cIdx + 1}{' '}
                            {/^4::/i.test(card.headerMediaUrl) ? '· Meta Handle' : ''}
                          </div>
                          <div className="text-[10.5px] text-slate-800 dark:text-zinc-100 line-clamp-2 leading-tight">
                            {card.bodyText || 'Card copy'}
                          </div>
                          <div className="text-[10px] font-semibold text-[#008069] dark:text-emerald-300 truncate pt-0.5 border-t border-black/5 dark:border-white/10">
                            {card.buttonText || 'View'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          }
          footerText={
            previewMode === 'open_window'
              ? undefined
              : footerText ||
                (category === 'AUTHENTICATION' && codeExpirationMinutes > 0
                  ? `Expires in ${codeExpirationMinutes} min`
                  : undefined)
          }
          buttons={previewMode === 'open_window' ? [] : activeButtons}
          showComposerPreview={true}
          className="flex-1 h-full min-h-[340px]"
        />
      </div>
    </div>
  );

  const footerActions = (
    <div className="px-4 sm:px-6 py-3 pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-3 bg-slate-50/75 dark:bg-white/[0.03] border-t border-slate-200/75 dark:border-white/10 flex items-center justify-end gap-2.5 shrink-0">
      <button
        type="button"
        onClick={onClose}
        disabled={isSubmitting}
        className="tahoe-touch-target min-h-[44px] lg:min-h-0 lg:h-8 px-4 rounded-xl text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-900/[0.05] dark:hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
      >
        Cancel
      </button>
      <button
        type="submit"
        form="create-template-form"
        disabled={isSubmitting || linterWarnings.length > 0}
        className="tahoe-touch-target min-h-[44px] lg:min-h-0 lg:h-8 px-4 rounded-xl text-xs font-semibold bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white shadow-2xs transition disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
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
  );

  if (isStudio) {
    return (
      <MotionConfig reducedMotion="user">
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="flex-1 min-h-0 flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden select-none"
        >
          {/* Studio Top Bar */}
          <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200/75 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] hover:bg-white dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>Back to Templates</span>
              </button>
              <div className="w-8 h-8 rounded-[9px] bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shadow-2xs shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-semibold text-sm sm:text-base text-slate-900 dark:text-white leading-tight truncate">
                  {isEditMode
                    ? 'Edit WhatsApp Template'
                    : templateToClone
                    ? 'Clone WhatsApp Template'
                    : 'Template Authoring Studio'}
                </h2>
                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                  {isEditMode
                    ? 'Update components, category, and media handles directly on Meta WhatsApp Cloud'
                    : 'Author and submit a Meta WhatsApp Cloud message template with live dual preview'}
                </p>
              </div>
            </div>
          </div>

          {formAndPreviewSplit}
          {footerActions}
        </motion.div>
      </MotionConfig>
    );
  }

  const modalContent = (
    <MotionConfig reducedMotion="user">
      <div
        data-salon-mobile-modal="true"
        className="fixed inset-0 z-[120] flex items-center justify-center p-2.5 sm:p-5 bg-black/[0.20] dark:bg-black/[0.38]"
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
          className="relative w-full max-w-[940px] max-h-[calc(100dvh-env(safe-area-inset-top)-max(1.25rem,env(safe-area-inset-bottom))-1rem)] flex flex-col rounded-[22px] sm:rounded-[24px] salon-liquid-glass overflow-hidden"
        >
          {/* Sheet Header */}
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/75 dark:border-white/10 flex items-center justify-between gap-3 shrink-0">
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
              className="tahoe-touch-target h-9 w-9 lg:h-8 lg:w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formAndPreviewSplit}
          {footerActions}
        </motion.div>
      </div>
    </MotionConfig>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
};
