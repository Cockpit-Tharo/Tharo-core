'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Gift,
  HeartHandshake,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Tag,
  Trash2,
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
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';
import {
  PlannerRsvpQuestionsEditor,
  type HospQuestionDraft,
} from './PlannerRsvpQuestionsEditor';
import {
  WeddingSectionScrollRail,
  useConditionalSectionScrollRail,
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

type ConfigureSubTab = 'rsvp_meals' | 'tiers' | 'support_privacy';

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

const DEFAULT_MEAL_TAGS: DietaryOptionDraft[] = [
  { key: 'vegetarian', label: 'Vegetarian', enabled: true, sortOrder: 1 },
  { key: 'non_vegetarian', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 2 },
];

const QUICK_DRINK_SUGGESTIONS = [
  'Mocktails',
  'Cocktails',
  'Alcohol / Spirits',
  'Beer & Wine',
  'Soft Drinks',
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
    subtitle: 'Pure Veg & Jain · Dry menu',
    dietaryPresetValue: 'pure_veg',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'veg', label: 'Pure Veg', enabled: true, sortOrder: 1 },
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 2 },
    ],
  },
  {
    key: 'jain',
    label: 'Jain',
    subtitle: 'Jain & Regular Veg · Dry menu',
    dietaryPresetValue: 'jain',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 1 },
      { key: 'veg', label: 'Regular Veg', enabled: true, sortOrder: 2 },
    ],
  },
  {
    key: 'classic',
    label: 'Classic',
    subtitle: 'Veg, Jain & Non-Veg · Dry',
    dietaryPresetValue: 'custom',
    beverageEnabled: false,
    dietaryOptions: [
      { key: 'veg', label: 'Vegetarian', enabled: true, sortOrder: 1 },
      { key: 'jain', label: 'Jain (No Onion/Garlic)', enabled: true, sortOrder: 2 },
      { key: 'non_veg', label: 'Non-Vegetarian', enabled: true, isNonVeg: true, sortOrder: 3 },
    ],
  },
  {
    key: 'cocktail',
    label: 'Cocktail',
    subtitle: 'Full meals + Bar & Drinks',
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
      { key: 'spirits', label: 'Cocktails & Spirits', enabled: true },
    ],
  },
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

