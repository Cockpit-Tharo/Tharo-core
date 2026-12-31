'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Accessibility,
  Check,
  Clock,
  Copy,
  Gift,
  HeartHandshake,
  Hotel,
  ListChecks,
  Lock,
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

interface WeddingInviteConfigPanelProps {
  wedding: any;
  ceremonies: any[];
  themes?: any[];
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => Promise<void> | void;
  onNavigateSubTab?: (subTab: string) => void;
  onSaved: () => Promise<void> | void;
}

type ConfigTabId = 'meals' | 'rsvp' | 'groups' | 'travel_privacy';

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

const CONFIG_TABS: Array<{ id: ConfigTabId; label: string }> = [
  { id: 'meals', label: 'Meals & Drinks' },
  { id: 'rsvp', label: 'RSVP & Questions' },
  { id: 'groups', label: 'Function Groups' },
  { id: 'travel_privacy', label: 'Travel, Support & Privacy' },
];

const DEFAULT_MEAL_TAGS: DietaryOptionDraft[] = [
  { key: 'vegetarian', label: 'Vegetarian', enabled: true, sortOrder: 1 },
  { key: 'non_vegetarian', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 2 },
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
      { key: 'mocktails', label: 'Mocktails / Zero-Proof', enabled: true },
      { key: 'wine_beer', label: 'Beer & Wine', enabled: true },
      { key: 'craft_cocktails', label: 'Craft Cocktails', enabled: true },
      { key: 'spirits', label: 'Spirits / Hard Liquor', enabled: true },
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
      { key: 'mocktails', label: 'Mocktails / Zero-Proof', enabled: true },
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

const BENTO_CARD_CLASS =
  'rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none';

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
  return existing.map((opt, idx) => ({
    key: String(opt?.key || `meal_${idx + 1}`),
    label: String(opt?.label || `Meal ${idx + 1}`),
    enabled: opt?.enabled !== false,
    isNonVeg: Boolean(opt?.isNonVeg),
    sortOrder: Number(opt?.sortOrder ?? idx + 1),
  }));
}

