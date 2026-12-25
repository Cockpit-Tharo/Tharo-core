'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  Clock,
  Headphones,
  Lock,
  LogOut,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  User,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { logoutAndRedirect } from '@/lib/api';
import { WeddingTeamAccessSettingsSection } from '@/components/weds/planner/WeddingTeamAccessSettingsSection';
import {
  WeddingAgencyIdentitySettingsSection,
  WeddingBillingCreditsSettingsSection,
  WeddingCatalogsSettingsSection,
  WeddingGovernanceDefaultsSettingsSection,
  WeddingWabaComplianceSettingsSection,
} from '@/components/weds/planner/WeddingSettingsSections';

export type WeddingSettingsSectionId =
  | 'agency'
  | 'team'
  | 'governance'
  | 'waba'
  | 'catalogs'
  | 'billing'
  | 'security'
  | 'help_support';

export const WEDDING_SETTINGS_GROUPS: Array<{ id: string; label: string }> = [
  { id: 'agency_team', label: 'Agency & Team' },
  { id: 'whatsapp_catalogs', label: 'WhatsApp & Catalogs' },
  { id: 'billing_security', label: 'Billing, Security & Support' },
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
    title: 'Agency Identity & White-Labeling',
    shortSubtitle: 'Agency name, GSTIN, letterhead logo, WhatsApp footer & custom domain',
    keywords: ['agency', 'legal name', 'gstin', 'logo', 'letterhead', 'white label', 'custom domain', 'country', 'timezone', 'footer'],
  },
  {
    id: 'team',
    groupId: 'agency_team',
    title: 'Team & Per-Wedding RBAC',
    shortSubtitle: 'Super Admin, Event Leads, per-wedding roles & granular module toggles',
    keywords: ['team', 'staff', 'roles', 'rbac', 'permissions', 'invite', 'suspend', 'lead planner', 'co-planner', 'hospitality', 'transport'],
  },
  {
    id: 'governance',
    groupId: 'agency_team',
    title: 'Agency Governance Defaults',
    shortSubtitle: 'Default ID auto-purge days, gallery window, quiet hours & host guardrails',
    keywords: ['governance', 'retention', 'purge', 'quiet hours', 'dnd', 'e-sign', 'co-planner', 'host permissions', 'defaults'],
  },
  {
    id: 'waba',
    groupId: 'whatsapp_catalogs',
    title: 'WhatsApp & WABA Compliance',
    shortSubtitle: 'Shared-WABA collision policy, fallback language, retries & opt-out registry',
    keywords: ['whatsapp', 'waba', 'meta', 'collision', 'retry', 'backoff', 'webhooks', 'opt out', 'opt-out', 'compliance'],
  },
  {
    id: 'catalogs',
    groupId: 'whatsapp_catalogs',
    title: 'Dietary, Beverage & Invite Catalogs',
    shortSubtitle: 'Reusable meal tags, bar options, default invite tiers & RSVP question presets',
    keywords: ['dietary', 'jain', 'veg', 'beverage', 'bar', 'invite tier', 'sahparivar', 'rsvp questions', 'catalog'],
  },
  {
    id: 'billing',
    groupId: 'billing_security',
    title: 'Billing, Event Credits & Meta Spend',
    shortSubtitle: 'Event credit packs, GST tax invoices, credit ledger & per-wedding Meta spend',
    keywords: ['billing', 'plan', 'event credits', 'ledger', 'meta spend', 'cashfree', 'single event', 'season pack', 'gst'],
  },
  {
    id: 'security',
    groupId: 'billing_security',
    title: 'Security & Studio Session',
    shortSubtitle: 'Authenticated planner identity, agency scope & session sign out',
    keywords: ['security', 'session', 'logout', 'sign out', 'access', 'role'],
  },
  {
    id: 'help_support',
    groupId: 'billing_security',
    title: 'Help & Contact Support',
    shortSubtitle: 'Wedding hospitality operations support, priority escalation & setup guidance',
    keywords: ['help', 'support', 'contact', 'ticket', 'email', 'phone'],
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
  const [agencyTier, setAgencyTier] = useState<string>('free_sandbox');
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
          setAgencyTier(String(agRes.value.agency.entitlements?.planType || 'free_sandbox'));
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
        className="fixed inset-0 z-[119] bg-black/[0.20] dark:bg-black/[0.38] lg:z-40 lg:bg-transparent"
      />

      <div
        role="dialog"
        aria-modal="false"
        aria-label="Planner & Agency Profile"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[120] lg:z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] lg:top-3 lg:bottom-3 lg:w-[min(780px,calc(100vw-76px))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col"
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
                Verified planner session identity and active wedding agency context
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
          <div className="p-5 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.09] space-y-4">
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
                      {(plannerUser?.agencyRole || plannerUser?.role || 'planner').replace(/_/g, ' ')}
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
                className="h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] text-white text-xs font-semibold cursor-pointer"
              >
                Edit Agency Identity
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/70 dark:border-white/[0.08] text-xs">
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Signed-in Email</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                  {loading ? 'Loading' : plannerUser?.email || 'Not configured'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08]">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Mobile / WhatsApp</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">
                  {loading ? 'Loading' : plannerUser?.phoneE164 || 'Not configured'}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:pb-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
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
  const [agencyName, setAgencyName] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Wedding Agency';
    return window.localStorage.getItem('tharo_wedding_agency_name') || 'Wedding Agency';
  });
  const [sessionUser, setSessionUser] = useState<{
    name?: string;
    email?: string;
    agencyRole?: string;
    role?: string;
  } | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const contentScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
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
        typeof window !== 'undefined' && window.innerWidth < 768 ? null : 'agency';
      setActiveSection(initialSection || fallbackSection);
      setHighlightedAnchor(initialAnchorId || null);
      if (initialSearchFocus) setSettingsQuery('');
    });
    const focusTimer = initialSearchFocus
      ? window.setTimeout(() => {
          if (searchInputRef.current && window.innerWidth >= 768) searchInputRef.current.focus();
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

  const sectionIcons: Record<
    WeddingSettingsSectionId,
    { icon: React.ReactNode; badge: string; iconBg: string }
  > = {
    agency: {
      icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      badge: 'Agency Profile & Domain',
      iconBg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60',
    },
    team: {
      icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      badge: 'Planner RBAC',
      iconBg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60',
    },
    governance: {
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      badge: 'Retention & Guardrails',
      iconBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
    },
    waba: {
      icon: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      badge: 'WABA Compliance',
      iconBg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
    },
    catalogs: {
      icon: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      badge: 'Dietary & Tiers',
      iconBg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
    },
    billing: {
      icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      badge: 'Credits & Invoices',
      iconBg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
    },
    security: {
      icon: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      badge: 'Session & Access',
      iconBg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60',
    },
    help_support: {
      icon: <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />,
      badge: 'Support',
      iconBg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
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
        className="fixed inset-0 z-[119] bg-black/[0.20] dark:bg-black/[0.38] lg:z-40 lg:bg-transparent"
      />

      <div
        role="dialog"
        aria-modal="false"
        aria-label="Event Planner OS Settings"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        onClick={(e) => e.stopPropagation()}
        className="fixed z-[120] lg:z-50 left-3 right-3 lg:left-[60px] lg:right-auto top-[max(0.75rem,env(safe-area-inset-top))] bottom-[calc(max(1.25rem,env(safe-area-inset-bottom))+var(--keyboard-inset,0px))] lg:top-3 lg:bottom-3 lg:w-[min(1060px,calc(100vw-76px))] bg-white/95 dark:bg-[#121216]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.28)] overflow-hidden flex flex-col"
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
                  : 'Agency identity, per-wedding RBAC, governance defaults, WhatsApp compliance & event credits'}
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
          <aside className="hidden lg:flex w-64 shrink-0 border-r border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] p-3 flex-col gap-2 overflow-y-auto [scrollbar-width:thin]">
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
                  className={grpIdx > 0 ? 'pt-2 border-t border-slate-200/60 dark:border-white/[0.07] space-y-0.5' : 'space-y-0.5'}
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
                            ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white font-semibold'
                            : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-900/4 dark:hover:bg-white/6'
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

          <div ref={contentScrollRef} className="flex-1 overflow-y-auto p-4 sm:p-6 min-w-0">
            {!activeSection || (normalizedQuery && !activeSection) ? (
              <div className="space-y-5">
                <div className="lg:hidden">
                  <div className="group/search relative flex items-center h-9 rounded-xl salon-tahoe-search-well">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      ref={mobileSearchInputRef}
                      type="text"
                      value={settingsQuery}
                      onChange={(e) => setSettingsQuery(e.target.value)}
                      placeholder="Search settings (Agency, RBAC, WhatsApp, Credits)"
                      aria-label="Search settings"
                      className={`w-full h-full bg-transparent pl-8 ${
                        settingsQuery ? 'pr-7' : 'pr-3'
                      } rounded-xl text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:text-slate-400/95 focus:outline-none`}
                    />
                    {settingsQuery && (
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => setSettingsQuery('')}
                        aria-label="Clear search"
                        className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/16 flex items-center justify-center cursor-pointer"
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
                              className="group min-h-[120px] p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] hover:border-slate-300 dark:hover:border-white/20 text-left transition-colors cursor-pointer flex items-start gap-3"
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
                {activeSection === 'governance' && <WeddingGovernanceDefaultsSettingsSection />}
                {activeSection === 'waba' && <WeddingWabaComplianceSettingsSection />}
                {activeSection === 'catalogs' && <WeddingCatalogsSettingsSection />}
                {activeSection === 'billing' && <WeddingBillingCreditsSettingsSection />}
                {activeSection === 'security' && (
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.09] space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                            Active Event Planner Session
                          </h4>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            HttpOnly cookie-scoped session isolated to Event Planner OS
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                          Verified
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-200/70 dark:border-white/[0.08]">
                        <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08]">
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">Operator</div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                            {sessionUser?.name || agencyName}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08]">
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">Role</div>
                          <div className="font-semibold text-slate-900 dark:text-white mt-0.5 capitalize">
                            {(sessionUser?.agencyRole || sessionUser?.role || 'super_admin').replace(/_/g, ' ')}
                          </div>
                        </div>
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => {
                            void fetch('/api/wedding/auth/logout', { method: 'POST', credentials: 'include' })
                              .catch(() => {})
                              .finally(() => {
                                void logoutAndRedirect();
                              });
                          }}
                          className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Sign Out of Wedding Studio</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
                {activeSection === 'help_support' && (
                  <div className="p-5 rounded-2xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.09] space-y-3">
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                      <span>Event Planner Operations Support</span>
                    </h4>
                    <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                      Need priority assistance with Meta Embedded Signup v5, custom CNAME domain verification, high-volume destination wedding guest imports, or GST tax invoices?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                      <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08]">
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">Priority Desk Email</div>
                        <a
                          href="mailto:support@tharo.in"
                          className="font-semibold text-[#0f766e] dark:text-teal-400 hover:underline mt-0.5 block"
                        >
                          support@tharo.in
                        </a>
                      </div>
                      <div className="p-3 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08]">
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">Live Hospitality Support Hours</div>
                        <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                          Daily · 08:00 AM – 11:00 PM IST
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] lg:pb-3 border-t border-slate-200/70 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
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
