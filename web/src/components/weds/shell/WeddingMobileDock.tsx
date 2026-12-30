'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Building2,
  ChevronRight,
  Clock,
  FileCheck2,
  Key,
  Layers,
  LogOut,
  MapPin,
  MessageSquare,
  Moon,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  User,
  Utensils,
  Wallet,
  Workflow,
  X,
} from 'lucide-react';
import { TabType } from '@/types';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { isLocalDevHostname } from '@/lib/verticalHostConfig';
import { isWeddingSubdomainHost } from '@/weds/lib/routing';
import { OS_SWITCH_ORDER } from '@/components/layout/FloatingNavRail';
import { IndustryVerticalId } from '@/config/verticals/types';
import {
  WEDDING_SETTINGS_GROUPS,
  WEDDING_SETTINGS_MODULES,
  type WeddingSettingsSectionId,
} from './WeddingProfileSettingsModal';
import { performWeddingSignOut } from './WeddingAuthGate';
import { WeddingDemoDataPanel } from './WeddingDemoDataPanel';

const SALON_PARITY_DOCK_SLOTS: ReadonlyArray<{
  id: TabType;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  requiresWedding?: boolean;
}> = [
  { id: 'automation', label: 'Automate', Icon: Workflow, requiresWedding: true },
  { id: 'connectors', label: 'Connect', Icon: Plug },
  { id: 'suggestions', label: 'Suggestions', Icon: Sparkles },
];

