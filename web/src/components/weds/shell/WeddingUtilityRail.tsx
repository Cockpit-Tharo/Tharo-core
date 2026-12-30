'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  ChevronRight,
  Database,
  FileCheck2,
  Key,
  Layers,
  LayoutGrid,
  LogOut,
  MessageSquare,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { isLocalDevHostname } from '@/lib/verticalHostConfig';
import { OS_CATALOG, OS_SWITCH_ORDER } from '@/components/layout/FloatingNavRail';
import { IndustryVerticalId } from '@/config/verticals/types';
import styles from '@/components/layout/TahoeShell.module.css';
import {
  WEDDING_SETTINGS_MODULES,
  WEDDING_SETTINGS_GROUPS,
  type WeddingSettingsSectionId,
} from './WeddingProfileSettingsModal';
import { performWeddingSignOut } from './WeddingAuthGate';
import { WeddingDemoDataPanel } from './WeddingDemoDataPanel';

export type WeddingUtilityPanelType = 'profile' | 'settings' | null;
type SettingsSubmenuId = 'modules' | 'os' | 'sandbox' | null;

interface WeddingUtilityRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  activePanel: WeddingUtilityPanelType;
  onTogglePanel: (panel: Exclude<WeddingUtilityPanelType, null>) => void;
  onClosePanel: () => void;
  onOpenEditWidgets: () => void;
  isEditWidgetsOpen: boolean;
  canGoBack: boolean;
  onGoBack: () => void;
  onOpenProfile: () => void;
  onOpenSettings: (section?: WeddingSettingsSectionId | null) => void;
  onOpenSettingsSearch: () => void;
  onSelectVertical: (vertical: IndustryVerticalId) => void;
  isWeddingHostLocked: boolean;
  weddingHasActiveSlug: boolean;
  plannerIdentity?: { name?: string | null; email?: string | null; role?: string | null } | null;
  agencyName?: string;
}

const POPOVER_SPRING = { type: 'spring' as const, stiffness: 460, damping: 38, mass: 0.8 };

const SECTION_ICONS: Record<WeddingSettingsSectionId, React.ReactNode> = {
  agency: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
  team: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
  operations: <SlidersHorizontal className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
  catalogs: <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
  waba: <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
  privacy: <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
  billing: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
  account: <User className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
};