export function WeddingInviteConfigPanel({
  wedding,
  ceremonies,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onSaved,
}: WeddingInviteConfigPanelProps) {
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ConfigureSubTab>(() => {
    if (typeof window !== 'undefined') {
      try {
        const pending = window.sessionStorage.getItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
        if (pending === 'tiers' || pending === 'rsvp_meals' || pending === 'support_privacy') {
          window.sessionStorage.removeItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
          return pending;
        }
      } catch {
        // ignore storage errors
      }
    }
    return 'rsvp_meals';
  });
  const isDirtyRef = useRef(false);
  const hydratedWeddingIdRef = useRef<string | null>(null);
  const [deleteGroupTarget, setDeleteGroupTarget] = useState<{
    groupId: string;
    label: string;
    anchor: HTMLElement | null;
  } | null>(null);

  const [tiers, setTiersRaw] = useState<any[]>(() => readWeddingFunctionGroupsClient(wedding));
  const [rsvpConfig, setRsvpConfigRaw] = useState<any>(() => ({
    ...(wedding?.rsvpConfig || {}),
    dietaryOptions: hydrateDietaryOptions(wedding?.rsvpConfig?.dietaryOptions),
    beverageConfig: {
      enabled: Boolean(wedding?.rsvpConfig?.beverageConfig?.enabled),
      label: String(wedding?.rsvpConfig?.beverageConfig?.label || 'Bar / Drinks Preference'),
      options: hydrateBeverageOptions(wedding?.rsvpConfig?.beverageConfig?.options),
    },
    questions: Array.isArray(wedding?.rsvpConfig?.questions) ? wedding.rsvpConfig.questions : [],
    giftPolicy: wedding?.rsvpConfig?.giftPolicy || 'none',
    giftPolicyNote: String(wedding?.rsvpConfig?.giftPolicyNote || ''),
  }));
  const [dietaryPreset, setDietaryPresetRaw] = useState<string>(wedding?.dietaryPreset || 'custom');

  // Support & ID Privacy
  const STRUCTURED_DESK_IDS = useMemo(
    () =>
      new Set([
        'desk_hotel',
        'desk_transport',
        'desk_medical',
        'desk_concierge',
        'hd_hotel_desk',
        'hd_transport',
        'hd_medical',
        'hd_planner',
      ]),
    []
  );
  const readStructuredPhone = (wed: any, dirKey: string, deskIds: string[], cat: string) => {
    const dirVal = wed?.hospitalityDirectory?.[dirKey];
    if (typeof dirVal === 'string' && dirVal.trim()) return dirVal.trim();
    const list = Array.isArray(wed?.helpdeskContacts) ? wed.helpdeskContacts : [];
    const hit = list.find(
      (c: any) =>
        deskIds.includes(String(c?.contactId || c?.id || '').trim()) || String(c?.category || '') === cat
    );
    return String(hit?.phoneE164 || '').trim();
  };
  const [helpdeskContacts, setHelpdeskContactsRaw] = useState<any[]>(() =>
    (Array.isArray(wedding?.helpdeskContacts) ? wedding.helpdeskContacts : []).map((c: any, idx: number) => ({
      ...c,
      contactId: String(c?.contactId || c?.id || `hd_extra_${idx}`),
      id: String(c?.contactId || c?.id || `hd_extra_${idx}`),
      contactName: String(c?.contactName || c?.name || '').trim(),
      name: String(c?.contactName || c?.name || '').trim(),
    }))
  );
  const [hotelDeskPhone, setHotelDeskPhoneRaw] = useState<string>(() =>
    readStructuredPhone(wedding, 'hotelDeskPhone', ['hd_hotel_desk', 'desk_hotel'], 'hotel_desk')
  );
  const [transportDeskPhone, setTransportDeskPhoneRaw] = useState<string>(() =>
    readStructuredPhone(wedding, 'transportDeskPhone', ['hd_transport', 'desk_transport'], 'transport')
  );
  const [medicalDeskPhone, setMedicalDeskPhoneRaw] = useState<string>(() =>
    readStructuredPhone(
      wedding,
      'medicalDeskPhone',
      ['hd_medical', 'desk_medical'],
      'medical_wheelchair'
    )
  );
  const [plannerConciergePhone, setPlannerConciergePhoneRaw] = useState<string>(() =>
    readStructuredPhone(wedding, 'plannerConciergePhone', ['hd_planner', 'desk_concierge'], 'planner_desk')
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

  const setTiers: typeof setTiersRaw = (updater) => {
    isDirtyRef.current = true;
    setTiersRaw(updater);
  };
  const setRsvpConfig: typeof setRsvpConfigRaw = (updater) => {
    isDirtyRef.current = true;
    setRsvpConfigRaw(updater);
  };
  const setDietaryPreset: typeof setDietaryPresetRaw = (updater) => {
    isDirtyRef.current = true;
    setDietaryPresetRaw(updater);
  };
  const setHelpdeskContacts: typeof setHelpdeskContactsRaw = (updater) => {
    isDirtyRef.current = true;
    setHelpdeskContactsRaw(updater);
  };
  const setHotelDeskPhone: typeof setHotelDeskPhoneRaw = (updater) => {
    isDirtyRef.current = true;
    setHotelDeskPhoneRaw(updater);
  };
  const setTransportDeskPhone: typeof setTransportDeskPhoneRaw = (updater) => {
    isDirtyRef.current = true;
    setTransportDeskPhoneRaw(updater);
  };
  const setMedicalDeskPhone: typeof setMedicalDeskPhoneRaw = (updater) => {
    isDirtyRef.current = true;
    setMedicalDeskPhoneRaw(updater);
  };
  const setPlannerConciergePhone: typeof setPlannerConciergePhoneRaw = (updater) => {
    isDirtyRef.current = true;
    setPlannerConciergePhoneRaw(updater);
  };
  const setCheckInTime: typeof setCheckInTimeRaw = (updater) => {
    isDirtyRef.current = true;
    setCheckInTimeRaw(updater);
  };
  const setCheckOutTime: typeof setCheckOutTimeRaw = (updater) => {
    isDirtyRef.current = true;
    setCheckOutTimeRaw(updater);
  };
  const setMaskSensitiveIds: typeof setMaskSensitiveIdsRaw = (updater) => {
    isDirtyRef.current = true;
    setMaskSensitiveIdsRaw(updater);
  };

  // Inputs & Inline Edit State for Food / Drinks CRUD
  const [newDietLabel, setNewDietLabel] = useState('');
  const [editingDietKey, setEditingDietKey] = useState<string | null>(null);
  const [editingDietLabel, setEditingDietLabel] = useState('');
  const [newBeverageLabel, setNewBeverageLabel] = useState('');
  const [editingBeverageKey, setEditingBeverageKey] = useState<string | null>(null);
  const [editingBeverageLabel, setEditingBeverageLabel] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'info' | 'success' | 'error' } | null>(
    null
  );
  const configBarRef = useRef<HTMLDivElement | null>(null);
  const configScrollRef = useRef<HTMLDivElement | null>(null);
  const [isConfigBarCompact, setIsConfigBarCompact] = useState(false);
  const { pulsedId, pulseSection } = useSectionHighlightPulse();

  useEffect(() => {
    const el = configBarRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setIsConfigBarCompact(el.getBoundingClientRect().width < 520);
    measure();
    const obs = new ResizeObserver(measure);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  const externalSyncKey = useMemo(
    () =>
      JSON.stringify({
        id: wedding?._id || '',
        updatedAt: wedding?.updatedAt || '',
        fg: wedding?.functionGroups || wedding?.inviteTiers || [],
        rc: wedding?.rsvpConfig || null,
        hd: wedding?.hospitalityDirectory || null,
        hc: wedding?.helpdeskContacts || [],
        ms: wedding?.maskSensitiveIds !== false,
        dp: wedding?.dietaryPreset || 'custom',
      }),
    [wedding]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFocusConfigTab = (ev: Event) => {
      const targetTab = (ev as CustomEvent<{ tab?: string }>).detail?.tab;
      if (targetTab === 'tiers' || targetTab === 'rsvp_meals' || targetTab === 'support_privacy') {
        try {
          window.sessionStorage.removeItem(WEDDING_PENDING_CONFIG_TAB_STORAGE_KEY);
        } catch {
          // ignore
        }
        setActiveTab(targetTab);
        if (configScrollRef.current) {
          configScrollRef.current.scrollTop = 0;
        }
      }
    };
    window.addEventListener('tharo:wedding-focus-config-tab', onFocusConfigTab);
    return () => {
      window.removeEventListener('tharo:wedding-focus-config-tab', onFocusConfigTab);
    };
  }, []);

  useEffect(() => {
    const nextWeddingId = wedding?._id ? String(wedding._id) : null;
    const switchedWedding = hydratedWeddingIdRef.current !== nextWeddingId;
    if (!switchedWedding && isDirtyRef.current) {
      return;
    }
    hydratedWeddingIdRef.current = nextWeddingId;
    isDirtyRef.current = false;

    setTiersRaw(readWeddingFunctionGroupsClient(wedding));
    setRsvpConfigRaw({
      ...(wedding?.rsvpConfig || {}),
      dietaryOptions: hydrateDietaryOptions(wedding?.rsvpConfig?.dietaryOptions),
      beverageConfig: {
        enabled: Boolean(wedding?.rsvpConfig?.beverageConfig?.enabled),
        label: String(wedding?.rsvpConfig?.beverageConfig?.label || 'Bar / Drinks Preference'),
        options: hydrateBeverageOptions(wedding?.rsvpConfig?.beverageConfig?.options),
      },
      questions: Array.isArray(wedding?.rsvpConfig?.questions) ? wedding.rsvpConfig.questions : [],
      giftPolicy: wedding?.rsvpConfig?.giftPolicy || 'none',
      giftPolicyNote: String(wedding?.rsvpConfig?.giftPolicyNote || ''),
    });
    setDietaryPresetRaw(wedding?.dietaryPreset || 'custom');
    setHelpdeskContactsRaw(
      (Array.isArray(wedding?.helpdeskContacts) ? wedding.helpdeskContacts : []).map(
        (c: any, idx: number) => ({
          ...c,
          contactId: String(c?.contactId || c?.id || `hd_extra_${idx}`),
          id: String(c?.contactId || c?.id || `hd_extra_${idx}`),
          contactName: String(c?.contactName || c?.name || '').trim(),
          name: String(c?.contactName || c?.name || '').trim(),
        })
      )
    );
    setHotelDeskPhoneRaw(
      readStructuredPhone(wedding, 'hotelDeskPhone', ['hd_hotel_desk', 'desk_hotel'], 'hotel_desk')
    );
    setTransportDeskPhoneRaw(
      readStructuredPhone(wedding, 'transportDeskPhone', ['hd_transport', 'desk_transport'], 'transport')
    );
    setMedicalDeskPhoneRaw(
      readStructuredPhone(
        wedding,
        'medicalDeskPhone',
        ['hd_medical', 'desk_medical'],
        'medical_wheelchair'
      )
    );
    setPlannerConciergePhoneRaw(
      readStructuredPhone(
        wedding,
        'plannerConciergePhone',
        ['hd_planner', 'desk_concierge'],
        'planner_desk'
      )
    );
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
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalSyncKey]);

  const applyStarterPreset = (preset: (typeof UNIFIED_STARTER_PRESETS)[number]) => {
    setDietaryPreset(preset.dietaryPresetValue);
    setEditingDietKey(null);
    setEditingBeverageKey(null);
    setRsvpConfig((prev: any) => ({
      ...prev,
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
    setNotice({
      text: `Applied "${preset.label}" starter menu — click Save Configuration when ready.`,
      tone: 'info',
    });
  };

  const addCustomDietaryOption = () => {
    const clean = normalizeMenuOptionLabel(newDietLabel);
    if (!clean) return;
    const baseKey = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const current = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
    const key = baseKey || `meal_${Date.now()}`;
    if (current.some((d) => d.key === key || d.label.toLowerCase() === clean.toLowerCase())) {
      setNotice({ text: `"${clean}" is already in your meal list.`, tone: 'info' });
      return;
    }
    const inferredNonVeg = /\b(non[- ]?veg|halal|chicken|mutton|seafood|fish|meat|poultry|egg)\b/i.test(
      clean.toLowerCase()
    );
    setDietaryPreset('custom');
    setRsvpConfig((prev: any) => ({
      ...prev,
      dietaryOptions: [
        ...current,
        {
          key,
          label: clean,
          enabled: true,
          ...(inferredNonVeg ? { isNonVeg: true } : {}),
          sortOrder: current.length + 1,
        },
      ],
    }));
    setNewDietLabel('');
  };

  const commitEditDietaryOption = (targetKey: string) => {
    const clean = normalizeMenuOptionLabel(editingDietLabel);
    if (!clean) {
      setEditingDietKey(null);
      return;
    }
    const current = hydrateDietaryOptions(rsvpConfig?.dietaryOptions);
    if (current.some((d) => d.key !== targetKey && d.label.toLowerCase() === clean.toLowerCase())) {
      setNotice({ text: `"${clean}" is already in your meal list.`, tone: 'info' });
      return;
    }
    const inferredNonVeg = /\b(non[- ]?veg|halal|chicken|mutton|seafood|fish|meat|poultry|egg)\b/i.test(
      clean.toLowerCase()
    );
    setDietaryPreset('custom');
    setRsvpConfig((prev: any) => ({
      ...prev,
      dietaryOptions: current.map((d) =>
        d.key === targetKey ? { ...d, label: clean, isNonVeg: inferredNonVeg } : d
      ),
    }));
    setEditingDietKey(null);
    setEditingDietLabel('');
  };

  const addBeverageOption = (overrideLabel?: string) => {
    const clean = normalizeMenuOptionLabel(overrideLabel ?? newBeverageLabel);
    if (!clean) return;
    const baseKey = clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    const current = hydrateBeverageOptions(rsvpConfig?.beverageConfig?.options);
    const key = baseKey || `drink_${Date.now()}`;
    if (current.some((o) => o.key === key || o.label.toLowerCase() === clean.toLowerCase())) {
      setNotice({ text: `"${clean}" is already in your drinks list.`, tone: 'info' });
      return;
    }
    setRsvpConfig((prev: any) => ({
      ...prev,
      beverageConfig: {
        ...(prev?.beverageConfig || {}),
        enabled: true,
        label: prev?.beverageConfig?.label || 'Drinks & Bar Preference',
        options: [...current, { key, label: clean, enabled: true }],
      },
    }));
    if (!overrideLabel) setNewBeverageLabel('');
  };

  const commitEditBeverageOption = (targetKey: string) => {
    const clean = normalizeMenuOptionLabel(editingBeverageLabel);
    if (!clean) {
      setEditingBeverageKey(null);
      return;
    }
    const current = hydrateBeverageOptions(rsvpConfig?.beverageConfig?.options);
    if (current.some((o) => o.key !== targetKey && o.label.toLowerCase() === clean.toLowerCase())) {
      setNotice({ text: `"${clean}" is already in your drinks list.`, tone: 'info' });
      return;
    }
    setRsvpConfig((prev: any) => ({
      ...prev,
      beverageConfig: {
        ...(prev?.beverageConfig || {}),
        options: current.map((o) => (o.key === targetKey ? { ...o, label: clean } : o)),
      },
    }));
    setEditingBeverageKey(null);
    setEditingBeverageLabel('');
  };

  const addFunctionGroup = () => {
    setTiers((prev) => [
      ...prev,
      {
        groupId: `fg_${Date.now()}`,
        label: `Function Group ${prev.length + 1}`,
        ceremonyIds: ceremonies.map((c) => String(c._id)),
        defaultInviteScope: 'sahparivar',
        defaultSeatCap: 4,
        questionVisibility: {
          showStayNeeded: true,
          showTravelArrival: true,
          showAccessibility: true,
        },
        sortOrder: prev.length + 1,
      },
    ]);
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
      const cleanedRsvpConfig = {
        ...rsvpConfig,
        dietaryOptions: finalDietary,
        mealTags: finalDietary.filter((d) => d.enabled !== false).map((d) => d.label),
        beverageConfig: {
          enabled: Boolean(rsvpConfig?.beverageConfig?.enabled),
          label: normalizeMenuOptionLabel(rsvpConfig?.beverageConfig?.label || '') || 'Drinks & Bar Preference',
          options: finalBeverageOpts,
        },
        hotelCheckInHour: ci.hour,
        hotelCheckInMinute: ci.minute,
        hotelCheckOutHour: co.hour,
        hotelCheckOutMinute: co.minute,
        giftPolicy: rsvpConfig.giftPolicy || 'none',
        giftPolicyNote: String(rsvpConfig.giftPolicyNote || '').trim(),
        hidePrivateVenuesUntilRsvp: Boolean(rsvpConfig?.hidePrivateVenuesUntilRsvp),
        askHotelStay: rsvpConfig?.askHotelStay !== false,
        askPickupNeed: rsvpConfig?.askPickupNeed !== false,
        allowTicketUploadInRsvp: rsvpConfig?.allowTicketUploadInRsvp !== false,
      };

      const clampedGroups = tiers.map((t, idx) => ({
        ...t,
        groupId: String(t.groupId || t.tierId || `fg_${idx + 1}`).trim(),
        sortOrder: idx + 1,
        defaultSeatCap:
          t.defaultInviteScope === 'individual'
            ? 1
            : t.defaultInviteScope === 'couple'
            ? 2
            : Math.min(30, Math.max(1, Number(t.defaultSeatCap) || 4)),
      }));

      // Null-clear structured desk phones cleanly
      const hospitalityDirectory = {
        hotelDeskPhone: hotelDeskPhone.trim() || null,
        transportDeskPhone: transportDeskPhone.trim() || null,
        medicalDeskPhone: medicalDeskPhone.trim() || null,
        plannerConciergePhone: plannerConciergePhone.trim() || null,
      };

      // Build unified helpdeskContacts matching backend schema (contactId, category, label, contactName, phoneE164)
      const structuredDeskRows = [
        hotelDeskPhone.trim()
          ? {
              contactId: 'hd_hotel_desk',
              category: 'hotel_desk',
              label: 'Hotel Desk',
              contactName: 'Hotel Check-In Desk',
              phoneE164: hotelDeskPhone.trim(),
            }
          : null,
        transportDeskPhone.trim()
          ? {
              contactId: 'hd_transport',
              category: 'transport',
              label: 'Transport Desk',
              contactName: 'Airport & Pickup Desk',
              phoneE164: transportDeskPhone.trim(),
            }
          : null,
        medicalDeskPhone.trim()
          ? {
              contactId: 'hd_medical',
              category: 'medical_wheelchair',
              label: 'Medical Desk',
              contactName: 'On-Call Medical Support',
              phoneE164: medicalDeskPhone.trim(),
            }
          : null,
        plannerConciergePhone.trim()
          ? {
              contactId: 'hd_planner',
              category: 'planner_desk',
              label: 'Concierge',
              contactName: 'Wedding Helpdesk',
              phoneE164: plannerConciergePhone.trim(),
            }
          : null,
      ].filter(Boolean);

      const extraContacts = helpdeskContacts
        .filter((c) => {
          const cid = String(c?.contactId || c?.id || '').trim();
          return c && !STRUCTURED_DESK_IDS.has(cid) && String(c.phoneE164 || '').trim().length >= 8;
        })
        .map((c, idx) => {
          const cid = String(c?.contactId || c?.id || `hd_custom_${idx}_${Date.now()}`).trim();
          const cLabel = String(c?.label || 'Hospitality').trim();
          const cName = String(c?.contactName || c?.name || cLabel || 'Hospitality Desk').trim();
          return {
            contactId: cid,
            category: String(c?.category || 'planner_desk'),
            label: cLabel,
            contactName: cName,
            phoneE164: String(c.phoneE164).trim(),
            ...(c?.deskLocation ? { deskLocation: String(c.deskLocation).trim() } : {}),
            ...(c?.notes ? { notes: String(c.notes).trim() } : {}),
          };
        });

      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            functionGroups: clampedGroups,
            rsvpConfig: cleanedRsvpConfig,
            hospitalityDirectory,
            helpdeskContacts: [...structuredDeskRows, ...extraContacts],
            maskSensitiveIds,
          }),
        }
      );

      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          dietaryPreset,
        }),
      }).catch(() => {});

      isDirtyRef.current = false;
      setNotice({
        text: 'Saved RSVP meals, function groups, helpdesk contacts, and ID privacy settings.',
        tone: 'success',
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
  const extraHelpdeskRows = helpdeskContacts.filter((c) => {
    const cid = String(c?.contactId || c?.id || '').trim();
    return c && !STRUCTURED_DESK_IDS.has(cid);
  });

  const configureSections = useMemo<WeddingScrollRailSection[]>(() => {
    if (activeTab === 'rsvp_meals') {
      return [
        { id: 'cfg-sec-preset', indexLabel: '01', title: 'Menu Starter Preset', tier: 'major' },
        { id: 'cfg-sec-meals', indexLabel: '02', title: 'Meal & Dietary Options', tier: 'major' },
        { id: 'cfg-sec-drinks', indexLabel: '03', title: 'Drinks & Bar Options' },
        { id: 'cfg-sec-deadline', indexLabel: '04', title: 'RSVP Deadline & Gift Note' },
        { id: 'cfg-sec-care', indexLabel: '05', title: 'Guest Questions & Care', tier: 'major' },
        { id: 'cfg-sec-custom-q', indexLabel: '06', title: 'Custom Questions' },
      ];
    }
    if (activeTab === 'tiers') {
      return [
        { id: 'cfg-sec-tiers', indexLabel: '01', title: 'Function Groups', tier: 'major' },
        ...tiers.map((grp, idx) => ({
          id: `cfg-group-${grp.groupId || idx}`,
          indexLabel: String(idx + 2).padStart(2, '0'),
          title: String(grp?.label || '').trim() || `Function Group ${idx + 1}`,
        })),
      ];
    }
    return [
      { id: 'cfg-sec-helpdesk', indexLabel: '01', title: 'Guest Helpdesk Contacts', tier: 'major' },
      { id: 'cfg-sec-checkin', indexLabel: '02', title: 'Check-In & Check-Out Times' },
      { id: 'cfg-sec-id-privacy', indexLabel: '03', title: 'Guest ID & Venue Privacy', tier: 'major' },
    ];
  }, [activeTab, tiers]);

  const { shouldShowRail } = useConditionalSectionScrollRail(
    configScrollRef,
    'wedding-os-workspace',
    `${activeTab}:${tiers.length}:${beverageEnabled}:${extraHelpdeskRows.length}:${rsvpConfig?.questions?.length || 0}`
  );

  const highlightCard = (sectionId: string) =>
    pulsedId === sectionId
      ? 'ring-2 ring-teal-600/60 dark:ring-teal-400/60 bg-teal-50/20 dark:bg-[#172322]'
      : '';

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Pinned 3-Tab Segmented Bar + Primary Save */}
      <div
        ref={configBarRef}
        className={`shrink-0 mb-2.5 salon-tahoe-grid-card rounded-2xl p-2 flex items-center justify-between gap-2 min-w-0 ${
          shouldShowRail ? 'ml-3.5' : 'ml-3.5 sm:ml-4'
        }`}
      >
        <div className="min-w-0 shrink-0">
          <SalonSegmentedControl
            layoutId="wedding-configure-3tabs"
            ariaLabel="Wedding configure sections"
            equalWidth={false}
            compact={isConfigBarCompact}
            buttonClassName="px-3.5 whitespace-nowrap"
            value={activeTab}
            onChange={(next) => setActiveTab(next as ConfigureSubTab)}
            options={[
              {
                value: 'rsvp_meals',
                label: 'RSVP & Meals',
                onDoubleClick: () => setActiveTab('tiers'),
              },
              {
                value: 'tiers',
                label: 'Function Groups',
                onDoubleClick: () => setActiveTab('support_privacy'),
              },
              {
                value: 'support_privacy',
                label: 'Support & ID Privacy',
                onDoubleClick: () => setActiveTab('rsvp_meals'),
              },
            ]}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={async () => {
                isDirtyRef.current = false;
                setLocalRefreshing(true);
                try {
                  await Promise.resolve(onRefresh());
                } finally {
                  setLocalRefreshing(false);
                }
              }}
              aria-label="Refresh wedding setup"
              data-tahoe-tooltip="Refresh"
              className="tahoe-touch-target relative h-8 w-8 rounded-xl salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing || localRefreshing ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            data-wedding-mutating="true"
            disabled={saving || isReadOnly}
            onClick={() => void handleSaveAll()}
            className="tahoe-touch-target relative h-8 px-3 sm:px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">{saving ? 'Saving...' : 'Save'}</span>
            <span className="hidden sm:inline">{saving ? 'Saving...' : 'Save Configuration'}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 flex items-stretch gap-0.5 overflow-hidden">
        {shouldShowRail && (
          <WeddingSectionScrollRail
            sections={configureSections}
            scrollContainerRef={configScrollRef}
            externalActiveId={pulsedId}
            onJumpToSection={pulseSection}
          />
        )}
        <div
          ref={configScrollRef}
          data-testid="configure-scroll-pane"
          className={`flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-none pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6 space-y-3 ${
            shouldShowRail ? '' : 'pl-3.5 sm:pl-4'
          }`}
        >
      <fieldset disabled={isReadOnly} className="space-y-3 min-w-0">
        {activeTab === 'rsvp_meals' && (
          <>
            {/* Unified Starter Preset Strip */}
            <section
              id="cfg-sec-preset"
              className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-2.5 transition-shadow ${highlightCard('cfg-sec-preset')}`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white">
                    Menu Starter Preset
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Choose a starter menu once, then customize meal options and questions below.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                {UNIFIED_STARTER_PRESETS.map((preset) => {
                  const active = dietaryPreset === preset.key || (preset.key === 'classic' && dietaryPreset === 'custom' && !beverageEnabled);
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => applyStarterPreset(preset)}
                      className={`tahoe-touch-target relative rounded-xl p-3 text-left border transition cursor-pointer ${
                        active
                          ? 'border-teal-600 dark:border-teal-400 bg-teal-50/60 dark:bg-[#132220]'
                          : 'border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900 dark:text-white">
                        {preset.label}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug">
                        {preset.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Equal-Height 2-Column Desktop Grid (auto-stacks cleanly below @[880px] when Pipo/Split squeezes) */}
            <div className="grid grid-cols-1 @[880px]:grid-cols-2 gap-3 items-stretch">
              {/* Left Column: Meals, Beverages, Deadline & Gift Note */}
              <div className="flex flex-col gap-3">
                <section
                  id="cfg-sec-meals"
                  className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 transition-shadow ${highlightCard('cfg-sec-meals')}`}
                >
                  <div className="flex items-center gap-2">
                    <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Meal &amp; Dietary Options
                    </h3>
                  </div>

                  <div className="space-y-2">
                    {dietaryList.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl border border-dashed border-slate-200/85 dark:border-white/10 px-3 py-2.5">
                        No food options configured yet — add items below or pick a starter menu above.
                      </p>
                    ) : (
                      dietaryList.map((opt) => {
                        const isEditing = editingDietKey === opt.key;
                        return (
                          <div
                            key={opt.key}
                            className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-[#17181b] px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={opt.enabled}
                                aria-label={`Toggle ${opt.label}`}
                                onClick={() =>
                                  setRsvpConfig((prev: any) => ({
                                    ...prev,
                                    dietaryOptions: dietaryList.map((d) =>
                                      d.key === opt.key ? { ...d, enabled: !d.enabled } : d
                                    ),
                                  }))
                                }
                                className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                  opt.enabled
                                    ? 'bg-teal-600 dark:bg-teal-500'
                                    : 'bg-slate-300 dark:bg-[#2a2d36]'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                                    opt.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                                  }`}
                                />
                              </button>
                              {isEditing ? (
                                <input
                                  type="text"
                                  autoFocus
                                  value={editingDietLabel}
                                  onChange={(e) => setEditingDietLabel(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      commitEditDietaryOption(opt.key);
                                    } else if (e.key === 'Escape') {
                                      setEditingDietKey(null);
                                      setEditingDietLabel('');
                                    }
                                  }}
                                  className={`${WEDDING_SLATE_INPUT_CLASS} h-8 flex-1 min-w-0`}
                                />
                              ) : (
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                  {opt.label}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`Save ${opt.label}`}
                                    onClick={() => commitEditDietaryOption(opt.key)}
                                    className="tahoe-touch-target relative w-7 h-7 rounded-lg text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label="Cancel rename"
                                    onClick={() => {
                                      setEditingDietKey(null);
                                      setEditingDietLabel('');
                                    }}
                                    className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    aria-label={`Rename ${opt.label}`}
                                    onClick={() => {
                                      setEditingDietKey(opt.key);
                                      setEditingDietLabel(opt.label);
                                    }}
                                    className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${opt.label}`}
                                    onClick={() =>
                                      setRsvpConfig((prev: any) => ({
                                        ...prev,
                                        dietaryOptions: dietaryList.filter((d) => d.key !== opt.key),
                                      }))
                                    }
                                    className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={newDietLabel}
                      onChange={(e) => setNewDietLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomDietaryOption();
                        }
                      }}
                      placeholder="Add meal option (e.g. Vegan, Gluten-Free)"
                      className={`${WEDDING_SLATE_INPUT_CLASS} flex-1`}
                    />
                    <button
                      type="button"
                      onClick={addCustomDietaryOption}
                      className="tahoe-touch-target relative h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center justify-center gap-1 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                </section>

                <section
                  id="cfg-sec-drinks"
                  className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 transition-shadow ${highlightCard('cfg-sec-drinks')}`}
                >
                  <div className="flex items-center gap-2">
                    <Wine className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Drinks &amp; Bar Options
                    </h3>
                  </div>

                  <WeddingTahoeToggle
                    checked={beverageEnabled}
                    onChange={(checked) =>
                      setRsvpConfig((prev: any) => ({
                        ...prev,
                        beverageConfig: {
                          ...(prev?.beverageConfig || {}),
                          enabled: checked,
                          label: prev?.beverageConfig?.label || 'Drinks & Bar Preference',
                          options: hydrateBeverageOptions(prev?.beverageConfig?.options),
                        },
                      }))
                    }
                    label="Ask guests for drink preferences"
                    description="Turn off for dry celebrations — hides drink choices completely."
                  />

                  {beverageEnabled && (
                    <div className="space-y-2.5 pt-1">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                          Drinks Question Title
                        </span>
                        <input
                          type="text"
                          value={rsvpConfig?.beverageConfig?.label || ''}
                          onChange={(e) =>
                            setRsvpConfig((prev: any) => ({
                              ...prev,
                              beverageConfig: {
                                ...(prev?.beverageConfig || {}),
                                enabled: true,
                                label: e.target.value,
                                options: beverageOptions,
                              },
                            }))
                          }
                          placeholder="Drinks & Bar Preference"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>

                      <div className="space-y-2">
                        {beverageOptions.length === 0 ? (
                          <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl border border-dashed border-slate-200/85 dark:border-white/10 px-3 py-2.5">
                            No drink options added yet — add your menu choices below (e.g. Mocktails, Cocktails, Soft Drinks).
                          </p>
                        ) : (
                          beverageOptions.map((opt) => {
                            const isEditing = editingBeverageKey === opt.key;
                            return (
                              <div
                                key={opt.key}
                                className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-[#17181b] px-3 py-2 flex items-center justify-between gap-2"
                              >
                                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={opt.enabled}
                                    aria-label={`Toggle drink ${opt.label}`}
                                    onClick={() =>
                                      setRsvpConfig((prev: any) => ({
                                        ...prev,
                                        beverageConfig: {
                                          ...(prev?.beverageConfig || {}),
                                          options: beverageOptions.map((o) =>
                                            o.key === opt.key ? { ...o, enabled: !o.enabled } : o
                                          ),
                                        },
                                      }))
                                    }
                                    className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                                      opt.enabled
                                        ? 'bg-teal-600 dark:bg-teal-500'
                                        : 'bg-slate-300 dark:bg-[#2a2d36]'
                                    }`}
                                  >
                                    <span
                                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                                        opt.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                                      }`}
                                    />
                                  </button>
                                  {isEditing ? (
                                    <input
                                      type="text"
                                      autoFocus
                                      value={editingBeverageLabel}
                                      onChange={(e) => setEditingBeverageLabel(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          commitEditBeverageOption(opt.key);
                                        } else if (e.key === 'Escape') {
                                          setEditingBeverageKey(null);
                                          setEditingBeverageLabel('');
                                        }
                                      }}
                                      className={`${WEDDING_SLATE_INPUT_CLASS} h-8 flex-1 min-w-0`}
                                    />
                                  ) : (
                                    <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                      {opt.label}
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {isEditing ? (
                                    <>
                                      <button
                                        type="button"
                                        aria-label={`Save ${opt.label}`}
                                        onClick={() => commitEditBeverageOption(opt.key)}
                                        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-teal-600 dark:text-teal-400 hover:bg-teal-500/10 inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <Check className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label="Cancel rename drink"
                                        onClick={() => {
                                          setEditingBeverageKey(null);
                                          setEditingBeverageLabel('');
                                        }}
                                        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        aria-label={`Rename ${opt.label}`}
                                        onClick={() => {
                                          setEditingBeverageKey(opt.key);
                                          setEditingBeverageLabel(opt.label);
                                        }}
                                        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        aria-label={`Remove ${opt.label}`}
                                        onClick={() =>
                                          setRsvpConfig((prev: any) => ({
                                            ...prev,
                                            beverageConfig: {
                                              ...(prev?.beverageConfig || {}),
                                              options: beverageOptions.filter((o) => o.key !== opt.key),
                                            },
                                          }))
                                        }
                                        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_DRINK_SUGGESTIONS.filter(
                          (sug) => !beverageOptions.some((o) => o.label.toLowerCase() === sug.toLowerCase())
                        ).map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => addBeverageOption(sug)}
                            className="tahoe-touch-target relative px-2.5 py-1 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] text-[11px] font-medium text-slate-700 dark:text-zinc-300 hover:border-teal-500/50 cursor-pointer"
                          >
                            + {sug}
                          </button>
                        ))}
                      </div>

                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newBeverageLabel}
                          onChange={(e) => setNewBeverageLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addBeverageOption();
                            }
                          }}
                          placeholder="Add drink option (e.g. Mocktails, Soft Drinks)"
                          className={`${WEDDING_SLATE_INPUT_CLASS} flex-1`}
                        />
                        <button
                          type="button"
                          onClick={() => addBeverageOption()}
                          className="tahoe-touch-target relative h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  )}
                </section>

                <section
                  id="cfg-sec-deadline"
                  className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 flex-1 transition-shadow ${highlightCard('cfg-sec-deadline')}`}
                >
                  <div className="flex items-center gap-2">
                    <Gift className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      RSVP Deadline &amp; Gift Note
                    </h3>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        RSVP Deadline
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
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        Gift / Shagun Policy
                      </span>
                      <SalonSelect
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
                        <option value="blessings_only">Your blessings are our gift</option>
                        <option value="no_boxed_gifts">No boxed gifts, please</option>
                        <option value="custom">Custom 1-line note</option>
                      </SalonSelect>
                    </label>
                  </div>
                  {rsvpConfig?.giftPolicy && rsvpConfig.giftPolicy !== 'none' && (
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                        Gift / Shagun 1-Line Note
                      </span>
                      <input
                        type="text"
                        maxLength={200}
                        value={rsvpConfig?.giftPolicyNote || ''}
                        onChange={(e) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            giftPolicyNote: e.target.value,
                          }))
                        }
                        placeholder="e.g. Your presence and blessings mean everything to us."
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                  )}
                </section>
              </div>

              {/* Right Column: Guest Questions, Care & Custom Questions */}
              <div className="flex flex-col gap-3">
                <section
                  id="cfg-sec-care"
                  className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-2.5 transition-shadow ${highlightCard('cfg-sec-care')}`}
                >
                  <div className="flex items-center gap-2">
                    <HeartHandshake className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Guest Questions &amp; Care
                    </h3>
                  </div>

                  <div className="space-y-2">
                    <WeddingTahoeToggle
                      checked={rsvpConfig?.askHotelStay !== false}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askHotelStay: checked }))
                      }
                      label="Ask Hotel Stay Preference"
                      description="Asks outstation & eligible families if they need hotel accommodation."
                    />
                    <WeddingTahoeToggle
                      checked={rsvpConfig?.askPickupNeed !== false}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, askPickupNeed: checked }))
                      }
                      label="Ask Airport / Station Pickup"
                      description="Collects arrival pickup need & flight/train timings inside RSVP."
                    />
                    {rsvpConfig?.askPickupNeed !== false && (
                      <WeddingTahoeToggle
                        checked={rsvpConfig?.allowTicketUploadInRsvp !== false}
                        onChange={(checked) =>
                          setRsvpConfig((prev: any) => ({
                            ...prev,
                            allowTicketUploadInRsvp: checked,
                          }))
                        }
                        label="Allow Ticket Image / PDF Upload in Invite"
                        description="Lets guests upload ticket PDFs/screenshots in the invitation for auto-fill OCR."
                      />
                    )}
                    <WeddingTahoeToggle
                      checked={rsvpConfig?.allowMaybeRsvp !== false}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, allowMaybeRsvp: checked }))
                      }
                      label="Allow 'Maybe' RSVP Option"
                      description="Lets undecided families respond honestly before finalizing."
                    />
                    <WeddingTahoeToggle
                      checked={rsvpConfig?.allowPlusOneRequests !== false}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, allowPlusOneRequests: checked }))
                      }
                      label="Allow +1 Seat Requests"
                      description="Guests can request extra family seats for planner approval."
                    />
                    <WeddingTahoeToggle
                      checked={rsvpConfig?.wheelchairToggleEnabled !== false}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({
                          ...prev,
                          wheelchairToggleEnabled: checked,
                        }))
                      }
                      label="Senior / Wheelchair Assistance"
                      description="Asks families if elders need wheelchair or lift-side room help."
                    />
                    <WeddingTahoeToggle
                      checked={rsvpConfig?.cribToggleEnabled !== false}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, cribToggleEnabled: checked }))
                      }
                      label="Baby Crib Request"
                      description="Asks families travelling with infants if a crib is needed."
                    />
                    <WeddingTahoeToggle
                      checked={Boolean(rsvpConfig?.allowDanceOptIn)}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, allowDanceOptIn: checked }))
                      }
                      label="Sangeet Dance Opt-In"
                      description="Lets guests volunteer to perform at the Sangeet evening."
                    />
                    <WeddingTahoeToggle
                      checked={Boolean(rsvpConfig?.songRequestEnabled)}
                      onChange={(checked) =>
                        setRsvpConfig((prev: any) => ({ ...prev, songRequestEnabled: checked }))
                      }
                      label="Song Request"
                      description="Collect favorite tracks for the DJ or live band."
                    />
                    <div className="rounded-xl border border-teal-500/25 bg-teal-50/50 dark:bg-[#132220] px-3 py-2 text-[11.5px] text-teal-900 dark:text-teal-200">
                      <strong>Important Notes / Allergies:</strong> Always included as an optional note box on every family RSVP so guests can flag food allergies or late arrivals.
                    </div>
                  </div>
                </section>

                <section
                  id="cfg-sec-custom-q"
                  className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-2.5 flex-1 transition-shadow ${highlightCard('cfg-sec-custom-q')}`}
                >
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Custom Questions
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Leave empty if the standard RSVP form above covers everything.
                    </p>
                  </div>
                  <PlannerRsvpQuestionsEditor
                    questions={(rsvpConfig?.questions || []) as HospQuestionDraft[]}
                    ceremonies={ceremonies.map((c) => ({ _id: String(c._id), title: String(c.title) }))}
                    disabled={isReadOnly}
                    onChange={(nextQuestions) =>
                      setRsvpConfig((prev: any) => ({ ...prev, questions: nextQuestions }))
                    }
                  />
                </section>
              </div>
            </div>
          </>
        )}

        {activeTab === 'tiers' && (
          <section
            id="cfg-sec-tiers"
            className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 transition-shadow ${highlightCard('cfg-sec-tiers')}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Tag className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Function Groups
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Control invited ceremonies, seat caps, and whether stay or travel questions appear. Changes sync automatically to assigned families.
                </p>
              </div>
              <button
                type="button"
                onClick={addFunctionGroup}
                className="tahoe-touch-target relative h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Group</span>
              </button>
            </div>

            {tiers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50/70 dark:bg-[#17181b] p-6 text-center text-xs text-slate-500 dark:text-zinc-400">
                No function groups configured yet. Click <strong>Add Group</strong> to define ceremony access and stay/travel prompts.
              </div>
            ) : (
              <div className="grid grid-cols-1 @[640px]:grid-cols-2 @[1080px]:grid-cols-3 gap-3">
                {tiers.map((tier, idx) => {
                  const selectedIds: string[] = Array.isArray(tier.ceremonyIds)
                    ? tier.ceremonyIds.map(String)
                    : [];
                  const vis = tier.questionVisibility || {};
                  const gid = String(tier.groupId || tier.tierId || idx);
                  return (
                    <div
                      key={gid}
                      id={`cfg-group-${gid}`}
                      className={`rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] p-3.5 space-y-3 flex flex-col justify-between transition-shadow ${highlightCard(`cfg-group-${gid}`)}`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start gap-2">
                          <input
                            type="text"
                            value={tier.label || ''}
                            onChange={(e) =>
                              setTiers((prev) =>
                                prev.map((t, i) =>
                                  i === idx ? { ...t, label: e.target.value } : t
                                )
                              )
                            }
                            placeholder="Group name"
                            className={`${WEDDING_SLATE_INPUT_CLASS} flex-1 font-semibold`}
                          />
                          <button
                            type="button"
                            aria-label={`Remove group ${tier.label}`}
                            onClick={(e) =>
                              setDeleteGroupTarget({
                                groupId: gid,
                                label: String(tier.label || `Function Group ${idx + 1}`),
                                anchor: e.currentTarget,
                              })
                            }
                            className="tahoe-touch-target relative w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 gap-2">
                          <label className="flex flex-col gap-1">
                            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                              Seat Cap
                            </span>
                            <input
                              type="number"
                              min={1}
                              max={30}
                              disabled={
                                tier.defaultInviteScope === 'individual' ||
                                tier.defaultInviteScope === 'couple'
                              }
                              value={tier.defaultSeatCap ?? 4}
                              onChange={(e) =>
                                setTiers((prev) =>
                                  prev.map((t, i) =>
                                    i === idx
                                      ? { ...t, defaultSeatCap: Number(e.target.value) }
                                      : t
                                  )
                                )
                              }
                              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums disabled:opacity-50`}
                            />
                          </label>
                        </div>

                        <label className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Family Scope
                          </span>
                          <SalonSelect
                            value={tier.defaultInviteScope || 'sahparivar'}
                            onChange={(e) => {
                              const scope = e.target.value;
                              setTiers((prev) =>
                                prev.map((t, i) =>
                                  i === idx
                                    ? {
                                        ...t,
                                        defaultInviteScope: scope,
                                        defaultSeatCap:
                                          scope === 'individual'
                                            ? 1
                                            : scope === 'couple'
                                            ? 2
                                            : t.defaultSeatCap || 4,
                                      }
                                    : t
                                )
                              );
                            }}
                            className="h-9 rounded-xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                          >
                            <option value="sahparivar">Sahparivar (Full Family)</option>
                            <option value="couple">Couple (2 Seats)</option>
                            <option value="individual">Individual (1 Seat)</option>
                            <option value="named_only">Named Guests Only</option>
                          </SalonSelect>
                        </label>

                        {ceremonies.length > 0 && (
                          <div className="space-y-1">
                            <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 block">
                              Default Invited Ceremonies
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {ceremonies.map((c) => {
                                const cid = String(c._id);
                                const included = selectedIds.includes(cid);
                                return (
                                  <button
                                    key={cid}
                                    type="button"
                                    onClick={() => {
                                      const nextIds = included
                                        ? selectedIds.filter((id) => id !== cid)
                                        : [...selectedIds, cid];
                                      setTiers((prev) =>
                                        prev.map((t, i) =>
                                          i === idx ? { ...t, ceremonyIds: nextIds } : t
                                        )
                                      );
                                    }}
                                    className={`tahoe-touch-target relative px-2 py-1 rounded-lg text-[10.5px] font-semibold border cursor-pointer ${
                                      included
                                        ? 'bg-teal-700 text-white border-teal-700'
                                        : 'bg-slate-50 dark:bg-[#14151a] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                                    }`}
                                  >
                                    {c.title}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                        <WeddingTahoeToggle
                          compact
                          checked={vis.showStayNeeded !== false}
                          onChange={(checked) =>
                            setTiers((prev) =>
                              prev.map((t, i) =>
                                i === idx
                                  ? {
                                      ...t,
                                      questionVisibility: { ...vis, showStayNeeded: checked },
                                    }
                                  : t
                              )
                            )
                          }
                          label="Ask Hotel Stay"
                        />
                        <WeddingTahoeToggle
                          compact
                          checked={vis.showTravelArrival !== false}
                          onChange={(checked) =>
                            setTiers((prev) =>
                              prev.map((t, i) =>
                                i === idx
                                  ? {
                                      ...t,
                                      questionVisibility: { ...vis, showTravelArrival: checked },
                                    }
                                  : t
                              )
                            )
                          }
                          label="Ask Arrival Travel"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {activeTab === 'support_privacy' && (
          <div className="grid grid-cols-1 @[880px]:grid-cols-2 gap-3 items-stretch">
            {/* Left Column: Guest Helpdesk Contacts & Standard Hotel Times */}
            <div className="flex flex-col gap-3">
              <section
                id="cfg-sec-helpdesk"
                className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 transition-shadow ${highlightCard('cfg-sec-helpdesk')}`}
              >
                <div className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Guest Helpdesk Contacts
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Shown inside the Guest Portal Helpdesk. Leave a field blank to hide that desk.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Hotel Check-In Desk
                    </span>
                    <input
                      type="tel"
                      value={hotelDeskPhone}
                      onChange={(e) => setHotelDeskPhone(e.target.value)}
                      placeholder="+91 98201 00001"
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Airport &amp; Pickup Desk
                    </span>
                    <input
                      type="tel"
                      value={transportDeskPhone}
                      onChange={(e) => setTransportDeskPhone(e.target.value)}
                      placeholder="+91 98201 00002"
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Medical Support Desk
                    </span>
                    <input
                      type="tel"
                      value={medicalDeskPhone}
                      onChange={(e) => setMedicalDeskPhone(e.target.value)}
                      placeholder="+91 98201 00003"
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Wedding Concierge
                    </span>
                    <input
                      type="tel"
                      value={plannerConciergePhone}
                      onChange={(e) => setPlannerConciergePhone(e.target.value)}
                      placeholder="+91 98201 00004"
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                </div>

                <div className="space-y-2 pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Additional Desk Contacts
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setHelpdeskContacts((prev) => {
                          const cid = `hd_custom_${Date.now()}`;
                          return [
                            ...prev,
                            {
                              contactId: cid,
                              id: cid,
                              category: 'planner_desk',
                              contactName: '',
                              name: '',
                              label: 'Hospitality',
                              phoneE164: '',
                            },
                          ];
                        })
                      }
                      className="tahoe-touch-target relative h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Contact</span>
                    </button>
                  </div>
                  {extraHelpdeskRows.map((row) => {
                    const rowKey = String(row.contactId || row.id);
                    return (
                    <div
                      key={rowKey}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-2 items-center"
                    >
                      <input
                        type="text"
                        value={row.contactName ?? row.name ?? ''}
                        onChange={(e) => {
                          const val = e.target.value;
                          setHelpdeskContacts((prev) =>
                            prev.map((c) =>
                              String(c.contactId || c.id) === rowKey
                                ? { ...c, contactName: val, name: val }
                                : c
                            )
                          );
                        }}
                        placeholder="Name"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                      <input
                        type="text"
                        value={row.label || ''}
                        onChange={(e) =>
                          setHelpdeskContacts((prev) =>
                            prev.map((c) =>
                              String(c.contactId || c.id) === rowKey
                                ? { ...c, label: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="Desk"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                      <input
                        type="tel"
                        value={row.phoneE164 || ''}
                        onChange={(e) =>
                          setHelpdeskContacts((prev) =>
                            prev.map((c) =>
                              String(c.contactId || c.id) === rowKey
                                ? { ...c, phoneE164: e.target.value }
                                : c
                            )
                          )
                        }
                        placeholder="+91 98..."
                        className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                      />
                      <button
                        type="button"
                        aria-label="Remove contact"
                        onClick={() =>
                          setHelpdeskContacts((prev) =>
                            prev.filter((c) => String(c.contactId || c.id) !== rowKey)
                          )
                        }
                        className="tahoe-touch-target relative w-9 h-9 rounded-xl text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                  })}
                </div>
              </section>

              <section
                id="cfg-sec-checkin"
                className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 flex-1 transition-shadow ${highlightCard('cfg-sec-checkin')}`}
              >
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Standard Hotel Check-In &amp; Check-Out
                  </h3>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Check-In Time
                    </span>
                    <input
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Check-Out Time
                    </span>
                    <input
                      type="time"
                      value={checkOutTime}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                      className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                    />
                  </label>
                </div>
              </section>
            </div>

            {/* Right Column: Guest ID Privacy */}
            <section
              id="cfg-sec-id-privacy"
              className={`salon-tahoe-grid-card rounded-2xl p-4 space-y-3 transition-shadow ${highlightCard('cfg-sec-id-privacy')}`}
            >
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Guest ID &amp; Venue Privacy
                </h3>
              </div>

              <div className="space-y-2.5">
                <WeddingTahoeToggle
                  checked={Boolean(rsvpConfig?.requireIdProofForOutstation)}
                  onChange={(checked) =>
                    setRsvpConfig((prev: any) => ({
                      ...prev,
                      requireIdProofForOutstation: checked,
                    }))
                  }
                  label="Ask for Guest ID Proof"
                  description="Requests photo ID proof from Domestic & NRI guests for hotel check-in."
                />
                <WeddingTahoeToggle
                  checked={maskSensitiveIds}
                  onChange={setMaskSensitiveIds}
                  label="Auto-Mask Sensitive ID Digits"
                  description="Protects national ID numbers automatically by storing masked images only."
                />
                <WeddingTahoeToggle
                  checked={Boolean(rsvpConfig?.hidePrivateVenuesUntilRsvp)}
                  onChange={(checked) =>
                    setRsvpConfig((prev: any) => ({
                      ...prev,
                      hidePrivateVenuesUntilRsvp: checked,
                    }))
                  }
                  label="Hide Private Ceremony Venues Until RSVP Confirmed"
                  description="Shows private ceremony location details only after the family confirms."
                />
              </div>

              <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-[#17181b] p-3 text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                Uploaded Guest ID proofs are removed automatically after the wedding. Adjust the retention window under{' '}
                <strong>Settings → Privacy, ID Auto-Delete &amp; Permits</strong>.
              </div>
            </section>
          </div>
        )}
      </fieldset>
        </div>
      </div>
      <TahoeConfirmPopover
        open={Boolean(deleteGroupTarget)}
        anchorEl={deleteGroupTarget?.anchor}
        title={`Remove "${deleteGroupTarget?.label || 'Function Group'}"?`}
        description="Assigned families become Custom / Unassigned (keeping their ceremonies) and any custom invite override for this group will be pruned when you save."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={() => {
          if (deleteGroupTarget) {
            setTiers((prev) =>
              prev.filter((t, i) => String(t.groupId || t.tierId || i) !== deleteGroupTarget.groupId)
            );
          }
          setDeleteGroupTarget(null);
        }}
        onCancel={() => setDeleteGroupTarget(null)}
      />
      <WeddingNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
    </div>
  );
}