export const WeddingMobileDock: React.FC<{
  activeTab: TabType;
  onNavigateTab: (tab: TabType) => void;
  weddingHasActiveSlug: boolean;
  initials: string;
}> = ({ activeTab, onNavigateTab, weddingHasActiveSlug, initials }) => {
  const activeDockIdx =
    activeTab === 'profile'
      ? 3
      : SALON_PARITY_DOCK_SLOTS.findIndex((s) => s.id === activeTab);

  return (
    <nav
      aria-label="Mobile Navigation"
      className="fixed lg:hidden left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-full sm:max-w-[420px] bottom-[max(0.75rem,env(safe-area-inset-bottom))] h-[62px] p-[5px] rounded-full tahoe-golden-gate-dock salon-mobile-dock-shell z-30 select-none"
    >
      <div className="relative grid grid-cols-4 w-full h-full">
        {activeDockIdx !== -1 && (
          <motion.span
            layoutId="wedding-mobile-dock-active-pill"
            aria-hidden="true"
            transition={{ type: 'spring', stiffness: 460, damping: 36, mass: 0.72 }}
            style={{
              width: '25%',
              transform: `translate3d(${activeDockIdx * 100}%, 0, 0)`,
            }}
            className="pointer-events-none absolute top-0 bottom-0 left-0 z-0 h-full rounded-full bg-slate-900 dark:bg-white shadow-[0_4px_14px_rgba(15,23,42,0.22),inset_0_1px_0_rgba(255,255,255,0.22)] dark:shadow-[0_4px_14px_rgba(0,0,0,0.35)] will-change-transform"
          />
        )}
        {SALON_PARITY_DOCK_SLOTS.map(({ id, label, Icon, requiresWedding }) => {
          const isSlotActive = activeTab === id;
          const isLocked = Boolean(requiresWedding && !weddingHasActiveSlug);
          return (
            <button
              key={id}
              type="button"
              disabled={isLocked}
              aria-disabled={isLocked || undefined}
              title={isLocked ? 'Select a wedding from All Weddings to unlock' : label}
              onClick={() => {
                if (!isLocked) onNavigateTab(id);
              }}
              data-testid={`wedding-mobile-dock-${id}`}
              className={`relative z-10 h-full min-h-[44px] min-w-0 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 ${
                isLocked
                  ? 'opacity-40 cursor-not-allowed text-slate-500 dark:text-zinc-500'
                  : isSlotActive
                  ? 'cursor-pointer text-white dark:text-slate-900 font-semibold'
                  : 'cursor-pointer text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0" />
              <span className="text-[10px] leading-[1.15]">{label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onNavigateTab('profile')}
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          aria-label="Profile, Event Credits & Settings"
          data-testid="wedding-mobile-dock-profile"
          className={`relative z-10 h-full min-h-[44px] min-w-0 px-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 cursor-pointer ${
            activeTab === 'profile'
              ? 'text-white dark:text-slate-900 font-semibold'
              : 'text-slate-700 dark:text-zinc-200 hover:text-slate-950 dark:hover:text-white font-medium'
          }`}
        >
          <span className="w-5 h-5 rounded-full bg-[#008069] text-white text-[9.5px] font-bold flex items-center justify-center shrink-0 ring-[1.5px] ring-emerald-400/90">
            {initials}
          </span>
          <span className="text-[10px] leading-[1.15]">Profile</span>
        </button>
      </div>
    </nav>
  );
};

export const WeddingMobileProfileView: React.FC<{
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenEditProfile: () => void;
  onOpenSettings: (
    section?: WeddingSettingsSectionId | null,
    options?: { anchorId?: string | null; focusSearch?: boolean }
  ) => void;
  onSelectVertical: (vertical: IndustryVerticalId) => void;
  isWeddingHostLocked: boolean;
  agencyName?: string;
  plannerIdentity?: { name?: string | null; email?: string | null; role?: string | null } | null;
}> = ({
  isDarkMode,
  onToggleDarkMode,
  onOpenEditProfile,
  onOpenSettings,
  onSelectVertical,
  isWeddingHostLocked,
  agencyName = 'Event Planner Studio',
  plannerIdentity,
}) => {
  const router = useRouter();
  const [settingsQuery, setSettingsQuery] = useState('');
  const [themePref, setThemePref] = useState<'light' | 'dark' | 'system'>(() => {
    if (typeof window === 'undefined') return isDarkMode ? 'dark' : 'light';
    try {
      const saved = window.localStorage.getItem('tharo_wedding_theme_pref');
      if (saved === 'light' || saved === 'dark' || saved === 'system') return saved;
    } catch {}
    return isDarkMode ? 'dark' : 'light';
  });
  const handleThemePref = (next: 'light' | 'dark' | 'system') => {
    setThemePref(next);
    try {
      window.localStorage.setItem('tharo_wedding_theme_pref', next);
    } catch {}
    const wantsDark =
      next === 'dark'
        ? true
        : next === 'light'
        ? false
        : typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    if (wantsDark !== isDarkMode) onToggleDarkMode();
  };
  const [creditsLoading, setCreditsLoading] = useState(false);
  const [creditsData, setCreditsData] = useState<{
    eventCreditsRemaining: number;
    activeWeddingsCount: number;
    estimatedMetaInr: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setCreditsLoading(true);
    });
    weddingApiFetch<any>('/planner/agency/billing-ledger')
      .then((res) => {
        if (!active || !res) return;
        setCreditsData({
          eventCreditsRemaining: Number(res.entitlements?.eventCreditsRemaining ?? 0),
          activeWeddingsCount: Number(res.activeWeddingsCount ?? 0),
          estimatedMetaInr: Number(res.totals?.estimatedMetaInr ?? 0),
        });
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCreditsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isHostSubdomainLocked =
    isWeddingHostLocked ||
    (typeof window !== 'undefined' && isWeddingSubdomainHost(window.location.hostname));
  const canSwitchOsMode =
    !isHostSubdomainLocked &&
    typeof window !== 'undefined' &&
    isLocalDevHostname(window.location.hostname);

  const handleCycleAppMode = () => {
    if (!canSwitchOsMode) return;
    const idx = OS_SWITCH_ORDER.indexOf('wedding_os');
    const nextIdx = idx >= 0 ? (idx + 1) % OS_SWITCH_ORDER.length : 0;
    onSelectVertical(OS_SWITCH_ORDER[nextIdx]);
  };

  const displayName = plannerIdentity?.name?.trim() || agencyName || 'Wedding Planner';
  const initials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'WP';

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

  const sectionIcons: Record<WeddingSettingsSectionId, { icon: React.ReactNode; bg: string }> = {
    agency: {
      icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      bg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60',
    },
    team: {
      icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      bg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60',
    },
    operations: {
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      bg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
    },
    catalogs: {
      icon: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
    },
    waba: {
      icon: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
    },
    privacy: {
      icon: <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      bg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60',
    },
    billing: {
      icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      bg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
    },
    account: {
      icon: <User className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      bg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60',
    },
  };

  return (
    <div
      data-testid="mobile-profile-page"
      className="h-full w-full overflow-y-auto px-3 sm:px-6 pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-8 [scrollbar-width:thin]"
    >
      <div className="max-w-2xl mx-auto space-y-4">
        <section className="p-4 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-3.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-14 h-14 rounded-full bg-[#008069] text-white font-bold text-base flex items-center justify-center shrink-0 ring-2 ring-emerald-500/80">
              {initials}
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
                {displayName}
              </h1>
              <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-0.5 capitalize">
                {plannerIdentity?.role ? plannerIdentity.role.replace(/_/g, ' ') : 'Planner'}
              </div>
              <div className="flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                <span className="truncate">{agencyName}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="min-h-[44px] px-3 rounded-xl bg-slate-900/6 hover:bg-slate-900/10 dark:bg-[#1e2028] dark:hover:bg-[#272a33] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>Planner Profile</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings(null, { focusSearch: true })}
              className="min-h-[44px] px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>All Settings</span>
            </button>
          </div>
        </section>

        <section className="p-4 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
              <span>Event Credits &amp; Meta Spend</span>
            </h2>
            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'wedding-billing-credits' })}
              className="text-xs font-semibold text-[#0f766e] dark:text-teal-400 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Manage Billing</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'wedding-billing-credits' })}
              className="p-2.5 rounded-xl bg-[#eef1f6]/80 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 text-left cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Event Credits</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                {creditsData ? `${creditsData.eventCreditsRemaining} Cr` : creditsLoading ? 'Loading' : '—'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'wedding-billing-credits' })}
              className="p-2.5 rounded-xl bg-[#eef1f6]/80 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 text-left cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Weddings</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                {creditsData ? creditsData.activeWeddingsCount : creditsLoading ? 'Loading' : '—'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'wedding-meta-spend' })}
              className="p-2.5 rounded-xl bg-[#eef1f6]/80 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/10 text-left cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Meta Spend</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                {creditsData ? `₹${creditsData.estimatedMetaInr.toFixed(0)}` : 'Direct'}
              </div>
            </button>
          </div>
        </section>

        <section className="space-y-2.5">
          <div className="rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] p-3 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Appearance</div>
              {isDarkMode ? (
                <Moon className="w-4 h-4 text-blue-400 shrink-0" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500 shrink-0" />
              )}
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.07]">
              {(['light', 'dark', 'system'] as const).map((pref) => {
                const isSelected = themePref === pref;
                return (
                  <button
                    key={pref}
                    type="button"
                    onClick={() => handleThemePref(pref)}
                    className={`min-h-[36px] rounded-lg text-[11px] font-semibold capitalize transition cursor-pointer ${
                      isSelected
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

          {canSwitchOsMode && (
            <button
              type="button"
              onClick={handleCycleAppMode}
              className="w-full min-h-[54px] p-3 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] text-left flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">App Mode</div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">Events</div>
              </div>
              <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </button>
          )}

          <div className="rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] p-3 space-y-2">
            <div className="text-xs font-semibold text-slate-900 dark:text-white">Demo Data</div>
            <WeddingDemoDataPanel role={plannerIdentity?.role} />
          </div>
        </section>

        <section className="space-y-3">
          <div className="px-0.5">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">Settings &amp; Controls</h2>
          </div>

          <div className="group/search relative flex items-center h-9 rounded-xl salon-tahoe-search-well">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Search settings (Agency, Team, WhatsApp, Credits)"
              aria-label="Search settings"
              className={`w-full h-full bg-transparent pl-8 ${
                settingsQuery ? 'pr-8' : 'pr-3'
              } rounded-xl text-base md:text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:text-slate-400/95 focus:outline-none`}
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

          {WEDDING_SETTINGS_GROUPS.map((grp) => {
            const items = filteredModules.filter((m) => m.groupId === grp.id);
            if (items.length === 0) return null;
            return (
              <div key={grp.id} className="space-y-1.5">
                <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">{grp.label}</div>
                <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white/95 dark:bg-[#14161c]/95 divide-y divide-slate-200/70 dark:divide-white/[0.07] overflow-hidden">
                  {items.map((mod) => {
                    const visual = sectionIcons[mod.id];
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => onOpenSettings(mod.id)}
                        className="w-full min-h-[54px] px-3.5 py-2.5 text-left flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] transition cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${visual.bg}`}>
                            {visual.icon}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                              {mod.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                              {mod.shortSubtitle}
                            </div>
                          </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                void performWeddingSignOut();
              }}
              data-testid="mobile-switch-account-btn"
              className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white/95 dark:bg-[#14161c]/95 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <span className="flex items-center gap-3 text-[13px] font-semibold text-slate-800 dark:text-zinc-100">
                <Key className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                <span>Switch Account</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>

            <button
              type="button"
              onClick={() => {
                void performWeddingSignOut();
              }}
              data-testid="mobile-sign-out-btn"
              className="w-full min-h-[48px] px-3.5 rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between gap-3 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 cursor-pointer"
            >
              <span className="flex items-center gap-3 text-[13px] font-semibold text-rose-700 dark:text-rose-300">
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Sign Out</span>
              </span>
              <ChevronRight className="w-4 h-4 text-rose-400" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