export const WeddingUtilityRail: React.FC<WeddingUtilityRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  activePanel,
  onTogglePanel,
  onClosePanel,
  onOpenEditWidgets,
  isEditWidgetsOpen,
  canGoBack,
  onGoBack,
  onOpenProfile,
  onOpenSettings,
  onOpenSettingsSearch,
  onSelectVertical,
  isWeddingHostLocked,
  weddingHasActiveSlug,
  plannerIdentity,
  agencyName = 'Event Planner OS',
}) => {
  const router = useRouter();
  const [selectedSubmenu, setActiveSubmenu] = useState<SettingsSubmenuId>(null);
  const [osSearchQuery, setOsSearchQuery] = useState('');
  const hoverArmedRef = useRef(false);
  const activeSubmenu = activePanel === 'settings' ? selectedSubmenu : null;

  const displayName = plannerIdentity?.name?.trim() || agencyName || 'Wedding Planner';
  const displayRole =
    plannerIdentity?.role === 'super_admin'
      ? 'Super Admin'
      : plannerIdentity?.role
      ? plannerIdentity.role.replace(/_/g, ' ')
      : 'Planner Studio';
  const displayInitials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'WP';

  const handleClose = () => {
    hoverArmedRef.current = false;
    setActiveSubmenu(null);
    setOsSearchQuery('');
    onClosePanel();
  };

  useEffect(() => {
    if (activePanel !== 'settings') {
      hoverArmedRef.current = false;
      queueMicrotask(() => {
        setActiveSubmenu(null);
        setOsSearchQuery('');
      });
      return;
    }
    hoverArmedRef.current = false;
    const armTimer = window.setTimeout(() => {
      hoverArmedRef.current = true;
    }, 260);
    return () => window.clearTimeout(armTimer);
  }, [activePanel]);

  useEffect(() => {
    if (!activePanel) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const canSwitchOsMode =
    !isWeddingHostLocked &&
    typeof window !== 'undefined' &&
    isLocalDevHostname(window.location.hostname);

  const filteredOS = !osSearchQuery.trim()
    ? OS_CATALOG
    : OS_CATALOG.filter((os) => {
        const q = osSearchQuery.toLowerCase().trim();
        return (
          os.name.toLowerCase().includes(q) ||
          os.shortName.toLowerCase().includes(q) ||
          os.tagline.toLowerCase().includes(q) ||
          os.keywords.some((k) => k.includes(q))
        );
      });

  const tooltipClass = isDarkMode ? styles.railTooltipPillDark : styles.railTooltipPillLight;
  const popoverClass = isDarkMode ? styles.sidePopoverDark : styles.sidePopoverLight;
  const rowClass = (isActiveRow = false) =>
    `w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left text-[12.5px] transition-colors duration-150 cursor-pointer ${
      isActiveRow
        ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white font-semibold'
        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-900/5 dark:hover:bg-white/8'
    }`;

  const iconButtonBase = isDarkMode
    ? 'w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'
    : 'w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30';

  const inactiveTone = isDarkMode
    ? 'text-zinc-400 hover:text-zinc-100 hover:bg-white/10'
    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/6';

  const activeTone = isDarkMode ? 'bg-white/15 text-white' : 'bg-slate-900/10 text-slate-950';

  return (
    <>
      <aside
        aria-label="Global Utilities"
        className={`hidden lg:flex flex-col items-center justify-between w-[52px] shrink-0 h-full py-2.5 select-none z-[45] ${
          isDarkMode ? styles.utilityRailDark : styles.utilityRailLight
        }`}
      >
        <div className="flex flex-col items-center gap-1.5">
          <div className={styles.railItem}>
            <button
              type="button"
              onClick={() => {
                if (canGoBack) onGoBack();
              }}
              disabled={!canGoBack}
              aria-label="Go Back"
              aria-disabled={!canGoBack}
              data-no-tahoe-pill="true"
              data-testid="utility-back-btn"
              className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors duration-150 ${
                canGoBack
                  ? `${inactiveTone} cursor-pointer`
                  : isDarkMode
                  ? 'text-zinc-600 opacity-40 cursor-not-allowed'
                  : 'text-slate-400 opacity-45 cursor-not-allowed'
              }`}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            {canGoBack && (
              <span role="tooltip" className={tooltipClass}>
                Go Back
              </span>
            )}
          </div>

          <div className={styles.railItem}>
            <button
              type="button"
              onClick={() => onTogglePanel('profile')}
              aria-label={`Profile (${displayName})`}
              aria-expanded={activePanel === 'profile'}
              data-no-tahoe-pill="true"
              data-testid="utility-profile-btn"
              className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-colors duration-150 cursor-pointer ring-2 ring-emerald-500/70 ${
                activePanel === 'profile'
                  ? 'bg-[#008069] text-white'
                  : isDarkMode
                  ? 'bg-white/12 text-zinc-100 hover:bg-white/20'
                  : 'bg-slate-200/80 text-slate-900 hover:bg-slate-300/80'
              }`}
            >
              {displayInitials}
            </button>
            <span role="tooltip" className={tooltipClass}>
              {displayName} · Profile
            </span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <div className={styles.railItem}>
            <button
              type="button"
              onClick={onOpenEditWidgets}
              aria-label="Edit Widgets"
              aria-expanded={isEditWidgetsOpen}
              data-no-tahoe-pill="true"
              data-testid="utility-widgets-btn"
              className={`${iconButtonBase} ${isEditWidgetsOpen ? activeTone : inactiveTone}`}
            >
              <LayoutGrid className="w-[18px] h-[18px]" />
            </button>
            <span role="tooltip" className={tooltipClass}>
              Edit Widgets
            </span>
          </div>

          <div className={styles.railItem}>
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              data-no-tahoe-pill="true"
              data-testid="utility-appearance-btn"
              className={`${iconButtonBase} ${inactiveTone}`}
            >
              {isDarkMode ? (
                <Moon className="w-[18px] h-[18px] text-blue-400" />
              ) : (
                <Sun className="w-[18px] h-[18px] text-amber-500" />
              )}
            </button>
            <span role="tooltip" className={tooltipClass}>
              Appearance · {isDarkMode ? 'Dark' : 'Light'}
            </span>
          </div>

          <div className={styles.railItem}>
            <button
              type="button"
              onClick={() => onTogglePanel('settings')}
              aria-label="Settings and Switch OS"
              aria-expanded={activePanel === 'settings'}
              data-no-tahoe-pill="true"
              data-testid="utility-settings-btn"
              className={`${iconButtonBase} ${activePanel === 'settings' ? activeTone : inactiveTone}`}
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
            <span role="tooltip" className={tooltipClass}>
              Settings
            </span>
          </div>
        </div>
      </aside>

      <AnimatePresence>
        {activePanel && (
          <>
            <div onClick={handleClose} aria-hidden="true" className="fixed inset-0 z-40 bg-transparent" />

            {activePanel === 'profile' && (
              <motion.div
                key="wed-utility-profile-popover"
                role="dialog"
                aria-label="Planner Account Profile"
                data-testid="profile-side-popover"
                initial={{ opacity: 0, x: -10, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -8, scale: 0.98 }}
                transition={POPOVER_SPRING}
                className={`fixed left-[60px] top-3 z-50 w-[280px] p-2.5 select-none ${popoverClass}`}
              >
                <div className="flex items-center gap-2.5 px-2 py-2 rounded-xl bg-slate-900/4 dark:bg-white/5 mb-2">
                  <div className="w-9 h-9 rounded-full bg-[#008069] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {displayInitials}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[13px] font-semibold text-slate-950 dark:text-white truncate">
                      {displayName}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate capitalize">
                      {displayRole} · {agencyName}
                    </div>
                  </div>
                </div>

                <div className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenProfile();
                    }}
                    data-testid="open-full-profile-btn"
                    className={rowClass(false)}
                  >
                    <span className="flex items-center gap-2.5">
                      <User className="w-4 h-4 text-slate-500 dark:text-zinc-400" />
                      <span className="font-medium">Planner &amp; Agency Profile</span>
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      void performWeddingSignOut();
                    }}
                    data-testid="sign-out-btn"
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-[12.5px] text-left transition-colors cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/35"
                  >
                    <span className="flex items-center gap-2.5">
                      <LogOut className="w-4 h-4 shrink-0" />
                      <span className="font-medium">Sign Out of Wedding Studio</span>
                    </span>
                  </button>
                </div>
              </motion.div>
            )}

            {activePanel === 'settings' && (
              <motion.div
                key="wed-utility-settings-popover"
                role="dialog"
                aria-label="Event Planner Settings Menu"
                data-testid="settings-side-popover"
                initial={{ opacity: 0, x: -10, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: -8, scale: 0.98 }}
                transition={POPOVER_SPRING}
                className="fixed left-[60px] bottom-3 z-50 flex items-end gap-2 select-none max-w-[calc(100vw-72px)]"
              >
                <div className={`w-[272px] p-2 shrink-0 ${popoverClass}`}>
                  <div className="px-2.5 py-2 mb-1 rounded-xl bg-slate-900/4 dark:bg-white/5">
                    <div className="text-[12.5px] font-semibold text-slate-950 dark:text-white truncate">
                      Event Planner OS
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                      {agencyName}
                    </div>
                  </div>

                  <div className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenSettingsSearch();
                      }}
                      data-testid="gear-search-settings-btn"
                      className="w-full flex items-center justify-between gap-2 px-2.5 h-8 rounded-xl salon-tahoe-search-well text-left text-[12px] text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white transition-colors mb-1.5 cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Search className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                        <span className="truncate font-medium">Search Settings</span>
                      </span>
                      <kbd className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-900/6 dark:bg-white/10 text-slate-500 dark:text-zinc-400 shrink-0">
                        ⌘,
                      </kbd>
                    </button>

                    <button
                      type="button"
                      onMouseEnter={() => hoverArmedRef.current && setActiveSubmenu('modules')}
                      onClick={() => {
                        hoverArmedRef.current = true;
                        setActiveSubmenu((prev) => (prev === 'modules' ? null : 'modules'));
                      }}
                      className={rowClass(activeSubmenu === 'modules')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Settings className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                        <span className="truncate">All Settings</span>
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                        <span className="tabular-nums">{WEDDING_SETTINGS_MODULES.length}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </button>

                    {canSwitchOsMode && (
                      <button
                        type="button"
                        onMouseEnter={() => hoverArmedRef.current && setActiveSubmenu('os')}
                        onClick={() => {
                          hoverArmedRef.current = true;
                          setActiveSubmenu((prev) => (prev === 'os' ? null : 'os'));
                        }}
                        data-testid="settings-switch-os-trigger"
                        className={rowClass(activeSubmenu === 'os')}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Layers className="w-4 h-4 text-slate-500 dark:text-zinc-400 shrink-0" />
                          <span className="truncate">Switch App Mode</span>
                        </span>
                        <span className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-zinc-400 shrink-0">
                          <span>Events</span>
                          <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onMouseEnter={() => hoverArmedRef.current && setActiveSubmenu('sandbox')}
                      onClick={() => {
                        hoverArmedRef.current = true;
                        setActiveSubmenu((prev) => (prev === 'sandbox' ? null : 'sandbox'));
                      }}
                      data-testid="settings-demo-data-trigger"
                      className={rowClass(activeSubmenu === 'sandbox')}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Database className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="truncate">Demo Data</span>
                      </span>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                    </button>
                  </div>

                  <div className="border-t border-slate-200/70 dark:border-white/10 mt-1.5 pt-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        handleClose();
                        onOpenSettings('account');
                      }}
                      className={rowClass(false)}
                    >
                      <span className="flex items-center gap-2.5">
                        <User className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                        <span>Account &amp; Session</span>
                      </span>
                    </button>
                  </div>
                </div>

                <AnimatePresence mode="wait">
                  {activeSubmenu && (
                    <motion.div
                      key={`wed-submenu-${activeSubmenu}`}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -6 }}
                      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                      data-testid={`settings-submenu-${activeSubmenu}`}
                      className={`w-[308px] p-2.5 max-h-[min(520px,calc(100dvh-2rem))] flex flex-col ${popoverClass} ${styles.submenuCorridor}`}
                    >
                      {activeSubmenu === 'modules' && (
                        <div className="flex flex-col min-h-0 space-y-2.5 overflow-y-auto max-h-[min(500px,calc(100dvh-5rem))] pr-0.5 [scrollbar-width:thin]">
                          {WEDDING_SETTINGS_GROUPS.map((grp, grpIdx) => {
                            const items = WEDDING_SETTINGS_MODULES.filter((m) => m.groupId === grp.id);
                            return (
                              <div
                                key={grp.id}
                                className={
                                  grpIdx > 0
                                    ? 'border-t border-slate-200/70 dark:border-white/10 pt-2 space-y-0.5'
                                    : 'space-y-0.5'
                                }
                              >
                                <div className="px-2 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                                  {grp.label}
                                </div>
                                {items.map((mod) => (
                                  <button
                                    key={mod.id}
                                    type="button"
                                    onClick={() => {
                                      handleClose();
                                      onOpenSettings(mod.id);
                                    }}
                                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-slate-900/5 dark:hover:bg-white/8 text-left transition-colors cursor-pointer"
                                  >
                                    <span className="w-7 h-7 rounded-lg bg-slate-900/4 dark:bg-white/8 flex items-center justify-center shrink-0">
                                      {SECTION_ICONS[mod.id]}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                        {mod.title}
                                      </div>
                                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                        {mod.shortSubtitle}
                                      </div>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            );
                          })}

                          <div className="border-t border-slate-200/70 dark:border-white/10 pt-2 space-y-0.5">
                            <div className="px-2 pb-0.5 text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                              Wedding Studio Tools
                            </div>
                            {[
                              {
                                id: 'connectors',
                                title: 'WhatsApp Sender & Security',
                                subtitle: 'Platform Number vs Own Number · Encrypted',
                                tab: 'connectors',
                                subTab: undefined as string | undefined,
                                requiresWedding: false,
                              },
                              {
                                id: 'ceremonies_ops',
                                title: 'Ceremonies & Delay Rules',
                                subtitle: 'Timetable overrides, contingencies & Host link',
                                tab: 'wedding_os',
                                subTab: 'ceremonies',
                                requiresWedding: true,
                              },
                              {
                                id: 'privacy_retention',
                                title: 'Guest ID Proof Retention',
                                subtitle: 'Configure automatic post-wedding ID proof purge',
                                tab: 'wedding_os',
                                subTab: 'wedding_setup',
                                requiresWedding: true,
                              },
                            ].map((item) => {
                              const toolLocked = Boolean(item.requiresWedding && !weddingHasActiveSlug);
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  disabled={toolLocked}
                                  aria-disabled={toolLocked || undefined}
                                  title={toolLocked ? 'Select a wedding from All Weddings to unlock' : undefined}
                                  onClick={() => {
                                    if (toolLocked) return;
                                    handleClose();
                                    window.dispatchEvent(
                                      new CustomEvent('tharo:wedding-navigate', {
                                        detail: { tab: item.tab, subTab: item.subTab },
                                      })
                                    );
                                  }}
                                  className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                    toolLocked
                                      ? 'opacity-45 cursor-not-allowed'
                                      : 'hover:bg-slate-900/5 dark:hover:bg-white/8 cursor-pointer'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="text-[12.5px] font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                      {item.title}
                                    </div>
                                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                      {item.subtitle}
                                    </div>
                                  </div>
                                  <ChevronRight className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                                </button>
                              );
                            })}
                          </div>

                          <div className="border-t border-slate-200/70 dark:border-white/10 pt-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                handleClose();
                                onOpenSettings(null);
                              }}
                              className="w-full py-1.5 text-center text-[12px] font-semibold text-[#008069] dark:text-emerald-400 hover:bg-slate-900/5 dark:hover:bg-white/6 rounded-xl transition-colors cursor-pointer"
                            >
                              Open Full Settings
                            </button>
                          </div>
                        </div>
                      )}

                      {canSwitchOsMode && activeSubmenu === 'os' && (
                        <div className="flex flex-col min-h-0 space-y-2">
                          <div className="flex items-center justify-between px-1">
                            <span className="text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                              Operating Systems
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const idx = OS_SWITCH_ORDER.indexOf('wedding_os');
                                const nextIdx = idx >= 0 ? (idx + 1) % OS_SWITCH_ORDER.length : 0;
                                onSelectVertical(OS_SWITCH_ORDER[nextIdx]);
                                handleClose();
                              }}
                              className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                            >
                              <span>Cycle Next</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="group/search relative flex items-center h-8 rounded-xl salon-tahoe-search-well">
                            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-400 pointer-events-none" />
                            <input
                              type="text"
                              value={osSearchQuery}
                              onChange={(e) => setOsSearchQuery(e.target.value)}
                              placeholder="Filter operating system"
                              aria-label="Filter operating system"
                              className={`w-full h-full bg-transparent pl-8 ${
                                osSearchQuery ? 'pr-7' : 'pr-2.5'
                              } text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none`}
                            />
                            {osSearchQuery && (
                              <button
                                type="button"
                                onClick={() => setOsSearchQuery('')}
                                aria-label="Clear search"
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 flex items-center justify-center text-slate-500 cursor-pointer"
                              >
                                <X className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>

                          <div className="overflow-y-auto space-y-1 max-h-64 pr-0.5 [scrollbar-width:thin]">
                            {filteredOS.map((os) => {
                              const isCurrent = os.id === 'wedding_os';
                              return (
                                <button
                                  key={os.id}
                                  type="button"
                                  onClick={() => {
                                    onSelectVertical(os.id);
                                    handleClose();
                                  }}
                                  data-testid={`switch-os-option-${os.id}`}
                                  className={`w-full flex items-center justify-between gap-2 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                                    isCurrent
                                      ? 'bg-slate-900/7 dark:bg-white/10 text-slate-950 dark:text-white'
                                      : 'hover:bg-slate-900/5 dark:hover:bg-white/6 text-slate-700 dark:text-zinc-200'
                                  }`}
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className={`w-7.5 h-7.5 rounded-xl ${os.accentBg} ${os.accentText} flex items-center justify-center shrink-0`}>
                                      {os.icon('w-4 h-4')}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="text-[12.5px] font-semibold truncate">{os.name}</div>
                                      <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 truncate">
                                        {os.tagline}
                                      </div>
                                    </div>
                                  </div>
                                  {isCurrent && <Check className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {activeSubmenu === 'sandbox' && (
                        <div className="flex flex-col min-h-0 space-y-2 p-1">
                          <div className="px-1 text-[11.5px] font-semibold text-slate-500 dark:text-zinc-400">
                            Demo Data
                          </div>
                          <WeddingDemoDataPanel
                            role={plannerIdentity?.role}
                            compact
                            onActionComplete={handleClose}
                          />
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </>
        )}
      </AnimatePresence>
    </>
  );
};