function hydrateBeverageOptions(existing: any[] | undefined): BeverageOptionDraft[] {
  if (!Array.isArray(existing)) return [];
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

  // Losslessly hydrate legacy boolean flags into the unified question list when absent.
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

  // Merge legacy hospitalityDirectory phones only when not already represented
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
      className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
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
  badge,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  badge?: string;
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
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-medium text-slate-900 dark:text-white leading-snug">
            {label}
          </span>
          {badge && (
            <span className="h-5 px-1.5 rounded-md bg-slate-100 dark:bg-[#23252c] border border-slate-200/75 dark:border-white/10 text-[10px] font-medium text-slate-500 dark:text-zinc-400 inline-flex items-center whitespace-nowrap">
              {badge}
            </span>
          )}
        </div>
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

function resolvePendingTab(): ConfigTabId | null {
  if (typeof window === 'undefined') return null;
  try {
    const pending = window.sessionStorage.getItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
    if (!pending) return null;
    window.sessionStorage.removeItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
    const map: Record<string, ConfigTabId> = {
      tiers: 'groups',
      groups: 'groups',
      function_groups: 'groups',
      rsvp_meals: 'meals',
      meals: 'meals',
      rsvp: 'rsvp',
      questions: 'rsvp',
      support_privacy: 'travel_privacy',
      travel: 'travel_privacy',
      privacy: 'travel_privacy',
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
  onRefresh,
  onNavigateSubTab,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const [activeTab, setActiveTab] = useState<ConfigTabId>(() => resolvePendingTab() || 'meals');
  const [customComposerOpen, setCustomComposerOpen] = useState(false);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(
    null
  );
  const hydratedWeddingIdRef = useRef<string | null>(null);
  const scrollPaneRef = useRef<HTMLDivElement | null>(null);

  const [deleteGroupTarget, setDeleteGroupTarget] = useState<{
    groupId: string;
    label: string;
    anchor: HTMLElement | null;
  } | null>(null);

  const buildInitialRsvpConfig = (wed: any) => ({
    ...(wed?.rsvpConfig || {}),
    askMeals: wed?.rsvpConfig?.askMeals !== false,
    mealQuestionLabel: String(
      wed?.rsvpConfig?.mealQuestionLabel || 'Meal & Dietary Preference'
    ),
    askFoodAllergies: wed?.rsvpConfig?.askFoodAllergies !== false,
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
  });

  const [groups, setGroupsRaw] = useState<any[]>(() => readWeddingFunctionGroupsClient(wedding));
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
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSyncKey]);

  // Honor deep-link storage if updated while component stays mounted
  useEffect(() => {
    const pending = resolvePendingTab();
    if (pending) setActiveTab(pending);
  }, [externalSyncKey]);

  const handleSelectTab = (tabId: ConfigTabId) => {
    setActiveTab(tabId);
    scrollPaneRef.current?.scrollTo({ top: 0 });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let targetIdx: number | null = null;
    if (e.key === 'ArrowRight') targetIdx = (idx + 1) % CONFIG_TABS.length;
    else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + CONFIG_TABS.length) % CONFIG_TABS.length;
    else if (e.key === 'Home') targetIdx = 0;
    else if (e.key === 'End') targetIdx = CONFIG_TABS.length - 1;
    if (targetIdx === null) return;
    e.preventDefault();
    const nextTab = CONFIG_TABS[targetIdx];
    handleSelectTab(nextTab.id);
    const el = document.getElementById(`rsvp-tab-${nextTab.id}`);
    el?.focus();
  };

  const applyStarterPreset = (preset: (typeof UNIFIED_STARTER_PRESETS)[number]) => {
    setDietaryPreset(preset.dietaryPresetValue);
    setEditingDietKey(null);
    setEditingBeverageKey(null);
    setRsvpConfig((prev: any) => ({
      ...prev,
      presetSource: preset.key,
      dietaryOptions: preset.dietaryOptions.map((o) => ({ ...o })),
      beverageConfig: {
        enabled: preset.beverageEnabled,
        label: prev?.beverageConfig?.label || 'Drinks & Bar Preference',
        options: preset.beverageEnabled
          ? hydrateBeverageOptions(
              Array.isArray(prev?.beverageConfig?.options) && prev.beverageConfig.options.length > 0
                ? prev.beverageConfig.options
                : preset.beverageOptions
            )
          : hydrateBeverageOptions(prev?.beverageConfig?.options),
      },
    }));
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
      setActiveTab('rsvp');
      setNotice({
        text: 'Livestream URL must start with https:// or http://.',
        tone: 'error',
      });
      return;
    }
    if (!giftRegistryUrlValid) {
      setActiveTab('rsvp');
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
        askFoodAllergies: rsvpConfig?.askFoodAllergies !== false,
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
        // Keep legacy 4 preset toggles synced for frozen Zone 1B safety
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

      // Derive hospitalityDirectory from active helpdesk contacts for legacy/Zone 1B consumers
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
  const beverageEnabled = Boolean(rsvpConfig?.beverageConfig?.enabled);
  const askMealsEnabled = rsvpConfig?.askMeals !== false;
  const askHotelStayEnabled = rsvpConfig?.askHotelStay !== false;
  const askPickupEnabled = rsvpConfig?.askPickupNeed !== false;
  const idProofEnabled = Boolean(rsvpConfig?.requireIdProofForOutstation);
  const hasDeadline = Boolean(String(rsvpConfig?.rsvpDeadline || '').trim());

  const customQuestionCount = useMemo(() => {
    const qList: HospQuestionDraft[] = Array.isArray(rsvpConfig?.questions)
      ? rsvpConfig.questions
      : [];
    return qList.filter(
      (q) =>
        q.key !== 'stay_needed' &&
        q.key !== 'arrival_travel' &&
        !STANDARD_CARE_ENGAGEMENT_KEYS.has(q.key)
    ).length;
  }, [rsvpConfig?.questions]);

  // Semantic canonical deduplication for quick-add meal & drink chips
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

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {/* Clean Top Toolbar — 4-Tab Apple Segmented Switcher + Save Controls (Zero Duplicate Title) */}
      <div className="shrink-0 mb-4 rounded-2xl bg-white/95 dark:bg-[#14151a]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 px-2.5 sm:px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
        <div
          role="tablist"
          aria-label="RSVP and rules sections"
          className="flex items-center gap-1 rounded-xl bg-slate-100/90 dark:bg-[#1c1e24] p-1 border border-slate-200/70 dark:border-white/[0.08] overflow-x-auto scrollbar-none max-w-full min-w-0"
        >
          {CONFIG_TABS.map((tab, idx) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`rsvp-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`rsvp-panel-${tab.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => handleSelectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`min-h-[44px] md:min-h-0 md:h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer border transition-colors motion-reduce:transition-none ${
                  active
                    ? 'bg-white dark:bg-[#14151a] text-slate-950 dark:text-white border-slate-200/80 dark:border-white/12 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-none'
                    : 'bg-transparent text-slate-600 dark:text-zinc-400 border-transparent hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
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
              className="tahoe-touch-target relative h-9 w-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none"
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
            className="tahoe-touch-target relative h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap transition-colors motion-reduce:transition-none"
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>

      {/* Active Tab Content resting directly on the dotted canvas */}
      <div
        ref={scrollPaneRef}
        data-testid="rsvp-rules-scroll-pane"
        className="@container flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-none pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8 pr-0.5"
      >
        {/* ── TAB 1: MEALS & DRINKS (3 Distinct White Bento Cards) ── */}
        {activeTab === 'meals' && (
          <div
            id="rsvp-panel-meals"
            role="tabpanel"
            aria-labelledby="rsvp-tab-meals"
            className="space-y-5"
          >
            {/* Card 1A: Quick Menu Templates */}
            <section className={BENTO_CARD_CLASS}>
              <div className="space-y-3.5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Quick Menu Templates
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Quick-fill meal &amp; drink options below in one click — you can still edit or delete any option afterward.
                  </p>
                </div>
                <div className="grid grid-cols-2 @[560px]:grid-cols-3 @[960px]:grid-cols-6 gap-2.5">
                  {UNIFIED_STARTER_PRESETS.map((preset) => {
                    const active = isPresetActive(preset);
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        disabled={isReadOnly}
                        aria-pressed={active}
                        onClick={() => applyStarterPreset(preset)}
                        className={`min-h-[60px] rounded-xl p-3 text-left border flex flex-col justify-start gap-1 cursor-pointer transition-colors motion-reduce:transition-none disabled:opacity-45 disabled:cursor-not-allowed ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                            : 'bg-slate-50/75 dark:bg-[#17181b] text-slate-900 dark:text-white border-slate-200/85 dark:border-white/10 hover:bg-slate-100/90 dark:hover:bg-[#22242c]'
                        }`}
                      >
                        <span className="text-xs font-semibold leading-tight">
                          {preset.label}
                        </span>
                        <span
                          className={`text-[10.5px] leading-snug ${
                            active ? 'text-teal-50/90' : 'text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {preset.subtitle}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Cards 1B & 1C: Separate Side-by-Side Bento Cards */}
            <div className="grid grid-cols-1 @[780px]:grid-cols-2 gap-5 items-start">
              {/* Card 1B: Meal & Dietary Options */}
              <section className={`${BENTO_CARD_CLASS} space-y-4 min-w-0`}>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/75 dark:border-white/[0.08] min-h-[48px]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Utensils
                        className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                        strokeWidth={1.75}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Meal &amp; Dietary Options
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-6">
                      Shown on RSVP and synced to the Caterer Sheet.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 pt-0.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Ask guests
                    </span>
                    <CompactSwitch
                      disabled={isReadOnly}
                      checked={askMealsEnabled}
                      onChange={(v) => setRsvpConfig((prev: any) => ({ ...prev, askMeals: v }))}
                      ariaLabel="Ask guests for meal and dietary options"
                    />
                  </div>
                </div>

                {askMealsEnabled ? (
                  <div className="space-y-3.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Question shown to guests
                      </span>
                      <input
                        type="text"
                        disabled={isReadOnly}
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
                      {dietaryList.map((opt) => (
                        <div key={opt.key} className="flex items-center gap-2.5 py-2.5">
                          <CompactSwitch
                            checked={opt.enabled}
                            disabled={isReadOnly}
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

                          {editingDietKey === opt.key ? (
                            <div className="flex-1 flex items-center gap-1.5 min-w-0">
                              <input
                                type="text"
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
                                className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                              />
                              <button
                                type="button"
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
                            <div className="flex items-center gap-1.5 sm:gap-0.5 shrink-0">
                              <button
                                type="button"
                                aria-label={`Edit ${opt.label}`}
                                onClick={() => {
                                  setEditingDietKey(opt.key);
                                  setEditingDietLabel(opt.label);
                                }}
                                className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${opt.label}`}
                                onClick={() =>
                                  setRsvpConfig((prev: any) => ({
                                    ...prev,
                                    presetSource: 'custom',
                                    dietaryOptions: dietaryList.filter((d) => d.key !== opt.key),
                                  }))
                                }
                                className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {!isReadOnly && (
                      <>
                        {visibleDietQuickChips.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                              Quick add:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {visibleDietQuickChips.map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => addDietaryOption(chip.label, chip.isNonVeg)}
                                  className="min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none"
                                >
                                  <Plus className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                  <span>{chip.label}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newDietLabel}
                            onChange={(e) => setNewDietLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addDietaryOption(newDietLabel);
                              }
                            }}
                            placeholder="Add meal option (e.g. Pescatarian)"
                            className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={!newDietLabel.trim()}
                            onClick={() => addDietaryOption(newDietLabel)}
                            className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Add</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl bg-slate-50/70 dark:bg-[#17181b] border border-dashed border-slate-200 dark:border-white/10 px-3.5 py-3">
                    Meal selection hidden on guest invite.
                  </p>
                )}

                <div className="pt-3 border-t border-slate-200/75 dark:border-white/[0.08]">
                  <InsetSwitchRow
                    disabled={isReadOnly}
                    checked={rsvpConfig?.askFoodAllergies !== false}
                    onChange={(v) =>
                      setRsvpConfig((prev: any) => ({ ...prev, askFoodAllergies: v }))
                    }
                    label="Ask for Food Allergies"
                    description="Adds a dedicated allergy note box synced to the Caterer Sheet & exports."
                  />
                </div>
              </section>

              {/* Card 1C: Drinks & Bar Options */}
              <section className={`${BENTO_CARD_CLASS} space-y-4 min-w-0`}>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200/75 dark:border-white/[0.08] min-h-[48px]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <Wine
                        className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                        strokeWidth={1.75}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        Drinks &amp; Bar Options
                      </h3>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 pl-6">
                      Turn off for dry celebrations.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 pt-0.5">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      Ask guests
                    </span>
                    <CompactSwitch
                      disabled={isReadOnly}
                      checked={beverageEnabled}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({
                          ...prev,
                          beverageConfig: {
                            ...(prev?.beverageConfig || {
                              label: 'Drinks & Bar Preference',
                              options: [],
                            }),
                            enabled: v,
                          },
                        }))
                      }
                      ariaLabel="Ask guests for drinks and bar options"
                    />
                  </div>
                </div>

                {beverageEnabled ? (
                  <div className="space-y-3.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Question shown to guests
                      </span>
                      <input
                        type="text"
                        disabled={isReadOnly}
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

                    {beverageOptions.length > 0 && (
                      <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                        {beverageOptions.map((opt) => (
                          <div key={opt.key} className="flex items-center gap-2.5 py-2.5">
                            <CompactSwitch
                              checked={opt.enabled}
                              disabled={isReadOnly}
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

                            {editingBeverageKey === opt.key ? (
                              <div className="flex-1 flex items-center gap-1.5 min-w-0">
                                <input
                                  type="text"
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
                                  className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-900 dark:text-white"
                                />
                                <button
                                  type="button"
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
                              <div className="flex items-center gap-1.5 sm:gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Edit ${opt.label}`}
                                  onClick={() => {
                                    setEditingBeverageKey(opt.key);
                                    setEditingBeverageLabel(opt.label);
                                  }}
                                  className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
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
                                  className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {!isReadOnly && (
                      <>
                        {visibleDrinkQuickChips.length > 0 && (
                          <div className="space-y-1.5">
                            <span className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                              Quick add:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {visibleDrinkQuickChips.map((chip) => (
                                <button
                                  key={chip}
                                  type="button"
                                  onClick={() => addBeverageOption(chip)}
                                  className="min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none"
                                >
                                  <Plus className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                                  <span>{chip}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newBeverageLabel}
                            onChange={(e) => setNewBeverageLabel(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                addBeverageOption(newBeverageLabel);
                              }
                            }}
                            placeholder="Add drink option (e.g. Fresh Juices)"
                            className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={!newBeverageLabel.trim()}
                            onClick={() => addBeverageOption(newBeverageLabel)}
                            className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                            <span>Add</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl bg-slate-50/70 dark:bg-[#17181b] border border-dashed border-slate-200 dark:border-white/10 px-3.5 py-3">
                    Drinks &amp; bar preferences are hidden on the guest invite and Caterer Sheet.
                  </p>
                )}
              </section>
            </div>
          </div>
        )}

        {/* ── TAB 2: RSVP & QUESTIONS (3 Distinct White Bento Cards) ── */}
        {activeTab === 'rsvp' && (
          <div
            id="rsvp-panel-rsvp"
            role="tabpanel"
            aria-labelledby="rsvp-tab-rsvp"
            className="grid grid-cols-1 @[860px]:grid-cols-12 gap-5 items-start"
          >
            {/* Left Column: 2 Stacked Separate White Bento Cards */}
            <div className="@[860px]:col-span-5 space-y-5 min-w-0">
              {/* Card 2A: RSVP Rules & Etiquette */}
              <section className={`${BENTO_CARD_CLASS} space-y-3`}>
                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08]">
                  <HeartHandshake
                    className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    RSVP Rules &amp; Etiquette
                  </h3>
                </div>

                <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                  {/* Deadline + Visually Nested Lock Row */}
                  <div className="pb-3.5 space-y-2.5">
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
                        className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs"
                      />
                    </label>
                    <div
                      className={`ml-3 pl-3.5 border-l-2 border-slate-200 dark:border-white/12 transition-opacity motion-reduce:transition-none ${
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

                  <div className="py-3">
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

                  <div className="py-3">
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

                  <div className="py-3 space-y-2.5">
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

                  <div className="pt-3 space-y-2.5">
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
                        className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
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
              </section>

              {/* Card 2B: Standard Guest Care & Engagement */}
              <section className={`${BENTO_CARD_CLASS} space-y-3`}>
                <div className="flex items-center gap-2 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08]">
                  <Accessibility
                    className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Standard Guest Care &amp; Engagement
                  </h3>
                </div>
                <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                  {STANDARD_CARE_TOGGLES.map((item) => (
                    <div key={item.presetKey} className="py-2.5 first:pt-0 last:pb-0">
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
              </section>
            </div>

            {/* Right Column: Card 2C — Custom Questions */}
            <section className={`${BENTO_CARD_CLASS} @[860px]:col-span-7 space-y-4 min-w-0`}>
              <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-slate-200/75 dark:border-white/[0.08]">
                <div className="flex items-center gap-2 min-w-0">
                  <ListChecks
                    className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Custom Questions
                  </h3>
                  <span className="h-5 px-2 rounded-md bg-slate-100 dark:bg-[#23252c] text-[11px] font-medium text-slate-600 dark:text-zinc-300 inline-flex items-center tabular-nums whitespace-nowrap shrink-0">
                    {customQuestionCount} added
                  </span>
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    aria-expanded={customComposerOpen}
                    onClick={() => setCustomComposerOpen((v) => !v)}
                    className="tahoe-touch-target relative h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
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
            </section>
          </div>
        )}

        {/* ── TAB 3: FUNCTION GROUPS (Header Strip + 2-Col Distinct White Bento Cards) ── */}
        {activeTab === 'groups' && (
          <div
            id="rsvp-panel-groups"
            role="tabpanel"
            aria-labelledby="rsvp-tab-groups"
            className="space-y-5"
          >
            <section className={`${BENTO_CARD_CLASS} flex flex-wrap items-center justify-between gap-3`}>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Users
                    className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Function Groups
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Control invited ceremonies, seat caps, and stay/travel prompts. Changes sync automatically to assigned families.
                </p>
              </div>
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={addFunctionGroup}
                  className="tahoe-touch-target relative h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors motion-reduce:transition-none"
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Add Group</span>
                </button>
              )}
            </section>

            {groups.length === 0 ? (
              <section className={`${BENTO_CARD_CLASS} text-center py-8`}>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  No function groups yet. Add a group to control default ceremonies, seat caps, and stay/travel questions.
                </p>
              </section>
            ) : (
              <div className="grid grid-cols-1 @[760px]:grid-cols-2 gap-5">
                {groups.map((g, gIdx) => {
                  const gid = String(g.groupId || g.tierId || `fg_${gIdx}`);
                  const familyCount = Number(g.householdCount ?? 0);
                  const gCerIds = new Set((g.ceremonyIds || []).map(String));
                  const qVis = g.questionVisibility || {};
                  return (
                    <section key={gid} className={`${BENTO_CARD_CLASS} space-y-3.5 min-w-0`}>
                      {/* Header Row */}
                      <div className="flex items-center gap-2 min-w-0">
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
                          aria-label="Function group name"
                          className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs font-semibold text-slate-900 dark:text-white"
                        />
                        <span className="h-6 px-2 rounded-lg bg-slate-100 dark:bg-[#23252c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center tabular-nums whitespace-nowrap shrink-0">
                          {familyCount} {familyCount === 1 ? 'family' : 'families'}
                        </span>
                        {!isReadOnly && (
                          <div className="flex items-center gap-1.5 sm:gap-0.5 shrink-0">
                            <button
                              type="button"
                              aria-label={`Duplicate ${g.label || 'group'}`}
                              onClick={() => duplicateFunctionGroup(g)}
                              className="tahoe-touch-target relative w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#22242c] inline-flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${g.label || 'group'}`}
                              onClick={(e) =>
                                setDeleteGroupTarget({
                                  groupId: gid,
                                  label: g.label || 'Function Group',
                                  anchor: e.currentTarget,
                                })
                              }
                              className="tahoe-touch-target relative w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer shrink-0"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Capacity Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-3">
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
                            className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs tabular-nums disabled:opacity-55"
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
                            className="h-9 w-full rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                          >
                            <option value="sahparivar">Entire Family (Sahparivar)</option>
                            <option value="named_only">Named Members Only</option>
                            <option value="couple">Couple (2 Seats)</option>
                            <option value="individual">Individual (1 Seat)</option>
                          </SalonSelect>
                        </label>
                      </div>

                      {/* Default Invited Ceremonies */}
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
                                      : 'bg-slate-50 dark:bg-[#17181b] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/12'
                                  }`}
                                >
                                  {cer.title}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Per-Group Prompt Overrides Footer */}
                      <div className="pt-3 border-t border-slate-200/75 dark:border-white/[0.08] divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                        <div className={askHotelStayEnabled ? 'py-1.5' : 'py-1.5 opacity-60'}>
                          <InsetSwitchRow
                            disabled={isReadOnly}
                            checked={qVis.showStayNeeded !== false}
                            badge={!askHotelStayEnabled ? 'Off globally' : undefined}
                            onChange={(v) =>
                              setGroups((prev) =>
                                prev.map((row, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...row,
                                        questionVisibility: { ...qVis, showStayNeeded: v },
                                      }
                                    : row
                                )
                              )
                            }
                            label="Ask Hotel Stay"
                          />
                        </div>
                        <div className={askPickupEnabled ? 'py-1.5' : 'py-1.5 opacity-60'}>
                          <InsetSwitchRow
                            disabled={isReadOnly}
                            checked={qVis.showTravelArrival !== false}
                            badge={!askPickupEnabled ? 'Off globally' : undefined}
                            onChange={(v) =>
                              setGroups((prev) =>
                                prev.map((row, idx) =>
                                  idx === gIdx
                                    ? {
                                        ...row,
                                        questionVisibility: { ...qVis, showTravelArrival: v },
                                      }
                                    : row
                                )
                              )
                            }
                            label="Ask Travel & Pickup"
                          />
                        </div>
                        <div className="py-1.5">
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
                            label="Ask Care & Accessibility"
                          />
                        </div>
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── TAB 4: TRAVEL, SUPPORT & PRIVACY (3 Distinct White Bento Cards) ── */}
        {activeTab === 'travel_privacy' && (
          <div
            id="rsvp-panel-travel-privacy"
            role="tabpanel"
            aria-labelledby="rsvp-tab-travel-privacy"
            className="grid grid-cols-1 @[780px]:grid-cols-2 gap-5 items-start"
          >
            {/* Left Column: 2 Stacked Separate White Bento Cards */}
            <div className="space-y-5 min-w-0">
              {/* Card 4A: Travel, Stay & Check-In */}
              <section className={`${BENTO_CARD_CLASS} space-y-3.5`}>
                <div className="pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08]">
                  <div className="flex items-center gap-2">
                    <Hotel
                      className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                      strokeWidth={1.75}
                    />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Travel, Stay &amp; Check-In
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 pl-6">
                    Wedding-wide hospitality rules. Turning a master switch off overrides all Function Groups.
                  </p>
                </div>

                <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                  <div className="pb-3">
                    <InsetSwitchRow
                      disabled={isReadOnly}
                      checked={askHotelStayEnabled}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askHotelStay: v }))
                      }
                      label="Ask Hotel Stay"
                      description="Prompts Domestic & NRI guests for hotel accommodation needs."
                    />
                  </div>

                  <div className="py-3 space-y-3">
                    <InsetSwitchRow
                      disabled={isReadOnly}
                      checked={askPickupEnabled}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askPickupNeed: v }))
                      }
                      label="Ask Airport / Station Pickup"
                      description="Collects arrival & departure pickup details for Domestic & NRI guests."
                    />
                    <div
                      className={`ml-3 pl-3.5 border-l-2 border-slate-200 dark:border-white/12 transition-opacity motion-reduce:transition-none ${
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
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/75 dark:border-white/[0.08] space-y-3">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                    Standard Hotel Check-In &amp; Check-Out
                  </span>
                  <div className="grid grid-cols-2 gap-3">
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
              </section>

              {/* Card 4B: Guest Helpdesk Contacts */}
              <section className={`${BENTO_CARD_CLASS} space-y-3.5`}>
                <div className="flex flex-wrap items-start justify-between gap-2.5 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Phone
                        className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                        strokeWidth={1.75}
                      />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        Guest Helpdesk Contacts
                      </h3>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 pl-6">
                      Shown inside Guest Portal Helpdesk. Toggle off any desk you don&apos;t need.
                    </p>
                  </div>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setAddingDesk((v) => !v)}
                      className="tahoe-touch-target relative h-8 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3 h-3" strokeWidth={1.75} />
                      <span>Add Contact</span>
                    </button>
                  )}
                </div>

                {addingDesk && !isReadOnly && (
                  <div className="rounded-xl bg-slate-50/80 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <SalonSelect
                        aria-label="Desk role"
                        value={newDeskCategory}
                        onChange={(e) =>
                          setNewDeskCategory(
                            e.target.value as HelpdeskContactDraft['category']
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
                        value={newDeskLabel}
                        onChange={(e) => setNewDeskLabel(e.target.value)}
                        placeholder="Label (e.g. Lobby Desk)"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                        className="tahoe-touch-target h-8 px-3 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] text-xs font-medium text-slate-600 dark:text-zinc-300 cursor-pointer"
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
                  <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl border border-dashed border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-[#17181b]/60 px-3.5 py-3 text-center">
                    No helpdesk numbers added yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                    {helpdeskContacts.map((desk) => {
                      const isEditing = editingDeskId === desk.contactId;
                      return (
                        <div key={desk.contactId} className="py-2.5 first:pt-0 last:pb-0 space-y-2.5">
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
                                  className="tahoe-touch-target w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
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
                            <div className="pl-11 space-y-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
              </section>
            </div>

            {/* Right Column: Card 4C — Guest ID & Venue Privacy */}
            <section className={`${BENTO_CARD_CLASS} space-y-3.5 min-w-0`}>
              <div className="pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08]">
                <div className="flex items-center gap-2">
                  <ShieldCheck
                    className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                    strokeWidth={1.75}
                  />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Guest ID &amp; Venue Privacy
                  </h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 pl-6">
                  Control ID collection, automatic masking, and private venue visibility.
                </p>
              </div>

              <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                <div className="pb-3.5 space-y-3">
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
                    className={`ml-3 pl-3.5 border-l-2 border-slate-200 dark:border-white/12 transition-opacity motion-reduce:transition-none ${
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

                <div className="py-3.5">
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

                <div className="pt-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 min-w-0">
                    <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span>Retention &amp; auto-delete schedules are configured under Settings.</span>
                  </span>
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
            </section>
          </div>
        )}
      </div>

      {/* Confirm Delete Function Group */}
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
