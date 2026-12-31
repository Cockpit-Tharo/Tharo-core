'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  Clock,
  FileCheck2,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  User,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { performWeddingSignOut } from './WeddingAuthGate';
import { WeddingTeamAccessSettingsSection } from '@/components/weds/planner/WeddingTeamAccessSettingsSection';
import {
  WeddingAgencyIdentitySettingsSection,
  WeddingBillingCreditsSettingsSection,
  WeddingCatalogsSettingsSection,
  WeddingOperationsDefaultsSettingsSection,
  WeddingPrivacyPermitsSettingsSection,
  WeddingWabaComplianceSettingsSection,
} from '@/components/weds/planner/WeddingSettingsSections';

export type WeddingSettingsSectionId =
  | 'agency'
  | 'team'
  | 'operations'
  | 'catalogs'
  | 'waba'
  | 'privacy'
  | 'billing'
  | 'account';

export const WEDDING_SETTINGS_GROUPS: Array<{ id: string; label: string }> = [
  { id: 'agency_team', label: 'Studio & Team' },
  { id: 'operations_whatsapp', label: 'Operations & WhatsApp' },
  { id: 'privacy_billing', label: 'Privacy, Billing & Account' },
];

export interface WeddingSettingsModuleMeta {
  id: WeddingSettingsSectionId;
  groupId: string;
  title: string;
  shortSubtitle: string;
  keywords: string[];
}

export const WEDDING_SETTINGS_MODULES: WeddingSettingsModuleMeta[] = [
  {
    id: 'agency',
    groupId: 'agency_team',
    title: 'Agency Identity & White-Label',
    shortSubtitle: 'Agency name, GSTIN, letterhead logo, WhatsApp footer & custom domain',
    keywords: ['agency', 'legal name', 'gstin', 'logo', 'letterhead', 'white label', 'custom domain', 'country', 'timezone', 'footer', 'cname'],
  },
  {
    id: 'team',
    groupId: 'agency_team',
    title: 'Team & Wedding Access',
    shortSubtitle: 'Studio owner, event leads, per-wedding roles & access permissions',
    keywords: ['team', 'staff', 'roles', 'permissions', 'invite', 'suspend', 'lead planner', 'co-planner', 'hospitality', 'transport'],
  },
  {
    id: 'operations',
    groupId: 'operations_whatsapp',
    title: 'Operations & Timing Defaults',
    shortSubtitle: 'Quiet hours, new-wedding defaults & active wedding hotel/travel timings',
    keywords: ['operations', 'quiet hours', 'dnd', 'timing', 'hotel check in', 'check out', 'reminders', 'travel lead', 'defaults'],
  },
  {
    id: 'catalogs',
    groupId: 'operations_whatsapp',
    title: 'Meals, Drinks & Invite Catalogs',
    shortSubtitle: 'Reusable meal tags, bar options, function groups & RSVP question presets',
    keywords: ['dietary', 'jain', 'veg', 'beverage', 'bar', 'function group', 'invite tier', 'sahparivar', 'rsvp questions', 'catalog'],
  },
  {
    id: 'waba',
    groupId: 'operations_whatsapp',
    title: 'WhatsApp & Sender Settings',
    shortSubtitle: 'Number pool, multi-wedding routing, retries, opt-outs & concierge rules',
    keywords: ['whatsapp', 'sender', 'meta', 'routing', 'retry', 'opt out', 'opt-out', 'concierge', 'pipo'],
  },
  {
    id: 'privacy',
    groupId: 'privacy_billing',
    title: 'Privacy, ID Auto-Delete & Permits',
    shortSubtitle: 'Post-wedding ID proof auto-delete window & venue permits vault',
    keywords: ['privacy', 'id proof', 'auto delete', 'retention', 'purge', 'permits', 'venue', 'license', 'compliance'],
  },
  {
    id: 'billing',
    groupId: 'privacy_billing',
    title: 'Billing, Event Credits & Meta Spend',
    shortSubtitle: 'Event credit packs, GST tax invoices, credit ledger & messaging spend',
    keywords: ['billing', 'plan', 'event credits', 'ledger', 'meta spend', 'cashfree', 'single event', 'season pack', 'gst', 'invoice'],
  },
  {
    id: 'account',
    groupId: 'privacy_billing',
    title: 'Account, Appearance & Session',
    shortSubtitle: 'Signed-in planner identity, theme preference, switch account & sign out',
    keywords: ['account', 'appearance', 'dark mode', 'light mode', 'theme', 'session', 'logout', 'sign out', 'switch account'],
  },
];

