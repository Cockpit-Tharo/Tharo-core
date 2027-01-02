'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Accessibility,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Clock,
  Copy,
  Gift,
  GripVertical,
  HeartHandshake,
  Hotel,
  ListChecks,
  Lock,
  MessageSquareText,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Users,
  Utensils,
  Wine,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  readWeddingFunctionGroupsClient,
  WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY,
} from '@/weds/lib/functionGroups';
import {
  DEFAULT_FRONTEND_GUEST_SECTION_ORDER,
  reorderListItems,
  resolveFrontendGuestSectionOrder,
  resolveFrontendPlannerCanvasOrder,
  resolveFrontendSectionNotes,
  type FrontendGuestRsvpSectionKey,
  type FrontendPlannerRsvpCanvasKey,
  type FrontendSectionNoteConfig,
  type FrontendSectionNoteKey,
} from '@/weds/lib/rsvpFieldPolicy';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { WEDDING_SLATE_INPUT_CLASS } from './WeddingFormControls';
import {
  PlannerRsvpQuestionsEditor,
  QUESTION_PRESET_LIBRARY,
  STANDARD_CARE_ENGAGEMENT_KEYS,
  type HospQuestionDraft,
} from './PlannerRsvpQuestionsEditor';
import {
  WeddingSectionScrollRail,
  useSectionHighlightPulse,
  type WeddingScrollRailSection,
} from './WeddingSectionScrollRail';
import { RsvpRulesMobilePreviewFrame } from './RsvpRulesMobilePreviewFrame';
import {
  WeddingLiveSyncPill,
  type SharedPhoneStageSlots,
} from './WeddingSharedPhoneStage';

interface WeddingInviteConfigPanelProps {
  wedding: any;
  ceremonies: any[];
  themes?: any[];
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  sharedPhoneStage?: SharedPhoneStageSlots | null;
  isFullHeightRightSlot?: boolean;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  onRefresh?: () => Promise<void> | void;
  onNavigateSubTab?: (subTab: string) => void;
  onSaved: () => Promise<void> | void;
}

interface DietaryOptionDraft {
  key: string;
  label: string;
  enabled: boolean;
  isNonVeg?: boolean;
  sortOrder: number;
}

interface BeverageOptionDraft {
  key: string;
  label: string;
  enabled: boolean;
}

interface HelpdeskContactDraft {
  contactId: string;
  category: 'medical_wheelchair' | 'hotel_desk' | 'transport' | 'planner_desk' | 'emergency';
  label: string;
  contactName: string;
  phoneE164: string;
  deskLocation?: string;
  notes?: string;
  enabled: boolean;
}

const PLANNER_CANVAS_META: Record<
  FrontendPlannerRsvpCanvasKey,
  { id: string; title: string; defaultPreviewTarget: FrontendGuestRsvpSectionKey }
> = {
  function_groups: {
    id: 'section-function-groups',
    title: 'Function Groups',
    defaultPreviewTarget: 'ceremonies',
  },
  rsvp_questions: {
    id: 'section-rsvp-questions',
    title: 'RSVP & Questions',
    defaultPreviewTarget: 'questions',
  },
  meals_drinks: {
    id: 'section-meals-drinks',
    title: 'Meals & Drinks',
    defaultPreviewTarget: 'meals',
  },
  travel_privacy: {
    id: 'section-travel-privacy',
    title: 'Travel, Support & Privacy',
    defaultPreviewTarget: 'stay_travel',
  },
};

const DEFAULT_MEAL_TAGS: DietaryOptionDraft[] = [
  { key: 'vegetarian', label: 'Vegetarian', enabled: true, sortOrder: 1 },
  { key: 'non_vegetarian', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 2 },
];

const DEFAULT_DRINK_PREVIEW_OPTIONS: BeverageOptionDraft[] = [
  { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
  { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
  { key: 'cocktails_spirits', label: 'Cocktails & Spirits', enabled: true },
];

const QUICK_DIET_SUGGESTIONS: Array<{ label: string; isNonVeg?: boolean }> = [
  { label: 'Vegan' },
  { label: 'Swaminarayan' },
  { label: '100% Halal', isNonVeg: true },
  { label: 'Eggitarian', isNonVeg: true },
  { label: 'Fasting / Upvas' },
  { label: 'Gluten-Free' },
  { label: 'Kids Meal' },
];

const QUICK_DRINK_SUGGESTIONS = [
  'Mocktails / Zero-Proof',
  'Soft Drinks',
  'Chai & Filter Coffee',
  'Wine Only',
  'Craft Cocktails',
  'Spirits / Hard Liquor',
] as const;

const UNIFIED_STARTER_PRESETS: Array<{
  key: string;
  label: string;
  subtitle: string;
  dietaryPresetValue: 'pure_veg' | 'jain' | 'non_veg_bar' | 'custom';
  beverageEnabled: boolean;
  dietaryOptions: DietaryOptionDraft[];
  beverageOptions?: BeverageOptionDraft[];
}> = [
  {
    key: 'pure_veg',
    label: 'Pure Veg',
    subtitle: 'Veg & Jain · No Bar',
    dietaryPresetValue: 'pure_veg',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'veg', label: 'Pure Veg', enabled: true, sortOrder: 1 },
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 2 },
    ],
  },
  {
    key: 'jain_satvik',
    label: 'Jain / Satvik',
    subtitle: 'Jain, Swaminarayan & Veg · No Bar',
    dietaryPresetValue: 'jain',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 1 },
      { key: 'swaminarayan', label: 'Swaminarayan', enabled: true, sortOrder: 2 },
      { key: 'veg', label: 'Regular Veg', enabled: true, sortOrder: 3 },
    ],
  },
  {
    key: 'classic_indian',
    label: 'Classic Indian',
    subtitle: 'Veg, Jain & Non-Veg · No Bar',
    dietaryPresetValue: 'custom',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'veg', label: 'Vegetarian', enabled: true, sortOrder: 1 },
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 2 },
      { key: 'non_veg', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 3 },
    ],
  },
  {
    key: 'halal_dry',
    label: 'Halal / Dry',
    subtitle: '100% Halal & Veg · No Bar',
    dietaryPresetValue: 'custom',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'halal_non_veg', label: '100% Halal', enabled: true, isNonVeg: true, sortOrder: 1 },
      { key: 'veg', label: 'Vegetarian', enabled: true, sortOrder: 2 },
      { key: 'kids_meal', label: 'Kids Meal', enabled: true, sortOrder: 3 },
    ],
  },
  {
    key: 'cocktail_bar',
    label: 'Cocktail & Bar',
    subtitle: 'Full Meals + Bar & Drinks',
    dietaryPresetValue: 'non_veg_bar',
    beverageEnabled: true,
    dietaryOptions: [
      { key: 'veg', label: 'Vegetarian', enabled: true, sortOrder: 1 },
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 2 },
      { key: 'non_veg', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 3 },
    ],
    beverageOptions: [
      { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
      { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
      { key: 'cocktails_spirits', label: 'Cocktails & Spirits', enabled: true },
    ],
  },
  {
    key: 'plated_global',
    label: 'Plated / Global',
    subtitle: 'Veg, Vegan, GF & Non-Veg + Bar',
    dietaryPresetValue: 'custom',
    beverageEnabled: true,
    dietaryOptions: [
      { key: 'veg', label: 'Vegetarian', enabled: true, sortOrder: 1 },
      { key: 'vegan', label: 'Vegan', enabled: true, sortOrder: 2 },
      { key: 'gluten_free', label: 'Gluten-Free', enabled: true, sortOrder: 3 },
      { key: 'non_veg', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 4 },
    ],
    beverageOptions: [
      { key: 'mocktails', label: 'Mocktails / Non-Alcoholic', enabled: true },
      { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
      { key: 'soft_drinks', label: 'Soft Drinks', enabled: true },
    ],
  },
];

const STANDARD_CARE_TOGGLES: Array<{
  presetKey: 'wheelchair_assist' | 'baby_crib' | 'sangeet_dance' | 'song_request';
  matchKeys: string[];
  label: string;
  description: string;
}> = [
  {
    presetKey: 'wheelchair_assist',
    matchKeys: ['wheelchair_assist', 'wheelchair_need'],
    label: 'Senior / Wheelchair Assistance',
    description: 'Asks families if elders need wheelchair or lift-side room help.',
  },
  {
    presetKey: 'baby_crib',
    matchKeys: ['baby_crib', 'crib_need', 'high_chair'],
    label: 'Baby Crib / High Chair Request',
    description: 'Asks families travelling with infants for a crib or high chair.',
  },
  {
    presetKey: 'sangeet_dance',
    matchKeys: ['sangeet_dance'],
    label: 'Sangeet Dance Opt-In',
    description: 'Lets guests volunteer to perform at the Sangeet evening.',
  },
  {
    presetKey: 'song_request',
    matchKeys: ['song_request'],
    label: 'DJ Song Request',
    description: 'Collects favorite tracks for the DJ or live band.',
  },
];

const DESK_CATEGORY_LABELS: Record<HelpdeskContactDraft['category'], string> = {
  hotel_desk: 'Hotel Desk',
  transport: 'Transport Desk',
  medical_wheelchair: 'Medical / Care',
  planner_desk: 'Concierge',
  emergency: 'Emergency',
};

const OUTER_CANVAS_CLASS =
  'scroll-mt-4 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-2.5 sm:p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none';

const INNER_SUBCARD_CLASS =
  'rounded-xl bg-slate-50/45 dark:bg-[#17181b]/75 border border-slate-200/75 dark:border-white/[0.08] p-2.5 sm:p-3 min-w-0';

function getCanonicalDietTags(raw: string): string[] {
  const s = raw.trim().toLowerCase();
  const tags: string[] = [s];
  if (/\bvegan\b/.test(s)) tags.push('canon:vegan');
  if (/\bswaminarayan\b/.test(s)) tags.push('canon:swaminarayan');
  if (/\bhalal\b/.test(s)) tags.push('canon:halal');
  if (/\beggitarian\b|\begg\b/.test(s)) tags.push('canon:eggitarian');
  if (/\bfasting\b|\bupvas\b|\bvrat\b/.test(s)) tags.push('canon:fasting');
  if (/\bgluten[- ]?free\b|\bgf\b/.test(s)) tags.push('canon:gluten_free');
  if (/\bkid/.test(s)) tags.push('canon:kids_meal');
  return tags;
}

function getCanonicalDrinkTags(raw: string): string[] {
  const s = raw.trim().toLowerCase();
  const tags: string[] = [s];
  if (/\bmocktail|\bzero[- ]?proof|\bnon[- ]?alcoholic/.test(s)) tags.push('canon:mocktails');
  if (/\bsoft drink|\bsoda\b/.test(s)) tags.push('canon:soft_drinks');
  if (/\bchai\b|\bfilter coffee\b|\bcoffee\b|\btea\b/.test(s)) tags.push('canon:chai_coffee');
  if (/\bwine\b/.test(s)) tags.push('canon:wine');
  if (/\bcocktail/.test(s)) tags.push('canon:cocktails');
  if (/\bspirit|\bhard liquor|\bwhisk|\bvodka|\bgin\b/.test(s)) tags.push('canon:spirits');
  return tags;
}

function isSafeHttpUrlOrEmpty(raw: unknown): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return true;
  return /^https?:\/\/\S+/i.test(trimmed);
}

function normalizeMenuOptionLabel(raw: string): string {
  const clean = String(raw || '').trim().slice(0, 64);
  if (!clean) return '';
  if (clean === clean.toLowerCase()) {
    return clean.replace(/(^|\s)([a-z])/g, (m) => m.toUpperCase());
  }
  return clean;
}

function hydrateDietaryOptions(existing: any[] | undefined): DietaryOptionDraft[] {
  if (!Array.isArray(existing)) return DEFAULT_MEAL_TAGS.map((o) => ({ ...o }));
  return [...existing]
    .sort((a, b) => Number(a?.sortOrder || 0) - Number(b?.sortOrder || 0))
    .map((opt, idx) => ({
      key: String(opt?.key || `meal_${idx + 1}`),
      label: String(opt?.label || `Meal ${idx + 1}`),
      enabled: opt?.enabled !== false,
      isNonVeg: Boolean(opt?.isNonVeg),
      sortOrder: idx + 1,
    }));
}

function hydrateBeverageOptions(existing: any[] | undefined): BeverageOptionDraft[] {
  if (!Array.isArray(existing) || existing.length === 0) {
    return DEFAULT_DRINK_PREVIEW_OPTIONS.map((o) => ({ ...o }));
  }
  return existing.map((opt, idx) => ({
    key: String(opt?.key || `drink_${idx + 1}`),
    label: String(opt?.label || `Drink ${idx + 1}`),
    enabled: opt?.enabled !== false,
  }));
}

function hydrateUnifiedQuestions(cfg: any): HospQuestionDraft[] {
  const rawList: HospQuestionDraft[] = Array.isArray(cfg?.questions)
    ? cfg.questions.map((q: any, idx: number) => ({
        key: String(q?.key || `q_${idx + 1}`),
        label: String(q?.label || ''),
        type: q?.type || 'boolean',
        ...(Array.isArray(q?.options) ? { options: q.options.map(String) } : {}),
        ...(q?.required ? { required: true } : {}),
        enabled: q?.enabled !== false,
        pageGroup: q?.pageGroup || 'attendance',
        sortOrder: Number(q?.sortOrder ?? idx + 1),
        ...(Array.isArray(q?.ceremonyIds) ? { ceremonyIds: q.ceremonyIds.map(String) } : {}),
        ...(q?.helperText ? { helperText: String(q.helperText) } : {}),
        ...(q?.groupHeading ? { groupHeading: String(q.groupHeading) } : {}),
      }))
    : [];

  const ensurePreset = (presetKey: string, enabledFlag: boolean | undefined) => {
    if (!enabledFlag) return;
    const altKeys =
      presetKey === 'wheelchair_assist'
        ? ['wheelchair_need']
        : presetKey === 'baby_crib'
        ? ['crib_need', 'high_chair']
        : [];
    if (rawList.some((q) => q.key === presetKey || altKeys.includes(q.key))) return;
    const preset = QUESTION_PRESET_LIBRARY.find((p) => p.key === presetKey);
    if (!preset) return;
    rawList.push({
      ...preset.question,
      enabled: true,
      sortOrder: rawList.length + 1,
    });
  };

  ensurePreset('wheelchair_assist', cfg?.wheelchairToggleEnabled);
  ensurePreset('baby_crib', cfg?.cribToggleEnabled);
  ensurePreset('sangeet_dance', cfg?.allowDanceOptIn);
  ensurePreset('song_request', cfg?.songRequestEnabled);

  return rawList.filter((q) => q.label.trim().length > 0);
}

