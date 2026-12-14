'use client';

import React from 'react';
import { LayoutGrid, Sun, Moon, Settings, ArrowLeft } from 'lucide-react';
import { useBranch } from '@/context/BranchContext';
import styles from './TahoeShell.module.css';

export type UtilityPanelType = 'profile' | 'settings' | null;

interface UtilityRailProps {
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
  activePanel: UtilityPanelType;
  onTogglePanel: (panel: Exclude<UtilityPanelType, null>) => void;
  onOpenEditWidgets: () => void;
  isEditWidgetsOpen: boolean;
  canGoBack?: boolean;
  onGoBack?: () => void;
}

export const UtilityRail: React.FC<UtilityRailProps> = ({
  isDarkMode,
  onToggleDarkMode,
  activePanel,
  onTogglePanel,
  onOpenEditWidgets,
  isEditWidgetsOpen,
  canGoBack = false,
  onGoBack
}) => {
  const { selectedPersona, presenceStatus, authUserProfile } = useBranch();
  const displayName =
    authUserProfile?.name?.trim() ||
    (selectedPersona.id === 'super_admin' ? 'Workspace Account' : selectedPersona.name);
  const displayInitials =
    displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || '')
      .join('') ||
    selectedPersona.avatarInitials ||
    'U';

  const tooltipClass = isDarkMode ? styles.railTooltipPillDark : styles.railTooltipPillLight;

  const presenceRingClass =
    presenceStatus === 'online'
      ? 'ring-emerald-500/70'
      : presenceStatus === 'inclinic'
      ? 'ring-amber-500/70'
      : presenceStatus === 'offline'
      ? 'ring-rose-500/70'
      : 'ring-slate-400/60 dark:ring-zinc-500/60';

  const iconButtonBase = isDarkMode
    ? 'w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40'
    : 'w-9 h-9 rounded-xl flex items-center justify-center transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30';

  const inactiveTone = isDarkMode
    ? 'text-zinc-400 hover:text-zinc-100 hover:bg-white/10'
    : 'text-slate-600 hover:text-slate-950 hover:bg-slate-900/6';

  const activeTone = isDarkMode
    ? 'bg-white/15 text-white'
    : 'bg-slate-900/10 text-slate-950';

  return (
    <aside
      aria-label="Global Utilities"
      className={`hidden lg:flex flex-col items-center justify-between w-[52px] shrink-0 h-full py-2.5 select-none z-[45] ${
        isDarkMode ? styles.utilityRailDark : styles.utilityRailLight
      }`}
    >
      {/* Top Corner: Back Navigation + Profile */}
      <div className="flex flex-col items-center gap-1.5">
        <div className={styles.railItem}>
          <button
            type="button"
            onClick={() => {
              if (canGoBack) onGoBack?.();
            }}
            disabled={!canGoBack}
            aria-label="Go Back"
            aria-disabled={!canGoBack}
            data-no-tahoe-pill="true"
            data-testid="utility-back-btn"
            className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 ${
              isDarkMode ? 'focus-visible:ring-white/40' : 'focus-visible:ring-slate-900/30'
            } ${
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
            className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold transition-colors duration-150 cursor-pointer ring-2 ${presenceRingClass} focus-visible:outline-none focus-visible:ring-offset-2 ${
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

      {/* Bottom Stack: 1. Edit Widgets  2. Appearance  3. Settings */}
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
            aria-label="Settings, Branches, Switch OS & Language"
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
  );
};
