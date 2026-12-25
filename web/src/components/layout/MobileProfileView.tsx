'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  User,
  Wallet,
  Settings,
  Sun,
  Moon,
  Building2,
  Terminal,
  Search,
  Sparkles,
  Phone,
  ChevronRight,
  MapPin,
  ShieldCheck,
  MessageSquare,
  Lock,
  CreditCard,
  Clock,
  Key,
  Globe,
  Layers,
  X,
  Percent,
  Package,
  Headphones,
  Utensils,
  LogOut
} from 'lucide-react';
import { useBranch, PresenceStatus } from '@/context/BranchContext';
import { apiClient, logoutAndRedirect } from '@/lib/api';
import {
  SETTINGS_GROUPS,
  SettingsSectionId,
  buildSettingsCatalog,
  buildSettingsSearchItems
} from '@/config/settingsCatalog';
import { IndustryVerticalId } from '@/config/verticals/types';
import { OS_SWITCH_ORDER } from './FloatingNavRail';

import { isWeddingSubdomainHost } from '@/weds/lib/routing';
import { isLocalDevHostname } from '@/lib/verticalHostConfig';

interface MobileProfileViewProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  onOpenEditProfile: () => void;
  onOpenSettings: (
    section?: SettingsSectionId | null,
    options?: { anchorId?: string | null; focusSearch?: boolean }
  ) => void;
  onOpenSystemLogs?: () => void;
  onSelectVertical?: (vertical: IndustryVerticalId) => void;
  canViewAuditLogs?: boolean;
  isWeddingHostLocked?: boolean;
}