function hydrateUnifiedHelpdesk(wedding: any): HelpdeskContactDraft[] {
  const existing = Array.isArray(wedding?.helpdeskContacts) ? wedding.helpdeskContacts : [];
  const out: HelpdeskContactDraft[] = [];
  const seenKeys = new Set<string>();

  for (let idx = 0; idx < existing.length; idx++) {
    const c = existing[idx];
    const phone = String(c?.phoneE164 || c?.phone || '').trim();
    if (!phone) continue;
    const cid = String(c?.contactId || c?.id || `hd_${idx + 1}`).trim();
    const cat = ['medical_wheelchair', 'hotel_desk', 'transport', 'planner_desk', 'emergency'].includes(
      String(c?.category)
    )
      ? (String(c.category) as HelpdeskContactDraft['category'])
      : 'planner_desk';
    const dedupeKey = `${cat}:${phone.replace(/\s+/g, '')}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);
    out.push({
      contactId: cid,
      category: cat,
      label: String(c?.label || DESK_CATEGORY_LABELS[cat]).trim(),
      contactName: String(c?.contactName || c?.name || DESK_CATEGORY_LABELS[cat]).trim(),
      phoneE164: phone,
      ...(c?.deskLocation ? { deskLocation: String(c.deskLocation).trim() } : {}),
      ...(c?.notes ? { notes: String(c.notes).trim() } : {}),
      enabled: c?.enabled !== false,
    });
  }

  const dir = wedding?.hospitalityDirectory || {};
  const legacyPairs: Array<{
    key: string;
    cid: string;
    cat: HelpdeskContactDraft['category'];
    label: string;
    contactName: string;
  }> = [
    { key: 'hotelDeskPhone', cid: 'hd_hotel_desk', cat: 'hotel_desk', label: 'Hotel Desk', contactName: 'Hotel Check-In Desk' },
    { key: 'transportDeskPhone', cid: 'hd_transport', cat: 'transport', label: 'Transport Desk', contactName: 'Airport & Pickup Desk' },
    { key: 'medicalDeskPhone', cid: 'hd_medical', cat: 'medical_wheelchair', label: 'Medical Desk', contactName: 'On-Call Medical Support' },
    { key: 'plannerConciergePhone', cid: 'hd_planner', cat: 'planner_desk', label: 'Concierge', contactName: 'Wedding Helpdesk' },
  ];
  for (const item of legacyPairs) {
    const phone = String(dir?.[item.key] || '').trim();
    if (!phone) continue;
    const dedupeKey = `${item.cat}:${phone.replace(/\s+/g, '')}`;
    if (seenKeys.has(dedupeKey) || out.some((r) => r.contactId === item.cid)) continue;
    seenKeys.add(dedupeKey);
    out.push({
      contactId: item.cid,
      category: item.cat,
      label: item.label,
      contactName: item.contactName,
      phoneE164: phone,
      enabled: true,
    });
  }

  return out;
}

function safeIsoToDateInput(val: any): string {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

function formatHourMinToTime(hour?: number, minute?: number, fallback = '14:00'): string {
  if (typeof hour !== 'number' || Number.isNaN(hour)) return fallback;
  const h = Math.max(0, Math.min(23, Math.floor(hour)));
  const m = minute === 30 ? 30 : 0;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function parseTimeToHourMin(timeStr: string): { hour: number; minute: 0 | 30 } {
  const [hRaw, mRaw] = String(timeStr || '14:00').split(':');
  const hour = Math.max(0, Math.min(23, Number(hRaw) || 0));
  const minute: 0 | 30 = Number(mRaw) >= 15 ? 30 : 0;
  return { hour, minute };
}

function CompactSwitch({
  checked,
  onChange,
  ariaLabel,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        checked ? 'bg-teal-600 dark:bg-teal-500' : 'bg-slate-300 dark:bg-[#2a2d36]'
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
          checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );
}

function InsetSwitchRow({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  return (
    <div
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`flex items-center justify-between gap-3 py-1 select-none ${
        disabled ? 'cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <div className="min-w-0 flex-1">
        <span className="block text-xs font-medium text-slate-900 dark:text-white leading-snug">
          {label}
        </span>
        {description && (
          <span className="block text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
            {description}
          </span>
        )}
      </div>
      <span onClick={(e) => e.stopPropagation()} className="shrink-0">
        <CompactSwitch
          checked={checked}
          onChange={onChange}
          ariaLabel={label}
          disabled={disabled}
        />
      </span>
    </div>
  );
}

function RowOrderButtons({
  index,
  total,
  label,
  disabled = false,
  onMove,
  upTooltip = 'Move up',
  downTooltip = 'Move down',
}: {
  index: number;
  total: number;
  label: string;
  disabled?: boolean;
  onMove: (dir: -1 | 1) => void;
  upTooltip?: string;
  downTooltip?: string;
}) {
  return (
    <div className="inline-flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        disabled={disabled || index <= 0}
        data-tahoe-tooltip={disabled || index <= 0 ? undefined : upTooltip}
        aria-label={`Move ${label} up`}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.blur();
          onMove(-1);
        }}
        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
      <button
        type="button"
        disabled={disabled || index >= total - 1}
        data-tahoe-tooltip={disabled || index >= total - 1 ? undefined : downTooltip}
        aria-label={`Move ${label} down`}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget.blur();
          onMove(1);
        }}
        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
      >
        <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />
      </button>
    </div>
  );
}

function EnableNoteRow({
  note,
  opsDestination,
  disabled,
  onToggle,
  onCustomize,
}: {
  note: FrontendSectionNoteConfig;
  opsDestination: string;
  disabled: boolean;
  onToggle: (next: boolean) => void;
  onCustomize?: () => void;
}) {
  return (
    <div className="space-y-1.5">
      <InsetSwitchRow
        disabled={disabled}
        checked={note.enabled}
        onChange={onToggle}
        label="Enable Notes"
        description={`${note.label} · Syncs to ${opsDestination}`}
      />
      {note.enabled && onCustomize && !disabled && (
        <button
          type="button"
          onClick={onCustomize}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
        >
          <MessageSquareText className="w-3 h-3 shrink-0" strokeWidth={1.75} />
          <span>Customize title &amp; placeholder in Design &amp; Preview →</span>
        </button>
      )}
    </div>
  );
}

function resolvePendingSectionId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const pending = window.sessionStorage.getItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
    if (!pending) return null;
    window.sessionStorage.removeItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
    const map: Record<string, string> = {
      tiers: 'section-function-groups',
      groups: 'section-function-groups',
      function_groups: 'section-function-groups',
      rsvp_meals: 'section-meals-drinks',
      meals: 'section-meals-drinks',
      rsvp: 'section-rsvp-questions',
      questions: 'section-rsvp-questions',
      support_privacy: 'section-travel-privacy',
      travel: 'section-travel-privacy',
      privacy: 'section-travel-privacy',
    };
    return map[pending] || null;
  } catch {
    return null;
  }
}