function useWeddingModalScrollLock(active: boolean) {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [active]);
}

function formatRoleLabel(role?: string | null): string {
  if (!role) return 'Unverified';
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'admin') return 'Event Lead';
  return role.replace(/_/g, ' ');
}

export const WeddingPersonalProfileModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onOpenAgencySettings: () => void;
}> = ({ isOpen, onClose, onOpenAgencySettings }) => {
  const [loading, setLoading] = useState(false);
  const [plannerUser, setPlannerUser] = useState<{
    name?: string;
    email?: string;
    phoneE164?: string;
    agencyRole?: string;
    role?: string;
    agencyId?: string;
  } | null>(null);
  const [agencyName, setAgencyName] = useState<string>('Wedding Studio');
  const [agencyTier, setAgencyTier] = useState<string>('starter');
  const [isMobileViewport, setIsMobileViewport] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useWeddingModalScrollLock(isOpen && isMobileViewport);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    queueMicrotask(() => setLoading(true));
    Promise.allSettled([
      weddingApiFetch<{ user?: any }>('/auth/me'),
      weddingApiFetch<{ agency?: any; user?: any }>('/planner/agency'),
    ])
      .then(([meRes, agRes]) => {
        if (cancelled) return;
        const resolvedUser =
          (meRes.status === 'fulfilled' && meRes.value?.user) ||
          (agRes.status === 'fulfilled' && agRes.value?.user) ||
          null;
        setPlannerUser(resolvedUser);
        if (agRes.status === 'fulfilled' && agRes.value?.agency) {
          const name = String(agRes.value.agency.name || 'Wedding Studio').replace(' — Dev Studio', '').trim();
          setAgencyName(name);
          setAgencyTier(String(agRes.value.agency.entitlements?.planType || 'starter'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const displayName = plannerUser?.name?.trim() || agencyName || 'Wedding Planner';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'WP';

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-[119] bg-black/[0.28] dark:bg-black/[0.52] lg:z-40 lg:bg-transparent"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Planner & Agency Profile"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[120] lg:z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] lg:top-3 lg:bottom-3 lg:w-[min(780px,calc(100vw-76px))] bg-white dark:bg-[#121216] rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.32)] overflow-hidden flex flex-col"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#0f766e]/10 border border-[#0f766e]/20 text-[#0f766e] dark:text-teal-400 flex items-center justify-center shrink-0">
              <User className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-base text-slate-900 dark:text-white leading-tight">
                Planner &amp; Agency Profile
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                Signed-in planner identity and active wedding studio
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Profile"
            className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-[#008069] text-white font-bold text-lg flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                      {displayName}
                    </h3>
                    <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 capitalize">
                      {formatRoleLabel(plannerUser?.agencyRole || plannerUser?.role)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    {agencyName} · <span className="capitalize">{agencyTier.replace(/_/g, ' ')}</span>
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAgencySettings();
                }}
                className="tahoe-touch-target h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer"
              >
                Edit Agency Identity
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/10 text-xs">
              <div className="p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Signed-in Email</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                  {loading ? 'Loading' : plannerUser?.email || 'Not configured'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Mobile / WhatsApp</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">
                  {loading ? 'Loading' : plannerUser?.phoneE164 || 'Not configured'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:pb-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50 dark:bg-[#14151a] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            Active Studio:{' '}
            <span className="font-semibold text-slate-800 dark:text-zinc-200">{agencyName}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] lg:min-h-0 lg:h-8 px-4 rounded-xl bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/10 dark:hover:bg-white/16 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </>
  );
};

export const WeddingSettingsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  initialSection?: WeddingSettingsSectionId | null;
  initialAnchorId?: string | null;
  initialSearchFocus?: boolean;
}> = ({
  isOpen,
  onClose,
  initialSection = null,
  initialAnchorId = null,
  initialSearchFocus = false,
}) => {
  const [activeSection, setActiveSection] = useState<WeddingSettingsSectionId | null>(
    initialSection || 'agency'
  );
  const [settingsQuery, setSettingsQuery] = useState('');
  const [highlightedAnchor, setHighlightedAnchor] = useState<string | null>(initialAnchorId);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const [agencyName, setAgencyName] = useState<string>('Wedding Agency');
  const [sessionUser, setSessionUser] = useState<{
    name?: string;
    email?: string;
    phoneE164?: string;
    agencyRole?: string;
    role?: string;
  } | null>(null);
  const [themePref, setThemePref] = useState<'light' | 'dark' | 'system'>('light');

  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const contentScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const saved = window.localStorage.getItem('tharo_wedding_theme_pref');
      if (saved === 'light' || saved === 'dark' || saved === 'system') {
        setThemePref(saved);
      } else {
        setThemePref(document.documentElement.classList.contains('dark') ? 'dark' : 'light');
      }
      const storedAgency = window.localStorage.getItem('tharo_wedding_agency_name');
      if (storedAgency) setAgencyName(storedAgency);
    } catch {}
    const syncAgency = (ev?: Event) => {
      const detailName = (ev as CustomEvent<{ name?: string }> | undefined)?.detail?.name;
      if (detailName) setAgencyName(detailName);
      else {
        const stored = window.localStorage.getItem('tharo_wedding_agency_name');
        if (stored) setAgencyName(stored);
      }
    };
    window.addEventListener('tharo:wedding-agency-updated', syncAgency as EventListener);
    window.addEventListener('tharo:wedding-session-updated', syncAgency as EventListener);
    return () => {
      window.removeEventListener('tharo:wedding-agency-updated', syncAgency as EventListener);
      window.removeEventListener('tharo:wedding-session-updated', syncAgency as EventListener);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 1023px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useWeddingModalScrollLock(isOpen && isMobileViewport);

  useEffect(() => {
    if (!isOpen) return;
    weddingApiFetch<{ user?: any }>('/auth/me')
      .then((res) => {
        if (res?.user) setSessionUser(res.user);
      })
      .catch(() => {});
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    queueMicrotask(() => {
      const fallbackSection: WeddingSettingsSectionId | null =
        typeof window !== 'undefined' && window.innerWidth < 1024 ? null : 'agency';
      setActiveSection(initialSection || fallbackSection);
      setHighlightedAnchor(initialAnchorId || null);
      if (initialSearchFocus) setSettingsQuery('');
    });
    const focusTimer = initialSearchFocus
      ? window.setTimeout(() => {
          if (searchInputRef.current && window.innerWidth >= 1024) searchInputRef.current.focus();
          else mobileSearchInputRef.current?.focus();
        }, 60)
      : null;
    return () => {
      if (focusTimer) window.clearTimeout(focusTimer);
    };
  }, [isOpen, initialSection, initialAnchorId, initialSearchFocus]);

  useEffect(() => {
    if (!isOpen || !activeSection || !highlightedAnchor) return;
    let clearTimer: number | null = null;
    let ringTarget: HTMLElement | null = null;
    const raf = window.requestAnimationFrame(() => {
      const root = contentScrollRef.current;
      if (!root) return;
      const el = root.querySelector(`[data-settings-anchor="${highlightedAnchor}"]`) as HTMLElement | null;
      if (el) {
        ringTarget = el;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('ring-2', 'ring-[#0f766e]/55');
        clearTimer = window.setTimeout(() => {
          el.classList.remove('ring-2', 'ring-[#0f766e]/55');
          setHighlightedAnchor(null);
        }, 1800);
      }
    });
    return () => {
      window.cancelAnimationFrame(raf);
      if (clearTimer) window.clearTimeout(clearTimer);
      ringTarget?.classList.remove('ring-2', 'ring-[#0f766e]/55');
    };
  }, [isOpen, activeSection, highlightedAnchor]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const handleApplyThemePref = (next: 'light' | 'dark' | 'system') => {
    setThemePref(next);
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem('tharo_wedding_theme_pref', next);
    } catch {}
    const wantsDark =
      next === 'dark'
        ? true
        : next === 'light'
        ? false
        : Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    const currentlyDark = document.documentElement.classList.contains('dark');
    if (wantsDark !== currentlyDark) {
      document.documentElement.classList.toggle('dark', wantsDark);
      try {
        window.localStorage.setItem('darkMode', String(wantsDark));
        window.dispatchEvent(new CustomEvent('tharo:theme-changed', { detail: { isDarkMode: wantsDark } }));
      } catch {}
    }
  };

  const sectionIcons: Record<
    WeddingSettingsSectionId,
    { icon: React.ReactNode; iconBg: string }
  > = {
    agency: {
      icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      iconBg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60',
    },
    team: {
      icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60',
    },
    operations: {
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
    },
    catalogs: {
      icon: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconBg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
    },
    waba: {
      icon: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconBg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
    },
    privacy: {
      icon: <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconBg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60',
    },
    billing: {
      icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
    },
    account: {
      icon: <User className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      iconBg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60',
    },
  };

  const normalizedQuery = settingsQuery.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!normalizedQuery) return WEDDING_SETTINGS_MODULES;
    return WEDDING_SETTINGS_MODULES.filter(
      (mod) =>
        mod.title.toLowerCase().includes(normalizedQuery) ||
        mod.shortSubtitle.toLowerCase().includes(normalizedQuery) ||
        mod.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [normalizedQuery]);

  const activeNavCard = WEDDING_SETTINGS_MODULES.find((c) => c.id === activeSection) || null;

  if (!isOpen) return null;

  return (
    <>
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 z-[119] bg-black/[0.28] dark:bg-black/[0.52] lg:z-40 lg:bg-transparent"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Event Planner OS Settings"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[120] lg:z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] lg:top-3 lg:bottom-3 lg:w-[min(1060px,calc(100vw-76px))] bg-white dark:bg-[#121216] rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.32)] overflow-hidden flex flex-col"
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {activeSection && (
              <button
                type="button"
                onClick={() => setActiveSection(null)}
                className="lg:hidden min-h-[44px] px-3 rounded-xl border border-slate-200/80 dark:border-white/10 hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center gap-1.5 text-slate-700 dark:text-zinc-200 font-semibold text-xs transition cursor-pointer"
                aria-label="Back to settings hub"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Settings</span>
              </button>
            )}
            <div className="w-10 h-10 rounded-2xl bg-[#0f766e]/10 border border-[#0f766e]/20 text-[#0f766e] dark:text-teal-400 hidden sm:flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-base text-slate-900 dark:text-white leading-tight truncate">
                {activeNavCard ? activeNavCard.title : 'Event Planner OS Settings'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                {activeNavCard
                  ? activeNavCard.shortSubtitle
                  : 'Agency identity, team access, operations, catalogs, WhatsApp, privacy, billing & account'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/5 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col lg:flex-row min-h-0">
          <aside className="hidden lg:flex w-64 shrink-0 border-r border-slate-200/70 dark:border-white/10 bg-slate-50 dark:bg-[#14151a] p-3 flex-col gap-2 overflow-y-auto [scrollbar-width:thin]">
            <div className="group/search relative flex items-center h-8.5 rounded-xl salon-tahoe-search-well shrink-0">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={settingsQuery}
                onChange={(e) => setSettingsQuery(e.target.value)}
                placeholder="Search settings"
                aria-label="Search settings"
                className={`w-full h-full bg-transparent pl-8 ${
                  settingsQuery ? 'pr-7' : 'pr-2.5'
                } rounded-xl text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none`}
              />
              {settingsQuery && (
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setSettingsQuery('')}
                  aria-label="Clear search"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/16 flex items-center justify-center text-slate-600 dark:text-zinc-200 cursor-pointer"
                >
                  <X className="w-2.5 h-2.5 stroke-[2.5]" />
                </button>
              )}
            </div>

            {WEDDING_SETTINGS_GROUPS.map((grp, grpIdx) => {
              const groupMods = filteredModules.filter((m) => m.groupId === grp.id);
              if (groupMods.length === 0) return null;
              return (
                <div
                  key={grp.id}
                  className={grpIdx > 0 ? 'pt-2 border-t border-slate-200/60 dark:border-white/10 space-y-0.5' : 'space-y-0.5'}
                >
                  <div className="px-2.5 pb-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                    {grp.label}
                  </div>
                  {groupMods.map((mod) => {
                    const isSelected = activeSection === mod.id;
                    const visual = sectionIcons[mod.id];
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setActiveSection(mod.id)}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900/7 dark:bg-[#23252b] text-slate-950 dark:text-white font-semibold'
                            : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-900/4 dark:hover:bg-[#1c1d22]'
                        }`}
                      >
                        <span className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${visual.iconBg}`}>
                          {visual.icon}
                        </span>
                        <span className="text-[12.5px] leading-snug whitespace-normal break-words">{mod.title}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </aside>

          <div ref={contentScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 min-w-0 bg-white dark:bg-[#121216]">
            {!activeSection ? (
              <div className="space-y-5">
                <div className="lg:hidden">
                  <div className="group/search relative flex items-center h-10 rounded-xl salon-tahoe-search-well">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      ref={mobileSearchInputRef}
                      type="text"
                      value={settingsQuery}
                      onChange={(e) => setSettingsQuery(e.target.value)}
                      placeholder="Search settings (Agency, Team, WhatsApp, Credits)"
                      aria-label="Search settings"
                      className={`w-full h-full bg-transparent pl-8 ${
                        settingsQuery ? 'pr-7' : 'pr-3'
                      } rounded-xl text-base md:text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:text-slate-400/95 focus:outline-none`}
                    />
                    {settingsQuery && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setSettingsQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-slate-300/75 dark:bg-white/16 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-2.5 h-2.5 stroke-[2.5]" />
                      </button>
                    )}
                  </div>
                </div>

                {WEDDING_SETTINGS_GROUPS.map((grp) => {
                  const groupMods = filteredModules.filter((m) => m.groupId === grp.id);
                  if (groupMods.length === 0) return null;
                  return (
                    <div key={grp.id} className="space-y-2.5">
                      <div className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">{grp.label}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {groupMods.map((mod) => {
                          const visual = sectionIcons[mod.id];
                          return (
                            <button
                              key={mod.id}
                              type="button"
                              onClick={() => setActiveSection(mod.id)}
                              className="group min-h-[112px] p-4 rounded-2xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-left transition-colors cursor-pointer flex items-start gap-3"
                            >
                              <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${visual.iconBg}`}>
                                {visual.icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white group-hover:text-[#0f766e] dark:group-hover:text-teal-400 transition-colors whitespace-normal break-words leading-snug">
                                    {mod.title}
                                  </h4>
                                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                                </div>
                                <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed whitespace-normal break-words">
                                  {mod.shortSubtitle}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div>
                {activeSection === 'agency' && <WeddingAgencyIdentitySettingsSection />}
                {activeSection === 'team' && <WeddingTeamAccessSettingsSection />}
                {activeSection === 'operations' && <WeddingOperationsDefaultsSettingsSection />}
                {activeSection === 'catalogs' && <WeddingCatalogsSettingsSection />}
                {activeSection === 'waba' && <WeddingWabaComplianceSettingsSection />}
                {activeSection === 'privacy' && <WeddingPrivacyPermitsSettingsSection />}
                {activeSection === 'billing' && <WeddingBillingCreditsSettingsSection />}
                {activeSection === 'account' && (
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                            Signed-In Planner Account
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Your active Wedding Studio session is isolated to this agency account
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                          {sessionUser ? 'Active' : 'Loading'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200/70 dark:border-white/10">
                        <div className="p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10">
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">Name</div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                            {sessionUser?.name || agencyName}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10">
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">Contact</div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                            {sessionUser?.email || sessionUser?.phoneE164 || '—'}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10">
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">Role</div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5 capitalize">
                            {formatRoleLabel(sessionUser?.agencyRole || sessionUser?.role)}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                            Appearance
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Choose Light, Dark, or follow your device setting
                          </p>
                        </div>
                        {themePref === 'dark' ? (
                          <Moon className="w-4 h-4 text-blue-400 shrink-0" />
                        ) : (
                          <Sun className="w-4 h-4 text-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-200/70 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 max-w-sm">
                        {(['light', 'dark', 'system'] as const).map((pref) => {
                          const selected = themePref === pref;
                          return (
                            <button
                              key={pref}
                              type="button"
                              onClick={() => handleApplyThemePref(pref)}
                              className={`min-h-[36px] rounded-lg text-xs font-semibold capitalize transition cursor-pointer ${
                                selected
                                  ? 'bg-white dark:bg-[#252730] text-slate-900 dark:text-white shadow-2xs'
                                  : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100'
                              }`}
                            >
                              {pref}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => {
                          void performWeddingSignOut();
                        }}
                        className="tahoe-touch-target h-9 px-4 rounded-xl salon-tahoe-control-pill text-slate-800 dark:text-zinc-100 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Switch Account</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void performWeddingSignOut();
                        }}
                        className="tahoe-touch-target h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Sign Out of Wedding Studio</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:pb-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50 dark:bg-[#14151a] flex items-center justify-between gap-3 shrink-0">
          <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 font-medium truncate">
            Active Studio:{' '}
            <span className="font-semibold text-slate-800 dark:text-zinc-200">{agencyName}</span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] lg:min-h-0 lg:h-8 px-4 rounded-xl bg-slate-900/8 hover:bg-slate-900/14 dark:bg-white/10 dark:hover:bg-white/16 text-slate-800 dark:text-zinc-100 font-semibold text-xs transition cursor-pointer shrink-0"
          >
            Done
          </button>
        </div>
      </div>
    </>
  );
};
