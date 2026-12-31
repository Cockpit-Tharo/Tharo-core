'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Gift,
  HeartHandshake,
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
  type HospQuestionDraft,
} from './PlannerRsvpQuestionsEditor';
import {
  WeddingSectionScrollRail,
  useSectionHighlightPulse,
  type WeddingScrollRailSection,
} from './WeddingSectionScrollRail';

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
  'Beer & Wine',
  'Craft Cocktails',
  'Spirits / Hard Liquor',
] as const;

const UNIFIED_STARTER_PRESETS: Array<{
  key: string;
  label: string;
  dietaryPresetValue: 'pure_veg' | 'jain' | 'non_veg_bar' | 'custom';
  beverageEnabled: boolean;
  dietaryOptions: DietaryOptionDraft[];
  beverageOptions?: BeverageOptionDraft[];
}> = [
  {
    key: 'pure_veg',
    label: 'Pure Veg',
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
    dietaryPresetValue: 'jain',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 1 },
      { key: 'satvik', label: 'Satvik Veg', enabled: true, sortOrder: 2 },
      { key: 'veg', label: 'Regular Veg', enabled: true, sortOrder: 3 },
    ],
  },
  {
    key: 'classic_indian',
    label: 'Classic Indian',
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
    label: 'Cocktail & Full Bar',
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

const DESK_CATEGORY_LABELS: Record<HelpdeskContactDraft['category'], string> = {
  hotel_desk: 'Hotel Desk',
  transport: 'Transport Desk',
  medical_wheelchair: 'Medical / Care',
  planner_desk: 'Concierge',
  emergency: 'Emergency',
};

const STUDIO_SECTIONS: WeddingScrollRailSection[] = [
  { id: 'section-meals-drinks', indexLabel: '01', title: 'Meals & Drinks', tier: 'major' },
  { id: 'section-rsvp-questions', indexLabel: '02', title: 'RSVP & Questions', tier: 'major' },
  { id: 'section-function-groups', indexLabel: '03', title: 'Function Groups', tier: 'major' },
  { id: 'section-support-privacy', indexLabel: '04', title: 'Support & Privacy', tier: 'major' },
];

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
    const altKey =
      presetKey === 'wheelchair_assist'
        ? 'wheelchair_need'
        : presetKey === 'baby_crib'
        ? 'crib_need'
        : presetKey;
    if (rawList.some((q) => q.key === presetKey || q.key === altKey)) return;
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
      className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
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

export function WeddingInviteConfigPanel({
  wedding,
  ceremonies,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onNavigateSubTab,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const { pulsedId, pulseSection } = useSectionHighlightPulse();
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
    if (switchedWedding) setNotice(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSyncKey]);

  const jumpToSection = useCallback(
    (sectionId: string) => {
      pulseSection(sectionId);
      const target = document.getElementById(sectionId);
      const container = scrollContainerRef.current;
      if (target && container && container.scrollHeight > container.clientHeight + 8) {
        const elRect = target.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        const top = Math.max(0, elRect.top - cRect.top + container.scrollTop - 10);
        container.scrollTo({ top, behavior: 'smooth' });
      } else {
        target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [pulseSection]
  );

  // Support deep-link `Manage groups` from Households / Broadcast / Automate
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const pending = window.sessionStorage.getItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
      if (pending) {
        window.sessionStorage.removeItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
        const map: Record<string, string> = {
          tiers: 'section-function-groups',
          rsvp_meals: 'section-meals-drinks',
          support_privacy: 'section-support-privacy',
        };
        const targetId = map[pending];
        if (targetId) {
          const timer = window.setTimeout(() => jumpToSection(targetId), 120);
          return () => window.clearTimeout(timer);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [jumpToSection]);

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

  const handleSaveAll = async () => {
    if (isReadOnly) return;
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
  const idProofEnabled = Boolean(rsvpConfig?.requireIdProofForOutstation);

  const presentDietLabels = new Set(dietaryList.map((d) => d.label.trim().toLowerCase()));
  const visibleDietQuickChips = QUICK_DIET_SUGGESTIONS.filter(
    (s) => !presentDietLabels.has(s.label.toLowerCase())
  );
  const presentDrinkLabels = new Set(beverageOptions.map((d) => d.label.trim().toLowerCase()));
  const visibleDrinkQuickChips = QUICK_DRINK_SUGGESTIONS.filter(
    (label) => !presentDrinkLabels.has(label.toLowerCase())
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

  const sectionCardClass = (id: string) =>
    `scroll-mt-4 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 transition-shadow ${
      pulsedId === id ? 'ring-2 ring-teal-500/45' : ''
    }`;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />

      {/* Sticky Studio Header — Zero Dots, Single Save Action */}
      <div className="shrink-0 mb-2.5 ml-3.5 rounded-2xl bg-white/90 dark:bg-[#14151a]/95 backdrop-blur-md border border-slate-200/80 dark:border-white/10 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight truncate">
            RSVP &amp; Rules
          </h2>
          {isDirty && (
            <span className="h-6 px-2 rounded-lg bg-amber-500/12 border border-amber-500/25 text-[11px] font-semibold text-amber-800 dark:text-amber-200 inline-flex items-center whitespace-nowrap">
              Unsaved changes
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {onRefresh && (
            <button
              type="button"
              aria-label="Refresh RSVP and rules"
              onClick={async () => {
                setLocalRefreshing(true);
                try {
                  await Promise.resolve(onRefresh());
                } finally {
                  setLocalRefreshing(false);
                }
              }}
              className="tahoe-touch-target relative h-9 w-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing || localRefreshing ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
              />
            </button>
          )}
          <button
            type="button"
            disabled={isReadOnly || saving}
            onClick={() => void handleSaveAll()}
            className="tahoe-touch-target relative h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>

      {/* Scrollable 4-Section Studio with WeddingSectionScrollRail */}
      <div className="flex-1 min-h-0 flex items-stretch gap-0.5 overflow-hidden">
        <WeddingSectionScrollRail
          sections={STUDIO_SECTIONS}
          scrollContainerRef={scrollContainerRef}
          externalActiveId={pulsedId}
          onJumpToSection={jumpToSection}
        />

        <div
          ref={scrollContainerRef}
          data-testid="rsvp-rules-scroll-pane"
          className="flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-none space-y-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6 pr-0.5"
        >
          {/* ── SECTION 1: MEALS & DRINKS ── */}
          <section id="section-meals-drinks" className={sectionCardClass('section-meals-drinks')}>
            <div className="space-y-4">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <Utensils className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    Meals &amp; Drinks
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
                  {UNIFIED_STARTER_PRESETS.map((preset) => {
                    const active = isPresetActive(preset);
                    return (
                      <button
                        key={preset.key}
                        type="button"
                        disabled={isReadOnly}
                        onClick={() => applyStarterPreset(preset)}
                        className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-medium border whitespace-nowrap shrink-0 cursor-pointer transition-colors disabled:opacity-40 ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                            : 'bg-slate-50 dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 border-slate-200/85 dark:border-white/12 hover:bg-slate-100 dark:hover:bg-[#22242c]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Left Column: Meals */}
                <div className="space-y-3 min-w-0">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Meal &amp; Dietary Options
                    </span>
                    <CompactSwitch
                      disabled={isReadOnly}
                      checked={askMealsEnabled}
                      onChange={(v) => setRsvpConfig((prev: any) => ({ ...prev, askMeals: v }))}
                      ariaLabel="Ask meal and dietary options"
                    />
                  </div>

                  {askMealsEnabled && (
                    <div className="space-y-2.5">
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
                        placeholder="Meal question title (e.g. Meal & Dietary Preference)"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />

                      <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                        {dietaryList.map((opt) => (
                          <div key={opt.key} className="flex items-center gap-2 py-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={opt.enabled}
                              aria-label={`Toggle ${opt.label}`}
                              disabled={isReadOnly}
                              onClick={() =>
                                setRsvpConfig((prev: any) => ({
                                  ...prev,
                                  dietaryOptions: dietaryList.map((d) =>
                                    d.key === opt.key ? { ...d, enabled: !d.enabled } : d
                                  ),
                                }))
                              }
                              className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 ${
                                opt.enabled
                                  ? 'bg-teal-600 dark:bg-teal-500'
                                  : 'bg-slate-300 dark:bg-[#2a2d36]'
                              }`}
                            >
                              <span
                                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                                  opt.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                                }`}
                              />
                            </button>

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
                                          dietaryOptions: dietaryList.map((d) =>
                                            d.key === opt.key ? { ...d, label: nextLbl } : d
                                          ),
                                        }));
                                      }
                                      setEditingDietKey(null);
                                    }
                                  }}
                                  className="flex-1 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs"
                                />
                                <button
                                  type="button"
                                  aria-label="Save option"
                                  onClick={() => {
                                    const nextLbl = normalizeMenuOptionLabel(editingDietLabel);
                                    if (nextLbl) {
                                      setRsvpConfig((prev: any) => ({
                                        ...prev,
                                        dietaryOptions: dietaryList.map((d) =>
                                          d.key === opt.key ? { ...d, label: nextLbl } : d
                                        ),
                                      }));
                                    }
                                    setEditingDietKey(null);
                                  }}
                                  className="w-7 h-7 rounded-lg text-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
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
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  aria-label={`Edit ${opt.label}`}
                                  onClick={() => {
                                    setEditingDietKey(opt.key);
                                    setEditingDietLabel(opt.label);
                                  }}
                                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Delete ${opt.label}`}
                                  onClick={() =>
                                    setRsvpConfig((prev: any) => ({
                                      ...prev,
                                      dietaryOptions: dietaryList.filter((d) => d.key !== opt.key),
                                    }))
                                  }
                                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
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
                            <div className="flex flex-wrap gap-1.5">
                              {visibleDietQuickChips.map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  onClick={() => addDietaryOption(chip.label, chip.isNonVeg)}
                                  className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" strokeWidth={1.75} />
                                  <span>{chip.label}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="flex gap-1.5">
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
                              placeholder="Add custom meal option..."
                              className="flex-1 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs"
                            />
                            <button
                              type="button"
                              disabled={!newDietLabel.trim()}
                              onClick={() => addDietaryOption(newDietLabel)}
                              className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Add</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  <div className="pt-2 border-t border-slate-200/75 dark:border-white/[0.08]">
                    <InsetSwitchRow
                      disabled={isReadOnly}
                      checked={rsvpConfig?.askFoodAllergies !== false}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askFoodAllergies: v }))
                      }
                      label="Ask for Food Allergies"
                      description="Adds an optional allergy note saved to Caterer Sheet & exports."
                    />
                  </div>
                </div>

                {/* Right Column: Drinks & Bar */}
                <div className="space-y-3 min-w-0">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                      <Wine className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" strokeWidth={1.75} />
                      <span>Drinks &amp; Bar Options</span>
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
                      ariaLabel="Ask drinks and bar options"
                    />
                  </div>

                  {beverageEnabled ? (
                    <div className="space-y-2.5">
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
                        placeholder="Drinks question title"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />

                      {beverageOptions.length > 0 && (
                        <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                          {beverageOptions.map((opt) => (
                            <div key={opt.key} className="flex items-center gap-2 py-2">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={opt.enabled}
                                aria-label={`Toggle ${opt.label}`}
                                disabled={isReadOnly}
                                onClick={() =>
                                  setRsvpConfig((prev: any) => ({
                                    ...prev,
                                    beverageConfig: {
                                      ...prev.beverageConfig,
                                      options: beverageOptions.map((d) =>
                                        d.key === opt.key ? { ...d, enabled: !d.enabled } : d
                                      ),
                                    },
                                  }))
                                }
                                className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 ${
                                  opt.enabled
                                    ? 'bg-teal-600 dark:bg-teal-500'
                                    : 'bg-slate-300 dark:bg-[#2a2d36]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                                    opt.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                                  }`}
                                />
                              </button>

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
                                            beverageConfig: {
                                              ...prev.beverageConfig,
                                              options: beverageOptions.map((d) =>
                                                d.key === opt.key ? { ...d, label: nextLbl } : d
                                              ),
                                            },
                                          }));
                                        }
                                        setEditingBeverageKey(null);
                                      }
                                    }}
                                    className="flex-1 h-8 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs"
                                  />
                                  <button
                                    type="button"
                                    aria-label="Save drink option"
                                    onClick={() => {
                                      const nextLbl = normalizeMenuOptionLabel(editingBeverageLabel);
                                      if (nextLbl) {
                                        setRsvpConfig((prev: any) => ({
                                          ...prev,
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
                                    className="w-7 h-7 rounded-lg text-teal-700 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" strokeWidth={1.75} />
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
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    aria-label={`Edit ${opt.label}`}
                                    onClick={() => {
                                      setEditingBeverageKey(opt.key);
                                      setEditingBeverageLabel(opt.label);
                                    }}
                                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Delete ${opt.label}`}
                                    onClick={() =>
                                      setRsvpConfig((prev: any) => ({
                                        ...prev,
                                        beverageConfig: {
                                          ...prev.beverageConfig,
                                          options: beverageOptions.filter((d) => d.key !== opt.key),
                                        },
                                      }))
                                    }
                                    className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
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
                            <div className="flex flex-wrap gap-1.5">
                              {visibleDrinkQuickChips.map((chip) => (
                                <button
                                  key={chip}
                                  type="button"
                                  onClick={() => addBeverageOption(chip)}
                                  className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" strokeWidth={1.75} />
                                  <span>{chip}</span>
                                </button>
                              ))}
                            </div>
                          )}

                          <div className="flex gap-1.5">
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
                              placeholder="Add custom drink option..."
                              className="flex-1 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs"
                            />
                            <button
                              type="button"
                              disabled={!newBeverageLabel.trim()}
                              onClick={() => addBeverageOption(newBeverageLabel)}
                              className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                            >
                              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                              <span>Add</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Turn on to collect per-guest beverage preferences on the RSVP form and Caterer Sheet.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* ── SECTION 2: RSVP POLICY & GUEST QUESTIONS ── */}
          <section id="section-rsvp-questions" className={sectionCardClass('section-rsvp-questions')}>
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <HeartHandshake className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  RSVP Policy &amp; Guest Questions
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Left Column: Hairline-divided RSVP Policy & Etiquette */}
                <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                  <div className="py-3 space-y-2.5">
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
                    <InsetSwitchRow
                      disabled={isReadOnly || !rsvpConfig?.rsvpDeadline}
                      checked={Boolean(rsvpConfig?.lockRsvpAfterDeadline)}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({
                          ...prev,
                          lockRsvpAfterDeadline: v,
                        }))
                      }
                      label="Lock RSVP edits after deadline"
                      description="Guests see your helpdesk contacts once closed."
                    />
                  </div>

                  <div className="py-3">
                    <InsetSwitchRow
                      disabled={isReadOnly}
                      checked={rsvpConfig?.allowMaybeRsvp !== false}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({ ...prev, allowMaybeRsvp: v }))
                      }
                      label='Allow "Maybe" Response'
                      description="Let undecided families reply tentatively."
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
                      description="Verified families can request an extra seat for approval."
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
                      description="Show a warm wishes box when a family cannot attend."
                    />
                    {(rsvpConfig?.collectDeclineBlessings !== false ||
                      Boolean(rsvpConfig?.livestreamUrl)) && (
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                          Livestream URL (optional)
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
                      </label>
                    )}
                  </div>

                  <div className="py-3 space-y-2.5">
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
                  <div className="py-3">
                    <InsetSwitchRow
                      disabled={isReadOnly}
                      checked={rsvpConfig?.askHotelStay !== false}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askHotelStay: v }))
                      }
                      label="Ask Hotel Stay Preference"
                      description="Asks outstation & eligible families if they need hotel accommodation."
                    />
                  </div>

                  <div className="py-3 space-y-2.5">
                    <InsetSwitchRow
                      disabled={isReadOnly}
                      checked={rsvpConfig?.askPickupNeed !== false}
                      onChange={(v) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askPickupNeed: v }))
                      }
                      label="Ask Airport / Station Pickup"
                      description="Collects arrival pickup need & flight/train timings inside RSVP."
                    />
                    {rsvpConfig?.askPickupNeed !== false && (
                      <InsetSwitchRow
                        disabled={isReadOnly}
                        checked={rsvpConfig?.allowTicketUploadInRsvp !== false}
                        onChange={(v) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            allowTicketUploadInRsvp: v,
                          }))
                        }
                        label="Allow Ticket Image / PDF Upload in Invite"
                        description="Lets guests upload ticket PDFs/screenshots in the invitation for auto-fill OCR."
                      />
                    )}
                  </div>
                </div>

                {/* Right Column: Unified Guest Questions CRUD */}
                <div className="space-y-2.5 min-w-0">
                  <div className="pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                      Guest Questions
                    </h4>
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
                  />
                </div>
              </div>
            </div>
          </section>

          {/* ── SECTION 3: FUNCTION GROUPS (2-Column Bento Grid) ── */}
          <section id="section-function-groups" className={sectionCardClass('section-function-groups')}>
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Function Groups
                  </h3>
                </div>
                {!isReadOnly && (
                  <button
                    type="button"
                    onClick={addFunctionGroup}
                    className="tahoe-touch-target relative h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    <span>Add Group</span>
                  </button>
                )}
              </div>

              {groups.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400 py-2">
                  No function groups yet. Add a group to control default ceremonies, seat caps, and stay/travel questions.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {groups.map((g, gIdx) => {
                    const gid = String(g.groupId || g.tierId || `fg_${gIdx}`);
                    const familyCount = Number(g.householdCount ?? 0);
                    const gCerIds = new Set((g.ceremonyIds || []).map(String));
                    const qVis = g.questionVisibility || {};
                    return (
                      <div
                        key={gid}
                        className="rounded-2xl bg-slate-50/70 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-3"
                      >
                        {/* Top row: name + N families plain pill + duplicate + delete */}
                        <div className="flex items-center gap-2">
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
                            className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs font-semibold text-slate-900 dark:text-white"
                          />
                          <span className="h-6 px-2 rounded-lg bg-slate-200/70 dark:bg-[#23252c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center tabular-nums whitespace-nowrap shrink-0">
                            {familyCount} {familyCount === 1 ? 'family' : 'families'}
                          </span>
                          {!isReadOnly && (
                            <>
                              <button
                                type="button"
                                aria-label={`Duplicate ${g.label || 'group'}`}
                                onClick={() => duplicateFunctionGroup(g)}
                                className="tahoe-touch-target relative w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-[#22242c] inline-flex items-center justify-center cursor-pointer shrink-0"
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
                            </>
                          )}
                        </div>

                        {/* Row 2: Seat Cap + Family Scope */}
                        <div className="grid grid-cols-1 sm:grid-cols-[110px_1fr] gap-2.5">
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

                        {/* Row 3: Default Invited Ceremonies chips */}
                        {ceremonies.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {ceremonies.map((cer: any) => {
                              const cid = String(cer._id);
                              const active = gCerIds.has(cid);
                              return (
                                <button
                                  key={cid}
                                  type="button"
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
                                  className={`h-7 px-2.5 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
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
                        )}

                        {/* Row 4: 3-toggle visibility strip (includes showAccessibility!) */}
                        <div className="pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08] divide-y divide-slate-200/60 dark:divide-white/[0.06]">
                          <InsetSwitchRow
                            disabled={isReadOnly}
                            checked={qVis.showStayNeeded !== false}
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
                          <InsetSwitchRow
                            disabled={isReadOnly}
                            checked={qVis.showTravelArrival !== false}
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
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* ── SECTION 4: SUPPORT, CHECK-IN & PRIVACY ── */}
          <section id="section-support-privacy" className={sectionCardClass('section-support-privacy')}>
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Support, Check-In &amp; Privacy
                </h3>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Left Column: Unified Helpdesk Contacts CRUD + Standard Hotel Check-In/Out */}
                <div className="space-y-4 min-w-0">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                      <span className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-slate-500" strokeWidth={1.75} />
                        <span>Guest Helpdesk Contacts</span>
                      </span>
                      {!isReadOnly && (
                        <button
                          type="button"
                          onClick={() => setAddingDesk((v) => !v)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" strokeWidth={1.75} />
                          <span>Add Desk Contact</span>
                        </button>
                      )}
                    </div>

                    {addingDesk && !isReadOnly && (
                      <div className="pb-3 border-b border-slate-200/75 dark:border-white/[0.08] space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                            className="h-8 px-3 rounded-lg border border-slate-200/85 dark:border-white/12 text-xs font-medium cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={!newDeskPhone.trim()}
                            onClick={addHelpdeskRow}
                            className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
                          >
                            Add Contact
                          </button>
                        </div>
                      </div>
                    )}

                    {helpdeskContacts.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 py-1">
                        No helpdesk numbers added yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-b border-slate-200/75 dark:border-white/[0.08]">
                        {helpdeskContacts.map((desk) => {
                          const isEditing = editingDeskId === desk.contactId;
                          return (
                            <div key={desk.contactId} className="py-2.5 space-y-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={desk.enabled !== false}
                                  aria-label={`Show ${desk.label}`}
                                  disabled={isReadOnly}
                                  onClick={() =>
                                    setHelpdeskContacts((prev) =>
                                      prev.map((d) =>
                                        d.contactId === desk.contactId
                                          ? { ...d, enabled: !(d.enabled !== false) }
                                          : d
                                      )
                                    )
                                  }
                                  className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 ${
                                    desk.enabled !== false
                                      ? 'bg-teal-600 dark:bg-teal-500'
                                      : 'bg-slate-300 dark:bg-[#2a2d36]'
                                  }`}
                                >
                                  <span
                                    className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                                      desk.enabled !== false
                                        ? 'translate-x-[18px]'
                                        : 'translate-x-[2px]'
                                    }`}
                                  />
                                </button>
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
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      aria-label={`Edit ${desk.label}`}
                                      onClick={() =>
                                        setEditingDeskId(isEditing ? null : desk.contactId)
                                      }
                                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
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
                                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                                    </button>
                                  </div>
                                )}
                              </div>

                              {isEditing && (
                                <div className="pl-11 grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Standard Hotel Check-In & Check-Out */}
                  <div className="space-y-2.5 pt-1">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white block">
                      Standard Hotel Check-In &amp; Check-Out
                    </span>
                    <div className="grid grid-cols-2 gap-2.5">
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
                      placeholder="Optional check-out note (e.g. Express bag drop at lobby from 9:30 AM)"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Right Column: Guest ID & Venue Privacy */}
                <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
                  <div className="py-3 space-y-3">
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
                      description="Requests government ID upload from Domestic & NRI guests for hotel check-in."
                    />

                    {/* Nested Auto-Mask control — visually indented & disabled when ID Proof is OFF */}
                    <div
                      className={`ml-3 pl-3.5 border-l-2 border-slate-200 dark:border-white/12 transition-opacity ${
                        idProofEnabled ? 'opacity-100' : 'opacity-45'
                      }`}
                    >
                      <InsetSwitchRow
                        disabled={isReadOnly || !idProofEnabled}
                        checked={maskSensitiveIds}
                        onChange={(v) => setMaskSensitiveIds(v)}
                        label="Auto-Mask Sensitive ID Digits"
                        description="Masks Aadhaar/Passport numbers server-side except last 4 digits."
                      />
                    </div>
                  </div>

                  <div className="py-3">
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
                      description="Applies to both invite links and verified guest sessions/calendar files."
                    />
                  </div>

                  <div className="py-3 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Lock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                      <span className="truncate">
                        ID &amp; gallery purge schedules live in Agency Settings.
                      </span>
                    </span>
                    {onNavigateSubTab && (
                      <button
                        type="button"
                        onClick={() => onNavigateSubTab('settings')}
                        className="text-teal-700 dark:text-teal-400 font-semibold hover:underline shrink-0 cursor-pointer"
                      >
                        Settings
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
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