export function WeddingInviteConfigPanel({
  wedding,
  ceremonies,
  isReadOnly = false,
  isRefreshing = false,
  headerWidgetSlot = null,
  sharedPhoneStage = null,
  isFullHeightRightSlot = false,
  liveSyncEnabled,
  onToggleLiveSync,
  onRefresh,
  onNavigateSubTab,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const scrollPaneRef = useRef<HTMLDivElement | null>(null);
  const templateMenuRef = useRef<HTMLDivElement | null>(null);
  const dietQuickAddRef = useRef<HTMLDivElement | null>(null);
  const drinkQuickAddRef = useRef<HTMLDivElement | null>(null);
  const { pulsedId, pulseSection } = useSectionHighlightPulse();
  const [localLiveSync, setLocalLiveSync] = useState(true);
  const effectiveLiveSync = liveSyncEnabled ?? localLiveSync;
  const handleToggleLiveSync = useCallback(() => {
    if (onToggleLiveSync) {
      onToggleLiveSync();
    } else {
      setLocalLiveSync((prev) => !prev);
    }
  }, [onToggleLiveSync]);
  const [previewScrollRequest, setPreviewScrollRequest] = useState<{
    sectionId: string;
    targetKey?: FrontendGuestRsvpSectionKey;
    seq: number;
  } | null>(null);
  const lastManualSyncRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });
  const useEmbeddedSharedStage = Boolean(isFullHeightRightSlot && sharedPhoneStage);

  const [templateMenuOpen, setTemplateMenuOpen] = useState(false);
  const [openQuickAddMenu, setOpenQuickAddMenu] = useState<'meals' | 'drinks' | null>(null);
  const [collapsedCanvases, setCollapsedCanvases] = useState<
    Partial<Record<FrontendPlannerRsvpCanvasKey, boolean>>
  >({});
  const [draggingCanvasIdx, setDraggingCanvasIdx] = useState<number | null>(null);
  const [dragOverCanvasIdx, setDragOverCanvasIdx] = useState<number | null>(null);
  const [draggingGroupIdx, setDraggingGroupIdx] = useState<number | null>(null);
  const [dragOverGroupIdx, setDragOverGroupIdx] = useState<number | null>(null);
  const [dragAllowedDietKey, setDragAllowedDietKey] = useState<string | null>(null);
  const [draggingDietIdx, setDraggingDietIdx] = useState<number | null>(null);
  const [dragOverDietIdx, setDragOverDietIdx] = useState<number | null>(null);
  const [dragAllowedDrinkKey, setDragAllowedDrinkKey] = useState<string | null>(null);
  const [draggingDrinkIdx, setDraggingDrinkIdx] = useState<number | null>(null);
  const [dragOverDrinkIdx, setDragOverDrinkIdx] = useState<number | null>(null);
  const [customComposerOpen, setCustomComposerOpen] = useState(false);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );
  const hydratedWeddingIdRef = useRef<string | null>(null);

  const [deleteGroupTarget, setDeleteGroupTarget] = useState<{
    groupId: string;
    label: string;
    anchor: HTMLElement | null;
  } | null>(null);

  const buildInitialRsvpConfig = (wed: any) => {
    const resolvedNotes = resolveFrontendSectionNotes(wed?.rsvpConfig);
    return {
      ...(wed?.rsvpConfig || {}),
      askMeals: wed?.rsvpConfig?.askMeals !== false,
      mealQuestionLabel: String(
        wed?.rsvpConfig?.mealQuestionLabel || 'Meal & Dietary Preference'
      ),
      askFoodAllergies: resolvedNotes.meals.enabled,
      sectionNotes: resolvedNotes,
      guestSectionOrder: resolveFrontendGuestSectionOrder(wed?.rsvpConfig?.guestSectionOrder),
      lockRsvpAfterDeadline: Boolean(wed?.rsvpConfig?.lockRsvpAfterDeadline),
      collectDeclineBlessings: wed?.rsvpConfig?.collectDeclineBlessings !== false,
      livestreamUrl: String(wed?.rsvpConfig?.livestreamUrl || ''),
      giftRegistryUrl: String(wed?.rsvpConfig?.giftRegistryUrl || ''),
      allowMaybeRsvp: wed?.rsvpConfig?.allowMaybeRsvp !== false,
      allowPlusOneRequests: wed?.rsvpConfig?.allowPlusOneRequests !== false,
      askHotelStay: wed?.rsvpConfig?.askHotelStay !== false,
      askPickupNeed: wed?.rsvpConfig?.askPickupNeed !== false,
      allowTicketUploadInRsvp: wed?.rsvpConfig?.allowTicketUploadInRsvp !== false,
      requireIdProofForOutstation: Boolean(wed?.rsvpConfig?.requireIdProofForOutstation),
      hidePrivateVenuesUntilRsvp: Boolean(wed?.rsvpConfig?.hidePrivateVenuesUntilRsvp),
      hotelCheckoutNote: String(wed?.rsvpConfig?.hotelCheckoutNote || ''),
      dietaryOptions: hydrateDietaryOptions(wed?.rsvpConfig?.dietaryOptions),
      beverageConfig: {
        enabled: Boolean(wed?.rsvpConfig?.beverageConfig?.enabled),
        label: String(wed?.rsvpConfig?.beverageConfig?.label || 'Drinks & Bar Preference'),
        options: hydrateBeverageOptions(wed?.rsvpConfig?.beverageConfig?.options),
      },
      questions: hydrateUnifiedQuestions(wed?.rsvpConfig),
      giftPolicy: wed?.rsvpConfig?.giftPolicy || 'none',
      giftPolicyNote: String(wed?.rsvpConfig?.giftPolicyNote || ''),
    };
  };

  const [groups, setGroupsRaw] = useState<any[]>(() => readWeddingFunctionGroupsClient(wedding));
  const [plannerCanvasOrder, setPlannerCanvasOrderRaw] = useState<
    FrontendPlannerRsvpCanvasKey[]
  >(() => resolveFrontendPlannerCanvasOrder(wedding?.rsvpConfig?.plannerCanvasOrder));
  const [rsvpConfig, setRsvpConfigRaw] = useState<any>(() => buildInitialRsvpConfig(wedding));
  const [dietaryPreset, setDietaryPresetRaw] = useState<string>(wedding?.dietaryPreset || 'custom');
  const [helpdeskContacts, setHelpdeskContactsRaw] = useState<HelpdeskContactDraft[]>(() =>
    hydrateUnifiedHelpdesk(wedding)
  );
  const [checkInTime, setCheckInTimeRaw] = useState<string>(() =>
    formatHourMinToTime(
      wedding?.rsvpConfig?.hotelCheckInHour,
      wedding?.rsvpConfig?.hotelCheckInMinute,
      '14:00'
    )
  );
  const [checkOutTime, setCheckOutTimeRaw] = useState<string>(() =>
    formatHourMinToTime(
      wedding?.rsvpConfig?.hotelCheckOutHour,
      wedding?.rsvpConfig?.hotelCheckOutMinute,
      '11:00'
    )
  );
  const [maskSensitiveIds, setMaskSensitiveIdsRaw] = useState<boolean>(
    () => wedding?.maskSensitiveIds !== false
  );

  // Dirty-marking setters
  const setGroups: typeof setGroupsRaw = (u) => {
    setIsDirty(true);
    setGroupsRaw(u);
  };
  const setPlannerCanvasOrder: typeof setPlannerCanvasOrderRaw = (u) => {
    setIsDirty(true);
    setPlannerCanvasOrderRaw(u);
  };
  const setRsvpConfig: typeof setRsvpConfigRaw = (u) => {
    setIsDirty(true);
    setRsvpConfigRaw(u);
  };
  const setDietaryPreset: typeof setDietaryPresetRaw = (u) => {
    setIsDirty(true);
    setDietaryPresetRaw(u);
  };
  const setHelpdeskContacts: typeof setHelpdeskContactsRaw = (u) => {
    setIsDirty(true);
    setHelpdeskContactsRaw(u);
  };
  const setCheckInTime: typeof setCheckInTimeRaw = (u) => {
    setIsDirty(true);
    setCheckInTimeRaw(u);
  };
  const setCheckOutTime: typeof setCheckOutTimeRaw = (u) => {
    setIsDirty(true);
    setCheckOutTimeRaw(u);
  };
  const setMaskSensitiveIds: typeof setMaskSensitiveIdsRaw = (u) => {
    setIsDirty(true);
    setMaskSensitiveIdsRaw(u);
  };

  // Inline CRUD state: Meals & Drinks
  const [newDietLabel, setNewDietLabel] = useState('');
  const [editingDietKey, setEditingDietKey] = useState<string | null>(null);
  const [editingDietLabel, setEditingDietLabel] = useState('');
  const [newBeverageLabel, setNewBeverageLabel] = useState('');
  const [editingBeverageKey, setEditingBeverageKey] = useState<string | null>(null);
  const [editingBeverageLabel, setEditingBeverageLabel] = useState('');

  // Inline CRUD state: Helpdesk Contacts
  const [addingDesk, setAddingDesk] = useState(false);
  const [newDeskCategory, setNewDeskCategory] =
    useState<HelpdeskContactDraft['category']>('hotel_desk');
  const [newDeskLabel, setNewDeskLabel] = useState('');
  const [newDeskCoordinator, setNewDeskCoordinator] = useState('');
  const [newDeskPhone, setNewDeskPhone] = useState('');
  const [editingDeskId, setEditingDeskId] = useState<string | null>(null);

  const externalSyncKey = String(wedding?._id || '');
  useEffect(() => {
    if (!wedding?._id) return;
    const switchedWedding = hydratedWeddingIdRef.current !== externalSyncKey;
    if (!switchedWedding && isDirty) return;
    hydratedWeddingIdRef.current = externalSyncKey;
    setIsDirty(false);
    setGroupsRaw(readWeddingFunctionGroupsClient(wedding));
    setPlannerCanvasOrderRaw(
      resolveFrontendPlannerCanvasOrder(wedding?.rsvpConfig?.plannerCanvasOrder)
    );
    setRsvpConfigRaw(buildInitialRsvpConfig(wedding));
    setDietaryPresetRaw(wedding?.dietaryPreset || 'custom');
    setHelpdeskContactsRaw(hydrateUnifiedHelpdesk(wedding));
    setCheckInTimeRaw(
      formatHourMinToTime(
        wedding?.rsvpConfig?.hotelCheckInHour,
        wedding?.rsvpConfig?.hotelCheckInMinute,
        '14:00'
      )
    );
    setCheckOutTimeRaw(
      formatHourMinToTime(
        wedding?.rsvpConfig?.hotelCheckOutHour,
        wedding?.rsvpConfig?.hotelCheckOutMinute,
        '11:00'
      )
    );
    setMaskSensitiveIdsRaw(wedding?.maskSensitiveIds !== false);
    if (switchedWedding) {
      setNotice(null);
      setCustomComposerOpen(false);
      setTemplateMenuOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSyncKey]);

  useEffect(() => {
    if (!effectiveLiveSync) {
      setPreviewScrollRequest(null);
    }
  }, [effectiveLiveSync]);

  const requestPreviewJump = useCallback(
    (sectionId: string, targetKey?: FrontendGuestRsvpSectionKey) => {
      if (!effectiveLiveSync) return;
      const dedupKey = `${sectionId}:${targetKey || ''}`;
      const now = Date.now();
      if (
        lastManualSyncRef.current.key === dedupKey &&
        now - lastManualSyncRef.current.at < 140
      ) {
        return;
      }
      lastManualSyncRef.current = { key: dedupKey, at: now };
      setPreviewScrollRequest((prev) => ({
        sectionId,
        ...(targetKey ? { targetKey } : {}),
        seq: (prev?.seq || 0) + 1,
      }));
    },
    [effectiveLiveSync]
  );

  const jumpToSection = useCallback(
    (sectionId: string) => {
      pulseSection(sectionId);
      requestPreviewJump(sectionId);
      const target = document.getElementById(sectionId);
      const container = scrollPaneRef.current;
      if (target && container && container.scrollHeight > container.clientHeight + 8) {
        const elRect = target.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        const top = Math.max(0, elRect.top - cRect.top + container.scrollTop - 10);
        container.scrollTo({ top, behavior: 'smooth' });
      } else {
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pulseSection, requestPreviewJump]
  );

  useEffect(() => {
    const pendingId = resolvePendingSectionId();
    if (!pendingId) return;
    const timer = window.setTimeout(() => jumpToSection(pendingId), 120);
    return () => window.clearTimeout(timer);
  }, [externalSyncKey, jumpToSection]);

  // Dismiss Quick Menu Template & Quick Add popovers on outside click / Escape
  useEffect(() => {
    if (!templateMenuOpen && !openQuickAddMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (templateMenuOpen && !templateMenuRef.current?.contains(target)) {
        setTemplateMenuOpen(false);
      }
      if (
        openQuickAddMenu === 'meals' &&
        !dietQuickAddRef.current?.contains(target)
      ) {
        setOpenQuickAddMenu(null);
      }
      if (
        openQuickAddMenu === 'drinks' &&
        !drinkQuickAddRef.current?.contains(target)
      ) {
        setOpenQuickAddMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setTemplateMenuOpen(false);
        setOpenQuickAddMenu(null);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [templateMenuOpen, openQuickAddMenu]);

  const sectionNotes: Record<FrontendSectionNoteKey, FrontendSectionNoteConfig> = useMemo(
    () => resolveFrontendSectionNotes(rsvpConfig),
    [rsvpConfig]
  );

  const toggleSectionNote = (key: FrontendSectionNoteKey, enabled: boolean) => {
    setRsvpConfig((prev: any) => {
      const currentNotes = resolveFrontendSectionNotes(prev);
      const nextNotes = {
        ...currentNotes,
        [key]: { ...currentNotes[key], enabled },
      };
      return {
        ...prev,
        sectionNotes: nextNotes,
        ...(key === 'meals' ? { askFoodAllergies: enabled } : {}),
      };
    });
  };

  const applyStarterPreset = (preset: (typeof UNIFIED_STARTER_PRESETS)[number]) => {
    setDietaryPreset(preset.dietaryPresetValue);
    setEditingDietKey(null);
    setEditingBeverageKey(null);
    setTemplateMenuOpen(false);
    setRsvpConfig((prev: any) => {
      const existingDrinks = Array.isArray(prev?.beverageConfig?.options)
        ? prev.beverageConfig.options
        : [];
      const preservedOrSeededDrinks =
        existingDrinks.length > 0
          ? hydrateBeverageOptions(existingDrinks)
          : DEFAULT_DRINK_PREVIEW_OPTIONS.map((o) => ({ ...o }));
      return {
        ...prev,
        askMeals: true,
        presetSource: preset.key,
        dietaryOptions: preset.dietaryOptions.map((o) => ({ ...o })),
        beverageConfig: {
          enabled: preset.beverageEnabled,
          label: prev?.beverageConfig?.label || 'Drinks & Bar Preference',
          // Keep existing drink options intact when dry template turns Drinks OFF (never blank out card)
          options: preset.beverageEnabled
            ? hydrateBeverageOptions(
                preset.beverageOptions && preset.beverageOptions.length > 0
                  ? preset.beverageOptions
                  : preservedOrSeededDrinks
              )
            : preservedOrSeededDrinks,
        },
      };
    });
  };

  const addDietaryOption = (rawLabel: string, explicitNonVeg?: boolean) => {
    const clean = normalizeMenuOptionLabel(rawLabel);
    if (!clean) return;
    const list = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
    if (list.some((d) => d.label.trim().toLowerCase() === clean.toLowerCase())) return;
    const baseKey = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    let key = baseKey || `meal_${list.length + 1}`;
    let n = 2;
    while (list.some((d) => d.key === key)) key = `${baseKey}_${n++}`;
    const isNonVeg =
      explicitNonVeg !== undefined
        ? explicitNonVeg
        : /\b(non[- ]?veg|halal|chicken|mutton|fish|egg|meat|seafood)\b/i.test(clean);
    setRsvpConfig((prev: any) => ({
      ...prev,
      presetSource: 'custom',
      dietaryOptions: [
        ...list,
        { key, label: clean, enabled: true, isNonVeg, sortOrder: list.length + 1 },
      ],
    }));
    setNewDietLabel('');
  };

  const addBeverageOption = (rawLabel: string) => {
    const clean = normalizeMenuOptionLabel(rawLabel);
    if (!clean) return;
    const list = hydrateBeverageOptions(rsvpConfig?.beverageConfig?.options);
    if (list.some((d) => d.label.trim().toLowerCase() === clean.toLowerCase())) return;
    const baseKey = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    let key = baseKey || `drink_${list.length + 1}`;
    let n = 2;
    while (list.some((d) => d.key === key)) key = `${baseKey}_${n++}`;
    setRsvpConfig((prev: any) => ({
      ...prev,
      presetSource: 'custom',
      beverageConfig: {
        ...(prev?.beverageConfig || { enabled: true, label: 'Drinks & Bar Preference' }),
        enabled: true,
        options: [...list, { key, label: clean, enabled: true }],
      },
    }));
    setNewBeverageLabel('');
  };

  const isStandardCareEnabled = (matchKeys: string[]) => {
    const qList: HospQuestionDraft[] = Array.isArray(rsvpConfig?.questions)
      ? rsvpConfig.questions
      : [];
    return qList.some((q) => matchKeys.includes(q.key) && q.enabled !== false);
  };

  const toggleStandardCare = (
    presetKey: 'wheelchair_assist' | 'baby_crib' | 'sangeet_dance' | 'song_request',
    matchKeys: string[],
    nextEnabled: boolean
  ) => {
    setRsvpConfig((prev: any) => {
      const qList: HospQuestionDraft[] = Array.isArray(prev?.questions) ? [...prev.questions] : [];
      const foundIdx = qList.findIndex((q) => matchKeys.includes(q.key));
      if (foundIdx >= 0) {
        qList[foundIdx] = { ...qList[foundIdx], enabled: nextEnabled };
      } else if (nextEnabled) {
        const preset = QUESTION_PRESET_LIBRARY.find((p) => p.key === presetKey);
        if (preset) {
          qList.push({
            ...preset.question,
            enabled: true,
            sortOrder: qList.length + 1,
          });
        }
      }
      return {
        ...prev,
        questions: qList,
      };
    });
  };

  const addFunctionGroup = () => {
    const allCeremonyIds = (ceremonies || []).map((c: any) => String(c._id));
    setGroups((prev) => [
      ...prev,
      {
        groupId: `fg_${Date.now().toString(36)}`,
        label: `Group ${prev.length + 1}`,
        ceremonyIds: allCeremonyIds,
        defaultInviteScope: 'sahparivar',
        defaultSeatCap: 6,
        questionVisibility: {
          showStayNeeded: true,
          showTravelArrival: true,
          showAccessibility: true,
        },
        sortOrder: prev.length + 1,
      },
    ]);
  };

  const duplicateFunctionGroup = (g: any) => {
    setGroups((prev) => [
      ...prev,
      {
        ...g,
        groupId: `fg_${Date.now().toString(36)}`,
        label: `${g.label || 'Group'} Copy`,
        ceremonyIds: Array.isArray(g.ceremonyIds) ? [...g.ceremonyIds] : [],
        questionVisibility: {
          showStayNeeded: g.questionVisibility?.showStayNeeded !== false,
          showTravelArrival: g.questionVisibility?.showTravelArrival !== false,
          showAccessibility: g.questionVisibility?.showAccessibility !== false,
        },
        sortOrder: prev.length + 1,
      },
    ]);
  };

  const addHelpdeskRow = () => {
    const cleanPhone = newDeskPhone.trim();
    if (!cleanPhone) return;
    const label = newDeskLabel.trim() || DESK_CATEGORY_LABELS[newDeskCategory];
    const contactName = newDeskCoordinator.trim() || label;
    setHelpdeskContacts((prev) => [
      ...prev,
      {
        contactId: `hd_${Date.now().toString(36)}`,
        category: newDeskCategory,
        label,
        contactName,
        phoneE164: cleanPhone,
        enabled: true,
      },
    ]);
    setNewDeskLabel('');
    setNewDeskCoordinator('');
    setNewDeskPhone('');
    setAddingDesk(false);
  };

  const livestreamUrlValid = isSafeHttpUrlOrEmpty(rsvpConfig?.livestreamUrl);
  const giftRegistryUrlValid =
    rsvpConfig?.giftPolicy !== 'registry' || isSafeHttpUrlOrEmpty(rsvpConfig?.giftRegistryUrl);

  const handleSaveAll = async () => {
    if (isReadOnly) return;
    if (!livestreamUrlValid) {
      jumpToSection('section-rsvp-questions');
      setNotice({
        text: 'Livestream URL must start with https:// or http://.',
        tone: 'error',
      });
      return;
    }
    if (!giftRegistryUrlValid) {
      jumpToSection('section-rsvp-questions');
      setNotice({
        text: 'Gift registry URL must start with https:// or http://.',
        tone: 'error',
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const ci = parseTimeToHourMin(checkInTime);
      const co = parseTimeToHourMin(checkOutTime);
      const finalDietary = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
      const finalBeverageOpts = hydrateBeverageOptions(rsvpConfig?.beverageConfig?.options);
      const finalNotes = resolveFrontendSectionNotes(rsvpConfig);
      const qList: HospQuestionDraft[] = Array.isArray(rsvpConfig?.questions)
        ? rsvpConfig.questions
        : [];
      const hasEnabledKey = (keys: string[]) =>
        qList.some((q) => keys.includes(q.key) && q.enabled !== false);

      const cleanedRsvpConfig = {
        presetSource: rsvpConfig?.presetSource || 'custom',
        rsvpDeadline: rsvpConfig?.rsvpDeadline || null,
        lockRsvpAfterDeadline: Boolean(rsvpConfig?.lockRsvpAfterDeadline),
        askMeals: rsvpConfig?.askMeals !== false,
        mealQuestionLabel:
          normalizeMenuOptionLabel(rsvpConfig?.mealQuestionLabel || '') ||
          'Meal & Dietary Preference',
        askFoodAllergies: finalNotes.meals.enabled,
        sectionNotes: finalNotes,
        plannerCanvasOrder: resolveFrontendPlannerCanvasOrder(plannerCanvasOrder),
        guestSectionOrder: resolveFrontendGuestSectionOrder(rsvpConfig?.guestSectionOrder),
        dietaryOptions: finalDietary,
        mealTags: finalDietary.filter((d) => d.enabled !== false).map((d) => d.label),
        beverageConfig: {
          enabled: Boolean(rsvpConfig?.beverageConfig?.enabled),
          label:
            normalizeMenuOptionLabel(rsvpConfig?.beverageConfig?.label || '') ||
            'Drinks & Bar Preference',
          options: finalBeverageOpts,
        },
        questions: qList,
        wheelchairToggleEnabled: hasEnabledKey(['wheelchair_assist', 'wheelchair_need']),
        cribToggleEnabled: hasEnabledKey(['baby_crib', 'crib_need', 'high_chair']),
        allowDanceOptIn: hasEnabledKey(['sangeet_dance']),
        songRequestEnabled: hasEnabledKey(['song_request']),
        allowMaybeRsvp: rsvpConfig?.allowMaybeRsvp !== false,
        allowPlusOneRequests: rsvpConfig?.allowPlusOneRequests !== false,
        collectDeclineBlessings: rsvpConfig?.collectDeclineBlessings !== false,
        livestreamUrl: String(rsvpConfig?.livestreamUrl || '').trim(),
        giftPolicy: rsvpConfig?.giftPolicy || 'none',
        giftPolicyNote: String(rsvpConfig?.giftPolicyNote || '').trim(),
        giftRegistryUrl: String(rsvpConfig?.giftRegistryUrl || '').trim(),
        requireIdProofForOutstation: Boolean(rsvpConfig?.requireIdProofForOutstation),
        hidePrivateVenuesUntilRsvp: Boolean(rsvpConfig?.hidePrivateVenuesUntilRsvp),
        hotelCheckInHour: ci.hour,
        hotelCheckInMinute: ci.minute,
        hotelCheckOutHour: co.hour,
        hotelCheckOutMinute: co.minute,
        hotelCheckoutNote: String(rsvpConfig?.hotelCheckoutNote || '').trim(),
        askHotelStay: rsvpConfig?.askHotelStay !== false,
        askPickupNeed: rsvpConfig?.askPickupNeed !== false,
        allowTicketUploadInRsvp: rsvpConfig?.allowTicketUploadInRsvp !== false,
      };

      const clampedGroups = groups.map((t, idx) => ({
        groupId: String(t.groupId || t.tierId || `fg_${idx + 1}`).trim(),
        label: String(t.label || `Group ${idx + 1}`).trim(),
        ceremonyIds: Array.isArray(t.ceremonyIds) ? t.ceremonyIds.map(String) : [],
        defaultInviteScope: t.defaultInviteScope || 'sahparivar',
        defaultSeatCap:
          t.defaultInviteScope === 'individual'
            ? 1
            : t.defaultInviteScope === 'couple'
            ? 2
            : Math.min(30, Math.max(1, Number(t.defaultSeatCap) || 6)),
        questionVisibility: {
          showStayNeeded: t.questionVisibility?.showStayNeeded !== false,
          showTravelArrival: t.questionVisibility?.showTravelArrival !== false,
          showAccessibility: t.questionVisibility?.showAccessibility !== false,
        },
        sortOrder: idx + 1,
      }));

      const firstActivePhoneByCat = (cat: HelpdeskContactDraft['category']) =>
        helpdeskContacts.find((c) => c.enabled !== false && c.category === cat)?.phoneE164?.trim() ||
        null;
      const hospitalityDirectory = {
        hotelDeskPhone: firstActivePhoneByCat('hotel_desk'),
        transportDeskPhone: firstActivePhoneByCat('transport'),
        medicalDeskPhone: firstActivePhoneByCat('medical_wheelchair'),
        plannerConciergePhone: firstActivePhoneByCat('planner_desk'),
      };

      const sanitizedContacts = helpdeskContacts
        .filter((c) => String(c.phoneE164 || '').trim().length >= 7)
        .map((c, idx) => ({
          contactId: c.contactId || `hd_${idx + 1}`,
          category: c.category,
          label: c.label.trim() || DESK_CATEGORY_LABELS[c.category],
          contactName: c.contactName.trim() || c.label.trim() || DESK_CATEGORY_LABELS[c.category],
          phoneE164: c.phoneE164.trim(),
          ...(c.deskLocation ? { deskLocation: c.deskLocation.trim() } : {}),
          ...(c.notes ? { notes: c.notes.trim() } : {}),
          enabled: c.enabled !== false,
        }));

      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            functionGroups: clampedGroups,
            rsvpConfig: cleanedRsvpConfig,
            hospitalityDirectory,
            helpdeskContacts: sanitizedContacts,
            maskSensitiveIds,
          }),
        }
      );

      let presetSyncWarning = '';
      try {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}`, {
          method: 'PATCH',
          body: JSON.stringify({ dietaryPreset }),
        });
      } catch (presetErr: any) {
        presetSyncWarning =
          presetErr?.message || 'Could not sync dietary preset tag on wedding summary.';
      }

      setIsDirty(false);
      setNotice({
        text: presetSyncWarning
          ? `Configuration saved. Note: ${presetSyncWarning}`
          : 'Saved RSVP & Rules configuration.',
        tone: presetSyncWarning ? 'info' : 'success',
      });
      await onSaved();
    } catch (err: any) {
      setNotice({
        text: err?.message || 'Unable to save wedding configuration.',
        tone: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const dietaryList = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
  const beverageOptions = hydrateBeverageOptions(rsvpConfig?.beverageConfig?.options);
  const guestSectionOrder = useMemo(
    () => resolveFrontendGuestSectionOrder(rsvpConfig?.guestSectionOrder),
    [rsvpConfig?.guestSectionOrder]
  );
  const areAllCanvasesCollapsed = useMemo(
    () => plannerCanvasOrder.every((key) => Boolean(collapsedCanvases[key])),
    [plannerCanvasOrder, collapsedCanvases]
  );
  const scrollRailSections: WeddingScrollRailSection[] = useMemo(
    () =>
      plannerCanvasOrder.map((key, idx) => ({
        id: PLANNER_CANVAS_META[key].id,
        indexLabel: String(idx + 1).padStart(2, '0'),
        title: PLANNER_CANVAS_META[key].title,
        tier: 'major' as const,
      })),
    [plannerCanvasOrder]
  );

  // Main canvas reorder is purely for planner convenience; NEVER alters live phone/guest order.
  const plannerCanvasOrderRef = useRef<FrontendPlannerRsvpCanvasKey[]>(plannerCanvasOrder);
  plannerCanvasOrderRef.current = plannerCanvasOrder;
  const pendingCanvasFollowIdRef = useRef<string | null>(null);

  useEffect(() => {
    const targetId = pendingCanvasFollowIdRef.current;
    if (!targetId) return;
    pendingCanvasFollowIdRef.current = null;
    pulseSection(targetId);
    if (typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => {
      const container = scrollPaneRef.current;
      const el = document.getElementById(targetId);
      if (!container || !el) return;
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      if (maxScroll <= 0) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      // Only scroll if moved card ended up clipped outside comfortable viewport bounds.
      if (eRect.top >= cRect.top + 4 && eRect.top <= cRect.bottom - 56) return;
      const nextTop = Math.min(
        maxScroll,
        Math.max(0, eRect.top - cRect.top + container.scrollTop - 10)
      );
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.scrollTo({
        top: nextTop,
        behavior: reduced ? 'auto' : 'smooth',
      });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [plannerCanvasOrder, pulseSection]);

  const toggleCanvasCollapsed = useCallback((canvasKey: FrontendPlannerRsvpCanvasKey) => {
    setCollapsedCanvases((prev) => ({
      ...prev,
      [canvasKey]: !prev[canvasKey],
    }));
  }, []);

  const movePlannerCanvas = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (isReadOnly) return;
      const curCanvas = resolveFrontendPlannerCanvasOrder(plannerCanvasOrderRef.current);
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= curCanvas.length ||
        toIndex >= curCanvas.length
      ) {
        return;
      }
      const movedKey = curCanvas[fromIndex];
      const next = reorderListItems(curCanvas, fromIndex, toIndex);
      plannerCanvasOrderRef.current = next;
      pendingCanvasFollowIdRef.current = PLANNER_CANVAS_META[movedKey]?.id || null;
      setPlannerCanvasOrder(next);
    },
    [isReadOnly]
  );

  const handleReorderGuestSections = useCallback(
    (nextGuestOrder: FrontendGuestRsvpSectionKey[]) => {
      if (isReadOnly) return;
      setRsvpConfig((prev: any) => ({
        ...prev,
        guestSectionOrder: resolveFrontendGuestSectionOrder(nextGuestOrder),
      }));
    },
    [isReadOnly]
  );

  const handleResetGuestOrder = useCallback(() => {
    if (isReadOnly) return;
    setRsvpConfig((prev: any) => ({
      ...prev,
      guestSectionOrder: [...DEFAULT_FRONTEND_GUEST_SECTION_ORDER],
    }));
  }, [isReadOnly]);

  const moveDietaryOption = (fromIdx: number, toIdx: number) => {
    const moved = reorderListItems(dietaryList, fromIdx, toIdx).map((d, idx) => ({
      ...d,
      sortOrder: idx + 1,
    }));
    setRsvpConfig((prev: any) => ({
      ...prev,
      presetSource: 'custom',
      dietaryOptions: moved,
    }));
  };

  const moveBeverageOption = (fromIdx: number, toIdx: number) => {
    const moved = reorderListItems(beverageOptions, fromIdx, toIdx);
    setRsvpConfig((prev: any) => ({
      ...prev,
      presetSource: 'custom',
      beverageConfig: {
        ...prev.beverageConfig,
        options: moved,
      },
    }));
  };

  const moveFunctionGroup = (fromIdx: number, toIdx: number) => {
    setGroups((prev) =>
      reorderListItems(prev, fromIdx, toIdx).map((row, idx) => ({
        ...row,
        sortOrder: idx + 1,
      }))
    );
  };
  const beverageEnabled = Boolean(rsvpConfig?.beverageConfig?.enabled);
  const askMealsEnabled = rsvpConfig?.askMeals !== false;
  const askHotelStayEnabled = rsvpConfig?.askHotelStay !== false;
  const askPickupEnabled = rsvpConfig?.askPickupNeed !== false;
  const idProofEnabled = Boolean(rsvpConfig?.requireIdProofForOutstation);
  const hasDeadline = Boolean(String(rsvpConfig?.rsvpDeadline || '').trim());

  const { customQuestionCount, enabledCustomQuestionCount } = useMemo(() => {
    const qList: HospQuestionDraft[] = Array.isArray(rsvpConfig?.questions)
      ? rsvpConfig.questions
      : [];
    const customList = qList.filter(
      (q) =>
        q.key !== 'stay_needed' &&
        q.key !== 'arrival_travel' &&
        !STANDARD_CARE_ENGAGEMENT_KEYS.has(q.key)
    );
    return {
      customQuestionCount: customList.length,
      enabledCustomQuestionCount: customList.filter((q) => q.enabled !== false).length,
    };
  }, [rsvpConfig?.questions]);

  const hasActiveCustomQuestions = customComposerOpen || enabledCustomQuestionCount > 0;

  const presentDietTags = new Set(dietaryList.flatMap((d) => getCanonicalDietTags(d.label)));
  const visibleDietQuickChips = QUICK_DIET_SUGGESTIONS.filter(
    (s) => !getCanonicalDietTags(s.label).some((tag) => presentDietTags.has(tag))
  );
  const presentDrinkTags = new Set(beverageOptions.flatMap((d) => getCanonicalDrinkTags(d.label)));
  const visibleDrinkQuickChips = QUICK_DRINK_SUGGESTIONS.filter(
    (label) => !getCanonicalDrinkTags(label).some((tag) => presentDrinkTags.has(tag))
  );

  const isPresetActive = (preset: (typeof UNIFIED_STARTER_PRESETS)[number]) => {
    if (rsvpConfig?.presetSource) {
      return rsvpConfig.presetSource === preset.key;
    }
    return (
      (preset.key === 'pure_veg' && dietaryPreset === 'pure_veg') ||
      (preset.key === 'jain_satvik' && dietaryPreset === 'jain') ||
      (preset.key === 'cocktail_bar' && dietaryPreset === 'non_veg_bar')
    );
  };

  const activePreset = UNIFIED_STARTER_PRESETS.find((p) => isPresetActive(p)) || null;

  // Live unsaved wedding draft fed straight into the iPhone 18 Pro RSVP preview.
  const previewWedding = useMemo(() => {
    const ci = parseTimeToHourMin(checkInTime);
    const co = parseTimeToHourMin(checkOutTime);
    const resolvedDietary = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
    const resolvedBeverages = hydrateBeverageOptions(rsvpConfig?.beverageConfig?.options);
    const resolvedNotes = resolveFrontendSectionNotes(rsvpConfig);
    const qList: HospQuestionDraft[] = Array.isArray(rsvpConfig?.questions)
      ? rsvpConfig.questions
      : [];
    const hasEnabledKey = (keys: string[]) =>
      qList.some((q) => keys.includes(q.key) && q.enabled !== false);
    const firstActivePhoneByCat = (cat: HelpdeskContactDraft['category']) =>
      helpdeskContacts.find((c) => c.enabled !== false && c.category === cat)?.phoneE164?.trim() ||
      null;
    const activeContacts = helpdeskContacts
      .filter((c) => c.enabled !== false && String(c.phoneE164 || '').trim().length >= 3)
      .map((c, idx) => ({
        contactId: c.contactId || `hd_${idx + 1}`,
        category: c.category,
        label: c.label.trim() || DESK_CATEGORY_LABELS[c.category],
        contactName: c.contactName.trim() || c.label.trim() || DESK_CATEGORY_LABELS[c.category],
        phoneE164: c.phoneE164.trim(),
        enabled: true,
      }));
    const clampedGroups = groups.map((t, idx) => ({
      ...t,
      groupId: String(t.groupId || t.tierId || `fg_${idx + 1}`).trim(),
      label: String(t.label || `Group ${idx + 1}`).trim(),
      ceremonyIds: Array.isArray(t.ceremonyIds) ? t.ceremonyIds.map(String) : [],
      defaultInviteScope: t.defaultInviteScope || 'sahparivar',
      questionVisibility: {
        showStayNeeded: t.questionVisibility?.showStayNeeded !== false,
        showTravelArrival: t.questionVisibility?.showTravelArrival !== false,
        showAccessibility: t.questionVisibility?.showAccessibility !== false,
      },
    }));

    return {
      ...wedding,
      dietaryPreset,
      maskSensitiveIds,
      functionGroups: clampedGroups,
      inviteTiers: clampedGroups,
      helpdeskContacts: activeContacts,
      hospitalityDirectory: {
        ...(wedding?.hospitalityDirectory || {}),
        hotelDeskPhone: firstActivePhoneByCat('hotel_desk'),
        transportDeskPhone: firstActivePhoneByCat('transport'),
        medicalDeskPhone: firstActivePhoneByCat('medical_wheelchair'),
        plannerConciergePhone: firstActivePhoneByCat('planner_desk'),
      },
      rsvpConfig: {
        ...(wedding?.rsvpConfig || {}),
        ...rsvpConfig,
        askMeals: rsvpConfig?.askMeals !== false,
        mealQuestionLabel:
          normalizeMenuOptionLabel(rsvpConfig?.mealQuestionLabel || '') ||
          'Meal & Dietary Preference',
        askFoodAllergies: resolvedNotes.meals.enabled,
        sectionNotes: resolvedNotes,
        guestSectionOrder,
        dietaryOptions: resolvedDietary,
        mealTags: resolvedDietary.filter((d) => d.enabled !== false).map((d) => d.label),
        beverageConfig: {
          enabled: Boolean(rsvpConfig?.beverageConfig?.enabled),
          label:
            normalizeMenuOptionLabel(rsvpConfig?.beverageConfig?.label || '') ||
            'Drinks & Bar Preference',
          options: resolvedBeverages,
        },
        questions: qList,
        wheelchairToggleEnabled: hasEnabledKey(['wheelchair_assist', 'wheelchair_need']),
        cribToggleEnabled: hasEnabledKey(['baby_crib', 'crib_need', 'high_chair']),
        allowDanceOptIn: hasEnabledKey(['sangeet_dance']),
        songRequestEnabled: hasEnabledKey(['song_request']),
        allowMaybeRsvp: rsvpConfig?.allowMaybeRsvp !== false,
        allowPlusOneRequests: rsvpConfig?.allowPlusOneRequests !== false,
        collectDeclineBlessings: rsvpConfig?.collectDeclineBlessings !== false,
        livestreamUrl: String(rsvpConfig?.livestreamUrl || '').trim(),
        giftPolicy: rsvpConfig?.giftPolicy || 'none',
        giftPolicyNote: String(rsvpConfig?.giftPolicyNote || '').trim(),
        giftRegistryUrl: String(rsvpConfig?.giftRegistryUrl || '').trim(),
        requireIdProofForOutstation: Boolean(rsvpConfig?.requireIdProofForOutstation),
        hidePrivateVenuesUntilRsvp: Boolean(rsvpConfig?.hidePrivateVenuesUntilRsvp),
        hotelCheckInHour: ci.hour,
        hotelCheckInMinute: ci.minute,
        hotelCheckOutHour: co.hour,
        hotelCheckOutMinute: co.minute,
        hotelCheckoutNote: String(rsvpConfig?.hotelCheckoutNote || '').trim(),
        askHotelStay: rsvpConfig?.askHotelStay !== false,
        askPickupNeed: rsvpConfig?.askPickupNeed !== false,
        allowTicketUploadInRsvp: rsvpConfig?.allowTicketUploadInRsvp !== false,
      },
    };
  }, [
    wedding,
    dietaryPreset,
    maskSensitiveIds,
    groups,
    helpdeskContacts,
    rsvpConfig,
    checkInTime,
    checkOutTime,
  ]);

  const headerActions = (
    <div className="flex items-center justify-end gap-2 shrink-0 flex-wrap">
      {isDirty && (
        <span className="h-7 px-2.5 rounded-lg bg-amber-500/12 border border-amber-500/25 text-[11px] font-semibold text-amber-800 dark:text-amber-200 inline-flex items-center whitespace-nowrap">
          Unsaved changes
        </span>
      )}
      {onRefresh && (
        <button
          type="button"
          aria-label="Reload configuration"
          data-tahoe-tooltip="Refresh"
          onClick={async () => {
            setLocalRefreshing(true);
            try {
              await Promise.resolve(onRefresh());
            } finally {
              setLocalRefreshing(false);
            }
          }}
          className="tahoe-touch-target relative h-9 w-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${
              isRefreshing || localRefreshing ? 'animate-spin motion-reduce:animate-none' : ''
            }`}
            strokeWidth={1.75}
          />
        </button>
      )}
      <button
        type="button"
        disabled={isReadOnly || saving}
        data-wedding-mutating="true"
        onClick={() => void handleSaveAll()}
        className="tahoe-touch-target relative h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap transition-colors motion-reduce:transition-none shrink-0"
      >
        <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
        <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
      </button>
    </div>
  );

  const canvasClass = (id: string) =>
    `${OUTER_CANVAS_CLASS} transition-shadow ${
      pulsedId === id
        ? '!border-zinc-950/55 dark:!border-white/56 bg-white dark:bg-[#202227] shadow-[inset_0_0_0_0.25px_rgba(9,9,11,0.2),0_8px_20px_-10px_rgba(9,9,11,0.16)] dark:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(0,0,0,0.65)]'
        : ''
    }`;

  const wrapCanvasShell = (
    canvasKey: FrontendPlannerRsvpCanvasKey,
    canvasIdx: number,
    isCollapsed: boolean,
    body: React.ReactNode
  ) => {
    const meta = PLANNER_CANVAS_META[canvasKey];
    const isDragging = draggingCanvasIdx === canvasIdx;
    const isDragTarget =
      dragOverCanvasIdx === canvasIdx &&
      draggingCanvasIdx !== null &&
      draggingCanvasIdx !== canvasIdx;
    return (
      <section
        key={meta.id}
        id={meta.id}
        data-rsvp-canvas-id={meta.id}
        data-rsvp-preview-target={meta.defaultPreviewTarget}
        onDragOver={(e) => {
          if (isReadOnly || draggingCanvasIdx === null) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          if (dragOverCanvasIdx !== canvasIdx) setDragOverCanvasIdx(canvasIdx);
        }}
        onDrop={(e) => {
          if (isReadOnly || draggingCanvasIdx === null) return;
          e.preventDefault();
          if (draggingCanvasIdx !== canvasIdx) {
            movePlannerCanvas(draggingCanvasIdx, canvasIdx);
          }
          setDraggingCanvasIdx(null);
          setDragOverCanvasIdx(null);
        }}
        onDragEnd={() => {
          setDraggingCanvasIdx(null);
          setDragOverCanvasIdx(null);
        }}
        style={{ overflowAnchor: 'none' }}
        className={`${canvasClass(meta.id)} transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${
          isDragging ? 'opacity-50' : ''
        } ${isDragTarget ? 'border-zinc-950/55 dark:border-white/56 ring-1 ring-zinc-950/20 dark:ring-white/25' : ''}`}
      >
        <div className={isCollapsed ? '' : 'space-y-2'}>{body}</div>
      </section>
    );
  };

  const renderCanvasGrip = (
    canvasKey: FrontendPlannerRsvpCanvasKey,
    canvasIdx: number,
    title: string
  ) =>
    !isReadOnly ? (
      <span
        role="button"
        tabIndex={0}
        draggable
        data-no-preview-jump="true"
        data-tahoe-tooltip="Drag to reorder section (or press ↑ / ↓)"
        aria-label={`Reorder ${title}. Drag or press Up and Down arrows.`}
        onMouseDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            movePlannerCanvas(canvasIdx, canvasIdx - 1);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            movePlannerCanvas(canvasIdx, canvasIdx + 1);
          }
        }}
        onDragStart={(e) => {
          e.stopPropagation();
          const card = e.currentTarget.closest('section');
          if (card && e.dataTransfer.setDragImage) {
            const rect = card.getBoundingClientRect();
            const offsetX = Math.max(12, Math.min(48, e.clientX - rect.left));
            const offsetY = Math.max(12, Math.min(36, e.clientY - rect.top));
            e.dataTransfer.setDragImage(card, offsetX, offsetY);
          }
          setDraggingCanvasIdx(canvasIdx);
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(canvasIdx));
        }}
        onDragEnd={() => {
          setDraggingCanvasIdx(null);
          setDragOverCanvasIdx(null);
        }}
        className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0 select-none inline-flex items-center p-0.5 -m-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/45"
      >
        <GripVertical className="w-4 h-4" strokeWidth={1.75} />
      </span>
    ) : null;

  const renderCanvasCard = (canvasKey: FrontendPlannerRsvpCanvasKey, canvasIdx: number) => {
    const meta = PLANNER_CANVAS_META[canvasKey];
    const isCollapsed = Boolean(collapsedCanvases[canvasKey]);
    const collapseBtn = (
      <button
        type="button"
        data-no-preview-jump="true"
        aria-expanded={!isCollapsed}
        aria-label={isCollapsed ? `Expand ${meta.title}` : `Collapse ${meta.title}`}
        data-tahoe-tooltip={isCollapsed ? 'Expand section' : 'Collapse section'}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          toggleCanvasCollapsed(canvasKey);
        }}
        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
      >
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 motion-reduce:transition-none ${
            isCollapsed ? '' : 'rotate-180'
          }`}
          strokeWidth={1.75}
        />
      </button>
    );

    if (canvasKey === 'meals_drinks') {
      return wrapCanvasShell(
        canvasKey,
        canvasIdx,
        isCollapsed,
        <>
          {/* Outer Canvas Header: Grip + Title + Quick Menu Template + Collapse */}
          <div className="flex items-start justify-between gap-2 px-0.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
              {renderCanvasGrip(canvasKey, canvasIdx, meta.title)}
              <div className="flex items-center gap-2 cursor-pointer group">
                <Utensils
                  className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                  strokeWidth={1.75}
                />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors motion-reduce:transition-none">
                  Meals &amp; Drinks
                </h3>
              </div>

              <div ref={templateMenuRef} className="relative">
                <button
                  type="button"
                  disabled={isReadOnly}
                  aria-haspopup="menu"
                  aria-expanded={templateMenuOpen}
                  onClick={() => setTemplateMenuOpen((v) => !v)}
                  className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50/80 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#22242c] text-xs font-medium text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors motion-reduce:transition-none"
                >
                  <span>
                    {activePreset ? `Template: ${activePreset.label}` : 'Quick menu template'}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-500 transition-transform motion-reduce:transition-none ${
                      templateMenuOpen ? 'rotate-180' : ''
                    }`}
                    strokeWidth={1.75}
                  />
                </button>

                {templateMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Quick menu templates"
                    className="absolute left-0 top-full mt-1 z-40 w-[min(300px,calc(100vw-3rem))] rounded-2xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.5)] p-1.5 space-y-0.5"
                  >
                    <p className="px-2.5 pt-1.5 pb-1 text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                      Quick-fill meal &amp; drink options — edit anytime afterward.
                    </p>
                    {UNIFIED_STARTER_PRESETS.map((preset) => {
                      const active = isPresetActive(preset);
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          role="menuitem"
                          onClick={() => applyStarterPreset(preset)}
                          className={`w-full rounded-xl px-2.5 py-2 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors motion-reduce:transition-none ${
                            active
                              ? 'bg-teal-50 dark:bg-teal-500/15 text-teal-900 dark:text-teal-200'
                              : 'hover:bg-slate-100/90 dark:hover:bg-white/[0.06] text-slate-900 dark:text-white'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold leading-tight">
                              {preset.label}
                            </span>
                            <span className="block text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                              {preset.subtitle}
                            </span>
                          </span>
                          {active && (
                            <Check
                              className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                              strokeWidth={2}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
            {collapseBtn}
          </div>

          {!isCollapsed && (
          <>
          {/* Equal-height side-by-side cards (Disable-in-place, NEVER collapsed) */}
              <div className="grid grid-cols-1 @[620px]:grid-cols-2 gap-2.5 items-stretch">
                {/* Left Card: Meal & Dietary Options */}
                <div className={`${INNER_SUBCARD_CLASS} flex flex-col h-full`}>
                  {/* Master Header (always clickable when !isReadOnly) */}
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] min-h-[46px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Utensils
                          className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                          strokeWidth={1.75}
                        />
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          Meal &amp; Dietary Options
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-[22px]">
                        Shown on RSVP and synced to the Caterer Sheet.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        Ask guests
                      </span>
                      <CompactSwitch
                        disabled={isReadOnly}
                        checked={askMealsEnabled}
                        onChange={(v) => {
                          setEditingDietKey(null);
                          if (!v && openQuickAddMenu === 'meals') setOpenQuickAddMenu(null);
                          setRsvpConfig((prev: any) => ({ ...prev, askMeals: v }));
                        }}
                        ariaLabel="Ask guests for meal and dietary options"
                      />
                    </div>
                  </div>

                  {/* Body: stays visible & dimmed/disabled when master toggle is OFF */}
                  <fieldset
                    disabled={isReadOnly || !askMealsEnabled}
                    aria-disabled={!askMealsEnabled}
                    className={`flex-1 flex flex-col gap-2.5 pt-2.5 min-w-0 border-0 p-0 m-0 transition-opacity motion-reduce:transition-none ${
                      askMealsEnabled ? 'opacity-100' : 'opacity-45 pointer-events-none select-none'
                    }`}
                  >
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Question shown to guests
                      </span>
                      <input
                        type="text"
                        disabled={isReadOnly || !askMealsEnabled}
                        value={rsvpConfig?.mealQuestionLabel || ''}
                        onChange={(e) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            mealQuestionLabel: e.target.value,
                          }))
                        }
                        placeholder="Meal & Dietary Preference"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>

                    <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                      {dietaryList.map((opt, optIdx) => {
                        const isDietDrag = draggingDietIdx === optIdx;
                        const isDietTarget =
                          dragOverDietIdx === optIdx &&
                          draggingDietIdx !== null &&
                          draggingDietIdx !== optIdx;
                        return (
                        <div
                          key={opt.key}
                          draggable={!isReadOnly && askMealsEnabled && dragAllowedDietKey === opt.key}
                          onDragStart={(e) => {
                            if (isReadOnly || !askMealsEnabled || dragAllowedDietKey !== opt.key) {
                              e.preventDefault();
                              return;
                            }
                            setDraggingDietIdx(optIdx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(optIdx));
                          }}
                          onDragOver={(e) => {
                            if (isReadOnly || !askMealsEnabled || draggingDietIdx === null) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverDietIdx !== optIdx) setDragOverDietIdx(optIdx);
                          }}
                          onDrop={(e) => {
                            if (isReadOnly || !askMealsEnabled || draggingDietIdx === null) return;
                            e.preventDefault();
                            if (draggingDietIdx !== optIdx) {
                              moveDietaryOption(draggingDietIdx, optIdx);
                            }
                            setDraggingDietIdx(null);
                            setDragOverDietIdx(null);
                            setDragAllowedDietKey(null);
                          }}
                          onDragEnd={() => {
                            setDraggingDietIdx(null);
                            setDragOverDietIdx(null);
                            setDragAllowedDietKey(null);
                          }}
                          className={`flex items-center gap-1.5 py-2 rounded-lg transition-all motion-reduce:transition-none ${
                            isDietDrag ? 'opacity-50' : ''
                          } ${
                            isDietTarget ? 'ring-1 ring-zinc-950/30 dark:ring-white/30 bg-slate-100/70 dark:bg-[#202227] px-1 rounded-lg' : ''
                          }`}
                        >
                          {!isReadOnly && (
                            <span
                              role="presentation"
                              onMouseDown={() => askMealsEnabled && setDragAllowedDietKey(opt.key)}
                              onMouseUp={() => setDragAllowedDietKey(null)}
                              className={`text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 shrink-0 select-none ${
                                askMealsEnabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed'
                              }`}
                            >
                              <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </span>
                          )}
                          <CompactSwitch
                            checked={opt.enabled}
                            disabled={isReadOnly || !askMealsEnabled}
                            ariaLabel={`Toggle ${opt.label}`}
                            onChange={(next) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                presetSource: 'custom',
                                dietaryOptions: dietaryList.map((d) =>
                                  d.key === opt.key ? { ...d, enabled: next } : d
                                ),
                              }))
                            }
                          />

                          {editingDietKey === opt.key && askMealsEnabled ? (
                            <div className="flex-1 flex items-center gap-1.5 min-w-0">
                              <input
                                type="text"
                                disabled={isReadOnly || !askMealsEnabled}
                                value={editingDietLabel}
                                onChange={(e) => setEditingDietLabel(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const nextLbl = normalizeMenuOptionLabel(editingDietLabel);
                                    if (nextLbl) {
                                      setRsvpConfig((prev: any) => ({
                                        ...prev,
                                        presetSource: 'custom',
                                        dietaryOptions: dietaryList.map((d) =>
                                          d.key === opt.key ? { ...d, label: nextLbl } : d
                                        ),
                                      }));
                                    }
                                    setEditingDietKey(null);
                                  } else if (e.key === 'Escape') {
                                    setEditingDietKey(null);
                                  }
                                }}
                                className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                disabled={isReadOnly || !askMealsEnabled}
                                aria-label="Save meal option"
                                onClick={() => {
                                  const nextLbl = normalizeMenuOptionLabel(editingDietLabel);
                                  if (nextLbl) {
                                    setRsvpConfig((prev: any) => ({
                                      ...prev,
                                      presetSource: 'custom',
                                      dietaryOptions: dietaryList.map((d) =>
                                        d.key === opt.key ? { ...d, label: nextLbl } : d
                                      ),
                                    }));
                                  }
                                  setEditingDietKey(null);
                                }}
                                className="tahoe-touch-target w-8 h-8 rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                disabled={isReadOnly || !askMealsEnabled}
                                aria-label="Cancel editing meal option"
                                onClick={() => setEditingDietKey(null)}
                                className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`flex-1 min-w-0 text-xs font-medium truncate ${
                                opt.enabled
                                  ? 'text-slate-900 dark:text-white'
                                  : 'text-slate-500 dark:text-zinc-500'
                              }`}
                            >
                              {opt.label}
                            </span>
                          )}

                          {!isReadOnly && editingDietKey !== opt.key && (
                            <div className="flex items-center gap-1 sm:gap-0.5 shrink-0">
                              <RowOrderButtons
                                index={optIdx}
                                total={dietaryList.length}
                                label={opt.label}
                                disabled={!askMealsEnabled}
                                onMove={(dir) => moveDietaryOption(optIdx, optIdx + dir)}
                              />
                              <button
                                type="button"
                                disabled={!askMealsEnabled}
                                aria-label={`Edit ${opt.label}`}
                                onClick={() => {
                                  setEditingDietKey(opt.key);
                                  setEditingDietLabel(opt.label);
                                }}
                                className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                disabled={!askMealsEnabled}
                                aria-label={`Delete ${opt.label}`}
                                onClick={() =>
                                  setRsvpConfig((prev: any) => ({
                                    ...prev,
                                    presetSource: 'custom',
                                    dietaryOptions: dietaryList.filter((d) => d.key !== opt.key),
                                  }))
                                }
                                className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>

                    {!isReadOnly && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-start gap-2">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            Add meal option
                          </span>
                          {visibleDietQuickChips.length > 0 && (
                            <div ref={dietQuickAddRef} className="relative">
                              <button
                                type="button"
                                disabled={!askMealsEnabled}
                                aria-haspopup="menu"
                                aria-expanded={openQuickAddMenu === 'meals' && askMealsEnabled}
                                onClick={() =>
                                  setOpenQuickAddMenu((prev) =>
                                    prev === 'meals' ? null : 'meals'
                                  )
                                }
                                className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                <span>Quick add</span>
                                <ChevronDown
                                  className={`w-3 h-3 text-slate-500 transition-transform motion-reduce:transition-none ${
                                    openQuickAddMenu === 'meals' && askMealsEnabled
                                      ? 'rotate-180'
                                      : ''
                                  }`}
                                  strokeWidth={1.75}
                                />
                              </button>
                              {openQuickAddMenu === 'meals' && askMealsEnabled && (
                                <div
                                  role="menu"
                                  aria-label="Quick add meal options"
                                  className="absolute left-0 top-full mt-1 z-40 w-48 max-w-[calc(100vw-3rem)] rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.5)] p-1 space-y-0.5"
                                >
                                  {visibleDietQuickChips.map((chip) => (
                                    <button
                                      key={chip.label}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        addDietaryOption(chip.label, chip.isNonVeg);
                                        if (visibleDietQuickChips.length <= 1) {
                                          setOpenQuickAddMenu(null);
                                        }
                                      }}
                                      className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-slate-100/90 dark:hover:bg-white/[0.06] inline-flex items-center gap-2 cursor-pointer transition-colors motion-reduce:transition-none"
                                    >
                                      <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                                      <span className="truncate">{chip.label}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            disabled={!askMealsEnabled}
                            value={newDietLabel}
                            onChange={(e) => setNewDietLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addDietaryOption(newDietLabel);
                              }
                            }}
                            placeholder="Add meal option (e.g. Pescatarian)"
                            className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={!askMealsEnabled || !newDietLabel.trim()}
                            onClick={() => addDietaryOption(newDietLabel)}
                            className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Aligned Footer: Enable Notes (meals -> Caterer Sheet) */}
                    <div className="mt-auto pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08]">
                      <EnableNoteRow
                        note={sectionNotes.meals}
                        opsDestination="Caterer Sheet & exports"
                        disabled={isReadOnly || !askMealsEnabled}
                        onToggle={(next) => toggleSectionNote('meals', next)}
                        onCustomize={
                          onNavigateSubTab ? () => onNavigateSubTab('theme_design') : undefined
                        }
                      />
                    </div>
                  </fieldset>
                </div>

                {/* Right Card: Drinks & Bar Options */}
                <div className={`${INNER_SUBCARD_CLASS} flex flex-col h-full`}>
                  {/* Master Header (always clickable when !isReadOnly) */}
                  <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] min-h-[46px]">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <Wine
                          className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                          strokeWidth={1.75}
                        />
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          Drinks &amp; Bar Options
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-[22px]">
                        Turn off for dry celebrations.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        Ask guests
                      </span>
                      <CompactSwitch
                        disabled={isReadOnly}
                        checked={beverageEnabled}
                        onChange={(v) => {
                          setEditingBeverageKey(null);
                          if (!v && openQuickAddMenu === 'drinks') setOpenQuickAddMenu(null);
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            beverageConfig: {
                              ...(prev?.beverageConfig || {
                                label: 'Drinks & Bar Preference',
                              }),
                              enabled: v,
                              options: hydrateBeverageOptions(prev?.beverageConfig?.options),
                            },
                          }));
                        }}
                        ariaLabel="Ask guests for drinks and bar options"
                      />
                    </div>
                  </div>

                  {/* Body: stays visible & dimmed/disabled when master toggle is OFF */}
                  <fieldset
                    disabled={isReadOnly || !beverageEnabled}
                    aria-disabled={!beverageEnabled}
                    className={`flex-1 flex flex-col gap-2.5 pt-2.5 min-w-0 border-0 p-0 m-0 transition-opacity motion-reduce:transition-none ${
                      beverageEnabled ? 'opacity-100' : 'opacity-45 pointer-events-none select-none'
                    }`}
                  >
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Question shown to guests
                      </span>
                      <input
                        type="text"
                        disabled={isReadOnly || !beverageEnabled}
                        value={rsvpConfig?.beverageConfig?.label || ''}
                        onChange={(e) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            beverageConfig: {
                              ...(prev?.beverageConfig || { enabled: true, options: [] }),
                              label: e.target.value,
                            },
                          }))
                        }
                        placeholder="Drinks & Bar Preference"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>

                    <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                      {beverageOptions.map((opt, optIdx) => {
                        const isDrinkDrag = draggingDrinkIdx === optIdx;
                        const isDrinkTarget =
                          dragOverDrinkIdx === optIdx &&
                          draggingDrinkIdx !== null &&
                          draggingDrinkIdx !== optIdx;
                        return (
                        <div
                          key={opt.key}
                          draggable={!isReadOnly && beverageEnabled && dragAllowedDrinkKey === opt.key}
                          onDragStart={(e) => {
                            if (isReadOnly || !beverageEnabled || dragAllowedDrinkKey !== opt.key) {
                              e.preventDefault();
                              return;
                            }
                            setDraggingDrinkIdx(optIdx);
                            e.dataTransfer.effectAllowed = 'move';
                            e.dataTransfer.setData('text/plain', String(optIdx));
                          }}
                          onDragOver={(e) => {
                            if (isReadOnly || !beverageEnabled || draggingDrinkIdx === null) return;
                            e.preventDefault();
                            e.dataTransfer.dropEffect = 'move';
                            if (dragOverDrinkIdx !== optIdx) setDragOverDrinkIdx(optIdx);
                          }}
                          onDrop={(e) => {
                            if (isReadOnly || !beverageEnabled || draggingDrinkIdx === null) return;
                            e.preventDefault();
                            if (draggingDrinkIdx !== optIdx) {
                              moveBeverageOption(draggingDrinkIdx, optIdx);
                            }
                            setDraggingDrinkIdx(null);
                            setDragOverDrinkIdx(null);
                            setDragAllowedDrinkKey(null);
                          }}
                          onDragEnd={() => {
                            setDraggingDrinkIdx(null);
                            setDragOverDrinkIdx(null);
                            setDragAllowedDrinkKey(null);
                          }}
                          className={`flex items-center gap-1.5 py-2 rounded-lg transition-all motion-reduce:transition-none ${
                            isDrinkDrag ? 'opacity-50' : ''
                          } ${
                            isDrinkTarget ? 'ring-1 ring-zinc-950/30 dark:ring-white/30 bg-slate-100/70 dark:bg-[#202227] px-1 rounded-lg' : ''
                          }`}
                        >
                          {!isReadOnly && (
                            <span
                              role="presentation"
                              onMouseDown={() => beverageEnabled && setDragAllowedDrinkKey(opt.key)}
                              onMouseUp={() => setDragAllowedDrinkKey(null)}
                              className={`text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 shrink-0 select-none ${
                                beverageEnabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-not-allowed'
                              }`}
                            >
                              <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </span>
                          )}
                          <CompactSwitch
                            checked={opt.enabled}
                            disabled={isReadOnly || !beverageEnabled}
                            ariaLabel={`Toggle ${opt.label}`}
                            onChange={(next) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                presetSource: 'custom',
                                beverageConfig: {
                                  ...prev.beverageConfig,
                                  options: beverageOptions.map((d) =>
                                    d.key === opt.key ? { ...d, enabled: next } : d
                                  ),
                                },
                              }))
                            }
                          />

                          {editingBeverageKey === opt.key && beverageEnabled ? (
                            <div className="flex-1 flex items-center gap-1.5 min-w-0">
                              <input
                                type="text"
                                disabled={isReadOnly || !beverageEnabled}
                                value={editingBeverageLabel}
                                onChange={(e) => setEditingBeverageLabel(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    const nextLbl = normalizeMenuOptionLabel(editingBeverageLabel);
                                    if (nextLbl) {
                                      setRsvpConfig((prev: any) => ({
                                        ...prev,
                                        presetSource: 'custom',
                                        beverageConfig: {
                                          ...prev.beverageConfig,
                                          options: beverageOptions.map((d) =>
                                            d.key === opt.key ? { ...d, label: nextLbl } : d
                                          ),
                                        },
                                      }));
                                    }
                                    setEditingBeverageKey(null);
                                  } else if (e.key === 'Escape') {
                                    setEditingBeverageKey(null);
                                  }
                                }}
                                className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
                                disabled={isReadOnly || !beverageEnabled}
                                aria-label="Save drink option"
                                onClick={() => {
                                  const nextLbl = normalizeMenuOptionLabel(editingBeverageLabel);
                                  if (nextLbl) {
                                    setRsvpConfig((prev: any) => ({
                                      ...prev,
                                      presetSource: 'custom',
                                      beverageConfig: {
                                        ...prev.beverageConfig,
                                        options: beverageOptions.map((d) =>
                                          d.key === opt.key ? { ...d, label: nextLbl } : d
                                        ),
                                      },
                                    }));
                                  }
                                  setEditingBeverageKey(null);
                                }}
                                className="tahoe-touch-target w-8 h-8 rounded-lg text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                disabled={isReadOnly || !beverageEnabled}
                                aria-label="Cancel editing drink option"
                                onClick={() => setEditingBeverageKey(null)}
                                className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          ) : (
                            <span
                              className={`flex-1 min-w-0 text-xs font-medium truncate ${
                                opt.enabled
                                  ? 'text-slate-900 dark:text-white'
                                  : 'text-slate-500 dark:text-zinc-500'
                              }`}
                            >
                              {opt.label}
                            </span>
                          )}

                          {!isReadOnly && editingBeverageKey !== opt.key && (
                            <div className="flex items-center gap-1 sm:gap-0.5 shrink-0">
                              <RowOrderButtons
                                index={optIdx}
                                total={beverageOptions.length}
                                label={opt.label}
                                disabled={!beverageEnabled}
                                onMove={(dir) => moveBeverageOption(optIdx, optIdx + dir)}
                              />
                              <button
                                type="button"
                                disabled={!beverageEnabled}
                                aria-label={`Edit ${opt.label}`}
                                onClick={() => {
                                  setEditingBeverageKey(opt.key);
                                  setEditingBeverageLabel(opt.label);
                                }}
                                className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                disabled={!beverageEnabled}
                                aria-label={`Delete ${opt.label}`}
                                onClick={() =>
                                  setRsvpConfig((prev: any) => ({
                                    ...prev,
                                    presetSource: 'custom',
                                    beverageConfig: {
                                      ...prev.beverageConfig,
                                      options: beverageOptions.filter((d) => d.key !== opt.key),
                                    },
                                  }))
                                }
                                className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>

                    {!isReadOnly && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-start gap-2">
                          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                            Add drink option
                          </span>
                          {visibleDrinkQuickChips.length > 0 && (
                            <div ref={drinkQuickAddRef} className="relative">
                              <button
                                type="button"
                                disabled={!beverageEnabled}
                                aria-haspopup="menu"
                                aria-expanded={openQuickAddMenu === 'drinks' && beverageEnabled}
                                onClick={() =>
                                  setOpenQuickAddMenu((prev) =>
                                    prev === 'drinks' ? null : 'drinks'
                                  )
                                }
                                className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none disabled:cursor-not-allowed"
                              >
                                <Plus className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                <span>Quick add</span>
                                <ChevronDown
                                  className={`w-3 h-3 text-slate-500 transition-transform motion-reduce:transition-none ${
                                    openQuickAddMenu === 'drinks' && beverageEnabled
                                      ? 'rotate-180'
                                      : ''
                                  }`}
                                  strokeWidth={1.75}
                                />
                              </button>
                              {openQuickAddMenu === 'drinks' && beverageEnabled && (
                                <div
                                  role="menu"
                                  aria-label="Quick add drink options"
                                  className="absolute left-0 top-full mt-1 z-40 w-48 max-w-[calc(100vw-3rem)] rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.5)] p-1 space-y-0.5"
                                >
                                  {visibleDrinkQuickChips.map((chip) => (
                                    <button
                                      key={chip}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        addBeverageOption(chip);
                                        if (visibleDrinkQuickChips.length <= 1) {
                                          setOpenQuickAddMenu(null);
                                        }
                                      }}
                                      className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-slate-100/90 dark:hover:bg-white/[0.06] inline-flex items-center gap-2 cursor-pointer transition-colors motion-reduce:transition-none"
                                    >
                                      <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                                      <span className="truncate">{chip}</span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            disabled={!beverageEnabled}
                            value={newBeverageLabel}
                            onChange={(e) => setNewBeverageLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addBeverageOption(newBeverageLabel);
                              }
                            }}
                            placeholder="Add drink option (e.g. Fresh Juices)"
                            className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={!beverageEnabled || !newBeverageLabel.trim()}
                            onClick={() => addBeverageOption(newBeverageLabel)}
                            className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-45 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Add</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Aligned Footer: Enable Notes (drinks -> Caterer / Bar Sheet) */}
                    <div className="mt-auto pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08]">
                      <EnableNoteRow
                        note={sectionNotes.drinks}
                        opsDestination="Caterer / Bar Sheet & exports"
                        disabled={isReadOnly || !beverageEnabled}
                        onToggle={(next) => toggleSectionNote('drinks', next)}
                        onCustomize={
                          onNavigateSubTab ? () => onNavigateSubTab('theme_design') : undefined
                        }
                      />
                    </div>
                  </fieldset>
                </div>
              </div>
          </>
          )}
        </>
      );
    }

    if (canvasKey === 'rsvp_questions') {
      return wrapCanvasShell(
        canvasKey,
        canvasIdx,
        isCollapsed,
        <>
              <div className="flex items-start justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {renderCanvasGrip(canvasKey, canvasIdx, meta.title)}
                  <div className="flex items-center gap-2 cursor-pointer group min-w-0">
                    <HeartHandshake
                      className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                      strokeWidth={1.75}
                    />
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors motion-reduce:transition-none truncate">
                      RSVP &amp; Questions
                    </h3>
                  </div>
                </div>
                {collapseBtn}
              </div>

              {!isCollapsed && (
              <>
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[560px]:grid-rows-[auto_minmax(0,1fr)] gap-2.5 items-start">
                {/* Panel A: RSVP Rules & Etiquette */}
                <div
                  className={`${INNER_SUBCARD_CLASS} @container/card order-1 space-y-2.5 self-start ${
                    hasActiveCustomQuestions
                      ? '@[560px]:col-start-1 @[560px]:row-start-1'
                      : '@[560px]:col-start-1 @[560px]:row-start-1 @[560px]:row-span-2'
                  }`}
                >
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                      RSVP Rules &amp; Etiquette
                    </h4>

                    <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                      <div
                        data-rsvp-preview-target="ceremonies"
                        className="pb-2 space-y-2"
                      >
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-medium text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
                            <span>RSVP Deadline</span>
                          </span>
                          <SalonDatePicker
                            value={safeIsoToDateInput(rsvpConfig?.rsvpDeadline)}
                            onChange={(e) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                rsvpDeadline: e.target.value || null,
                              }))
                            }
                            className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs"
                          />
                        </label>
                        <div
                          className={`ml-2.5 pl-3 border-l-2 border-slate-200 dark:border-white/12 transition-opacity motion-reduce:transition-none ${
                            hasDeadline ? 'opacity-100' : 'opacity-45'
                          }`}
                        >
                          <InsetSwitchRow
                            disabled={isReadOnly || !hasDeadline}
                            checked={Boolean(rsvpConfig?.lockRsvpAfterDeadline)}
                            onChange={(v) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                lockRsvpAfterDeadline: v,
                              }))
                            }
                            label="Lock RSVP edits after deadline"
                            description="Blocks late edits and shows Helpdesk contact instead."
                          />
                        </div>
                      </div>

                      <div
                        data-rsvp-preview-target="ceremonies"
                        className="py-2"
                      >
                        <InsetSwitchRow
                          disabled={isReadOnly}
                          checked={rsvpConfig?.allowMaybeRsvp !== false}
                          onChange={(v) =>
                            setRsvpConfig((prev: any) => ({ ...prev, allowMaybeRsvp: v }))
                          }
                          label='Allow "Maybe" RSVP Option'
                          description="Lets undecided families respond honestly before finalizing."
                        />
                      </div>

                      <div
                        data-rsvp-preview-target="extras"
                        className="py-2"
                      >
                        <InsetSwitchRow
                          disabled={isReadOnly}
                          checked={rsvpConfig?.allowPlusOneRequests !== false}
                          onChange={(v) =>
                            setRsvpConfig((prev: any) => ({ ...prev, allowPlusOneRequests: v }))
                          }
                          label="Allow +1 Seat Requests"
                          description="Guests can request an extra seat (+ companion name) for planner approval."
                        />
                      </div>

                      <div
                        data-rsvp-preview-target="gift_helpdesk"
                        className="py-2 space-y-2"
                      >
                        <InsetSwitchRow
                          disabled={isReadOnly}
                          checked={rsvpConfig?.collectDeclineBlessings !== false}
                          onChange={(v) =>
                            setRsvpConfig((prev: any) => ({
                              ...prev,
                              collectDeclineBlessings: v,
                            }))
                          }
                          label="Collect Blessings Note on Decline"
                          description="Shows a warm wishes box when a guest selects Unable to Attend."
                        />
                        {(rsvpConfig?.collectDeclineBlessings !== false ||
                          Boolean(rsvpConfig?.livestreamUrl)) && (
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                              Optional Livestream Link
                            </span>
                            <input
                              type="url"
                              disabled={isReadOnly}
                              value={rsvpConfig?.livestreamUrl || ''}
                              onChange={(e) =>
                                setRsvpConfig((prev: any) => ({
                                  ...prev,
                                  livestreamUrl: e.target.value,
                                }))
                              }
                              placeholder="https://youtube.com/live/..."
                              className={WEDDING_SLATE_INPUT_CLASS}
                            />
                            {!livestreamUrlValid && (
                              <span className="text-[11px] text-rose-600 dark:text-rose-400">
                                Enter a valid URL starting with https:// or http://.
                              </span>
                            )}
                          </label>
                        )}
                      </div>

                      <div
                        data-rsvp-preview-target="gift_helpdesk"
                        className="pt-2 space-y-2"
                      >
                        <label className="flex flex-col gap-1">
                          <span className="text-xs font-medium text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                            <Gift className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
                            <span>Gift / Shagun Policy</span>
                          </span>
                          <SalonSelect
                            disabled={isReadOnly}
                            value={rsvpConfig?.giftPolicy || 'none'}
                            onChange={(e) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                giftPolicy: e.target.value,
                              }))
                            }
                            className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                          >
                            <option value="none">No note shown</option>
                            <option value="no_boxed_gifts">No Boxed Gifts</option>
                            <option value="blessings_only">Blessings Only</option>
                            <option value="registry">Registry / Honeymoon Fund Link</option>
                            <option value="custom">Custom Gift Note</option>
                          </SalonSelect>
                        </label>

                        {rsvpConfig?.giftPolicy === 'registry' && (
                          <div className="space-y-1">
                            <input
                              type="url"
                              disabled={isReadOnly}
                              value={rsvpConfig?.giftRegistryUrl || ''}
                              onChange={(e) =>
                                setRsvpConfig((prev: any) => ({
                                  ...prev,
                                  giftRegistryUrl: e.target.value,
                                }))
                              }
                              placeholder="https://registry.example.com/..."
                              className={WEDDING_SLATE_INPUT_CLASS}
                            />
                            {!giftRegistryUrlValid && (
                              <span className="block text-[11px] text-rose-600 dark:text-rose-400">
                                Enter a valid URL starting with https:// or http://.
                              </span>
                            )}
                          </div>
                        )}
                        {(rsvpConfig?.giftPolicy === 'custom' ||
                          rsvpConfig?.giftPolicy === 'registry' ||
                          rsvpConfig?.giftPolicy === 'no_boxed_gifts' ||
                          rsvpConfig?.giftPolicy === 'blessings_only') && (
                          <input
                            type="text"
                            disabled={isReadOnly}
                            maxLength={240}
                            value={rsvpConfig?.giftPolicyNote || ''}
                            onChange={(e) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                giftPolicyNote: e.target.value,
                              }))
                            }
                            placeholder={
                              rsvpConfig?.giftPolicy === 'registry'
                                ? 'Short button label (e.g. View Honeymoon Fund)'
                                : 'Optional polite note shown on the invite'
                            }
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        )}
                      </div>
                    </div>
                  </div>

                {/* Panel B: Standard Guest Care & Engagement (moves below RSVP Rules when Custom Questions active, or below Custom Questions when empty/disabled) */}
                <div
                  data-rsvp-preview-target="extras"
                  className={`${INNER_SUBCARD_CLASS} @container/card space-y-2 self-start ${
                    hasActiveCustomQuestions
                      ? 'order-2 @[560px]:col-start-1 @[560px]:row-start-2'
                      : 'order-3 @[560px]:col-start-2 @[560px]:row-start-2'
                  }`}
                >
                  <div className="flex items-center gap-1.5 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                    <Accessibility
                      className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                      strokeWidth={1.75}
                    />
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Standard Guest Care &amp; Engagement
                    </h4>
                  </div>
                  <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                    {STANDARD_CARE_TOGGLES.map((item) => (
                      <div key={item.presetKey} className="py-1.5 first:pt-0 last:pb-0">
                        <InsetSwitchRow
                          disabled={isReadOnly}
                          checked={isStandardCareEnabled(item.matchKeys)}
                          onChange={(next) =>
                            toggleStandardCare(item.presetKey, item.matchKeys, next)
                          }
                          label={item.label}
                          description={item.description}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Panel C: Custom Questions */}
                <div
                  data-rsvp-preview-target="questions"
                  className={`${INNER_SUBCARD_CLASS} @container/card space-y-2.5 self-start ${
                    hasActiveCustomQuestions
                      ? 'order-3 @[560px]:col-start-2 @[560px]:row-start-1 @[560px]:row-span-2'
                      : 'order-2 @[560px]:col-start-2 @[560px]:row-start-1'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <ListChecks
                        className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                        strokeWidth={1.75}
                      />
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        Custom Questions
                      </h4>
                      <span className="h-5 px-1.5 rounded-md bg-white dark:bg-[#23252c] border border-slate-200/75 dark:border-white/10 text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 inline-flex items-center tabular-nums whitespace-nowrap shrink-0">
                        {customQuestionCount} added
                      </span>
                    </div>
                    {!isReadOnly && (
                      <button
                        type="button"
                        aria-expanded={customComposerOpen}
                        onClick={() => setCustomComposerOpen((v) => !v)}
                        className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-50 dark:hover:bg-[#22242c] text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none"
                      >
                        <Plus className="w-3 h-3" strokeWidth={1.75} />
                        <span>Add Question</span>
                      </button>
                    )}
                  </div>

                  <PlannerRsvpQuestionsEditor
                    questions={Array.isArray(rsvpConfig?.questions) ? rsvpConfig.questions : []}
                    ceremonies={(ceremonies || []).map((c: any) => ({
                      _id: String(c._id),
                      title: String(c.title || 'Ceremony'),
                    }))}
                    onChange={(nextQuestions) =>
                      setRsvpConfig((prev: any) => ({ ...prev, questions: nextQuestions }))
                    }
                    disabled={isReadOnly}
                    excludeStandardCare
                    composerOpen={customComposerOpen}
                    onComposerOpenChange={setCustomComposerOpen}
                  />
                </div>
              </div>

              {/* Canvas 2 Footer: General RSVP Enable Notes */}
              <div
                data-rsvp-preview-target="general"
                className="pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08]"
              >
                <EnableNoteRow
                  note={sectionNotes.general}
                  opsDestination="Households & Host Portal"
                  disabled={isReadOnly}
                  onToggle={(next) => toggleSectionNote('general', next)}
                  onCustomize={
                    onNavigateSubTab ? () => onNavigateSubTab('theme_design') : undefined
                  }
                />
              </div>
              </>
              )}
        </>
      );
    }

    if (canvasKey === 'function_groups') {
      return wrapCanvasShell(
        canvasKey,
        canvasIdx,
        isCollapsed,
        <>
              <div className="flex items-start justify-between gap-2 px-0.5">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  {renderCanvasGrip(canvasKey, canvasIdx, meta.title)}
                  <div className="flex items-center gap-2 cursor-pointer group">
                    <Users
                      className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                      strokeWidth={1.75}
                    />
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors motion-reduce:transition-none">
                      Function Groups
                    </h3>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={addFunctionGroup}
                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none"
                    >
                      <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Add Group</span>
                    </button>
                  )}
                  <span className="text-xs text-slate-500 dark:text-zinc-400">
                    (Set ceremonies, seat caps, and perks per guest group.)
                  </span>
                </div>
                {collapseBtn}
              </div>

              {!isCollapsed && (
                groups.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center">
                  No function groups yet. Add a group to control default ceremonies, seat caps, and complimentary benefit eligibility.
                </p>
              ) : (
                <div className="grid grid-cols-1 @[620px]:grid-cols-2 gap-2.5">
                  {groups.map((g, gIdx) => {
                    const gid = String(g.groupId || g.tierId || `fg_${gIdx}`);
                    const familyCount = Number(g.householdCount ?? 0);
                    const gCerIds = new Set((g.ceremonyIds || []).map(String));
                    const qVis = g.questionVisibility || {};
                    return (
                      <div
                        key={gid}
                        data-function-group-card="true"
                        onDragOver={(e) => {
                          if (isReadOnly || draggingGroupIdx === null) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'move';
                          if (dragOverGroupIdx !== gIdx) setDragOverGroupIdx(gIdx);
                        }}
                        onDrop={(e) => {
                          if (isReadOnly || draggingGroupIdx === null) return;
                          e.preventDefault();
                          e.stopPropagation();
                          if (draggingGroupIdx !== gIdx) {
                            moveFunctionGroup(draggingGroupIdx, gIdx);
                          }
                          setDraggingGroupIdx(null);
                          setDragOverGroupIdx(null);
                        }}
                        onDragEnd={() => {
                          setDraggingGroupIdx(null);
                          setDragOverGroupIdx(null);
                        }}
                        className={`${INNER_SUBCARD_CLASS} @container/fg space-y-2.5 transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${
                          draggingGroupIdx === gIdx ? 'opacity-50' : ''
                        } ${
                          dragOverGroupIdx === gIdx &&
                          draggingGroupIdx !== null &&
                          draggingGroupIdx !== gIdx
                            ? 'border-zinc-950/55 dark:border-white/56 ring-1 ring-zinc-950/20 dark:ring-white/25'
                            : ''
                        }`}
                      >
                        {/* Group Card Subheader: 6-dot Drag + Serial Badge + Live Name + Family Count + Actions */}
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/75 dark:border-white/[0.08] min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            {!isReadOnly && (
                              <span
                                role="button"
                                tabIndex={0}
                                draggable
                                data-no-preview-jump="true"
                                data-tahoe-tooltip="Drag to reorder group (or press ↑ / ↓)"
                                aria-label={`Reorder ${g.label?.trim() || `Group ${gIdx + 1}`}. Drag or press Up and Down arrows.`}
                                onMouseDown={(e) => e.stopPropagation()}
                                onKeyDown={(e) => {
                                  if (e.key === 'ArrowUp') {
                                    e.preventDefault();
                                    moveFunctionGroup(gIdx, gIdx - 1);
                                  } else if (e.key === 'ArrowDown') {
                                    e.preventDefault();
                                    moveFunctionGroup(gIdx, gIdx + 1);
                                  }
                                }}
                                onDragStart={(e) => {
                                  e.stopPropagation();
                                  const card = e.currentTarget.closest(
                                    '[data-function-group-card="true"]'
                                  ) as HTMLElement | null;
                                  if (card && e.dataTransfer.setDragImage) {
                                    e.dataTransfer.setDragImage(card, 24, 24);
                                  }
                                  setDraggingGroupIdx(gIdx);
                                  e.dataTransfer.effectAllowed = 'move';
                                  e.dataTransfer.setData('text/plain', String(gIdx));
                                }}
                                onDragEnd={() => {
                                  setDraggingGroupIdx(null);
                                  setDragOverGroupIdx(null);
                                }}
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0 select-none inline-flex items-center p-0.5 -m-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/45"
                              >
                                <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </span>
                            )}
                            <span className="h-5 px-1.5 rounded-md bg-white dark:bg-[#23252c] border border-slate-200/80 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center tabular-nums whitespace-nowrap shrink-0">
                              Group {gIdx + 1}
                            </span>
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                              {g.label?.trim() || `Group ${gIdx + 1}`}
                            </h4>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="h-5 px-1.5 rounded-md bg-white dark:bg-[#23252c] border border-slate-200/75 dark:border-white/10 text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 inline-flex items-center tabular-nums whitespace-nowrap">
                              {familyCount} {familyCount === 1 ? 'family' : 'families'}
                            </span>
                            {!isReadOnly && (
                              <>
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Duplicate group"
                                  aria-label={`Duplicate ${g.label || `Group ${gIdx + 1}`}`}
                                  onClick={() => duplicateFunctionGroup(g)}
                                  className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#22242c] inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Delete group"
                                  aria-label={`Delete ${g.label || `Group ${gIdx + 1}`}`}
                                  onClick={(e) =>
                                    setDeleteGroupTarget({
                                      groupId: gid,
                                      label: g.label || `Group ${gIdx + 1}`,
                                      anchor: e.currentTarget,
                                    })
                                  }
                                  className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                            Group Name
                          </span>
                          <input
                            type="text"
                            disabled={isReadOnly}
                            value={g.label || ''}
                            onChange={(e) =>
                              setGroups((prev) =>
                                prev.map((row, idx) =>
                                  idx === gIdx ? { ...row, label: e.target.value } : row
                                )
                              )
                            }
                            placeholder={`e.g. Group ${gIdx + 1}`}
                            aria-label={`Group ${gIdx + 1} name`}
                            className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                          />
                        </label>

                        <div className="grid grid-cols-1 @[280px]/fg:grid-cols-[100px_1fr] gap-2.5">
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                              Seat Cap
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              disabled={
                                isReadOnly ||
                                g.defaultInviteScope === 'individual' ||
                                g.defaultInviteScope === 'couple'
                              }
                              value={
                                g.defaultInviteScope === 'individual'
                                  ? 1
                                  : g.defaultInviteScope === 'couple'
                                  ? 2
                                  : g.defaultSeatCap ?? 6
                              }
                              onChange={(e) =>
                                setGroups((prev) =>
                                  prev.map((row, idx) =>
                                    idx === gIdx
                                      ? {
                                          ...row,
                                          defaultSeatCap: Math.max(
                                            1,
                                            Math.min(30, Number(e.target.value) || 1)
                                          ),
                                        }
                                      : row
                                  )
                                )
                              }
                              className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs tabular-nums disabled:opacity-55"
                            />
                          </label>
                          <label className="flex flex-col gap-1">
                            <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                              Family Scope
                            </span>
                            <SalonSelect
                              disabled={isReadOnly}
                              value={g.defaultInviteScope || 'sahparivar'}
                              onChange={(e) => {
                                const scope = e.target.value;
                                const autoCap =
                                  scope === 'individual' ? 1 : scope === 'couple' ? 2 : 6;
                                setGroups((prev) =>
                                  prev.map((row, idx) =>
                                    idx === gIdx
                                      ? {
                                          ...row,
                                          defaultInviteScope: scope,
                                          defaultSeatCap: autoCap,
                                        }
                                      : row
                                  )
                                );
                              }}
                              className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                            >
                              <option value="sahparivar">Entire Family (Sahparivar)</option>
                              <option value="named_only">Named Members Only</option>
                              <option value="couple">Couple (2 Seats)</option>
                              <option value="individual">Individual (1 Seat)</option>
                            </SalonSelect>
                          </label>
                        </div>

                        {ceremonies.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                              Default Invited Ceremonies
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {ceremonies.map((cer: any) => {
                                const cid = String(cer._id);
                                const active = gCerIds.has(cid);
                                return (
                                  <button
                                    key={cid}
                                    type="button"
                                    aria-pressed={active}
                                    disabled={isReadOnly}
                                    onClick={() => {
                                      const nextIds = active
                                        ? Array.from(gCerIds).filter((x) => x !== cid)
                                        : [...Array.from(gCerIds), cid];
                                      setGroups((prev) =>
                                        prev.map((row, idx) =>
                                          idx === gIdx ? { ...row, ceremonyIds: nextIds } : row
                                        )
                                      );
                                    }}
                                    className={`min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg text-[11px] font-medium border transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 ${
                                      active
                                        ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                                        : 'bg-white dark:bg-[#14151a] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/12'
                                    }`}
                                  >
                                    {cer.title}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* Option B: Complimentary Benefits Included (hidden when Canvas 4 master is OFF) */}
                        {(askHotelStayEnabled || askPickupEnabled) && (
                          <div className="pt-3 border-t border-slate-200/75 dark:border-white/[0.08] space-y-1.5">
                            <span className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                              Complimentary Benefits Included
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {askHotelStayEnabled && (
                                <button
                                  type="button"
                                  aria-pressed={qVis.showStayNeeded !== false}
                                  disabled={isReadOnly}
                                  onClick={() =>
                                    setGroups((prev) =>
                                      prev.map((row, idx) =>
                                        idx === gIdx
                                          ? {
                                              ...row,
                                              questionVisibility: {
                                                ...qVis,
                                                showStayNeeded: qVis.showStayNeeded === false,
                                              },
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  className={`min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 ${
                                    qVis.showStayNeeded !== false
                                      ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                                      : 'bg-white dark:bg-[#14151a] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/12'
                                  }`}
                                >
                                  {qVis.showStayNeeded !== false && (
                                    <Check className="w-3 h-3 shrink-0" strokeWidth={2} />
                                  )}
                                  <span>Hotel Stay</span>
                                </button>
                              )}
                              {askPickupEnabled && (
                                <button
                                  type="button"
                                  aria-pressed={qVis.showTravelArrival !== false}
                                  disabled={isReadOnly}
                                  onClick={() =>
                                    setGroups((prev) =>
                                      prev.map((row, idx) =>
                                        idx === gIdx
                                          ? {
                                              ...row,
                                              questionVisibility: {
                                                ...qVis,
                                                showTravelArrival: qVis.showTravelArrival === false,
                                              },
                                            }
                                          : row
                                      )
                                    )
                                  }
                                  className={`min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg text-[11px] font-medium border inline-flex items-center gap-1.5 transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 ${
                                    qVis.showTravelArrival !== false
                                      ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                                      : 'bg-white dark:bg-[#14151a] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/12'
                                  }`}
                                >
                                  {qVis.showTravelArrival !== false && (
                                    <Check className="w-3 h-3 shrink-0" strokeWidth={2} />
                                  )}
                                  <span>Airport / Station Pickup</span>
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08]">
                          <InsetSwitchRow
                            disabled={isReadOnly}
                            checked={qVis.showAccessibility !== false}
                            onChange={(v) =>
                              setGroups((prev) =>
                                prev.map((row, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...row,
                                        questionVisibility: { ...qVis, showAccessibility: v },
                                      }
                                    : row
                                )
                              )
                            }
                            label="Care & Accessibility Requests"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
              )}
        </>
      );
    }

    return wrapCanvasShell(
      canvasKey,
      canvasIdx,
      isCollapsed,
      <>
              <div className="flex items-start justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {renderCanvasGrip(canvasKey, canvasIdx, meta.title)}
                  <div className="flex items-center gap-2 cursor-pointer group min-w-0">
                    <ShieldCheck
                      className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                      strokeWidth={1.75}
                    />
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white tracking-tight group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors motion-reduce:transition-none truncate">
                      Travel, Support &amp; Privacy
                    </h3>
                  </div>
                </div>
                {collapseBtn}
              </div>

              {!isCollapsed && (
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[560px]:grid-rows-[auto_minmax(0,1fr)] gap-2.5 items-start">
                {/* Panel 1: Travel, Stay & Check-In */}
                <div className={`${INNER_SUBCARD_CLASS} @container/card space-y-2.5 self-start @[560px]:col-start-1 @[560px]:row-start-1 @[560px]:row-span-2`}>
                    <div className="pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                      <div className="flex items-center gap-2">
                        <Hotel
                          className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                          strokeWidth={1.75}
                        />
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                          Travel, Stay &amp; Check-In
                        </h4>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-5.5">
                        Wedding-wide master toggles. Per-group eligibility can be tailored under Function Groups.
                      </p>
                    </div>

                    <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                      <div className="pb-2.5 space-y-2">
                        <InsetSwitchRow
                          disabled={isReadOnly}
                          checked={askHotelStayEnabled}
                          onChange={(v) =>
                            setRsvpConfig((prev: any) => ({ ...prev, askHotelStay: v }))
                          }
                          label="Collect Hotel Stay Requests"
                          description="Master switch for Domestic & NRI accommodation prompts across eligible Function Groups."
                        />
                        <div
                          className={`ml-2.5 pl-3 border-l-2 border-slate-200 dark:border-white/12 transition-opacity motion-reduce:transition-none ${
                            askHotelStayEnabled ? 'opacity-100' : 'opacity-45'
                          }`}
                        >
                          <EnableNoteRow
                            note={sectionNotes.rooms}
                            opsDestination="Rooms & Keys"
                            disabled={isReadOnly || !askHotelStayEnabled}
                            onToggle={(next) => toggleSectionNote('rooms', next)}
                            onCustomize={
                              onNavigateSubTab ? () => onNavigateSubTab('theme_design') : undefined
                            }
                          />
                        </div>
                      </div>

                      <div className="py-2.5 space-y-2">
                        <InsetSwitchRow
                          disabled={isReadOnly}
                          checked={askPickupEnabled}
                          onChange={(v) =>
                            setRsvpConfig((prev: any) => ({ ...prev, askPickupNeed: v }))
                          }
                          label="Collect Airport / Station Pickup"
                          description="Master switch for arrival & departure pickup details across eligible Function Groups."
                        />
                        <div
                          className={`ml-2.5 pl-3 border-l-2 border-slate-200 dark:border-white/12 space-y-2 transition-opacity motion-reduce:transition-none ${
                            askPickupEnabled ? 'opacity-100' : 'opacity-45'
                          }`}
                        >
                          <InsetSwitchRow
                            disabled={isReadOnly || !askPickupEnabled}
                            checked={rsvpConfig?.allowTicketUploadInRsvp !== false}
                            onChange={(v) =>
                              setRsvpConfig((prev: any) => ({
                                ...prev,
                                allowTicketUploadInRsvp: v,
                              }))
                            }
                            label="Allow Ticket Upload (Image/PDF) in Invite"
                            description="Lets guests attach flight or train tickets right inside RSVP."
                          />
                          <EnableNoteRow
                            note={sectionNotes.travel}
                            opsDestination="Pickups & Vehicles"
                            disabled={isReadOnly || !askPickupEnabled}
                            onToggle={(next) => toggleSectionNote('travel', next)}
                            onCustomize={
                              onNavigateSubTab ? () => onNavigateSubTab('theme_design') : undefined
                            }
                          />
                        </div>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08] space-y-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                        Standard Hotel Check-In &amp; Check-Out
                      </span>
                      <div className="grid grid-cols-1 @[230px]/card:grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                            Check-In Time
                          </span>
                          <input
                            type="time"
                            disabled={isReadOnly}
                            value={checkInTime}
                            onChange={(e) => setCheckInTime(e.target.value)}
                            className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                            Check-Out Time
                          </span>
                          <input
                            type="time"
                            disabled={isReadOnly}
                            value={checkOutTime}
                            onChange={(e) => setCheckOutTime(e.target.value)}
                            className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                          />
                        </label>
                      </div>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                          Hotel Check-Out Note (optional)
                        </span>
                        <input
                          type="text"
                          disabled={isReadOnly}
                          maxLength={240}
                          value={rsvpConfig?.hotelCheckoutNote || ''}
                          onChange={(e) =>
                            setRsvpConfig((prev: any) => ({
                              ...prev,
                              hotelCheckoutNote: e.target.value,
                            }))
                          }
                          placeholder="e.g. Early check-in subject to hotel availability"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Panel 3: Guest Helpdesk Contacts (below Guest ID & Venue Privacy) */}
                  <div
                    data-rsvp-preview-target="gift_helpdesk"
                    className={`${INNER_SUBCARD_CLASS} @container/card space-y-2.5 self-start @[560px]:col-start-2 @[560px]:row-start-2`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Phone
                            className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                            strokeWidth={1.75}
                          />
                          <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                            Guest Helpdesk Contacts
                          </h4>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-5.5">
                          Shown inside Guest Portal Helpdesk.
                        </p>
                      </div>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => setAddingDesk((v) => !v)}
                          className="tahoe-touch-target relative h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-50 dark:hover:bg-[#22242c] text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer shrink-0"
                        >
                          <Plus className="w-3 h-3" strokeWidth={1.75} />
                          <span>Add Contact</span>
                        </button>
                      )}
                    </div>

                    {addingDesk && !isReadOnly && (
                      <div className="rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                        <div className="grid grid-cols-1 @[320px]/card:grid-cols-2 gap-2">
                          <SalonSelect
                            aria-label="Desk role"
                            value={newDeskCategory}
                            onChange={(e) =>
                              setNewDeskCategory(
                                e.target.value as HelpdeskContactDraft['category']
                              )
                            }
                            className="h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                          >
                            <option value="hotel_desk">Hotel Desk</option>
                            <option value="transport">Transport Desk</option>
                            <option value="medical_wheelchair">Medical / Care</option>
                            <option value="planner_desk">Concierge</option>
                            <option value="emergency">Emergency</option>
                          </SalonSelect>
                          <input
                            type="text"
                            value={newDeskLabel}
                            onChange={(e) => setNewDeskLabel(e.target.value)}
                            placeholder="Label (e.g. Lobby Desk)"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </div>
                        <div className="grid grid-cols-1 @[320px]/card:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={newDeskCoordinator}
                            onChange={(e) => setNewDeskCoordinator(e.target.value)}
                            placeholder="Coordinator name"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                          <input
                            type="tel"
                            value={newDeskPhone}
                            onChange={(e) => setNewDeskPhone(e.target.value)}
                            placeholder="+91 98200 11223"
                            className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setAddingDesk(false)}
                            className="tahoe-touch-target h-8 px-3 rounded-lg border border-slate-200/85 dark:border-white/12 text-xs font-medium text-slate-600 dark:text-zinc-300 cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!newDeskPhone.trim()}
                            onClick={addHelpdeskRow}
                            className="tahoe-touch-target h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                          >
                            Save Contact
                          </button>
                        </div>
                      </div>
                    )}

                    {helpdeskContacts.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 py-2 text-center">
                        No helpdesk numbers added yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                        {helpdeskContacts.map((desk) => {
                          const isEditing = editingDeskId === desk.contactId;
                          return (
                            <div key={desk.contactId} className="py-2 first:pt-0 last:pb-0 space-y-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <CompactSwitch
                                  checked={desk.enabled !== false}
                                  disabled={isReadOnly}
                                  ariaLabel={`Show ${desk.label}`}
                                  onChange={(next) =>
                                    setHelpdeskContacts((prev) =>
                                      prev.map((d) =>
                                        d.contactId === desk.contactId ? { ...d, enabled: next } : d
                                      )
                                    )
                                  }
                                />
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-xs font-medium truncate ${
                                      desk.enabled !== false
                                        ? 'text-slate-900 dark:text-white'
                                        : 'text-slate-500 dark:text-zinc-500'
                                    }`}
                                  >
                                    {desk.label}
                                    {desk.contactName && desk.contactName !== desk.label
                                      ? ` · ${desk.contactName}`
                                      : ''}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                                    {DESK_CATEGORY_LABELS[desk.category]} · {desk.phoneE164}
                                  </p>
                                </div>
                                {!isReadOnly && (
                                  <div className="flex items-center gap-1.5 sm:gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      aria-label={`Edit ${desk.label}`}
                                      onClick={() =>
                                        setEditingDeskId(isEditing ? null : desk.contactId)
                                      }
                                      className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
                                    >
                                      {isEditing ? (
                                        <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                                      ) : (
                                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      aria-label={`Delete ${desk.label}`}
                                      onClick={() =>
                                        setHelpdeskContacts((prev) =>
                                          prev.filter((d) => d.contactId !== desk.contactId)
                                        )
                                      }
                                      className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                    </button>
                                  </div>
                                )}
                              </div>

                              {isEditing && (
                                <div className="pl-0 @[320px]/card:pl-11 space-y-2">
                                  <div className="grid grid-cols-1 @[320px]/card:grid-cols-2 gap-2">
                                    <SalonSelect
                                      aria-label="Edit desk role"
                                      value={desk.category}
                                      onChange={(e) =>
                                        setHelpdeskContacts((prev) =>
                                          prev.map((d) =>
                                            d.contactId === desk.contactId
                                              ? {
                                                  ...d,
                                                  category: e.target
                                                    .value as HelpdeskContactDraft['category'],
                                                }
                                              : d
                                          )
                                        )
                                      }
                                      className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                                    >
                                      <option value="hotel_desk">Hotel Desk</option>
                                      <option value="transport">Transport Desk</option>
                                      <option value="medical_wheelchair">Medical / Care</option>
                                      <option value="planner_desk">Concierge</option>
                                      <option value="emergency">Emergency</option>
                                    </SalonSelect>
                                    <input
                                      type="text"
                                      value={desk.label}
                                      onChange={(e) =>
                                        setHelpdeskContacts((prev) =>
                                          prev.map((d) =>
                                            d.contactId === desk.contactId
                                              ? { ...d, label: e.target.value }
                                              : d
                                          )
                                        )
                                      }
                                      placeholder="Desk label"
                                      className={WEDDING_SLATE_INPUT_CLASS}
                                    />
                                    <input
                                      type="text"
                                      value={desk.contactName}
                                      onChange={(e) =>
                                        setHelpdeskContacts((prev) =>
                                          prev.map((d) =>
                                            d.contactId === desk.contactId
                                              ? { ...d, contactName: e.target.value }
                                              : d
                                          )
                                        )
                                      }
                                      placeholder="Coordinator name"
                                      className={WEDDING_SLATE_INPUT_CLASS}
                                    />
                                    <input
                                      type="tel"
                                      value={desk.phoneE164}
                                      onChange={(e) =>
                                        setHelpdeskContacts((prev) =>
                                          prev.map((d) =>
                                            d.contactId === desk.contactId
                                              ? { ...d, phoneE164: e.target.value }
                                              : d
                                          )
                                        )
                                      }
                                      placeholder="+91..."
                                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                                    />
                                  </div>
                                  <div className="flex justify-end">
                                    <button
                                      type="button"
                                      onClick={() => setEditingDeskId(null)}
                                      className="tahoe-touch-target h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer"
                                    >
                                      Done
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                {/* Panel 2: Guest ID & Venue Privacy */}
                <div className={`${INNER_SUBCARD_CLASS} @container/card space-y-2.5 self-start @[560px]:col-start-2 @[560px]:row-start-1`}>
                  <div className="pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                    <div className="flex items-center gap-2">
                      <Lock
                        className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0"
                        strokeWidth={1.75}
                      />
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                        Guest ID &amp; Venue Privacy
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-5.5">
                      Control ID collection, automatic masking, and private venue visibility.
                    </p>
                  </div>

                  <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                    <div className="pb-2.5 space-y-2">
                      <InsetSwitchRow
                        disabled={isReadOnly}
                        checked={idProofEnabled}
                        onChange={(v) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            requireIdProofForOutstation: v,
                          }))
                        }
                        label="Ask for Guest ID Proof"
                        description="Requests photo ID proof from Domestic & NRI guests for hotel check-in."
                      />
                      <div
                        className={`ml-2.5 pl-3 border-l-2 border-slate-200 dark:border-white/12 transition-opacity motion-reduce:transition-none ${
                          idProofEnabled ? 'opacity-100' : 'opacity-45'
                        }`}
                      >
                        <InsetSwitchRow
                          disabled={isReadOnly || !idProofEnabled}
                          checked={maskSensitiveIds}
                          onChange={(v) => setMaskSensitiveIds(v)}
                          label="Auto-Mask Sensitive ID Digits"
                          description="Protects national ID numbers automatically by storing masked images only."
                        />
                      </div>
                    </div>

                    <div className="py-2.5">
                      <InsetSwitchRow
                        disabled={isReadOnly}
                        checked={Boolean(rsvpConfig?.hidePrivateVenuesUntilRsvp)}
                        onChange={(v) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            hidePrivateVenuesUntilRsvp: v,
                          }))
                        }
                        label="Hide Private Ceremony Venues Until RSVP Confirmed"
                        description="Shows private ceremony location details only after the family confirms."
                      />
                    </div>

                    <div className="pt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                      <span>Retention &amp; auto-delete schedules are configured under Settings.</span>
                      {onNavigateSubTab && (
                        <button
                          type="button"
                          onClick={() => onNavigateSubTab('settings')}
                          className="text-teal-700 dark:text-teal-400 font-semibold hover:underline shrink-0 cursor-pointer"
                        >
                          Settings → Privacy, ID Auto-Delete &amp; Permits
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
              )}
      </>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {/* Portaled Refresh + Save Configuration parallel to RSVP & Rules title */}
      {headerWidgetSlot ? createPortal(headerActions, headerWidgetSlot) : null}
      {!headerWidgetSlot && (
        <div className="shrink-0 mb-3 flex items-center justify-end">{headerActions}</div>
      )}

      {/* Single Scrollable Workspace: Fixed-width left rail gutter (zero horizontal layout shift when collapsed) + Reorderable Canvases */}
      <div className="flex-1 min-h-0 flex items-stretch gap-1.5 overflow-hidden">
        {areAllCanvasesCollapsed ? (
          <div aria-hidden="true" className="w-3 shrink-0" />
        ) : (
          <WeddingSectionScrollRail
            sections={scrollRailSections}
            scrollContainerRef={scrollPaneRef}
            externalActiveId={pulsedId}
            onJumpToSection={jumpToSection}
          />
        )}

        <div
          ref={scrollPaneRef}
          data-testid="rsvp-rules-scroll-pane"
          style={{ overflowAnchor: 'none' }}
          onClickCapture={(e) => {
            if (!effectiveLiveSync) return;
            const target = e.target as HTMLElement | null;
            if (!target || target.closest('[data-no-preview-jump="true"]')) return;
            const canvasEl = target.closest('[data-rsvp-canvas-id]') as HTMLElement | null;
            const targetEl = target.closest('[data-rsvp-preview-target]') as HTMLElement | null;
            const sectionId = canvasEl?.getAttribute('data-rsvp-canvas-id');
            const targetKey = targetEl?.getAttribute('data-rsvp-preview-target') as
              | FrontendGuestRsvpSectionKey
              | undefined;
            if (sectionId) {
              requestPreviewJump(sectionId, targetKey);
            }
          }}
          className="@container flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-none space-y-2.5 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6 pr-0.5"
        >
          {plannerCanvasOrder.map((canvasKey, canvasIdx) =>
            renderCanvasCard(canvasKey, canvasIdx)
          )}

          {/* Narrow/mobile fallback (< 840px): identical frosted-glass iPhone 18 Pro preview inline */}
          {!useEmbeddedSharedStage && (
            <div id="section-rsvp-preview-inline" className="pt-1">
              <RsvpRulesMobilePreviewFrame
                wedding={previewWedding}
                ceremonies={ceremonies}
                functionGroups={groups}
                guestSectionOrder={guestSectionOrder}
                onReorderGuestSections={handleReorderGuestSections}
                onResetDefaultOrder={handleResetGuestOrder}
                isReadOnly={isReadOnly}
                isDirty={isDirty}
                liveSyncEnabled={effectiveLiveSync}
                scrollRequest={effectiveLiveSync ? previewScrollRequest : null}
                inlineHeaderTitle={
                  <WeddingLiveSyncPill
                    enabled={effectiveLiveSync}
                    onToggle={handleToggleLiveSync}
                  />
                }
              />
            </div>
          )}
        </div>
      </div>

      {/* Desktop split mode: portal live RSVP & Rules preview into the persistent shared phone stage */}
      {useEmbeddedSharedStage && (
        <RsvpRulesMobilePreviewFrame
          wedding={previewWedding}
          ceremonies={ceremonies}
          functionGroups={groups}
          guestSectionOrder={guestSectionOrder}
          onReorderGuestSections={handleReorderGuestSections}
          onResetDefaultOrder={handleResetGuestOrder}
          isReadOnly={isReadOnly}
          isDirty={isDirty}
          liveSyncEnabled={effectiveLiveSync}
          scrollRequest={effectiveLiveSync ? previewScrollRequest : null}
          sharedStage={sharedPhoneStage}
          maxScale={1.18}
        />
      )}

      <TahoeConfirmPopover
        open={Boolean(deleteGroupTarget)}
        anchorEl={deleteGroupTarget?.anchor || null}
        title={`Delete "${deleteGroupTarget?.label || ''}"?`}
        description="Assigned families keep their invited ceremonies and become Unassigned / Custom."
        confirmLabel="Delete Group"
        tone="danger"
        onCancel={() => setDeleteGroupTarget(null)}
        onConfirm={() => {
          if (deleteGroupTarget) {
            setGroups((prev) =>
              prev.filter((row) => String(row.groupId || row.tierId) !== deleteGroupTarget.groupId)
            );
          }
          setDeleteGroupTarget(null);
        }}
      />
    </div>
  );
}