export const MobileProfileView: React.FC<MobileProfileViewProps> = ({
  isDarkMode,
  onToggleDarkMode,
  onOpenEditProfile,
  onOpenSettings,
  onOpenSystemLogs,
  onSelectVertical,
  canViewAuditLogs = false,
  isWeddingHostLocked = false
}) => {
  const router = useRouter();
  const {
    selectedPersona,
    authUserProfile,
    presenceStatus,
    setPresenceStatus,
    activeVertical,
    verticalConfig,
    currentBranch,
    branches,
    terminology,
    language,
    setLanguage
  } = useBranch();

  const [settingsQuery, setSettingsQuery] = useState('');
  const [quotaLoading, setQuotaLoading] = useState(false);
  const [quota, setQuota] = useState<{
    pipoCredits?: {
      planTierKey?: string;
      totalAvailable: number;
    };
    callingCredits?: {
      didActive: boolean;
      totalAvailable: number;
      estimatedMinutesRemaining: number;
    };
    metaBilling?: {
      estimatedSpendInr: number;
      syncedSpendAmount?: number;
      syncedCurrency?: string;
    };
  } | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setQuotaLoading(true);
    });
    apiClient<{
      pipoCredits?: { planTierKey?: string; totalAvailable: number };
      callingCredits?: {
        didActive: boolean;
        totalAvailable: number;
        estimatedMinutesRemaining: number;
      };
      metaBilling?: {
        estimatedSpendInr: number;
        syncedSpendAmount?: number;
        syncedCurrency?: string;
      };
    }>('/api/pipo/quota')
      .then((res) => {
        if (active && res) setQuota(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setQuotaLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isTwoStateAvailability = activeVertical === 'dental' || activeVertical === 'salon';
  const isOnline = isTwoStateAvailability
    ? presenceStatus !== 'offline' && presenceStatus !== 'away'
    : presenceStatus === 'online';
  const nextToggleStatus: PresenceStatus = isOnline ? 'offline' : 'online';

  const presenceDotClass =
    presenceStatus === 'online'
      ? 'bg-emerald-500'
      : presenceStatus === 'inclinic'
      ? 'bg-amber-500'
      : presenceStatus === 'offline'
      ? 'bg-rose-500'
      : 'bg-slate-400';

  const presenceRingClass =
    presenceStatus === 'online'
      ? 'ring-emerald-500/80'
      : presenceStatus === 'inclinic'
      ? 'ring-amber-500/80'
      : presenceStatus === 'offline'
      ? 'ring-rose-500/80'
      : 'ring-slate-400/70';

  const metaSpendLabel =
    typeof quota?.metaBilling?.syncedSpendAmount === 'number'
      ? `${quota.metaBilling.syncedCurrency === 'USD' ? '$' : '₹'}${quota.metaBilling.syncedSpendAmount.toLocaleString('en-IN', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2
        })}`
      : quota?.metaBilling
      ? `₹${quota.metaBilling.estimatedSpendInr.toLocaleString('en-IN', {
          minimumFractionDigits: 0,
          maximumFractionDigits: 2
        })}`
      : 'Direct';

  const sectionIcons: Record<SettingsSectionId, { icon: React.ReactNode; bg: string }> = {
    clinic: {
      icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      bg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60'
    },
    roles: {
      icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      bg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60'
    },
    operating_hours: {
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      bg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60'
    },
    payroll_commissions: {
      icon: <Percent className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      bg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60'
    },
    ai_receptionist: {
      icon: <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60'
    },
    ai_keys: {
      icon: <Key className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60'
    },
    integrations: {
      icon: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60'
    },
    wedding_catalogs: {
      icon: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60'
    },
    payments_gst: {
      icon: <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      bg: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60'
    },
    loyalty_inventory: {
      icon: <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60'
    },
    billing: {
      icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      bg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60'
    },
    security: {
      icon: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      bg: 'bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60'
    },
    help_support: {
      icon: <Headphones className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />,
      bg: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60'
    }
  };

  const settingsCatalog = useMemo(
    () => buildSettingsCatalog(terminology, verticalConfig),
    [terminology, verticalConfig]
  );
  const deepSearchItems = useMemo(
    () => buildSettingsSearchItems(terminology, verticalConfig),
    [terminology, verticalConfig]
  );

  const normalizedQuery = settingsQuery.trim().toLowerCase();
  const filteredModules = useMemo(() => {
    if (!normalizedQuery) return settingsCatalog;
    return settingsCatalog.filter(
      (mod) =>
        mod.title.toLowerCase().includes(normalizedQuery) ||
        mod.shortSubtitle.toLowerCase().includes(normalizedQuery) ||
        mod.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [settingsCatalog, normalizedQuery]);

  const filteredDeepItems = useMemo(() => {
    if (!normalizedQuery) return [];
    return deepSearchItems.filter(
      (entry) =>
        entry.title.toLowerCase().includes(normalizedQuery) ||
        entry.subtitle.toLowerCase().includes(normalizedQuery) ||
        entry.sectionTitle.toLowerCase().includes(normalizedQuery) ||
        entry.keywords.some((kw) => kw.includes(normalizedQuery))
    );
  }, [deepSearchItems, normalizedQuery]);

  const isHostSubdomainLocked =
    isWeddingHostLocked ||
    (typeof window !== 'undefined' && isWeddingSubdomainHost(window.location.hostname));
  const canSwitchOsMode =
    !isHostSubdomainLocked &&
    typeof window !== 'undefined' &&
    isLocalDevHostname(window.location.hostname);

  const handleCycleAppMode = () => {
    if (!canSwitchOsMode || !onSelectVertical) return;
    const idx = OS_SWITCH_ORDER.indexOf(activeVertical);
    const nextIdx = idx >= 0 ? (idx + 1) % OS_SWITCH_ORDER.length : 0;
    onSelectVertical(OS_SWITCH_ORDER[nextIdx]);
  };

  return (
    <div
      data-testid="mobile-profile-page"
      className="h-full w-full overflow-y-auto px-3 sm:px-6 pt-3 pb-28 lg:pb-8 [scrollbar-width:thin]"
    >
      <div className="max-w-2xl mx-auto space-y-4">
        {/* 1. Instagram-Style Account Hero Card */}
        <section className="p-4 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <div
                className={`w-14 h-14 rounded-full bg-[#008069] text-white font-bold text-base flex items-center justify-center shrink-0 ring-2 ${presenceRingClass}`}
              >
                {((authUserProfile?.name?.trim() || (selectedPersona.id === 'super_admin' ? 'Workspace Account' : selectedPersona.name))
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('')) || selectedPersona.avatarInitials}
              </div>
              <div className="min-w-0">
                <h1 className="text-base font-bold text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
                  {authUserProfile?.name?.trim() || (selectedPersona.id === 'super_admin' ? 'Workspace Account' : selectedPersona.name)}
                </h1>
                <div className="text-xs font-medium text-indigo-600 dark:text-indigo-400 mt-0.5">
                  {authUserProfile?.role || selectedPersona.role}
                </div>
                <div className="flex items-center gap-1 text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                  <MapPin className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {currentBranch?.name || terminology.orgEntityNameDefault}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void setPresenceStatus(nextToggleStatus)}
              className="h-8 px-3 rounded-full bg-slate-100 dark:bg-white/[0.08] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <span className={`w-2 h-2 rounded-full ${presenceDotClass}`} />
              <span>{isOnline ? 'Online' : 'Offline'}</span>
            </button>
          </div>

          {/* Primary Instagram-Style Action Pair */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onOpenEditProfile}
              className="min-h-[40px] px-3 rounded-xl bg-slate-900/6 hover:bg-slate-900/10 dark:bg-white/[0.08] dark:hover:bg-white/[0.14] text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>Edit Profile</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings(null, { focusSearch: true })}
              className="min-h-[40px] px-3 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>All Settings</span>
            </button>
          </div>
        </section>

        {/* 2. Wallet & Credits Overview */}
        <section className="p-4 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] shadow-2xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
              <span>Wallet &amp; Credits</span>
            </h2>
            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'billing-plan-wallet' })}
              className="text-xs font-semibold text-[#0f766e] dark:text-teal-400 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <span>Manage Billing</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'billing-plan-wallet' })}
              className="p-2.5 rounded-xl bg-[#eef1f6]/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] text-left cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                <span>AI Credits</span>
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                {quota?.pipoCredits
                  ? `${quota.pipoCredits.totalAvailable.toLocaleString('en-IN')} Cr`
                  : quotaLoading
                  ? 'Loading'
                  : '—'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'billing-plan-wallet' })}
              className="p-2.5 rounded-xl bg-[#eef1f6]/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] text-left cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-600 dark:text-zinc-300" />
                <span>Calling</span>
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                {quota?.callingCredits
                  ? `${quota.callingCredits.totalAvailable.toLocaleString('en-IN')} Cr`
                  : quotaLoading
                  ? 'Loading'
                  : '—'}
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings('billing', { anchorId: 'billing-plan-wallet' })}
              className="p-2.5 rounded-xl bg-[#eef1f6]/80 dark:bg-white/[0.05] border border-slate-200/70 dark:border-white/[0.08] text-left cursor-pointer"
            >
              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">Meta Spend</div>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                {metaSpendLabel}
              </div>
            </button>
          </div>
        </section>

        {/* 3. Quick Utility Tiles */}
        <section className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onToggleDarkMode}
            className="p-3 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] text-left flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Appearance</div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {isDarkMode ? 'Dark Mode' : 'Light Mode'}
              </div>
            </div>
            {isDarkMode ? (
              <Moon className="w-4 h-4 text-blue-400 shrink-0" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500 shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
            className="p-3 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] text-left flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Language</div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                {language === 'hi' ? 'हिन्दी (Hindi)' : 'English'}
              </div>
            </div>
            <Globe className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
          </button>

          <button
            type="button"
            onClick={() => onOpenSettings('clinic', { anchorId: 'clinic-branches' })}
            className="p-3 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] text-left flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">Locations</div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                {branches.length} {branches.length === 1 ? 'Branch' : 'Branches'}
              </div>
            </div>
            <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
          </button>

          {canSwitchOsMode && (
          <button
            type="button"
            onClick={handleCycleAppMode}
            className="p-3 rounded-2xl bg-white/95 dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] text-left flex items-center justify-between gap-2 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">App Mode</div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                {verticalConfig.shortName}
              </div>
            </div>
            <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </button>
          )}
        </section>

        {/* 4. Searchable Settings List */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 px-0.5">
            <h2 className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Settings &amp; Controls
            </h2>
          </div>

          <div className="group/search relative flex items-center h-9 rounded-xl salon-tahoe-search-well transition-all duration-150">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within/search:text-slate-700 dark:text-zinc-400 dark:group-focus-within/search:text-zinc-200 pointer-events-none" />
            <input
              type="text"
              value={settingsQuery}
              onChange={(e) => setSettingsQuery(e.target.value)}
              placeholder="Search settings (GST, WhatsApp, API key)"
              aria-label="Search settings"
              className={`w-full h-full bg-transparent pl-8 ${
                settingsQuery ? 'pr-8' : 'pr-3'
              } rounded-xl text-xs font-medium text-slate-800 dark:text-zinc-100 placeholder:font-normal placeholder:text-slate-400/95 dark:placeholder:text-zinc-400/80 focus:outline-none`}
            />
            {settingsQuery && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setSettingsQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-300/75 dark:bg-white/16 flex items-center justify-center text-slate-600 dark:text-zinc-200 cursor-pointer"
              >
                <X className="w-2.5 h-2.5 stroke-[2.5]" />
              </button>
            )}
          </div>

          {normalizedQuery && filteredDeepItems.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white/95 dark:bg-[#14161c]/95 divide-y divide-slate-200/70 dark:divide-white/[0.07] overflow-hidden">
              {filteredDeepItems.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onOpenSettings(entry.sectionId, { anchorId: entry.anchorId })}
                  className="w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                      {entry.title}
                    </div>
                    <div className="text-[11px] text-[#0f766e] dark:text-teal-400">
                      {entry.sectionTitle}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {SETTINGS_GROUPS.map((grp) => {
            const items = filteredModules.filter((m) => m.groupId === grp.id);
            if (items.length === 0) return null;
            return (
              <div key={grp.id} className="space-y-1.5">
                <div className="px-1 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  {grp.label}
                </div>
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
                          <span
                            className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${visual.bg}`}
                          >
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

          {normalizedQuery && filteredModules.length === 0 && filteredDeepItems.length === 0 && (
            <div className="p-6 rounded-2xl border border-dashed border-slate-200 dark:border-white/10 text-center space-y-2">
              <p className="text-xs font-medium text-slate-600 dark:text-zinc-300">
                No settings matched &ldquo;{settingsQuery.trim()}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSettingsQuery('')}
                className="h-7 px-3 rounded-lg bg-slate-900/6 dark:bg-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Clear Search
              </button>
            </div>
          )}

          {canViewAuditLogs && onOpenSystemLogs && (
            <button
              type="button"
              onClick={onOpenSystemLogs}
              className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white/95 dark:bg-[#14161c]/95 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer"
            >
              <span className="flex items-center gap-3 text-[13px] font-semibold text-slate-900 dark:text-white">
                <Terminal className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                <span>Audit &amp; Activity Logs</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </button>
          )}

          {(activeVertical === 'salon' || activeVertical === 'wedding_os') && (
            <>
              <button
                type="button"
                onClick={() => router.push('/login?switch=1')}
                data-testid="mobile-switch-account-btn"
                className="w-full min-h-[48px] px-3.5 rounded-2xl border border-slate-200/80 dark:border-white/[0.09] bg-white/95 dark:bg-[#14161c]/95 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-white/[0.04] cursor-pointer"
              >
                <span className="flex items-center gap-3 text-[13px] font-semibold text-slate-900 dark:text-white">
                  <Key className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                  <span>{authUserProfile?.email ? 'Switch Account / Login' : 'Sign In / Create Account'}</span>
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>

              {(authUserProfile?.email || activeVertical === 'wedding_os') && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeVertical === 'wedding_os') {
                      void fetch('/api/wedding/auth/logout', {
                        method: 'POST',
                        credentials: 'include',
                      })
                        .catch(() => {})
                        .finally(() => {
                          void logoutAndRedirect();
                        });
                    } else {
                      void logoutAndRedirect();
                    }
                  }}
                  data-testid="mobile-sign-out-btn"
                  className="w-full min-h-[48px] px-3.5 rounded-2xl border border-rose-200/80 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 flex items-center justify-between gap-3 hover:bg-rose-100/70 dark:hover:bg-rose-950/50 cursor-pointer"
                >
                  <span className="flex items-center gap-3 text-[13px] font-semibold text-rose-700 dark:text-rose-300">
                    <LogOut className="w-4 h-4 shrink-0" />
                    <span>
                      {activeVertical === 'wedding_os' || activeVertical === 'salon'
                        ? 'Sign Out'
                        : 'Sign Out (Empty Mode)'}
                    </span>
                  </span>
                  <ChevronRight className="w-4 h-4 text-rose-400" />
                </button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
};
